# Architecture

Popcue is an Expo app for iOS, Android and the web and a standalone HTTP API in one pnpm monorepo. The server is one process that answers the API, runs the daily job and serves the web version, with PostgreSQL next to it. A phone cannot be relied on to check release dates in the background, so the server does it and sends the reminders.

This document describes the target of version 1. Parts that do not exist yet are built by the open issues.

## Scope

Version 1 covers discovering and searching films, a timeline of the films that come out next, trailers, the actors of a film, a watchlist ordered by cinema release in the user's country, a list of the films somebody has seen with their own ratings and notes, push reminders with an adjustable lead time, sharing a film by link, accounts through Apple or Google, and German and English.

Not in version 1, and not to be prepared for: ticket sales, showtimes, presale alerts, friends, ratings of other people, series, streaming releases, sharing from YouTube into the app, location by GPS, push in the browser, advertising, offline use.

## Repository layout

| Path                 | Purpose                                                                  |
| -------------------- | ------------------------------------------------------------------------ |
| `apps/mobile`        | Expo app for iOS, Android and the web (Expo Router, NativeWind, i18next) |
| `apps/api`           | Hono server with sign-in and the daily run; serves the web version       |
| `packages/contracts` | Zod schemas and shared API types                                         |
| `packages/core`      | Pure logic: which release date counts, which reminders are due           |
| `packages/movies`    | Film source interface, TMDB adapter, cache, fixtures in TMDB's format    |
| `packages/push`      | Push sender interface and Expo Push adapter                              |
| `packages/db`        | Drizzle schema and migrations                                            |
| `e2e`                | Playwright tests for the web version, Maestro flows for the phone app    |

### Dependency direction

- `contracts` depends on nothing internal.
- `core`, `movies`, `push` and `db` depend on `contracts` only.
- `api` may depend on every package.
- `mobile` depends on `contracts` and, as types only, on the API's routes for the typed Hono client.

A package can import only what its `package.json` declares. pnpm links nothing else into it, so an undeclared import fails the type check. This relies on pnpm's isolated `node_modules`; switching to a hoisted layout would silently allow every import, and a test guards against that.

Workspace packages export TypeScript source. Node runs it with built-in type stripping and Metro bundles it for the app, so source uses erasable syntax only and relative imports carry the file extension. Metro accepts a top-level `await` but the app then fails when it starts, so code in `apps/mobile` and `packages/contracts` does not use it.

### API contract

Request and response shapes are Zod schemas in `contracts`. The API validates requests with them, and the app calls the API through the typed Hono client.

The address of the API is built into the phone app with `EXPO_PUBLIC_API_URL`. The web version calls the address it was loaded from, because the server serves both. While developing, Metro passes these requests on to the API.

App and server are released separately, and old app versions stay installed. The contract therefore only grows: requests from old app versions stay valid, and a field or route goes away only once no supported app version uses it. The server is always deployed before the app.

## Domain model

- **Film**: identified by its TMDB id and shared by all users, together with its release dates per country. Only films that somebody saved are in the database.
- **Watchlist entry**: connects one user with one film, at most once, and may carry a lead time of its own. It also holds when the user has marked the film as seen, which takes it off the watchlist, and their rating and note.
- **Settings**: one set per user with country, time zone, default lead time (28 days) and the time the country last changed.
- **Device**: a push token and the language of the app on that phone. It belongs to the user who signed in on it last.
- **Notification**: unique per watchlist entry, kind, country and release date. Its delivery is recorded per device.

Rules:

