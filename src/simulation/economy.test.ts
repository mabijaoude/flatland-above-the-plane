import { describe, expect, it } from "vitest";
import { collisionRadius } from "./placement";
import { wallCollision } from "./geometry";
import { FlatworldSimulation } from "./simulation";
import { marketAvailability, prices } from "./economy";

function advance(sim: FlatworldSimulation, ticks: number) {
  for (let i = 0; i < ticks; i++) sim.step();
}

describe("town economy", () => {
  it("requires physical collection, an open route and delivery before paying the courier", () => {
    const sim = new FlatworldSimulation(1884);
    const courier = sim.residents.find(r => r.role === "courier-surveyor")!;
    const a = sim.economy.accounts[courier.id];
    const clinic = sim.world.buildings.find(b => b.id === a.parcel!.target)!;
    const reader = sim.economy.readers.find(r => r.venueId === clinic.id)!;
    const cash = a.pence;
    expect(a.parcel?.units).toBe(0);
    expect(sim.snapshot().telemetry[courier.id].deliveryRoute?.length).toBeGreaterThan(0);
    advance(sim, 200);
    expect(a.parcel?.units).toBe(5);
    expect(sim.economy.sheets).toBe(5);
    expect(sim.sealAt(clinic.entrance.center).ok).toBe(true);
    advance(sim, 1500);
    expect(courier.routeStatus).toBe("blocked");
    expect(a.pence).toBe(cash);
    expect(reader.sheets).toBe(0);
    expect(a.parcel?.units).toBe(5);
    expect(sim.undoIntervention().ok).toBe(true);
    for (let i = 0; i < 2000 && a.parcel?.units; i++) sim.step();
    expect(a.pence).toBe(cash + 2);
    expect(reader.sheets).toBe(5);
    expect(sim.events.filter(e => e.type === "trade" && e.summary.includes("delivers") && e.actors.includes(courier.id))).toHaveLength(1);
  }, 15_000);

  it("keeps the cargo with a lifted carrier and remembers the market, balances and patrol after reload", () => {
    const sim = new FlatworldSimulation();
    expect(sim.ringMarket().ok).toBe(true);
    advance(sim, 220);
    const id = sim.economy.accounts.findIndex(a => a.parcel?.kind === "print");
    expect(sim.lift(id).ok).toBe(true);
    const save = sim.save();
    const restored = new FlatworldSimulation();
    restored.load(save);
    expect(restored.economy).toEqual(save.economy);
    expect(restored.ringMarket().ok).toBe(false);
    advance(restored, 1100);
    expect(restored.economy.accounts[id]).toEqual(save.economy!.accounts[id]);
    expect(restored.economy.accounts[id].parcel?.units).toBe(5);
    expect(restored.economy.accounts.filter(a => a.parcel?.kind === "print")).toHaveLength(1);
    expect(restored.economy.market.sales).toBeGreaterThan(0);
    expect(save.economy!.market.sales).toBe(0);
    const patrol = restored.residents.find(r => r.scheduleTemplate === "route-worker" && r.id !== id)!;
    expect(patrol.routeWorkerStop).toBeGreaterThan(0);
    sim.load(restored.save());
    expect(sim.residents[patrol.id].routeWorkerStop).toBe(patrol.routeWorkerStop);
  }, 15_000);

  it("never sells from an unattended stall or a frozen clock", () => {
    const sim = new FlatworldSimulation();
    const e = sim.economy;
    expect(marketAvailability(e, 419)).toMatch(/07:00/);
    expect(marketAvailability(e, 1080)).toMatch(/18:00/);
    expect(sim.ringMarket().ok).toBe(true);
    sim.lift(e.market.vendor);
    sim.setClock(true, 16);
    const frozen = structuredClone(e);
    advance(sim, 100);
    expect(e).toEqual(frozen);
    sim.setClock(false);
    advance(sim, 130);
    expect(sim.events.some(event => event.summary.includes("waits in the square"))).toBe(true);
    expect(e.market.sales).toBe(0);
    expect(sim.ringMarket().ok).toBe(false);
  }, 15_000);

  it("prices scarce stock higher and transfers money only once for each sale", () => {
    const sim = new FlatworldSimulation();
    const e = sim.economy;
    const total = () => e.accounts.reduce((sum, a) => sum + a.pence, 0);
    const before = total();
    expect(prices({ ...e, provisions: 1 }).provisions).toBeGreaterThan(prices(e).provisions);
    expect(prices({ ...e, meals: 1 }).meals).toBeGreaterThan(prices(e).meals);
    sim.ringMarket();
    advance(sim, 2000);
    const shoppers = e.accounts.filter(a => a.marketVisit === sim.day);
    expect(e.market.sales).toBeGreaterThan(1);
    expect(e.market.sales).toBe(shoppers.length);
    expect(e.takings).toBe(e.market.sales);
    expect(total()).toBe(before + e.wages - e.takings);
  }, 15_000);

  it("preserves a parcel after the counter closes and resumes the same order in the morning", () => {
    const sim = new FlatworldSimulation();
    const save = sim.save();
    const courier = save.economy!.accounts.findIndex(a => a.parcel?.kind === "print");
    const order = save.economy!.accounts[courier].parcel!;
    order.units = 5;
    save.timeMinutes = 1320;
    sim.load(save);
    advance(sim, 1000);
    expect(sim.residents[courier].goal).toBe("home");
    expect(sim.economy.accounts[courier].parcel).toEqual(order);
    const morning = sim.save();
    morning.day = morning.economy!.day = 2;
    morning.timeMinutes = 490;
    sim.load(morning);
    expect(sim.residents[courier].destinationBuildingId).toBe(order.target);
    advance(sim, 2700);
    expect(sim.events.filter(e => e.actors.includes(courier) && e.summary.includes("delivers"))).toHaveLength(1);
  }, 15_000);

  it("slides a circular footprint around an exposed corner without crossing the wall", () => {
    const sim = new FlatworldSimulation();
    const r = sim.residents[8];
    const archive = sim.world.buildings.find(b => b.kind === "archive")!;
    const x = archive.center.x + archive.size.x / 2;
    const z = archive.center.z + archive.size.z / 2;
    const radius = collisionRadius(r);
    sim.beginControl(r.id);
    r.position = { x: x + 0.8 * radius, z: z + 0.6 * radius };
    sim.setInput(r.id, { x: -1, z: 0.4 }, false);
    for (let frame = 0; frame < 12; frame++) {
      sim.step();
      expect(wallCollision(r.position, radius, sim.world.walls)).toBe(false);
    }
    expect(r.position.z).toBeGreaterThan(z + radius * 0.8);
  });

  it("keeps accelerated market and carrier movements deterministic", () => {
    const normal = new FlatworldSimulation();
    const fast = new FlatworldSimulation();
    normal.ringMarket();
    fast.ringMarket();
    fast.setClock(false, 16);
    advance(normal, 1600);
    advance(fast, 100);
    expect(fast.economy).toEqual(normal.economy);
    expect(fast.snapshot().data).toEqual(normal.snapshot().data);
  }, 15_000);

  it("gives old towns and newly created citizens independent accounts", () => {
    const sim = new FlatworldSimulation();
    const save = sim.save();
    delete save.economy;
    sim.load(save);
    sim.createResident({ name: "Erin", rim: "plain", color: "#216443", sides: 5 });
    expect(sim.economy.accounts).toHaveLength(sim.residents.length);
    expect(new Set(sim.economy.accounts).size).toBe(sim.residents.length);
    expect(sim.economy.accounts.at(-1)?.pence).toBeGreaterThan(0);
  });

  it("varies destinations, staffs the kitchen, and pairs only neighbours who arrive together", () => {
    const sim = new FlatworldSimulation();
    const stops = new Set<string>();
    const staff = new Set<number>();
    const speakers = new Set<number>();
    let lastEvent = 0;
    for (let tick = 0; tick < 11500; tick += 25) {
      advance(sim, 25);
      for (const r of sim.residents) {
        if (r.routeStatus === "arrived") stops.add(r.id + "/" + r.destinationName);
        if (r.action === "Work" && r.destinationBuildingId === sim.world.restaurantId) staff.add(r.id);
      }
      for (const event of sim.events) {
        if (event.id <= lastEvent) continue;
        lastEvent = event.id;
        if (event.type !== "encounter") continue;
        const [a, b] = event.actors.map(id => sim.residents[id]);
        expect(a.destinationName).toBe(b.destinationName);
        expect(a.action).toBe("Socialize");
        expect(b.action).toBe("Socialize");
        expect(speakers.has(a.id) || speakers.has(b.id)).toBe(false);
        speakers.add(a.id).add(b.id);
      }
    }
    expect(stops.size).toBeGreaterThan(70);
    expect(staff.size).toBeGreaterThanOrEqual(2);
    expect(speakers.size).toBeGreaterThanOrEqual(4);
    expect(sim.economy.deliveries).toBeGreaterThan(1);
    expect(sim.economy.purchases).toBeGreaterThan(5);
    expect(sim.residents.every(r => r.routeStatus === "arrived")).toBe(true);
    advance(sim, 300);
    expect(sim.day).toBe(2);
    expect(sim.economy.deliveries).toBe(0);
    expect(sim.economy.purchases).toBe(0);
  }, 30_000);
});
