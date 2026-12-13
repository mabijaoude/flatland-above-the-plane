import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
const runtime = JSON.parse(readFileSync(new URL("../../public/runtime-config.json", import.meta.url), "utf8"));

async function simulate(page: Page, region: string) {
  const requests: string[] = [];
  await page.route(/https:\/\/[^/]*(googletagmanager|google-analytics)\.com\//, route => {
    requests.push(route.request().url());
    return route.fulfill({ contentType: "text/javascript", body: "" });
  });
  await page.route("**/runtime-config.json", route => route.fulfill({
    json: { analytics: { ...runtime.analytics, enabled: true, provider: "ga4", measurementId: "G-TEST1" } }
  }));
  await page.route("**/privacy/region", route => region === "failure" ? route.abort() : route.fulfill({
    json: { consentMode: "regional-basic", region, policyVersion: 1, requiresConsent: region !== "general",
      analyticsDefault: region === "general" ? "granted" : "denied" }
  }));
  await page.goto("/?omit=private#hidden");
  return requests;
}

test("general activates without interaction and a decline persists on reload", async ({ page }) => {
  const requests = await simulate(page, "general");
  await expect.poll(() => requests.length).toBe(1);
  const dialog = page.getByRole("dialog", { name: "Analytics choices" });
  await expect(dialog).toBeHidden();
  const queue = await page.evaluate(() => {
    const command = window.dataLayer.find(item => item[0] === "config")!;
    return { kind: Object.prototype.toString.call(command), settings: command[2], choice: localStorage.getItem("flatland-analytics") };
  });
  expect(queue.kind).toBe("[object Arguments]");
  expect(queue.choice).toBeNull();
  expect(queue.settings.page_location).toBe(new URL(page.url()).origin + "/");
  await page.getByRole("button", { name: "Analytics choices" }).click();
  await dialog.getByText("Decline", { exact: true }).click();
  await page.reload();
  await page.getByRole("button", { name: "Analytics choices" }).click();
  await expect(dialog).toContainText("You have declined");
  expect(requests).toHaveLength(1);
});

for (const region of ["protected", "unknown", "failure"]) {
  test(region + " waits for an explicit acceptance", async ({ page }) => {
    const requests = await simulate(page, region);
    const dialog = page.getByRole("dialog", { name: "Analytics choices" });
    await expect(dialog).toBeVisible();
    expect(requests).toHaveLength(0);
    expect((await page.context().cookies()).some(c => c.name.startsWith("_ga"))).toBe(false);
    await dialog.getByRole("button", { name: "Accept" }).click();
    await expect.poll(() => requests.length).toBe(1);
    await expect(dialog).toBeHidden();
  });
}

test("the phone control is reachable on both the opening and town screens", async ({ browser }) => {
  const page = await browser.newPage({ hasTouch: true, isMobile: true, viewport: { width: 360, height: 740 } });
  try {
    const requests = await simulate(page, "general");
    await expect.poll(() => requests.length).toBe(1);
    const choices = page.getByRole("button", { name: "Analytics choices" });
    await expect(choices).toBeInViewport({ ratio: 1 });
    await choices.tap();
    await page.getByRole("button", { name: "Decline" }).tap();
    await page.getByRole("button", { name: "Explore freely" }).tap();
    await choices.tap();
    await expect(page.getByText("You have declined Analytics.")).toBeVisible();
    await expect(page.getByRole("link", { name: /privacy notice/ })).toHaveAttribute("href", "/privacy.html");
  } finally { await page.close(); }
});
