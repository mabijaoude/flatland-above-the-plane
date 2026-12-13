import { expect, test, type Page } from "@playwright/test";
import { DimensionalState, type ExperimentStatus, type WorkerMessage } from "../../src/types";

type Sample = ExperimentStatus & { x: number; z: number; height: number; state: DimensionalState };

// Observe the real simulation before rendering. Each record is a copy, so the
// above-plane crossing can be checked even on a machine that skips a paint.
async function recordRehearsal(page: Page) {
  await page.addInitScript(() => {
    const samples: Sample[] = [];
    class ObservedWorker extends Worker {
      constructor(url: URL | string, options?: WorkerOptions) {
        super(url, options);
        this.addEventListener("message", ({ data }: MessageEvent<WorkerMessage>) => {
          if (data.type !== "snapshot" || !data.experiment) return;
          const index = data.experiment.residentId * data.stride;
          const pose = new Float32Array(data.buffer);
          samples.push({ ...data.experiment, x: pose[index], z: pose[index + 1], height: pose[index + 3], state: pose[index + 4] });
        });
      }
    }
    Object.assign(window, { Worker: ObservedWorker, rehearsalSamples: samples });
  });
}

async function expectEvidence(page: Page, location: string) {
  const evidence = page.locator(".closed-room dl");
  await expect(evidence).toBeVisible();
  await expect(evidence.locator("dt")).toHaveText(["Boundary", "Route in 2D", "Soren"]);
  await expect(evidence.locator("dd")).toHaveText(["Unchanged", "None", location]);
}

test("walking stops at the sealed boundary, then a keyboard-only lift and return leaves it intact", async ({ page }) => {
  await recordRehearsal(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Try the Closed Room", exact: true }).press("Enter");
  const room = page.locator(".closed-room");
  await expect(room.locator("canvas")).toBeVisible();
  const steps = [
    ["Try walking", "Inside"],
    ["Lift Soren", "Inside"],
    ["Cross the boundary", "Above the plane"],
    ["Return to the plane", "Above the plane"]
  ];
  for (const [name, location] of steps) {
    const button = room.getByRole("button", { name, exact: true });
    await expect(button).toBeFocused();
    await expect(button).toBeEnabled();
    await expectEvidence(page, location);
    await page.keyboard.press("Enter");
  }
  await expect(room.getByRole("heading", { name: "Soren is outside." })).toBeVisible();
  await expectEvidence(page, "Outside");

  const samples = await page.evaluate(() => (window as typeof window & { rehearsalSamples: Sample[] }).rehearsalSamples);
  expect(samples.every(sample => sample.boundaryUnchanged && !sample.planarRoute)).toBe(true);
  const { origin, target } = samples[0];
  const blocked = samples.find(sample => sample.stage === "blocked")!;
  expect(blocked.z).toBeLessThan(origin.z);
  expect(blocked.z).toBeGreaterThan(target.z);
  expect(blocked.state).toBe(DimensionalState.OnPlane);
  expect(samples.some(sample => sample.stage === "lifting" && sample.height > 0)).toBe(true);
  const crossing = samples.filter(sample => sample.stage === "crossing");
  expect(crossing.some(sample => sample.z < blocked.z && sample.z > target.z)).toBe(true);
  expect(crossing.every(sample => sample.state === DimensionalState.OffPlane && sample.height > 0)).toBe(true);
  expect(samples.some(sample => sample.stage === "returning" && sample.height > 0)).toBe(true);
  expect(samples.at(-1)).toMatchObject({ stage: "outside", ...target, height: 0, state: DimensionalState.OnPlane });

  const analogy = room.getByRole("button", { name: "Explore the 4D analogy" });
  await expect(analogy).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: /Flatlanders/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(analogy).toBeFocused();
  await page.keyboard.press("Tab");
  const source = room.getByRole("button", { name: "Read section 17" });
  await expect(source).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("iframe")).toHaveClass("is-ready");
  await expect(page.getByRole("combobox", { name: "Go to a chapter" })).toHaveValue("chap17");
  await page.keyboard.press("Escape");
  await expectEvidence(page, "Outside");
  await expect(source).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Explore freely", exact: true })).toBeFocused();
});

test.describe("touch rehearsal", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: "reduce" });
  test("restart and exit while airborne, then finish in landscape with reduced motion", async ({ page }) => {
    await page.goto("/");
    const launch = page.getByRole("button", { name: "Try the Closed Room", exact: true });
    const room = page.locator(".closed-room");
    const press = async (name: string) => {
      const button = room.getByRole("button", { name, exact: true });
      await expect(button).toBeInViewport({ ratio: 1 });
      await button.tap();
    };
    await launch.tap();
    await press("Try walking");
    await press("Lift Soren");
    await expectEvidence(page, "Above the plane");
    await press("Restart experiment");
    await expectEvidence(page, "Inside");
    await press("Try walking");
    await press("Lift Soren");
    await expectEvidence(page, "Above the plane");
    await press("Back to title");
    await launch.tap();
    await expectEvidence(page, "Inside");
    await press("Try walking");
    await press("Lift Soren");
    await page.setViewportSize({ width: 844, height: 390 });
    await press("Cross the boundary");
    await press("Return to the plane");
    await expectEvidence(page, "Outside");
    await expect(room.getByRole("button", { name: "Explore the 4D analogy" })).toBeInViewport({ ratio: 1 });
    await press("Back to title");
    await expect(launch).toBeVisible();
  });
});
