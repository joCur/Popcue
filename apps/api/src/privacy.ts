import { type AppLanguage, appLanguages } from "@popcue/contracts";
import { Hono } from "hono";
import { html } from "hono/html";
import { type LanguageVariables, languageDetector } from "hono/language";
import de from "./locales/de.json" with { type: "json" };
import en from "./locales/en.json" with { type: "json" };

const texts: Record<AppLanguage, typeof en.privacy> = { en: en.privacy, de: de.privacy };

const styles = html`<style>
  :root {
    color-scheme: light dark;
  }
  body {
    margin: 0 auto;
    max-width: 40rem;
    padding: 2rem 1.25rem 4rem;
    font: 1.0625rem / 1.5 system-ui, sans-serif;
    background: light-dark(#ffffff, #0c0d0e);
    color: light-dark(#111213, #f3f4f5);
    overflow-wrap: break-word;
  }
  h1 {
    margin: 0 0 0.5rem;
    font-size: 2rem;
    line-height: 1.2;
  }
  h2 {
    margin: 2rem 0 0.25rem;
    font-size: 1.25rem;
    line-height: 1.3;
  }
  p {
    margin: 0 0 1rem;
  }
  .note {
    color: light-dark(#5b6065, #a2a8ad);
  }
  a {
    color: light-dark(#2f6fe0, #8ab0f5);
  }
</style>`;

// A page of its own instead of a screen of the app, so that it can be read without the app and
// without JavaScript.
export function createPrivacyPage(contact: string) {
  return new Hono<{ Variables: LanguageVariables }>().get(
    "/privacy",
    languageDetector({
      order: ["querystring", "header"],
      lookupQueryString: "language",
      supportedLanguages: [...appLanguages],
      fallbackLanguage: "en",
      caches: false,
    }),
    (c) => {
      const language: AppLanguage = c.get("language") === "de" ? "de" : "en";
      const otherLanguage: AppLanguage = language === "de" ? "en" : "de";
      const text = texts[language];

      c.header("Vary", "Accept-Language");
      return c.html(html`<!doctype html>
        <html lang="${language}">
          <head>
            <meta charset="utf-8" />
            <meta name="viewport" content="width=device-width, initial-scale=1" />
            <title>${text.title}</title>
            ${styles}
          </head>
          <body>
            <h1>${text.title}</h1>
            <p class="note">
              ${text.updated} ·
              <a href="?language=${otherLanguage}" hreflang="${otherLanguage}" lang="${otherLanguage}"
                >${text.otherLanguage}</a
              >
            </p>
            <p>${text.intro}</p>
            ${Object.values(text.sections).map(
              (section) => html`<h2>${section.title}</h2>
                <p>${section.text.replace("{{contact}}", () => contact)}</p>`,
            )}
          </body>
        </html>`);
    },
  );
}