- Everything except films belongs to exactly one user, and every query on it is limited to the signed-in user. Only the daily run goes through all of them.
- A release date is a calendar day without a time. "Today" follows the user's time zone.
- The release date in a country is the next regular theatrical one from today, or the latest where all have passed. Limited theatrical dates count, by the same rule, only where there is no regular one. Premieres and digital, disc and TV releases never count.
- A saved film is out from the day after its start. It stays out when it returns to cinemas later, until the user removes it or marks it as seen. Someone who saves it when its return is already known waits for that date instead. After a change of country, every film counts as if it had just been saved.
- A film without a text in the user's language shows the English one. The same goes for its trailer, and a film without either has none. Whoever has turned on English trailers gets the English one first.
- No country is hard-coded.
- The release dates of other countries never stand in for a missing one. A search and the trending films show the year of the first release anywhere instead.

## Accounts

Better Auth, part of `apps/api`, handles accounts and sessions under `/api/auth`. Its tables are in `packages/db`. Signing in with Apple and with Google leads to the same user only when both confirm the same email address. Someone who hides their address at Apple has two users.

- **Apple** on the iPhone uses the dialog of the system. The app passes the authorization code on, and the server exchanges it at Apple. It keeps the refresh token, because Apple withdraws the app's access only in exchange for it.
- **Google** opens the browser of the system at the server, which leads to Google and back to the app. The result says whether signing in worked, failed or was cancelled.
- **Email and password** exist for one test user and only while `DEVELOPMENT_SIGN_IN_PASSWORD` is set. In production mode the server refuses to start with it.

`GET /api/sign-in-methods` states which of them the server is set up for, and the app offers no others.

A session lasts a year from the last day it was used. The phone app keeps it in the secure storage of the device and the web version in a cookie that scripts cannot read. Signing out removes it from the device and the server.

People delete their account in the settings, after a confirmation. Every table with data of a user refers to `user` with `on delete cascade`, directly or through another one of them, so the database removes it all together, the sessions on other devices included. Before that, the server revokes the app's access at Apple. If Apple cannot be reached or the settings for Apple are missing, nothing is deleted and the app says so, because the refresh token would be lost with the account.

Every route of the API needs a session unless it is registered before the check in `app.ts`.

## Country

The country decides which release dates count and has nothing to do with the language of the app. Every request for films names it as long as it is known. Without it, films come without a release date. A search then shows their year, and the page of a film asks for the country. Discover has only the trending films then, because every other list depends on the country.

While nobody is signed in, the device keeps it. Until somebody chooses one, the app applies the region set on the device and asks whether it is right. A browser tells only its language, and one that names no region stands for the country where most people speak it. A device can also name a region that is no country, such as Latin America. The app then suggests none and asks for one. It never asks for the location.

Once somebody is signed in, the country in their settings applies on all their devices. An account without one takes over that of the device, chosen or suggested, because the server cannot remind anyone without a country. Signing out brings back the one of the device.

People choose from all countries TMDB knows, among them former ones. TMDB also names them in the language of the app, and the translation files hold the names it has only in English.

## Discover

Discover suggests films as long as nobody searches, also to people who are signed out. Each section shows the first films of a list as a row of posters that goes on sideways, and leads to the whole of it at `/films/<list>`, which goes on while somebody scrolls:

| List          | Films                                                                                  | Order      |
| ------------- | -------------------------------------------------------------------------------------- | ---------- |
| `anticipated` | Start in the country after today; also for a single genre                              | Popularity |
| `recent`      | Started in the country within the last seven days, today included                      | Popularity |
| `trending`    | What people all over the world look at this week, with the year where no date is known | Popularity |

A section without films is left out, and so is a genre with fewer than three films to come.

Every list has a route of its own, `GET /api/films/<list>`, and the same answer: some films and `next`, which the app sends back as `cursor` to go on. More lists can follow without a change for old app versions. `upcoming` is one more list of this kind, which only the timeline shows. App versions from before the timeline have it on Discover.

## Timeline

The tab "Coming soon" shows the films that start in the country after today by day, with or without an account. It goes on while somebody scrolls. The films come from `GET /api/films/upcoming`.

TMDB offers no order by the date in a country. The server therefore asks for `upcoming` in whole days, for as many as fit on one page of TMDB, and sorts the films itself. An answer never ends in the middle of a day.

