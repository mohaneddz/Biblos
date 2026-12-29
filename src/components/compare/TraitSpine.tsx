import type { Animal } from "../../types/animal";
import { displayNameOf } from "../../utils/lineage";

type NumericTrait = {
  label: string;
  value: (animal: Animal) => number | null | undefined;
  format: (value: number) => string;
  more: string;
};

const round = (value: number) => (value >= 100 ? Math.round(value) : Number(value.toPrecision(2)));
const formatLength = (cm: number) => (cm >= 100 ? `${Number((cm / 100).toFixed(2))} m` : cm >= 1 ? `${round(cm)} cm` : `${round(cm * 10)} mm`);
const formatMass = (kg: number) => (kg >= 1000 ? `${Number((kg / 1000).toFixed(1))} t` : kg >= 1 ? `${round(kg)} kg` : `${round(kg * 1000)} g`);

const NUMERIC: NumericTrait[] = [
  { label: "Weight", value: (a) => a.weightKg, format: formatMass, more: "heavier" },
  { label: "Length", value: (a) => a.size.lengthCm, format: formatLength, more: "longer" },
  { label: "Height", value: (a) => a.size.heightCm, format: formatLength, more: "taller" },
  { label: "Wingspan", value: (a) => a.size.wingspanCm, format: formatLength, more: "wider" },
  { label: "Lifespan", value: (a) => a.averageLifespanYears, format: (years) => `${round(years)} years`, more: "longer lived" },
  { label: "Top speed", value: (a) => a.topSpeedKmh, format: (speed) => `${Math.round(speed)} km/h`, more: "faster" },
];

const NAMED: { label: string; value: (animal: Animal) => string[] }[] = [
  { label: "Diet", value: (a) => [a.diet] },
  { label: "Active", value: (a) => [a.activityPattern] },
  { label: "Habitat", value: (a) => a.habitat },
  { label: "Range", value: (a) => a.continents },
  { label: "Status", value: (a) => [a.conservationStatus] },
];

const known = (value: number | null | undefined) => (typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null);

function ratioNote(mine: number | null, other: number | null, more: string): string | null {
  if (!mine || !other || mine <= other) return null;
  const ratio = mine / other;
  if (ratio < 1.05) return `slightly ${more}`;
  return ratio < 2 ? `${Math.round((ratio - 1) * 100)}% ${more}` : `${round(ratio).toLocaleString()} times ${more}`;
}

function Vertebra({ label }: { label: string }) {
  return (
    <div className="relative z-10 flex h-[4.6rem] w-[11rem] items-center justify-center">
      <svg viewBox="0 0 176 74" aria-hidden="true" className="absolute inset-0 h-full w-full overflow-visible">
        <path
          d="M52,9 C62,3 114,3 124,9 C131,15 134,21 145,22 C158,23 170,17 175,23 C179,29 170,38 156,42 C144,45 134,47 128,55 C125,63 119,69 108,70 C96,72 80,72 68,70 C57,69 51,63 48,55 C42,47 32,45 20,42 C6,38 -3,29 1,23 C6,17 18,23 31,22 C42,21 45,15 52,9Z"
          fill="var(--bone)"
        />
        <path d="M58,15 C74,11 102,11 118,15 M60,63 C76,66 100,66 116,63" fill="none" stroke="var(--bone-shade)" strokeWidth="2" strokeLinecap="round" />
        <path d="M14,28 C24,31 34,31 42,29 M162,28 C152,31 142,31 134,29" fill="none" stroke="var(--bone-shade)" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <span className="relative text-[0.92rem] font-bold text-[#2A2119]">{label}</span>
    </div>
  );
}

function Rib({ share, side }: { share: number; side: "left" | "right" }) {
  return (
    <svg
      viewBox="0 0 100 22"
      preserveAspectRatio="none"
      aria-hidden="true"
      className={`rib block h-[1.35rem] ${side === "left" ? "ml-auto -scale-x-100" : ""}`}
      style={{ width: `${Math.max(1.5, share * 100)}%` }}
    >
      <path d="M0,1 C46,0 88,4 100,21 C86,13 48,11 0,13Z" fill={side === "left" ? "var(--rib-left)" : "var(--rib-right)"} />
    </svg>
  );
}

