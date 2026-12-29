import { useState } from "react";
import { Scissors } from "lucide-react";
import { useCutout, type ShownCutout } from "../../hooks/useCutout";
import type { Animal } from "../../types/animal";
import { displayNameOf } from "../../utils/lineage";
import { knownNumber, listOut, MEASURES, TRAIT_ICONS, type Measure, type TraitIcon } from "../../utils/measures";
import { CutoutCredits } from "../cutout/CutoutCredits";
import { CutoutDialog } from "../cutout/CutoutDialog";

const NAMED: { label: string; icon: TraitIcon; value: (animal: Animal) => string[] }[] = [
  { label: "Diet", icon: TRAIT_ICONS.diet, value: (a) => [a.diet] },
  { label: "Active", icon: TRAIT_ICONS.active, value: (a) => [a.activityPattern] },
  { label: "Habitat", icon: TRAIT_ICONS.habitat, value: (a) => a.habitat },
  { label: "Range", icon: TRAIT_ICONS.range, value: (a) => a.continents },
  { label: "Status", icon: TRAIT_ICONS.status, value: (a) => [a.conservationStatus] },
];

function ratioNote(mine: number | null, other: number | null, more: string): string | null {
  if (!mine || !other || mine <= other) return null;
  const ratio = mine / other;
  if (ratio < 1.05) return `slightly ${more}`;
  return ratio < 2 ? `${Math.round((ratio - 1) * 100)}% ${more}` : `${Number(ratio.toPrecision(ratio >= 100 ? 3 : 2)).toLocaleString()} times ${more}`;
}

function Vertebra({ label, icon: Icon }: { label: string; icon: TraitIcon }) {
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
      <span className="relative flex items-center gap-1.5 text-[0.88rem] font-bold text-[#2A2119]">
        <Icon className="h-[1.05rem] w-[1.05rem] shrink-0 text-[#6E5637]" />
        {label}
      </span>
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

function NumericSide({ trait, mine, other, side }: { trait: Measure; mine: number | null; other: number | null; side: "left" | "right" }) {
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

function SpineHead({ animal, cutout, side, onCutOut }: { animal: Animal; cutout: ShownCutout | null; side: "left" | "right"; onCutOut: () => void }) {
  const name = displayNameOf(animal);
  return (
    <div className={`flex flex-col justify-end ${side === "left" ? "items-end" : "items-start"}`}>
      {cutout && <img src={cutout.url} alt={name} className="reveal-in h-36 max-w-full object-contain object-bottom" />}
      <button type="button" onClick={onCutOut} aria-label={`${cutout ? "Change the cut-out of" : "Cut out"} ${name}`} className="ground-link mt-3 inline-flex cursor-pointer items-center gap-1.5 text-[0.84rem] text-[#EDE4D0]/75 hover:text-[#EDE4D0]">
        <Scissors className="h-3.5 w-3.5" /> {cutout ? "Change cut-out" : "Cut out"}
      </button>
    </div>
  );
}

const ROW = "grid grid-cols-[minmax(0,1fr)_11rem_minmax(0,1fr)] gap-x-6";

/** Traits strung along a backbone: numbers reach out as ribs, words sit either side. */
export function TraitSpine({ left, right }: { left: Animal; right: Animal }) {
  const leftCutout = useCutout(left.id);
  const rightCutout = useCutout(right.id);
  const [cutting, setCutting] = useState<Animal | null>(null);
  const numeric = MEASURES.map((trait) => ({ trait, a: knownNumber(trait.value(left)), b: knownNumber(trait.value(right)) }));
  const shown = numeric.filter(({ a, b }) => a || b);
  const missing = numeric.filter(({ a, b }) => !a && !b).map(({ trait }) => trait.label.toLowerCase());

  return (
    <>
      <div className={`${ROW} mb-6`}>
        <SpineHead animal={left} cutout={leftCutout} side="left" onCutOut={() => setCutting(left)} />
        <span />
        <SpineHead animal={right} cutout={rightCutout} side="right" onCutOut={() => setCutting(right)} />
      </div>
      <div role="table" aria-label={`${displayNameOf(left)} compared with ${displayNameOf(right)}`}>
        {shown.map(({ trait, a, b }) => (
          <div key={trait.label} role="row" className={`${ROW} -mb-1`}>
            <div role="cell" className="grid"><NumericSide trait={trait} mine={a} other={b} side="left" /></div>
            <div role="rowheader"><Vertebra label={trait.label} icon={trait.icon} /></div>
            <div role="cell" className="grid"><NumericSide trait={trait} mine={b} other={a} side="right" /></div>
          </div>
        ))}
        {NAMED.map((trait) => (
          <div key={trait.label} role="row" className={`${ROW} -mb-1`}>
            <div role="cell" className="grid"><NamedSide mine={trait.value(left)} other={trait.value(right)} side="left" /></div>
            <div role="rowheader"><Vertebra label={trait.label} icon={trait.icon} /></div>
            <div role="cell" className="grid"><NamedSide mine={trait.value(right)} other={trait.value(left)} side="right" /></div>
          </div>
        ))}
        <p className="mx-auto mt-8 max-w-[38rem] text-center text-[0.84rem] leading-relaxed text-[#EDE4D0]/60">
          Traits they share are dimmed, so the differences stand out.
          {missing.length > 0 && ` Neither record gives ${listOut(missing)}, and Biblos does not estimate.`}
        </p>
      </div>
      <CutoutCredits cutouts={[leftCutout, rightCutout]} className="mx-auto mt-3 max-w-[38rem] text-center text-[#EDE4D0]/60" />
      {cutting && <CutoutDialog animal={cutting} onClose={() => setCutting(null)} />}
    </>
  );
}
