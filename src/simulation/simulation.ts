import {
  ACTIONS,
  DimensionalState,
  type ActivityAnchor,
  type ControllerKind,
  type GoalKind,
  type RenderSnapshot,
  type ResidentAction,
  type ResidentNeeds,
  type ResidentProfile,
  type ResidentStatic,
  type ResidentMotionState,
  type ResidentTelemetry,
  type SavedResidentV2,
  type SimEvent,
  type Vec2,
  type Venue,
  type WorldSaveV2,
  type WorldSaveV3,
  type WorldStatic
} from "../types";
import { distanceToSegment, nearestWall, wallCollision } from "./geometry";
import { findPath, lineClear } from "./navigation";
import { collisionRadius, freeInteriorPoint, landingIssue } from "./placement";
import { createOpeningAt, EDITABLE_OPENING_WIDTH, repairBoundaryTopology } from "./topology";
import {
  advanceTrade, deliveryLabel, dispatchOrders, marketOpen, newAccount, openEconomy,
  parcelSource, prices, staffLunchDue, startMarket, tradeAtDestination, type Economy
} from "./economy";
import { buildWorld } from "./world";

type InputState = {
  mode: "world" | "steering";
  move: Vec2;
  sprint: boolean;
  sequence: number;
  receivedTick: number;
  sentAt: number;
};

type ResidentState = SavedResidentV2 & {
  velocity: Vec2;
  route: Vec2[];
  routeIndex: number;
  routeTopologyVersion: number;
  routeStatus: ResidentTelemetry["routeStatus"];
  input: InputState;
  scheduleKey: string;
  intent: string;
  destinationName: string;
  reservationId: string | null;
  stuckSeconds: number;
  routeStartDistance: number;
  lastRouteDistance: number;
  replanAttempts: number;
  motionState: ResidentMotionState;
  waitSeconds: number;
  blockedReason: string | null;
  waitingForResidentId: number | null;
  waitingVenueId: number | null;
  retryAtMinute: number;
  lastClearPosition: Vec2;
  playerBlockedSeconds: number;
  routeWorkerStop: number;
  blockedEventSent: boolean;
  ascent?: { altitude: number; elapsed: number; duration: number };
  descent?: {
    startAltitude: number;
    elapsed: number;
    duration: number;
    venueName?: string;
  };
};

type GoalPlan = {
  key: string;
  goal: GoalKind;
  destinationBuildingId: number | null;
  publicPlaceId?: string;
  action: ResidentAction;
  intent: string;
  minimumDwell: number;
};

const ACTION_CODE = new Map<ResidentAction, number>(ACTIONS.map((action, index) => [action, index]));
const WALK_SPEED = 2.6;
const PLAYER_WALK_SPEED = 4.6;
const PLAYER_BRISK_SPEED = 7.4;
const ACCELERATION = 3.5;
const PLAYER_ACCELERATION = 14;
const NATIVE_TURN_SPEED = Math.PI * 0.75;
const PLAYER_INPUT_TIMEOUT_TICKS = 30;
const MAX_ACTIVE_RESIDENTS = 24;
const ARRIVAL_DISTANCE = 0.36;

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function lerpAngle(current: number, target: number, amount: number) {
  let delta = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (delta < -Math.PI) delta += Math.PI * 2;
  return current + delta * amount;
}

function moveToward(current: number, target: number, maximumDelta: number) {
  if (Math.abs(target - current) <= maximumDelta) return target;
  return current + Math.sign(target - current) * maximumDelta;
}

function copyNeeds(needs: ResidentNeeds): ResidentNeeds {
  return { rest: needs.rest, nourishment: needs.nourishment, belonging: needs.belonging, purpose: needs.purpose };
}

function normalize(vector: Vec2): Vec2 {
  const length = Math.hypot(vector.x, vector.z);
  return length > 1 ? { x: vector.x / length, z: vector.z / length } : vector;
}

export class FlatworldSimulation {
  world!: WorldStatic;
  economy!: Economy;
  residents: ResidentState[] = [];
  events: SimEvent[] = [];
  tick = 0;
  timeMinutes = 8 * 60 + 20;
  day = 1;
  paused = false;
  timeScale = 1;
  private eventId = 1;
  private nextPortalId = 1;
  private initialWalls: WorldStatic["walls"] = [];
  private initialPortals: WorldStatic["portals"] = [];
  private reservations = new Map<string, number>();
  private venueQueues = new Map<number, number[]>();
  private portalQueues = new Map<number, number[]>();
  private portalLeases = new Map<number, { residentId: number; grantedTick: number; expiresTick: number }>();
  private timeScaleBeforeControl = 1;
  private completedDrops: Array<{ residentId: number; ok: boolean; message: string }> = [];
  private topologyUndo?: {
    walls: WorldStatic["walls"];
    portals: WorldStatic["portals"];
  };

  constructor(seed = 1884) {
    this.initialize(seed);
  }

  initialize(seed: number, staging?: { name: string; venueKind: Venue["kind"] }) {
    const built = buildWorld(seed);
    this.world = built.world;
    if (staging) {
      const actor = built.residents.find((resident) => resident.name === staging.name);
      const venue = this.world.buildings.find((building) => building.kind === staging.venueKind);
      if (!actor || !venue) throw new Error("Could not prepare this experiment in the current town.");
      built.spawnPoints[actor.id] = { ...venue.center };
    }
    this.tick = 0;
    this.timeMinutes = 8 * 60 + 20;
    this.day = 1;
    this.events = [];
    this.eventId = 1;
    this.reservations.clear();
    this.venueQueues.clear();
    this.portalQueues.clear();
    this.portalLeases.clear();
    this.topologyUndo = undefined;
    this.completedDrops = [];
    this.nextPortalId = Math.max(0, ...this.world.portals.map((portal) => portal.id)) + 1;
    this.initialWalls = this.world.walls.map((wall) => ({ ...wall, a: { ...wall.a }, b: { ...wall.b } }));
    this.initialPortals = this.world.portals.map((portal) => ({ ...portal, a: { ...portal.a }, b: { ...portal.b } }));

    this.residents = built.residents.map((resident, index) => ({
      ...resident,
      position: { ...built.spawnPoints[index] },
      rotation: index === 18 ? Math.PI : ((index * 47) % 360) * Math.PI / 180,
      altitude: 0,
      dimensionalState: DimensionalState.OnPlane,
      action: "RestAtHome",
      goal: "home",
      destinationBuildingId: resident.homeBuildingId,
      destinationAnchorId: null,
      dwellUntilMinute: 0,
      controller: "ai",
      needs: { rest: 0.76 + (index % 4) * 0.045, nourishment: 0.68 + (index % 5) * 0.04, belonging: 0.62 + (index % 3) * 0.07, purpose: 0.58 + (index % 6) * 0.05 },
      institutionalStatus: (resident.sides - 3) / 9,
      higherDimensionBelief: 0.02,
      memories: [],
      velocity: { x: 0, z: 0 },
      route: [],
      routeIndex: 0,
      routeTopologyVersion: this.world.topologyVersion,
      routeStatus: "idle",
      input: { mode: "world", move: { x: 0, z: 0 }, sprint: false, sequence: 0, receivedTick: 0, sentAt: 0 },
      scheduleKey: "",
      intent: "Preparing for the day at home",
      destinationName: "Home",
      reservationId: null,
      stuckSeconds: 0,
      routeStartDistance: 0,
      lastRouteDistance: Number.POSITIVE_INFINITY,
      replanAttempts: 0,
      motionState: "idle",
      waitSeconds: 0,
      blockedReason: null,
      waitingForResidentId: null,
      waitingVenueId: null,
      retryAtMinute: 0,
      lastClearPosition: { ...built.spawnPoints[index] },
      playerBlockedSeconds: 0,
      routeWorkerStop: 0,
      blockedEventSent: false
    }));

    this.economy = openEconomy(this.world, this.residents.length, this.day);
    if (!staging) dispatchOrders(this.economy, this.world, this.residents, this.timeMinutes);
    this.residents.forEach((resident) => {
      const plan = this.schedulePlan(resident);
      this.applyPlan(resident, plan, true);
    });
    this.emit("world", "Morning begins across a connected, working town.", [], { x: 0, z: 0 });
  }

  getResidentStatics(): ResidentStatic[] {
    return this.residents.map((resident) => ({
      id: resident.id,
      name: resident.name,
      sides: resident.sides,
      radius: resident.radius,
      color: resident.color,
      rim: resident.rim,
      homeBuildingId: resident.homeBuildingId,
      workplaceId: resident.workplaceId,
      homeSlot: resident.homeSlot,
      workSlot: resident.workSlot,
      role: resident.role,
      scheduleTemplate: resident.scheduleTemplate
    }));
  }

  private globalMinute() {
    return (this.day - 1) * 1440 + this.timeMinutes;
  }

  private venue(id: number | null): Venue | undefined {
    return id === null ? undefined : this.world.buildings.find((candidate) => candidate.id === id);
  }

  private venueOpen(venue: Venue) {
    return this.timeMinutes >= venue.openMinute && this.timeMinutes < venue.closeMinute;
  }

  ringMarket() {
    const result = startMarket(this.economy, this.timeMinutes, this.residents);
    if (result.ok) {
      this.emit("trade", result.message, [this.economy.market.vendor], { x: 0, z: 0 });
      this.updateSchedules();
    }
    return result;
  }

  private vendorPresent() {
    const vendor = this.residents[this.economy.market.vendor];
    return vendor.controller === "ai" && vendor.dimensionalState === DimensionalState.OnPlane &&
      vendor.routeStatus === "arrived" && vendor.scheduleKey === "stall-" + this.day;
  }

