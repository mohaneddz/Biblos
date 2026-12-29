/**
 * Generates src/styles/shapes.css: one CSS custom property per silhouette.
 *
 * Every silhouette in a set is resampled to the same number of vertices, starting at the
 * top and running clockwise, so the browser can morph between any two of that set
 * with a plain `transition: clip-path`.
 *
 * Points are [x, y] in a 0..100 box. A third value of 1 marks a sharp corner.
 * Run: node scripts/buildLineageShapes.mjs
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** Lineage shapes morph among themselves, windows among themselves, so the counts may differ. */
const LINEAGE_VERTICES = 120;
const WINDOW_VERTICES = 320;
const CURVE_STEPS = 48;

const mirror = (half) => {
  const flipped = half
    .filter(([x]) => x !== 50)
    .map(([x, y, corner]) => [100 - x, y, corner])
    .reverse();
  return [...half, ...flipped];
};

const polar = (count, radius) =>
  Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2 - Math.PI / 2;
    const r = radius(angle + Math.PI / 2);
    return [50 + Math.cos(angle) * r, 50 + Math.sin(angle) * r];
  });

function scallop() {
  const points = [];
  const lobes = 7;
  const from = (-168 * Math.PI) / 180;
  const to = (-12 * Math.PI) / 180;
  const at = (t, r) => {
    const angle = from + (to - from) * t;
    return [50 + Math.cos(angle) * r * 0.52, 76 + Math.sin(angle) * r * 0.78];
  };
  for (let i = 0; i < lobes; i += 1) {
    points.push([...at(i / lobes, 90), 1]);
    points.push(at((i + 0.5) / lobes, 98));
  }
  points.push([...at(1, 90), 1], [86, 80], [66, 90, 1], [68, 99, 1], [32, 99, 1], [34, 90, 1], [14, 80]);
  return points;
}

const LINEAGE = {
  open: polar(72, (a) => 49.6 / (Math.abs(Math.cos(a)) ** 9 + Math.abs(Math.sin(a)) ** 9) ** (1 / 9)),
  mammal: mirror([[50, 9], [62, 9], [71, 2], [82, 0], [92, 7], [93, 21], [97, 40], [99, 62], [92, 84], [76, 97], [50, 100]]),
  bird: mirror([[50, 0], [71, 8], [89, 33], [98, 60], [90, 85], [70, 98], [50, 100]]),
  reptile: mirror([[50, 0, 1], [74, 9], [96, 22, 1], [98, 50], [93, 76, 1], [74, 90], [50, 100, 1]]),
  amphibian: [[50, 1], [78, 8], [95, 29], [99, 54], [92, 75], [82, 86, 1], [66, 64, 1], [64, 97, 1], [44, 99], [20, 90], [4, 68], [1, 42], [12, 18], [30, 5]],
  fish: [[42, 4], [60, 9], [76, 27], [84, 34], [100, 8, 1], [94, 50], [100, 92, 1], [84, 66], [76, 74], [60, 92], [42, 97], [18, 82], [1, 53, 1], [17, 22]],
  insect: mirror([[50, 17, 1], [61, 5], [82, 0], [99, 12], [98, 36], [86, 55, 1], [96, 68], [92, 90], [74, 100], [58, 90], [50, 80, 1]]),
  crustacean: mirror([[50, 10], [66, 5], [80, 6], [100, 26, 1], [95, 46], [84, 74], [68, 94], [50, 97]]),
  shell: scallop(),
  star: polar(60, (a) => 42.5 + 7.5 * Math.cos(5 * a)),
  leaf: [[92, 0, 1], [97, 30], [94, 60], [78, 86], [50, 98], [22, 95], [0, 100, 1], [3, 74], [6, 44], [22, 16], [50, 3]],
  fungus: mirror([[50, 1], [76, 7], [95, 29], [100, 53], [88, 62], [73, 62, 1], [71, 80], [78, 99, 1], [50, 100]]),
  microbe: polar(48, (a) => 43 + 3.2 * Math.sin(3 * a + 0.6) + 2.6 * Math.sin(5 * a + 2) + 1.2 * Math.cos(7 * a)),
  fossil: [[46, 1], [70, 4, 1], [92, 17], [97, 40, 1], [100, 66], [86, 88, 1], [62, 99], [38, 96, 1], [14, 93], [3, 70, 1], [0, 42], [12, 16, 1]],
};

/* Habitat windows. The right side stays on the window edge, so they read as a
 * view that continues past the page. */
