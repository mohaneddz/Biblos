import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AnimalCard } from "../components/AnimalCard";
import { SearchBar } from "../components/SearchBar";
import { activityPatterns, continents } from "../data/discovery";
import { animals } from "../data/animals";
import { flattenTree, treeOfLife } from "../data/treeOfLife";
import {
  getBookmarkedSpecies,
  getFavorites,
  getAllCachedSpecies,
  getHiddenSpecies,
} from "../services/cache";
import {
  lookupSpeciesAndStore,
  previewAnimalFromHit,
  searchSpeciesLocal,
  type SpeciesSearchHit,
} from "../services/speciesStore";
import type { Animal, Continent } from "../types/animal";
import type { LocalSearchFilters } from "../types/speciesStore";
import { RefreshIcon, CopyIcon } from "../components/icons";
import { reportError } from "../services/errorReporter";
import { toastService } from "../services/toastService";
import { PageHeader } from "../components/PageHeader";

const PAGE_SIZE = 36;

const REALM_TABS = [
  { id: "Animals", label: "Animals" },
  { id: "Plants", label: "Plants" },
  { id: "Fungi", label: "Fungi" },
  { id: "DeepSea", label: "Deep Sea" },
  { id: "Prehistoric", label: "Prehistoric" },
  { id: "Microcosmos", label: "Microcosmos" },
  { id: "All", label: "All Life" },
] as const;

function unique<T>(items: T[]) {
  return [...new Set(items)].sort();
}

