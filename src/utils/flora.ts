/**
 * Procedural foreground plants, drawn as flat silhouettes.
 * Output is deterministic per seed, so a habitat always grows the same way.
 */
export type FloraKind =
  | "grass"
  | "ferns"
  | "reeds"
  | "conifers"
  | "kelp"
  | "seagrass"
  | "coral"
  | "vents"
  | "dunes"
  | "crags"
  | "swell"
  | "roots";

export type FloraStroke = { d: string; width?: number };

export const FLORA_WIDTH = 1600;
export const FLORA_HEIGHT = 300;

type Random = () => number;

function seeded(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const n = (value: number) => value.toFixed(1);

/** Low on the left, where the text sits, and tallest against the right edge. */
export function edgeRise(x: number): number {
  const t = Math.min(1, Math.max(0, x / FLORA_WIDTH));
  if (t < 0.34) return 0.32 + 0.12 * (1 - t / 0.34) ** 1.4;
  return 0.32 + 0.68 * ((t - 0.34) / 0.66) ** 1.7;
}

function blade(x: number, height: number, lean: number, width: number): string {
  const top = FLORA_HEIGHT - height;
  return `M${n(x - width)},${FLORA_HEIGHT} Q${n(x - width + lean * 0.25)},${n(FLORA_HEIGHT - height * 0.6)} ${n(x + lean)},${n(top)} Q${n(x + width + lean * 0.3)},${n(FLORA_HEIGHT - height * 0.5)} ${n(x + width)},${FLORA_HEIGHT}Z`;
}

function leaflet(x: number, y: number, length: number, angle: number, girth: number): string {
  const tipX = x + Math.cos(angle) * length;
  const tipY = y + Math.sin(angle) * length;
  const midX = x + Math.cos(angle) * length * 0.45;
  const midY = y + Math.sin(angle) * length * 0.45;
  const offX = Math.cos(angle + Math.PI / 2) * girth;
  const offY = Math.sin(angle + Math.PI / 2) * girth;
  return `M${n(x)},${n(y)} Q${n(midX + offX)},${n(midY + offY)} ${n(tipX)},${n(tipY)} Q${n(midX - offX)},${n(midY - offY)} ${n(x)},${n(y)}Z`;
}

function grass(random: Random): FloraStroke[] {
  const strokes: FloraStroke[] = [];
  for (let x = -10; x < FLORA_WIDTH + 10; x += 5 + random() * 6) {
    const height = (40 + random() * 150) * edgeRise(x);
    strokes.push({ d: blade(x, height, (random() - 0.35) * height * 0.55, 1.6 + random() * 2) });
    if (random() > 0.93) {
      const stem = height * 1.25;
      const lean = stem * 0.2;
      strokes.push({ d: blade(x, stem, lean, 1.1) });
      for (let i = 0; i < 6; i += 1) {
        const t = 0.74 + i * 0.045;
        const side = i % 2 ? -0.35 : 0.35;
        strokes.push({ d: leaflet(x + lean * t * t, FLORA_HEIGHT - stem * t, 13, -Math.PI / 2 + side, 2.6) });
      }
    }
  }
  return strokes;
}

function reeds(random: Random): FloraStroke[] {
  const strokes: FloraStroke[] = [];
  for (let x = -10; x < FLORA_WIDTH + 10; x += 9 + random() * 12) {
    const height = (70 + random() * 170) * edgeRise(x);
    const lean = (random() - 0.5) * height * 0.24;
    strokes.push({ d: blade(x, height, lean, 1.8 + random() * 2) });
    if (random() > 0.78) {
      const top = FLORA_HEIGHT - height * 1.06;
      strokes.push({ d: `M${n(x + 6)},${FLORA_HEIGHT} L${n(x + 6)},${n(top - 12)}`, width: 1.6 });
      strokes.push({ d: `M${n(x + 6)},${n(top)} L${n(x + 6)},${n(top + 26)}`, width: 8 });
    }
  }
  return strokes;
}

function conifers(random: Random): FloraStroke[] {
  const strokes: FloraStroke[] = [];
  for (let x = -10; x < FLORA_WIDTH + 20; x += 26 + random() * 40) {
    const height = (80 + random() * 190) * edgeRise(x);
    const half = height * 0.19;
    const tiers = Math.max(6, Math.round(height / 13));
    const right: string[] = [];
    const left: string[] = [];
    for (let i = 1; i <= tiers; i += 1) {
      const t = i / tiers;
      const y = FLORA_HEIGHT - height + height * t * 0.95;
      const reach = half * t * (0.82 + random() * 0.36);
      right.push(`L${n(x + reach)},${n(y)} L${n(x + reach * 0.42)},${n(y - 1)}`);
      left.unshift(`L${n(x - reach * 0.42)},${n(y - 1)} L${n(x - reach)},${n(y)}`);
    }
    strokes.push({
      d: `M${n(x)},${n(FLORA_HEIGHT - height)} ${right.join(" ")} L${n(x + 3)},${FLORA_HEIGHT} L${n(x - 3)},${FLORA_HEIGHT} ${left.join(" ")}Z`,
    });
  }
  return strokes;
}

function kelp(random: Random): FloraStroke[] {
  const strokes: FloraStroke[] = [];
  for (let x = 0; x < FLORA_WIDTH; x += 34 + random() * 46) {
    const height = (130 + random() * 165) * edgeRise(x);
    const wave = 9 + random() * 10;
    const phase = random() * 6;
    const at = (t: number) => ({ x: x + Math.sin(t * 5 + phase) * wave * t, y: FLORA_HEIGHT - height * t });
    const stem = Array.from({ length: 13 }, (_, i) => at(i / 12));
    strokes.push({ d: `M${stem.map((p) => `${n(p.x)},${n(p.y)}`).join(" L")}`, width: 3 });
    const blades = Math.round(height / 15);
    for (let i = 2; i <= blades; i += 1) {
      const p = at(i / blades);
      const side = i % 2 ? -1 : 1;
      strokes.push({ d: leaflet(p.x, p.y, 34 + random() * 26, -Math.PI / 2 + side * (0.6 + random() * 0.5), 9) });
    }
  }
  return strokes;
}

function seagrass(random: Random): FloraStroke[] {
  const strokes: FloraStroke[] = [];
  for (let x = -10; x < FLORA_WIDTH + 10; x += 7 + random() * 8) {
    const height = (60 + random() * 130) * edgeRise(x);
    const bend = (random() - 0.3) * 34;
    const top = FLORA_HEIGHT - height;
    strokes.push({
      d: `M${n(x)},${FLORA_HEIGHT} C${n(x - bend)},${n(FLORA_HEIGHT - height * 0.4)} ${n(x + bend * 1.3)},${n(FLORA_HEIGHT - height * 0.65)} ${n(x + bend * 0.6)},${n(top)}`,
      width: 3 + random() * 2.4,
    });
  }
  return strokes;
}

/** Boulder and tube corals. The branching corals are stencils, see `growStencils`. */
function coral(random: Random): FloraStroke[] {
  const strokes: FloraStroke[] = [];
  for (let x = 20; x < FLORA_WIDTH; x += 120 + random() * 150) {
    const size = edgeRise(x);
    if (random() > 0.45) {
      const r = (34 + random() * 40) * size;
      const lump = r * (0.14 + random() * 0.1);
      strokes.push({
        d: `M${n(x - r * 1.35)},${FLORA_HEIGHT} C${n(x - r * 1.5)},${n(FLORA_HEIGHT - r)} ${n(x - r * 0.8)},${n(FLORA_HEIGHT - r * 1.3)} ${n(x - r * 0.3)},${n(FLORA_HEIGHT - r * 1.18)} C${n(x)},${n(FLORA_HEIGHT - r * 1.3 - lump)} ${n(x + r * 0.7)},${n(FLORA_HEIGHT - r * 1.2)} ${n(x + r * 0.95)},${n(FLORA_HEIGHT - r * 0.8)} C${n(x + r * 1.4)},${n(FLORA_HEIGHT - r * 0.7)} ${n(x + r * 1.4)},${n(FLORA_HEIGHT - r * 0.2)} ${n(x + r * 1.35)},${FLORA_HEIGHT}Z`,
      });
    } else {
      const tubes = 4 + Math.floor(random() * 3);
      for (let i = 0; i < tubes; i += 1) {
        const base = x + (i - tubes / 2) * 11 * size;
        const height = (44 + random() * 62) * size;
        const lean = (i - tubes / 2) * 5 + (random() - 0.5) * 8;
        const w = (6 + random() * 3) * size;
        strokes.push({
          d: `M${n(base - w * 0.8)},${FLORA_HEIGHT} Q${n(base - w)},${n(FLORA_HEIGHT - height * 0.6)} ${n(base + lean - w * 1.25)},${n(FLORA_HEIGHT - height)} Q${n(base + lean)},${n(FLORA_HEIGHT - height - w * 0.7)} ${n(base + lean + w * 1.25)},${n(FLORA_HEIGHT - height)} Q${n(base + w * 1.1)},${n(FLORA_HEIGHT - height * 0.6)} ${n(base + w * 0.8)},${FLORA_HEIGHT}Z`,
        });
      }
    }
  }
  return strokes;
}

function vents(random: Random): FloraStroke[] {
  const strokes: FloraStroke[] = [];
  for (let x = 10; x < FLORA_WIDTH + 40; x += 120 + random() * 190) {
    const chimneys = 2 + Math.floor(random() * 3);
    for (let c = 0; c < chimneys; c += 1) {
      const centre = x + (c - chimneys / 2) * 34 + random() * 12;
      const height = (90 + random() * 190) * edgeRise(x) * (c === 1 ? 1.25 : 0.8);
      const foot = 24 + height * 0.16;
      const steps = Math.max(6, Math.round(height / 13));
      const left: string[] = [];
      const right: string[] = [];
      for (let i = 0; i <= steps; i += 1) {
        const t = i / steps;
        const y = FLORA_HEIGHT - height * t;
        const half = foot * (1 - t) ** 1.7 + 5 + random() * 5 * (1 - t * 0.4);
        left.push(`${n(centre - half)},${n(y + random() * 4)}`);
        right.unshift(`${n(centre + half * (0.8 + random() * 0.4))},${n(y + random() * 4)}`);
      }
      strokes.push({ d: `M${left.join(" L")} L${right.join(" L")}Z` });
    }
    const worms = 10 + Math.floor(random() * 10);
    for (let i = 0; i < worms; i += 1) {
      const wormX = x + 56 + i * 5 + random() * 5;
      const wormHeight = (26 + random() * 52) * edgeRise(x) * Math.sin(Math.PI * ((i + 1) / (worms + 1)));
      const tipX = wormX + (i - worms / 2) * 1.6 + (random() - 0.5) * 8;
      strokes.push({ d: `M${n(wormX)},${FLORA_HEIGHT} Q${n(wormX + 3)},${n(FLORA_HEIGHT - wormHeight * 0.5)} ${n(tipX)},${n(FLORA_HEIGHT - wormHeight - 12)}`, width: 2.6 });
      strokes.push({ d: `M${n(tipX)},${n(FLORA_HEIGHT - wormHeight - 10)} l0.5,-7`, width: 5 });
    }
  }
  return strokes;
}

function dunes(random: Random): FloraStroke[] {
  const lift = random() * 26;
  const strokes: FloraStroke[] = [
    {
      d: `M0,${FLORA_HEIGHT} L0,${n(238 - lift)} C180,${n(236 - lift)} 300,278 560,272 C820,260 900,252 1080,236 C1290,214 1380,${n(118 + lift)} 1600,${n(96 + lift)} L1600,${FLORA_HEIGHT}Z`,
    },
  ];
  for (let i = 0; i < 16; i += 1) {
    const x = 1220 + random() * 380;
    const base = 236 - ((x - 1080) / 520) * 120;
    for (let k = 0; k < 7; k += 1) {
      const reach = (k - 3) * 6;
      strokes.push({
        d: `M${n(x)},${n(base + 14)} Q${n(x + reach * 0.4)},${n(base - 14)} ${n(x + reach)},${n(base - 20 - random() * 16)}`,
        width: 1.5,
      });
    }
  }
  return strokes;
}

/** Faceted slabs: pack ice, or bare rock above the treeline. */
function crags(random: Random): FloraStroke[] {
  const strokes: FloraStroke[] = [];
  for (let x = -40; x < FLORA_WIDTH + 40; x += 46 + random() * 90) {
    const height = (30 + random() * 150) * edgeRise(x);
    const w = 40 + random() * 78;
    const top = FLORA_HEIGHT - height;
    const peak = (random() - 0.5) * w * 0.8;
    strokes.push({
      d: `M${n(x - w)},${FLORA_HEIGHT} L${n(x - w * (0.6 + random() * 0.2))},${n(FLORA_HEIGHT - height * (0.3 + random() * 0.25))} L${n(x + peak - w * 0.22)},${n(top + height * (0.08 + random() * 0.16))} L${n(x + peak)},${n(top)} L${n(x + peak + w * 0.2)},${n(top + height * (0.14 + random() * 0.24))} L${n(x + w * 0.66)},${n(top + height * (0.5 + random() * 0.2))} L${n(x + w)},${FLORA_HEIGHT}Z`,
    });
  }
  return strokes;
}

/** Rolling swell for water with no floor in sight. */
function swell(random: Random): FloraStroke[] {
  const phase = random() * 6;
  let d = `M-20,${FLORA_HEIGHT + 4}`;
  for (let x = -20; x <= FLORA_WIDTH + 20; x += 20) {
    const y = 262 - Math.sin(x / 150 + phase) * 13 - Math.sin(x / 61 + phase * 2) * 5 - 58 * Math.max(0, edgeRise(x) - 0.4);
    d += ` L${x},${n(y)}`;
  }
  return [{ d: `${d} L${FLORA_WIDTH + 20},${FLORA_HEIGHT + 4}Z` }];
}

const GROWERS: Record<FloraKind, (random: Random) => FloraStroke[]> = {
  grass,
  ferns: () => [],
  reeds,
  conifers,
  kelp,
  seagrass,
  coral,
  vents,
  dunes,
  crags,
  swell,
  roots: () => [],
};

export function growFlora(kind: FloraKind, seed: number): FloraStroke[] {
  return GROWERS[kind](seeded(seed));
}

/** A cutout from the asset pack used as a stencil: only its outline shows, filled with one colour. */
export type FloraStencil = {
  asset: string;
  /** Percent across the band. */
  x: number;
  /** Rendered width in rem. */
  width: number;
  ratio: number;
  rotate: number;
  flip: boolean;
  /** Where the stem meets the ground, as a percentage of the image. */
  root: number;
};

type Cutout = Pick<FloraStencil, "asset" | "ratio" | "root"> & { lean: number };

const FERNS: Cutout[] = [
  { asset: "botanical/fern", ratio: 410 / 358, root: 6, lean: -24 },
  { asset: "overlay/fern_frond", ratio: 1515 / 1010, root: 4, lean: -34 },
  { asset: "specimen/fern", ratio: 380 / 386, root: 14, lean: -20 },
  { asset: "botanical/palm", ratio: 347 / 361, root: 4, lean: -16 },
];

const CORALS: Cutout[] = [{ asset: "engraving/coral", ratio: 341 / 327, root: 47, lean: 0 }];

const PROP_ROOTS: Cutout[] = [{ asset: "botanical/roots", ratio: 354 / 369, root: 50, lean: 0 }];

type Planting = { cutouts: Cutout[]; clump: [number, number]; size: [number, number]; tilt: number; gap: [number, number] };

const PLANTINGS: Partial<Record<FloraKind, Planting>> = {
  ferns: { cutouts: FERNS, clump: [2, 4], size: [7, 16], tilt: 31, gap: [4, 15] },
  coral: { cutouts: CORALS, clump: [1, 2], size: [6, 15], tilt: 8, gap: [4, 15] },
  roots: { cutouts: PROP_ROOTS, clump: [2, 3], size: [9, 17], tilt: 5, gap: [5, 10] },
};

/** Clumps rather than an even row: gaps between plants matter as much as the plants. */
export function growStencils(kind: FloraKind, seed: number): FloraStencil[] {
  const planting = PLANTINGS[kind];
  if (!planting) return [];
  const random = seeded(seed * 7 + 3);
  const between = ([min, max]: [number, number]) => min + random() * (max - min);
  const stencils: FloraStencil[] = [];
  let x = random() * 5 - 3;
  while (x < 102) {
    const size = between(planting.size) * edgeRise((x / 100) * FLORA_WIDTH);
    const clump = Math.round(between(planting.clump));
    for (let i = 0; i < clump; i += 1) {
      const cutout = planting.cutouts[Math.floor(random() * planting.cutouts.length)];
      const flip = random() > 0.5;
      stencils.push({
        asset: cutout.asset,
        ratio: cutout.ratio,
        root: cutout.root,
        x: x + (random() - 0.5) * 3,
        width: size * between([0.72, 1.28]),
        rotate: (flip ? -1 : 1) * (cutout.lean + between([-0.5, 1.5]) * planting.tilt),
        flip,
      });
    }
    x += between(planting.gap);
  }
  return stencils;
}

/** Uneven ground for the plants to stand on, `height` px at its highest. */
export function soilPath(seed: number, height: number): string {
  const random = seeded(seed + 900);
  const step = 160;
  let d = `M-20,${FLORA_HEIGHT + 4} L-20,${n(FLORA_HEIGHT - height * (0.5 + random() * 0.5))}`;
  let last = FLORA_HEIGHT - height * 0.7;
  for (let x = step; x <= FLORA_WIDTH + step; x += step) {
    const y = FLORA_HEIGHT - height * (0.3 + random() * 0.7);
    d += ` C${n(x - step * 0.55)},${n(last)} ${n(x - step * 0.45)},${n(y)} ${x},${n(y)}`;
    last = y;
  }
  return `${d} L${FLORA_WIDTH + step},${FLORA_HEIGHT + 4}Z`;
}