  private tradePlan(resident: ResidentState): GoalPlan | undefined {
    const e = this.economy;
    const account = e.accounts[resident.id];
    const order = account.parcel;
    if (order) {
      // The courier keeps the parcel over a late lunch, even during a backlog.
      if (resident.role === "courier-surveyor" && this.timeMinutes >= 775 && this.timeMinutes < 883 &&
          account.lastMeal !== this.day && resident.needs.nourishment < 0.56) {
        return this.breakPlan(resident, this.day + "-courier-break", true);
      }
      const destinationBuildingId = order.units ? order.target : parcelSource(this.world, order.kind);
      // Retain the order overnight. A carrier can go home without losing cargo
      // or holding a space in the queue of a closed shop.
      const destination = this.venue(destinationBuildingId)!;
      const opening = destination.id === resident.workplaceId ? 420 : destination.openMinute;
      if (this.timeMinutes < opening || this.timeMinutes >= destination.closeMinute) return;
      return { key: "order-" + order.kind + "-" + order.target + "-" + order.units, goal: "delivery",
        destinationBuildingId, action: "Work", intent: deliveryLabel(order, this.venue(order.target)!), minimumDwell: 5 };
    }
    if (!marketOpen(e, this.globalMinute())) return;
    const stall = { destinationBuildingId: null, publicPlaceId: "abbott-square", minimumDwell: 10 };
    if (resident.id === e.market.vendor) return { ...stall, goal: "work", action: "Work",
      key: "stall-" + this.day, intent: "Selling provisions at the market stall" };
    // Stagger visits. Leave at least one member of each trade on shift.
    const elapsed = 150 - (e.market.until - this.globalMinute());
    if (resident.workSlot > 0 && resident.scheduleTemplate !== "route-worker" && account.marketVisit !== e.day &&
        account.pantry < 2 && account.pence && e.provisions && elapsed >= (resident.id * 19 + this.day) % 52 &&
        (resident.scheduleKey === "market-" + this.day || elapsed < 105)) {
      return { ...stall, key: "market-" + this.day, goal: "errand", action: "Shop",
        intent: "Buying provisions for a penny in Abbott Square" };
    }
  }

  private breakPlan(resident: ResidentState, key: string, meal: boolean): GoalPlan {
    const a = this.economy.accounts[resident.id];
    const price = prices(this.economy);
    const rotation = (resident.id * 7 + this.day * 11 + this.world.seed) % 17;
    const canDine = this.venueOpen(this.venue(this.world.restaurantId)!);
    if (meal && a.lastMeal !== this.day && canDine && this.economy.meals && a.pence >= price.meals &&
        (!a.pantry || rotation % 3 !== 0) && (this.venueQueues.get(this.world.restaurantId)?.length ?? 0) < 2) {
      return { key, goal: "meal", destinationBuildingId: this.world.restaurantId, action: "Dine",
        intent: "Stopping for a hot lunch at the Tea Room", minimumDwell: 18 };
    }
    if ((!a.pantry || !meal && a.pantry < 2) && a.lastShop !== this.day && this.economy.provisions &&
        a.pence >= price.provisions && this.venueOpen(this.venue(this.world.groceryId)!)) {
      return { key, goal: "errand", destinationBuildingId: this.world.groceryId,
        action: "Shop", intent: "Restocking the pantry at the Grocery", minimumDwell: 12 };
    }
    // A purchase finishes the errand. Free the counter for the next visitor.
    if (a.lastShop === this.day) key += "-walk";
    const places = this.world.publicPlaces;
    const company = !meal && resident.needs.belonging < 0.58 && resident.lastConversationDay !== this.day
      ? this.residents.find(other => other !== resident && this.freeToTalk(other) &&
          places.some(p => p.name === other.destinationName && p.anchors.some(a => !this.reservations.has(a.id))))
      : undefined;
    const place = places.find(p => p.name === company?.destinationName) ?? places[(rotation + (meal ? 0 : 1)) % places.length];
    return { key, goal: "leisure", destinationBuildingId: null, publicPlaceId: place.id, action: "Leisure",
      intent: company ? "Looking for " + company.name + " at " + place.name
        : a.pantry && resident.needs.nourishment < 0.68 ? "Having a packed meal at " + place.name
        : resident.needs.belonging < 0.55 ? "Meeting neighbours at " + place.name : "Walking in " + place.name,
      minimumDwell: 15 };
  }

  private schedulePlan(resident: ResidentState): GoalPlan {
    return this.tradePlan(resident) ?? this.routinePlan(resident);
  }

  private routinePlan(resident: ResidentState): GoalPlan {
    // A different short call each day, fitted around each profession's shifts.
    const rotation = (resident.id * 17 + this.day * 13 + this.world.seed) % 41;
    const offset = ((resident.id * 37 + (this.day - 1) * 13) % 75) - 37;
    const minute = (this.timeMinutes + offset + 1440) % 1440;
    const keyPrefix = `${this.day}-${resident.scheduleTemplate}`;
    const work = resident.workplaceId;
    const home = resident.homeBuildingId;

    if (resident.scheduleTemplate === "route-worker") {
      if (minute < 420 || minute >= 1200) return { key: `${keyPrefix}-home`, goal: "home", destinationBuildingId: home, action: "RestAtHome", intent: "Resting at home", minimumDwell: 20 };
      // Route workers stop between rounds, with the kitchen open and the lunch rush easing.
      const interval = resident.role === "courier-surveyor" ? 775 : 740;
      if (this.timeMinutes >= interval && this.timeMinutes < interval + 108) {
        return this.breakPlan(resident, keyPrefix + "-lunch", true);
      }
      return { key: `${keyPrefix}-route-${resident.routeWorkerStop}`, goal: "delivery", destinationBuildingId: null, publicPlaceId: resident.role === "courier-surveyor" ? "courier-route" : "grounds-route", action: "Travel", intent: resident.role === "courier-surveyor" ? "Making a measured town delivery" : "Tending the town's common places", minimumDwell: 10 };
    }

    if (resident.scheduleTemplate === "restaurant") {
      if (minute < 540) return { key: `${keyPrefix}-home-am`, goal: "home", destinationBuildingId: home, action: "RestAtHome", intent: "Preparing at home before service", minimumDwell: 20 };
      if (minute < 630) return { key: keyPrefix + "-prep", goal: "work", destinationBuildingId: work, action: "Work", intent: "Preparing the dining room for lunch", minimumDwell: 15 };
      if (minute < 870) return { key: `${keyPrefix}-lunch-service`, goal: "work", destinationBuildingId: work, action: "Work", intent: "Working the luncheon service", minimumDwell: 24 };
      if (minute < 1005) return { key: `${keyPrefix}-break`, goal: "leisure", destinationBuildingId: null, publicPlaceId: "west-common", action: "Leisure", intent: "Taking the afternoon interval", minimumDwell: 18 };
      if (minute < 1290) return { key: `${keyPrefix}-evening-service`, goal: "work", destinationBuildingId: work, action: "Work", intent: "Working the evening service", minimumDwell: 24 };
      return { key: `${keyPrefix}-home-pm`, goal: "home", destinationBuildingId: home, action: "RestAtHome", intent: "Returning home after service", minimumDwell: 20 };
    }

    const early = resident.scheduleTemplate === "early-service";
    const civic = resident.scheduleTemplate === "civic-split";
    const start = early ? 390 : civic ? 450 : 465;
    const lunchStart = civic ? 720 : 705;
    const lunchEnd = civic ? 780 : 775;
    const end = early ? 900 : civic ? 990 : 1020;
    if (minute < start) return { key: `${keyPrefix}-home-am`, goal: "home", destinationBuildingId: home, action: "RestAtHome", intent: "Beginning the day at home", minimumDwell: 20 };
    const callStart = (rotation % 2 ? 536 : 815) + rotation * 2;
    if (minute >= callStart && minute < Math.min(callStart + 68, end)) {
      const options: [Venue["kind"], string][] = [
        ["archive", "Borrowing a book from the Archive"], ["school", "Helping with a geometry lesson"],
        ["clinic", "Visiting the clinic for a check-up"], ["research", "Comparing a survey at the Institute"],
        ["civic", "Filing a notice with the registrar"]
      ];
      const [kind, intent] = options[rotation % options.length];
      const place = this.world.buildings.find(b => b.kind === kind)!;
      if (place.id !== work && this.venueOpen(place)) {
        return { key: keyPrefix + "-call", goal: "leisure", destinationBuildingId: place.id,
          action: "Socialize", intent, minimumDwell: 15 };
      }
    }
    if (minute < lunchStart) return { key: `${keyPrefix}-work-am`, goal: "work", destinationBuildingId: work, action: "Work", intent: `Working as ${resident.role}`, minimumDwell: 24 };
    if (minute < lunchEnd) return this.breakPlan(resident, keyPrefix + "-meal", true);
    if (minute < end) return { key: `${keyPrefix}-work-pm`, goal: "work", destinationBuildingId: work, action: "Work", intent: `Completing the day's ${resident.role} work`, minimumDwell: 24 };
    if (minute < end + 105) return this.breakPlan(resident, keyPrefix + "-errand", false);
    if (minute < 1150 + rotation * 3) return this.breakPlan(resident, keyPrefix + "-evening", false);
    return { key: `${keyPrefix}-home-pm`, goal: "home", destinationBuildingId: home, action: "RestAtHome", intent: "Returning home for the night", minimumDwell: 20 };
  }

  private routeWorkerTarget(resident: ResidentState): { anchor: ActivityAnchor; name: string } {
    if (resident.role === "courier-surveyor") {
      const sequence: Array<{ buildingId?: number; publicId?: string }> = [
        { buildingId: this.world.printworksId },
        { publicId: "abbott-square" },
        { buildingId: this.world.groceryId },
        { buildingId: this.world.buildings.find((building) => building.kind === "civic")!.id },
        { buildingId: this.world.buildings.find((building) => building.kind === "archive")!.id }
      ];
      const stop = sequence[resident.routeWorkerStop % sequence.length];
      if (stop.publicId) {
        const place = this.world.publicPlaces.find((candidate) => candidate.id === stop.publicId)!;
        return { anchor: place.anchors[resident.id % place.anchors.length], name: place.name };
      }
      const venue = this.venue(stop.buildingId!)!;
      const queue = venue.anchors.filter((candidate) => candidate.kind === "queue");
      const anchor = queue[resident.id % queue.length];
      return { anchor, name: venue.name };
    }
    const places = this.world.publicPlaces;
    const place = places[resident.routeWorkerStop % places.length];
    return { anchor: place.anchors[(resident.id + resident.routeWorkerStop) % place.anchors.length], name: place.name };
  }