export default function Species() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [storageVersion, setStorageVersion] = useState(0);
  const [queryDraft, setQueryDraft] = useState(searchParams.get("q") ?? "");
  const [indexedHits, setIndexedHits] = useState<SpeciesSearchHit[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [totalIndexedCount, setTotalIndexedCount] = useState(0);
  const [refreshToken, setRefreshToken] = useState(0);
  const requestSeqRef = useRef(0);

  const favorites = useMemo(() => getFavorites(), [storageVersion]);
  const bookmarks = useMemo(() => getBookmarkedSpecies(), [storageVersion]);
  const hiddenSet = useMemo(() => new Set(getHiddenSpecies()), [storageVersion]);

  // Memoize filters from URL searchParams so identity is stable across renders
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
    }),
    [searchParams],
  );

  const localFilters: LocalSearchFilters = useMemo(() => {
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
    };
    if (filters.realm === "Prehistoric") {
      base.extinctOnly = true;
    } else if (filters.realm === "DeepSea") {
      base.deepSeaOnly = true;
    } else if (filters.realm && filters.realm !== "All") {
      base.realm = filters.realm;
    }
    return base;
  }, [filters]);

  useEffect(() => {
    setQueryDraft(filters.query);
  }, [filters.query]);

  // Reset to page 1 when query or any filter changes
  useEffect(() => {
    setPage(1);
  }, [filters]);

  // Fast lookup map of locally hydrated profiles (used only to enrich a hit's
  // card metadata without changing backend rank order)
  const cachedById = useMemo(() => {
    const map = new Map<string, Animal>();
    for (const animal of getAllCachedSpecies()) {
      map.set(animal.id, animal);
    }
    return map;
  }, [storageVersion]);

  // Local-only, server-side filtered, paged SQLite search.
  // Ranked deterministically by match tier + global popularity; never reordered
  // by background online calls while typing.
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
          // Always preserve the checked DB image if cached entry lacks one
          heroImage: cached.heroImage || preview.heroImage,
          images: cached.images.length > 0 ? cached.images : preview.images,
        });
      } else {
        out.push(preview);
      }
    }
    return out;
  }, [indexedHits, hiddenSet, cachedById]);

  const effectiveQuery = queryDraft.trim() || filters.query.trim();
  const typingAhead = queryDraft !== filters.query;
  const useIndexedSearch = filters.query.trim().length > 0;
  const hasActiveFilters = Object.values(filters).some(Boolean);

  const visibleFavoritesCount = useMemo(
    () => visibleResults.filter((animal) => favorites.includes(animal.id)).length,
    [visibleResults, favorites],
  );

  const visibleBookmarksCount = useMemo(
    () => visibleResults.filter((animal) => bookmarks.includes(animal.id)).length,
    [visibleResults, bookmarks],
  );

  const classes = useMemo(
    () =>
      unique(
        [
          "Mammalia",
          "Aves",
          "Reptilia",
          "Squamata",
          "Testudines",
          "Crocodylia",
          "Amphibia",
          "Actinopterygii",
          "Elasmobranchii",
          "Holocephali",
          "Sarcopterygii",
          "Insecta",
          "Arachnida",
          "Malacostraca",
          "Gastropoda",
          "Cephalopoda",
          "Bivalvia",
          "Anthozoa",
          "Hydrozoa",
          "Scyphozoa",
          "Asteroidea",
          "Echinoidea",
          "Placodermi",
          "Synapsida",
          "Trilobita",
          ...flattenTree(treeOfLife)
            .filter((node) => node.rank === "Class" && node.scope?.kingdom !== "Plantae" && node.scope?.kingdom !== "Fungi")
            .map((node) => node.scope?.className ?? node.label),
        ].filter(Boolean),
      ),
    [],
  );

  const habitats = useMemo(
    () =>
      unique([
        "Savannah",
        "Tropical Rainforest",
        "Ocean",
        "Desert",
        "Forest",
        "Wetlands",
        "Grassland",
        "Arctic & Tundra",
        "Mountains",
        "Coral Reef",
        "Coastal",
        "Freshwater",
      ]),
    [],
  );

  const diets = useMemo(
    () =>
      unique([
        "Carnivore",
        "Herbivore",
        "Omnivore",
        "Insectivore",
        "Piscivore",
        "Frugivore",
        "Filter Feeder",
        "Detritivore",
        "Photosynthetic",
        "Saprotrophic",
      ]),
    [],
  );

  const statuses = useMemo(
    () =>
      unique([
        "Least Concern",
        "Near Threatened",
        "Vulnerable",
        "Endangered",
        "Critically Endangered",
        "Extinct",
      ]),
    [],
  );

  function setFilter(key: string, value: string) {
    const next = new URLSearchParams(searchParams);
    if (value) {
      next.set(key, value);
    } else {
      next.delete(key);
    }
    setSearchParams(next);
  }

  function clearFilters() {
    setQueryDraft("");
    setSearchParams(new URLSearchParams());
  }

  function bumpStorage() {
    setStorageVersion((value) => value + 1);
  }

  const handleCopyResults = () => {
    const jsonStr = JSON.stringify(visibleResults, null, 2);
    navigator.clipboard
      .writeText(jsonStr)
      .then(() => {
        toastService.success(`Copied ${visibleResults.length} species as JSON`);
      })
      .catch((err) => {
        console.error("Failed to copy results", err);
        reportError("Failed to copy search results", err);
      });
  };

  // Explicit online lookup: only runs when the user clicks the Lookup button.
  async function runLookup() {
    const query = queryDraft.trim() || filters.query.trim();
    if (!query) return;

    if (query !== filters.query.trim()) {
      const next = new URLSearchParams(searchParams);
      next.set("q", query);
      setSearchParams(next);
    }

    setLookupLoading(true);
    try {
      const response = await lookupSpeciesAndStore(query, 36);
      if (response.hits.length === 0) {
        reportError(`No online matches found for "${query}". Try a scientific name.`);
      } else {
        toastService.success(`Synced ${response.hits.length} online match(es) into local index`);
        setRefreshToken((n) => n + 1);
      }
    } catch (error) {
      reportError(`Failed to look up "${query}". Check connectivity.`, error);
    } finally {
      setLookupLoading(false);
    }
  }

  // Smooth debounce for typing into the local index
  useEffect(() => {
    if (queryDraft === filters.query) return;

    const timer = window.setTimeout(() => {
      setFilter("q", queryDraft);
    }, 140);

    return () => {
      window.clearTimeout(timer);
    };
  }, [filters.query, queryDraft]);

  useEffect(() => {
    const handler = () => bumpStorage();
    window.addEventListener("biblos-cache-updated", handler);
    return () => window.removeEventListener("biblos-cache-updated", handler);
  }, []);

  const totalPages = Math.max(1, Math.ceil(totalIndexedCount / PAGE_SIZE));

  return (
    <div className="page-frame">
      <PageHeader
        title="Species Directory"
        description="Search the local Book of Life across Animals, Plants, Fungi, Deep Sea, Prehistoric, and Microcosmos. Online GBIF lookup runs only when requested."
        storageKey="species"
      />

      <section className="page-card rounded-[1.75rem] p-6 mt-4">
        <div className="flex flex-wrap items-center gap-2 pb-4 mb-4 border-b border-white/8">
          {REALM_TABS.map((tab) => {
            const active = filters.realm === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  const next = new URLSearchParams(searchParams);
                  if (tab.id === "Animals") {
                    next.delete("realm");
                  } else {
                    next.set("realm", tab.id);
                  }
                  next.delete("kingdom");
                  next.delete("class");
                  setSearchParams(next);
                }}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                  active
                    ? "border-app-accent/70 bg-app-accent/15 text-app-accent shadow-[0_0_12px_rgba(221,191,135,0.16)]"
                    : "border-white/8 bg-white/[0.02] text-app-muted hover:border-white/20 hover:text-app-text"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="tag-chip">
              {hasActiveFilters
                ? `${totalIndexedCount.toLocaleString()} matches`
                : `${totalIndexedCount.toLocaleString()} indexed animals`}
            </span>
            {visibleFavoritesCount > 0 ? (
              <span className="tag-chip">{visibleFavoritesCount} favorites</span>
            ) : null}
            {visibleBookmarksCount > 0 ? (
              <span className="tag-chip">{visibleBookmarksCount} bookmarks</span>
            ) : null}

            <div className="flex items-center gap-1.5 ml-2 border-l border-white/10 pl-3">
              <button
                type="button"
                onClick={clearFilters}
                className="ghost-button p-2 rounded-xl min-h-0 text-app-muted hover:text-app-accent hover:border-app-accent/30 transition cursor-pointer"
                title="Reset filters"
              >
                <RefreshIcon className="h-4.5 w-4.5" />
              </button>
            </div>
          </div>
        </div>

        <div className="mt-5">
          <SearchBar
            value={queryDraft}
            onChange={setQueryDraft}
            onLookup={runLookup}
            lookupDisabled={lookupLoading || effectiveQuery.length === 0}
            busy={searchLoading || lookupLoading}
            statusLabel={
              lookupLoading
                ? `Looking up ${effectiveQuery || "species"} online...`
                : searchLoading
                  ? `Searching local index for ${effectiveQuery || "species"}...`
                  : undefined
            }
          />
        </div>

        {[
          ["Kingdom", filters.kingdom],
          ["Phylum", filters.phylum],
          ["Class", filters.className],
          ["Order", filters.order],
          ["Family", filters.family],
          ["Genus", filters.genus],
          ["Species", filters.species],
          ["Taxon", filters.taxon],
        ]
          .filter(([, value]) => value)
          .map(([label, value]) => (
            <div key={label} className="mt-3 flex flex-wrap items-center gap-2">
              <span className="tag-chip text-app-accent border-app-accent/25">
                {label}: {value}
              </span>
            </div>
          ))}

        <div className="mt-5 grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 min-w-0 w-full">
          {[
            { key: "class", label: "Class", current: filters.className, options: classes },
            { key: "habitat", label: "Habitat", current: filters.habitat, options: habitats },
            { key: "diet", label: "Diet", current: filters.diet, options: diets },
            { key: "activity", label: "Activity", current: filters.activityPattern, options: activityPatterns },
            { key: "status", label: "Status", current: filters.conservationStatus, options: statuses },
            { key: "continent", label: "Continent", current: filters.continent, options: continents },
          ].map(({ key, label, current, options }) => {
            const isActive = Boolean(current);
            return (
              <label key={key} className="flex flex-col gap-1.5 text-xs font-medium text-app-muted min-w-0">
                <span className={`truncate transition-colors ${isActive ? "text-app-accent font-semibold" : ""}`}>
                  {label}
                </span>
                <select
                  value={current}
                  onChange={(event) => setFilter(key, event.target.value)}
                  className={`appearance-none w-full min-w-0 rounded-[1rem] border px-3 py-2.5 text-sm truncate focus:outline-none cursor-pointer transition-all duration-200 ${
                    isActive
                      ? "border-app-accent/70 bg-app-accent/10 text-app-accent font-medium shadow-[0_0_12px_rgba(221,191,135,0.18)] focus:border-app-accent ring-1 ring-app-accent/30"
                      : "border-white/8 bg-black/30 text-app-text focus:border-app-accent/40"
                  }`}
                >
                  <option value="" className="bg-stone-900 text-white">
                    All
                  </option>
                  {options.map((option) => (
                    <option key={option} value={option} className="bg-stone-900 text-white">
                      {option}
                    </option>
                  ))}
                </select>
              </label>
            );
          })}
        </div>

        {useIndexedSearch || searchLoading || lookupLoading ? (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {indexedHits.slice(0, 6).map((hit) => (
              <Link key={hit.id} to={`/species/${hit.id}`} className="tag-chip interactive-chip">
                {hit.common_name ?? hit.canonical_name}
              </Link>
            ))}
            {searchLoading ? (
              <span className="loading-chip tag-chip">
                <span className="spinner-dots" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </span>
                <span>Searching local index</span>
              </span>
            ) : null}
            {lookupLoading ? (
              <span className="loading-chip tag-chip">
                <span className="spinner-dots" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </span>
                <span>Looking up online</span>
              </span>
            ) : null}
          </div>
        ) : null}
      </section>

      {searchLoading || lookupLoading ? (
        <div className="relative h-1 w-full bg-white/5 rounded-full overflow-hidden mt-5 mb-3">
          <div className="absolute top-0 bottom-0 bg-[linear-gradient(90deg,var(--app-accent),#7e8364)] rounded-full animate-progress-slide" />
        </div>
      ) : null}

      {visibleResults.length > 0 ? (
        <>
          <section className="page-grid page-grid-3">
            {visibleResults.map((animal) => (
              <AnimalCard key={animal.id} animal={animal} />
            ))}
          </section>

          {totalIndexedCount > PAGE_SIZE && (
            <section className="page-card rounded-[1.5rem] p-4 mt-6 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="text-sm text-app-muted">
                Showing{" "}
                <span className="font-semibold text-white">{(page - 1) * PAGE_SIZE + 1}</span>–
                <span className="font-semibold text-white">
                  {Math.min(page * PAGE_SIZE, totalIndexedCount)}
                </span>{" "}
                of{" "}
                <span className="font-semibold text-app-accent">
                  {totalIndexedCount.toLocaleString()}
                </span>{" "}
                species
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page === 1}
                  onClick={() => {
                    setPage((p) => Math.max(1, p - 1));
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className="ghost-button px-3.5 py-1.5 text-xs disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                >
                  ← Previous
                </button>

                <div className="flex items-center gap-1">
                  {Array.from({ length: Math.min(7, totalPages) }, (_, i) => {
                    let pageNum = i + 1;
                    if (totalPages > 7) {
                      if (page > 4 && page < totalPages - 3) {
                        pageNum = page - 3 + i;
                      } else if (page >= totalPages - 3) {
                        pageNum = totalPages - 6 + i;
                      }
                    }
                    return (
                      <button
                        key={pageNum}
                        type="button"
                        onClick={() => {
                          setPage(pageNum);
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                        className={[
                          "h-8 w-8 rounded-lg text-xs font-medium transition cursor-pointer flex items-center justify-center",
                          page === pageNum
                            ? "bg-app-accent text-white font-bold shadow-md"
                            : "hover:bg-white/10 text-app-muted hover:text-white",
                        ].join(" ")}
                      >
                        {pageNum}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => {
                    setPage((p) => Math.min(totalPages, p + 1));
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className="ghost-button px-3.5 py-1.5 text-xs disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                >
                  Next →
                </button>
              </div>
            </section>
          )}

          <div className="flex justify-center mt-6">
            <button type="button" onClick={handleCopyResults} className="ghost-button">
              <CopyIcon className="h-5 w-5 text-app-accent" />
              <span>Copy Page Results</span>
            </button>
          </div>
        </>
      ) : (
        <section className="flex items-start gap-4 rounded-[1.25rem] border border-white/8 bg-black/15 px-5 py-5 text-app-muted">
          <div className="min-w-0">
            <p className="text-sm font-medium text-app-text">
              {effectiveQuery ? `No local matches for "${effectiveQuery}"` : "No species match these filters"}
            </p>
            <p className="text-sm leading-6 text-app-muted">
              {lookupLoading
                ? "Looking up online now..."
                : typingAhead
                  ? "Updating local results..."
                  : effectiveQuery
                    ? "Click Lookup Online to query GBIF/iNaturalist and save matches to your local database."
                    : "Try clearing one or more filters."}
            </p>
            {effectiveQuery ? (
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  className="tag-chip interactive-chip cursor-pointer"
                  onClick={runLookup}
                  disabled={lookupLoading}
                >
                  {lookupLoading ? "Looking up..." : "Lookup Online"}
                </button>
                <button
                  type="button"
                  className="tag-chip interactive-chip cursor-pointer"
                  onClick={clearFilters}
                >
                  Clear search
                </button>
              </div>
            ) : null}
          </div>
        </section>
      )}
    </div>
  );
}