const HABITAT = {
  canopy: [[62, 0], [100, 0, 1], [100, 100, 1], [74, 95], [46, 100], [18, 94], [4, 80], [7, 66], [1, 52], [9, 41], [6, 27], [19, 21], [22, 8], [38, 9], [46, 1]],
  dune: [[64, 8], [82, 3], [100, 0, 1], [100, 100, 1], [72, 98], [44, 92], [20, 97], [0, 88, 1], [12, 70], [20, 52], [30, 34], [44, 20]],
  peak: [[60, 14], [68, 9], [76, 0, 1], [88, 9], [100, 4, 1], [100, 100, 1], [70, 95], [40, 99], [12, 95], [0, 84, 1], [12, 63], [22, 52], [28, 36, 1], [36, 38], [50, 13, 1]],
  conifer: [[58, 4], [66, 12, 1], [78, 0, 1], [88, 10], [100, 3, 1], [100, 100, 1], [68, 96], [36, 100], [10, 94], [1, 78], [11, 66, 1], [4, 58], [16, 44, 1], [10, 38], [26, 20, 1], [32, 24], [44, 2, 1]],
  delta: [[60, 4], [80, 1], [100, 5, 1], [100, 100, 1], [80, 94], [62, 100], [42, 93], [22, 99], [3, 90], [14, 76], [3, 62], [15, 48], [6, 33], [20, 19], [38, 11]],
  wave: [[58, 10], [74, 1], [88, 2], [100, 9, 1], [100, 100, 1], [76, 94], [50, 100], [24, 95], [6, 82], [0, 62], [6, 44], [18, 40], [26, 28], [20, 17], [34, 9], [46, 13]],
  reef: [[58, 3], [80, 0], [100, 4, 1], [100, 100, 1], [80, 97], [64, 100], [50, 94], [34, 100], [20, 92], [8, 94], [1, 78], [8, 66], [2, 50], [10, 40], [7, 24], [22, 20], [28, 6], [44, 8]],
  abyss: [[62, 2], [82, 6], [100, 0, 1], [100, 100, 1], [84, 98], [66, 90], [52, 99], [34, 97], [16, 84], [5, 64], [2, 42], [10, 21], [26, 7], [44, 1]],
  floe: [[62, 6, 1], [80, 0], [100, 4, 1], [100, 100, 1], [78, 92, 1], [56, 99], [36, 92, 1], [16, 97], [0, 84, 1], [8, 64], [2, 48, 1], [15, 34], [18, 18, 1], [40, 11]],
};

function smooth(points) {
  const out = [];
  const total = points.length;
  for (let i = 0; i < total; i += 1) {
    const p1 = points[i];
    const p2 = points[(i + 1) % total];
    const p0 = p1[2] ? p1 : points[(i - 1 + total) % total];
    const p3 = p2[2] ? p2 : points[(i + 2) % total];
    for (let s = 0; s < CURVE_STEPS; s += 1) {
      const t = s / CURVE_STEPS;
      const blend = (k) =>
        0.5 *
        (2 * p1[k] +
          (p2[k] - p0[k]) * t +
          (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t +
          (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t * t * t);
      out.push({ x: blend(0), y: blend(1), corner: s === 0 && Boolean(p1[2]) });
    }
  }
  return out;
}

function resample(dense, vertexCount) {
  let start = 0;
  let best = Infinity;
  dense.forEach((p, i) => {
    const score = Math.abs(p.x - 50) + (p.y < 50 ? 0 : 1000);
    if (score < best) {
      best = score;
      start = i;
    }
  });
  const ring = [...dense.slice(start), ...dense.slice(0, start)];
  const lengths = [0];
  for (let i = 1; i <= ring.length; i += 1) {
    const a = ring[i - 1];
    const b = ring[i % ring.length];
    lengths.push(lengths[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const perimeter = lengths[ring.length];
  const step = perimeter / vertexCount;
  const result = [];
  let cursor = 0;
  for (let v = 0; v < vertexCount; v += 1) {
    const target = v * step;
    while (lengths[cursor + 1] < target) cursor += 1;
    const a = ring[cursor % ring.length];
    const b = ring[(cursor + 1) % ring.length];
    const span = lengths[cursor + 1] - lengths[cursor] || 1;
    const t = (target - lengths[cursor]) / span;
    result.push([a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t]);
  }
  ring.forEach((p, i) => {
    if (p.corner) result[Math.round(lengths[i] / step) % vertexCount] = [p.x, p.y];
  });
  return result;
}

const clamp = (n) => Math.min(100, Math.max(0, n));
const toPolygon = (points, vertexCount, digits) =>
  `polygon(${resample(smooth(points), vertexCount)
    .map(([x, y]) => `${+clamp(x).toFixed(digits)}% ${+clamp(y).toFixed(digits)}%`)
    .join(",")})`;

const lines = [
  "/* Generated by scripts/buildLineageShapes.mjs. Edit the point lists there, not here. */",
  ":root {",
  ...Object.entries(LINEAGE).map(([name, points]) => `  --shape-${name}: ${toPolygon(points, LINEAGE_VERTICES, 1)};`),
  ...Object.entries(HABITAT).map(([name, points]) => `  --window-${name}: ${toPolygon(points, WINDOW_VERTICES, 2)};`),
  "}",
  "",
];

writeFileSync(fileURLToPath(new URL("../src/styles/shapes.css", import.meta.url)), lines.join("\n"));
console.log(`${Object.keys(LINEAGE).length} lineage and ${Object.keys(HABITAT).length} habitat shapes written`);
