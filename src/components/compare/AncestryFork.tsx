import type { Animal } from "../../types/animal";

const RANKS = [
  { key: "kingdom", label: "Kingdom" },
  { key: "phylum", label: "Phylum" },
  { key: "className", label: "Class" },
  { key: "order", label: "Order" },
  { key: "family", label: "Family" },
  { key: "genus", label: "Genus" },
] as const;

const WIDTH = 320;
const HEIGHT = 400;
const ROOT_Y = 372;
const TOP_Y = 66;
const CENTRE = WIDTH / 2;

export type Divergence = { sharedCount: number; rank: string | null; name: string | null };

const clean = (value?: string) => {
  const text = value?.trim() ?? "";
  return text && text !== "Unknown" ? text : null;
};

export function divergenceOf(left: Animal, right: Animal): Divergence {
  let sharedCount = 0;
  for (const { key } of RANKS) {
    const a = clean(left.classification[key]);
    const b = clean(right.classification[key]);
    if (!a || !b || a.toLowerCase() !== b.toLowerCase()) break;
    sharedCount += 1;
  }
  const last = sharedCount > 0 ? RANKS[sharedCount - 1] : null;
  return { sharedCount, rank: last?.label ?? null, name: last ? clean(left.classification[last.key]) : null };
}

const levelY = (index: number) => ROOT_Y - ((index + 1) / (RANKS.length + 0.4)) * (ROOT_Y - TOP_Y);

const BRANCH_REACH = 138;
const BRANCH_TOP = 4;

/** Opens like a goblet, so the ranks that differ can sit inside it. */
function branchPath(fromY: number, side: -1 | 1) {
  const endX = CENTRE + side * BRANCH_REACH;
  const rise = fromY - BRANCH_TOP;
  return `M${CENTRE},${fromY + 2} C${CENTRE},${fromY - rise * 0.52} ${endX},${fromY - rise * 0.3} ${endX},${BRANCH_TOP}`;
}

/** The two classifications drawn as one trunk that forks where they stop agreeing. */
export function AncestryFork({ left, right }: { left: Animal; right: Animal }) {
  const { sharedCount } = divergenceOf(left, right);
  const forkY = sharedCount === 0 ? ROOT_Y - 14 : levelY(sharedCount - 1) - 6;
  const parted = RANKS.slice(sharedCount);

  return (
    <div className="relative mx-auto w-full max-w-[20rem]" style={{ aspectRatio: `${WIDTH} / ${HEIGHT}` }}>
      <svg key={`${left.id}-${right.id}`} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="absolute inset-0 h-full w-full overflow-visible" aria-hidden="true" fill="none" strokeLinecap="round">
        <path className="fork-grow" pathLength={1} d={`M${CENTRE},${HEIGHT + 6} L${CENTRE},${forkY}`} stroke="var(--fork-trunk)" strokeWidth={7} />
        <path className="fork-grow fork-late" pathLength={1} d={branchPath(forkY, -1)} stroke="var(--fork-left)" strokeWidth={4.5} />
        <path className="fork-grow fork-late" pathLength={1} d={branchPath(forkY, 1)} stroke="var(--fork-right)" strokeWidth={4.5} />
        {Array.from({ length: sharedCount }, (_, i) => (
          <circle key={i} cx={CENTRE} cy={levelY(i)} r={6.5} fill="var(--bg-canvas)" stroke="var(--fork-trunk)" strokeWidth={3} />
        ))}
      </svg>

      <ol className="contents" aria-label="Shared classification">
        {RANKS.slice(0, sharedCount).map(({ key, label }, i) => (
          <li
            key={key}
            className="absolute left-1/2 -translate-y-[38%] pl-5 leading-none"
            style={{ top: `${(levelY(i) / HEIGHT) * 100}%` }}
          >
            <span className={`block text-[0.95rem] ${i === sharedCount - 1 ? "font-bold" : "font-medium text-[var(--ink-secondary)]"}`}>
              {clean(left.classification[key])}
            </span>
            <span className="mt-1 block text-[0.72rem] text-[var(--ink-muted)]">{label}</span>
          </li>
        ))}
      </ol>

      {parted.length > 0 && (
        <div className="absolute inset-x-[15%] top-[5%] grid grid-cols-2 text-[0.8rem] font-semibold leading-[1.55]">
          {[left, right].map((animal, side) => (
            <ul
              key={side}
              className={side === 0 ? "text-left text-[var(--fork-left)]" : "text-right text-[var(--fork-right)]"}
              aria-label={`Only ${animal.commonName}`}
            >
              {[...parted].reverse().map(({ key, label }) => {
                const value = clean(animal.classification[key]);
                return value ? (
                  <li key={key} title={label}>
                    {value}
                  </li>
                ) : null;
              })}
            </ul>
          ))}
        </div>
      )}
    </div>
  );
}
