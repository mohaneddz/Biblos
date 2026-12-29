import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  Bird,
  Bone,
  Bookmark,
  Bug,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Copy,
  Droplets,
  Fish,
  Flame,
  GitCompare,
  Globe,
  Layers,
  LayoutGrid,
  Leaf,
  List,
  Microscope,
  Moon,
  Mountain,
  PawPrint,
  RotateCcw,
  Search,
  Shell,
  ShieldAlert,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  Sprout,
  Sun,
  Sunrise,
  Trees,
  Turtle,
  Utensils,
  Waves,
  X,
  type LucideIcon,
} from "lucide-react";
import { AnimalCard } from "../components/AnimalCard";
import { SearchBar } from "../components/SearchBar";
import { SpeciesImage } from "../components/SpeciesImage";
import { PageHeader } from "../components/PageHeader";
import { activityPatterns, continents } from "../data/discovery";
import { animals } from "../data/animals";
import {
  getAllCachedSpecies,
  getBookmarkedSpecies,
  getHiddenSpecies,
  toggleBookmark,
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
import { isLatinText } from "../services/gbifService";

const PAGE_SIZE = 36;

const REALM_TABS = [
  { id: "Animals", label: "Animals", Icon: PawPrint },
  { id: "Plants", label: "Plants", Icon: Leaf },
  { id: "Fungi", label: "Fungi", Icon: Sprout },
  { id: "Prehistoric", label: "Prehistoric", Icon: Bone },
  { id: "DeepSea", label: "Deep Sea", Icon: Waves },
  { id: "Microcosmos", label: "Microcosmos", Icon: Microscope },
  { id: "All", label: "All Life", Icon: Globe },
] as const;

const ANIMAL_CLASSES = [
  { name: "Mammalia", Icon: PawPrint },
  { name: "Aves", Icon: Bird },
  { name: "Reptilia", Icon: Turtle },
  { name: "Amphibia", Icon: Droplets },
  { name: "Actinopterygii", Icon: Fish },
  { name: "Chondrichthyes", Icon: Waves },
  { name: "Insecta", Icon: Bug },
  { name: "Arachnida", Icon: Bug },
  { name: "Cephalopoda", Icon: Shell },
] as const;

const IUCN_TIERS = [
  { code: "CR", label: "Critically Endangered" },
  { code: "EN", label: "Endangered" },
  { code: "VU", label: "Vulnerable" },
  { code: "NT", label: "Near Threatened" },
  { code: "LC", label: "Least Concern" },
  { code: "EX", label: "Extinct" },
] as const;

const HABITAT_OPTIONS: Array<{ value: string; Icon: LucideIcon }> = [
  { value: "Rainforest", Icon: Trees },
  { value: "Forest", Icon: Trees },
  { value: "Savannah", Icon: Sun },
  { value: "Grassland", Icon: Sprout },
  { value: "Desert", Icon: Flame },
  { value: "Mountain", Icon: Mountain },
  { value: "Wetland", Icon: Droplets },
  { value: "Ocean", Icon: Waves },
  { value: "Coast", Icon: Waves },
  { value: "Tundra", Icon: Snowflake },
];

const DIET_OPTIONS: Array<{ value: string; Icon: LucideIcon }> = [
  { value: "Carnivore", Icon: Flame },
  { value: "Herbivore", Icon: Leaf },
  { value: "Omnivore", Icon: Utensils },
  { value: "Insectivore", Icon: Bug },
  { value: "Piscivore", Icon: Fish },
  { value: "Filter Feeder", Icon: Waves },
  { value: "Photosynthetic", Icon: Sparkles },
  { value: "Saprotrophic", Icon: Sprout },
];

const ACTIVITY_ICON_MAP: Record<string, LucideIcon> = {
  Diurnal: Sun,
  Nocturnal: Moon,
  Crepuscular: Sunrise,
  Cathemeral: Clock,
};

function formatCompactCount(n: number | undefined): string {
  if (typeof n !== "number") return "";
  if (n >= 10_000) return `${(n / 1000).toFixed(1)}k`;
  if (n >= 1_000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

type IconDropdownOption = {
  value: string;
  label: string;
  Icon: LucideIcon;
};

function IconDropdown({
  value,
  placeholder,
  placeholderIcon: PlaceholderIcon,
  options,
  onChange,
}: {
  value: string;
  placeholder: string;
  placeholderIcon: LucideIcon;
  options: IconDropdownOption[];
  onChange: (next: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  const activeOpt = options.find((o) => o.value === value) ?? null;
  const TriggerIcon = activeOpt ? activeOpt.Icon : PlaceholderIcon;

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs transition cursor-pointer ${
          value
            ? "border-[var(--accent-primary)]/60 bg-[var(--accent-primary-soft)] font-semibold text-[var(--ink-primary)]"
            : "border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--ink-secondary)] hover:border-[var(--ink-primary)]/40"
        }`}
      >
        <span className="inline-flex min-w-0 items-center gap-2">
          <TriggerIcon className={`h-3.5 w-3.5 shrink-0 ${value ? "text-[var(--accent-primary)]" : "text-[var(--ink-muted)]"}`} />
          <span className="truncate">{activeOpt ? activeOpt.label : placeholder}</span>
        </span>
        <ChevronDown className={`h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)] transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="absolute left-0 right-0 top-full z-40 mt-1 max-h-56 overflow-y-auto rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1 shadow-[var(--shadow-panel)]">
          <button
            type="button"
            onClick={() => {
              onChange("");
              setOpen(false);
            }}
            className={`flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs transition cursor-pointer ${
              !value
                ? "bg-[var(--accent-eucalyptus-soft)] font-semibold text-[var(--ink-primary)]"
                : "text-[var(--ink-secondary)] hover:bg-[var(--bg-surface-muted)]"
            }`}
          >
            <span className="inline-flex items-center gap-2 truncate">
              <PlaceholderIcon className="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]" />
              <span className="truncate">{placeholder}</span>
            </span>
            {!value && <Check className="h-3 w-3 shrink-0 text-[var(--accent-primary)]" />}
          </button>

          {options.map((opt) => {
            const isSelected = opt.value === value;
            const OptIcon = opt.Icon;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs transition cursor-pointer ${
                  isSelected
                    ? "bg-[var(--accent-primary-soft)] font-semibold text-[var(--ink-primary)]"
                    : "text-[var(--ink-secondary)] hover:bg-[var(--bg-surface-muted)]"
                }`}
              >
                <span className="inline-flex items-center gap-2 truncate">
                  <OptIcon className={`h-3.5 w-3.5 shrink-0 ${isSelected ? "text-[var(--accent-primary)]" : "text-[var(--ink-muted)]"}`} />
                  <span className="truncate">{opt.label}</span>
                </span>
                {isSelected && <Check className="h-3 w-3 shrink-0 text-[var(--accent-primary)]" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function displayName(animal: Animal) {
  return isLatinText(animal.commonName)
    ? animal.commonName
    : animal.classification?.species || animal.scientificName;
}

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
  const [sortMode, setSortMode] = useState<"relevance" | "name-asc" | "class">("relevance");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [realmsExpanded, setRealmsExpanded] = useState(true);
  const [classesExpanded, setClassesExpanded] = useState(false);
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
      out.sort((a, b) => displayName(a).localeCompare(displayName(b)));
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
      .then(() => toastService.success(`Copied ${visibleResults.length} catalogue records`))
      .catch((err) => reportError("Failed to copy page results", err));
  }

  const totalPages = Math.max(1, Math.ceil(totalIndexedCount / PAGE_SIZE));
  const activeFilterChips = [
    filters.className ? { key: "class", label: `Class: ${filters.className}` } : null,
    filters.kingdom ? { key: "kingdom", label: `Kingdom: ${filters.kingdom}` } : null,
    filters.phylum ? { key: "phylum", label: `Phylum: ${filters.phylum}` } : null,
    filters.order ? { key: "order", label: `Order: ${filters.order}` } : null,
    filters.family ? { key: "family", label: `Family: ${filters.family}` } : null,
    filters.conservationStatus ? { key: "status", label: `Status: ${filters.conservationStatus}` } : null,
    filters.habitat ? { key: "habitat", label: `Habitat: ${filters.habitat}` } : null,
    filters.diet ? { key: "diet", label: `Diet: ${filters.diet}` } : null,
    filters.continent ? { key: "continent", label: `Region: ${filters.continent}` } : null,
    filters.activityPattern ? { key: "activity", label: `Activity: ${filters.activityPattern}` } : null,
  ].filter((c): c is { key: string; label: string } => Boolean(c));

  return (
    <div className="page-frame relative">
      <PageHeader
        eyebrow="ENCYCLOPEDIA"
        title="Species Catalogue"
        description="A curated, searchable catalogue of documented life with verified specimens, taxonomy filters, and instant inspection."
        storageKey="species"
        actions={
          <button
            type="button"
            onClick={handleCopyPageJson}
            className="ghost-button !rounded-lg !min-h-8 !px-3 text-xs"
            title="Copy current page results as JSON"
          >
            <Copy className="h-3.5 w-3.5" /> Export JSON
          </button>
        }
      />

      {/* Mobile / Narrow Filter Toggle */}
      <div className="flex items-center justify-between gap-2 lg:hidden">
        <button
          type="button"
          onClick={() => setMobileFiltersOpen((v) => !v)}
          className="ghost-button !rounded-lg !min-h-9 !px-3.5 text-xs font-semibold"
        >
          <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
          <span>{mobileFiltersOpen ? "Hide Filters" : "Filters & Realms"}</span>
          {activeFilterChips.length > 0 && (
            <span className="ml-1 rounded-full bg-[var(--accent-primary)] px-1.5 py-0.5 text-[0.62rem] font-bold text-white">
              {activeFilterChips.length}
            </span>
          )}
        </button>
        <span className="text-xs font-medium text-[var(--ink-muted)]">
          {totalIndexedCount.toLocaleString()} results · {filters.realm}
        </span>
      </div>

      {/* 3-PANE DESKTOP CATALOGUE LAYOUT */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[15.5rem_minmax(0,1fr)] xl:grid-cols-[15.5rem_minmax(0,1fr)_19.5rem] 2xl:grid-cols-[16rem_minmax(0,1fr)_21rem] items-start">
        {/* ── LEFT PANE: COMPACT FILTER RAIL ──────────────────────────────────── */}
        <aside
          className={`${
            mobileFiltersOpen ? "block" : "hidden"
          } lg:block rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 lg:sticky lg:top-4 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto`}
        >
          <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-2.5">
            <span className="inline-flex items-center gap-1.5 text-[0.7rem] font-extrabold uppercase tracking-[0.16em] text-[var(--ink-primary)]">
              <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              Filters
            </span>
            <button
              type="button"
              onClick={resetAllFilters}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-primary)] hover:underline cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" /> Reset
            </button>
          </div>

          {/* Realms & Taxonomy */}
          <div className="mt-4">
            <button
              type="button"
              onClick={() => setRealmsExpanded((v) => !v)}
              className="flex w-full items-center justify-between text-xs font-bold text-[var(--ink-primary)] mb-2 cursor-pointer group"
            >
              <span className="inline-flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                Taxonomy & Realm
              </span>
              <span className="inline-flex items-center gap-1 text-[0.68rem] font-semibold text-[var(--ink-muted)] group-hover:text-[var(--ink-primary)]">
                {filterCounts?.realms.All ? formatCompactCount(filterCounts.realms.All) : ""}
                <ChevronDown className={`h-3.5 w-3.5 transition-transform ${realmsExpanded ? "rotate-180" : ""}`} />
              </span>
            </button>

            {realmsExpanded && (
              <div className="grid gap-1">
                {REALM_TABS.map(({ id, label, Icon }) => {
                  const active = filters.realm === id;
                  const countVal = filterCounts?.realms[id];
                  const isAnimalsRow = id === "Animals";
                  return (
                    <div key={id}>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => switchRealm(id)}
                          className={`flex flex-1 min-w-0 items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs font-medium transition cursor-pointer ${
                            active
                              ? "bg-[var(--accent-eucalyptus-soft)] font-bold text-[var(--ink-primary)] border-l-2 border-[var(--accent-primary)]"
                              : "text-[var(--ink-secondary)] hover:bg-[var(--bg-surface-muted)]"
                          }`}
                        >
                          <span className="inline-flex min-w-0 items-center gap-2">
                            <Icon
                              className={`h-3.5 w-3.5 shrink-0 ${
                                active ? "text-[var(--accent-primary)]" : "text-[var(--ink-muted)]"
                              }`}
                            />
                            <span className="truncate">{label}</span>
                          </span>
                          {typeof countVal === "number" && (
                            <span className="shrink-0 font-mono text-[0.68rem] text-[var(--ink-muted)] tabular-nums">
                              {formatCompactCount(countVal)}
                            </span>
                          )}
                        </button>
                        {isAnimalsRow && active && (
                          <button
                            type="button"
                            onClick={() => setClassesExpanded((v) => !v)}
                            title={classesExpanded ? "Hide animal classes" : "Show animal classes"}
                            aria-label={classesExpanded ? "Hide animal classes" : "Show animal classes"}
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--ink-muted)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--ink-primary)] transition cursor-pointer"
                          >
                            <ChevronDown
                              className={`h-3.5 w-3.5 transition-transform ${classesExpanded ? "rotate-180" : ""}`}
                            />
                          </button>
                        )}
                      </div>

                      {isAnimalsRow && active && classesExpanded && (
                        <div className="mt-1.5 mb-1 ml-2 border-l border-[var(--border-hairline)] pl-2.5 grid gap-0.5">
                          {ANIMAL_CLASSES.map(({ name: cls, Icon: ClsIcon }) => {
                            const clsActive = filters.className === cls;
                            const clsCount = filterCounts?.classes[cls];
                            return (
                              <button
                                key={cls}
                                type="button"
                                onClick={() => updateParam("class", clsActive ? "" : cls)}
                                className={`flex items-center justify-between gap-2 rounded px-2 py-1 text-left text-[0.74rem] transition cursor-pointer ${
                                  clsActive
                                    ? "bg-[var(--accent-primary)] text-white font-semibold"
                                    : "text-[var(--ink-muted)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--ink-primary)]"
                                }`}
                              >
                                <span className="inline-flex min-w-0 items-center gap-2">
                                  <ClsIcon className={`h-3 w-3 shrink-0 ${clsActive ? "text-white" : "opacity-70"}`} />
                                  <span className="truncate">{cls}</span>
                                </span>
                                {typeof clsCount === "number" && (
                                  <span
                                    className={`shrink-0 font-mono text-[0.66rem] tabular-nums ${
                                      clsActive ? "text-white/85" : "text-[var(--ink-muted)]"
                                    }`}
                                  >
                                    {formatCompactCount(clsCount)}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Conservation Status (IUCN) */}
          <div className="mt-5 border-t border-[var(--border-hairline)] pt-4">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ink-primary)] mb-2">
              <ShieldAlert className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              Conservation status (IUCN)
            </p>
            <div className="grid gap-1">
              {IUCN_TIERS.map((tier) => {
                const active = filters.conservationStatus === tier.label;
                const statusCount = filterCounts?.statuses[tier.label];
                return (
                  <button
                    key={tier.code}
                    type="button"
                    onClick={() => updateParam("status", active ? "" : tier.label)}
                    className={`flex items-center justify-between gap-2 rounded-md px-2 py-1 text-left text-xs transition cursor-pointer ${
                      active
                        ? "bg-[var(--accent-primary-soft)] font-semibold text-[var(--ink-primary)]"
                        : "text-[var(--ink-secondary)] hover:bg-[var(--bg-surface-muted)]"
                    }`}
                  >
                    <span className="inline-flex min-w-0 items-center gap-2">
                      <span
                        className={`inline-flex h-5 w-6 shrink-0 items-center justify-center rounded text-[0.62rem] font-extrabold ${
                          tier.code === "CR" || tier.code === "EN"
                            ? "bg-[#CB5A42] text-white"
                            : tier.code === "VU" || tier.code === "NT"
                              ? "bg-[#C0A574] text-[#18211F]"
                              : tier.code === "LC"
                                ? "bg-[#4A664D] text-white"
                                : "bg-[var(--ink-primary)] text-[var(--bg-canvas)]"
                        }`}
                      >
                        {tier.code}
                      </span>
                      <span className="truncate">{tier.label}</span>
                    </span>
                    {typeof statusCount === "number" && (
                      <span className="shrink-0 font-mono text-[0.68rem] text-[var(--ink-muted)] tabular-nums">
                        {formatCompactCount(statusCount)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Geographic Region */}
          <div className="mt-5 border-t border-[var(--border-hairline)] pt-4">
            <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ink-primary)] mb-1.5">
              <Globe className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              Geographic range
            </label>
            <IconDropdown
              value={filters.continent}
              placeholder="All regions"
              placeholderIcon={Compass}
              options={continents.map((c) => ({
                value: c,
                label: c,
                Icon: c === "Oceans" ? Waves : c === "Antarctica" ? Snowflake : Globe,
              }))}
              onChange={(val) => updateParam("continent", val)}
            />
          </div>

          {/* Habitat */}
          <div className="mt-4">
            <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ink-primary)] mb-1.5">
              <Trees className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              Habitat
            </label>
            <IconDropdown
              value={filters.habitat}
              placeholder="All habitats"
              placeholderIcon={Trees}
              options={HABITAT_OPTIONS.map((h) => ({
                value: h.value,
                label: h.value,
                Icon: h.Icon,
              }))}
              onChange={(val) => updateParam("habitat", val)}
            />
          </div>

          {/* Diet & Activity */}
          <div className="mt-4 grid grid-cols-1 gap-3">
            <div>
              <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ink-primary)] mb-1.5">
                <Utensils className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                Diet
              </label>
              <IconDropdown
                value={filters.diet}
                placeholder="All diets"
                placeholderIcon={Utensils}
                options={DIET_OPTIONS.map((d) => ({
                  value: d.value,
                  label: d.value,
                  Icon: d.Icon,
                }))}
                onChange={(val) => updateParam("diet", val)}
              />
            </div>
            <div>
              <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ink-primary)] mb-1.5">
                <Sun className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                Activity pattern
              </label>
              <IconDropdown
                value={filters.activityPattern}
                placeholder="All patterns"
                placeholderIcon={Clock}
                options={activityPatterns.map((p) => ({
                  value: p,
                  label: p,
                  Icon: ACTIVITY_ICON_MAP[p] ?? Clock,
                }))}
                onChange={(val) => updateParam("activity", val)}
              />
            </div>
          </div>
        </aside>

        {/* ── CENTER PANE: SEARCH BAR + SPECIMEN GRID / LIST ─────────────────── */}
        <div className="flex flex-col gap-4 min-w-0">
          {/* Search + Sort + Grid/List Controls */}
          <div className="flex flex-col gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5">
            <div className="flex flex-col gap-2.5 xl:flex-row xl:items-center">
              <div className="flex-1 min-w-0">
                <SearchBar
                  value={queryDraft}
                  onChange={setQueryDraft}
                  onLookup={() => void handleOnlineLookup()}
                  lookupLabel="Lookup Online"
                  lookupDisabled={!queryDraft.trim() || lookupLoading}
                  busy={lookupLoading}
                />
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <select
                  aria-label="Sort results"
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as typeof sortMode)}
                  className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-medium"
                >
                  <option value="relevance">Sort: Relevance</option>
                  <option value="name-asc">Sort: Name (A–Z)</option>
                  <option value="class">Sort: Class</option>
                </select>

                <div className="inline-flex rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-0.5">
                  <button
                    type="button"
                    onClick={() => setViewLayout("grid")}
                    aria-label="Specimen grid view"
                    className={`flex h-8 w-8 items-center justify-center rounded-md transition cursor-pointer ${
                      viewLayout === "grid"
                        ? "bg-[var(--accent-primary)] text-white"
                        : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                    }`}
                  >
                    <LayoutGrid className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewLayout("list")}
                    aria-label="Compact list view"
                    className={`flex h-8 w-8 items-center justify-center rounded-md transition cursor-pointer ${
                      viewLayout === "list"
                        ? "bg-[var(--accent-primary)] text-white"
                        : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                    }`}
                  >
                    <List className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Active Result Count & Filter Chips */}
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--ink-muted)]">
              <span className="font-semibold text-[var(--ink-primary)] tabular-nums">
                {searchLoading ? "Searching..." : `${totalIndexedCount.toLocaleString()} results`}
              </span>
              <span>· Realm: {filters.realm}</span>
              {activeFilterChips.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => updateParam(chip.key, "")}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface-muted)] px-2.5 py-0.5 text-[0.72rem] font-medium text-[var(--ink-primary)] hover:border-[var(--accent-primary)] transition cursor-pointer"
                >
                  {chip.label}
                  <X className="h-3 w-3" />
                </button>
              ))}
            </div>
          </div>

          {/* Results Grid or List */}
          {visibleResults.length === 0 && !searchLoading ? (
            <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-10 text-center">
              <Search className="mx-auto h-8 w-8 text-[var(--ink-muted)]" />
              <p className="mt-3 text-base font-bold text-[var(--ink-primary)]">
                No matching records in local catalogue
              </p>
              <p className="mt-1 text-xs text-[var(--ink-muted)]">
                Try clearing a filter or use &ldquo;Lookup Online&rdquo; to query GBIF and iNaturalist.
              </p>
              <div className="mt-4 flex justify-center gap-2">
                <button type="button" onClick={resetAllFilters} className="ghost-button text-xs">
                  Reset all filters
                </button>
                {queryDraft.trim() && (
                  <button
                    type="button"
                    onClick={() => void handleOnlineLookup()}
                    className="primary-button text-xs"
                  >
                    Lookup &ldquo;{queryDraft.trim()}&rdquo; Online
                  </button>
                )}
              </div>
            </div>
          ) : viewLayout === "grid" ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-3">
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
            <div className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] divide-y divide-[var(--border-hairline)]">
              {visibleResults.map((animal) => {
                const isSelected = selectedAnimal?.id === animal.id;
                return (
                  <div
                    key={animal.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedId(animal.id)}
                    onDoubleClick={() => navigate(`/species/${animal.id}`)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") setSelectedId(animal.id);
                    }}
                    className={`flex items-center gap-3.5 px-3.5 py-2.5 transition cursor-pointer ${
                      isSelected
                        ? "bg-[var(--accent-primary-soft)]"
                        : "hover:bg-[var(--bg-surface-muted)]"
                    }`}
                  >
                    <div className="h-12 w-14 shrink-0 overflow-hidden rounded-lg bg-[var(--bg-surface-muted)]">
                      <SpeciesImage
                        animal={animal}
                        className="h-full w-full"
                        fitClassName="h-full w-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-[var(--ink-primary)]">
                        {displayName(animal)}
                      </p>
                      <p className="truncate text-xs scientific-name text-[var(--ink-muted)]">
                        {animal.scientificName}
                      </p>
                    </div>
                    <div className="hidden sm:block text-right text-xs text-[var(--ink-secondary)]">
                      <p className="font-medium">{animal.classification.className || "—"}</p>
                      <p className="text-[0.7rem] text-[var(--ink-muted)]">
                        {animal.classification.family || "—"}
                      </p>
                    </div>
                    <Link
                      to={`/species/${animal.id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="ghost-button !min-h-8 !px-3 text-xs shrink-0"
                    >
                      Profile
                    </Link>
                  </div>
                );
              })}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2.5 text-xs">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="ghost-button !min-h-8 !px-3 text-xs"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Previous
              </button>
              <span className="font-semibold text-[var(--ink-secondary)] tabular-nums">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="ghost-button !min-h-8 !px-3 text-xs"
              >
                Next <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* ── RIGHT PANE: SPECIMEN QUICK INSPECTOR (Desktop XL+) ──────────────── */}
        {selectedAnimal && (
          <aside className="hidden xl:flex flex-col rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sticky top-4 max-h-[calc(100vh-7rem)] overflow-y-auto">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="eyebrow-label">Species Inspector</span>
                <h2 className="mt-1 text-2xl font-extrabold leading-tight tracking-[-0.025em] text-[var(--ink-primary)]">
                  {displayName(selectedAnimal)}
                </h2>
                <p className="mt-0.5 text-sm scientific-name text-[var(--ink-muted)]">
                  {selectedAnimal.scientificName}
                </p>
              </div>
            </div>

            <div className="mt-3 aspect-[16/10] w-full overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]">
              <SpeciesImage
                animal={selectedAnimal}
                className="h-full w-full"
                fitClassName="h-full w-full object-cover"
              />
            </div>

            {/* Taxonomy Breadcrumb */}
            <p className="mt-3 text-[0.72rem] leading-relaxed text-[var(--accent-primary)] font-medium">
              {[
                selectedAnimal.classification.kingdom,
                selectedAnimal.classification.phylum,
                selectedAnimal.classification.className,
                selectedAnimal.classification.order,
                selectedAnimal.classification.family,
              ]
                .filter((x) => x && x !== "Unknown")
                .join(" › ")}
            </p>

            {/* Structured Field Atlas Ledger */}
            <dl className="mt-3 divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)] text-xs">
              <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] py-2 gap-2">
                <dt className="font-bold uppercase tracking-[0.1em] text-[0.65rem] text-[var(--ink-muted)]">
                  Conservation
                </dt>
                <dd className="font-semibold text-[var(--ink-primary)]">
                  {selectedAnimal.conservationStatus || "Unknown"}
                </dd>
              </div>
              <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] py-2 gap-2">
                <dt className="font-bold uppercase tracking-[0.1em] text-[0.65rem] text-[var(--ink-muted)]">
                  Habitat
                </dt>
                <dd className="text-[var(--ink-secondary)]">
                  {selectedAnimal.habitat.length > 0 ? selectedAnimal.habitat.join(", ") : "Unknown"}
                </dd>
              </div>
              <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] py-2 gap-2">
                <dt className="font-bold uppercase tracking-[0.1em] text-[0.65rem] text-[var(--ink-muted)]">
                  Diet
                </dt>
                <dd className="text-[var(--ink-secondary)]">{selectedAnimal.diet || "Unknown"}</dd>
              </div>
              {selectedAnimal.continents.length > 0 && (
                <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] py-2 gap-2">
                  <dt className="font-bold uppercase tracking-[0.1em] text-[0.65rem] text-[var(--ink-muted)]">
                    Range
                  </dt>
                  <dd className="text-[var(--ink-secondary)]">
                    {selectedAnimal.continents.join(", ")}
                  </dd>
                </div>
              )}
              {selectedAnimal.geologicalEra && (
                <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] py-2 gap-2">
                  <dt className="font-bold uppercase tracking-[0.1em] text-[0.65rem] text-[var(--ink-muted)]">
                    Geological Era
                  </dt>
                  <dd className="font-semibold text-[var(--accent-primary)]">
                    {selectedAnimal.geologicalEra}
                  </dd>
                </div>
              )}
              {selectedAnimal.depthZone && (
                <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] py-2 gap-2">
                  <dt className="font-bold uppercase tracking-[0.1em] text-[0.65rem] text-[var(--ink-muted)]">
                    Depth Zone
                  </dt>
                  <dd className="text-[var(--ink-secondary)]">{selectedAnimal.depthZone}</dd>
                </div>
              )}
            </dl>

            {selectedAnimal.shortDescription &&
              !selectedAnimal.shortDescription.toLowerCase().includes("pending") && (
                <p className="mt-3 text-xs leading-relaxed text-[var(--ink-secondary)] line-clamp-4">
                  {selectedAnimal.shortDescription}
                </p>
              )}

            {/* Primary Actions */}
            <div className="mt-4 flex items-center gap-2">
              <Link
                to={`/species/${selectedAnimal.id}`}
                className="primary-button !rounded-lg flex-1 text-xs"
              >
                View profile <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <button
                type="button"
                onClick={() => {
                  toggleBookmark(selectedAnimal.id);
                  toastService.success(
                    bookmarks.has(selectedAnimal.id)
                      ? "Removed from bookmarks"
                      : "Saved to bookmarks",
                  );
                }}
                aria-label="Toggle bookmark"
                title="Bookmark species"
                className="ghost-button !rounded-lg !px-2.5"
              >
                <Bookmark
                  className={`h-4 w-4 ${
                    bookmarks.has(selectedAnimal.id)
                      ? "fill-current text-[var(--accent-primary)]"
                      : ""
                  }`}
                />
              </button>
              <Link
                to={`/compare?left=${encodeURIComponent(selectedAnimal.id)}`}
                aria-label="Compare species"
                title="Compare species"
                className="ghost-button !rounded-lg !px-2.5"
              >
                <GitCompare className="h-4 w-4" />
              </Link>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
