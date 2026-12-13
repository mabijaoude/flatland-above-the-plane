import type { PublicPlace, Surface, Venue, WorldStatic } from "../types";

type Pen = CanvasRenderingContext2D;
const ink = "#192f3d";
const umber = "#99603d";
const paper = "#f6f0df";
const fullTurn = Math.PI * 2;

function save(pen: Pen, x: number, y: number, draw: () => void, rotation = 0) {
  pen.save();
  pen.translate(x, y);
  pen.rotate(rotation);
  draw();
  pen.restore();
}

function stroke(pen: Pen, color: string, weight: number) {
  pen.strokeStyle = color;
  pen.lineWidth = weight;
  pen.stroke();
}

function line(pen: Pen, x: number, y: number, x2: number, y2: number, color = ink, weight = 0.07) {
  pen.beginPath();
  pen.moveTo(x, y);
  pen.lineTo(x2, y2);
  stroke(pen, color, weight);
}

function circle(pen: Pen, x: number, y: number, radius: number, color: string, weight = 0) {
  pen.beginPath();
  pen.arc(x, y, radius, 0, fullTurn);
  if (weight) stroke(pen, color, weight);
  else {
    pen.fillStyle = color;
    pen.fill();
  }
}

function lettering(pen: Pen, text: string, size: number, x: number, y: number, color = ink, style = "bold", maxWidth = 100) {
  // Typeset in large local units. Some canvas implementations snap small font
  // sizes before applying the current transform.
  save(pen, x, y, () => {
    pen.scale(0.01, 0.01);
    pen.font = `${style} ${size * 100}px Georgia, "Times New Roman", serif`;
    pen.fillStyle = color;
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.fillText(text, 0, 0, maxWidth * 100);
  });
}

function hatch(pen: Pen, w: number, h: number, color: string, angle: number, step = 0.35) {
  save(pen, 0, 0, () => {
    pen.beginPath();
    pen.rect(-w / 2, -h / 2, w, h);
    pen.clip();
    pen.rotate(angle);
    const span = Math.hypot(w, h) / 2;
    pen.beginPath();
    for (let i = -span; i < span; i += step) {
      pen.moveTo(i, -span);
      pen.lineTo(i, span);
    }
    stroke(pen, color, 0.055);
  });
}

// Compass and square use the same eight-fold geometry as the title seal.
function compass(pen: Pen, radius: number, letteringEnabled = false) {
  const color = letteringEnabled ? ink : "#76644d";
  save(pen, 0, 0, () => {
    pen.scale(radius / 5, radius / 5);
    circle(pen, 0, 0, 3.6, color, 0.09);
    circle(pen, 0, 0, 3.25, color, 0.05);
    circle(pen, 0, 0, 2.65, color, 0.04);
    for (let i = 0; i < 64; i++) {
      save(pen, 0, 0, () => line(pen, 0, 3.25, 0, i % 4 ? 3.42 : 3.58, color, 0.06), i * fullTurn / 64);
    }
    for (let i = 0; i < 8; i++) {
      save(pen, 0, 0, () => {
        const r = i % 2 ? 3 : 4.6;
        pen.fillStyle = i % 2 ? umber : color;
        pen.beginPath();
        pen.moveTo(-0.57, -0.57);
        pen.lineTo(0, -r);
        pen.lineTo(0, 0);
        pen.fill();
        pen.lineTo(0.57, -0.57);
        pen.lineTo(0, -r);
        stroke(pen, color, 0.08);
      }, i * fullTurn / 8);
    }
    circle(pen, 0, 0, 0.65, paper);
    circle(pen, 0, 0, 0.65, color, 0.09);
    circle(pen, 0, 0, 0.31, umber);
    if (letteringEnabled) {
      lettering(pen, "N", 1.75, 0, -5.6);
      lettering(pen, "S", 1.2, 0, 5.35);
      lettering(pen, "W", 1.2, -5.5, 0);
      lettering(pen, "E", 1.2, 5.5, 0);
    }
  });
}

