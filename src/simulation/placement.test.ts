import { describe, expect, it } from "vitest";
import { DimensionalState } from "../types";
import { collisionRadius, inspectVenue, previewLandingIssue } from "./placement";
import { FlatworldSimulation } from "./simulation";

describe("landing", () => {
  it("fills a sealed Tea Room with three distinct citizens, then follows their new route to the street", () => {
    const sim = new FlatworldSimulation();
    sim.setClock(true);
    const venue = sim.world.buildings.find((candidate) => candidate.id === sim.world.restaurantId)!;
    const inspect = () => inspectVenue(sim.world, venue, sim.snapshot());
    expect(inspect().open).toBe(true);
    expect(sim.sealAt(venue.entrance.center).ok).toBe(true);
    const ids = [2, 4, 18];
    for (const id of ids) {
      expect(sim.lift(id).ok).toBe(true);
      if (id !== ids[0]) expect(sim.reinsert(id, venue.center).ok).toBe(false);
      expect(sim.drop(id, undefined, true, venue.id).ok).toBe(true);
      expect(inspect().residentIds).not.toContain(id);
      sim.step(0.3);
      expect(sim.takeCompletedDrops()).toEqual([
        expect.objectContaining({ ok: true, message: expect.stringContaining(venue.shortName) })
      ]);
      expect(sim.residents[id].routeStatus).toBe("blocked");
      for (const otherId of inspect().residentIds) {
        if (otherId === id) continue;
        const a = sim.residents[id];
        const b = sim.residents[otherId];
        const distance = Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z);
        expect(distance).toBeGreaterThanOrEqual(collisionRadius(a) + collisionRadius(b));
      }
    }
    expect(inspect()).toMatchObject({ open: false, residentIds: ids, portals: [] });
    const north = { x: venue.center.x, z: venue.center.z - venue.size.z / 2 };
    expect(sim.cutAt(north).ok).toBe(true);
    expect(inspect().open).toBe(true);
    expect(ids.map((id) => sim.residents[id].routeStatus)).toEqual(ids.map(() => "routing"));
    sim.setClock(false);
    const exited = new Set<number>();
    for (let i = 0; i < 600 && exited.size < ids.length; i++) {
      sim.step();
      for (const id of ids) {
        const { position } = sim.residents[id];
        if (position.z < north.z && !exited.has(id)) {
          expect(Math.abs(position.x - north.x)).toBeLessThan(2.2);
          exited.add(id);
        }
      }
    }
    expect(exited.size).toBe(3);
  });

  it("keeps an invalid target off the plane with the same explanation as the pointer preview", () => {
    const sim = new FlatworldSimulation();
    sim.lift(4);
    const actor = sim.residents[4];
    const before = { ...actor.position };
    const targets = [
      sim.residents[18].position, { x: 36, z: 12 }, { x: 68, z: 0 }, { x: 0, z: -100 }, { x: NaN, z: 0 }
    ];
    for (const target of targets) {
      const message = previewLandingIssue(sim.world, sim.getResidentStatics(), sim.snapshot(), actor.id, target);
      expect(message).toBeTruthy();
      expect(sim.drop(actor.id, target)).toEqual({ ok: false, message });
      expect(sim.reinsert(actor.id, target)).toEqual({ ok: false, message });
      expect(actor.dimensionalState).toBe(DimensionalState.OffPlane);
      expect(actor.position).toEqual(before);
    }
    expect(sim.drop(4, undefined, true, -99).ok).toBe(false);
  });

  it("checks the target again as a moving citizen walks into the landing area", () => {
    const sim = new FlatworldSimulation();
    sim.beginControl(18);
    const start = sim.residents[18].position;
    const target = { x: start.x, z: start.z - 4 };
    sim.lift(4);
    expect(sim.drop(4, target).ok).toBe(true);
    for (let i = 0; i < 50; i++) {
      sim.setInput(18, { x: 0, z: i < 24 ? -1 : 0 }, false);
      sim.step();
    }
    expect(sim.takeCompletedDrops()).toEqual([expect.objectContaining({ residentId: 4, ok: false })]);
    expect(sim.residents[4].dimensionalState).toBe(DimensionalState.OffPlane);
    expect(sim.drop(4, { x: 36, z: 18 }).ok).toBe(true);
  });
});
