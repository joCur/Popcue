# CLAUDE.md

Read `docs/architecture.md` before changing structure. Work from a GitHub issue; if its acceptance criteria are missing or unclear, ask before coding.

## Commands

Run all of these before calling work done:

- Type check: `pnpm typecheck`
- Lint and format: `pnpm lint` (fix with `pnpm format`)
- Unit and API tests: `pnpm test` (needs `DATABASE_URL`, see `CONTRIBUTING.md`)
- Build: `pnpm build`
- End-to-end tests: `pnpm build && pnpm test:e2e` (needs `DATABASE_URL`)
- Translation keys: `pnpm check:i18n`

## Rules

- Everything in the repository is English: code, comments, commits, pull requests, issues, docs, test names and test data. The German translation files are the only exception.
- No issue, pull request or story numbers in code, comments or test names.
- Comments explain why, never what. No comments narrating a change, no commented-out code.
- No names like `new`, `v2`, `enhanced`, `improved`. No emojis.
- Change only what the issue requires. No drive-by refactoring, no unrequested files.
- No new dependency without asking first. Never import a workspace package that is not declared in `package.json`, and never reverse the dependency direction in `docs/architecture.md`.
- No dead code. Remove what is replaced. No compatibility layers either, except in the public API: its contract only grows, as described in `docs/architecture.md`.
- Do not build non-goals listed in `docs/architecture.md`, and do not add abstractions for them.
- No `any`. No disabled lint or type rule without a written reason next to it.
- No swallowed errors, no silent fallback values.
- No hard-coded user-facing strings; use translation keys in `apps/mobile/src/locales`, or in `apps/api/src/locales` for notifications.
- No hard-coded country, Germany included.
- Every query on personal data is limited to the signed-in user.
- No tokens or keys in code, logs or recorded fixtures. The repository is public.
- Tests follow the testing section of `docs/architecture.md`. Never edit, skip or delete a test to make a change pass.
- If something an issue asks to check first turns out differently, stop and report it.
