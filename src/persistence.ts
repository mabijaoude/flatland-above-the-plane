import { ACTIONS, DimensionalState, type FlatworldSaveV2, type FlatworldSaveV3, type Vec2 } from "./types";
import { buildWorld } from "./simulation/world";

const DATABASE = "flatworld-society";
const STORE = "worlds";
const SLOT = "latest";

export type LoadedWorld =
  | { kind: "v3"; save: FlatworldSaveV3 }
  | { kind: "v2"; save: FlatworldSaveV2 }
  | { kind: "legacy" };

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function integer(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function point(value: unknown): value is Vec2 {
  return record(value) && Number.isFinite(value.x) && Number.isFinite(value.z);
}

function all(value: unknown, valid: (item: unknown, index: number) => boolean) {
  if (!Array.isArray(value)) return false;
  // Array.every skips holes, but resident indices are part of the save format.
  for (let i = 0; i < value.length; i++) if (!valid(value[i], i)) return false;
  return true;
}

function uniqueEntries(value: unknown, valid: (entry: Record<string, unknown>) => boolean) {
  const ids = new Set<number>();
  return all(value, (item) => {
    if (!record(item) || !integer(item.id) || ids.has(item.id)) return false;
    ids.add(item.id);
    return valid(item);
  });
}

function matches(value: unknown, ...choices: unknown[]) {
  return choices.includes(value);
}

// Earlier V3 towns do not have accounts. Only initialise missing ledgers,
// never partially trust a damaged delivery or a non-existent recipient.
function validEconomy(value: unknown, world: ReturnType<typeof buildWorld>["world"], count: number, day: number) {
  if (value === undefined) return true;
  if (!record(value) || value.day !== day || !record(value.market) ||
      !Array.isArray(value.accounts) || value.accounts.length !== count ||
      ![value.provisions, value.ingredients, value.meals, value.sheets, value.deliveries,
        value.purchases, value.takings, value.wages].every(integer)) return false;
  const { market } = value;
  if (!integer(market.sales) || !integer(market.vendor) || market.vendor >= count ||
      !integer(market.day) || market.day > day || typeof market.until !== "number" ||
      !Number.isFinite(market.until) || market.until < 0 || market.until > market.day * 1440) return false;
  const readers = world.buildings.filter(b => ["school", "research", "clinic", "civic", "archive"].includes(b.kind));
  if (!Array.isArray(value.readers) || value.readers.length !== readers.length ||
      !all(value.readers, (r, i) => record(r) && r.venueId === readers[i].id && integer(r.sheets))) return false;
  const orders = new Set<string>();
  return all(value.accounts, a => {
    if (!record(a) || !integer(a.pence) || !integer(a.pantry) || a.pantry > 3 ||
        typeof a.workMinutes !== "number" || !(a.workMinutes >= 0 && a.workMinutes < 45) ||
        ![a.lastShop, a.lastMeal, a.marketVisit].every(v => integer(v) && v <= day)) return false;
    const p = a.parcel;
    if (p === undefined) return true;
    if (!record(p) || typeof p.kind !== "string" || orders.has(p.kind) || !integer(p.units)) return false;
    orders.add(p.kind);
    return (p.kind === "print" && p.units <= 5 && readers.some(b => b.id === p.target)) ||
      (p.kind === "food" && p.units <= 6 && p.target === world.restaurantId);
  });
}

function savedWorld(value: unknown): value is FlatworldSaveV2 | FlatworldSaveV3 {
  if (!record(value) || !matches(value.version, 2, 3) ||
      typeof value.savedAt !== "string" || !Number.isFinite(Date.parse(value.savedAt))) return false;
  const { simulation: sim, session } = value;
  if (!record(sim) || !record(session) || sim.version !== value.version || sim.generatorVersion !== value.version ||
      !integer(sim.seed) || !integer(sim.tick) || !integer(sim.day) || !integer(sim.topologyVersion) ||
      typeof sim.timeMinutes !== "number" || !(sim.timeMinutes >= 0 && sim.timeMinutes < 1440) ||
      !Array.isArray(sim.residents) || sim.residents.length === 0 || sim.residents.length > 24) return false;

  const count = sim.residents.length;
  const residentId = (id: unknown) => integer(id) && id < count;
  const triple = (v: unknown) => Array.isArray(v) && v.length === 3 && all(v, Number.isFinite);
  const pose = session.cameraPose;
  if (!matches(session.mode, "explore", "join", "intervene") ||
      !matches(session.quality, "auto", "cinematic", "balanced", "lite") ||
      !(matches(session.cameraMode, "survey", "follow", "framed") ||
        (value.version === 2 && matches(session.cameraMode, "chase", "overhead", "native"))) ||
      ![session.selectedResidentId, session.followedResidentId, session.lastControlledResidentId].every((id) => id === null || residentId(id)) ||
      !all(session.playerResidentIds, residentId) ||
      (pose !== undefined && !(record(pose) && triple(pose.position) && triple(pose.target) &&
        matches(pose.projection, "perspective", "orthographic")))) return false;

  const { world } = buildWorld(sim.seed);
  if (value.version === 3 && !validEconomy(sim.economy, world, count, sim.day)) return false;
  const venueIds = new Set(world.buildings.map((venue) => venue.regionId));
  const venueId = (id: unknown) => integer(id) && venueIds.has(id);
  const inTown = (p: unknown) => point(p) && p.x >= world.bounds.minX && p.x <= world.bounds.maxX &&
    p.z >= world.bounds.minZ && p.z <= world.bounds.maxZ;
  if (!all(sim.residents, (r, i) => {
    if (!record(r) || r.id !== i || !record(r.needs)) return false;
    return typeof r.name === "string" && typeof r.role === "string" && typeof r.color === "string" &&
      matches(r.sides, 3, 4, 5, 6, 8, 12) && matches(r.rim, "plain", "double", "notched") &&
      typeof r.radius === "number" && Number.isFinite(r.radius) && r.radius > 0 &&
      venueId(r.homeBuildingId) && venueId(r.workplaceId) && integer(r.homeSlot) && integer(r.workSlot) &&
      matches(r.scheduleTemplate, "early-service", "day-worker", "civic-split", "restaurant", "route-worker") &&
      inTown(r.position) && Number.isFinite(r.rotation) && Number.isFinite(r.altitude) &&
      matches(r.dimensionalState, DimensionalState.OnPlane, DimensionalState.OffPlane) &&
      matches(r.action, ...ACTIONS) && matches(r.controller, "ai", "player") &&
      matches(r.goal, "home", "work", "meal", "errand", "leisure", "delivery", "seek-exit") &&
      (r.routeWorkerStop === undefined || integer(r.routeWorkerStop)) &&
      (r.lastConversationDay === undefined || integer(r.lastConversationDay)) &&
      (r.destinationBuildingId === null || venueId(r.destinationBuildingId)) &&
      (r.destinationAnchorId === null || typeof r.destinationAnchorId === "string") &&
      [r.dwellUntilMinute, r.institutionalStatus, r.higherDimensionBelief,
        r.needs.rest, r.needs.nourishment, r.needs.belonging, r.needs.purpose].every(Number.isFinite) &&
      all(r.memories, (m) => record(m) && typeof m.type === "string" && integer(m.tick) &&
        point(m.position) && Number.isFinite(m.confidence));
  })) return false;

  // Keep repairable overlaps and overlong openings for the worker's V2/V3 topology repair.
  const edge = (segment: Record<string, unknown>) => point(segment.a) && point(segment.b) &&
    (segment.a.x === segment.b.x || segment.a.z === segment.b.z);
  const connection = (p: unknown) => record(p) &&
    ((p.regionA === 0 && venueId(p.regionB)) || (p.regionB === 0 && venueId(p.regionA))) &&
    (p.sourceWallId === undefined || integer(p.sourceWallId));
  return Array.isArray(sim.walls) && sim.walls.length > 0 &&
    uniqueEntries(sim.walls, (w) => edge(w) && venueId(w.buildingId) &&
      (w.reopens === undefined || connection(w.reopens)) &&
      (w.materialId === undefined || typeof w.materialId === "string") &&
      (w.heritage === undefined || typeof w.heritage === "boolean")) &&
    uniqueEntries(sim.portals, (p) => edge(p) && connection(p)) &&
    uniqueEntries(sim.events, (e) => integer(e.tick) && typeof e.summary === "string" &&
      matches(e.type, "world", "trade", "activity", "arrival", "encounter", "dimensional", "intervention", "route") &&
      all(e.actors, residentId) && (e.position === undefined || point(e.position)) &&
      (e.venueId === undefined || venueId(e.venueId)) && (e.day === undefined || integer(e.day)) &&
      (e.timeMinutes === undefined || Number.isFinite(e.timeMinutes)));
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 2);
    let blocked = false;
    request.onblocked = () => {
      blocked = true;
      reject(new Error("Close other Flatland tabs and retry. A previous version is blocking storage."));
    };
    request.onupgradeneeded = () => {
      if (blocked) return request.transaction?.abort();
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
    };
    request.onsuccess = () => {
      const database = request.result;
      if (blocked) return database.close();
      database.onversionchange = () => database.close();
      resolve(database);
    };
    request.onerror = () => reject(request.error ?? new Error("Flatland storage could not be opened."));
  });
}

async function transact<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const database = await openDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(STORE, mode);
      const request = operation(transaction.objectStore(STORE));
      // Request success alone does not guarantee a commit, e.g. when storage is full.
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = transaction.onerror = () =>
        reject(transaction.error ?? new Error("Flatland storage could not complete the transaction."));
      request.onerror = () => reject(request.error ?? new Error("Flatland storage rejected this request."));
    });
  } finally {
    database.close();
  }
}

export async function saveWorld(save: FlatworldSaveV3) {
  if (!savedWorld(save)) throw new Error("This town is incomplete. The previous save was left in place.");
  await transact("readwrite", (store) => store.put(save, SLOT));
}

export async function loadWorld(): Promise<LoadedWorld | undefined> {
  const entries: unknown[] = await transact("readonly", (store) => store.getAll(SLOT, 1));
  if (entries.length === 0) return undefined;
  const value = entries[0];
  if (!savedWorld(value)) return { kind: "legacy" };
  return value.version === 3 ? { kind: "v3", save: value } : { kind: "v2", save: value };
}

export async function clearSavedWorld() {
  await transact("readwrite", (store) => store.delete(SLOT));
}