Most films to come are small ones that few people look for, and on most days there is no other. So the timeline shows only popular films large, and those that the user has saved. All others of a day are folded into one line with their number and titles, which opens with a tap. `isPopular` in the answer says which films are popular: those with a popularity of at least 5 at TMDB. It counts people all over the world, not in the country. The server decides it, so that the limit can change without a new app version.

Saved films come first on their day and have an outline in the accent. The app arranges the films when somebody comes to the tab. Whatever they save or remove there changes its mark at once and its place only the next time, so that nothing moves under a finger, and so that the card of a film stays while its page is open.

There are no headings for weeks or months, because nearly all films of a week start on the same day, a Thursday in Germany and a Friday in the US. Instead, every day says how far away it is, in days, weeks, months or years. Its date has the year only from a year ahead on. The date of a day with large films is a large heading, and that of any other day stands in the folded line.

## Watchlist

Saving a film stores it with its titles in all languages, its poster and its release dates in all countries. The watchlist is read from the database alone, so it does not depend on TMDB. Every time somebody saves the film, the stored data is replaced by the current one.

The server puts the list in order: the next release first, then the films without a date, then those that are out, the latest start first. `isOut` marks the last ones, and their release date is the one that has passed, even if there is a later one. Whether a film is out follows from its dates and from when it was saved. The dates alone do not tell that a later one was added only afterwards, so the film also keeps for each country since when its return is known. `storeFilm` in `apps/api` updates that as well, so nothing else may replace the stored dates of a film.

The app counts the days left itself, so that the number is right on a new day before the list is loaded again. That happens whenever somebody opens the watchlist or brings the app back to the front.

`PUT /api/watchlist/<id>` saves a film and changes nothing when it is already there, so two devices can do it at the same time. `DELETE` on the same address removes it, and `POST /api/watchlist/<id>/restore` undoes that. A removed entry stays in the database, hidden, so that undoing brings back everything that belongs to it, also when an old app version does not know all of it. It is gone for good once the user saves the film again, which starts a new entry, or removes another one more than an hour later. The daily run deletes what is left.

A film is either on the watchlist or among the seen ones, which are a list of their own at `/seen`. `PUT /api/watchlist/<id>/seen` moves it there, and `DELETE` on the same address brings it back with everything that belongs to it. Only a saved film can be marked, and the app offers that from the day of its release on. `GET /api/watchlist` returns both lists, so that no film is ever in both or in neither. The seen films are under `seen`, within a year the one marked last first, each with the last start that has passed. App versions that do not know them take a seen film for one that is not saved. If they save it, it starts anew on the watchlist. Removing a film changes nothing when it is already seen, because only a device with an outdated list does that.

`PATCH /api/watchlist/<id>/seen` stores what somebody thinks of a seen film: a rating from 1 to 10 and a short note, both optional, and each can be changed and taken back alone. They stay with the film when it goes back to the watchlist, and also when an app version that does not know seen films saves it again. Removing the film deletes them. A film counts for the year in which it was marked, where the user is, until they choose another one with the same request, for example for a film they add later. That year is forgotten when the film goes back to the watchlist. The latest year comes first in `seen`, and the app shows each year as a group, so that the list is a look back as well.

The page of a seen film has the fields for all of this. The note has no button: the app saves it a second after the last letter, or as soon as the page closes. While somebody writes it, the page moves along, so that the whole field stays above the keyboard.

The app marks saved films wherever it shows them, and a second tap on the mark removes the film. Seen films have a mark of their own in its place, and a tap on it puts the film back on the watchlist. After a film is removed or, on its page, marked as seen, a notice offers for ten seconds to undo that, on whatever screen the user is by then. A notice in the same place says for three seconds that a film was saved, and another one says when a change failed. A film that leaves a list while its page is open stays there behind the page until it is closed, because on iOS the page grows out of the card and the system holds on to it.