  private anchorForPlan(resident: ResidentState, plan: GoalPlan): { anchor: ActivityAnchor; name: string } | undefined {
    if (plan.goal === "delivery" && plan.destinationBuildingId === null) return this.routeWorkerTarget(resident);
    if (plan.publicPlaceId) {
      const place = this.world.publicPlaces.find((candidate) => candidate.id === plan.publicPlaceId);
      if (!place) return undefined;
      const available = place.anchors.find((anchor) => !this.reservations.has(anchor.id) || this.reservations.get(anchor.id) === resident.id);
      return available ? { anchor: available, name: place.name } : undefined;
    }
    const venue = this.venue(plan.destinationBuildingId);
    if (!venue) return undefined;
    const onStaff = plan.goal === "work" || (plan.goal === "delivery" && venue.id === resident.workplaceId && resident.scheduleTemplate !== "route-worker");
    if (!onStaff && !["home", "delivery"].includes(plan.goal) && !this.venueOpen(venue)) return undefined;
    let anchors: ActivityAnchor[];
    if (plan.goal === "home") anchors = venue.anchors.filter((anchor) => anchor.kind === "home");
    else if (onStaff) anchors = venue.anchors.filter((anchor) => anchor.kind === "staff");
    else anchors = venue.anchors.filter((anchor) => anchor.kind === "visitor");
    let anchor = plan.goal === "home"
      ? anchors[resident.homeSlot % Math.max(1, anchors.length)]
      : onStaff
        ? anchors[resident.workSlot % Math.max(1, anchors.length)]
        : anchors.find((candidate) => !this.reservations.has(candidate.id) || this.reservations.get(candidate.id) === resident.id);
    return anchor ? { anchor, name: venue.name } : undefined;
  }

  private releaseReservation(resident: ResidentState) {
    if (resident.reservationId && this.reservations.get(resident.reservationId) === resident.id) this.reservations.delete(resident.reservationId);
    resident.reservationId = null;
    for (const [venueId, queue] of this.venueQueues) {
      const next = queue.filter((residentId) => residentId !== resident.id);
      if (next.length) this.venueQueues.set(venueId, next);
      else this.venueQueues.delete(venueId);
    }
    resident.waitingVenueId = null;
  }

  private routeDistance(resident: ResidentState) {
    if (!resident.route.length || resident.routeIndex >= resident.route.length) return 0;
    let distance = Math.hypot(
      resident.route[resident.routeIndex].x - resident.position.x,
      resident.route[resident.routeIndex].z - resident.position.z
    );
    for (let index = resident.routeIndex + 1; index < resident.route.length; index += 1) {
      distance += Math.hypot(
        resident.route[index].x - resident.route[index - 1].x,
        resident.route[index].z - resident.route[index - 1].z
      );
    }
    return distance;
  }

  private assignRoute(resident: ResidentState, anchor: ActivityAnchor, name: string) {
    resident.destinationAnchorId = anchor.id;
    resident.destinationName = name;
    resident.route = findPath(this.world, resident.position, anchor.position, collisionRadius(resident));
    resident.routeIndex = 0;
    resident.routeTopologyVersion = this.world.topologyVersion;
    resident.routeStartDistance = this.routeDistance(resident);
    resident.lastRouteDistance = resident.routeStartDistance;
    resident.stuckSeconds = 0;
    resident.replanAttempts = 0;
    resident.waitSeconds = 0;
    resident.waitingForResidentId = null;
    resident.blockedReason = null;
    if (!resident.route.length && Math.hypot(resident.position.x - anchor.position.x, resident.position.z - anchor.position.z) > 0.35) {
      resident.action = "Stranded";
      resident.routeStatus = "blocked";
      resident.motionState = "blocked";
      resident.blockedReason = "No connected planar route is available.";
      this.emitRouteBlocked(resident);
      return;
    }
    resident.action = resident.route.length ? "Travel" : resident.action;
    resident.routeStatus = resident.route.length ? "routing" : "arrived";
    resident.motionState = resident.route.length ? "moving" : "arrived";
    if (!resident.route.length) this.arrive(resident, anchor);
  }

  private enqueueForVenue(resident: ResidentState, venue: Venue) {
    const queue = this.venueQueues.get(venue.id) ?? [];
    if (!queue.includes(resident.id)) queue.push(resident.id);
    this.venueQueues.set(venue.id, queue);
    const queueAnchors = venue.anchors.filter((anchor) => anchor.kind === "queue");
    // A person promoted from the front leaves a gap. Reuse that gap instead
    // of assigning a newcomer the last person's occupied spot.
    const anchor = queueAnchors.find(a => !this.reservations.has(a.id));
    resident.waitingVenueId = venue.id;
    resident.retryAtMinute = this.globalMinute() + 5;
    resident.action = "Queue";
    resident.motionState = "moving";
    resident.blockedReason = `${venue.shortName} is full; joining its orderly queue.`;
    if (anchor) {
      this.reservations.set(anchor.id, resident.id);
      resident.reservationId = anchor.id;
      this.assignRoute(resident, anchor, venue.name);
      resident.blockedReason = `${venue.shortName} is full; joining its orderly queue.`;
    } else {
      resident.route = [];
      resident.routeStatus = "blocked";
      resident.motionState = "waiting-capacity";
    }
  }

  private promoteVenueQueues() {
    for (const [venueId, queue] of [...this.venueQueues]) {
      const venue = this.venue(venueId);
      if (!venue || !this.venueOpen(venue)) continue;
      const visitors = venue.anchors.filter((anchor) => anchor.kind === "visitor");
      let available = visitors.find((anchor) => !this.reservations.has(anchor.id));
      while (available && queue.length) {
        const residentId = queue.shift()!;
        const resident = this.residents[residentId];
        if (!resident || resident.controller === "player" || resident.dimensionalState !== DimensionalState.OnPlane) {
          available = visitors.find((anchor) => !this.reservations.has(anchor.id));
          continue;
        }
        if (resident.reservationId && this.reservations.get(resident.reservationId) === resident.id) this.reservations.delete(resident.reservationId);
        this.reservations.set(available.id, resident.id);
        resident.reservationId = available.id;
        resident.waitingVenueId = null;
        this.assignRoute(resident, available, venue.name);
        available = visitors.find((anchor) => !this.reservations.has(anchor.id));
      }
      if (queue.length) this.venueQueues.set(venueId, queue);
      else this.venueQueues.delete(venueId);
    }
  }

  private applyPlan(resident: ResidentState, plan: GoalPlan, immediate = false) {
    if (!immediate && resident.scheduleKey === plan.key) return;
    this.releaseReservation(resident);
    const target = this.anchorForPlan(resident, plan);
    resident.scheduleKey = plan.key;
    resident.goal = plan.goal;
    resident.destinationBuildingId = plan.destinationBuildingId;
    resident.intent = plan.intent;
    resident.dwellUntilMinute = this.globalMinute() + plan.minimumDwell;
    resident.blockedEventSent = false;
    if (!target) {
      const venue = this.venue(plan.destinationBuildingId);
      if (venue && !["home", "work"].includes(plan.goal) && this.venueOpen(venue)) {
        this.enqueueForVenue(resident, venue);
        return;
      }
      resident.action = "Queue";
      resident.routeStatus = "blocked";
      resident.motionState = "waiting-capacity";
      resident.destinationName = venue?.name ?? "A full public place";
      resident.blockedReason = venue && !this.venueOpen(venue) ? `${venue.shortName} is closed.` : "Every activity position is occupied.";
      resident.retryAtMinute = this.globalMinute() + 5;
      resident.route = [];
      return;
    }
    if (target.anchor.kind === "visitor" || target.anchor.kind === "queue") {
      this.reservations.set(target.anchor.id, resident.id);
      resident.reservationId = target.anchor.id;
    }
    resident.action = plan.action;
    this.assignRoute(resident, target.anchor, target.name);
  }

  private desiredAction(goal: GoalKind): ResidentAction {
    if (goal === "home") return "RestAtHome";
    if (goal === "work" || goal === "delivery") return "Work";
    if (goal === "meal") return "Dine";
    if (goal === "errand") return "Shop";
    if (goal === "leisure") return "Leisure";
    return "Stranded";
  }

  private freeToTalk(r: ResidentState) {
    return r.action === "Leisure" && r.controller === "ai" && r.dimensionalState === DimensionalState.OnPlane &&
      r.destinationBuildingId === null && r.routeStatus === "arrived" && r.lastConversationDay !== this.day;
  }

  private meetNeighbours() {
    // Only neighbours actually resting together in the same public place can meet.
    const resting = this.residents.filter(r => this.freeToTalk(r));
    for (const a of resting) {
      if (!this.freeToTalk(a)) continue;
      const b = resting.find(other => other !== a && other.destinationName === a.destinationName &&
        this.freeToTalk(other) && Math.hypot(other.position.x - a.position.x, other.position.z - a.position.z) <= 5.5);
      if (!b) continue;
      for (const [speaker, listener] of [[a, b], [b, a]]) {
        speaker.action = "Socialize";
        speaker.intent = "Talking with " + listener.name + " at " + speaker.destinationName;
        speaker.lastConversationDay = this.day;
        speaker.dwellUntilMinute = Math.max(speaker.dwellUntilMinute, this.globalMinute() + 14);
        speaker.rotation = Math.atan2(listener.position.x - speaker.position.x, listener.position.z - speaker.position.z);
        speaker.needs.belonging = Math.min(1, speaker.needs.belonging + 0.18);
      }
      this.emit("encounter", `${a.name} and ${b.name} stop to talk at ${a.destinationName}.`, [a.id, b.id], a.position);
    }
  }

  private arrive(resident: ResidentState, anchor?: ActivityAnchor) {
    if (resident.goal === "seek-exit") {
      resident.route = [];
      resident.routeStatus = "arrived";
      resident.motionState = "arrived";
      resident.velocity = { x: 0, z: 0 };
      resident.scheduleKey = "";
      this.emit("route", `${resident.name} reaches familiar streets and resumes the day.`, [resident.id], resident.position);
      this.applyPlan(resident, this.schedulePlan(resident), true);
      return;
    }
    resident.route = [];
    resident.routeIndex = 0;
    resident.routeStatus = "arrived";
    if (resident.waitingVenueId !== null && anchor?.kind === "queue") {
      resident.velocity = { x: 0, z: 0 };
      resident.action = "Queue";
      resident.motionState = "waiting-capacity";
      resident.blockedReason = `Waiting for an opening at ${resident.destinationName}.`;
      return;
    }
    resident.motionState = "arrived";
    resident.velocity = { x: 0, z: 0 };
    resident.action = resident.goal === "leisure" && resident.destinationBuildingId !== null
      ? "Socialize" : this.desiredAction(resident.goal);
    resident.dwellUntilMinute = Math.max(resident.dwellUntilMinute, this.globalMinute() + (resident.goal === "delivery" ? 10 : 15));
    if (anchor) resident.rotation = anchor.facing;
    const transaction = tradeAtDestination(this.economy, this.world, resident, this.globalMinute(), this.vendorPresent());
    if (transaction) {
      this.emit("trade", transaction, [resident.id], resident.position, resident.destinationBuildingId ?? undefined);
      resident.intent = transaction;
      return;
    }
    const activity = resident.goal === "home"
      ? "settles at home"
      : resident.goal === "work" || resident.goal === "delivery"
        ? "begins work"
        : resident.goal === "meal"
          ? "takes a meal"
          : resident.goal === "errand"
            ? "begins shopping"
            : "joins public life";
    this.emit("activity", `${resident.name} ${activity} at ${resident.destinationName}.`, [resident.id], resident.position, resident.destinationBuildingId ?? undefined);
  }

