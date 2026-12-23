import { createRequire } from "node:module";

const { chromium } = createRequire(`${process.cwd()}/e2e/package.json`)("@playwright/test");
const browser = await chromium.launch({ channel: "chrome", headless: false });
const url = "https://www.youtube-nocookie.com/embed/D0pAC2qUCe4?autoplay=1&playsinline=1&rel=0&hl=en";
for (const referer of ["https://it.lets-watch.popcue", "https://it.lets_watch.popcue", undefined]) {
  const page = await browser.newPage();
  await page.goto(url, referer ? { referer } : {});
  await page.waitForTimeout(8000);
  const text = await page.evaluate(() => document.body.innerText.slice(0, 300));
  console.log("RESULT", referer ?? "no referer", JSON.stringify(text));
  await page.close();
}
await browser.close();
