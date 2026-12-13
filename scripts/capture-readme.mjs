// Capture the real application in fresh, disposable browser contexts.
// No user profile, saved town, credentials, or browser chrome is captured.
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium, expect } from "@playwright/test";

const baseURL = process.env.SCREENSHOT_BASE_URL;
if (!baseURL || !/^https?:\/\//.test(baseURL)) {
  throw new Error("Set SCREENSHOT_BASE_URL to an already running development application. This script does not start a server.");
}
const output = fileURLToPath(new URL("../docs/images/", import.meta.url));
await mkdir(output, { recursive: true });
const browser = await chromium.launch({
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined
});
const errors = [];
async function visit(viewport = { width: 1440, height: 900 }) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, reducedMotion: "reduce" });
  const page = await context.newPage();
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(baseURL);
  await page.getByRole("button", { name: "Explore freely", exact: true }).waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.locator(".sphere-plate img").evaluate(image => image.decode());
  return page;
}
async function capture(page, name) {
  const dismiss = page.getByRole("button", { name: "Dismiss message", exact: true });
  if (await dismiss.isVisible()) await dismiss.click();
  // Allow camera damping and the GPU frame to settle after the UI action.
  await page.waitForTimeout(1400);
  await page.screenshot({ path: `${output}/${name}.jpg`, type: "jpeg", quality: 88, animations: "disabled" });
  process.stdout.write(`Captured ${name}.jpg\n`);
}
try {
  const town = await visit();
  await capture(town, "v2-title");
  const press = name => town.getByRole("button", { name, exact: true }).click();
  await press("Explore freely");
  await expect(town.locator("#flatworld-canvas canvas")).toBeVisible();
  await capture(town, "v2-town");
  await town.keyboard.press("Control+k");
  await town.getByRole("searchbox").fill("Soren Abbott");
  await press("Pick up Soren Abbott");
  await expect(town.getByText("Soren Abbott is in hand.", { exact: true })).toBeVisible();
  await capture(town, "v2-lift");
  await town.context().close();

  const social = await visit({ width: 1200, height: 630 });
  await social.screenshot({
    path: fileURLToPath(new URL("../public/social-preview.jpg", import.meta.url)),
    type: "jpeg", quality: 90, animations: "disabled"
  });
  if (errors.length) throw new Error(`Application errors during capture: ${errors.join("; ")}`);
} finally {
  await browser.close();
}