function margins(pen: Pen, world: WorldStatic) {
  const { minX, minZ, maxX, maxZ } = world.bounds;
  for (const inset of [0, 0.35, 1.02, 1.25]) {
    pen.beginPath();
    pen.rect(minX + inset, minZ + inset, maxX - minX - inset * 2, maxZ - minZ - inset * 2);
    stroke(pen, ink, inset === 0.35 ? 0.2 : 0.065);
  }
  for (const side of [-1, 1]) {
    for (let x = minX + 1; x < maxX - 1; x += 1) {
      line(pen, x, side * (maxZ - 1), x, side * (maxZ - (x % 5 ? 0.7 : 0.35)), ink, 0.065);
    }
    for (let z = minZ + 1; z < maxZ - 1; z += 1) {
      line(pen, side * (maxX - 1), z, side * (maxX - (z % 5 ? 0.7 : 0.35)), z, ink, 0.065);
    }
    for (const end of [-1, 1]) {
      save(pen, side * (maxX - 1), end * (maxZ - 1), () => compass(pen, 1.35));
    }
  }
  save(pen, -21, -42, () => compass(pen, 5.9, true));
  save(pen, 21, 42, () => {
    lettering(pen, "S C A L E   O F   U N I T S", 1.24, 0, -1.3);
    for (let i = 0; i < 20; i++) {
      pen.fillStyle = i % 2 ? paper : ink;
      pen.fillRect(i - 10, 0, 1, 0.46);
      if (!(i % 5)) lettering(pen, String(i), 1.15, i - 10, 1.45);
    }
    lettering(pen, "20", 1.15, 10, 1.45);
    pen.beginPath();
    pen.rect(-10, 0, 20, 0.46);
    stroke(pen, ink, 0.08);
  });
  lettering(pen, "North Court", 2.38, 21, -42, umber, "italic");
  lettering(pen, "South Court", 2.38, -21, 42, umber, "italic");
  for (const sign of [-1, 1]) {
    for (const delta of [-1, 1]) {
      const x = sign * 21 + delta * 9.7;
      line(pen, x - 1.8, -sign * 42, x + 1.8, -sign * 42, umber, 0.06);
      circle(pen, x - delta * 1.95, -sign * 42, 0.14, umber);
    }
  }
}

function streets(pen: Pen, roads: Surface[]) {
  // Paint the street network in passes, so the fine inner rules don't close
  // across intersections. Nothing painted here blocks a citizen.
  for (const [inset, fill] of [
    [-0.2, "#71614989"], [-0.12, "#eee4cf"], [0.27, "#88735690"], [0.34, "#f9f3e4"]
  ] as const) {
    pen.fillStyle = fill;
    for (const { center, size } of roads) {
      pen.beginPath();
      pen.roundRect(center.x - size.x / 2 + inset, center.z - size.z / 2 + inset,
        size.x - inset * 2, size.z - inset * 2, 0.45);
      pen.fill();
    }
  }
  for (const road of roads) {
    const horizontal = road.size.x > road.size.z;
    const width = horizontal ? road.size.z : road.size.x;
    const length = horizontal ? road.size.x : road.size.z;
    save(pen, road.center.x, road.center.z, () => {
      for (const sign of [-1, 1]) {
        pen.setLineDash([0.5, 0.37]);
        line(pen, -length / 2 + 0.8, sign * (width / 2 - 1.06),
          length / 2 - 0.8, sign * (width / 2 - 1.06), "#80705396", 0.085);
        pen.setLineDash([]);
      }
      const name = road.id.replace("-", " ").toUpperCase().split("").join(" ");
      const offset = road.id === "market-street" ? -50 : horizontal ? -23 : 17;
      lettering(pen, name, 1.28, offset, 0, "#635945", "normal", 17);
      if (horizontal && road.id !== "market-street") lettering(pen, name, 1.28, -offset, 0, "#635945", "normal");
    }, horizontal ? 0 : -Math.PI / 2);
  }
}