On the watchlist, somebody can mark one film after the other. A notice would cover the next button there, so the cards stay where they are, with their buttons filled, and a second tap undoes it. Ten seconds after the last tap, or as soon as the watchlist changes in another way, the marked films leave it together. This is only about what the screen shows: the server moves each film with the first tap.

Someone who is signed out and taps save comes to the sign-in, whose address names the film and which shows it. It is saved as soon as they are signed in, and they are back where they were. Leaving the sign-in forgets it.

## Reminders

Users choose how early they are reminded: 1, 2, 4, 6 or 8 weeks before the release. The default is in their settings. A film can have a lead time of its own, which `PATCH /api/watchlist/<id>` sets and, with null, gives up again. The watchlist returns null for all other films instead of the default, so that a new default applies to them at once. Contract and database count in days.

`findDueReminder` in `packages/core` decides which reminder of a saved film is due. There are three kinds:

| Kind           | Due                                                                                              |
| -------------- | ------------------------------------------------------------------------------------------------ |
| `lead_time`    | From the day on which the lead time begins until the day before the release                      |
| `release_day`  | On the day of the release                                                                        |
| `date_changed` | When the date became known or changed after the film was saved, until the day before the release |

- Each kind comes once for a release date in a country. A later date therefore brings another `lead_time`.
- At most one is due at a time, because each of them tells the date. On the day of the release that is `release_day`, and before it `date_changed` comes first.
- Whoever learns a date when its lead time has already begun, by saving the film or from `date_changed`, gets no `lead_time` for it.
- A missed `lead_time` or `date_changed` is made up for until the day before the release, a missed `release_day` never.
- Nothing is due without a date, or for a film that is out or seen, even if it returns to cinemas.
- A longer lead time applies at once, so the reminder can be due the next time the server calculates.

Whether a date is new to a user does not follow from the stored dates. The film therefore keeps for each country since when its date is known, and the calculation compares that with when the film was saved. It also keeps whether there was a date before, because an announcement of the first one reads differently.

The app asks for permission to show notifications only after the first saved film, never at launch. The system shows its question once and gives no reason, so the app explains first what the notifications are for. As long as they are off, the watchlist says that reminders will not arrive. From there, people get to the question of the system, or to the settings of the phone once the system no longer asks. A browser gets no notifications, so none of this appears there.

## Daily run

The server process looks every minute for what is due. There is no setting for it and no other service.

**Films.** On the first look after midnight UTC, the server reads each saved film from TMDB once, no matter how many people have saved it, because one request returns the dates of all countries. Films that have started for everyone who saved them are read once a month. A film that cannot be read keeps its stored dates until the next day, and the log says so. The run uses the same answers in memory as the rest of the server. Otherwise, saving a film could bring back dates older than those of the run.

**Reminders.** When it is 10:00 or later where a user is, the server records which reminders are due for them, once a day. It notes the day in their settings, so a server that was off at 10:00 makes up for it when it starts, and whatever becomes due later in the day waits for the next morning. It looks every minute because some time zones are 30 or 45 minutes off the full hour. The films come first, so that nobody is reminded of a date that has just changed.

The app reports the time zone of the device whenever it starts or comes back to the front, and the device used last decides. Nobody is reminded as long as their country or time zone is not known.

**Sending.** Recording a reminder also creates a `delivery` for each phone the user has at that moment, and the server then sends those that are waiting. A phone that joins later does not get the reminder, so signing in again on the same phone does not repeat it. A delivery that fails waits for ten minutes and is tried again, while the other phones are done. That happens only between 10:00 and midnight where the user is, and only as long as the reminder is still true: its film is on the watchlist, its date is the current one, and the day it speaks of has not passed. The text is written for the day on which it is sent.

A quarter of an hour after Expo Push has accepted a message, the server asks for its report. A phone that Apple or Google no longer knows loses its registration, and after every other failure the reminder is sent again. After a day Expo deletes the reports, and the server stops asking.

