import { Link } from "react-router-dom";
import type { Animal } from "../../types/animal";
import { binomialOf } from "../../utils/lineage";
import { knownText } from "../../utils/measures";

const RANKS = [
  ["Kingdom", "kingdom"],
  ["Phylum", "phylum"],
  ["Class", "className"],
  ["Order", "order"],
  ["Family", "family"],
  ["Genus", "genus"],
] as const;

const STEP = 76;

/** Classification as a climbing plant: each rank is a leaf, and the species is the bud at the tip. */
export function LineageVine({ animal }: { animal: Animal }) {
  const ranks = RANKS.flatMap(([label, key]) => {
    const value = knownText(animal.classification[key]);
    return value ? [{ label, key, value }] : [];
  }).reverse();
  const height = (ranks.length + 1) * STEP;
  const stem = Array.from({ length: ranks.length + 1 }, (_, i) => {
    const y = height - i * STEP;
    const bend = i % 2 ? 16 : -16;
    return `C${28 + bend},${y - STEP * 0.33} ${28 + bend},${y - STEP * 0.66} 28,${y - STEP}`;
  }).join(" ");

  return (
    <div className="relative" style={{ height }}>
      <svg viewBox={`0 0 90 ${height}`} width={90} height={height} aria-hidden="true" className="absolute left-0 top-0 overflow-visible">
        <path className="fork-grow" pathLength={1} d={`M28,${height + 20} L28,${height} ${stem}`} fill="none" stroke="var(--accent-eucalyptus-deep)" strokeWidth={4} strokeLinecap="round" transform={`translate(0,${STEP * 0.35})`} />
        {ranks.map((rank, i) => {
          const y = (i + 1) * STEP + STEP * 0.35;
          const flip = i % 2 ? -1 : 1;
          return (
            <path
              key={rank.key}
              d="M0,0 C6,-15 24,-20 38,-12 C28,3 12,8 0,0Z"
              transform={`translate(28,${y}) scale(${flip},1) rotate(${flip > 0 ? -6 : 8})`}
              fill="var(--accent-eucalyptus-deep)"
              opacity={0.55 + (0.45 * (ranks.length - i)) / ranks.length}
            />
          );
        })}
        <path d="M28,34 C12,26 14,4 28,-8 C42,4 44,26 28,34Z" fill="var(--accent-primary)" transform="translate(0,-2)" />
      </svg>
      <ol className="absolute inset-y-0 left-24 right-0">
        <li className="absolute top-0">
          <span className="scientific-name block text-[1.5rem] font-medium leading-tight">{binomialOf(animal)}</span>
          <span className="text-[0.8rem] text-[var(--ink-muted)]">Species</span>
        </li>
        {ranks.map((rank, i) => (
          <li key={rank.key} className="absolute" style={{ top: (i + 1) * STEP + 4 }}>
            <Link
              to={rank.key === "className" ? `/life-class/${rank.value.toLowerCase()}` : `/species?realm=All&taxon=${encodeURIComponent(rank.value)}`}
              className={`block text-[1.12rem] font-semibold leading-tight hover:text-[var(--accent-primary)] ${rank.key === "genus" ? "scientific-name" : ""}`}
            >
              {rank.value}
            </Link>
            <span className="text-[0.8rem] text-[var(--ink-muted)]">{rank.label}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