function publicSpace(pen: Pen, place: PublicPlace) {
  const { x: w, z: h } = place.size;
  const square = place.id === "abbott-square";
  save(pen, place.center.x, place.center.z, () => {
    pen.fillStyle = square ? "#e7d3aa" : "#b4c39e";
    pen.beginPath();
    pen.roundRect(-w / 2, -h / 2, w, h, square ? 2.55 : h / 2);
    pen.fill();
    stroke(pen, square ? "#896938" : "#4f6746", 0.1);
    pen.clip();
    hatch(pen, w, h, "#44331430", Math.PI / 4, square ? 1.9 : 0.4);
    hatch(pen, w, h, "#44331430", -Math.PI / 4, square ? 1.9 : 0.4);
    if (square) {
      pen.beginPath();
      pen.roundRect(-w / 2 + 0.57, -h / 2 + 0.57, w - 1.14, h - 1.14, 2);
      stroke(pen, "#755831bb", 0.065);
      for (const x of [-12, 12]) for (const y of [-7, 7]) circle(pen, x, y, 0.34, umber);
      save(pen, 0, -1.15, () => compass(pen, 5.1));
      lettering(pen, place.name.toUpperCase().split("").join(" "), 1.8, 0, 5.75, ink);
    } else {
      for (const end of [-1, 1]) {
        const x = end * (w / 2 - 2.75);
        for (let i = 0; i < 8; i++) {
          save(pen, x, 0, () => {
            pen.beginPath();
            pen.ellipse(0, 1.14, 0.31, 0.9, 0, 0, fullTurn);
            stroke(pen, "#456842", 0.06);
          }, i * fullTurn / 8);
        }
        circle(pen, x, 0, 0.38, "#415d3e");
      }
      lettering(pen, place.name, 1.62, 0, 0, "#263d2c", "bold italic", w - 8.85);
    }
  });
}

// Hand-lettered venue marks, in 24-unit squares. Shapes identify activities,
// never the worth, rights or profession of a resident.
const venueMarks: Record<Venue["kind"], [string, string]> = {
  home: ["#e1b49b", ""],
  clinic: ["#c0d4cf", "M9 2H15V9H22V15H15V22H9V15H2V9H9Z"],
  restaurant: ["#ecc279", "M3 8H18V12Q18 19 11 19H10Q3 19 3 12ZM18 9C24 7 24 16 18 15M2 22H20M8 5Q5 4 8 1M13 5Q10 4 13 1"],
  grocery: ["#e5c889", "M2 10H22L19 21H5ZM7 10L11 3M17 10L13 3M8 14L9 18M12 14V18M16 14L15 18"],
  archive: ["#abc5d4", "M12 6Q9 3 2 4V19Q9 18 12 21Q15 18 22 19V4Q15 3 12 6V21M5 8L9 9M5 12L9 13M19 8L15 9M19 12L15 13"],
  school: ["#b4cad5", "M1 9L12 3L23 9L12 15ZM6 12V17Q12 22 18 17V12M22 10V18"],
  civic: ["#b4cbbe", "M1 8L12 2L23 8ZM5 11V18M10 11V18M14 11V18M19 11V18M2 21H22"],
  research: ["#bad1c2", "M3 22L11 5H13L21 22M4 13Q12 20 20 13M12 5V1M9 6L15 6"],
  printworks: ["#d99975", "M4 4H20M4 1V21H20V1M2 21H22M12 4V14M8 14H16M5 17H19M8 9H16"],
  "sealed-room": ["#cbdfcf", "M3 3H21V21H3ZM8 8H16V16H8Z"]
};

function building(pen: Pen, venue: Venue, focus: "ordinary" | "rehearsal" | "inspector") {
  const [wash, glyph] = venueMarks[venue.kind];
  const { x: w, z: h } = venue.size;
  save(pen, venue.center.x, venue.center.z, () => {
    pen.fillStyle = wash;
    pen.fillRect(-w / 2, -h / 2, w, h);
    hatch(pen, w, h, "#192f3d34", Math.PI / 4, focus === "ordinary" ? 0.36 : 0.19);
    // A pale centre wash keeps the printed name clear of the hatching.
    const light = pen.createRadialGradient(0, 0, 0, 0, 0, w * 0.68);
    light.addColorStop(0, "#fff9e9b0");
    light.addColorStop(1, "#fff9e900");
    pen.fillStyle = light;
    pen.fillRect(-w / 2, -h / 2, w, h);
    if (focus !== "ordinary") {
      const label = venue.shortName.toUpperCase().split("").join(" ");
      const rotation = focus === "rehearsal" ? -Math.PI / 2 : 0;
      const y = (rotation ? w : h) / 2 - 1.35;
      save(pen, 0, 0, () => lettering(pen, label, 0.77, 0, y, ink, "bold", w - 2.3), rotation);
    } else if (glyph) {
      save(pen, 0, -1.31, () => {
        pen.scale(0.13, 0.13);
        pen.translate(-12, -12);
        pen.strokeStyle = ink;
        pen.lineJoin = "round";
        pen.lineCap = "round";
        pen.lineWidth = 1.58;
        pen.stroke(new Path2D(glyph));
      });
      lettering(pen, venue.shortName, 1.9, 0, 1.7, ink, "bold", w - 1.55);
    } else {
      lettering(pen, venue.shortName, 1.52, 0, 0, "#583523", "italic", w - 1.9);
    }
  });
}

