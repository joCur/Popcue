# Contributing

## Requirements

- Node.js 26 (see `.nvmrc`)
- pnpm 12 (the version is pinned in `package.json`; `npm install --global pnpm@12` or Corepack)

## Local setup

```sh
pnpm install
pnpm dev:mobile   # press w to open the web version
```

## Checks

| Command           | What it does                                      |
| ----------------- | ------------------------------------------------- |
| `pnpm typecheck`  | TypeScript in every package                       |
| `pnpm lint`       | Biome lint and format check (`pnpm format` fixes) |
| `pnpm test`       | Unit tests                                        |
| `pnpm build`      | Production build of the web version               |
| `pnpm check:i18n` | Every translation key exists in every language    |

CI runs the same commands on every pull request and also checks its title.

## Workflow

- Every change starts from a GitHub issue with acceptance criteria in Given/When/Then form.
- One branch and one pull request per issue. The description contains `Closes #<n>` and says which test covers which acceptance criterion.
- Pull request titles follow [Conventional Commits](https://www.conventionalcommits.org/); the title becomes the squash commit.
- Tests exist because of an acceptance criterion or a real bug. See the testing rules in [docs/architecture.md](docs/architecture.md#testing).
- Everything in the repository is written in English.

## Dependencies

- Versions are pinned exactly. Packages that belong to Expo and React Native use the versions of the installed Expo SDK; `pnpm --filter @popcue/mobile exec expo install --check` lists any that differ.
- A package declares every workspace package it imports. [docs/architecture.md](docs/architecture.md#dependency-direction) says which ones it may declare.
