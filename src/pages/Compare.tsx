import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeftRight, ArrowRight, GitBranch, Ruler, Sparkles } from "lucide-react";
import { marked } from "marked";
import { CompareTable } from "../components/CompareTable";
import { CompareSpeciesSelect } from "../components/CompareSpeciesSelect";
import { EditorialOrnament } from "../components/EditorialOrnament";
import { SpeciesImage } from "../components/SpeciesImage";
import { animalMap, animals } from "../data/animals";
import { getCachedSpecies, getSettings } from "../services/cache";
import { generateComparisonSummary } from "../services/aiNaturalist";
import { hydrateSpeciesProfile } from "../services/speciesStore";
import type { Animal } from "../types/animal";
import { isLatinText } from "../services/gbifService";

function nameOf(a: Animal) {
  return isLatinText(a.commonName) ? a.commonName : a.classification?.species || a.scientificName;
}

function findSharedAncestry(left: Animal, right: Animal): { rank: string; value: string } | null {
  const ranks: Array<[string, keyof Animal["classification"]]> = [
    ["Genus", "genus"],
    ["Family", "family"],
    ["Order", "order"],
    ["Class", "className"],
    ["Phylum", "phylum"],
    ["Kingdom", "kingdom"],
  ];

  for (const [label, key] of ranks) {
    const a = left.classification[key]?.trim();
    const b = right.classification[key]?.trim();
    if (a && b && a !== "Unknown" && b !== "Unknown" && a.toLowerCase() === b.toLowerCase()) {
      return { rank: label, value: a };
    }
  }
  return null;
}

