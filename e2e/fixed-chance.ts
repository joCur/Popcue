import type { Page } from "@playwright/test";

// Gives every run of a test the same throws.
export async function fixChance(page: Page) {
  await page.addInitScript(() => {
    let state = 1;
    Math.random = () => {
      state = (state * 1_664_525 + 1_013_904_223) % 2 ** 32;
      return state / 2 ** 32;
    };
  });
}
