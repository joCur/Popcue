# Contributing

## Requirements

- Node.js 26 (see `.nvmrc`)
- pnpm 12 (the version is pinned in `package.json`; `npm install --global pnpm@12` or Corepack)
- Docker, for PostgreSQL

## Local setup

```sh
pnpm install
cp .env.example .env
cp apps/mobile/.env.example apps/mobile/.env
docker run -d --name popcue-db -e POSTGRES_PASSWORD=postgres -p 5432:5432 postgres:18-alpine
```

In `.env`, set `BETTER_AUTH_SECRET`, `PRIVACY_CONTACT`, `TMDB_API_KEY` and `DEVELOPMENT_SIGN_IN_PASSWORD`. The last one lets you sign in as `test@example.com` with that password, so you can work on the app without setting up Apple or Google. If you delete this account in the app, it is back after the next start of the API.

Run the API and the app in two terminals:

```sh
pnpm dev:api      # http://localhost:3000, reads .env
pnpm dev:mobile   # press w to open the web version
```

To try the server image with your changes, run `docker compose up --build`.

### On a phone

Expo Go cannot receive push notifications, so the app runs as a development build. It has to be built once and again whenever a package with native code changes. `apps/mobile/ios` and `apps/mobile/android` are generated and not committed.

- iOS Simulator, on a Mac with Xcode: `pnpm --filter @popcue/mobile exec expo run:ios`
- Android emulator, with Android Studio: `pnpm --filter @popcue/mobile exec expo run:android`
- iPhone, with an Expo account that has access to the project named in `app.json` and a membership in the Apple Developer Program: run `npx eas-cli device:create` and then `npx eas-cli build --profile development --platform ios` in `apps/mobile`, and open the link on the phone.

Then start `pnpm dev:mobile` and open the app. A phone does not reach `localhost`, so set `EXPO_PUBLIC_API_URL` in `apps/mobile/.env` and `PUBLIC_URL` in `.env` to the address of your computer in the local network.

### TestFlight

Every release starts the workflow "TestFlight", which builds the iPhone app at Expo and uploads it. Deploy the server of the same version right after the release: the workflow waits for it for up to three hours before it builds. If the workflow fails for a reason outside the repository, run its failed job again on GitHub. After a fix in the repository, start the workflow by hand from `main`, as long as `main` still has the version of the release.

The build profile `production` in `apps/mobile/eas.json` contains the address of the server, and EAS counts the build numbers. The certificate, the provisioning profile and the key for the upload are stored at Expo. The workflow never changes them. When the app gets a new capability, or when the profile expires, the account holder of the Apple team renews it in `apps/mobile`:

```sh
npx eas-cli credentials:configure-build --platform ios --profile production
```

Keep at least one group of testers in TestFlight. Without any, EAS CLI creates one and invites every admin of the Apple team.

### Signing in with Apple and Google

Both are tested by hand. The settings are described in `.env.example`.

- Apple: a real iPhone with an Apple account and a development build. The server has to reach Apple, but Apple does not have to reach the server.
- Google: any phone or simulator. Google sends people back to `PUBLIC_URL` and accepts only `https` addresses or `localhost`. The iOS Simulator reaches the server at `http://localhost:3000`, an Android device does after `adb reverse tcp:3000 tcp:3000`, and an iPhone needs a server with an `https` address.

### Push notifications

Only a real phone shows whether they arrive, so that is tested by hand. Expo passes them on, which needs no setting on the server but a key from Apple. It is stored at Expo as well. The account holder of the Apple team sets it up once in `apps/mobile`, under "Push Notifications" for the profile `production`:

```sh
npx eas-cli credentials --platform ios
```

Android still lacks a Firebase project, so an Android phone cannot be registered yet.

## Checks

| Command           | What it does                                                                         |
| ----------------- | ------------------------------------------------------------------------------------ |
| `pnpm typecheck`  | TypeScript in every package                                                          |
| `pnpm lint`       | Biome lint and format check (`pnpm format` fixes)                                    |
| `pnpm test`       | Unit and API tests; needs `DATABASE_URL`                                             |
| `pnpm build`      | Production build of the web version                                                  |
| `pnpm test:e2e`   | Browser tests of the built web version; run `pnpm build` first, needs `DATABASE_URL` |
| `pnpm check:i18n` | Every translation key exists in every language                                       |

