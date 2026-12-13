import { useLayoutEffect, useRef } from "react";
import type { RenderSnapshot, ResidentStatic, WorldStatic } from "../types";
import { drawAtlas, focusTile } from "./atlas";
import { printCitizen } from "./citizenMarks";

type RecoveryProps = {
  world: WorldStatic;
  residents: ResidentStatic[];
  snapshot?: RenderSnapshot;
  renderActive?: boolean;
  onRetry: () => void;
};

/** Read-only print of the current worker snapshot. No second clock or simulation. */
export function MapRecovery({ world, residents, snapshot, renderActive, onRetry }: RecoveryProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const plate = useRef<HTMLCanvasElement | null>(null);
  const experiment = !!snapshot?.experiment;

  useLayoutEffect(() => {
    plate.current = null;
    try {
      if (!canvas.current?.getContext("2d")) return;
      const sheet = drawAtlas(world, 10);
      const pen = sheet.getContext("2d")!;
      pen.save();
      pen.setTransform(10, 0, 0, 10, sheet.width / 2, sheet.height / 2);
      const room = world.buildings.find(item => item.id === world.sealedRoomId);
      if (experiment && room) {
        pen.drawImage(focusTile(room, true), room.center.x - room.size.x / 2, room.center.z - room.size.z / 2, room.size.x, room.size.z);
      }
      pen.strokeStyle = "#192f3d";
      pen.lineWidth = 0.25;
      for (const wall of world.walls) {
        pen.beginPath();
        pen.moveTo(wall.a.x, wall.a.z);
        pen.lineTo(wall.b.x, wall.b.z);
        pen.stroke();
      }
      pen.restore();
      plate.current = sheet;
    } catch {
      // A browser can disable all canvas contexts. Reading and retry stay usable.
    }
  }, [world, experiment]);

  useLayoutEffect(() => {
    const sheet = plate.current;
    const pen = sheet && canvas.current?.getContext("2d");
    if (!sheet || !pen || !snapshot || renderActive === false) return;
    const study = snapshot.experiment;
    pen.save();
    pen.clearRect(0, 0, pen.canvas.width, pen.canvas.height);
    pen.translate(pen.canvas.width / 2, pen.canvas.height / 2);
    if (study) {
      // The same east-facing projection as the experiment, without perspective.
      pen.scale(35, 35);
      pen.transform(0, 0.68, -1, 0, 0, 0);
      pen.translate(2 - study.origin.x, -(study.origin.z + study.target.z) / 2 - 1.7);
    } else {
      pen.scale(pen.canvas.width / 136, pen.canvas.height / 104);
    }
    pen.drawImage(sheet, -68, -52, 136, 104);
    if (study) {
      pen.beginPath();
      pen.arc(study.target.x, study.target.z, 1.7, 0, 2 * Math.PI);
      pen.setLineDash([0.3, 0.3]);
      pen.lineWidth = 0.1;
      pen.strokeStyle = "#06645e";
      pen.stroke();
      pen.setLineDash([]);
    }
    for (const resident of residents) {
      const index = resident.id * snapshot.stride;
      if (resident.id >= snapshot.residentCount) continue;
      const altitude = snapshot.data[index + 3];
      pen.save();
      pen.translate(snapshot.data[index], snapshot.data[index + 1]);
      if (altitude > 0) {
        pen.beginPath();
        if (study) {
          pen.moveTo(0, 0);
          pen.lineTo(-altitude, 0);
        } else {
          // The town print looks straight down. Height cannot move a citizen west.
          pen.arc(0, 0, resident.radius + 0.5, 0, 2 * Math.PI);
        }
        pen.strokeStyle = "#b34928";
        pen.lineWidth = 0.11;
        pen.setLineDash([0.23, 0.23]);
        pen.stroke();
        pen.setLineDash([]);
        if (study) pen.translate(-altitude, 0);
      }
      pen.rotate(-snapshot.data[index + 2]);
      printCitizen(pen, resident, resident.radius);
      pen.restore();
    }
    pen.restore();
  }, [snapshot, residents, renderActive, world]);

  return (
    <div className="atlas-recovery">
      <div role="status">
        <span>WebGL unavailable. Map controls are offline.</span>
        <button type="button" onClick={onRetry}>Retry graphics</button>
      </div>
      <canvas ref={canvas} width={experiment ? 960 : 1360} height={experiment ? 620 : 1040} aria-label="Read-only map of Flatland" />
    </div>
  );
}