export default function Compare() {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlLeft = searchParams.get("left");
  const urlRight = searchParams.get("right");

  const [leftId, setLeftId] = useState(() => urlLeft || animals[0].id);
  const [rightId, setRightId] = useState(() => urlRight || animals[1].id);
  const [leftAnimal, setLeftAnimal] = useState<Animal | null>(
    () => animalMap.get(leftId) ?? getCachedSpecies(leftId) ?? animals[0],
  );
  const [rightAnimal, setRightAnimal] = useState<Animal | null>(
    () => animalMap.get(rightId) ?? getCachedSpecies(rightId) ?? animals[1],
  );

  useEffect(() => {
    if (urlLeft && urlLeft !== leftId) setLeftId(urlLeft);
    if (urlRight && urlRight !== rightId) setRightId(urlRight);
  }, [urlLeft, urlRight, leftId, rightId]);

  useEffect(() => {
    let active = true;
    const found = animalMap.get(leftId) ?? getCachedSpecies(leftId);
    if (found) {
      setLeftAnimal(found);
    } else {
      void hydrateSpeciesProfile(leftId)
        .then((res) => {
          if (active && res.animal) setLeftAnimal(res.animal);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [leftId]);

  useEffect(() => {
    let active = true;
    const found = animalMap.get(rightId) ?? getCachedSpecies(rightId);
    if (found) {
      setRightAnimal(found);
    } else {
      void hydrateSpeciesProfile(rightId)
        .then((res) => {
          if (active && res.animal) setRightAnimal(res.animal);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [rightId]);

  function handleSelectLeft(id: string, animal?: Animal) {
    setLeftId(id);
    if (animal) setLeftAnimal(animal);
    const next = new URLSearchParams(searchParams);
    next.set("left", id);
    if (rightId) next.set("right", rightId);
    setSearchParams(next);
  }

  function handleSelectRight(id: string, animal?: Animal) {
    setRightId(id);
    if (animal) setRightAnimal(animal);
    const next = new URLSearchParams(searchParams);
    if (leftId) next.set("left", leftId);
    next.set("right", id);
    setSearchParams(next);
  }

  function handleSwap() {
    const nextLeft = rightId;
    const nextRight = leftId;
    setLeftId(nextLeft);
    setRightId(nextRight);
    setLeftAnimal(rightAnimal);
    setRightAnimal(leftAnimal);
    setSearchParams({ left: nextLeft, right: nextRight });
  }

  const left = leftAnimal ?? animals[0];
  const right = rightAnimal ?? animals[1];

  const settings = getSettings();
  const [summary, setSummary] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setSummary("");
    setError("");
    setLoading(false);
  }, [leftId, rightId]);

  async function handleGenerateSummary() {
    setLoading(true);
    setError("");
    try {
      const result = await generateComparisonSummary(left, right);
      setSummary(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate comparison insights.");
    } finally {
      setLoading(false);
    }
  }

  const sharedAncestry = useMemo(() => findSharedAncestry(left, right), [left, right]);

  const comparableLength = useMemo(() => {
    const l = left.size.lengthCm;
    const r = right.size.lengthCm;
    if (!l || !r || l <= 0 || r <= 0) return null;
    const max = Math.max(l, r);
    return {
      leftCm: l,
      rightCm: r,
      leftPct: Math.max(12, Math.round((l / max) * 100)),
      rightPct: Math.max(12, Math.round((r / max) * 100)),
    };
  }, [left, right]);

  return (
    <div className="page-frame relative">
      {/* Replaceable botanical branch ornament in top-left margin */}
      <EditorialOrnament
        slot="compare-header-margin"
        className="hidden xl:block absolute left-0 top-0 w-44 opacity-30 z-0"
      />

      {/* 2-Column Laboratory Layout (matches 07_Compare.png) */}
      <div className="relative z-10 grid grid-cols-1 gap-6 lg:grid-cols-[17.5rem_minmax(0,1fr)] items-start">
        {/* Left Control Rail */}
        <aside className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-5 relative z-30 !overflow-visible">
          <div>
            <span className="eyebrow-label">Comparative Biology Laboratory</span>
            <h1 className="page-title mt-1 !text-3xl">Species Compare</h1>
            <p className="mt-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
              Analyze and contrast verified traits, measurements, distribution, and shared taxonomy side-by-side.
            </p>
          </div>

          <div className="space-y-3 border-t border-[var(--border-hairline)] pt-4">
            <CompareSpeciesSelect
              label="Species A"
              selectedId={leftId}
              selectedAnimal={leftAnimal}
              onSelect={handleSelectLeft}
            />
            <CompareSpeciesSelect
              label="Species B"
              selectedId={rightId}
              selectedAnimal={rightAnimal}
              onSelect={handleSelectRight}
            />

            <button
              type="button"
              onClick={handleSwap}
              className="ghost-button !rounded-lg !min-h-9 w-full text-xs"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" /> Swap species
            </button>
          </div>

          {left.id === right.id && (
            <div className="warning-banner text-xs">
              Same species selected on both sides — pick another record to compare differences.
            </div>
          )}
        </aside>

        {/* Right Showcase Stage + Trait Ledger + Shared Ancestry + Scale */}
        <div className="space-y-5 min-w-0">
          {/* Side-by-Side Specimen Portraits */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {[
              { animal: left, accent: "border-l-[var(--accent-eucalyptus-deep)]" },
              { animal: right, accent: "border-l-[var(--accent-primary)]" },
            ].map(({ animal, accent }, idx) => (
              <Link
                key={`${animal.id}-${idx}`}
                to={`/species/${animal.id}`}
                className="group overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--accent-primary)] transition"
              >
                <div className={`border-l-4 ${accent} px-4 py-3 flex items-baseline justify-between gap-2`}>
                  <div className="min-w-0">
                    <h2 className="truncate text-xl font-extrabold tracking-[-0.02em] text-[var(--ink-primary)] group-hover:text-[var(--accent-primary)] transition">
                      {nameOf(animal)}
                    </h2>
                    <p className="truncate text-xs scientific-name text-[var(--ink-muted)]">
                      {animal.scientificName}
                    </p>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" />
                </div>
                <div className="aspect-[16/10] w-full overflow-hidden bg-[var(--bg-surface-muted)]">
                  <SpeciesImage
                    animal={animal}
                    className="h-full w-full"
                    fitClassName="h-full w-full object-cover group-hover:scale-[1.03] transition duration-500"
                  />
                </div>
              </Link>
            ))}
          </div>

          {/* Verified Comparative Trait Ledger */}
          <CompareTable left={left} right={right} />

          {/* Verified Relative Scale + Shared Ancestry Strip */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Verified Relative Scale (strictly honest when missing) */}
            <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
              <h3 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.14em] text-[var(--ink-primary)]">
                <Ruler className="h-4 w-4 text-[var(--accent-primary)]" /> Relative Length Comparison
              </h3>
              {comparableLength ? (
                <div className="mt-4 space-y-3 text-xs">
                  <div>
                    <div className="flex justify-between font-semibold text-[var(--ink-primary)] mb-1">
                      <span>{nameOf(left)}</span>
                      <span className="tabular-nums">{comparableLength.leftCm} cm</span>
                    </div>
                    <div className="h-3 w-full rounded-full bg-[var(--bg-surface-muted)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--accent-eucalyptus-deep)] transition-all duration-300"
                        style={{ width: `${comparableLength.leftPct}%` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between font-semibold text-[var(--ink-primary)] mb-1">
                      <span>{nameOf(right)}</span>
                      <span className="tabular-nums">{comparableLength.rightCm} cm</span>
                    </div>
                    <div className="h-3 w-full rounded-full bg-[var(--bg-surface-muted)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--accent-primary)] transition-all duration-300"
                        style={{ width: `${comparableLength.rightPct}%` }}
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <p className="mt-3 text-xs leading-relaxed text-[var(--ink-muted)]">
                  Comparable verified body-length metrics are not available for one or both selected species. Unknown dimensions are intentionally not estimated.
                </p>
              )}
            </section>

            {/* Shared Taxonomic Ancestry */}
            <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
              <h3 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.14em] text-[var(--ink-primary)]">
                <GitBranch className="h-4 w-4 text-[var(--accent-primary)]" /> Shared Taxonomy
              </h3>
              {sharedAncestry ? (
                <div className="mt-3.5">
                  <div className="flex items-center gap-3 text-xs">
                    <span className="rounded-full border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-1 font-bold text-[var(--ink-primary)]">
                      {sharedAncestry.rank}: {sharedAncestry.value}
                    </span>
                    <div className="h-px flex-1 bg-[var(--border-strong)]" />
                    <div className="flex flex-col gap-1.5 border-l-2 border-[var(--accent-primary)] pl-3">
                      <span className="font-bold text-[var(--ink-primary)]">{nameOf(left)}</span>
                      <span className="font-bold text-[var(--ink-primary)]">{nameOf(right)}</span>
                    </div>
                  </div>
                  <p className="mt-3 text-xs text-[var(--ink-muted)]">
                    Both taxa share the taxonomic rank <strong>{sharedAncestry.rank} {sharedAncestry.value}</strong> in the current catalog backbone.
                  </p>
                </div>
              ) : (
                <p className="mt-3 text-xs text-[var(--ink-muted)]">
                  No shared taxonomic rank found below the root domain in the available classification metadata.
                </p>
              )}
            </section>
          </div>

          {/* Optional AI Naturalist Comparative Synthesis */}
          {settings.aiEnabled && (
            <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="eyebrow-label">AI Naturalist Analysis</span>
                  <h3 className="text-base font-extrabold text-[var(--ink-primary)]">
                    Comparative Synthesis
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => void handleGenerateSummary()}
                  disabled={loading}
                  className="primary-button !rounded-lg !min-h-9 text-xs"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {loading ? "Synthesizing..." : summary ? "Regenerate synthesis" : "Generate synthesis"}
                </button>
              </div>
              {error && <p className="mt-3 text-xs text-[var(--accent-primary)]">{error}</p>}
              {summary && (
                <div
                  className="prose prose-sm mt-4 max-w-none border-t border-[var(--border-hairline)] pt-4 text-sm leading-7 text-[var(--ink-secondary)]"
                  dangerouslySetInnerHTML={{ __html: marked.parse(summary) as string }}
                />
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