**Overlapping runs.** Two servers can share a database for a moment, for example during an update. Each locks the settings of a user while it records their reminders, and the key of a reminder allows it only once. Before a server sends a reminder, it moves its next attempt ten minutes ahead, so the other one leaves it alone. If it stops before it has noted the answer of Expo Push, the reminder is sent twice. Both messages have the same id, so the phone shows only one of them.

**Deleting.** TMDB's terms allow keeping its data for six months. After updating the films, the server therefore deletes films that nobody has saved any more, films whose update has failed for that long, together with their entries on watchlists, and reminders with a date that TMDB no longer names.

## Notifications

The app registers its phone whenever it starts while somebody is signed in and notifications are allowed. `PUT /api/devices/current` registers the phone a request comes from, with its push token and the language of the app there. The registration belongs to the session, so it goes with it when somebody signs out or deletes the account, and the app does not have to ask for that. When another session registers the same token, the phone is theirs from then on, because someone else has signed in on it.

`POST /api/devices/test-notification` sends a notification to all phones of the user, so that they can see whether reminders would arrive. The server answers at once and sends ten seconds later, which leaves time to close the app. The settings have a button for it, or say that notifications are off and lead to turning them on. What Expo Push refuses is only in the log of the server. A push token never is, because whoever has one can send to the phone.

The server writes the texts of notifications in the language of each phone. They are in `apps/api/src/locales`. The title of a reminder is the name of the film. A phone that was off gets a reminder later only as long as it is still true.

The notification of a reminder carries the id of its film, and a tap on it opens the page of the film, also when the app was closed. This data is part of the contract with old app versions, `reminderDataSchema` in `contracts`.

## External services

- **TMDB** provides films, release dates and trailers. Only `packages/movies` knows its response format. The app never calls the TMDB API itself, because the token stays on the server; only posters and photos of actors come straight from TMDB's image server. One request reads a film with its release dates in all countries, its texts in all languages, its trailers in the languages of the app and its cast, and the server keeps the answer in memory for an hour. Of the cast it delivers the first twelve in the order of the credits, each of them once. TMDB has their roles only in English and marks a voice within the text of the role. The server takes that mark out and delivers it as `isVoice`, so that the app can say it in its own language. Genres come with TMDB's number and their English name, and the app translates them by the number. A search finds up to 20 films and is kept as long. The server then reads each of them by itself, because the dates in TMDB's search results are those of another country where the requested one has none. The lists on Discover work the same way, and a film whose own date does not belong in a list is left out of it. It also reads each poster once to find its main colour and keeps the colour in memory until it restarts. A film whose poster cannot be read is served without a colour. The list of countries comes from TMDB as well and is kept for an hour.
- **YouTube** plays the trailers in its own player, which the app shows in front of the page of the film. In the browser the player is an iframe. On phones it is a web view, which names the app in the `Referer` header, because YouTube refuses to play without it. The player comes from `youtube-nocookie.com` and is loaded only when somebody starts a trailer.
- **Apple and Google** confirm who signs in. Only `apps/api` talks to them.
- **Expo Push** passes notifications on to Apple and Google. Only `packages/push` talks to it.

## Privacy policy

`GET /privacy` is a page of the server and not a screen of the app, so that it can be read without the app, without an account and without JavaScript. The settings and the sign-in link to it. It is in German or English, as the address or else the browser asks. The texts are under `privacy` in `apps/api/src/locales`. They name every kind of personal data that Popcue stores and every service that receives some of it, so whoever changes that changes them and their date as well. How to reach whoever runs the server is a setting, because everyone can run one.

## Deployment

