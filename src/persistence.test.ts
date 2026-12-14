import { afterEach, describe, expect, it, vi } from "vitest";
import { clearSavedWorld, loadWorld, saveWorld } from "./persistence";
import { FlatworldSimulation } from "./simulation/simulation";
import type { FlatworldSaveV2, FlatworldSaveV3 } from "./types";

function town(): FlatworldSaveV3 {
  const sim = new FlatworldSimulation();
  sim.createResident({ name: "Augusta", sides: 8, color: "#336688", rim: "double" });
  sim.cutAt({ x: 36, z: 12 });
  sim.sealAt({ x: 36, z: 12 });
  sim.lift(18);
  sim.reinsert(18, { x: 36, z: 18 });
  sim.lift(20);
  return {
    version: 3,
    savedAt: new Date().toISOString(),
    simulation: sim.save(),
    session: {
      mode: "explore", cameraMode: "follow", followedResidentId: 18, selectedResidentId: 18,
      playerResidentIds: [20], lastControlledResidentId: 20, quality: "auto",
      cameraPose: { position: [2, 40, 3], target: [2, 0, 3], projection: "perspective" }
    }
  };
}

// Model the distinct open, request and transaction events without a browser dependency.
function storage(entries: unknown[], outcome: "complete" | "abort" | "blocked" = "complete") {
  const operation = (result: unknown) => {
    const request = { result, onsuccess: undefined as (() => void) | undefined };
    queueMicrotask(() => {
      request.onsuccess?.();
      queueMicrotask(() => outcome === "abort" ? tx.onabort() : tx.oncomplete());
    });
    return request;
  };
  const store = {
    getAll: vi.fn(() => operation(entries)),
    put: vi.fn(() => operation("latest")),
    delete: vi.fn(() => operation(undefined))
  };
  const tx = { objectStore: () => store, oncomplete: () => {}, onabort: () => {} };
  const database = { close: vi.fn(), transaction: vi.fn(() => tx) };
  const open = vi.fn(() => {
    const request = { result: database, onsuccess: () => {}, onblocked: () => {} };
    queueMicrotask(() => {
      if (outcome === "blocked") request.onblocked();
      request.onsuccess();
    });
    return request;
  });
  vi.stubGlobal("indexedDB", { open });
  return { open, store, database };
}

afterEach(() => vi.unstubAllGlobals());

describe("town storage", () => {
  it("round-trips a V3 town with remembered residents, changed walls and camera", async () => {
    const save = town();
    const { store } = storage([save]);
    await saveWorld(save);
    expect(store.put).toHaveBeenCalledWith(save, "latest");
    expect(await loadWorld()).toEqual({ kind: "v3", save });
  });

  it("accepts pre-ledger V3 towns and protects malformed ledgers from overwrite", async () => {
    const save = town();
    const ledger = save.simulation.economy!;
    delete save.simulation.economy;
    storage([save]);
    expect(await loadWorld()).toEqual({ kind: "v3", save });
    for (const patch of [
      { accounts: ledger.accounts.slice(1) }, { meals: -1 }, { readers: [] },
      { market: { ...ledger.market, vendor: 300 } },
      ...[{ pence: NaN }, { pantry: 400 }, { parcel: { kind: "print", target: 999, units: 1 } }].map(change =>
        ({ accounts: [{ ...ledger.accounts[0], ...change }, ...ledger.accounts.slice(1)] }))
    ]) {
      const { store } = storage([{ ...save, simulation: { ...save.simulation, economy: { ...ledger, ...patch } } }]);
      expect(await loadWorld()).toEqual({ kind: "legacy" });
      expect(store.put).not.toHaveBeenCalled();
    }
  });

  it("accepts earlier camera modes and leaves repairable V2 geometry to the simulation", async () => {
    const newer = town();
    const save: FlatworldSaveV2 = {
      ...newer, version: 2,
      simulation: { ...newer.simulation, version: 2, generatorVersion: 2 },
      session: { ...newer.session, cameraMode: "chase" }
    };
    const portal = save.simulation.portals[0];
    save.simulation.walls.push({ id: 800, a: portal.a, b: portal.b, buildingId: portal.regionB });
    storage([save]);
    expect(await loadWorld()).toEqual({ kind: "v2", save });
  });

  it("distinguishes an empty slot from malformed data and leaves invalid values untouched", async () => {
    storage([]);
    expect(await loadWorld()).toBeUndefined();
    const save = town();
    const sim = save.simulation;
    const corrupt = (patch: object) => ({ ...save, simulation: { ...sim, ...patch } });
    for (const value of [
      null, undefined, "town", { ...save, version: 4 }, { ...save, session: undefined },
      { ...save, session: { ...save.session, selectedResidentId: 99 } },
      { ...save, session: { ...save.session, cameraPose: { position: [0, 5] } } },
      corrupt({ generatorVersion: 2 }), corrupt({ portals: [null] }), corrupt({ events: [{}] }),
      corrupt({ walls: [...sim.walls, sim.walls[0]] }), corrupt({ tick: NaN }),
      corrupt({ residents: Array(20) }), corrupt({ residents: [...sim.residents].reverse() }),
      ...[{ position: { x: Infinity, z: 0 } }, { needs: null }, { memories: [null] }, { sides: 1 }].map(
        (change) => corrupt({ residents: [{ ...sim.residents[0], ...change }, ...sim.residents.slice(1)] })
      )
    ]) {
      const { store } = storage([value]);
      expect(await loadWorld()).toEqual({ kind: "legacy" });
      expect(store.put).not.toHaveBeenCalled();
      expect(store.delete).not.toHaveBeenCalled();
    }
  });

  it("refuses to replace a save with an inconsistent simulation snapshot", async () => {
    const save = town();
    const { open } = storage([save]);
    save.simulation.residents[0].id = 18;
    await expect(saveWorld(save)).rejects.toThrow("previous save");
    expect(open).not.toHaveBeenCalled();
  });

  it("does not acknowledge a request if the transaction later aborts", async () => {
    const save = town();
    const { database } = storage([save], "abort");
    await expect(saveWorld(save)).rejects.toThrow("transaction");
    await expect(loadWorld()).rejects.toThrow("transaction");
    await expect(clearSavedWorld()).rejects.toThrow("transaction");
    expect(database.close).toHaveBeenCalledTimes(3);
  });

  it("rejects a blocked open and closes any late connection without writing", async () => {
    const { database } = storage([], "blocked");
    await expect(saveWorld(town())).rejects.toThrow("Close other Flatland tabs");
    expect(database.close).toHaveBeenCalledOnce();
    expect(database.transaction).not.toHaveBeenCalled();
  });
});
