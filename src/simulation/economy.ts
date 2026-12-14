import { DimensionalState, type SavedResidentV2, type WorldStatic, type Venue } from "../types";

type Parcel = {
  kind: "food" | "print";
  target: number;
  units: number; // zero until the carrier actually reaches the source
};

export type Account = {
  pence: number;
  pantry: number;
  workMinutes: number;
  lastMeal: number;
  lastShop: number;
  marketVisit: number;
  parcel?: Parcel;
};

export type Economy = {
  accounts: Account[];
  provisions: number;
  ingredients: number;
  meals: number;
  sheets: number;
  readers: { venueId: number; sheets: number }[];
  market: { until: number; day: number; vendor: number; sales: number };
  day: number;
  deliveries: number;
  purchases: number;
  takings: number;
  wages: number;
};

export function newAccount(id: number): Account {
  return { pence: 5 + id * 7 % 9, pantry: (id * 5) % 3, workMinutes: 0,
    lastMeal: 0, lastShop: 0, marketVisit: 0 };
}

export function openEconomy(world: WorldStatic, population: number, day: number): Economy {
  return {
    accounts: Array.from({ length: population }, (_, id) => newAccount(id)),
    provisions: 17, ingredients: 1, meals: 3, sheets: 10,
    readers: world.buildings.filter(b => ["archive", "school", "civic", "research", "clinic"].includes(b.kind))
      .map((venue, i) => ({ venueId: venue.id, sheets: (i + 1) % 3 })),
    market: { until: 0, day: 0, vendor: 0, sales: 0 },
    day, deliveries: 0, purchases: 0, takings: 0, wages: 0
  };
}

export function prices(e: Economy) {
  return {
    provisions: e.provisions < 5 ? 4 : e.provisions < 12 ? 3 : 2,
    meals: e.meals < 3 ? 5 : e.meals < 8 ? 4 : 3
  };
}

export function marketOpen(e: Economy, minute: number) {
  return minute < e.market.until;
}

export function marketAvailability(e: Economy, time: number) {
  if (marketOpen(e, (e.day - 1) * 1440 + time)) return "Market in progress";
  if (e.market.day === e.day) return "The next market can open tomorrow";
  if (time < 420 || time >= 1080) return "Ring the bell between 07:00 and 18:00";
  if (e.provisions < 1) return "Waiting for fresh provisions";
  return "";
}

type Worker = SavedResidentV2 & { routeStatus: string };
const onDuty = (r: Worker) => r.dimensionalState === DimensionalState.OnPlane && r.controller === "ai" && r.goal !== "seek-exit";
export function startMarket(e: Economy, time: number, residents: Worker[]) {
  const reason = marketAvailability(e, time);
  if (reason) return { ok: false, message: reason };
  const vendor = residents.find(r => r.scheduleTemplate === "early-service" && onDuty(r));
  if (!vendor) return { ok: false, message: "A grocer needs to be free on the plane first." };
  e.market = { until: (e.day - 1) * 1440 + time + 150, day: e.day, vendor: vendor.id, sales: 0 };
  return { ok: true, message: `The market bell rings. ${vendor.name} is opening a stall in Abbott Square.` };
}

export function parcelSource(world: WorldStatic, kind: Parcel["kind"]) {
  return kind === "print" ? world.printworksId : world.groceryId;
}

// Orders are attached to citizens. Editing a wall or taking over a carrier
// cannot create a second consignment or deliver an unpaid order remotely.
export function dispatchOrders(e: Economy, world: WorldStatic, residents: Worker[], time: number) {
  if (time < 420 || time >= 1050) return;
  const free = (r: Worker) => onDuty(r) && !e.accounts[r.id].parcel;
  const open = (kind: Parcel["kind"]) => e.accounts.some(a => a.parcel?.kind === kind);
  if (e.ingredients <= 2 && e.meals < 10 && e.provisions >= 3 && !open("food")) {
    const staff = residents.filter(r => r.scheduleTemplate === "restaurant" && free(r));
    const runner = staff.length ? staff[(e.day + e.deliveries) % staff.length] : undefined;
    if (runner) e.accounts[runner.id].parcel = { kind: "food", target: world.restaurantId, units: 0 };
  }
  if (time >= 470 && (time < 735 || time >= 875) && time < 945 && e.sheets >= 3 && !open("print")) {
    const reader = e.readers.filter(r => r.sheets < 2).sort((a, b) => a.sheets - b.sheets)[0];
    const courier = residents.find(r => r.role === "courier-surveyor" && free(r))
      ?? residents.find(r => r.workplaceId === world.printworksId && free(r));
    if (reader && courier) e.accounts[courier.id].parcel = { kind: "print", target: reader.venueId, units: 0 };
  }
}

