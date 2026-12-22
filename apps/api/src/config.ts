import { z } from "zod";

const configSchema = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  PUBLIC_URL: z.url({ protocol: /^https?$/ }),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  WEB_DIST_DIR: z.string().min(1).optional(),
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
