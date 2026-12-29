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
  | "mangroves";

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

/**
 * The tallest a kind grows, in drawing units above its base line. Dividing the height
 * a page allows by this gives the scale, so nothing outgrows its band.
 */
export const TALLEST: Record<FloraKind, number> = {
  grass: 240,
  ferns: 260,
  reeds: 275,
  conifers: 275,
  kelp: 335,
  seagrass: 200,
  coral: 250,
  vents: 360,
  dunes: 250,
  crags: 220,
  swell: 240,
  mangroves: 280,
};

/**
 * Share of the full height plants reach at `x`. Tallest against the right edge, and down to
 * `low` (`low` + 0.12 at most) across the left, where the text sits.
 */
export function edgeRise(x: number, width = FLORA_WIDTH, low = 0.32): number {
  const t = Math.min(1, Math.max(0, x / width));
  if (t < 0.34) return low + 0.12 * (1 - t / 0.34) ** 1.4;
  return low + (1 - low) * ((t - 0.34) / 0.66) ** 1.7;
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

function grass(random: Random, width: number, low: number): FloraStroke[] {
  const strokes: FloraStroke[] = [];
  for (let x = -10; x < width + 10; x += 8 + random() * 9) {
    const height = (40 + random() * 150) * edgeRise(x, width, low);
    strokes.push({ d: blade(x, height, (random() - 0.35) * height * 0.55, 2.2 + random() * 2.4) });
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

function reeds(random: Random, width: number, low: number): FloraStroke[] {
  const strokes: FloraStroke[] = [];
  for (let x = -10; x < width + 10; x += 9 + random() * 12) {
    const height = (70 + random() * 170) * edgeRise(x, width, low);
    const lean = (random() - 0.5) * height * 0.24;
    strokes.push({ d: blade(x, height, lean, 1.8 + random() * 2) });
    if (random() > 0.78) {
      const top = FLORA_HEIGHT - height * 1.06;
      strokes.push({ d: `M${n(x + 6)},${FLORA_HEIGHT} L${n(x + 6)},${n(top - height * 0.05)}`, width: 1.8 });
      strokes.push({ d: `M${n(x + 6)},${n(top)} L${n(x + 6)},${n(top + height * 0.12)}`, width: 7 });
    }
  }
  return strokes;
}

function conifers(random: Random, width: number, low: number): FloraStroke[] {
  const strokes: FloraStroke[] = [];
  for (let x = -10; x < width + 20; x += 26 + random() * 40) {
    const height = (80 + random() * 190) * edgeRise(x, width, low);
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

function kelp(random: Random, width: number, low: number): FloraStroke[] {
  const strokes: FloraStroke[] = [];
  for (let x = 0; x < width; x += 34 + random() * 46) {
    const height = (130 + random() * 165) * edgeRise(x, width, low);
    const wave = 9 + random() * 10;
    const phase = random() * 6;
    const at = (t: number) => ({ x: x + Math.sin(t * 5 + phase) * wave * t, y: FLORA_HEIGHT - height * t });
    const stem = Array.from({ length: 13 }, (_, i) => at(i / 12));
    strokes.push({ d: `M${stem.map((p) => `${n(p.x)},${n(p.y)}`).join(" L")}`, width: 3 });
    const blades = Math.round(height / 15);
    for (let i = 2; i <= blades; i += 1) {
      const p = at(i / blades);
      const side = i % 2 ? -1 : 1;
      strokes.push({ d: leaflet(p.x, p.y, height * (0.13 + random() * 0.08), -Math.PI / 2 + side * (0.6 + random() * 0.5), height * 0.032) });
    }
  }
  return strokes;
}

function seagrass(random: Random, width: number, low: number): FloraStroke[] {
  const strokes: FloraStroke[] = [];
  for (let x = -10; x < width + 10; x += 7 + random() * 8) {
    const height = (60 + random() * 130) * edgeRise(x, width, low);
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
function coral(random: Random, width: number, low: number): FloraStroke[] {
  const strokes: FloraStroke[] = [];
  for (let x = 20; x < width; x += 120 + random() * 150) {
    const size = edgeRise(x, width, low);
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

function vents(random: Random, width: number, low: number): FloraStroke[] {
  const strokes: FloraStroke[] = [];
  for (let x = 10; x < width + 40; x += 120 + random() * 190) {
    const chimneys = 2 + Math.floor(random() * 3);
    for (let c = 0; c < chimneys; c += 1) {
      const centre = x + (c - chimneys / 2) * 34 + random() * 12;
      const height = (90 + random() * 190) * edgeRise(x, width, low) * (c === 1 ? 1.25 : 0.8);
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
      const wormHeight = (26 + random() * 52) * edgeRise(x, width, low) * Math.sin(Math.PI * ((i + 1) / (worms + 1)));
      const tipX = wormX + (i - worms / 2) * 1.6 + (random() - 0.5) * 8;
      strokes.push({ d: `M${n(wormX)},${FLORA_HEIGHT} Q${n(wormX + 3)},${n(FLORA_HEIGHT - wormHeight * 0.5)} ${n(tipX)},${n(FLORA_HEIGHT - wormHeight - 12)}`, width: 2.6 });
      strokes.push({ d: `M${n(tipX)},${n(FLORA_HEIGHT - wormHeight - 10)} l0.5,-7`, width: 5 });
    }
  }
  return strokes;
}

function dunes(random: Random, width: number): FloraStroke[] {
  const lift = random() * 26;
  const at = (share: number) => n(share * width);
  const strokes: FloraStroke[] = [
    {
      d: `M0,${FLORA_HEIGHT} L0,${n(238 - lift)} C${at(0.11)},${n(236 - lift)} ${at(0.19)},278 ${at(0.35)},272 C${at(0.51)},260 ${at(0.56)},252 ${at(0.675)},236 C${at(0.81)},214 ${at(0.86)},${n(118 + lift)} ${at(1)},${n(96 + lift)} L${at(1)},${FLORA_HEIGHT}Z`,
    },
  ];
  for (let i = 0; i < 16; i += 1) {
    const share = 0.76 + random() * 0.24;
    const base = 236 - ((share - 0.675) / 0.325) * 120;
    for (let k = 0; k < 7; k += 1) {
      const reach = (k - 3) * 6;
      strokes.push({
        d: `M${n(share * width)},${n(base + 14)} Q${n(share * width + reach * 0.4)},${n(base - 14)} ${n(share * width + reach)},${n(base - 20 - random() * 16)}`,
        width: 1.8,
      });
    }
  }
  return strokes;
}

/**
 * Mangroves standing on their prop roots: a leafy crown on a short trunk, stilts that
 * arch down into the mud, and breathing roots poking up between the trees.
 */
function mangroves(random: Random, width: number, low: number): FloraStroke[] {
  const strokes: FloraStroke[] = [];
  let x = -30 + random() * 60;
  while (x < width + 60) {
    const size = (0.72 + random() * 0.28) * edgeRise(x, width, low);
    const height = 262 * size;
    const lean = (random() - 0.5) * 26 * size;
    const fork = height * 0.5;
    const trunk = 8.5 * size;
    const crownX = x + lean;

    strokes.push({
      d: `M${n(x - trunk * 0.55)},${n(FLORA_HEIGHT - height * 0.2)} Q${n(x - trunk * 0.4)},${n(FLORA_HEIGHT - fork)} ${n(crownX - trunk * 0.3)},${n(FLORA_HEIGHT - height * 0.72)} L${n(crownX + trunk * 0.3)},${n(FLORA_HEIGHT - height * 0.72)} Q${n(x + trunk * 0.6)},${n(FLORA_HEIGHT - fork)} ${n(x + trunk * 0.55)},${n(FLORA_HEIGHT - height * 0.2)}Z`,
    });

    const stilts = 4 + Math.floor(random() * 2);
    for (const side of [-1, 1]) {
      for (let i = 0; i < stilts; i += 1) {
        const t = (i + 1) / stilts;
        const from = height * (0.14 + 0.3 * t + (random() - 0.5) * 0.1);
        const reach = side * height * (0.06 + 0.34 * t + (random() - 0.5) * 0.13);
        const root = FLORA_HEIGHT + 6;
        strokes.push({
          d: `M${n(x)},${n(FLORA_HEIGHT - from)} C${n(x + reach * 0.5)},${n(FLORA_HEIGHT - from * 0.98)} ${n(x + reach * 0.8)},${n(FLORA_HEIGHT - from * 0.7)} ${n(x + reach)},${root}`,
          width: Math.max(1.6, (5.4 - t * 1.6) * size),
        });
        if (i % 2 === 1) {
          strokes.push({
            d: `M${n(x + reach * 0.72)},${n(FLORA_HEIGHT - from * 0.74)} Q${n(x + reach * 0.6)},${n(FLORA_HEIGHT - from * 0.4)} ${n(x + reach * 0.64)},${root}`,
            width: Math.max(1.4, 3 * size),
          });
        }
      }
    }

    const boughs = 8 + Math.floor(random() * 3);
    for (let i = 0; i < boughs; i += 1) {
      const across = (i / (boughs - 1)) * 2 - 1;
      const boughX = crownX + across * height * (0.24 + random() * 0.08);
      const boughY = FLORA_HEIGHT - height * (0.72 - across * across * 0.14 + (i % 2) * 0.1);
      strokes.push({ d: `M${n(crownX)},${n(FLORA_HEIGHT - height * 0.56)} L${n(boughX)},${n(boughY)}`, width: Math.max(1.6, 3.4 * size) });
      for (let leaf = 0; leaf < 18; leaf += 1) {
        const angle = (leaf / 18) * Math.PI * 2 + random() * 0.3;
        strokes.push({ d: leaflet(boughX, boughY, height * (0.12 + random() * 0.07), angle, height * 0.04) });
      }
    }

    const gap = height * (0.62 + random() * 0.9) + 40;
    for (let shoot = x + height * 0.2; shoot < x + gap - 10; shoot += 9 + random() * 14) {
      strokes.push({ d: blade(shoot, (12 + random() * 26) * (0.5 + size * 0.5), (random() - 0.5) * 3, 1.7) });
    }
    x += gap;
  }
  return strokes;
}

/** Faceted slabs: pack ice, or bare rock above the treeline. */
function crags(random: Random, width: number, low: number): FloraStroke[] {
  const strokes: FloraStroke[] = [];
  for (let x = -40; x < width + 40; x += 46 + random() * 90) {
    const height = (30 + random() * 150) * edgeRise(x, width, low);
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
function swell(random: Random, width: number, low: number): FloraStroke[] {
  const phase = random() * 6;
  let d = `M-20,${FLORA_HEIGHT + 4}`;
  for (let x = -20; x <= width + 20; x += 20) {
    const y = 262 - Math.sin(x / 150 + phase) * 13 - Math.sin(x / 61 + phase * 2) * 5 - 58 * Math.max(0, edgeRise(x, width, low) - 0.4);
    d += ` L${x},${n(y)}`;
  }
  return [{ d: `${d} L${width + 20},${FLORA_HEIGHT + 4}Z` }];
}

const GROWERS: Record<FloraKind, (random: Random, width: number, low: number) => FloraStroke[]> = {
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
  mangroves,
};

export function growFlora(kind: FloraKind, seed: number, width = FLORA_WIDTH, low = 0.32): FloraStroke[] {
  return GROWERS[kind](seeded(seed), width, low);
}

/** A cutout from the asset pack used as a stencil: only its outline shows, filled with one colour. All lengths in px. */
export type FloraStencil = {
  asset: string;
  /** Where the stem meets the ground. */
  x: number;
  width: number;
  height: number;
  rotate: number;
  flip: boolean;
  /** The foot of the stem inside the image, as shares of its width and height. */
  root: [number, number];
};

type Cutout = Pick<FloraStencil, "asset" | "root"> & {
  /** Width over height. */
  ratio: number;
  /** Degrees the plant leans to the right in the image. */
  lean: number;
  /** Outline seen from the root, in image widths, y up. Says how high a turned plant reaches. */
  outline: [number, number][];
};

const FERNS: Cutout[] = [
  {
    asset: "botanical/fern",
    ratio: 410 / 358,
    root: [0.18, 0.96],
    lean: 48,
    outline: [[-0.15, 0.43], [-0.07, 0.57], [0.02, 0.67], [0.15, 0.75], [0.27, 0.79], [0.39, 0.81], [0.51, 0.81], [0.62, 0.78], [0.72, 0.73], [0.8, 0.64], [0.33, 0.1], [-0.15, 0.26]],
  },
  {
    asset: "overlay/fern_frond",
    ratio: 1515 / 1010,
    root: [0.06, 0.98],
    lean: 59,
    outline: [[-0.06, 0.22], [0.03, 0.44], [0.23, 0.59], [0.38, 0.64], [0.54, 0.66], [0.65, 0.66], [0.85, 0.61], [0.95, 0.55], [0.35, 0.07]],
  },
];

const CORALS: Cutout[] = [
  {
    asset: "engraving/coral",
    ratio: 341 / 327,
    root: [0.44, 0.93],
    lean: 0,
    outline: [[-0.41, 0.5], [-0.27, 0.72], [-0.2, 0.77], [0, 0.88], [0.1, 0.88], [0.33, 0.75], [0.45, 0.64], [0.53, 0.54], [0.4, 0.2]],
  },
];

type Planting = {
  cutouts: Cutout[];
  /** Plants sharing one root. */
  clump: [number, number];
  /** Degrees a clump opens to either side. */
  spread: number;
  /** Distance between clumps, as a share of how tall they stand. */
  gap: [number, number];
};

const PLANTINGS: Partial<Record<FloraKind, Planting>> = {
  ferns: { cutouts: FERNS, clump: [3, 5], spread: 52, gap: [0.9, 3.1] },
  coral: { cutouts: CORALS, clump: [1, 1], spread: 9, gap: [0.9, 3.4] },
};

/** How high the plant stands once turned, in image widths. */
function reachOf(outline: [number, number][], degrees: number): number {
  const angle = (degrees * Math.PI) / 180;
  return Math.max(...outline.map(([x, y]) => y * Math.cos(angle) - x * Math.sin(angle)));
}

/**
 * Clumps of plants fanning out of shared roots, for a band `width` px wide.
 * No plant rises above `rise` px, or above its share of it on the low side.
 */
export function growStencils(kind: FloraKind, seed: number, width: number, rise: number, low = 0.32): FloraStencil[] {
  const planting = PLANTINGS[kind];
  if (!planting) return [];
  const random = seeded(seed * 7 + 3);
  const between = ([min, max]: [number, number]) => min + random() * (max - min);
  const stencils: FloraStencil[] = [];
  let x = between([-0.2, 0.5]) * rise;
  while (x < width + rise * 0.4) {
    const ceiling = rise * edgeRise(x, width, low) * between([0.74, 1]);
    const count = Math.round(between(planting.clump));
    for (let i = 0; i < count; i += 1) {
      const cutout = planting.cutouts[Math.floor(random() * planting.cutouts.length)];
      const across = count === 1 ? between([-1, 1]) : (i / (count - 1)) * 2 - 1;
      const heading = across * planting.spread + between([-7, 7]);
      const flip = heading < 0;
      const turn = Math.abs(heading) - cutout.lean;
      const size = Math.min(ceiling / reachOf(cutout.outline, turn), ceiling * 1.25) * between([0.82, 1]);
      stencils.push({
        asset: cutout.asset,
        root: cutout.root,
        x,
        width: size,
        height: size / cutout.ratio,
        rotate: flip ? -turn : turn,
        flip,
      });
    }
    x += between(planting.gap) * ceiling;
  }
  return stencils;
}

/** Uneven ground for the plants to stand on, `height` units at its highest, one swell every `step`. */
export function soilPath(seed: number, height: number, width = FLORA_WIDTH, step = 160): string {
  const random = seeded(seed + 900);
  let d = `M-20,${FLORA_HEIGHT + 4} L-20,${n(FLORA_HEIGHT - height * (0.5 + random() * 0.5))}`;
  let last = FLORA_HEIGHT - height * 0.7;
  for (let x = step; x < width + step * 2; x += step) {
    const y = FLORA_HEIGHT - height * (0.3 + random() * 0.7);
    d += ` C${n(x - step * 0.55)},${n(last)} ${n(x - step * 0.45)},${n(y)} ${n(x)},${n(y)}`;
    last = y;
  }
  return `${d} V${FLORA_HEIGHT + 4}Z`;
}
