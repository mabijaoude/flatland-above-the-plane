import { Eye, MapPin, Store, RotateCcw, Users, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { inspectVenue } from "../simulation/placement";
import { midpoint } from "../simulation/geometry";
import { openingSegmentAt } from "../simulation/topology";
import type { RenderSnapshot, ResidentStatic, Vec2, Venue, WorldStatic } from "../types";
import type { BoundaryEditAction } from "./boundaryEditing";

type BuildingProps = {
  world: WorldStatic;
  venue: Venue;
  residents: ResidentStatic[];
  snapshot: RenderSnapshot;
  undoAvailable: boolean;
  onEdit: (action: BoundaryEditAction, point: Vec2) => void;
  onChange: (venue: Venue) => void;
  onUndo: () => void;
  onBring: () => void;
  onMarket?: () => void;
  onFollow: (id: number) => void;
  onClose: () => void;
};

function edgeName(venue: Venue, point: Vec2) {
  const { center, size } = venue;
  if (Math.abs(point.z - center.z) >= size.z / 2 - 0.01) return point.z < center.z ? "north" : "south";
  return point.x < center.x ? "west" : "east";
}

export function BuildingInspector({
  world, venue, residents, snapshot, undoAvailable, onEdit, onChange, onUndo, onBring, onMarket, onFollow, onClose
}: BuildingProps) {
  const { residentIds, open, portals, walls } = inspectVenue(world, venue, snapshot);
  const e = snapshot.economy;
  const reader = e?.readers.find(item => item.venueId === venue.id);
  const stock = !e ? "" : venue.id === world.groceryId ? e.provisions + " provisions"
    : venue.id === world.restaurantId ? e.meals + " meals · " + e.ingredients + " supplies"
    : venue.id === world.printworksId ? e.sheets + " printed sheets"
    : reader ? reader.sheets + " printed sheets" : "";
  const carrier = e?.accounts.findIndex(a => a.parcel?.target === venue.id) ?? -1;
  const [group, setGroup] = useState<number[]>([]);
  const selector = useRef<HTMLSelectElement>(null);
  useEffect(() => {
    selector.current?.focus({ preventScroll: true });
    setGroup([]);
  }, [venue.id]);
  const visible = [...residentIds, ...group.filter(id => !residentIds.includes(id) && residents[id])];
  const edges = [
    ...portals.map(portal => ({ point: midpoint(portal.a, portal.b), action: "seal" as const, id: "p" + portal.id })),
    ...walls.flatMap(wall => {
      const point = midpoint(wall.a, wall.b);
      return wall.reopens || openingSegmentAt(wall, point) ? [{ point, action: "cut" as const, id: "w" + wall.id }] : [];
    })
  ];
  const names = edges.map(({ point, action }) => (action === "cut" ? "Open " : "Seal ") + edgeName(venue, point));
  return (
    <aside className="building-inspector" aria-label="Building and boundaries">
      <header>
        <select ref={selector} aria-label="Choose building" value={venue.id} onChange={event => {
          const next = world.buildings.find(item => item.id === Number(event.target.value));
          if (next) onChange(next);
        }}>
          {[...world.buildings].sort((a, b) => a.shortName.localeCompare(b.shortName, "en", { numeric: true }))
            .map(item => <option key={item.id} value={item.id}>{item.shortName}</option>)}
        </select>
        <button aria-label="Recenter building" onClick={() => onChange(venue)}><MapPin /></button>
        <button aria-label="Close buildings" onClick={onClose}><X /></button>
      </header>
      <p role="status" aria-atomic="true" className={open ? "connected" : ""}>
        {residentIds.length} inside · {open ? `${portals.length} ${portals.length === 1 ? "exit" : "exits"} open` : "No planar exit"}
      </p>
      <div className="building-edges" aria-label="Edit a boundary">
        {edges.map(({ point, action, id }, i) => {
          const suffix = names.filter(name => name === names[i]).length > 1
            ? " " + names.slice(0,i+1).filter(name => name === names[i]).length : "";
          return <button className={action} key={id} onClick={() => {
            setGroup(residentIds);
            onEdit(action, point);
          }}>{names[i]}{suffix}</button>;
        })}
      </div>
      <div className="building-tools">
        <button onClick={onBring}><Users />Bring a citizen</button>
        <button disabled={!undoAvailable} onClick={onUndo} title="Undo the last wall edit" aria-label="Undo last boundary edit"><RotateCcw />Undo</button>
      </div>
      {stock && onMarket && <button className="building-stock" onClick={onMarket}>
        <Store /><span>{stock}{carrier >= 0 && <small>
          {residents[carrier].name} · {open ? "delivery due" : "door sealed"}
        </small>}</span>Ledger
      </button>}
      {visible.length > 0 && (
        <ul aria-label="Citizens at this building">
          {visible.map(id => (
            <li key={id}>
              <span><strong>{residents[id].name}</strong>
                <small>{residentIds.includes(id)
                  ? !open ? "Enclosed" : snapshot.telemetry[id]?.intent
                  : "Outside"} · {snapshot.telemetry[id]?.destinationName}</small>
              </span>
              <button aria-label={`Follow ${residents[id].name}`} onClick={() => onFollow(id)}><Eye />Follow</button>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