- One image holds the server; PostgreSQL runs next to it. `compose.yaml` starts both, and nothing else is needed.
- All settings are environment variables, documented in `.env.example`. The server validates them on start and exits when one is missing or invalid.
- Migrations run on start, before the server answers requests.
- `GET /api/health` succeeds only while the database is reachable, and states the version of the server. The image uses it as its health check.
- The server process does not run as root.
- A reverse proxy in front of the server has to pass on the address of the client in `X-Forwarded-For`. Attempts to sign in are limited per address, and without it all people share one limit.

## Releases

Release Please keeps one version for the whole repository. As soon as `main` holds an unreleased feature or fix, a release pull request with the next version and its changelog is open. It is merged once the app has passed its tests on Android, which other pull requests skip, and the same tests on iOS, which run on a Mac of our own. Merging it creates the tag and publishes the server image as `ghcr.io/jocur/popcue`, tagged with the version and `latest`. The release also starts the workflow that builds the iPhone app from the same tag and uploads it to TestFlight. It waits until the server runs the released version, because people get the app without further steps. `CONTRIBUTING.md` describes what to do.

The version is in the root `package.json`. Release Please writes it to those of `apps/api` and `apps/mobile` as well, where the server and Expo read it. The versions of the other packages have no meaning. Before 1.0.0, a breaking change raises the second number.

Release Please runs with a token of its own, `RELEASE_PLEASE_TOKEN`, because pull requests opened with the default workflow token do not start the required checks, and a release created with it does not start the workflow for the iPhone app. That workflow uses `EXPO_TOKEN`, the access token of a robot user in the Expo organisation that owns the project.

## App identity

| Where                  | Value                  |
| ---------------------- | ---------------------- |
| Name                   | Popcue                 |
| Address                | `popcue.lets-watch.it` |
| iOS bundle ID          | `it.lets-watch.popcue` |
| Android application ID | `it.lets_watch.popcue` |

The two IDs differ on purpose: Android allows no hyphen and iOS no underscore.

## Appearance

The posters bring the colour. Everything else is neutral, white or nearly black, except for one accent, the blue of the app icon. It marks what somebody can do and what is chosen or saved, and nothing else. Light and dark follow the device.

**Cards.** Every list of films consists of `FilmCard`, a rounded card. All cards have the same plan: the whole poster on the left, title and date next to it, and one thing on the right. On the watchlist this is the number of days left, the word for today or, once the film is out, the button to mark it as seen. Among the seen films it is the rating, if there is one, and everywhere else the button to save the film. A note about a seen film stands below all of this in its full length. No text lies on the poster, and a film without one gets a neutral tile of the same size, so that all texts have the same left edge. Without a number of days, as for a film that has started, the date includes the year. Cards are neutral, because colours next to each other would look as if they meant something. Only the large card, which the next film on the watchlist and the film on the sign-in have, is in the colour of its poster. Films that are out have a heading of their own. A tap opens the page of the film. The list leaves what it knows about the film in the query cache, so that the page has its colour and its poster at once. Cards grow with the text size of the device.

**Rows.** Where people browse, `FilmTile` shows films next to each other with a large poster, without a card around it. The button to save the film lies in its upper right corner, because the title on a poster is mostly at the bottom. In the timeline, the day stands above its films, which therefore show no date of their own.

**Screens with little content.** What is alone on a screen stands in its middle as one group, `CenteredGroup`: the sign-in, the empty watchlist and every `Message`, which says that something failed to load or that there is nothing to show. The keyboard counts as the edge of the screen. Lists, the settings and the page of a film start at the top. Whoever is signed out sees films to start with instead of an empty watchlist.

**Page of a film.** Its address is `/film/<id>` with the id from TMDB, and it stays the same, because links and notifications lead there. The page opens without an account. It has the colour of the film from edge to edge and arranges poster, number and date like the large card. The clock of the system is white or black, whatever is readable on this colour, because a dark poster makes the page dark in the light appearance too. On iOS the page scrolls behind the back button of the system, but not behind the clock, which has a strip in the colour of the page behind it. A film is removed from the watchlist here. Below the description, the actors stand in a row that goes on sideways, with their photos in the shape of posters. A neutral tile takes the place of a missing photo, and a film without a known cast has no such row.

