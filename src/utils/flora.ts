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
  | "ice"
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

/** Plants stand tall at the edges and stay low in the middle, where text sits. */
export function edgeRise(x: number): number {
  const fromCentre = Math.abs(x / FLORA_WIDTH - 0.42) / 0.58;
  return 0.34 + 0.66 * Math.min(1, fromCentre) ** 1.5;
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

function fernFrond(x: number, height: number, lean: number): string {
  const parts: string[] = [];
  const steps = Math.max(9, Math.round(height / 9));
  const point = (t: number) => ({
    x: x + lean * t * t,
    y: FLORA_HEIGHT - height * (t - 0.18 * t ** 4),
  });
  for (let i = 1; i < steps; i += 1) {
    const t = i / steps;
    const here = point(t);
    const next = point(Math.min(1, t + 0.04));
    const heading = Math.atan2(next.y - here.y, next.x - here.x);
    const length = height * 0.24 * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.12));
    parts.push(leaflet(here.x, here.y, length, heading - 1.15, length * 0.17));
    parts.push(leaflet(here.x, here.y, length, heading + 1.15, length * 0.17));
  }
  const tip = point(1);
  const mid = point(0.5);
  parts.push(
    `M${n(x - 2)},${FLORA_HEIGHT} Q${n(mid.x - 2)},${n(mid.y)} ${n(tip.x)},${n(tip.y)} Q${n(mid.x + 2)},${n(mid.y)} ${n(x + 2)},${FLORA_HEIGHT}Z`,
  );
  return parts.join("");
}