CI runs the same commands on every pull request. It also builds and starts the server image and checks the pull request title.

On the pull request of a release, CI also drives the app in an Android emulator. To do that for a branch that changes something only a phone shows, and to drive the app in the iOS Simulator too, start the workflow "CI" by hand: on GitHub under Actions, or with `gh workflow run ci.yml --ref <branch>`. If GitHub has no Mac free for 15 minutes, it cancels the job "iPhone app"; run it again then.

Install the browser for the end-to-end tests once with `pnpm --filter @popcue/e2e exec playwright install chromium`. The flows for the phone app are in `e2e/maestro`; [Maestro](https://docs.maestro.dev) runs them against an installed app, for example with `maestro test -e APP_ID=it.lets-watch.popcue e2e/maestro/switch-tabs.yaml` on iOS. The ID on Android is `it.lets_watch.popcue`. `sign-in.yaml`, `choose-country.yaml`, `save-film.yaml` and `delete-account.yaml` also need a server started like in the job "Android app" or "iPhone app" in `.github/workflows/ci.yml` and the password, as `-e PASSWORD=...`. `search-film.yaml` needs the server, but no password. `choose-country.yaml` needs a test user who has never signed in, and `delete-account.yaml` deletes the test user until the server starts again.

API tests run against a real PostgreSQL. They create databases of their own on the server that `DATABASE_URL` points to and drop them again:

```sh
DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres pnpm test
```

### Before a release

GitHub does not test the iPhone app for a release. Run the same flows in the iOS Simulator on a Mac before you merge the pull request of the release, with the commit of `main` that it contains. You need Xcode with an iOS runtime, CocoaPods, Docker, Java 17 or newer and Maestro in the version that `.github/workflows/ci.yml` names.

Follow the steps of the job "iPhone app" in that file with the same environment variables, including the two secrets that it creates. Only the database and the simulator are different:

```sh
docker run --detach --name popcue-maestro-db --env POSTGRES_PASSWORD=postgres \
  --publish 127.0.0.1:5434:5432 postgres:18-alpine

simulator=$(xcrun simctl create Popcue "iPhone 17")
xcrun simctl boot "$simulator"
xcrun simctl bootstatus "$simulator"
xcrun simctl spawn "$simulator" defaults write -g AppleLanguages -array en-US
xcrun simctl spawn "$simulator" defaults write -g AppleLocale -string en_US
xcrun simctl shutdown "$simulator"
xcrun simctl boot "$simulator"
```

- Set `DATABASE_URL` to `postgres://postgres:postgres@localhost:5434/postgres`. The flows change the data, so remove the container after every run.
- The flows look for English texts, and a new simulator takes over the language of the Mac.
- Add `--udid "$simulator"` after `maestro` if another simulator is running.
- After the last flow, the job makes the simulator dark for a screenshot. Before another run, switch it back with `xcrun simctl ui "$simulator" appearance light`.

Compiling takes a few minutes the first time. As long as nothing native changes, running `xcodebuild` again only replaces the JavaScript.

## Database migrations

The schema is in `packages/db/src/schema.ts`. After changing it, run `pnpm db:generate` and commit the generated migration.

## Workflow

- Every change starts from a GitHub issue with acceptance criteria in Given/When/Then form.
- One branch and one pull request per issue. The description contains `Closes #<n>` and says which test covers which acceptance criterion.
- Pull request titles follow [Conventional Commits](https://www.conventionalcommits.org/); the title becomes the squash commit.
- Tests exist because of an acceptance criterion or a real bug. See the testing rules in [docs/architecture.md](docs/architecture.md#testing).
- Everything in the repository is written in English.

Release Please creates releases from the pull request titles: `feat` and `fix` appear in the changelog and lead to a release. Nobody changes a version by hand. [docs/architecture.md](docs/architecture.md#releases) describes how a release comes about.

## Dependencies

- Versions are pinned exactly. Packages that belong to Expo and React Native use the versions of the installed Expo SDK; `pnpm --filter @popcue/mobile exec expo install --check` lists any that differ.
- A package declares every workspace package it imports. [docs/architecture.md](docs/architecture.md#dependency-direction) says which ones it may declare.
