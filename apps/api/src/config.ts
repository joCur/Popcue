import { createPrivateKey } from "node:crypto";
import { z } from "zod";
import { createAppleSettings } from "./apple.ts";
import type { AuthSettings } from "./auth.ts";

const appleSettings = [
  "APPLE_BUNDLE_ID",
  "APPLE_TEAM_ID",
  "APPLE_KEY_ID",
  "APPLE_PRIVATE_KEY",
] as const;
const googleSettings = ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"] as const;

const configSchema = z
  .object({
    NODE_ENV: z.string().optional(),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    PUBLIC_URL: z.url({ protocol: /^https?$/ }),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    WEB_DIST_DIR: z.string().min(1).optional(),
    BETTER_AUTH_SECRET: z.string().min(32),
    PRIVACY_CONTACT: z.string().min(1),
    // The format matters beyond typing errors: fetch refuses a header with a line break in it and
    // quotes the header in its error, which would put the token into the log.
    TMDB_API_KEY: z
      .string()
      .regex(
        /^[\w-]+\.[\w-]+\.[\w-]+$/,
        "Not an API read access token, which has three parts separated by dots",
      ),
    APPLE_BUNDLE_ID: z.string().min(1).optional(),
    APPLE_TEAM_ID: z.string().min(1).optional(),
    APPLE_KEY_ID: z.string().min(1).optional(),
    APPLE_PRIVATE_KEY: z
      .string()
      .transform((value, context) => {
        try {
          return createPrivateKey({
            key: Buffer.from(value, "base64"),
            format: "der",
            type: "pkcs8",
          });
        } catch {
          context.addIssue("Not a private key in one line without its first and last line");
          return z.NEVER;
        }
      })
      .optional(),
    GOOGLE_CLIENT_ID: z.string().min(1).optional(),
    GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),
    DEVELOPMENT_SIGN_IN_PASSWORD: z.string().min(8).optional(),
  })
  .superRefine((config, context) => {
    for (const group of [appleSettings, googleSettings]) {
      const missing = group.filter((name) => config[name] === undefined);
      if (missing.length < group.length) {
        for (const name of missing) {
          context.addIssue({
            code: "custom",
            path: [name],
            message: `Missing, because ${group.join(", ")} belong together`,
          });
        }
      }
    }
    if (config.NODE_ENV === "production" && config.DEVELOPMENT_SIGN_IN_PASSWORD !== undefined) {
      context.addIssue({
        code: "custom",
        path: ["DEVELOPMENT_SIGN_IN_PASSWORD"],
        message: "Not allowed in production, because it lets people in without Apple or Google",
      });
    }
  });

export type Config = z.infer<typeof configSchema>;

export function loadConfig(env: NodeJS.ProcessEnv): Config {
  const result = configSchema.safeParse(env, {
    error: (issue) => (issue.input === undefined ? "Missing" : undefined),
  });
  if (!result.success) {
    // Whoever runs the server needs the names of the settings, not a stack trace.
    console.error(`Popcue cannot start with these settings:\n${z.prettifyError(result.error)}`);
    process.exit(1);
  }
  return result.data;
}

export function createAuthSettings(config: Config, now: () => Date): AuthSettings {
  const {
    APPLE_BUNDLE_ID: bundleId,
    APPLE_TEAM_ID: teamId,
    APPLE_KEY_ID: keyId,
    APPLE_PRIVATE_KEY: privateKey,
    GOOGLE_CLIENT_ID: clientId,
    GOOGLE_CLIENT_SECRET: clientSecret,
  } = config;
  return {
    publicUrl: config.PUBLIC_URL,
    secret: config.BETTER_AUTH_SECRET,
    apple:
      bundleId && teamId && keyId && privateKey
        ? createAppleSettings({ bundleId, teamId, keyId, privateKey }, now)
        : null,
    google: clientId && clientSecret ? { clientId, clientSecret } : null,
    developmentSignIn: config.DEVELOPMENT_SIGN_IN_PASSWORD !== undefined,
  };
}