  private emitRouteBlocked(resident: ResidentState) {
    if (resident.blockedEventSent) return;
    resident.blockedEventSent = true;
    this.emit("route", `${resident.name} can find no planar route from this region.`, [resident.id], resident.position, resident.destinationBuildingId ?? undefined);
  }

  private updateSchedules() {
    dispatchOrders(this.economy, this.world, this.residents, this.timeMinutes);
    this.promoteVenueQueues();
    for (const resident of this.residents) {
      if (resident.controller === "player" || resident.dimensionalState !== DimensionalState.OnPlane) continue;
      if (resident.goal === "seek-exit") continue;
      if (resident.action === "Queue" && resident.routeStatus === "arrived" &&
          resident.scheduleKey === "market-" + this.day && marketOpen(this.economy, this.globalMinute()) && this.vendorPresent()) {
        const sale = tradeAtDestination(this.economy, this.world, resident, this.globalMinute(), true);
        if (sale) {
          this.emit("trade", sale, [resident.id], resident.position);
          resident.intent = sale;
        }
      }
      if (resident.goal === "delivery" && resident.destinationBuildingId === null && resident.routeStatus === "arrived" && this.globalMinute() >= resident.dwellUntilMinute) {
        resident.routeWorkerStop += 1;
        resident.scheduleKey = "";
      }
      const emergencyRest = resident.needs.rest < 0.13;
      const emergencyThreshold = 0.32 + (resident.id % 5) * 0.024;
      const account = this.economy.accounts[resident.id];
      const settled = resident.routeStatus === "arrived" && resident.waitingVenueId === null;
      if (settled && staffLunchDue(this.economy, resident, this.timeMinutes)) {
        // Staff stagger meals on site. They need no visitor reservation or second trip.
        const receipt = tradeAtDestination(this.economy, this.world, resident, this.globalMinute(), false);
        if (receipt) this.emit("trade", receipt, [resident.id], resident.position, resident.destinationBuildingId ?? undefined);
      }
      if (settled && account.pantry && resident.needs.nourishment < 0.32 && resident.action !== "Queue") {
        account.pantry--;
        resident.needs.nourishment = Math.min(1, resident.needs.nourishment + 0.52);
        this.emit("trade", resident.name + " eats a packed meal at " + resident.destinationName + ".", [resident.id], resident.position);
      }
      const emergencyMeal = resident.needs.nourishment < emergencyThreshold && account.lastMeal !== this.day &&
        this.timeMinutes > 660 && this.timeMinutes < 1200 && !account.pantry && resident.scheduleTemplate !== "restaurant";
      const trade = this.tradePlan(resident);
      // Give a diner time to finish the last stretch even if the shift resumes.
      if (!trade && !emergencyRest && resident.goal === "meal" && resident.routeStatus === "routing" &&
          this.timeMinutes < 845 && resident.stuckSeconds < 6 && resident.waitingVenueId === null &&
          this.venueOpen(this.venue(this.world.restaurantId)!)) continue;
      const plan = trade ?? (emergencyRest
        ? { key: this.day + "-need-rest", goal: "home" as const, destinationBuildingId: resident.homeBuildingId, action: "RestAtHome" as const, intent: "Returning home to recover", minimumDwell: 35 }
        : emergencyMeal ? this.breakPlan(resident, this.day + "-need-meal", true) : this.routinePlan(resident));
      const counterClosed = resident.goal === "errand" && resident.destinationBuildingId === this.world.groceryId &&
        !this.venueOpen(this.venue(this.world.groceryId)!);
      if (counterClosed) this.applyPlan(resident, plan, true);
      else if (resident.scheduleKey !== plan.key && (this.globalMinute() >= resident.dwellUntilMinute || emergencyRest || emergencyMeal)) this.applyPlan(resident, plan);
      if (resident.motionState === "waiting-capacity" && resident.waitingVenueId === null && this.globalMinute() >= resident.retryAtMinute) this.applyPlan(resident, plan, true);
      if (resident.routeStatus === "blocked" && resident.routeTopologyVersion !== this.world.topologyVersion) this.applyPlan(resident, plan, true);
    }
    this.meetNeighbours();
  }

  step(dt = 1 / 30) {
    // Observer motion uses screen time, even when the town clock is paused.
    this.stepFlights(dt);
    if (this.paused) return;
    let remaining = dt * this.timeScale;
    while (remaining > 0.000001) {
      const substep = Math.min(1 / 30, remaining);
      this.stepSubstep(substep);
      remaining -= substep;
    }
  }

  private stepFlights(dt: number) {
    for (const resident of this.residents) {
      const ascent = resident.ascent;
      if (ascent && resident.dimensionalState === DimensionalState.BeingLifted) {
        ascent.elapsed = Math.min(ascent.duration, ascent.elapsed + dt);
        const t = ascent.elapsed / ascent.duration;
        resident.altitude = ascent.altitude * t * t * (3 - 2 * t);
        if (t === 1) {
          resident.ascent = undefined;
          resident.dimensionalState = DimensionalState.OffPlane;
        }
      }
      const descent = resident.descent;
      if (!descent || resident.dimensionalState !== DimensionalState.BeingReinserted) continue;
      descent.elapsed = Math.min(descent.duration, descent.elapsed + dt);
      const progress = descent.elapsed / descent.duration;
      resident.altitude = descent.startAltitude * (1 - progress * progress);
      if (progress < 1) continue;
      // A moving citizen or a new boundary can occupy the spot during the fall.
      const issue = landingIssue(this.world, this.residents, resident, resident.position);
      if (issue) {
        resident.altitude = descent.startAltitude;
        resident.descent = undefined;
        resident.dimensionalState = DimensionalState.OffPlane;
        resident.intent = "Waiting for a clear landing";
        resident.destinationName = "Above the plane";
        this.completedDrops.push({ residentId: resident.id, ok: false, message: issue });
        continue;
      }
      const response = this.completeReinsert(resident, resident.position);
      const message = descent.venueName
        ? `Clear spot inside ${descent.venueName}. ${response.message}`
        : response.message;
      this.completedDrops.push({ residentId: resident.id, ok: true, message });
    }
  }

  takeCompletedDrops() {
    const completed = this.completedDrops;
    this.completedDrops = [];
    return completed;
  }

  private stepSubstep(dt: number) {
    this.tick += 1;
    const previousMinute = this.timeMinutes;
    this.timeMinutes += dt * 2.4;
    if (this.timeMinutes >= 1440) {
      this.timeMinutes %= 1440;
      this.day += 1;
      this.residents.forEach((resident) => { resident.scheduleKey = ""; });
    }
    const simulatedMinutes = previousMinute <= this.timeMinutes ? this.timeMinutes - previousMinute : 1440 - previousMinute + this.timeMinutes;
    this.updateNeeds(simulatedMinutes);
    advanceTrade(this.economy, this.world, this.residents, simulatedMinutes, this.day);
    if (this.tick % 6 === 0) this.updateSchedules();
    this.stepResidents(dt);
  }

  private updateNeeds(minutes: number) {
    for (const resident of this.residents) {
      if (resident.action === "RestAtHome") resident.needs.rest = clamp(resident.needs.rest + minutes * 0.006, 0, 1);
      else resident.needs.rest = clamp(resident.needs.rest - minutes * 0.0007, 0, 1);
      // A simple breakfast at home keeps a missed sale from becoming an
      // endless emergency. Paid meals and packed food replenish on arrival.
      if (resident.action === "RestAtHome" && this.timeMinutes < 420 && resident.needs.nourishment < 0.8) {
        resident.needs.nourishment = Math.min(0.8, resident.needs.nourishment + minutes * 0.0024);
      } else resident.needs.nourishment = clamp(resident.needs.nourishment - minutes * 0.00072, 0, 1);
      if (resident.action === "Socialize") resident.needs.belonging = clamp(resident.needs.belonging + minutes * 0.006, 0, 1);
      else if (resident.action === "Leisure") resident.needs.belonging = clamp(resident.needs.belonging + minutes * 0.001, 0, 1);
      else resident.needs.belonging = clamp(resident.needs.belonging - minutes * 0.00035, 0, 1);
      if (resident.action === "Work") resident.needs.purpose = clamp(resident.needs.purpose + minutes * 0.004, 0, 1);
      else resident.needs.purpose = clamp(resident.needs.purpose - minutes * 0.0003, 0, 1);
    }
  }

  private walkingSpeed(resident: ResidentState) {
    // A personal stride with a slight change of pace for purpose and fatigue.
    const stride = 0.89 + ((resident.id * 43 + this.world.seed) % 23) / 100;
    const urgency = resident.goal === "delivery" ? 1.16 : resident.goal === "leisure" ? 0.86
      : resident.goal === "meal" && resident.needs.nourishment < 0.35 ? 1.1 : 1;
    return WALK_SPEED * stride * urgency * (0.92 + resident.needs.rest * 0.12);
  }

