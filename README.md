# Popcue

Popcue remembers the films you want to see and sends a push notification in time for their cinema release in your country. It is an app for iPhone, Android and the web with a small server you host yourself.

## Status

In early development and not usable yet. Progress is tracked in the [issues](https://github.com/joCur/Popcue/issues). Each release is published as an image on GitHub Container Registry, `ghcr.io/jocur/popcue`, tagged with its version and `latest`.

## Run the server

The server needs Docker with Compose. It runs next to its own PostgreSQL.

1. Download `compose.yaml` and `.env.example` from this repository into an empty directory.
2. Copy `.env.example` to `.env`, set `POSTGRES_PASSWORD`, `BETTER_AUTH_SECRET`, `PRIVACY_CONTACT` and `TMDB_API_KEY`, and set `PUBLIC_URL` to the address people open Popcue at. To let people sign in, fill in the settings for Apple, Google or both.
3. Start it:

   ```sh
   docker compose up -d
   ```

`http://localhost:3000/api/health` answers with the version of the server, with status 200 when it reaches its database and with 503 when it does not. Database migrations run on every start, and the data is in the `db` volume. If a setting is missing or invalid, the server stops and names it in `docker compose logs app`.

To update to the latest release, run `docker compose pull` and then `docker compose up -d`.

## Development

See [CONTRIBUTING.md](CONTRIBUTING.md) for local setup, checks and the workflow, and [docs/architecture.md](docs/architecture.md) for how Popcue is built.

## License

[MIT](LICENSE)
