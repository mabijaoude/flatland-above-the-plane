import { expect, test } from "@playwright/test";

test("the fourth-dimension study is keyboard accessible and links to the Square’s argument", async ({ page }) => {
  await page.goto("/");
  const open = page.getByRole("button", { name: "The 4D analogy", exact: true });
  await open.focus();
  await page.keyboard.press("Enter");
  const study = page.getByRole("dialog", { name: /Flatlanders/ });
  const close = study.getByRole("button", { name: "Close the dimensional study" });
  const read = study.getByRole("button", { name: "Read section 19" });
  await expect(close).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(read).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(close).toBeFocused();

  const position = study.getByRole("slider");
  await position.press("Home");
  await expect(position).toHaveAttribute("aria-valuetext", /Before contact/);
  await position.press("End");
  await expect(position).toHaveAttribute("aria-valuetext", /Passed through/);
  await study.getByRole("button", { name: "Replay" }).click();
  await expect(position).toHaveAttribute("aria-valuetext", /Growing|Widest section|Shrinking/);
  await study.getByRole("button", { name: "Pause" }).click();
  await page.keyboard.press("Escape");
  await expect(study).not.toBeVisible();
  await open.click();
  await read.click();
  await expect(page.locator("iframe")).toHaveClass("is-ready");
  await expect(page.getByRole("combobox", { name: "Go to a chapter" })).toHaveValue("chap19");
});

test.describe("the handheld study", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
  test("scrubbing to the widest section keeps both drawings in view through rotation", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "The 4D analogy", exact: true }).tap();
    const study = page.getByRole("dialog", { name: /Flatlanders/ });
    const position = study.getByRole("slider");
    await position.tap();
    for (const viewport of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
      await page.setViewportSize(viewport);
      await expect(position).toHaveAttribute("aria-valuetext", /Widest section/);
      await expect(position).toBeInViewport({ ratio: 1 });
      await expect(study.getByRole("figure").first()).toBeInViewport({ ratio: 1 });
      await expect(study.getByRole("figure").last()).toBeInViewport({ ratio: 1 });
      expect(await study.evaluate(dialog => dialog.scrollWidth <= dialog.clientWidth)).toBe(true);
    }
    await study.getByRole("button", { name: "Close the dimensional study" }).tap();
    await expect(study).not.toBeVisible();
  });
});
