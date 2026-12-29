import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeftRight, ArrowRight, Sparkles } from "lucide-react";
import { marked } from "marked";
import { AncestryFork, divergenceOf } from "../components/compare/AncestryFork";
import { ScaleStrip } from "../components/compare/ScaleStrip";
import { SpeciesPicker } from "../components/compare/SpeciesPicker";
import { TraitSpine } from "../components/compare/TraitSpine";
import { LineageFrame } from "../components/living/LineageFrame";
import { SoilEdge } from "../components/living/SoilEdge";
import { SpeciesImage } from "../components/SpeciesImage";
import { animalMap, animals } from "../data/animals";
import { generateComparisonSummary } from "../services/aiNaturalist";
import { assetUrl } from "../services/assetPackLoader";
import { getCachedSpecies, getSettings } from "../services/cache";
import { hydrateSpeciesProfile } from "../services/speciesStore";
import type { Animal } from "../types/animal";
import { displayNameOf, lineageShapeOf } from "../utils/lineage";

const DIG_SITE = "#241B14";

/** Resolves a species id from the bundled list, the cache, then the index. Keeps the last one while loading. */
function useSpecimen(id: string, fallback: Animal): Animal {
  const [animal, setAnimal] = useState(() => animalMap.get(id) ?? getCachedSpecies(id) ?? fallback);

  useEffect(() => {
    const found = animalMap.get(id) ?? getCachedSpecies(id);
    if (found) {
      setAnimal(found);
      return;
    }
    let active = true;
    void hydrateSpeciesProfile(id)
      .then((response) => active && response.animal && setAnimal(response.animal))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [id]);

  return animal;
}

function Specimen({ animal, side, onSelect }: { animal: Animal; side: "left" | "right"; onSelect: (animal: Animal) => void }) {
  return (
    <div className="min-w-0">
      <Link to={`/species/${animal.id}`} aria-label={`Open the profile of ${displayNameOf(animal)}`} className="group block focus-visible:outline-offset-8">
        <LineageFrame shape={lineageShapeOf(animal)} className="h-[clamp(15rem,40vh,25rem)] w-full">
          <SpeciesImage animal={animal} className="h-full w-full" fitClassName="h-full w-full object-cover" />
        </LineageFrame>
      </Link>
      <div className="mt-6">
        <SpeciesPicker label={side === "left" ? "Left specimen" : "Right specimen"} animal={animal} align={side} onSelect={onSelect} />
      </div>
    </div>
  );
}

function NaturalistNotes({ left, right }: { left: Animal; right: Animal }) {
  const [summary, setSummary] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const generate = async () => {
    setLoading(true);
    setError("");
    try {
      setSummary(await generateComparisonSummary(left, right));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The Naturalist could not write this comparison.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="mx-auto max-w-[46rem] text-center">
      <h2 className="section-heading">What the numbers leave out</h2>
      <p className="mx-auto mt-3 max-w-[32rem] text-[0.96rem] leading-relaxed text-[var(--ink-secondary)]">
        The AI Naturalist can read both records and write up how these two live, and where their paths would cross.
      </p>
      <button type="button" onClick={() => void generate()} disabled={loading} className="primary-button mt-6">
        <Sparkles className="h-4 w-4" />
        {loading ? "Writing" : summary ? "Write it again" : "Write the comparison"}
      </button>
      {error && (
        <p role="alert" className="mt-4 text-[0.9rem] text-[var(--accent-primary)]">
          {error}
        </p>
      )}
      {summary && (
        <div
          className="prose reveal-in mt-8 max-w-none text-left font-display text-[1.06rem] leading-[1.75]"
          dangerouslySetInnerHTML={{ __html: marked.parse(summary) as string }}
        />
      )}
    </section>
  );
}

export default function Compare() {
  const [searchParams, setSearchParams] = useSearchParams();
  const leftId = searchParams.get("left") || animals[0].id;
  const rightId = searchParams.get("right") || animals[1].id;
  const left = useSpecimen(leftId, animals[0]);
  const right = useSpecimen(rightId, animals[1]);
  const { rank, name } = divergenceOf(left, right);
  const same = left.id === right.id;

  const choose = (next: { left?: string; right?: string }) =>
    setSearchParams({ left: next.left ?? leftId, right: next.right ?? rightId });

  return (
    <article className="compare-page">
      <h1 className="sr-only">
        Compare {displayNameOf(left)} and {displayNameOf(right)}
      </h1>

      <section className="relative mx-auto grid max-w-[1800px] grid-cols-[minmax(0,1fr)_minmax(15rem,20rem)_minmax(0,1fr)] items-start gap-x-[clamp(1.5rem,4vw,4.5rem)] px-6 pt-8 sm:px-10 lg:px-14">
        <Specimen animal={left} side="left" onSelect={(animal) => choose({ left: animal.id })} />

        <div className="relative self-end">
          <button
            type="button"
            onClick={() => choose({ left: rightId, right: leftId })}
            className="quiet-button absolute -top-3 left-1/2 z-10 !h-11 !w-11 -translate-x-1/2"
            aria-label="Swap sides"
            title="Swap sides"
          >
            <ArrowLeftRight className="h-5 w-5" />
          </button>
          <AncestryFork left={left} right={right} />
          <img src={assetUrl("botanical/roots")} alt="" aria-hidden="true" className="absolute left-1/2 top-[97%] z-20 w-44 max-w-none -translate-x-1/2" />
        </div>

        <Specimen animal={right} side="right" onSelect={(animal) => choose({ right: animal.id })} />
      </section>

      <SoilEdge color={DIG_SITE} seed={41} toward="below" className="mt-0 h-12" />
      <section className="px-6 pb-14 pt-28 text-[#EDE4D0] sm:px-10 lg:px-14" style={{ backgroundColor: DIG_SITE }}>
        <p className="mx-auto mb-12 max-w-[44rem] text-center font-display text-[clamp(1.3rem,1.9vw,1.7rem)] leading-snug text-balance">
          {same
            ? "This is the same species twice. Pick another name above to compare."
            : name
              ? `Their paths split after the ${rank?.toLowerCase()} ${name}.`
              : "They share no recorded rank. Their paths split near the root of life."}
        </p>
        <div className="mx-auto max-w-[74rem]">
          <TraitSpine left={left} right={right} />
        </div>
      </section>
      <SoilEdge color={DIG_SITE} seed={12} toward="above" />

      <div className="mx-auto grid max-w-[1200px] gap-20 px-6 pb-20 pt-12 sm:px-10">
        <ScaleStrip animals={same ? [left] : [left, right]} title="Side by side, to scale" />
        {getSettings().aiEnabled && !same && <NaturalistNotes key={`${left.id}-${right.id}`} left={left} right={right} />}
        <p className="flex flex-wrap justify-center gap-x-8 gap-y-2">
          {[left, right].map((animal, side) => (
            <Link key={side} to={`/species/${animal.id}`} className="text-link">
              Full profile of {displayNameOf(animal)} <ArrowRight className="h-4 w-4" />
            </Link>
          ))}
        </p>
      </div>
    </article>
  );
}
