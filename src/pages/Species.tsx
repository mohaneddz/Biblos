import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ChevronLeft, ChevronRight, Copy, LayoutGrid, List, Loader2, Search, SlidersHorizontal, X } from "lucide-react";
import { AnimalCard } from "../components/AnimalCard";
import { optionIcon } from "../components/optionIcons";
import { Select } from "../components/Select";
import { LineageFrame } from "../components/living/LineageFrame";
import { SpeciesImage } from "../components/SpeciesImage";
import {
  FilterRail,
  LIFESPAN_BUCKETS,
  SIZE_BUCKETS,
  SPEED_BUCKETS,
  WEIGHT_BUCKETS,
} from "../components/species/FilterRail";
import { RealmShelf } from "../components/species/RealmShelf";
import { SpecimenInspector } from "../components/species/SpecimenInspector";
import { activityPatterns } from "../data/discovery";
import { GEOLOGICAL_PERIODS } from "../data/geologicalPeriods";
import { realmById } from "../data/realms";
import { animals } from "../data/animals";
import {
  getAllCachedSpecies,
  getBookmarkedSpecies,
  getHiddenSpecies,
} from "../services/cache";
import {
  getSpeciesFilterCounts,
  lookupSpeciesAndStore,
  previewAnimalFromHit,
  searchSpeciesLocal,
  type SpeciesFilterCounts,
  type SpeciesSearchHit,
} from "../services/speciesStore";
import type { Animal, Continent } from "../types/animal";
import type { LocalSearchFilters } from "../types/speciesStore";
import { reportError } from "../services/errorReporter";
import { toastService } from "../services/toastService";
import { assetUrl } from "../services/assetPackLoader";
import { binomialOf, displayNameOf, lineageShapeOf } from "../utils/lineage";

const PAGE_SIZE = 36;
const SORTS = [
  { value: "relevance", label: "Best known" },
  { value: "largest", label: "Largest" },
  { value: "heaviest", label: "Heaviest" },
  { value: "longest-lived", label: "Longest-lived" },
  { value: "fastest", label: "Fastest" },
  { value: "name-asc", label: "Name" },
  { value: "class", label: "Class" },
].map((sort) => ({ ...sort, icon: optionIcon(sort.value) }));