export function advanceTrade(e: Economy, world: WorldStatic, residents: Worker[], minutes: number, day: number) {
  if (day !== e.day) {
    e.day = day;
    e.purchases = e.deliveries = e.takings = e.wages = 0;
  }
  for (const r of residents) {
    if (!onDuty(r) || r.routeStatus !== "arrived" || r.action !== "Work") continue;
    const a = e.accounts[r.id];
    a.workMinutes += minutes;
    if (a.workMinutes < 45) continue;
    a.workMinutes -= 45;
    a.pence++;
    e.wages++;
    if (r.goal !== "work") continue;
    const id = r.destinationBuildingId;
    if (id === world.groceryId) e.provisions = Math.min(32, e.provisions + 3);
    else if (id === world.printworksId) e.sheets = Math.min(24, e.sheets + 2);
    else if (id === world.restaurantId && e.ingredients && e.meals <= 14) {
      e.ingredients--;
      e.meals += 2;
    } else {
      const reader = e.readers.find(item => item.venueId === id);
      if (reader && reader.sheets && r.workSlot === 0) reader.sheets--;
    }
  }
}

export function staffLunchDue(e: Economy, r: Worker, minute: number) {
  return r.goal === "work" && r.scheduleTemplate === "restaurant" && r.action === "Work" &&
    e.accounts[r.id].lastMeal !== e.day && minute >= 750 + r.workSlot * 30 && minute < 980;
}

export function tradeAtDestination(e: Economy, world: WorldStatic, r: Worker, now: number, vendorPresent: boolean) {
  const a = e.accounts[r.id];
  const order = a.parcel;
  if (r.goal === "delivery" && order) {
    const print = order.kind === "print";
    const goods = print ? "sheets" : "provisions";
    const source = parcelSource(world, order.kind);
    const describe = (id: number) => world.buildings.find(b => b.id === id)!.shortName;
    if (r.destinationBuildingId === source && order.units === 0) {
      order.units = Math.min(print ? 5 : 6, e[goods]);
      if (!order.units) {
        delete a.parcel;
        return `${r.name} finds the shelves empty at ${describe(source)}.`;
      }
      e[goods] -= order.units;
      return `${r.name} collects ${order.units} ${goods} for the ${describe(order.target)}.`;
    }
    if (r.destinationBuildingId === order.target && order.units > 0) {
      if (print) e.readers.find(item => item.venueId === order.target)!.sheets += order.units;
      else e.ingredients += order.units;
      a.pence += 2;
      e.wages += 2;
      e.deliveries++;
      delete a.parcel;
      return `${r.name} delivers ${order.units} ${goods} to the ${describe(order.target)} and earns 2d.`;
    }
  }
  const atStall = r.goal === "errand" && r.destinationBuildingId === null && marketOpen(e, now);
  if (atStall) {
    if (a.marketVisit === e.day) return;
    if (!vendorPresent) {
      r.action = "Queue";
      return `${r.name} waits in the square for the stall to open.`;
    }
    r.action = "Shop";
    a.marketVisit = e.day;
  }
  const staffMeal = staffLunchDue(e, r, now % 1440);
  const meal = (r.goal === "meal" || staffMeal) && r.destinationBuildingId === world.restaurantId;
  const shop = r.goal === "errand" && (r.destinationBuildingId === world.groceryId || atStall);
  if (shop || meal) {
    const goods = meal ? "meals" : "provisions";
    const cost = atStall ? 1 : prices(e)[goods];
    if (meal && a.lastMeal === e.day) return;
    if (shop && !atStall && a.lastShop === e.day) return;
    if (meal) a.lastMeal = e.day;
    else a.lastShop = e.day;
    if (!e[goods] || a.pence < cost || (shop && a.pantry >= 3)) {
      if (!staffMeal) r.action = "Leisure";
      if (shop && a.pantry >= 3) return `${r.name} already has enough provisions.`;
      return `${r.name} passes on ${goods} ${!e[goods] ? "after the last sale" : "to save money"}.`;
    }
    // Households with empty shelves can buy tomorrow's food too at the low price.
    const units = shop && !atStall && !a.pantry && cost === 2 && a.pence >= 2 * cost + 2 ? 2 : 1;
    a.pence -= cost * units;
    e[goods] -= units;
    e.takings += cost * units;
    e.purchases++;
    if (atStall) e.market.sales++;
    if (meal) r.needs.nourishment = Math.min(1, r.needs.nourishment + 0.52);
    else a.pantry += units;
    const purchase = meal ? "lunch at the Tea Room" : atStall ? "provisions in Abbott Square"
      : units === 2 ? "two portions of groceries" : "groceries";
    return `${r.name} pays ${cost * units}d for ${purchase}.`;
  }
  if ((r.goal === "home" || r.goal === "leisure") && a.pantry && r.needs.nourishment < 0.68) {
    a.pantry--;
    r.needs.nourishment = Math.min(1, r.needs.nourishment + 0.52);
    if (r.goal === "leisure") return `${r.name} stops for a packed meal.`;
  }
}

export function deliveryLabel(order: Parcel, target: Venue) {
  const goods = order.kind === "print" ? "printed sheets" : "provisions";
  return (order.units ? `Carrying ${order.units} ` : "Collecting ") + goods + " for the " + target.shortName;
}
