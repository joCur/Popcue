import { type KeyObject, sign } from "node:crypto";
import { z } from "zod";
import type { AppleSettings } from "./auth.ts";

export interface AppleKey {
  bundleId: string;
  teamId: string;
  keyId: string;
  privateKey: KeyObject;
}

const appleUrl = "https://appleid.apple.com";
const timeoutMs = 10_000;
const secretLifetimeSeconds = 300;

const tokenResponseSchema = z.object({ id_token: z.string(), refresh_token: z.string() });

// Apple has no fixed secret for an app. It expects a short-lived one signed with the app's key.
function createClientSecret(
  { bundleId, teamId, keyId, privateKey }: AppleKey,
  issuedAt: Date,
): string {
  const issuedAtSeconds = Math.floor(issuedAt.getTime() / 1000);
  const content = [
    { alg: "ES256", kid: keyId },
    {
      iss: teamId,
      iat: issuedAtSeconds,
      exp: issuedAtSeconds + secretLifetimeSeconds,
      aud: appleUrl,
      sub: bundleId,
    },
  ]
    .map((part) => Buffer.from(JSON.stringify(part)).toString("base64url"))
    .join(".");
  const signature = sign("sha256", Buffer.from(content), {
    key: privateKey,
    dsaEncoding: "ieee-p1363",
  });
  return `${content}.${signature.toString("base64url")}`;
}

export function createAppleSettings(key: AppleKey, now: () => Date): AppleSettings {
  async function post(path: string, params: Record<string, string>): Promise<Response> {
    const response = await fetch(`${appleUrl}${path}`, {
      method: "POST",
      body: new URLSearchParams({
        ...params,
        client_id: key.bundleId,
        client_secret: createClientSecret(key, now()),
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
      throw new Error(
        `Apple refused ${path} with status ${response.status}: ${await response.text()}`,
      );
    }
    return response;
  }

  return {
    bundleId: key.bundleId,
    redeemAuthorizationCode: async (code) => {
      const response = await post("/auth/token", { grant_type: "authorization_code", code });
      const tokens = tokenResponseSchema.parse(await response.json());
      return { idToken: tokens.id_token, refreshToken: tokens.refresh_token };
    },
    revokeAccess: async (refreshToken) => {
      await post("/auth/revoke", { token: refreshToken, token_type_hint: "refresh_token" });
    },
  };
}
