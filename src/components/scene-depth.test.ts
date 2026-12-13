import { describe, expect, it } from "vitest";
import { BOUNDARY_Y, RESIDENT_Y, SELECTION_Y } from "./sceneDepth";
import { buildWorld } from "../simulation/world";
import { printLayers } from "./atlas";

describe("scene depth layers", () => {
  it("prints public spaces over streets and venue interiors last", () => {
    const { world } = buildWorld(1884);
    const layers = printLayers(world);
    expect(layers.map(entry => entry.layer)).toEqual(["streets", "squares", "buildings"]);
    expect(layers[0].items).toEqual(world.surfaces.filter(surface => surface.kind === "road"));
    expect(layers[1].items).toEqual(world.publicPlaces);
    expect(layers[2].items).toEqual(world.buildings);
  });

  it("keeps live boundaries, citizens and selection marks above all paper surfaces", () => {
    expect(BOUNDARY_Y).toBeGreaterThan(0);
    expect(RESIDENT_Y).toBeGreaterThan(BOUNDARY_Y);
    expect(SELECTION_Y).toBeGreaterThan(RESIDENT_Y);
  });
});