  private preferredVelocity(resident: ResidentState, dt: number): Vec2 {
    if (resident.dimensionalState !== DimensionalState.OnPlane) return { x: 0, z: 0 };
    resident.waitingForResidentId = null;
    if (resident.controller === "player") {
      resident.action = "PlayerControlled";
      resident.routeStatus = "idle";
      resident.motionState = "controlled";
      const input = this.tick - resident.input.receivedTick > PLAYER_INPUT_TIMEOUT_TICKS ? { x: 0, z: 0 } : resident.input.move;
      const speed = resident.input.sprint ? PLAYER_BRISK_SPEED : PLAYER_WALK_SPEED;
      if (resident.input.mode === "steering") {
        resident.rotation += input.x * NATIVE_TURN_SPEED * dt;
        return {
          x: Math.sin(resident.rotation) * input.z * speed,
          z: Math.cos(resident.rotation) * input.z * speed
        };
      }
      return { x: input.x * speed, z: input.z * speed };
    }
    if (resident.routeStatus !== "routing" || !resident.route.length) return { x: 0, z: 0 };
    if (resident.routeTopologyVersion !== this.world.topologyVersion) {
      this.applyPlan(resident, this.schedulePlan(resident), true);
      if (resident.routeStatus !== "routing") return { x: 0, z: 0 };
    }
    let waypoint = resident.route[resident.routeIndex];
    // Leave a crowded approach as soon as the next leg is safely in sight.
    const next = resident.route[resident.routeIndex + 1];
    if (next && resident.stuckSeconds > 0.7 && lineClear(this.world, resident.position, next, collisionRadius(resident))) {
      resident.routeIndex++;
      waypoint = next;
    }
    while (waypoint && Math.hypot(waypoint.x - resident.position.x, waypoint.z - resident.position.z) <= (resident.routeIndex === resident.route.length - 1 ? ARRIVAL_DISTANCE : 0.68)) {
      resident.routeIndex += 1;
      if (resident.routeIndex >= resident.route.length) {
        this.arrive(resident, this.findAnchor(resident.destinationAnchorId));
        return { x: 0, z: 0 };
      }
      waypoint = resident.route[resident.routeIndex];
    }
    if (!waypoint) return { x: 0, z: 0 };
    const dx = waypoint.x - resident.position.x;
    const dz = waypoint.z - resident.position.z;
    const distance = Math.max(0.0001, Math.hypot(dx, dz));
    const final = resident.routeIndex === resident.route.length - 1;
    const speed = this.walkingSpeed(resident) * (final ? clamp(distance / 1.6, 0.32, 1) : 1);
    resident.action = "Travel";
    resident.motionState = "moving";
    resident.blockedReason = null;
    // Two citizens on reciprocal courses both keep right. A lateral
    // component also lets someone round a stationary neighbour after a stall.
    const side = resident.stuckSeconds > 0.55 ? 0.9 : 0;
    return { x: (dx - dz * side) / distance * speed, z: (dz + dx * side) / distance * speed };
  }

  private yieldAtDoor(resident: ResidentState, desired: Vec2) {
    // Navigation puts the exact centre of each crossing in the route. Pedestrians
    // passing a building, seated patrons and people leaving the doorway never queue.
    if (resident.controller === "player" || resident.routeStatus !== "routing") return;
    const upcoming = resident.route.slice(resident.routeIndex, resident.routeIndex + 3);
    const portal = this.world.portals.find(({ a, b }) => upcoming.some(point =>
      Math.abs(point.x - (a.x + b.x) / 2) < 0.01 && Math.abs(point.z - (a.z + b.z) / 2) < 0.01));
    if (!portal) return;
    const x = resident.position.x - (portal.a.x + portal.b.x) / 2;
    const z = resident.position.z - (portal.a.z + portal.b.z) / 2;
    if (Math.hypot(x, z) > 4.5) return;
    const portalId = portal.id;
    const queue = this.portalQueues.get(portalId) ?? [];
    if (!queue.includes(resident.id)) {
      queue.push(resident.id);
      this.portalQueues.set(portalId, queue);
    }
    let lease = this.portalLeases.get(portalId);
    if (lease && (this.tick >= lease.expiresTick || this.residents[lease.residentId]?.dimensionalState !== DimensionalState.OnPlane)) {
      this.portalLeases.delete(portalId);
      lease = undefined;
    }
    if (!lease && queue.length) {
      lease = { residentId: queue[0], grantedTick: this.tick, expiresTick: this.tick + 90 };
      this.portalLeases.set(portalId, lease);
    }
    if (lease?.residentId === resident.id) return;
    // Wait to one side, keeping the centre free for someone coming the other way.
    const horizontal = portal.a.z === portal.b.z;
    const normal = horizontal ? z : x;
    const side = horizontal ? x : z;
    const offset = (side < 0 ? -1 : 1) * 3.25;
    const clear = (normal < 0 ? -1 : 1) * 2.85;
    desired.x = clamp((horizontal ? offset - x : clear - x) * 1.6, -2, 2);
    desired.z = clamp((horizontal ? clear - z : offset - x) * 1.6, -2, 2);
    const venue = this.world.buildings.find((candidate) => (
      candidate.regionId === portal.regionA || candidate.regionId === portal.regionB
    ));
    resident.motionState = "waiting-portal";
    resident.blockedReason = venue
      ? `Yielding at the ${venue.shortName} opening.`
      : "Yielding at an opening while another citizen crosses.";
    resident.waitingForResidentId = lease?.residentId ?? null;
  }

  private slideAlongWall(resident: ResidentState, velocity: Vec2, dt: number): Vec2 {
    const radius = collisionRadius(resident);
    const next = {
      x: clamp(resident.position.x + velocity.x * dt, this.world.bounds.minX + radius, this.world.bounds.maxX - radius),
      z: clamp(resident.position.z + velocity.z * dt, this.world.bounds.minZ + radius, this.world.bounds.maxZ - radius)
    };
    if (!wallCollision(next, radius, this.world.walls)) return next;
    const wall = nearestWall(next, this.world.walls, radius + 0.6);
    if (!wall) return { ...resident.position };
    const dx = wall.b.x - wall.a.x;
    const dz = wall.b.z - wall.a.z;
    // A circular footprint meets a rounded corner at a wall endpoint. Use
    // that contact's tangent, otherwise an axis-aligned slide can pin it there.
    const fraction = clamp(((resident.position.x - wall.a.x) * dx + (resident.position.z - wall.a.z) * dz) /
      Math.max(0.0001, dx * dx + dz * dz), 0, 1);
    const nx = resident.position.x - (wall.a.x + dx * fraction);
    const nz = resident.position.z - (wall.a.z + dz * fraction);
    const length = Math.max(0.0001, Math.hypot(nx, nz));
    const tangent = { x: -nz / length, z: nx / length };
    const along = velocity.x * tangent.x + velocity.z * tangent.z;
    const slide = {
      x: clamp(resident.position.x + tangent.x * along * dt, this.world.bounds.minX + radius, this.world.bounds.maxX - radius),
      z: clamp(resident.position.z + tangent.z * along * dt, this.world.bounds.minZ + radius, this.world.bounds.maxZ - radius)
    };
    return wallCollision(slide, radius, this.world.walls) ? { ...resident.position } : slide;
  }

  private releaseFinishedPortalLeases() {
    for (const [portalId, lease] of [...this.portalLeases]) {
      const resident = this.residents[lease.residentId];
      const portal = this.world.portals.find((candidate) => candidate.id === portalId);
      const center = portal ? { x: (portal.a.x + portal.b.x) / 2, z: (portal.a.z + portal.b.z) / 2 } : undefined;
      const distance = resident && center ? Math.hypot(resident.position.x - center.x, resident.position.z - center.z) : Number.POSITIVE_INFINITY;
      if (this.tick >= lease.expiresTick || resident?.routeStatus !== "routing" || (this.tick - lease.grantedTick > 12 && distance > 4.5)) {
        this.portalLeases.delete(portalId);
        const queue = (this.portalQueues.get(portalId) ?? []).filter((residentId) => residentId !== lease.residentId);
        if (queue.length) this.portalQueues.set(portalId, queue);
        else this.portalQueues.delete(portalId);
      }
    }
  }

