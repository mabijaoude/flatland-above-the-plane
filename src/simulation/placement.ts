import { DimensionalState, type RenderSnapshot, type ResidentStatic, type SavedResidentV2, type Vec2, type Venue, type WorldStatic } from "../types";
import { wallCollision } from "./geometry";
import { regionAtPoint } from "./navigation";
import { findRegionPath } from "./topology";

type Body = Pick<SavedResidentV2, "id" | "radius" | "position" | "dimensionalState">;

export function collisionRadius(resident: Pick<ResidentStatic, "radius">) {
  return resident.radius * 1.09;
}

export function inspectVenue(world: WorldStatic, venue: Venue, snapshot: RenderSnapshot) {
  const residentIds: number[] = [];
  for (let id = 0; id < snapshot.residentCount; id++) {
    const offset = id * snapshot.stride;
    if (snapshot.data[offset + 4] !== DimensionalState.OnPlane) continue;
    const position = { x: snapshot.data[offset], z: snapshot.data[offset + 1] };
    if (regionAtPoint(world, position) === venue.regionId) residentIds.push(id);
  }
  return {
    residentIds,
    open: findRegionPath(venue.regionId, 0, world.portals).length > 0,
    portals: world.portals.filter((portal) => portal.regionA === venue.regionId || portal.regionB === venue.regionId),
    walls: world.walls.filter((wall) => wall.buildingId === venue.regionId)
  };
}

/** The same clearance applies to a pointer preview, an explicit point and a named interior. */
export function landingIssue(world: WorldStatic, residents: Body[], resident: Pick<Body, "radius" | "id">, target: Vec2) {
  const radius = collisionRadius(resident);
  const { x, z } = target;
  const { minX, maxX, minZ, maxZ } = world.bounds;
  if (!Number.isFinite(x) || !Number.isFinite(z) || x < minX + radius || x > maxX - radius || z < minZ + radius || z > maxZ - radius) {
    return "Choose a spot fully inside the map.";
  }
  if (wallCollision(target, radius, world.walls)) return "This spot overlaps a boundary. Move clear of the line.";
  for (const other of residents) {
    if (other.id === resident.id) continue;
    if (other.dimensionalState !== DimensionalState.OnPlane && other.dimensionalState !== DimensionalState.BeingReinserted) continue;
    if (Math.hypot(other.position.x - x, other.position.z - z) < radius + collisionRadius(other)) {
      return "Another citizen occupies this spot. Choose a clear landing.";
    }
  }
}

export function previewLandingIssue(world: WorldStatic, residents: ResidentStatic[], snapshot: RenderSnapshot, carriedId: number, point: Vec2) {
  const bodies = residents.map(({ id, radius }) => {
    const offset = id * snapshot.stride;
    return {
      id, radius,
      position: { x: snapshot.data[offset], z: snapshot.data[offset + 1] },
      dimensionalState: snapshot.data[offset + 4]
    };
  });
  if (!bodies[carriedId]) return "Select a lifted citizen first.";
  return landingIssue(world, bodies, bodies[carriedId], point);
}

/** Named destinations request any clear interior spot. Exact points are never displaced. */
export function freeInteriorPoint(world: WorldStatic, residents: Body[], resident: Body, venue: Venue): Vec2 | undefined {
  const radius = collisionRadius(resident);
  const halfWidth = Math.floor(venue.size.x - 2 * radius) / 2;
  const halfDepth = Math.floor(venue.size.z - 2 * radius) / 2;
  let nearest: Vec2 | undefined;
  let best = Infinity;
  for (let x = -halfWidth; x <= halfWidth; x += 0.5) {
    for (let z = -halfDepth; z <= halfDepth; z += 0.5) {
      const distance = x * x + z * z;
      if (distance >= best) continue;
      const point = { x: venue.center.x + x, z: venue.center.z + z };
      if (landingIssue(world, residents, resident, point)) continue;
      nearest = point;
      best = distance;
    }
  }
  return nearest;
}
