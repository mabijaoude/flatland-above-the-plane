import { describe, expect, it } from "vitest";
import { clampSurveyTarget, framingDistance, overview, VERTICAL_FOV } from "./cameraNavigation";

describe("desktop survey camera policy", () => {
  it("keeps mouse panning focused inside the useful town bounds", () => {
    const bounds = { minX: -68, maxX: 68, minZ: -52, maxZ: 52 };

    expect(clampSurveyTarget(bounds, { x: -400, z: 300 })).toEqual({ x: -56, z: 42 });
    expect(clampSurveyTarget(bounds, { x: 14, z: -18 })).toEqual({ x: 14, z: -18 });
  });

});

describe("atlas framing", () => {
  it.each([[390, 510], [844, 335], [1440, 910]])("fits the room and outside target at %d x %d", (w, h) => {
    const distance = framingDistance(w / h, 26, 16.75);
    const height = distance * 2 * Math.tan(VERTICAL_FOV * Math.PI / 360);
    expect(height).toBeGreaterThanOrEqual(16.75);
    expect(height * w / h).toBeGreaterThanOrEqual(26 - 0.001);
  });

  it("moves closer for a short landscape viewport", () => {
    expect(overview(844 / 264).distance).toBeLessThan(overview(1400 / 776).distance * 0.7);
  });

  it("starts a narrow viewport on the occupied market and a wide one at town centre", () => {
    const { x, distance } = overview(390 / 720);
    const halfWidth = distance * Math.tan(VERTICAL_FOV * Math.PI / 360) * 390 / 720;
    expect(x - halfWidth).toBeLessThan(-45);
    expect(x + halfWidth).toBeGreaterThan(0);
    expect(overview(1440 / 920).x).toBe(0);
  });
});