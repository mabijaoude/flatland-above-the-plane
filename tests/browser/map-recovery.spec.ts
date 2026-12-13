import { expect, test } from "@playwright/test";

test("WebGL failure leaves reading and the town available, with an in-place retry", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
      configurable: true,
      value(this: HTMLCanvasElement, ...args: unknown[]) {
        if (args[0] === "webgl2") {
          Object.defineProperty(HTMLCanvasElement.prototype, "getContext", { value: original, configurable: true });
          return null;
        }
        return Reflect.apply(original, this, args);
      }
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Explore freely", exact: true }).click();
  const retry = page.getByRole("button", { name: "Retry graphics" });
  await expect(retry).toBeVisible();
  await expect(page.getByLabel("Read-only map of Flatland")).toBeVisible();
  await page.getByRole("button", { name: "Pause town clock" }).click();
  await page.getByRole("button", { name: "Read Flatland", exact: true }).click();
  await expect(page.locator("iframe")).toHaveClass("is-ready");
  await page.getByRole("button", { name: "Close the book" }).click();
  await retry.click();
  const canvas = page.locator("#flatworld-canvas canvas");
  await expect(canvas).toBeVisible();
  await expect(page.getByRole("button", { name: "Resume town clock" })).toBeVisible();

  await expect.poll(() => canvas.evaluate(element => (element as HTMLCanvasElement).width)).toBeGreaterThan(300);
  await canvas.evaluate(element => {
    const gl = (element as HTMLCanvasElement).getContext("webgl2");
    const extension = gl?.getExtension("WEBGL_lose_context");
    if (extension) extension.loseContext();
    else element.dispatchEvent(new Event("webglcontextlost", { cancelable: true }));
  });
  await expect(retry).toBeVisible();
  await retry.click();
  await expect(canvas).toBeVisible();
  await expect.poll(() => canvas.evaluate(element => (element as HTMLCanvasElement).width)).toBeGreaterThan(300);
  expect(errors).toEqual([]);
});