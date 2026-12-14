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
async function visit(viewport = { width: 1440, height: 900 }, touch = false) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, reducedMotion: "reduce", hasTouch: touch, isMobile: touch });
  const config = await context.request.get(new URL("/runtime-config.json", baseURL).href);
  if (!config.ok() || (await config.json()).analytics.enabled !== false) {
    throw new Error("Use a development server with Analytics disabled.");
  }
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
  const press = name => town.getByRole("button", { name, exact: true }).click();
  await press("Explore freely");
  await expect(town.locator("#flatworld-canvas canvas")).toBeVisible();
  await press("Market");
  await press("Ring the market bell");
  await town.getByRole("combobox", { name: "Town speed" }).selectOption("4");
  // Both parcels are on the road at this time in the default town.
  await town.locator(".market-ledger .eyebrow").filter({ hasText: /09:3[5-9]|09:4[0-5]/ }).waitFor();
  await press("Pause town clock");
  await town.getByRole("combobox", { name: "Town speed" }).selectOption("1");
  await expect(town.getByText("Carrying 5 sheets", { exact: true })).toBeVisible();
  await capture(town, "v2.1-ledger");
  await press("Follow Soren Abbott");
  await capture(town, "v2.1-follow");
  await town.context().close();

  const phone = await visit({ width: 390, height: 844 }, true);
  const tap = name => phone.getByRole("button", { name, exact: true }).tap();
  await tap("Explore freely");
  await tap("Open town controls");
  await capture(phone, "v2.1-menu");
  await tap("Market & deliveries");
  await capture(phone, "v2.1-touch");
  await phone.context().close();
  if (errors.length) throw new Error(`Application errors during capture: ${errors.join("; ")}`);
} finally {
  await browser.close();
}
