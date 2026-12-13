import * as THREE from "three";
import type { ResidentStatic } from "../types";
import { RESIDENT_Y } from "./sceneDepth";

type Pose = { x: number; z: number; altitude: number; rotation: number };

// The visible outline is 1.09 radii, matching the clearance used in placement.
// The pale keyline beyond that outline serves only to contrast with the paper.
const tile = 192;
const radius = 80;

export function printCitizen(pen: CanvasRenderingContext2D, resident: ResidentStatic, size = radius) {
  pen.scale(size / radius, size / radius);
  const shape = new Path2D();
  const step = Math.PI * 2 / resident.sides;
  for (let i = 0; i < resident.sides; i++) {
    shape.lineTo(radius * Math.sin(i * step), radius * Math.cos(i * step));
  }
  shape.closePath();
  pen.lineJoin = "round";
  pen.strokeStyle = "#fff8e5";
  pen.lineWidth = 26;
  pen.stroke(shape);
  pen.strokeStyle = "#102838";
  pen.lineWidth = 15;
  pen.stroke(shape);
  pen.fillStyle = resident.color;
  pen.fill(shape);
  pen.clip(shape);

  const shade = pen.createLinearGradient(-45, -45, 45, 45);
  shade.addColorStop(0, "#fffcdf50");
  shade.addColorStop(0.45, "#fffcdf00");
  shade.addColorStop(1, "#00244075");
  pen.fillStyle = shade;
  pen.fill(shape);
  pen.strokeStyle = "#1028384a";
  pen.lineWidth = 1.55;
  for (let x = -160; x < 160; x += 7) {
    pen.beginPath();
    pen.moveTo(x, 80);
    pen.lineTo(x + 160, -80);
    pen.stroke();
  }
  if (resident.rim !== "plain") {
    pen.save();
    pen.scale(0.82, 0.82);
    pen.lineWidth = resident.rim === "notched" ? 7 : 3.4;
    if (resident.rim === "notched") pen.setLineDash([4, 12]);
    pen.strokeStyle = "#fff3c7";
    pen.stroke(shape);
    pen.restore();
  }
  // A small forward mark gives a heading, including on near-circular citizens.
  const mark = new Path2D("M0 50L-15 22L0 30L15 22Z");
  pen.strokeStyle = "#102838";
  pen.lineWidth = 3;
  pen.stroke(mark);
  pen.fillStyle = "#fff8e5";
  pen.fill(mark);
}

/** One print sheet and one draw call for every citizen, including custom rims. */
export function citizenMarks(residents: ResidentStatic[]) {
  const cols = Math.max(1, Math.ceil(Math.sqrt(residents.length)));
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = tile * cols;
  const pen = canvas.getContext("2d")!;
  const geometry = new THREE.BufferGeometry();
  const positions = new THREE.BufferAttribute(new Float32Array(12 * residents.length), 3).setUsage(THREE.DynamicDrawUsage);
  const uv: number[] = [];
  const indices: number[] = [];
  residents.forEach((resident, i) => {
    const x = i % cols;
    const y = Math.floor(i / cols);
    pen.save();
    pen.translate((x + 0.5) * tile, (y + 0.5) * tile);
    printCitizen(pen, resident);
    pen.restore();
    const n = i * 4;
    indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
    for (const [u, v] of [[0, 0], [0, 1], [1, 1], [1, 0]]) {
      uv.push((x + u) / cols, 1 - (y + v) / cols);
    }
  });
  geometry.setIndex(indices);
  geometry.setAttribute("position", positions);
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return {
    texture,
    geometry,
    update(i: number, pose: Pose) {
      const n = i * 4;
      const height = RESIDENT_Y + pose.altitude;
      const size = residents[i].radius * tile / (2 * radius);
      const x = size * Math.cos(pose.rotation);
      const z = size * Math.sin(pose.rotation);
      positions.setXYZ(n, pose.x - x - z, height, pose.z + z - x);
      positions.setXYZ(n + 1, pose.x - x + z, height, pose.z + z + x);
      positions.setXYZ(n + 2, pose.x + x + z, height, pose.z - z + x);
      positions.setXYZ(n + 3, pose.x + x - z, height, pose.z - z - x);
    },
    upload() { positions.needsUpdate = true; },
    dispose() { texture.dispose(); geometry.dispose(); }
  };
}