function grain(pen: Pen, random: () => number) {
  const tile = document.createElement("canvas");
  tile.width = tile.height = 256;
  const context = tile.getContext("2d")!;
  const data = context.createImageData(256, 256);
  for (let i = 0; i < data.data.length; i += 4) {
    const value = random();
    data.data[i] = data.data[i + 1] = data.data[i + 2] = value < 0.5 ? 0 : 255;
    data.data[i + 3] = Math.abs(value - 0.5) * 29;
  }
  context.putImageData(data, 0, 0);
  pen.save();
  pen.resetTransform();
  pen.fillStyle = pen.createPattern(tile, "repeat")!;
  pen.fillRect(0, 0, pen.canvas.width, pen.canvas.height);
  pen.restore();
}

export function focusTile(venue: Venue, rehearsal: boolean) {
  const tile = document.createElement("canvas");
  tile.width = 64 * venue.size.x;
  tile.height = 64 * venue.size.z;
  const pen = tile.getContext("2d", { alpha: false })!;
  pen.translate(tile.width / 2, tile.height / 2);
  pen.scale(64, 64);
  pen.translate(-venue.center.x, -venue.center.z);
  building(pen, venue, rehearsal ? "rehearsal" : "inspector");
  return tile;
}

export function printLayers(world: WorldStatic) {
  return [
    { layer: "streets", items: world.surfaces.filter(surface => surface.kind === "road") },
    { layer: "squares", items: world.publicPlaces },
    { layer: "buildings", items: world.buildings }
  ] as const;
}

export function drawAtlas(world: WorldStatic, density: number) {
  const canvas = document.createElement("canvas");
  const width = world.bounds.maxX - world.bounds.minX;
  const height = world.bounds.maxZ - world.bounds.minZ;
  canvas.width = width * density;
  canvas.height = height * density;
  const pen = canvas.getContext("2d", { alpha: false })!;
  pen.scale(density, density);
  pen.translate(-world.bounds.minX, -world.bounds.minZ);
  pen.fillStyle = paper;
  pen.fillRect(world.bounds.minX, world.bounds.minZ, width, height);
  let seed = world.seed;
  const random = () => ((seed = Math.imul(1664525, seed) + 1013904223 | 0) >>> 0) / 4294967296;
  for (let i = 0; i < 540; i++) {
    const x = (random() - 0.5) * width;
    const y = (random() - 0.5) * height;
    const r = random() * 7 + 0.4;
    const pigment = pen.createRadialGradient(x, y, 0, x, y, r);
    pigment.addColorStop(0, i % 2 ? "#915d3018" : "#fffdf24c");
    pigment.addColorStop(1, "#fffdf200");
    pen.fillStyle = pigment;
    pen.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  for (let x = -63; x <= 63; x += 7) line(pen, x, -50, x, 50, "#76563128", 0.05);
  for (let y = -49; y <= 49; y += 7) line(pen, -66, y, 66, y, "#76563128", 0.05);
  margins(pen, world);
  for (const { layer, items } of printLayers(world)) {
    if (layer === "streets") streets(pen, items);
    else if (layer === "squares") items.forEach(place => publicSpace(pen, place));
    else items.forEach(venue => building(pen, venue, "ordinary"));
  }
  for (let i = 0; i < 9500; i++) {
    const x = (random() - 0.5) * width;
    const y = (random() - 0.5) * height;
    pen.fillStyle = i % 2 ? "#7656312d" : "#fffaea75";
    pen.fillRect(x, y, random() * 0.17, random() * 0.1);
  }
  grain(pen, random);
  return canvas;
}