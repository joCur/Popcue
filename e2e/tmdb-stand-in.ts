import { createTmdbStandIn } from "@popcue/movies/fixtures";
import { filmsOnServer } from "./invented-films.ts";

// Loaded into the server before it starts, so that it never reaches the network.
globalThis.fetch = createTmdbStandIn(filmsOnServer).fetch;
