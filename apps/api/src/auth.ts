import { expo } from "@better-auth/expo";
import { account, and, type Database, eq, session, user, verification } from "@popcue/db";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { z } from "zod";

export interface AppleSettings {
  bundleId: string;
  // Exchanges the code of a sign-in for tokens. Apple accepts it once and within five minutes.
  redeemAuthorizationCode: (code: string) => Promise<{ idToken: string; refreshToken: string }>;
  // Ends the app's access to the Apple account. Succeeds as well when it had ended before.
  revokeAccess: (refreshToken: string) => Promise<void>;
}

export interface GoogleSettings {
  clientId: string;
  clientSecret: string;
}

export interface AuthSettings {
  publicUrl: string;
  secret: string;
  // Null while the server is not set up for the provider.
  apple: AppleSettings | null;
  google: GoogleSettings | null;
  developmentSignIn: boolean;
}

const daySeconds = 24 * 60 * 60;

const appleSignInSchema = z.object({
  idToken: z.looseObject({}),
  additionalData: z.object({ authorizationCode: z.string() }),
});

const appleTokensSchema = z.object({
  provider: z.literal("apple"),
  idToken: z.object({ refreshToken: z.string() }),
});

// Better Auth keeps the refresh token only when a sign-in went through the browser.
async function keepAppleRefreshToken(_: unknown, context: { body?: unknown } | null) {
  const { data } = appleTokensSchema.safeParse(context?.body);
  return data && { data: { refreshToken: data.idToken.refreshToken } };
}

// Fails rather than leave Apple out, because the refresh token is gone once the account is deleted.
async function revokeAppleAccess(
  db: Database,
  apple: AppleSettings | null,
  userId: string,
): Promise<void> {
  const appleAccounts = await db
    .select({ refreshToken: account.refreshToken })
    .from(account)
    .where(and(eq(account.userId, userId), eq(account.providerId, "apple")));
  for (const { refreshToken } of appleAccounts) {
    if (!apple || !refreshToken) {
      throw new Error(
        `Apple's access cannot be revoked: ${apple ? "no refresh token is stored" : "the settings for Apple are missing"}`,
      );
    }
    await apple.revokeAccess(refreshToken);
  }
}

export function createAuth(
  db: Database,
  { publicUrl, secret, apple, google, developmentSignIn }: AuthSettings,
) {
  return betterAuth({
    baseURL: publicUrl,
    basePath: "/api/auth",
    secret,
    // The app on the phone has no web address and names its URL scheme instead.
    trustedOrigins: ["popcue://"],
    plugins: [expo()],
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: { user, session, account, verification },
    }),
    session: {
      // Months can pass between two films, and nobody should have to sign in again after that.
      expiresIn: 365 * daySeconds,
      updateAge: daySeconds,
      // Otherwise people could delete their account only within a day after signing in.
      freshAge: 0,
    },
    user: {
      deleteUser: {
        enabled: true,
        beforeDelete: ({ id }) => revokeAppleAccess(db, apple, id),
      },
    },
    emailAndPassword: { enabled: developmentSignIn, disableSignUp: true },
    socialProviders: {
      ...(apple && { apple: { clientId: apple.bundleId } }),
      ...(google && { google: { ...google, prompt: "select_account" } }),
    },
    hooks: {
      before: createAuthMiddleware(async (context) => {
        if (!apple || context.path !== "/sign-in/social" || context.body?.provider !== "apple") {
          return;
        }
        const { data: body, error } = appleSignInSchema.safeParse(context.body);
        if (error) {
          throw new APIError("BAD_REQUEST", { message: z.prettifyError(error) });
        }
        // Apple withdraws the access of an app only in exchange for the refresh token, and that is
        // available only now. The identity token that comes with it replaces the one the app sent,
        // because an authorization code works only once and a stolen token could be sent again.
        const tokens = await apple.redeemAuthorizationCode(body.additionalData.authorizationCode);
        return {
          context: {
            body: {
              ...context.body,
              idToken: {
                ...body.idToken,
                token: tokens.idToken,
                refreshToken: tokens.refreshToken,
              },
            },
          },
        };
      }),
    },
    databaseHooks: {
      account: {
        create: { before: keepAppleRefreshToken },
        update: { before: keepAppleRefreshToken },
      },
    },
  });
}
