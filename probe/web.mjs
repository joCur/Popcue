import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";

const { chromium } = createRequire(`${process.cwd()}/e2e/package.json`)("@playwright/test");
mkdirSync("out", { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: false });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
await page.goto("http://localhost:3000/film/1");
await page.getByTestId("play-trailer").click();
for (const shot of [1, 2, 3]) {
  await page.waitForTimeout(6000);
  await page.screenshot({ path: `out/web-${shot}.png` });
  const video = page.frames().at(-1);
  console.log(
    await video.evaluate(() => {
      const element = document.querySelector("video");
      return {
        time: element?.currentTime,
        paused: element?.paused,
        text: document.body.innerText.slice(0, 300),
      };
    }),
  );
}
await browser.close();
