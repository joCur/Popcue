import { createTmdbStandIn } from "@popcue/movies/fixtures";

// Loaded into the server before it starts, so that it never reaches the network.
globalThis.fetch = createTmdbStandIn().fetch;
