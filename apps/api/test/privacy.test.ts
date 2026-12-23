import { describe, expect, it } from "vitest";
import { createPrivacyPage } from "../src/privacy.ts";

const app = createPrivacyPage("Jane Doe <jane@example.com>");

const german = { language: "de", title: "Datenschutzerklärung für Popcue", other: "?language=en" };
const english = { language: "en", title: "Privacy policy for Popcue", other: "?language=de" };

describe("GET /privacy", () => {
  it.each([
    { asked: "German", path: "/privacy", header: "de-AT,de;q=0.9,en;q=0.8", expected: german },
    { asked: "English", path: "/privacy", header: "en-US,en;q=0.9,de;q=0.8", expected: english },
    { asked: "neither", path: "/privacy", header: "fr-FR,fr;q=0.9", expected: english },
    { asked: "nothing", path: "/privacy", header: undefined, expected: english },
    { asked: "German by address", path: "/privacy?language=de", header: "en", expected: german },
    { asked: "English by address", path: "/privacy?language=en", header: "de", expected: english },
  ])(
    "answers in $expected.language with a link to the other version when asked for $asked",
    async ({ path, header, expected }) => {
      const response = await app.request(path, {
        headers: header === undefined ? {} : { "accept-language": header },
      });

      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toContain("text/html");
      const page = await response.text();
      expect(page).toContain(`<html lang="${expected.language}">`);
      expect(page).toContain(`<h1>${expected.title}</h1>`);
      expect(page).toContain(`href="${expected.other}"`);
    },
  );

  it.each(["de", "en"])("names the contact of the server in %s", async (language) => {
    const response = await app.request(`/privacy?language=${language}`);

    const page = await response.text();
    expect(page).toContain("Jane Doe &lt;jane@example.com&gt;");
    expect(page).not.toContain("{{");
  });
});
