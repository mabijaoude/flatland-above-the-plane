import { test, expect, type Page } from "@playwright/test";
import type { FlatworldSaveV3, WorkerMessage } from "../../src/types";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

async function readSlot(page: Page) {
  return page.evaluate(() => new Promise<FlatworldSaveV3 | undefined>((resolve, reject) => {
    const request = indexedDB.open("flatworld-society", 2);
    request.onsuccess = () => {
      const db = request.result;
      const value = db.transaction("worlds").objectStore("worlds").get("latest");
      value.onsuccess = () => resolve(value.result);
      value.onerror = () => reject(value.error);
      db.close();
    };
    request.onerror = () => reject(request.error);
  }));
}

async function save(page: Page) {
  await button(page, "Open town controls").click();
  await page.getByRole("button", { name: /Save current town/ }).click();
  await expect(page.getByText("Saved in this browser.", { exact: true })).toBeVisible();
  const data = await readSlot(page);
  expect(data?.version).toBe(3);
  return data!;
}

async function openTeaRoom(page: Page) {
  await page.goto("/");
  await button(page, "Explore freely").click();
  await button(page, "Pause town clock").click();
  await button(page, "Buildings").click();
  await page.getByLabel("Choose building").selectOption({ label: "Tea Room" });
  await button(page, "Seal south").click();
  await expect(page.getByText("0 inside · No planar exit")).toBeVisible();
}

async function bring(page: Page, name: string, total: number) {
  await button(page, "Bring a citizen").click();
  await page.getByRole("searchbox").fill(name);
  await button(page, "Pick up " + name).click();
  await expect(page.getByLabel("Landing destination").locator("option:checked")).toHaveText("Tea Room interior");
  await button(page, "Place inside Tea Room").click();
  await expect(page.getByText(total + " inside · No planar exit")).toBeVisible();
}

for (const phone of [false, true]) {
  test.describe(phone ? "Touch" : "Desktop", () => {
    test.use({ reducedMotion: "reduce", ...(phone && { hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } }) });
    test("seal, fill, open another wall and follow a real exit", async ({page}) => {
      test.setTimeout(60000);
      await page.addInitScript(() => {
        class ObservedWorker extends Worker {
          constructor(url: URL | string, options?: WorkerOptions) {
            super(url, options);
            let soren = -1;
            let insideTick: number | undefined;
            let exited = false;
            this.addEventListener("message", ({ data }: MessageEvent<WorkerMessage>) => {
              if (data.type === "ready") soren = data.residents.findIndex(person => person.name === "Soren Abbott");
              if (data.type !== "snapshot" || soren < 0) return;
              const pose = new Float32Array(data.buffer);
              const offset = data.stride * soren;
              if (exited || pose[offset + 4] !== 0) return;
              const [x, z] = pose.subarray(offset, offset + 2);
              if (Math.abs(x + 21) < 7 && Math.abs(z + 18) < 5) {
                insideTick ??= data.tick;
              } else if (insideTick !== undefined) {
                exited = true;
                Object.assign(window, { firstExit: { x, z, ticks: data.tick - insideTick } });
              }
            });
          }
        }
        Object.assign(window, { Worker: ObservedWorker });
      });
      await openTeaRoom(page);
      await bring(page, "Soren Abbott", 1);
      await bring(page, "Iris Judd", 2);
      await bring(page, "Felix Grove", 3);
      await button(page, "Open north").click();
      await expect(page.getByText("3 inside · 1 exit open")).toBeVisible();
      await button(page, "Follow Soren Abbott").click();
      await button(page, "Resume town clock").click();
      await expect(page.getByText("Following Soren Abbott", { exact: true }).first()).toBeAttached();
      // Judge the first outside position in simulation ticks. A busy software
      // renderer may deliver several worker updates between browser paints.
      const exit = await page.waitForFunction(() => (window as Window & {
        firstExit?: { x: number; z: number; ticks: number }
      }).firstExit, undefined, { timeout: 30000 });
      const { x, z, ticks } = (await exit.jsonValue())!;
      expect(Math.abs(x + 21)).toBeLessThan(2.2);
      expect(z).toBeLessThanOrEqual(-23);
      expect(ticks).toBeLessThan(600);
    });
  });
}

test("an interrupted or completed experiment cannot overwrite a committed town", async ({page}) => {
  test.setTimeout(60000);
  await openTeaRoom(page);
  await bring(page, "Soren Abbott", 1);
  const before = await save(page);
  const soren = before.simulation.residents.find(person => person.name === "Soren Abbott")!;
  expect(soren.position).toEqual({x: -21, z: -18});
  for (const complete of [false, true]) {
    await button(page, "Try the Closed Room").click();
    await button(page, "Try walking").click();
    await button(page, "Lift Soren").click();
    await expect(button(page, "Cross the boundary")).toBeEnabled();
    if (complete) {
      await button(page, "Cross the boundary").click();
      await button(page, "Return to the plane").click();
      await expect(page.getByText("Soren is outside.", {exact:true})).toBeVisible();
    }
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
      Reflect.deleteProperty(document, "visibilityState");
    });
    await button(page, "Return to my town").click();
    await expect(button(page, "Resume town clock")).toBeVisible();
    expect(await readSlot(page)).toEqual(before);
  }
  await page.reload();
  await button(page, "Buildings").click();
  await page.getByLabel("Choose building").selectOption({ label: "Tea Room" });
  await expect(page.getByText("1 inside · No planar exit")).toBeVisible();
  await expect(button(page, "Follow Soren Abbott")).toBeVisible();
});


test("returning to the title and looking through a citizen's eyes keep the paused session intact", async ({page}) => {
  await page.goto("/");
  await button(page, "Explore freely").click();
  await button(page, "Pause town clock").click();
  await page.getByRole("button", { name: /Find citizen/ }).click();
  await page.getByRole("searchbox").fill("Soren");
  await button(page, "Follow Soren Abbott").click();
  await button(page, "Show title page").click();
  await button(page, "Return to my town").click();
  await expect(button(page, "Resume town clock")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Soren Abbott" })).toBeVisible();
  await page.getByRole("button", { name: /^Native vision/ }).click();
  await page.getByText("How to read this view").click();
  await expect(page.getByText(/A Flatlander sees a line/)).toBeVisible();
  await button(page, "Return to follow").click();
  await button(page, "Close citizen actions").click();
  await expect(page.getByText("Explore Flatland", { exact: true })).toBeVisible();
});

test.describe("Touch placement", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  test("keep the movement pad under the same thumb when choosing or cancelling a landing", async ({ page }) => {
    await openTeaRoom(page);
    await button(page, "Bring a citizen").tap();
    await page.getByRole("searchbox").fill("Soren");
    await button(page, "Pick up Soren Abbott").tap();
    const pad = page.getByRole("group", { name: "Fly with citizen" });
    for (const viewport of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
      await page.setViewportSize(viewport);
      await expect(pad).toBeInViewport({ ratio: 1 });
      const before = await pad.boundingBox();
      expect(before!.x).toBeGreaterThan(viewport.width / 2);
      await button(page, "Choose spot").tap();
      await expect(button(page, "Cancel exact")).toHaveAttribute("aria-pressed", "true");
      expect(await pad.boundingBox()).toEqual(before);
      await button(page, "Cancel exact").tap();
      await expect(button(page, "Place here")).toBeInViewport({ ratio: 1 });
      expect(await pad.boundingBox()).toEqual(before);
    }
    await button(page, "Place inside Tea Room").tap();
    await expect(page.getByText("1 inside · No planar exit")).toBeVisible();
  });
});