export default function Species() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [storageVersion, setStorageVersion] = useState(0);
  const [queryDraft, setQueryDraft] = useState(searchParams.get("q") ?? "");
  const [indexedHits, setIndexedHits] = useState<SpeciesSearchHit[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [totalIndexedCount, setTotalIndexedCount] = useState(0);
  const [refreshToken, setRefreshToken] = useState(0);
  const [viewLayout, setViewLayout] = useState<"grid" | "list">("grid");
  const [sortMode, setSortMode] = useState<
    "relevance" | "name-asc" | "class" | "largest" | "heaviest" | "longest-lived" | "fastest"
  >("relevance");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filterCounts, setFilterCounts] = useState<SpeciesFilterCounts | null>(null);
  const requestSeqRef = useRef(0);

  useEffect(() => {
    const handler = () => setStorageVersion((v) => v + 1);
    window.addEventListener("biblos-cache-updated", handler);
    return () => window.removeEventListener("biblos-cache-updated", handler);
  }, []);

  const bookmarks = useMemo(() => new Set(getBookmarkedSpecies()), [storageVersion]);
  const hiddenSet = useMemo(() => new Set(getHiddenSpecies()), [storageVersion]);

  const filters = useMemo(
    () => ({
      realm: searchParams.get("realm") ?? (searchParams.get("kingdom") ? "All" : "Animals"),
      query: searchParams.get("q") ?? "",
      className: searchParams.get("class") ?? "",
      kingdom: searchParams.get("kingdom") ?? "",
      phylum: searchParams.get("phylum") ?? "",
      order: searchParams.get("order") ?? "",
      family: searchParams.get("family") ?? "",
      genus: searchParams.get("genus") ?? "",
      species: searchParams.get("species") ?? "",
      taxon: searchParams.get("taxon") ?? "",
      habitat: searchParams.get("habitat") ?? "",
      diet: searchParams.get("diet") ?? "",
      activityPattern: (searchParams.get("activity") ?? "") as
        | ""
        | (typeof activityPatterns)[number],
      conservationStatus: (searchParams.get("status") ?? "") as
        | ""
        | (typeof animals)[number]["conservationStatus"],
      continent: (searchParams.get("continent") ?? "") as Continent | "",
      country: searchParams.get("country") ?? "",
      era: searchParams.get("era") ?? "",
      size: searchParams.get("size") ?? "",
      weight: searchParams.get("weight") ?? "",
      lifespan: searchParams.get("lifespan") ?? "",
      speed: searchParams.get("speed") ?? "",
    }),
    [searchParams],
  );

  const period = GEOLOGICAL_PERIODS.find((entry) => entry.id === filters.era);

  const localFilters: LocalSearchFilters = useMemo(() => {
    const sizeBucket = filters.size ? SIZE_BUCKETS[filters.size as keyof typeof SIZE_BUCKETS] : undefined;
    const weightBucket = filters.weight ? WEIGHT_BUCKETS[filters.weight as keyof typeof WEIGHT_BUCKETS] : undefined;
    const lifespanBucket = filters.lifespan
      ? LIFESPAN_BUCKETS[filters.lifespan as keyof typeof LIFESPAN_BUCKETS]
      : undefined;
    const speedBucket = filters.speed ? SPEED_BUCKETS[filters.speed as keyof typeof SPEED_BUCKETS] : undefined;

    const base: LocalSearchFilters = {
      kingdom: filters.kingdom || undefined,
      phylum: filters.phylum || undefined,
      className: filters.className || undefined,
      order: filters.order || undefined,
      family: filters.family || undefined,
      genus: filters.genus || undefined,
      species: filters.species || undefined,
      taxon: filters.taxon || undefined,
      habitat: filters.habitat || undefined,
      diet: filters.diet || undefined,
      activityPattern: filters.activityPattern || undefined,
      conservationStatus: filters.conservationStatus || undefined,
      continent: filters.continent || undefined,
      country: filters.country || undefined,
      eraTokens: period?.matchTokens,
      minLengthCm: sizeBucket && "minLengthCm" in sizeBucket ? sizeBucket.minLengthCm : undefined,
      maxLengthCm: sizeBucket && "maxLengthCm" in sizeBucket ? sizeBucket.maxLengthCm : undefined,
      minWeightKg: weightBucket && "minWeightKg" in weightBucket ? weightBucket.minWeightKg : undefined,
      maxWeightKg: weightBucket && "maxWeightKg" in weightBucket ? weightBucket.maxWeightKg : undefined,
      minLifespanYears:
        lifespanBucket && "minLifespanYears" in lifespanBucket ? lifespanBucket.minLifespanYears : undefined,
      maxLifespanYears:
        lifespanBucket && "maxLifespanYears" in lifespanBucket ? lifespanBucket.maxLifespanYears : undefined,
      minSpeedKmh: speedBucket ? speedBucket.minSpeedKmh : undefined,
      sortBy: sortMode,
    };
    if (filters.realm === "Prehistoric") {
      base.extinctOnly = true;
    } else if (filters.realm === "DeepSea") {
      base.deepSeaOnly = true;
    } else if (filters.realm && filters.realm !== "All") {
      base.realm = filters.realm;
    }
    return base;
  }, [filters, period, sortMode]);

  useEffect(() => {
    setQueryDraft(filters.query);
  }, [filters.query]);

  useEffect(() => {
    setPage(1);
  }, [filters]);

  // Debounce search query into URL
  useEffect(() => {
    if (queryDraft === filters.query) return;
    const timer = window.setTimeout(() => {
      updateParam("q", queryDraft.trim());
    }, 150);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryDraft]);

  const cachedById = useMemo(() => {
    const map = new Map<string, Animal>();
    for (const animal of getAllCachedSpecies()) {
      map.set(animal.id, animal);
    }
    return map;
  }, [storageVersion]);

  useEffect(() => {
    let active = true;
    void getSpeciesFilterCounts(filters.realm).then((counts) => {
      if (active && counts) {
        setFilterCounts(counts);
      }
    });
    return () => {
      active = false;
    };
  }, [filters.realm, refreshToken]);

  useEffect(() => {
    const seq = ++requestSeqRef.current;
    setSearchLoading(true);
    const offset = (page - 1) * PAGE_SIZE;

    void searchSpeciesLocal(filters.query, PAGE_SIZE, offset, localFilters)
      .then((response) => {
        if (seq !== requestSeqRef.current) return;
        setIndexedHits(response.hits);
        setTotalIndexedCount(response.total_count ?? response.hits.length);
      })
      .finally(() => {
        if (seq === requestSeqRef.current) {
          setSearchLoading(false);
        }
      });
  }, [filters.query, localFilters, page, refreshToken]);

  const visibleResults = useMemo(() => {
    const out: Animal[] = [];
    for (const hit of indexedHits) {
      if (hiddenSet.has(hit.id)) continue;
      const preview = previewAnimalFromHit(hit);
      const cached = cachedById.get(hit.id);
      if (cached) {
        out.push({
          ...cached,
          diet: preview.diet !== "Unknown" ? preview.diet : cached.diet,
          conservationStatus:
            preview.conservationStatus !== "Unknown" ? preview.conservationStatus : cached.conservationStatus,
          weightKg: cached.weightKg ?? preview.weightKg,
          averageLifespanYears: cached.averageLifespanYears ?? preview.averageLifespanYears,
          topSpeedKmh: cached.topSpeedKmh ?? preview.topSpeedKmh,
          size: {
            lengthCm: cached.size?.lengthCm ?? preview.size.lengthCm,
            heightCm: cached.size?.heightCm ?? preview.size.heightCm,
            wingspanCm: cached.size?.wingspanCm ?? preview.size.wingspanCm,
          },
          heroImage: cached.heroImage || preview.heroImage,
          images: cached.images.length > 0 ? cached.images : preview.images,
          geologicalEra: cached.geologicalEra || preview.geologicalEra,
          depthZone: cached.depthZone || preview.depthZone,
          isExtinct: cached.isExtinct ?? preview.isExtinct,
        });
      } else {
        out.push(preview);
      }
    }
    if (sortMode === "name-asc") {
      out.sort((a, b) => displayNameOf(a).localeCompare(displayNameOf(b)));
    } else if (sortMode === "class") {
      out.sort((a, b) =>
        (a.classification.className || "").localeCompare(b.classification.className || ""),
      );
    }
    return out;
  }, [indexedHits, hiddenSet, cachedById, sortMode]);

  const selectedAnimal = useMemo(() => {
    if (visibleResults.length === 0) return null;
    if (selectedId) {
      const match = visibleResults.find((a) => a.id === selectedId);
      if (match) return match;
    }
    return visibleResults[0];
  }, [visibleResults, selectedId]);

  function updateParam(key: string, value: string) {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (value) {
        next.set(key, value);
      } else {
        next.delete(key);
      }
      return next;
    });
  }

  function switchRealm(realmId: string) {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set("realm", realmId);
      next.delete("kingdom");
      next.delete("class");
      next.delete("era");
      return next;
    });
  }

  function resetAllFilters() {
    setQueryDraft("");
    setSearchParams({ realm: "Animals" });
  }

  async function handleOnlineLookup() {
    const q = queryDraft.trim();
    if (!q || lookupLoading) return;
    setLookupLoading(true);
    try {
      const res = await lookupSpeciesAndStore(q, PAGE_SIZE);
      if (res.hits.length > 0) {
        toastService.success(`Indexed ${res.hits.length} online matches for "${q}"`);
        setRefreshToken((t) => t + 1);
      } else {
        toastService.info(`No new online matches found for "${q}"`);
      }
    } catch (error) {
      reportError(`Online lookup failed for "${q}"`, error);
    } finally {
      setLookupLoading(false);
    }
  }

  function handleCopyPageJson() {
    navigator.clipboard
      .writeText(JSON.stringify(visibleResults, null, 2))
      .then(() => toastService.success(`Copied ${visibleResults.length} records as JSON`))
      .catch((err) => reportError("Failed to copy page results", err));
  }

  const totalPages = Math.max(1, Math.ceil(totalIndexedCount / PAGE_SIZE));
  const activeFilterChips = [
    period ? { key: "era", label: period.name } : null,
    filters.className ? { key: "class", label: `${filters.className}` } : null,
    filters.kingdom ? { key: "kingdom", label: `${filters.kingdom}` } : null,
    filters.phylum ? { key: "phylum", label: `${filters.phylum}` } : null,
    filters.order ? { key: "order", label: `${filters.order}` } : null,
    filters.family ? { key: "family", label: `${filters.family}` } : null,
    filters.conservationStatus ? { key: "status", label: `${filters.conservationStatus}` } : null,
    filters.habitat ? { key: "habitat", label: `${filters.habitat}` } : null,
    filters.diet ? { key: "diet", label: `${filters.diet}` } : null,
    filters.continent ? { key: "continent", label: `${filters.continent}` } : null,
    filters.country ? { key: "country", label: `${filters.country} (priority)` } : null,
    filters.activityPattern ? { key: "activity", label: `${filters.activityPattern}` } : null,
    filters.size && filters.size in SIZE_BUCKETS
      ? { key: "size", label: SIZE_BUCKETS[filters.size as keyof typeof SIZE_BUCKETS].label }
      : null,
    filters.weight && filters.weight in WEIGHT_BUCKETS
      ? { key: "weight", label: WEIGHT_BUCKETS[filters.weight as keyof typeof WEIGHT_BUCKETS].label }
      : null,
    filters.lifespan && filters.lifespan in LIFESPAN_BUCKETS
      ? { key: "lifespan", label: LIFESPAN_BUCKETS[filters.lifespan as keyof typeof LIFESPAN_BUCKETS].label }
      : null,
    filters.speed && filters.speed in SPEED_BUCKETS
      ? { key: "speed", label: SPEED_BUCKETS[filters.speed as keyof typeof SPEED_BUCKETS].label }
      : null,
  ].filter((c): c is { key: string; label: string } => Boolean(c));

  const realm = realmById(filters.realm);
  const goToPage = (next: number) => {
    setPage(next);
    document.querySelector(".content-shell")?.scrollTo({ top: 0 });
  };

  return (
    <div>
      <RealmShelf realmId={filters.realm} onSelect={switchRealm}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
          <form
            role="search"
            className="flex min-w-[16rem] flex-1 items-center gap-2.5 border-b border-[#F2F0E6]/35 pb-1.5 focus-within:border-[#F2F0E6]"
            onSubmit={(event) => {
              event.preventDefault();
              void handleOnlineLookup();
            }}
          >
            <Search className="h-4 w-4 shrink-0 opacity-70" />
            <input
              value={queryDraft}
              onChange={(event) => setQueryDraft(event.target.value)}
              aria-label="Search the catalogue"
              placeholder={`Search ${realm.id === "All" ? "all life" : realm.label.toLowerCase()} by common or Latin name`}
              spellCheck={false}
              className="min-w-0 flex-1 bg-transparent text-[0.95rem] text-white placeholder:text-[#F2F0E6]/60"
            />
            {queryDraft && (
              <button type="button" onClick={() => setQueryDraft("")} aria-label="Clear search" className="cursor-pointer opacity-70 hover:opacity-100">
                <X className="h-4 w-4" />
              </button>
            )}
            {queryDraft.trim() && (
              <button
                type="submit"
                disabled={lookupLoading}
                title="Look this name up in GBIF and iNaturalist"
                className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap text-[0.86rem] font-semibold disabled:opacity-60"
                style={{ color: realm.accent }}
              >
                {lookupLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Look up online
              </button>
            )}
          </form>

          <button
            type="button"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen((open) => !open)}
            className="flex cursor-pointer items-center gap-2 text-[0.86rem] font-semibold lg:hidden"
          >
            <SlidersHorizontal className="h-4 w-4" /> Filters{activeFilterChips.length > 0 && ` (${activeFilterChips.length})`}
          </button>
          <label className="flex items-center gap-2 text-[0.86rem]">
            <span className="text-[#F2F0E6]/65">Sort</span>
            <Select variant="ground" aria-label="Sort" value={sortMode} options={SORTS} onChange={(value) => setSortMode(value as typeof sortMode)} />
          </label>
          <div className="flex items-center" role="group" aria-label="Layout">
            {(
              [
                ["grid", "Plates", LayoutGrid],
                ["list", "List", List],
              ] as const
            ).map(([layout, label, Icon]) => (
              <button
                key={layout}
                type="button"
                aria-pressed={viewLayout === layout}
                aria-label={label}
                title={label}
                onClick={() => setViewLayout(layout)}
                className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-full transition ${viewLayout === layout ? "" : "opacity-50 hover:opacity-100"}`}
                style={viewLayout === layout ? { color: realm.accent } : undefined}
              >
                <Icon className="h-[1.1rem] w-[1.1rem]" />
              </button>
            ))}
            <button
              type="button"
              onClick={handleCopyPageJson}
              aria-label="Copy this page as JSON"
              title="Copy this page as JSON"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full opacity-50 transition hover:opacity-100"
            >
              <Copy className="h-4 w-4" />
            </button>
          </div>
        </div>
      </RealmShelf>

      <div className="grid items-start gap-x-10 px-6 pb-16 pt-7 sm:px-10 lg:grid-cols-[14rem_minmax(0,1fr)] lg:px-14 xl:grid-cols-[14rem_minmax(0,1fr)_17.5rem] 2xl:gap-x-14 2xl:grid-cols-[14.5rem_minmax(0,1fr)_20rem]">
        <aside
          aria-label="Filters"
          className={`${filtersOpen ? "mb-8 block" : "hidden"} no-scrollbar lg:sticky lg:top-20 lg:block lg:max-h-[calc(100vh-9.5rem)] lg:overflow-y-auto`}
        >
          <FilterRail
            showClasses={filters.realm === "Animals" || filters.realm === "All"}
            counts={filterCounts}
            onChange={updateParam}
            values={{
              class: filters.className,
              status: filters.conservationStatus,
              continent: filters.continent,
              habitat: filters.habitat,
              diet: filters.diet,
              activity: filters.activityPattern,
              size: filters.size,
              weight: filters.weight,
              lifespan: filters.lifespan,
              speed: filters.speed,
            }}
          />
        </aside>

        <div className="min-w-0">
          <div className="mb-6 flex min-h-8 flex-wrap items-center gap-x-4 gap-y-2 text-[0.88rem]">
            <span role="status" className="text-[var(--ink-secondary)] tabular-nums">
              {searchLoading ? "Searching" : `${totalIndexedCount.toLocaleString()} species`}
            </span>
            {activeFilterChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={() => updateParam(chip.key, "")}
                aria-label={`Remove filter ${chip.label}`}
                className="group inline-flex cursor-pointer items-center gap-1 font-semibold text-[var(--accent-primary)]"
              >
                {chip.label}
                <X className="h-3.5 w-3.5 opacity-60 group-hover:opacity-100" />
              </button>
            ))}
            {activeFilterChips.length > 1 && (
              <button type="button" onClick={resetAllFilters} className="cursor-pointer text-[var(--ink-muted)] underline underline-offset-4 hover:text-[var(--ink-primary)]">
                Clear all
              </button>
            )}
          </div>

          {visibleResults.length === 0 && !searchLoading ? (
            <div className="flex flex-col items-center py-14 text-center">
              <img src={assetUrl("engraving/seed_pod")} alt="" className="engraving-ink h-44" />
              <h2 className="section-heading mt-6">Nothing has sprouted here</h2>
              <p className="mt-3 max-w-[28rem] text-[0.95rem] leading-relaxed text-[var(--ink-secondary)]">
                No local record matches. Loosen a filter, or look the name up in GBIF and iNaturalist.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                {queryDraft.trim() && (
                  <button type="button" onClick={() => void handleOnlineLookup()} disabled={lookupLoading} className="primary-button">
                    Look up “{queryDraft.trim()}”
                  </button>
                )}
                <button type="button" onClick={resetAllFilters} className="ghost-button">
                  Clear filters
                </button>
              </div>
            </div>
          ) : viewLayout === "grid" ? (
            <div className="specimen-grid">
              {visibleResults.map((animal) => (
                <AnimalCard
                  key={animal.id}
                  animal={animal}
                  compact
                  selected={selectedAnimal?.id === animal.id}
                  onSelect={(item) => setSelectedId(item.id)}
                />
              ))}
            </div>
          ) : (
            <ul>
              {visibleResults.map((animal) => {
                const selected = selectedAnimal?.id === animal.id;
                return (
                  <li key={animal.id} className="border-b border-[var(--border-hairline)]">
                    <button
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setSelectedId(animal.id)}
                      onDoubleClick={() => navigate(`/species/${animal.id}`)}
                      className={`group grid w-full cursor-pointer grid-cols-[4rem_minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)] items-center gap-4 py-2 text-left ${selected ? "is-selected" : ""}`}
                    >
                      <LineageFrame shape={lineageShapeOf(animal)} className="h-12 w-16">
                        <SpeciesImage animal={animal} className="h-full w-full" fitClassName="h-full w-full object-cover" />
                      </LineageFrame>
                      <span className="min-w-0 pl-2">
                        <span className={`block truncate font-display text-[1.05rem] font-medium group-hover:text-[var(--accent-primary)] ${selected ? "text-[var(--accent-primary)]" : ""}`}>
                          {displayNameOf(animal)}
                        </span>
                        <span className="scientific-name block truncate text-[0.84rem] text-[var(--ink-muted)]">{binomialOf(animal)}</span>
                      </span>
                      <span className="truncate text-[0.86rem] text-[var(--ink-secondary)]">{animal.classification.family}</span>
                      <span className="truncate text-[0.86rem] text-[var(--ink-secondary)]">{animal.conservationStatus}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {totalPages > 1 && (
            <nav aria-label="Pages" className="mt-12 flex items-center justify-center gap-5 text-[0.9rem]">
              <button type="button" disabled={page <= 1} onClick={() => goToPage(page - 1)} className="ghost-button">
                <ChevronLeft className="h-4 w-4" /> Previous
              </button>
              <span className="tabular-nums text-[var(--ink-secondary)]">
                {page} of {totalPages.toLocaleString()}
              </span>
              <button type="button" disabled={page >= totalPages} onClick={() => goToPage(page + 1)} className="ghost-button">
                Next <ChevronRight className="h-4 w-4" />
              </button>
            </nav>
          )}
        </div>

        {selectedAnimal && (
          <aside aria-label="Selected species" className="no-scrollbar sticky top-20 hidden max-h-[calc(100vh-9.5rem)] overflow-y-auto pb-4 pl-2 pt-1 xl:block">
            <SpecimenInspector animal={selectedAnimal} bookmarked={bookmarks.has(selectedAnimal.id)} />
          </aside>
        )}
      </div>
    </div>
  );
}