  private stepResidents(dt: number) {
    const count = this.residents.length;
    const poses = this.residents.map((resident) => ({ position: { ...resident.position }, velocity: { ...resident.velocity } }));
    const desired = this.residents.map((resident) => this.preferredVelocity(resident, dt));

    for (let first = 0; first < count; first += 1) {
      const a = this.residents[first];
      if (a.dimensionalState !== DimensionalState.OnPlane) continue;
      for (let second = first + 1; second < count; second += 1) {
        const b = this.residents[second];
        if (b.dimensionalState !== DimensionalState.OnPlane) continue;
        if (Math.abs(a.position.x - b.position.x) > 12 || Math.abs(a.position.z - b.position.z) > 12) continue;
        const futureA = { x: poses[first].position.x + desired[first].x * 0.55, z: poses[first].position.z + desired[first].z * 0.55 };
        const futureB = { x: poses[second].position.x + desired[second].x * 0.55, z: poses[second].position.z + desired[second].z * 0.55 };
        let dx = futureA.x - futureB.x;
        let dz = futureA.z - futureB.z;
        let distance = Math.hypot(dx, dz);
        const preferred = collisionRadius(a) + collisionRadius(b) + 0.16;
        if (distance >= preferred + 0.55) continue;
        if (distance < 0.0001) {
          const angle = ((a.id + 1) * 2.399963229728653) % (Math.PI * 2);
          dx = Math.cos(angle);
          dz = Math.sin(angle);
          distance = 1;
        }
        const strength = clamp((preferred + 0.55 - distance) / (preferred + 0.55), 0, 1) * 2.25;
        const nx = dx / distance;
        const nz = dz / distance;
        const aShare = a.controller === "player" && b.controller !== "player" ? 0.18 : b.controller === "player" && a.controller !== "player" ? 0.82 : 0.5;
        const bShare = 1 - aShare;
        desired[first].x += nx * strength * aShare;
        desired[first].z += nz * strength * aShare;
        desired[second].x -= nx * strength * bShare;
        desired[second].z -= nz * strength * bShare;
      }
    }

    const candidates = this.residents.map((resident, index) => {
      if (resident.dimensionalState !== DimensionalState.OnPlane) return { ...resident.position };
      const maximum = resident.controller === "player"
        ? resident.input.sprint ? PLAYER_BRISK_SPEED : PLAYER_WALK_SPEED
        : this.walkingSpeed(resident);
      const acceleration = resident.controller === "player" ? PLAYER_ACCELERATION : ACCELERATION;
      const normalized = normalize({ x: desired[index].x / maximum, z: desired[index].z / maximum });
      const targetVelocity = { x: normalized.x * maximum, z: normalized.z * maximum };
      this.yieldAtDoor(resident, targetVelocity);
      const velocity = {
        x: moveToward(resident.velocity.x, targetVelocity.x, acceleration * dt),
        z: moveToward(resident.velocity.z, targetVelocity.z, acceleration * dt)
      };
      return this.slideAlongWall(resident, velocity, dt);
    });

    for (let iteration = 0; iteration < 6; iteration += 1) {
      let touched = false;
      for (let first = 0; first < count; first += 1) {
        const a = this.residents[first];
        if (a.dimensionalState !== DimensionalState.OnPlane) continue;
        for (let second = first + 1; second < count; second += 1) {
          const b = this.residents[second];
          if (b.dimensionalState !== DimensionalState.OnPlane) continue;
          let dx = candidates[first].x - candidates[second].x;
          let dz = candidates[first].z - candidates[second].z;
          let distance = Math.hypot(dx, dz);
          const minimum = collisionRadius(a) + collisionRadius(b) + 0.01;
          if (distance >= minimum - 0.0001) continue;
          touched = true;
          if (distance < 0.0001) {
            const angle = ((a.id + 1) * 2.399963229728653) % (Math.PI * 2);
            dx = Math.cos(angle);
            dz = Math.sin(angle);
            distance = 1;
          }
          const overlap = minimum - distance;
          const nx = dx / distance;
          const nz = dz / distance;
          const aShare = a.controller === "player" && b.controller !== "player" ? 0.2 : b.controller === "player" && a.controller !== "player" ? 0.8 : 0.5;
          // Against a wall a body may have no room for its half of the
          // correction. Transfer the remainder instead of losing it every tick.
          const push = (index: number, amount: number) => {
            const point = candidates[index];
            const radius = collisionRadius(this.residents[index]);
            const next = { x: point.x + nx * amount, z: point.z + nz * amount };
            if (wallCollision(next, radius, this.world.walls)) {
              if (!wallCollision({ x: next.x, z: point.z }, radius, this.world.walls)) next.z = point.z;
              else if (!wallCollision({ x: point.x, z: next.z }, radius, this.world.walls)) next.x = point.x;
              else return 0;
            }
            candidates[index] = next;
            return (next.x - point.x) * nx + (next.z - point.z) * nz;
          };
          const moved = push(first, overlap * aShare);
          const rest = overlap - moved + push(second, moved - overlap);
          if (rest > 0.0001) push(first, rest);
        }
      }
      if (!touched) break;
    }

    this.residents.forEach((resident, index) => {
      if (resident.dimensionalState !== DimensionalState.OnPlane) return;
      const before = poses[index].position;
      const velocity = { x: (candidates[index].x - before.x) / dt, z: (candidates[index].z - before.z) / dt };
      resident.position = candidates[index];
      resident.velocity = velocity;
      const speed = Math.hypot(velocity.x, velocity.z);
      if (speed > 0.08 && !(resident.controller === "player" && resident.input.mode === "steering")) {
        resident.rotation = lerpAngle(resident.rotation, Math.atan2(velocity.x, velocity.z), Math.min(1, dt * 8));
      }

      if (resident.controller === "player") {
        const trying = resident.input.mode === "steering"
          ? Math.abs(resident.input.move.z) > 0.1
          : Math.hypot(resident.input.move.x, resident.input.move.z) > 0.1;
        resident.playerBlockedSeconds = trying && speed < 0.08 ? resident.playerBlockedSeconds + dt : 0;
        resident.blockedReason = resident.playerBlockedSeconds > 2 ? "The way is blocked. Back away or return to the last clear place." : null;
        if (speed > 0.25) resident.lastClearPosition = { ...resident.position };
        return;
      }

      if (resident.motionState === "waiting-capacity" || resident.motionState === "waiting-portal") {
        resident.waitSeconds += dt;
        if (resident.waitSeconds >= 8 && !resident.blockedEventSent) {
          resident.blockedEventSent = true;
          const summary = resident.motionState === "waiting-capacity"
            ? `${resident.name} waits outside ${resident.destinationName}; the admission queue is moving in order.`
            : `${resident.name} yields at a doorway while another citizen crosses.`;
          this.emit("route", summary, [resident.id], resident.position, resident.waitingVenueId ?? undefined);
        }
        return;
      }
      resident.waitSeconds = 0;
      if (resident.routeStatus !== "routing") return;
      const remaining = this.routeDistance(resident);
      if (remaining < resident.lastRouteDistance - 0.02) {
        resident.lastRouteDistance = remaining;
        resident.stuckSeconds = 0;
        resident.replanAttempts = 0;
      } else resident.stuckSeconds += dt;
      if (resident.stuckSeconds > 1.25) {
        resident.motionState = "blocked";
        resident.blockedReason = "Yielding while the route ahead clears.";
      }
      if (resident.stuckSeconds > 2.5 && resident.replanAttempts === 0) {
        const target = this.findAnchor(resident.destinationAnchorId);
        if (target) {
          resident.route = findPath(this.world, resident.position, target.position, collisionRadius(resident));
          resident.routeIndex = 0;
          resident.routeTopologyVersion = this.world.topologyVersion;
          resident.lastRouteDistance = this.routeDistance(resident);
          resident.replanAttempts = 1;
        }
      }
      if (resident.stuckSeconds > 6) {
        // Retry through the normal scheduler so needs and parcels retain priority.
        resident.scheduleKey = "";
        resident.dwellUntilMinute = 0;
      }
    });
    this.releaseFinishedPortalLeases();
  }

  private findAnchor(id: string | null): ActivityAnchor | undefined {
    if (!id) return undefined;
    for (const building of this.world.buildings) {
      const anchor = building.anchors.find((candidate) => candidate.id === id);
      if (anchor) return anchor;
    }
    for (const place of this.world.publicPlaces) {
      const anchor = place.anchors.find((candidate) => candidate.id === id);
      if (anchor) return anchor;
    }
    return undefined;
  }

  beginControl(residentId: number): { ok: boolean; message: string } {
    const resident = this.residents[residentId];
    if (!resident || resident.dimensionalState !== DimensionalState.OnPlane) return { ok: false, message: "That citizen is not available for planar control." };
    this.residents.forEach((candidate) => {
      if (candidate.controller === "player") this.endControl(candidate.id, true);
    });
    this.releaseReservation(resident);
    this.timeScaleBeforeControl = this.timeScale;
    this.timeScale = 1;
    resident.controller = "player";
    resident.input = { mode: "world", move: { x: 0, z: 0 }, sprint: false, sequence: 0, receivedTick: this.tick, sentAt: 0 };
    resident.velocity = { x: 0, z: 0 };
    resident.route = [];
    resident.routeStatus = "idle";
    resident.motionState = "controlled";
    resident.blockedReason = null;
    resident.waitSeconds = 0;
    resident.action = "PlayerControlled";
    resident.intent = "Waiting for your input";
    resident.destinationBuildingId = null;
    resident.destinationAnchorId = null;
    resident.destinationName = "Your chosen path";
    return { ok: true, message: `You now control ${resident.name}. Their routine is paused until you release them.` };
  }

  setInput(residentId: number, move: Vec2, sprint: boolean, sequence = 0, sentAt = 0): boolean {
    const resident = this.residents[residentId];
    if (!resident || resident.controller !== "player") return false;
    if (sequence < resident.input.sequence) return false;
    resident.input = { mode: "world", move: normalize({ x: clamp(move.x, -1, 1), z: clamp(move.z, -1, 1) }), sprint, sequence, receivedTick: this.tick, sentAt };
    return true;
  }

  setSteeringInput(residentId: number, forward: number, turn: number, sprint: boolean, sequence = 0, sentAt = 0): boolean {
    const resident = this.residents[residentId];
    if (!resident || resident.controller !== "player") return false;
    if (sequence < resident.input.sequence) return false;
    resident.input = {
      mode: "steering",
      move: { x: clamp(turn, -1, 1), z: clamp(forward, -1, 1) },
      sprint,
      sequence,
      receivedTick: this.tick,
      sentAt
    };
    return true;
  }

  endControl(residentId: number, resumeRoutine: boolean): { ok: boolean; message: string } {
    const resident = this.residents[residentId];
    if (!resident || resident.controller !== "player") return { ok: false, message: "That citizen is not currently under your control." };
    resident.controller = "ai";
    resident.input = { mode: "world", move: { x: 0, z: 0 }, sprint: false, sequence: resident.input.sequence + 1, receivedTick: this.tick, sentAt: 0 };
    resident.velocity = { x: 0, z: 0 };
    this.timeScale = this.timeScaleBeforeControl;
    resident.scheduleKey = "";
    if (resumeRoutine) this.applyPlan(resident, this.schedulePlan(resident), true);
    return { ok: true, message: `${resident.name} resumes their own routine from this position.` };
  }

  recoverResident(residentId: number): { ok: boolean; message: string } {
    const resident = this.residents[residentId];
    if (!resident || resident.controller !== "player") return { ok: false, message: "Only the citizen under your control can be returned." };
    resident.position = { ...resident.lastClearPosition };
    resident.velocity = { x: 0, z: 0 };
    resident.input = { ...resident.input, move: { x: 0, z: 0 }, receivedTick: this.tick };
    resident.playerBlockedSeconds = 0;
    resident.blockedReason = null;
    return { ok: true, message: `${resident.name} returns to the last clear place.` };
  }

  createResident(profile: ResidentProfile): { ok: boolean; message: string; resident?: ResidentStatic } {
    if (this.residents.length >= MAX_ACTIVE_RESIDENTS) return { ok: false, message: "The two guest houses are full; this town can support twenty-four active citizens." };
    const occupancy = new Map<number, number>();
    const employment = new Map<number, number>();
    for (const resident of this.residents) {
      occupancy.set(resident.homeBuildingId, (occupancy.get(resident.homeBuildingId) ?? 0) + 1);
      if (resident.scheduleTemplate !== "route-worker") employment.set(resident.workplaceId, (employment.get(resident.workplaceId) ?? 0) + 1);
    }
    const home = this.world.buildings.find((building) => building.kind === "home" && (occupancy.get(building.id) ?? 0) < 2);
    const workplace = this.world.buildings.find((building) => building.staffCapacity > 0 && (employment.get(building.id) ?? 0) < building.staffCapacity);
    if (!home || !workplace) return { ok: false, message: "No compatible home and occupation are currently available." };
    const id = this.residents.length;
    const homeSlot = occupancy.get(home.id) ?? 0;
    const workSlot = employment.get(workplace.id) ?? 0;
    const staticResident: ResidentStatic = {
      id,
      name: profile.name.trim() || `Citizen ${id + 1}`,
      sides: profile.sides,
      radius: 0.72 + profile.sides * 0.035,
      color: profile.color,
      rim: profile.rim,
      homeBuildingId: home.id,
      workplaceId: workplace.id,
      homeSlot,
      workSlot,
      role: `apprentice ${workplace.shortName.toLowerCase()} worker`,
      scheduleTemplate: workplace.kind === "restaurant" ? "restaurant" : workplace.kind === "grocery" ? "early-service" : "day-worker"
    };
    const anchor = home.anchors.filter((candidate) => candidate.kind === "home")[homeSlot];
    const resident: ResidentState = {
      ...staticResident,
      position: { ...anchor.position },
      rotation: anchor.facing,
      altitude: 0,
      dimensionalState: DimensionalState.OnPlane,
      action: "RestAtHome",
      goal: "home",
      destinationBuildingId: home.id,
      destinationAnchorId: anchor.id,
      dwellUntilMinute: 0,
      controller: "ai",
      needs: { rest: 1, nourishment: 0.85, belonging: 0.7, purpose: 0.65 },
      institutionalStatus: 0.35,
      higherDimensionBelief: 0.08,
      memories: [],
      velocity: { x: 0, z: 0 },
      route: [],
      routeIndex: 0,
      routeTopologyVersion: this.world.topologyVersion,
      routeStatus: "arrived",
      input: { mode: "world", move: { x: 0, z: 0 }, sprint: false, sequence: 0, receivedTick: this.tick, sentAt: 0 },
      scheduleKey: "",
      intent: "Arriving at a new home",
      destinationName: home.name,
      reservationId: null,
      stuckSeconds: 0,
      routeStartDistance: 0,
      lastRouteDistance: 0,
      replanAttempts: 0,
      motionState: "arrived",
      waitSeconds: 0,
      blockedReason: null,
      waitingForResidentId: null,
      waitingVenueId: null,
      retryAtMinute: 0,
      lastClearPosition: { ...anchor.position },
      playerBlockedSeconds: 0,
      routeWorkerStop: 0,
      blockedEventSent: false
    };
    this.residents.push(resident);
    this.economy.accounts.push(newAccount(id));
    this.emit("arrival", `${resident.name} joins ${home.shortName} and takes work at ${workplace.shortName}.`, [id], resident.position, home.id);
    return { ok: true, message: `${resident.name} has joined the town, living at ${home.shortName} and working at ${workplace.shortName}.`, resident: staticResident };
  }

