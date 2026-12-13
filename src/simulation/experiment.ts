import { DimensionalState, type ExperimentAction, type ExperimentStatus, type Vec2 } from "../types";
import { wallCollision } from "./geometry";
import { regionAtPoint } from "./navigation";
import { collisionRadius, landingIssue } from "./placement";
import type { FlatworldSimulation } from "./simulation";
import { findRegionPath } from "./topology";

const STAGING = { name: "Soren Abbott", venueKind: "sealed-room" } as const;
const HEIGHT = 6;

function roomGeometry({ world }: FlatworldSimulation) {
  const id = world.sealedRoomId;
  return JSON.stringify({
    walls: world.walls.filter((wall) => wall.buildingId === id),
    portals: world.portals.filter((portal) => portal.regionA === id || portal.regionB === id)
  });
}

/** A disposable town. Walking uses ordinary player input and wall collision.
 * At each pause the observer can inspect the geometry before the next move. */
export class ClosedRoomExperiment {
  readonly status: ExperimentStatus;
  private readonly baseline: string;
  private elapsed = 0;
  private crossing?: { from: Vec2; duration: number };

  constructor(private readonly town: FlatworldSimulation, seed = town.world.seed) {
    town.initialize(seed, STAGING);
    town.setClock(true, 1);
    const actor = town.residents.find((resident) => resident.name === STAGING.name)!;
    const room = town.world.buildings.find((venue) => venue.id === town.world.sealedRoomId)!;
    this.baseline = roomGeometry(town);
    this.status = {
      residentId: actor.id,
      origin: { ...room.center },
      target: { x: room.center.x, z: room.center.z - room.size.z / 2 - 5 },
      stage: "inside",
      message: "",
      boundaryUnchanged: true,
      planarRoute: false
    };
    this.transition("inside", "Soren is inside the Closed Room. There is no route out along the plane.");
  }

  private get actor() {
    return this.town.residents[this.status.residentId];
  }

  get moving() {
    const { stage } = this.status;
    return stage === "walking" || stage === "lifting" || stage === "crossing" || stage === "returning";
  }

  private transition(stage: ExperimentStatus["stage"], message: string) {
    this.elapsed = 0;
    const { world } = this.town;
    const { origin, target } = this.status;
    const actor = this.actor;
    const region = regionAtPoint(world, actor.position);
    const from = regionAtPoint(world, origin);
    const to = regionAtPoint(world, target);
    const unchanged = roomGeometry(this.town) === this.baseline;
    const connected = findRegionPath(from, to, world.portals).length > 0;
    if (!unchanged || connected || from !== world.sealedRoomId || to !== 0) {
      stage = "error";
      message = "The room or its connection to the street changed. Reset to try again.";
    } else if (stage === "outside" && (
      actor.dimensionalState !== DimensionalState.OnPlane || actor.altitude !== 0 || region !== to ||
      Math.hypot(actor.position.x - target.x, actor.position.z - target.z) > 0.001 ||
      landingIssue(world, this.town.residents, actor, actor.position)
    )) {
      stage = "error";
      message = "The outside landing could not be verified. Reset to try again.";
    } else if ((stage === "inside" || stage === "blocked") && (
      region !== from || actor.dimensionalState !== DimensionalState.OnPlane || actor.routeStatus !== "blocked"
    )) {
      stage = "error";
      message = "Soren is no longer confined to the room. Reset to try again.";
    }
    this.town.setClock(stage !== "walking");
    Object.assign(this.status, { stage, message, boundaryUnchanged: unchanged, planarRoute: connected });
    return { ok: stage !== "error", message };
  }

  act(action: Exclude<ExperimentAction, "reset">, reducedMotion = false) {
    const { stage, residentId, target } = this.status;
    if (action === "walk" && stage === "inside") {
      const result = this.town.beginControl(residentId);
      if (!result.ok) return this.transition("error", result.message);
      return this.transition("walking", "Soren walks toward the boundary.");
    }
    if (action === "lift" && (stage === "blocked" || stage === "inside")) {
      const result = this.town.lift(residentId, { altitude: HEIGHT, duration: reducedMotion ? 0.15 : 1.25 });
      if (!result.ok) return this.transition("error", result.message);
      return this.transition("lifting", "Soren rises out of the plane.");
    }
    if (action === "cross" && stage === "above") {
      this.crossing = { from: { ...this.actor.position }, duration: reducedMotion ? 0.15 : 1.5 };
      return this.transition("crossing", "Soren moves above the unbroken line.");
    }
    if (action === "return" && stage === "across") {
      const result = this.town.drop(residentId, target, reducedMotion);
      if (!result.ok) return this.transition("error", result.message);
      return this.transition("returning", "Soren descends to the plane.");
    }
    return { ok: false, message: "That step is unavailable. Wait for the current move to finish." };
  }

  step(dt = 1 / 30) {
    const { stage, residentId, target } = this.status;
    if (!this.moving) return;
    this.elapsed += dt;
    if (this.elapsed > 5) return this.transition("error", "This move took too long. Reset to try again.");
    const actor = this.actor;
    const before = actor.position;
    if (stage === "walking") this.town.setInput(residentId, { x: 0, z: -1 }, false, this.town.tick);
    this.town.step(dt);
    if (stage === "walking" && before.z === actor.position.z) {
      const probe = { x: actor.position.x, z: actor.position.z - 0.2 };
      this.town.endControl(residentId, true);
      if (!wallCollision(probe, collisionRadius(actor), this.town.world.walls)) {
        return this.transition("error", "Soren stopped before reaching the boundary. Reset to try again.");
      }
      return this.transition("blocked", "The boundary stops Soren. Every direction inside the plane is enclosed.");
    }
    if (stage === "lifting" && actor.dimensionalState === DimensionalState.OffPlane) {
      return this.transition("above", "Soren is above the plane, directly over the room.");
    }
    if (stage === "crossing" && this.crossing) {
      const { from, duration } = this.crossing;
      const t = Math.min(1, this.elapsed / duration);
      const fraction = t * t * (3 - 2 * t);
      const position = { x: from.x + fraction * (target.x - from.x), z: from.z + fraction * (target.z - from.z) };
      if (!this.town.moveLifted(residentId, position, HEIGHT)) return this.transition("error", "Soren could not move above the room.");
      if (t === 1) return this.transition("across", "Soren is above the street, still out of the plane.");
    }
    if (stage === "returning" && actor.dimensionalState !== DimensionalState.BeingReinserted) {
      return this.transition("outside", "Soren is outside. The boundary is unchanged and the room remains sealed.");
    }
  }
}