**Colours of a film.** The server reads the main colour of each poster once and delivers it with the film, so that all devices show the same one. It prefers vivid colours in the middle of the poster, because the largest area is often only the background. `apps/mobile/src/film-colors.ts` turns it into the colours of the large card and the page: the poster decides the hue and, within limits, the saturation, and fixed rules in OKLCH decide the lightness. In the light appearance the surface is either light with nearly black text or dark with nearly white text, and in the dark appearance it is very dark with text in the colour itself. This keeps the contrast of every text above 4.5:1 for every poster, also on buttons and in groups. The accent has a darker and a lighter shade for the light appearance, so that a button stands out from every surface by at least 3:1, also from a blue one. A film without a poster or without a colour is neutral.

**Popcorn.** The bucket of the app icon stands on the notice about a saved, removed or seen film. For a saved film a piece of popcorn flies in from the edge of the screen and falls into it from above, and for a removed film it throws one out. For a seen film it throws a handful, and for one marked on the watchlist it stands on the tab bar without a notice. `apps/mobile/src/popcorn-throw.ts` calculates a whole flight at once, with gravity, air resistance and collisions, and with chance in it, so that no two are the same. `apps/mobile/src/popcorn.ts` then only plays it on the thread of the user interface, so that it stays smooth while the app is busy. A piece that has landed is a picture that no longer moves. The popcorn never blocks a tap and is hidden from screen readers. For whoever has reduced motion switched on, nothing flies: a thrown piece appears where it would have landed.

Where nothing else is on the screen, `PopcornScene` shows the bucket with free space on both sides: on an empty watchlist and after a search without a match, but never where something failed. It also stands on the start page for whoever is signed out. It throws a few pieces by itself, but only while its screen is open, and then rests, because people read there. Every tap on it throws a handful. Once there is no room left, the next tap calls an usher who sweeps the whole heap off the screen. `apps/mobile/src/popcorn-sweep.ts` calculates how the broom pushes the pieces, again at once and before anything moves. The usher is a drawing in parts, so that legs and arms can move. Nothing ever moves as if time ran backwards.

On the day a saved film starts, `ReleaseDay` lets the bucket rise at the lower end of the watchlist and erupt once, and the usher clears up afterwards. The device remembers the films it has celebrated, so that this happens once for each. On the page of such a film it happens every time the page opens. It is the only popcorn that covers something, so it never catches a tap, and whoever has reduced motion switched on does not see it.

Pulling the watchlist or Discover down loads everything on the screen again. iOS keeps a space open above the content meanwhile, and there the bucket throws popcorn instead of the indicator of the system. Android moves an indicator over the content and leaves no space, so it keeps its own, and so does iOS for whoever has reduced motion switched on. Browsers have no such gesture for a page.

A screen that has nothing to show yet uses `Loading`. After half a second, which most answers do not need, the bucket appears and throws faster and faster, so that a heap grows during a long wait. When the heap is full, the usher sweeps it away and a new one grows. Screen readers only hear that something is loading. Where a part of a screen is missing, or something failed and is tried again, there is a small indicator instead.

**Shapes and distances.** Screens keep 20 points free at their sides, and cards have 8 between them. Buttons and fields are pills with a height of at least 52. The most important button of a screen has the accent, the others have a tint of what is below them. Notices and groups have the corners of a card.

**Title bar.** Both tabs have a bar at the top with their title and the button for the settings, `TabScreen`. It does not move when the content is scrolled or pulled down, like the bar of the system on the other screens. On Discover the search field is part of it, so that a search can start from anywhere, and what it finds is shown from the top. The title keeps its size, so it has to fit into one line. A longer heading, such as the one for whoever is signed out, belongs to the content.