function ferns(random: Random): FloraStroke[] {
  const strokes: FloraStroke[] = [];
  for (let x = -20; x < FLORA_WIDTH + 20; x += 44 + random() * 40) {
    const size = (90 + random() * 120) * edgeRise(x);
    const fronds = 3 + Math.floor(random() * 3);
    for (let i = 0; i < fronds; i += 1) {
      const spread = (i / (fronds - 1) - 0.5) * 2;
      strokes.push({ d: fernFrond(x, size * (1 - Math.abs(spread) * 0.3), spread * size * 0.75) });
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
    const blades = Math.round(height / 12);
    for (let i = 2; i <= blades; i += 1) {
      const p = at(i / blades);
      const side = i % 2 ? -1 : 1;
      strokes.push({ d: leaflet(p.x, p.y, 26 + random() * 22, -Math.PI / 2 + side * (0.75 + random() * 0.4), 5) });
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

function coral(random: Random): FloraStroke[] {
  const strokes: FloraStroke[] = [];
  const branch = (x: number, y: number, angle: number, length: number, width: number, depth: number) => {
    const endX = x + Math.cos(angle) * length;
    const endY = y + Math.sin(angle) * length;
    strokes.push({ d: `M${n(x)},${n(y)} L${n(endX)},${n(endY)}`, width });
    if (depth === 0) return;
    const forks = random() > 0.6 ? 3 : 2;
    for (let i = 0; i < forks; i += 1) {
      const spread = (i / (forks - 1) - 0.5) * (0.9 + random() * 0.4);
      branch(endX, endY, angle + spread, length * (0.7 + random() * 0.16), width * 0.74, depth - 1);
    }
  };
  for (let x = 10; x < FLORA_WIDTH; x += 74 + random() * 90) {
    const size = edgeRise(x);
    if (random() > 0.3) {
      branch(x, FLORA_HEIGHT + 4, -Math.PI / 2 + (random() - 0.5) * 0.2, 54 * size, 13 * size, 4);
    } else {
      const r = (36 + random() * 34) * size;
      strokes.push({
        d: `M${n(x - r * 1.3)},${FLORA_HEIGHT} Q${n(x - r * 1.4)},${n(FLORA_HEIGHT - r * 1.3)} ${n(x)},${n(FLORA_HEIGHT - r * 1.35)} Q${n(x + r * 1.4)},${n(FLORA_HEIGHT - r * 1.3)} ${n(x + r * 1.3)},${FLORA_HEIGHT}Z`,
      });
    }
  }
  return strokes;
}

function vents(random: Random): FloraStroke[] {
  const strokes: FloraStroke[] = [];
  for (let x = -20; x < FLORA_WIDTH + 40; x += 110 + random() * 130) {
    const height = (110 + random() * 160) * edgeRise(x);
    const w = height * (0.28 + random() * 0.12);
    const top = FLORA_HEIGHT - height;
    strokes.push({
      d: `M${n(x - w)},${FLORA_HEIGHT} L${n(x - w * 0.62)},${n(FLORA_HEIGHT - height * 0.4)} L${n(x - w * 0.66)},${n(FLORA_HEIGHT - height * 0.55)} L${n(x - w * 0.24)},${n(top + 6)} L${n(x + w * 0.1)},${n(top)} L${n(x + w * 0.3)},${n(top + 14)} L${n(x + w * 0.42)},${n(FLORA_HEIGHT - height * 0.48)} L${n(x + w * 0.7)},${n(FLORA_HEIGHT - height * 0.34)} L${n(x + w)},${FLORA_HEIGHT}Z`,
    });
    for (let i = 0; i < 9; i += 1) {
      const wormX = x + w + i * 7 + random() * 5;
      const wormHeight = (24 + random() * 44) * edgeRise(x);
      strokes.push({ d: `M${n(wormX)},${FLORA_HEIGHT} Q${n(wormX + 5)},${n(FLORA_HEIGHT - wormHeight * 0.5)} ${n(wormX + (random() - 0.5) * 9)},${n(FLORA_HEIGHT - wormHeight)}`, width: 3.4 });
    }
  }
  return strokes;
}

function dunes(random: Random): FloraStroke[] {
  const lift = random() * 26;
  const strokes: FloraStroke[] = [
    {
      d: `M0,${FLORA_HEIGHT} L0,${n(150 - lift)} C180,${n(150 - lift)} 300,268 560,264 C820,260 900,252 1080,236 C1290,214 1380,${n(118 + lift)} 1600,${n(96 + lift)} L1600,${FLORA_HEIGHT}Z`,
    },
  ];
  for (let i = 0; i < 16; i += 1) {
    const x = random() > 0.5 ? 1220 + random() * 380 : random() * 240;
    const base = x > 800 ? 236 - ((x - 1080) / 520) * 120 : 172 + x * 0.3;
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

function ice(random: Random): FloraStroke[] {
  const strokes: FloraStroke[] = [];
  for (let x = -40; x < FLORA_WIDTH + 40; x += 60 + random() * 80) {
    const height = (46 + random() * 130) * edgeRise(x);
    const w = 44 + random() * 70;
    const top = FLORA_HEIGHT - height;
    strokes.push({
      d: `M${n(x - w)},${FLORA_HEIGHT} L${n(x - w * 0.7)},${n(FLORA_HEIGHT - height * 0.45)} L${n(x - w * 0.2)},${n(top + height * 0.16)} L${n(x + w * 0.15)},${n(top)} L${n(x + w * 0.5)},${n(top + height * 0.3)} L${n(x + w * 0.62)},${n(top + height * 0.62)} L${n(x + w)},${FLORA_HEIGHT}Z`,
    });
  }
  return strokes;
}

function roots(random: Random): FloraStroke[] {
  const strokes: FloraStroke[] = [];
  for (let x = 0; x < FLORA_WIDTH; x += 130 + random() * 110) {
    const height = (130 + random() * 140) * edgeRise(x);
    const crown = FLORA_HEIGHT - height;
    const legs = 7;
    strokes.push({ d: `M${n(x)},${n(crown)} L${n(x + 5)},${n(crown - 60)}`, width: 13 * edgeRise(x) });
    for (let i = 0; i < legs; i += 1) {
      const reach = (i / (legs - 1) - 0.5) * height * 1.35;
      strokes.push({
        d: `M${n(x)},${n(crown + 4)} C${n(x + reach * 0.75)},${n(crown + height * 0.12)} ${n(x + reach)},${n(crown + height * 0.5)} ${n(x + reach * 1.06)},${FLORA_HEIGHT}`,
        width: 3 + random() * 4,
      });
    }
  }
  return strokes;
}

const GROWERS: Record<FloraKind, (random: Random) => FloraStroke[]> = {
  grass,
  ferns,
  reeds,
  conifers,
  kelp,
  seagrass,
  coral,
  vents,
  dunes,
  ice,
  roots,
};

export function growFlora(kind: FloraKind, seed: number): FloraStroke[] {
  return GROWERS[kind](seeded(seed));
}