function NumericSide({ trait, mine, other, side }: { trait: NumericTrait; mine: number | null; other: number | null; side: "left" | "right" }) {
  const edge = side === "left" ? "text-right" : "text-left";
  if (!mine) return <p className={`self-center text-[0.9rem] text-[#EDE4D0]/50 ${edge}`}>Not recorded</p>;
  const note = ratioNote(mine, other, trait.more);
  return (
    <div className={`self-center ${edge}`}>
      <p className="leading-none">
        <span className="font-display text-[1.6rem] font-medium tabular-nums">{trait.format(mine)}</span>
        {note && <span className={`text-[0.84rem] text-[#EDE4D0]/75 ${side === "left" ? "float-left pt-2" : "ml-3"}`}>{note}</span>}
      </p>
      <div className="mt-2">
        <Rib share={other ? mine / Math.max(mine, other) : 0.5} side={side} />
      </div>
    </div>
  );
}

function NamedSide({ mine, other, side }: { mine: string[]; other: string[]; side: "left" | "right" }) {
  const values = mine.filter((value) => value && value !== "Unknown");
  const theirs = new Set(other.map((value) => value.toLowerCase()));
  return (
    <p className={`self-center text-[1.02rem] leading-relaxed text-pretty ${side === "left" ? "text-right" : "text-left"}`}>
      {values.length === 0 ? (
        <span className="text-[0.9rem] text-[#EDE4D0]/50">Not recorded</span>
      ) : (
        values.map((value, i) => (
          <span key={value} className={theirs.has(value.toLowerCase()) ? "text-[#EDE4D0]/55" : "font-semibold"}>
            {value}
            {i < values.length - 1 ? ", " : ""}
          </span>
        ))
      )}
    </p>
  );
}

const ROW = "grid grid-cols-[minmax(0,1fr)_11rem_minmax(0,1fr)] gap-x-6";

/** Traits strung along a backbone: numbers reach out as ribs, words sit either side. */
export function TraitSpine({ left, right }: { left: Animal; right: Animal }) {
  const numeric = NUMERIC.map((trait) => ({ trait, a: known(trait.value(left)), b: known(trait.value(right)) }));
  const shown = numeric.filter(({ a, b }) => a || b);
  const missing = numeric.filter(({ a, b }) => !a && !b).map(({ trait }) => trait.label.toLowerCase());

  return (
    <div role="table" aria-label={`${displayNameOf(left)} compared with ${displayNameOf(right)}`}>
      {shown.map(({ trait, a, b }) => (
        <div key={trait.label} role="row" className={`${ROW} -mb-1`}>
          <div role="cell" className="grid"><NumericSide trait={trait} mine={a} other={b} side="left" /></div>
          <div role="rowheader"><Vertebra label={trait.label} /></div>
          <div role="cell" className="grid"><NumericSide trait={trait} mine={b} other={a} side="right" /></div>
        </div>
      ))}
      {NAMED.map((trait) => (
        <div key={trait.label} role="row" className={`${ROW} -mb-1`}>
          <div role="cell" className="grid"><NamedSide mine={trait.value(left)} other={trait.value(right)} side="left" /></div>
          <div role="rowheader"><Vertebra label={trait.label} /></div>
          <div role="cell" className="grid"><NamedSide mine={trait.value(right)} other={trait.value(left)} side="right" /></div>
        </div>
      ))}
      <p className="mx-auto mt-8 max-w-[38rem] text-center text-[0.84rem] leading-relaxed text-[#EDE4D0]/60">
        Traits they share are dimmed, so the differences stand out.
        {missing.length > 0 && ` Neither record gives ${missing.join(", ").replace(/, ([^,]*)$/, " or $1")}, and Biblos does not estimate.`}
      </p>
    </div>
  );
}