**System parts.** On iOS the tab bar and the back button are those of the system, and a card grows into the page of its film. `app/(tabs)/_layout.ios.tsx` holds this tab bar, and the other platforms use the one in `_layout.tsx`.

**Names.** The neutral colours, the typeface, the text sizes and the corners are defined once in `apps/mobile/src/theme.ts`. Tailwind and the navigation both read them from there, and components use only their names, such as `bg-surface`, `font-bold`, `text-note` or `rounded-card`.

**Typeface.** Bricolage Grotesque under the SIL Open Font License is bundled with the app in `apps/mobile/assets/fonts`, with one file per weight. Headings, titles of films and numbers use it, the large numbers in its condensed width. All other texts have no family and appear in the font of the system. iOS cuts off letters that are higher than their line, which no browser shows, so a browser test measures this for every text in the typeface.

## Internationalisation

i18next with German and English. The app follows the language of the device: German if that is German, English otherwise. Whoever uses it in another language than English can turn on English trailers in the settings. The device keeps this choice, because the page of a film works without an account, and only the request for a single film names it.

Every user-facing string is a translation key in `apps/mobile/src/locales`, or in `apps/api/src/locales` for what the server writes, the texts of notifications and the privacy policy. `pnpm check:i18n` fails when a key is missing in any language.

## Testing

A test exists because of an acceptance criterion or a bug that really happened. Before writing one, all three answers must be yes:

1. Would it still pass after the internals were rewritten with the same behaviour?
2. Can you name a realistic defect it would catch?
3. Is the behaviour not already covered at another level?

Do not write tests of library or framework behaviour, trivial code, things the type checker guarantees, snapshots, one-test-per-function habits, tests that mock the unit under test or assert on internal calls, or tests written for coverage. There is no coverage target. Prefer table-driven tests for date and reminder logic.

| Level      | Tool                           | Covers                                                                  |
| ---------- | ------------------------------ | ----------------------------------------------------------------------- |
| End to end | Playwright, Maestro            | Core user flows on the web and short flows on Android and iOS           |
| API        | Vitest against real PostgreSQL | Each acceptance criterion at the HTTP boundary; isolation between users |
| Unit       | Vitest                         | Pure logic with real branching                                          |

- Only TMDB, YouTube, Apple, Expo Push and the clock are replaced. No test touches the network.
- The API is created by a function that receives its dependencies, the clock included. Server code never reads the time or waits in any other way. Better Auth reads the clock itself, so tests about the age of a session set the system time.
- Each API test file works in a freshly migrated database of its own.
- The TMDB fixtures have the format of real responses and invented films, because TMDB's terms allow keeping its data for six months at most and a repository keeps everything. They contain no token.
- Tests create sessions directly and never sign in through Apple or Google.
- Tests are in English, run in the English locale, and never locate or assert on translated text; use roles and test ids.
- An existing test changes only when the required behaviour changed, and the pull request says which criterion changed and why.
- Push delivery and native sign-in need a real device and are tested by hand.

Playwright tests run against the real server with the built web version, once with the development sign-in and once set up like the published image. `e2e/tmdb-stand-in.ts` replaces TMDB in this server and adds invented films whose dates move with the current day. Film cards are tested on a page of their own in `apps/mobile/test/film-cards`, which shows the films in its address and is not part of the app. On Android, Maestro switches between the tabs without a server. With one, it searches for a film and opens its page, unfolds a day of the timeline, chooses a country, takes it into an account, saves a film, declines notifications, changes the lead time of the film and removes it, signs in with the development sign-in and deletes the account.

CI runs type check, Biome, unit and API tests, the build of the web version, the browser tests, translation key parity and a check of the pull request title. It also builds the server image and starts it with `compose.yaml`. The Maestro flows run in an Android emulator. Because they take too long for every pull request, they run only on the pull request of a release and when somebody starts the workflow by hand. The same flows run in the iOS Simulator when somebody starts the workflow by hand, but not for a release, because GitHub often has no Mac free for hours.