  private captureTopologyUndo() {
    this.topologyUndo = {
      walls: this.world.walls.map((wall) => ({ ...wall, a: { ...wall.a }, b: { ...wall.b } })),
      portals: this.world.portals.map((portal) => ({ ...portal, a: { ...portal.a }, b: { ...portal.b } }))
    };
  }

  undoIntervention(): { ok: boolean; message: string } {
    const remembered = this.topologyUndo;
    if (!remembered) return { ok: false, message: "There is no recent plane change to undo." };
    this.world = {
      ...this.world,
      topologyVersion: this.world.topologyVersion + 1,
      walls: remembered.walls.map((wall) => ({ ...wall, a: { ...wall.a }, b: { ...wall.b } })),
      portals: remembered.portals.map((portal) => ({ ...portal, a: { ...portal.a }, b: { ...portal.b } }))
    };
    this.topologyUndo = undefined;
    this.reservations.clear();
    this.venueQueues.clear();
    this.replanAfterTopologyChange();
    this.emit("intervention", "The latest plane change is undone.", []);
    return { ok: true, message: "The latest plane change has been undone." };
  }

  lift(residentId: number, rise?: { altitude: number; duration: number }): { ok: boolean; message: string } {
    const resident = this.residents[residentId];
    if (!resident || resident.dimensionalState !== DimensionalState.OnPlane) return { ok: false, message: "That citizen cannot be lifted now." };
    this.releaseReservation(resident);
    resident.dimensionalState = rise ? DimensionalState.BeingLifted : DimensionalState.OffPlane;
    resident.ascent = rise ? { ...rise, elapsed: 0 } : undefined;
    resident.descent = undefined;
    resident.altitude = rise ? 0 : 5;
    resident.velocity = { x: 0, z: 0 };
    resident.blockedReason = null;
    resident.waitingForResidentId = null;
    resident.waitSeconds = 0;
    resident.route = [];
    resident.routeIndex = 0;
    resident.routeStartDistance = 0;
    resident.action = "Stranded";
    resident.routeStatus = "idle";
    resident.motionState = "idle";
    resident.intent = "Suspended beyond every planar relation";
    resident.destinationBuildingId = null;
    resident.destinationAnchorId = null;
    resident.destinationName = "Above the plane";
    resident.higherDimensionBelief = clamp(resident.higherDimensionBelief + 0.42, 0, 1);
    resident.memories.push({ type: "lifted", tick: this.tick, position: { ...resident.position }, confidence: 1 });
    this.emit("dimensional", `${resident.name} vanishes upward from every familiar line of sight.`, [residentId], resident.position);
    return { ok: true, message: `${resident.name} is above the plane.` };
  }

  moveLifted(residentId: number, target: Vec2, altitude = 5) {
    const resident = this.residents[residentId];
    if (!resident || resident.dimensionalState !== DimensionalState.OffPlane) return false;
    resident.position = { x: clamp(target.x, this.world.bounds.minX, this.world.bounds.maxX), z: clamp(target.z, this.world.bounds.minZ, this.world.bounds.maxZ) };
    resident.altitude = clamp(altitude, 1.5, 14);
    return true;
  }

  rotateLifted(residentId: number, radians: number) {
    const resident = this.residents[residentId];
    if (resident?.dimensionalState === DimensionalState.OffPlane) resident.rotation += radians;
  }

  drop(residentId: number, target?: Vec2, reducedMotion = false, venueId?: number): { ok: boolean; message: string } {
    const resident = this.residents[residentId];
    if (!resident || resident.dimensionalState !== DimensionalState.OffPlane) return { ok: false, message: "Lift a citizen before dropping them." };
    const venue = venueId === undefined ? undefined : this.venue(venueId);
    if (venueId !== undefined && !venue) return { ok: false, message: "Choose an existing building." };
    const landing = venue ? freeInteriorPoint(this.world, this.residents, resident, venue) : target ?? resident.position;
    if (!landing) return { ok: false, message: "No clear spot was found inside. Choose another landing." };
    const issue = landingIssue(this.world, this.residents, resident, landing);
    if (issue) return { ok: false, message: issue };
    const startAltitude = Math.max(1.5, resident.altitude);
    resident.position = { ...landing };
    resident.dimensionalState = DimensionalState.BeingReinserted;
    resident.velocity = { x: 0, z: 0 };
    resident.intent = "Falling back toward Flatland";
    resident.destinationName = "The plane below";
    resident.descent = {
      startAltitude,
      elapsed: 0,
      venueName: venue?.shortName,
      duration: reducedMotion ? 0.18 : clamp(0.85 + Math.sqrt(startAltitude) * 0.25, 1.1, 1.8)
    };
    this.emit("dimensional", `${resident.name} is released and begins falling back toward the plane.`, [residentId], resident.position);
    return { ok: true, message: `${resident.name} is falling back toward Flatland.` };
  }

  reinsert(residentId: number, target: Vec2): { ok: boolean; message: string } {
    const resident = this.residents[residentId];
    if (!resident || resident.dimensionalState !== DimensionalState.OffPlane) return { ok: false, message: "Lift a citizen before choosing a destination." };
    const issue = landingIssue(this.world, this.residents, resident, target);
    if (issue) return { ok: false, message: issue };
    return this.completeReinsert(resident, target);
  }

  private completeReinsert(resident: ResidentState, target: Vec2): { ok: boolean; message: string } {
    resident.position = { ...target };
    resident.lastClearPosition = { ...target };
    resident.altitude = 0;
    resident.dimensionalState = DimensionalState.OnPlane;
    resident.descent = undefined;
    resident.memories.push({ type: "reinserted", tick: this.tick, position: { ...target }, confidence: 0.95 });
    resident.scheduleKey = `${this.day}-seek-exit`;
    resident.goal = "seek-exit";
    resident.destinationBuildingId = null;
    resident.destinationName = "Abbott Square";
    resident.intent = "Seeking a comprehensible route after reappearing";
    const square = this.world.publicPlaces.find((place) => place.id === "abbott-square")!;
    const anchor = square.anchors[resident.id % square.anchors.length];
    resident.destinationAnchorId = anchor.id;
    resident.route = findPath(this.world, resident.position, anchor.position, collisionRadius(resident));
    resident.routeIndex = 0;
    resident.routeTopologyVersion = this.world.topologyVersion;
    resident.routeStatus = resident.route.length ? "routing" : "blocked";
    resident.motionState = resident.route.length ? "moving" : "blocked";
    resident.routeStartDistance = this.routeDistance(resident);
    resident.lastRouteDistance = resident.routeStartDistance;
    resident.action = resident.route.length ? "Travel" : "Stranded";
    resident.blockedEventSent = false;
    if (resident.controller === "player") {
      resident.route = [];
      resident.routeIndex = 0;
      resident.routeStatus = "idle";
      resident.motionState = "controlled";
      resident.action = "PlayerControlled";
      resident.intent = "Waiting for your input";
      resident.destinationBuildingId = null;
      resident.destinationAnchorId = null;
      resident.destinationName = "Your chosen path";
      resident.blockedReason = null;
    }
    if (resident.controller !== "player" && !resident.route.length) this.emitRouteBlocked(resident);
    this.emit("dimensional", `${resident.name} returns within a boundary no Flatlander saw them cross.`, [resident.id], target);
    return resident.controller === "player"
      ? { ok: true, message: `${resident.name} has returned under your control.` }
      : { ok: true, message: resident.route.length ? `${resident.name} has returned and is seeking familiar streets.` : `${resident.name} has returned inside a region with no planar exit.` };
  }

  cutAt(target: Vec2): { ok: boolean; message: string } {
    const sealedWall = nearestWall(target, this.world.walls);
    if (sealedWall?.reopens) {
      this.captureTopologyUndo();
      const portal = {
        id: this.nextPortalId++,
        a: { ...sealedWall.a },
        b: { ...sealedWall.b },
        regionA: sealedWall.reopens.regionA,
        regionB: sealedWall.reopens.regionB,
        sourceWallId: sealedWall.reopens.sourceWallId
      };
      this.world = {
        ...this.world,
        walls: this.world.walls.filter((wall) => wall.id !== sealedWall.id),
        portals: [...this.world.portals, portal],
        topologyVersion: this.world.topologyVersion + 1
      };
      this.emit("intervention", "A sealed opening is restored exactly where it had been.", [], target, portal.regionB);
      this.replanAfterTopologyChange();
      return { ok: true, message: "The sealed opening has been reopened." };
    }
    const opening = createOpeningAt(target, this.world.walls, this.world.portals, this.nextPortalId++, EDITABLE_OPENING_WIDTH);
    if (!opening) return { ok: false, message: "No suitable boundary is close enough to cut." };
    this.captureTopologyUndo();
    this.world = { ...this.world, walls: opening.walls, portals: opening.portals, topologyVersion: this.world.topologyVersion + 1 };
    this.emit("intervention", "An opening appears where an unbroken boundary stood.", [], target);
    this.replanAfterTopologyChange();
    return { ok: true, message: "A new planar opening has been cut." };
  }

