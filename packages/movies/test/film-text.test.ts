import { describe, expect, it } from "vitest";
import { createTmdbStandIn, tmdbFilms, tmdbToken } from "../fixtures/index.ts";
import { createTmdbSource, filmText } from "../src/index.ts";

const { english, french } = tmdbFilms;

describe("text of a film", () => {
  it.each([
    {
      name: "is the translation",
      film: english,
      language: "de",
      expected: {
        title: "Der letzte Leuchtturm",
        description: "Ein Leuchtturmwärter findet einen Brief, der hundert Jahre zu spät kommt.",
      },
    },
    {
      name: "is the English one without a translation",
      film: french,
      language: "sv",
      expected: { title: "The River Lantern", description: french.overview },
    },
    {
      name: "is the English one when the translation is empty",
      film: french,
      language: "it",
      expected: { title: "The River Lantern", description: french.overview },
    },
    {
      name: "has the English description when only the title is translated",
      film: english,
      language: "es",
      expected: { title: "El último faro", description: english.overview },
    },
    {
      name: "has the original title when the translation has only a description",
      film: french,
      language: "nl",
      expected: {
        title: "La Lanterne du fleuve",
        description: "Twee zussen dragen een lantaarn de rivier af om hun broer thuis te brengen.",
      },
    },
    {
      name: "has the original title in the original language",
      film: french,
      language: "fr",
      expected: { title: "La Lanterne du fleuve", description: french.overview },
    },
    {
      name: "is the translation of the main country of the language",
      film: french,
      language: "de",
      expected: {
        title: "Die Laterne auf dem Fluss",
        description:
          "Zwei Schwestern tragen eine Laterne den Fluss hinab, um ihren Bruder heimzuholen.",
      },
    },
  ])("$name", async ({ film: { id }, language, expected }) => {
    const source = createTmdbSource({ token: tmdbToken, fetch: createTmdbStandIn().fetch });

    const film = await source.fetchFilm(id);

    expect(film && filmText(film, language)).toEqual(expected);
  });
});
