import { expect, test, type Page } from "@playwright/test";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

test.use({ reducedMotion: "reduce" });

async function enterTown(page: Page) {
  await page.goto("/");
  await button(page, "Explore freely").click();
  await button(page, "Pause town clock").click();
  await expect(page.locator("#flatworld-canvas canvas")).toBeVisible();
}

test("navigate by keyboard, ring once and reopen the same market from local storage", async ({ page }) => {
  await enterTown(page);
  const menu = button(page, "Open town controls");
  await menu.click();
  await expect(button(page, "Town")).toBeFocused();
  await button(page, "View & pace").click();
  await button(page, "8×").click();
  await expect(page.getByRole("combobox", { name: "Town speed" })).toHaveValue("8");
  await button(page, "Library").click();
  await expect(button(page, "The 4D analogy")).toBeVisible();
  await expect(button(page, "Read the book")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await menu.click();
  await button(page, "Market & deliveries").click();
  await expect(page.getByRole("heading", { name: "The town ledger" })).toBeVisible();
  await button(page, "Ring the market bell").click();
  await expect(button(page, "Follow Aster Bell")).toBeVisible();
  await expect(button(page, "Ring the market bell")).toHaveCount(0);
  await page.keyboard.press("l");
  await expect(button(page, "Market")).toBeFocused();
  await menu.click();
  await button(page, "Save current town").click();
  await expect(page.getByText("Saved in this browser.", { exact: true })).toBeVisible();
  await page.reload();
  await button(page, "Market").click();
  await expect(button(page, "Follow Aster Bell")).toBeVisible();
  await expect(button(page, "Ring the market bell")).toHaveCount(0);
});

test("connect stock, delivery filters, a real journey and native vision", async ({ page }) => {
  await enterTown(page);
  await button(page, "Buildings").click();
  await page.getByLabel("Choose building").selectOption({ label: "Clinic" });
  await page.getByRole("button", { name: /Soren Abbott.*delivery due.*Ledger/ }).click();
  await expect(button(page, "Follow Soren Abbott")).toBeVisible();
  await button(page, "Close market").click();
  await page.keyboard.press("Control+k");
  await button(page, "Deliveries").click();
  await expect(button(page, "Follow Opal Pike")).toHaveCount(0);
  await expect(button(page, "Follow Dorian Eames")).toBeVisible();
  await button(page, "Locate Soren Abbott in Survey").click();
  await expect(page.getByRole("progressbar", { name: "Journey progress" })).toBeVisible();
  await page.keyboard.press("v");
  await expect(page.getByRole("region", { name: "Strict native vision" })).toBeVisible();
  await expect(button(page, "Resume their journey")).toBeVisible();
  await page.keyboard.press("p");
  await expect(button(page, "Resume their journey")).toHaveCount(0);
  await button(page, "Return to follow").click();
  await expect(button(page, "Pause town clock")).toBeVisible();
});

test("review, change and confirm a precise point, then land at a named entrance", async ({ page }) => {
  await enterTown(page);
  await button(page, "Find citizen").click();
  await button(page, "Pick up Soren Abbott").click();
  const destination = page.getByLabel("Landing destination");
  await expect(destination.locator("option", { hasText: "House 12 interior" })).toHaveCount(1);
  await page.getByRole("button", { name: /Choose exact spot/ }).click();
  const canvas = page.locator("#flatworld-canvas canvas");
  await canvas.click();
  await expect(page.getByRole("button", { name: /Place at selected spot/ })).toBeEnabled();
  await button(page, "Choose again").click();
  await expect(button(page, "Choose again")).toHaveCount(0);
  await canvas.click();
  await expect(button(page, "Choose again")).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(button(page, "Choose again")).toHaveCount(0);
  await expect(page.getByText(/Soren Abbott has returned/)).toBeVisible();
  await button(page, "Find citizen").click();
  await button(page, "Pick up Opal Pike").click();
  await page.getByRole("button", { name: /Choose exact spot/ }).click();
  await destination.selectOption({ label: "East Garden" });
  await expect(page.getByText("East Garden selected.")).toBeVisible();
  await button(page, "Choose again").click();
  await destination.selectOption({ label: "House 12 entrance" });
  await expect(page.getByText("House 12 entrance selected.")).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.getByText(/Opal Pike has returned/)).toBeVisible();
  await button(page, "Buildings").click();
  await page.getByLabel("Choose building").selectOption({ label: "House 12" });
  await expect(button(page, "Follow Opal Pike")).toBeVisible();
});

for (const viewport of [{ width: 360, height: 740 }, { width: 844, height: 390 }]) {
  test.describe(`Touch at ${viewport.width}×${viewport.height}`, () => {
    test.use({ isMobile: true, hasTouch: true, viewport });
    test("switch menu sections and follow a delivery without losing the map", async ({ page }) => {
      await enterTown(page);
      await button(page, "Open town controls").tap();
      await button(page, "Library").tap();
      await expect(button(page, "Source & context")).toBeVisible();
      await button(page, "View & pace").tap();
      await button(page, "4×").tap();
      await button(page, "Town").tap();
      await button(page, "Market & deliveries").tap();
      const ledger = page.getByRole("complementary", { name: "The town ledger" });
      const panel = (await ledger.boundingBox())!;
      expect(panel.x + panel.width).toBeLessThanOrEqual(viewport.width + 1);
      expect(panel.y + panel.height).toBeLessThanOrEqual(viewport.height + 1);
      await expect.poll(async () => {
        const map = (await page.locator("#flatworld-canvas canvas").boundingBox())!;
        return map.x + map.width <= panel.x + 2 || map.y + map.height <= panel.y + 2;
      }).toBe(true);
      await button(page, "Ring the market bell").tap();
      await button(page, "Follow Soren Abbott").tap();
      await expect(ledger).toHaveCount(0);
      await expect(button(page, "Stop following")).toBeVisible();
      await expect(page.getByRole("progressbar", { name: "Journey progress" })).toBeVisible();
      await button(page, "View through their eyes").tap();
      await button(page, "Return to follow").tap();
      await button(page, "Stop following").tap();
      await expect(button(page, "Find citizen")).toBeVisible();
    });
  });
}