  sealAt(target: Vec2): { ok: boolean; message: string } {
    const portal = this.world.portals.reduce<(typeof this.world.portals)[number] | undefined>((best, candidate) => {
      const distance = distanceToSegment(target, candidate.a, candidate.b);
      return distance <= 7 && (!best || distance < distanceToSegment(target, best.a, best.b)) ? candidate : best;
    }, undefined);
    if (!portal) return { ok: false, message: "No opening is close enough to seal." };
    this.captureTopologyUndo();
    const nextWallId = Math.max(0, ...this.world.walls.map((wall) => wall.id)) + 1;
    this.world = {
      ...this.world,
      topologyVersion: this.world.topologyVersion + 1,
      portals: this.world.portals.filter((candidate) => candidate.id !== portal.id),
      walls: [...this.world.walls, {
        id: nextWallId,
        a: { ...portal.a },
        b: { ...portal.b },
        buildingId: portal.regionB,
        reopens: { regionA: portal.regionA, regionB: portal.regionB, sourceWallId: portal.sourceWallId }
      }]
    };
    this.emit("intervention", "A doorway closes into a continuous planar boundary.", [], target, portal.regionB);
    this.replanAfterTopologyChange();
    return { ok: true, message: "The opening has been sealed." };
  }

  resetPlane(): { ok: boolean; message: string } {
    this.captureTopologyUndo();
    this.world = {
      ...this.world,
      topologyVersion: this.world.topologyVersion + 1,
      walls: this.initialWalls.map((wall) => ({ ...wall, a: { ...wall.a }, b: { ...wall.b } })),
      portals: this.initialPortals.map((portal) => ({ ...portal, a: { ...portal.a }, b: { ...portal.b } }))
    };
    this.emit("intervention", "Every boundary and opening is restored to the town's original plan.", []);
    this.replanAfterTopologyChange();
    return { ok: true, message: "All plane changes have been reset." };
  }

  private replanAfterTopologyChange() {
    this.portalLeases.clear();
    this.portalQueues.clear();
    for (const resident of this.residents) {
      if (resident.controller === "player" || resident.dimensionalState !== DimensionalState.OnPlane) continue;
      if (resident.goal === "seek-exit") {
        const square = this.world.publicPlaces.find((place) => place.id === "abbott-square")!;
        const anchor = square.anchors[resident.id % square.anchors.length];
        resident.route = findPath(this.world, resident.position, anchor.position, collisionRadius(resident));
        resident.routeIndex = 0;
        resident.routeTopologyVersion = this.world.topologyVersion;
        resident.routeStatus = resident.route.length ? "routing" : "blocked";
        resident.motionState = resident.route.length ? "moving" : "blocked";
        resident.routeStartDistance = this.routeDistance(resident);
        resident.lastRouteDistance = resident.routeStartDistance;
        resident.action = resident.route.length ? "Travel" : "Stranded";
        if (resident.route.length) {
          resident.blockedEventSent = false;
          this.emit("route", `${resident.name} discovers that a planar route now exists.`, [resident.id], resident.position);
        }
      } else {
        const plan = this.schedulePlan(resident);
        this.applyPlan(resident, plan, true);
      }
    }
  }

  setClock(paused?: boolean, timeScale?: number) {
    if (paused !== undefined) this.paused = paused;
    if (timeScale !== undefined) {
      const requested = clamp(timeScale, 0.25, 16);
      if (this.residents.some((resident) => resident.controller === "player")) this.timeScaleBeforeControl = requested;
      else this.timeScale = requested;
    }
  }

  snapshot(): RenderSnapshot {
    const stride = 10;
    const data = new Float32Array(this.residents.length * stride);
    const telemetry: ResidentTelemetry[] = [];
    this.residents.forEach((resident, index) => {
      const offset = index * stride;
      data[offset] = resident.position.x;
      data[offset + 1] = resident.position.z;
      data[offset + 2] = resident.rotation;
      data[offset + 3] = resident.altitude;
      data[offset + 4] = resident.dimensionalState;
      data[offset + 5] = ACTION_CODE.get(resident.action) ?? 0;
      data[offset + 6] = resident.controller === "player" ? 1 : 0;
      data[offset + 7] = Math.hypot(resident.velocity.x, resident.velocity.z);
      data[offset + 8] = resident.velocity.x;
      data[offset + 9] = resident.velocity.z;
      const remaining = this.routeDistance(resident);
      telemetry.push({
        deliveryRoute: this.economy.accounts[resident.id].parcel && resident.goal === "delivery" && resident.destinationBuildingId !== null && resident.routeStatus === "routing"
          ? resident.route.slice(resident.routeIndex) : undefined,
        residentId: resident.id,
        action: resident.action,
        goal: resident.goal,
        destinationBuildingId: resident.destinationBuildingId,
        destinationName: resident.destinationName,
        intent: resident.intent,
        controller: resident.controller,
        routeStatus: resident.routeStatus,
        motionState: resident.motionState,
        routeProgress: resident.routeStartDistance > 0 ? clamp(1 - remaining / resident.routeStartDistance, 0, 1) : resident.routeStatus === "arrived" ? 1 : 0,
        waitSeconds: resident.waitSeconds,
        blockedReason: resident.blockedReason,
        waitingForResidentId: resident.waitingForResidentId,
        waitingVenueId: resident.waitingVenueId,
        velocity: { ...resident.velocity },
        needs: copyNeeds(resident.needs)
      });
    });
    return { economy: this.economy, tick: this.tick, timeMinutes: this.timeMinutes, day: this.day, stride, residentCount: this.residents.length, data, telemetry };
  }

  save(): WorldSaveV3 {
    return {
      version: 3,
      economy: structuredClone(this.economy),
      generatorVersion: 3,
      seed: this.world.seed,
      tick: this.tick,
      timeMinutes: this.timeMinutes,
      day: this.day,
      topologyVersion: this.world.topologyVersion,
      walls: this.world.walls,
      portals: this.world.portals,
      residents: this.residents.map((resident) => ({
        id: resident.id,
        name: resident.name,
        sides: resident.sides,
        radius: resident.radius,
        color: resident.color,
        rim: resident.rim,
        homeBuildingId: resident.homeBuildingId,
        workplaceId: resident.workplaceId,
        homeSlot: resident.homeSlot,
        workSlot: resident.workSlot,
        role: resident.role,
        scheduleTemplate: resident.scheduleTemplate,
        position: { ...resident.position },
        rotation: resident.rotation,
        altitude: resident.dimensionalState === DimensionalState.BeingReinserted ? 0 : resident.altitude,
        dimensionalState: resident.dimensionalState === DimensionalState.BeingReinserted ? DimensionalState.OnPlane : resident.dimensionalState,
        action: resident.action,
        goal: resident.goal,
        destinationBuildingId: resident.destinationBuildingId,
        destinationAnchorId: resident.destinationAnchorId,
        dwellUntilMinute: resident.dwellUntilMinute,
        routeWorkerStop: resident.routeWorkerStop,
        lastConversationDay: resident.lastConversationDay,
        controller: resident.controller,
        needs: copyNeeds(resident.needs),
        institutionalStatus: resident.institutionalStatus,
        higherDimensionBelief: resident.higherDimensionBelief,
        memories: resident.memories.map((memory) => ({ ...memory, position: { ...memory.position } }))
      })),
      events: this.events.slice(-120)
    };
  }

  load(save: WorldSaveV2 | WorldSaveV3) {
    this.initialize(save.seed);
    this.tick = save.tick;
    this.timeMinutes = save.timeMinutes;
    this.day = save.day;
    const repairedTopology = repairBoundaryTopology(save.walls, save.portals, this.world.buildings);
    this.world = {
      ...this.world,
      topologyVersion: save.topologyVersion + (repairedTopology.changed ? 1 : 0),
      walls: repairedTopology.walls,
      portals: repairedTopology.portals
    };
    this.reservations.clear();
    this.venueQueues.clear();
    this.portalQueues.clear();
    this.portalLeases.clear();
    this.residents = save.residents.slice(0, MAX_ACTIVE_RESIDENTS).map((resident) => ({
      ...resident,
      controller: "ai" as ControllerKind,
      position: { ...resident.position },
      needs: copyNeeds(resident.needs),
      memories: resident.memories.map((memory) => ({ ...memory, position: { ...memory.position } })),
      velocity: { x: 0, z: 0 },
      route: [],
      routeIndex: 0,
      routeTopologyVersion: this.world.topologyVersion,
      routeStatus: "blocked",
      input: { mode: "world", move: { x: 0, z: 0 }, sprint: false, sequence: 0, receivedTick: this.tick, sentAt: 0 },
      scheduleKey: "",
      intent: "Rejoining the remembered daily routine",
      destinationName: this.venue(resident.destinationBuildingId)?.name ?? "Town streets",
      reservationId: null,
      stuckSeconds: 0,
      routeStartDistance: 0,
      lastRouteDistance: Number.POSITIVE_INFINITY,
      replanAttempts: 0,
      motionState: "blocked",
      waitSeconds: 0,
      blockedReason: "Rejoining the remembered daily routine.",
      waitingForResidentId: null,
      waitingVenueId: null,
      retryAtMinute: 0,
      lastClearPosition: { ...resident.position },
      playerBlockedSeconds: 0,
      routeWorkerStop: resident.routeWorkerStop ?? 0,
      blockedEventSent: false
    }));
    this.economy = save.version === 3 && save.economy ? structuredClone(save.economy)
      : openEconomy(this.world, this.residents.length, this.day);
    this.events = [...save.events];
    this.eventId = Math.max(0, ...save.events.map((event) => event.id)) + 1;
    this.nextPortalId = Math.max(0, ...this.world.portals.map((portal) => portal.id)) + 1;
    this.residents.forEach((resident) => {
      if (resident.dimensionalState === DimensionalState.OnPlane) this.applyPlan(resident, this.schedulePlan(resident), true);
    });
    this.emit("world", "A remembered town settles back onto the plane.", []);
  }

  private emit(type: SimEvent["type"], summary: string, actors: number[], position?: Vec2, venueId?: number) {
    this.events.push({
      id: this.eventId++,
      tick: this.tick,
      day: this.day,
      timeMinutes: this.timeMinutes,
      type,
      summary,
      actors,
      position: position ? { ...position } : undefined,
      venueId
    });
    if (this.events.length > 160) this.events.splice(0, this.events.length - 160);
  }
}
