import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Compass,
  GitFork,
  Globe,
  History,
  Layers,
  RefreshCw,
  Search,
  Sparkles,
} from "lucide-react";
import { SpeciesImage } from "../components/SpeciesImage";
import { EditorialOrnament } from "../components/EditorialOrnament";
import {
  assetUrl,
  getDailyEditorialHero,
  getHabitatAssetUrl,
  getRealmCutoutUrl,
  loadExternalAssetPack,
  MACRO_EDITORIAL_CARDS,
  resolveEditorialAsset,
} from "../services/assetPackLoader";
import { animals } from "../data/animals";
import { ecosystems } from "../data/ecosystems";
import {
  getAllCachedSpecies,
  getBookmarkedSpecies,
  getFavorites,
  getHiddenSpecies,
  getRecentlyViewedAnimals,
  toggleBookmark,
} from "../services/cache";
import { previewAnimalFromHit, searchSpeciesLocal } from "../services/speciesStore";
import { toastService } from "../services/toastService";
import type { Animal } from "../types/animal";
import { isLatinText } from "../services/gbifService";

type RealmCounts = {
  total: number;
  animals: number;
  plants: number;
  fungi: number;
  microcosmos: number;
  prehistoric: number;
  deepSea: number;
};

const REALM_TILES = [
  {
    id: "Animals",
    title: "Animals",
    countKey: "animals" as const,
    subtitle: "Vertebrates, arthropods & molluscs",
    to: "/species?realm=Animals",
  },
  {
    id: "Plants",
    title: "Plants",
    countKey: "plants" as const,
    subtitle: "Ferns, conifers & flowering flora",
    to: "/species?realm=Plants",
  },
  {
    id: "Fungi",
    title: "Fungi",
    countKey: "fungi" as const,
    subtitle: "Mushrooms, lichens & mycelia",
    to: "/species?realm=Fungi",
  },
  {
    id: "Prehistoric",
    title: "Prehistoric",
    countKey: "prehistoric" as const,
    subtitle: "Dinosaurs, trilobites & fossils",
    to: "/species?realm=Prehistoric",
  },
  {
    id: "DeepSea",
    title: "Deep Sea",
    countKey: "deepSea" as const,
    subtitle: "Aphotic & hydrothermal life",
    to: "/species?realm=DeepSea",
  },
  {
    id: "Microcosmos",
    title: "Microcosmos",
    countKey: "microcosmos" as const,
    subtitle: "Diatoms, protists & microbes",
    to: "/species?realm=Microcosmos",
  },
] as const;

function displayAnimalName(animal: Animal) {
  return isLatinText(animal.commonName)
    ? animal.commonName
    : animal.classification?.species || animal.scientificName;
}

export default function Home() {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [storageVersion, setStorageVersion] = useState(0);
  const [heroOffset, setHeroOffset] = useState(0);
  const [dayOffset, setDayOffset] = useState(0);
  const [indexedFeatured, setIndexedFeatured] = useState<Animal[]>([]);
  const [realmCounts, setRealmCounts] = useState<RealmCounts | null>(null);

  useEffect(() => {
    void loadExternalAssetPack();
    const handler = () => setStorageVersion((v) => v + 1);
    window.addEventListener("biblos-cache-updated", handler);
    return () => window.removeEventListener("biblos-cache-updated", handler);
  }, []);

  // Curated local daily editorial hero rotation (per integration.md §2)
  const { hero: activeHero, index: heroIndex, total: heroTotal, nextHero } = useMemo(
    () => getDailyEditorialHero(heroOffset),
    [heroOffset],
  );

  // Preload next editorial hero asynchronously (per integration.md §5)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const preload = new Image();
    preload.src = assetUrl(nextHero.assetId);
  }, [nextHero.assetId]);

  // Query real local SQLite counts & verified species
  useEffect(() => {
    let active = true;
    void Promise.all([
      searchSpeciesLocal("", 60, 0),
      searchSpeciesLocal("", 1, 0, { realm: "Animals" }),
      searchSpeciesLocal("", 1, 0, { realm: "Plants" }),
      searchSpeciesLocal("", 1, 0, { realm: "Fungi" }),
      searchSpeciesLocal("", 1, 0, { realm: "Microcosmos" }),
      searchSpeciesLocal("", 1, 0, { extinctOnly: true }),
      searchSpeciesLocal("", 1, 0, { deepSeaOnly: true }),
    ]).then(([allRes, anRes, plRes, fuRes, miRes, exRes, dsRes]) => {
      if (!active) return;
      const ready = allRes.hits
        .map(previewAnimalFromHit)
        .filter(
          (a) =>
            Boolean(a.heroImage || a.images.length > 0) &&
            Boolean(a.shortDescription) &&
            !a.shortDescription.toLowerCase().includes("pending full hydration"),
        );
      setIndexedFeatured(ready);
      setRealmCounts({
        total: allRes.total_count ?? ready.length,
        animals: anRes.total_count ?? 0,
        plants: plRes.total_count ?? 0,
        fungi: fuRes.total_count ?? 0,
        microcosmos: miRes.total_count ?? 0,
        prehistoric: exRes.total_count ?? 0,
        deepSea: dsRes.total_count ?? 0,
      });
    });

    return () => {
      active = false;
    };
  }, []);

  const hidden = useMemo(() => new Set(getHiddenSpecies()), [storageVersion]);
  const bookmarks = useMemo(() => new Set(getBookmarkedSpecies()), [storageVersion]);
  const favorites = useMemo(() => new Set(getFavorites()), [storageVersion]);
  const recentAnimals = useMemo(() => getRecentlyViewedAnimals().slice(0, 4), [storageVersion]);

  const speciesPool = useMemo(() => {
    const map = new Map<string, Animal>();
    for (const a of indexedFeatured) {
      if (!hidden.has(a.id)) map.set(a.id, a);
    }
    for (const a of animals) {
      if (!hidden.has(a.id) && !map.has(a.id)) map.set(a.id, a);
    }
    for (const a of getAllCachedSpecies()) {
      const desc = (a.shortDescription || "").toLowerCase();
      if (
        !hidden.has(a.id) &&
        (a.heroImage || a.images.length > 0) &&
        !desc.includes("pending full hydration") &&
        !map.has(a.id)
      ) {
        map.set(a.id, a);
      }
    }
    return [...map.values()];
  }, [hidden, indexedFeatured, storageVersion]);

  // Distinct deterministic daily real-record Featured Species (never uses generated art)
  const todaySeed = useMemo(() => {
    const d = new Date();
    const key = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}-species`;
    let hash = 0;
    for (let i = 0; i < key.length; i += 1) {
      hash = (hash << 5) - hash + key.charCodeAt(i);
      hash |= 0;
    }
    return Math.abs(hash);
  }, []);

  const featuredSpecies = useMemo(() => {
    if (speciesPool.length === 0) return animals[0];
    return speciesPool[(todaySeed + dayOffset) % speciesPool.length];
  }, [speciesPool, todaySeed, dayOffset]);

  const specimenStrip = useMemo(
    () => speciesPool.filter((a) => a.id !== featuredSpecies?.id).slice(0, 6),
    [speciesPool, featuredSpecies],
  );

  const spotlightEcosystems = useMemo(
    () => [
      ecosystems.find((e) => e.id === "tropical-rainforest"),
      ecosystems.find((e) => e.id === "coral-reef"),
      ecosystems.find((e) => e.id === "african-savanna"),
      ecosystems.find((e) => e.id === "alpine"),
      ecosystems.find((e) => e.id === "desert"),
      ecosystems.find((e) => e.id === "deep-ocean"),
    ].filter((e): e is NonNullable<typeof e> => Boolean(e)),
    [],
  );

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    navigate(trimmed ? `/species?q=${encodeURIComponent(trimmed)}` : "/species");
  };

  const featuredBookmarked = featuredSpecies ? bookmarks.has(featuredSpecies.id) : false;

  return (
    <div className="relative min-h-full overflow-x-clip">
      {/* ── SECTION 1: CURATED DAILY EDITORIAL HERO (Nocturnal Atlas Layering) ──── */}
      <section className="relative border-b border-[var(--border-hairline)] bg-[#101814] text-[#F2F0E6] overflow-hidden">
        {/* Right-anchored editorial hero art with soft dark gradient into left 42% text column */}
        <div className="pointer-events-none absolute inset-0">
          <img
            key={activeHero.assetId}
            src={assetUrl(activeHero.assetId)}
            alt=""
            aria-hidden="true"
            className="h-full w-full object-cover object-right animate-fade-in"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(90deg, #101814 0%, rgba(16,24,20,0.95) 36%, rgba(16,24,20,0.58) 58%, rgba(16,24,20,0.12) 100%)",
            }}
          />
          <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#101814]/85 to-transparent" />
        </div>

        <div className="relative z-10 mx-auto max-w-[1680px] px-6 py-10 md:px-10 md:py-14">
          <div className="max-w-xl lg:max-w-[44%] flex flex-col items-start">
            <div className="flex items-center gap-2.5">
              <span className="text-[0.68rem] font-bold uppercase tracking-[0.2em] text-[#A5B8A2]">
                Daily Feature · {activeHero.topic}
              </span>
              <span className="text-[0.65rem] text-[#B9C2BA]/70 tabular-nums">
                {heroIndex + 1} / {heroTotal}
              </span>
            </div>

            <h1 className="mt-2.5 font-display text-[clamp(2.5rem,4.8vw,4.35rem)] font-extrabold leading-[0.98] tracking-[-0.035em] text-[#F2F0E6]">
              {activeHero.title}
              <span className="text-[#CB5A42]">.</span>
            </h1>

            <p className="mt-3.5 max-w-md text-sm md:text-[0.96rem] leading-relaxed text-[#E6E3D6]/88">
              {activeHero.subtitle}
            </p>

            {/* Persistent Search Bar */}
            <form onSubmit={handleHeroSearch} className="mt-6 w-full max-w-md">
              <div className="flex items-center gap-2 rounded-full border border-white/20 bg-[#18231D]/90 p-1.5 pl-4 backdrop-blur-md focus-within:border-[#CB5A42] transition">
                <Search className="h-4 w-4 shrink-0 text-[#A5B8A2]" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search species, scientific name, habitat..."
                  className="min-w-0 flex-1 bg-transparent py-1 text-sm text-[#F2F0E6] placeholder:text-[#B9C2BA]/75"
                />
                <button
                  type="submit"
                  className="primary-button !min-h-8 !px-3.5 text-xs shrink-0"
                >
                  Search
                </button>
              </div>
            </form>

            {/* Matched Route CTA + Prev/Next Hero Rotation Controls */}
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Link
                to={activeHero.route}
                className="primary-button !min-h-10 !px-5 text-xs"
              >
                {activeHero.ctaLabel} <ArrowRight className="h-3.5 w-3.5" />
              </Link>

              <div className="inline-flex items-center gap-1 rounded-full border border-white/18 bg-black/30 p-1 backdrop-blur-sm">
                <button
                  type="button"
                  onClick={() => setHeroOffset((n) => n - 1)}
                  aria-label="Previous daily feature"
                  title="Previous feature"
                  className="flex h-7 w-7 items-center justify-center rounded-full text-[#E6E3D6] hover:bg-white/12 transition cursor-pointer"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setHeroOffset((n) => n + 1)}
                  aria-label="Next daily feature"
                  title="Next feature"
                  className="flex h-7 w-7 items-center justify-center rounded-full text-[#E6E3D6] hover:bg-white/12 transition cursor-pointer"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Real Local Catalog Counts */}
            <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-white/12 pt-4 text-xs text-[#B9C2BA]">
              <div>
                <span className="block text-base font-extrabold text-[#F2F0E6] tabular-nums">
                  {realmCounts ? realmCounts.total.toLocaleString() : "—"}
                </span>
                <span>Indexed local taxa</span>
              </div>
              <div className="h-7 w-px bg-white/15" />
              <div>
                <span className="block text-base font-extrabold text-[#F2F0E6] tabular-nums">
                  {ecosystems.length}
                </span>
                <span>Documented biomes</span>
              </div>
              <div className="h-7 w-px bg-white/15" />
              <div>
                <span className="block text-base font-extrabold text-[#F2F0E6] tabular-nums">
                  {realmCounts ? realmCounts.prehistoric.toLocaleString() : "—"}
                </span>
                <span>Prehistoric records</span>
              </div>
            </div>
          </div>

          {/* Transparent editorial illustration credit bottom-right */}
          <span className="mt-4 inline-block lg:mt-0 lg:absolute lg:bottom-4 lg:right-8 rounded bg-black/50 px-2.5 py-1 text-[0.65rem] text-[#E6E3D6]/75 backdrop-blur-sm">
            {activeHero.illustrationCredit}
          </span>
        </div>
      </section>

      {/* ── SECTION 2: EXPLORE THE LIVING WORLD (ISOLATED ALPHA SPECIMEN CUTOUTS) ─ */}
      <section className="relative border-b border-[var(--border-hairline)] overflow-hidden">
        {/* Large real-alpha translucent amber skeleton leaf anchored cleanly in outer whitespace */}
        <EditorialOrnament
          slot="discover-taxonomy-margin"
          className="hidden xl:block absolute -left-24 -bottom-10 w-80 -rotate-12"
        />

        <div className="relative z-10 mx-auto max-w-[1680px] px-6 py-11 md:px-10">
          <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between mb-7">
            <div>
              <span className="eyebrow-label">Browse by Domain &amp; Realm</span>
              <h2 className="mt-1 text-2xl md:text-3xl font-extrabold tracking-[-0.025em] text-[var(--ink-primary)]">
                Explore the living world.
              </h2>
            </div>
            <Link
              to="/tree"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--accent-primary)] hover:underline"
            >
              Open interactive Tree of Life <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {REALM_TILES.map((realm) => {
              const count = realmCounts ? realmCounts[realm.countKey] : null;
              const cutout = getRealmCutoutUrl(realm.id);
              return (
                <Link
                  key={realm.id}
                  to={realm.to}
                  className="group flex flex-col items-center rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-4 text-center transition hover:border-[var(--accent-primary)] hover:shadow-[var(--shadow-soft)]"
                >
                  {/* Floating transparent alpha specimen cutout (no rectangular box!) */}
                  <div className="flex h-24 w-24 items-center justify-center">
                    {cutout && (
                      <img
                        src={cutout}
                        alt=""
                        aria-hidden="true"
                        loading="lazy"
                        className="max-h-24 max-w-24 object-contain drop-shadow-[0_6px_10px_rgba(24,33,31,0.14)] transition duration-300 group-hover:scale-110 group-hover:-translate-y-1"
                      />
                    )}
                  </div>
                  <div className="mt-3 flex items-center gap-1">
                    <h3 className="text-base font-extrabold text-[var(--ink-primary)] group-hover:text-[var(--accent-primary)] transition">
                      {realm.title}
                    </h3>
                    <ArrowRight className="h-3.5 w-3.5 text-[var(--ink-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--accent-primary)]" />
                  </div>
                  <p className="mt-0.5 text-[0.7rem] font-semibold text-[var(--accent-eucalyptus-deep)] tabular-nums">
                    {count !== null ? `${count.toLocaleString()} local taxa` : "Browse"}
                  </p>
                  <p className="mt-1 text-[0.7rem] leading-snug text-[var(--ink-muted)]">
                    {realm.subtitle}
                  </p>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── SECTION 3: FEATURED SPECIES RECORD (REAL PHOTOGRAPH + DAILY SEED) ──── */}
      {featuredSpecies && (
        <section className="relative border-b border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]/45 overflow-hidden">
          <EditorialOrnament
            slot="discover-featured-corner"
            className="hidden xl:block absolute -right-14 -bottom-12 w-72 rotate-12"
          />

          <div className="relative z-10 mx-auto grid max-w-[1680px] grid-cols-1 lg:grid-cols-[1fr_1.15fr] items-center gap-8 px-6 py-11 md:px-10">
            <div className="flex flex-col items-start">
              <div className="flex items-center gap-3">
                <span className="eyebrow-label">Species of the Day · Verified Record</span>
                <button
                  type="button"
                  onClick={() => setDayOffset((n) => n + 1)}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-[0.7rem] font-semibold text-[var(--ink-secondary)] hover:border-[var(--accent-primary)] hover:text-[var(--ink-primary)] transition cursor-pointer"
                  title="Show another verified species from the local catalog"
                >
                  <RefreshCw className="h-3 w-3" /> Next record
                </button>
              </div>

              <h2 className="mt-3 text-3xl md:text-4xl font-extrabold tracking-[-0.03em] text-[var(--ink-primary)]">
                {displayAnimalName(featuredSpecies)}
              </h2>
              <p className="mt-1 text-lg scientific-name text-[var(--ink-muted)]">
                {featuredSpecies.scientificName}
              </p>

              <p className="mt-4 max-w-xl text-sm md:text-[0.95rem] leading-7 text-[var(--ink-secondary)]">
                {featuredSpecies.shortDescription}
              </p>

              <div className="mt-5 grid w-full max-w-lg grid-cols-3 gap-3 border-y border-[var(--border-hairline)] py-3.5 text-xs">
                <div>
                  <span className="block text-[0.65rem] font-bold uppercase tracking-[0.14em] text-[var(--ink-muted)]">
                    Classification
                  </span>
                  <span className="mt-0.5 block font-semibold text-[var(--ink-primary)] truncate">
                    {featuredSpecies.classification.className ||
                      featuredSpecies.classification.phylum ||
                      "Verified"}
                  </span>
                </div>
                <div>
                  <span className="block text-[0.65rem] font-bold uppercase tracking-[0.14em] text-[var(--ink-muted)]">
                    Habitat
                  </span>
                  <span className="mt-0.5 block font-semibold text-[var(--ink-primary)] truncate">
                    {featuredSpecies.habitat[0] || "Natural range"}
                  </span>
                </div>
                <div>
                  <span className="block text-[0.65rem] font-bold uppercase tracking-[0.14em] text-[var(--ink-muted)]">
                    Status
                  </span>
                  <span className="mt-0.5 block font-semibold text-[var(--ink-primary)] truncate">
                    {featuredSpecies.conservationStatus || "Unassessed"}
                  </span>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Link to={`/species/${featuredSpecies.id}`} className="primary-button">
                  View species <ArrowRight className="h-4 w-4" />
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    toggleBookmark(featuredSpecies.id);
                    toastService.success(
                      featuredBookmarked ? "Removed from collection" : "Saved to collection",
                    );
                  }}
                  className="ghost-button"
                >
                  <Bookmark
                    className={`h-4 w-4 ${featuredBookmarked ? "fill-current text-[var(--accent-primary)]" : ""}`}
                  />
                  {featuredBookmarked ? "Saved" : "Add to collection"}
                </button>
              </div>
            </div>

            <Link
              to={`/species/${featuredSpecies.id}`}
              className="group relative aspect-[16/10] w-full overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--shadow-panel)]"
            >
              <SpeciesImage
                animal={featuredSpecies}
                className="h-full w-full"
                fitClassName="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
              />
              {featuredSpecies.imageCredit && (
                <span className="absolute bottom-2.5 right-3 rounded bg-black/55 px-2 py-0.5 text-[0.65rem] text-white/85 backdrop-blur-sm">
                  Photo: {featuredSpecies.imageCredit}
                </span>
              )}
            </Link>
          </div>
        </section>
      )}

      {/* ── SECTION 4: DISCOVER MORE OF LIFE (MACRO TEXTURE STRIP — 01_Discover.png) */}
      <section className="relative border-b border-[var(--border-hairline)] overflow-hidden">
        <div className="mx-auto max-w-[1680px] px-6 py-10 md:px-10">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[15rem_minmax(0,1fr)] items-center">
            <div>
              <span className="eyebrow-label">Macro Form &amp; Pattern</span>
              <h2 className="mt-1 text-3xl font-extrabold leading-[1.05] tracking-[-0.03em] text-[var(--ink-primary)]">
                Discover
                <br />
                more of life.
              </h2>
              <div className="mt-3 h-1 w-10 rounded-full bg-[var(--accent-primary)]" />
              <p className="mt-3 text-xs leading-relaxed text-[var(--ink-muted)]">
                Illustrative macro textures linking straight into real taxonomic groups and biomes.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {MACRO_EDITORIAL_CARDS.map((card) => (
                <Link
                  key={card.id}
                  to={card.to}
                  className="group relative flex aspect-[4/3] flex-col justify-end overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[#101814] p-4 transition hover:border-[var(--accent-primary)]"
                >
                  <img
                    src={assetUrl(card.assetId)}
                    alt={`${card.title} (illustrative macro study)`}
                    loading="lazy"
                    className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0B110E]/88 via-[#0B110E]/20 to-transparent" />
                  <div className="relative z-10 flex items-end justify-between gap-2 text-white">
                    <div>
                      <h3 className="text-base font-extrabold leading-tight">{card.title}</h3>
                      <p className="mt-0.5 text-[0.62rem] font-semibold uppercase tracking-[0.16em] text-[#E6E3D6]/80">
                        {card.kicker}
                      </p>
                    </div>
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/30 bg-black/30 group-hover:bg-[#CB5A42] group-hover:border-[#CB5A42] transition">
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── SECTION 5: EXPLORE BY HABITAT (ASSET PACK v2 BIOME ARTWORK) ────────── */}
      <section className="relative border-b border-[var(--border-hairline)] overflow-hidden">
        <div className="mx-auto max-w-[1680px] px-6 py-10 md:px-10">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between mb-6">
            <div>
              <span className="eyebrow-label">Biomes &amp; Ecosystems</span>
              <h2 className="mt-1 text-2xl md:text-3xl font-extrabold tracking-[-0.025em] text-[var(--ink-primary)]">
                Explore by habitat.
              </h2>
            </div>
            <Link
              to="/ecosystems"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--accent-primary)] hover:underline"
            >
              View all {ecosystems.length} habitats <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            {spotlightEcosystems.map((eco) => (
              <Link
                key={eco.id}
                to={`/ecosystems/${eco.id}`}
                className="group relative flex aspect-[4/3] flex-col justify-end overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[#101814] p-3.5 transition hover:border-[var(--accent-primary)]"
              >
                <img
                  src={getHabitatAssetUrl(eco.id)}
                  alt={`${eco.title} (illustrative biome artwork)`}
                  loading="lazy"
                  className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0D1410]/90 via-[#0D1410]/25 to-transparent" />
                <div className="relative z-10">
                  <h3 className="text-base font-bold text-white leading-tight">{eco.title}</h3>
                  <p className="mt-0.5 line-clamp-1 text-[0.7rem] text-[#D2D4CA]">{eco.region}</p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ── SECTION 6: NOCTURNAL EXHIBITS — TREE OF LIFE, DEEP TIME & GEOGRAPHY ── */}
      <section className="border-b border-[var(--border-hairline)] bg-[var(--bg-dark-exhibit)] text-[#F2F0E6]">
        <div className="mx-auto max-w-[1680px] px-6 py-11 md:px-10">
          <div className="mb-6">
            <span className="text-[0.68rem] font-bold uppercase tracking-[0.2em] text-[#C0A574]">
              Nocturnal Museum Exhibits
            </span>
            <h2 className="mt-1 text-2xl md:text-3xl font-extrabold tracking-[-0.025em] text-[#F2F0E6]">
              Trace evolution across clades, geography, and geological time.
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <Link
              to="/tree"
              className="group relative flex min-h-[15.5rem] flex-col justify-end overflow-hidden rounded-2xl border border-white/12 bg-[#16211B] p-6 transition hover:border-[#C0A574]"
            >
              <img
                src={assetUrl("hero/botanical_canopy")}
                alt=""
                aria-hidden="true"
                loading="lazy"
                className="absolute inset-0 h-full w-full object-cover opacity-50 transition duration-500 group-hover:scale-105 group-hover:opacity-60"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0B110E] via-[#0B110E]/55 to-transparent" />
              <div className="relative z-10">
                <span className="inline-flex items-center gap-1.5 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#A5B8A2]">
                  <GitFork className="h-3.5 w-3.5" /> Interactive Phylogeny
                </span>
                <h3 className="mt-1.5 text-2xl font-extrabold text-white">Tree of Life</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#D2D4CA]">
                  Cladogram, Radial Canopy, Overview Minimap, and Taxonomic Outline modes.
                </p>
              </div>
            </Link>

            <Link
              to="/explorer?mode=deeptime"
              className="group relative flex min-h-[15.5rem] flex-col justify-end overflow-hidden rounded-2xl border border-white/12 bg-[#16211B] p-6 transition hover:border-[#CB5A42]"
            >
              <img
                src={resolveEditorialAsset("deeptime-mural").filepath}
                alt="Editorial paleoart reconstruction"
                loading="lazy"
                className="absolute inset-0 h-full w-full object-cover opacity-55 transition duration-500 group-hover:scale-105 group-hover:opacity-65"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0B110E] via-[#0B110E]/55 to-transparent" />
              <span className="absolute top-3 right-3 z-10 rounded bg-black/60 px-2 py-0.5 text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-[#E6E3D6]/85 backdrop-blur-sm">
                Editorial illustration
              </span>
              <div className="relative z-10">
                <span className="inline-flex items-center gap-1.5 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#C0A574]">
                  <History className="h-3.5 w-3.5" /> Geological Time
                </span>
                <h3 className="mt-1.5 text-2xl font-extrabold text-white">Deep Time</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#D2D4CA]">
                  Browse {realmCounts ? realmCounts.prehistoric.toLocaleString() : "hundreds of"} extinct fossil taxa across ICS geological eras.
                </p>
              </div>
            </Link>

            <Link
              to="/explorer"
              className="group relative flex min-h-[15.5rem] flex-col justify-end overflow-hidden rounded-2xl border border-white/12 bg-[#16211B] p-6 transition hover:border-[#A5B8A2]"
            >
              <img
                src={assetUrl("hero/deep_ocean")}
                alt=""
                aria-hidden="true"
                loading="lazy"
                className="absolute inset-0 h-full w-full object-cover opacity-50 transition duration-500 group-hover:scale-105 group-hover:opacity-60"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0B110E] via-[#0B110E]/55 to-transparent" />
              <div className="relative z-10">
                <span className="inline-flex items-center gap-1.5 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#A5B8A2]">
                  <Globe className="h-3.5 w-3.5" /> Spatial Atlas
                </span>
                <h3 className="mt-1.5 text-2xl font-extrabold text-white">Geographic Explorer</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#D2D4CA]">
                  Explore regional fauna across continents, traits, conservation tiers, and marine zones.
                </p>
              </div>
            </Link>
          </div>
        </div>
      </section>

      {/* ── SECTION 7: LIVING SPECIMEN CABINET + PERSONAL FIELD JOURNAL ────────── */}
      <section className="mx-auto max-w-[1680px] px-6 py-10 md:px-10 space-y-10">
        {specimenStrip.length > 0 && (
          <div>
            <div className="flex items-end justify-between gap-4 mb-4">
              <div>
                <span className="eyebrow-label">Verified Specimen Cabinet</span>
                <h2 className="mt-0.5 text-xl font-extrabold text-[var(--ink-primary)]">
                  Curated entries from the local index
                </h2>
              </div>
              <Link
                to="/species"
                className="text-xs font-semibold text-[var(--accent-primary)] hover:underline"
              >
                Full catalogue →
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
              {specimenStrip.map((animal) => (
                <Link
                  key={animal.id}
                  to={`/species/${animal.id}`}
                  className="group flex flex-col overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] transition hover:border-[var(--accent-primary)]"
                >
                  <div className="aspect-[4/3] w-full overflow-hidden bg-[var(--bg-surface-muted)]">
                    <SpeciesImage
                      animal={animal}
                      className="h-full w-full"
                      fitClassName="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                    />
                  </div>
                  <div className="p-3">
                    <p className="truncate text-sm font-bold text-[var(--ink-primary)] group-hover:text-[var(--accent-primary)] transition">
                      {displayAnimalName(animal)}
                    </p>
                    <p className="truncate text-xs scientific-name text-[var(--ink-muted)] mt-0.5">
                      {animal.scientificName}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.4fr_1fr]">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <span className="eyebrow-label">Your Field Journal</span>
                <h2 className="mt-0.5 text-xl font-extrabold text-[var(--ink-primary)]">
                  Recent exploration
                </h2>
              </div>
              <Link
                to="/collection"
                className="text-xs font-semibold text-[var(--accent-primary)] hover:underline"
              >
                Open Collection →
              </Link>
            </div>

            {recentAnimals.length > 0 ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {recentAnimals.map((animal) => (
                  <Link
                    key={animal.id}
                    to={`/species/${animal.id}`}
                    className="flex items-center gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2.5 transition hover:border-[var(--accent-primary)]"
                  >
                    <div className="h-14 w-16 shrink-0 overflow-hidden rounded-lg bg-[var(--bg-surface-muted)]">
                      <SpeciesImage
                        animal={animal}
                        className="h-full w-full"
                        fitClassName="h-full w-full object-cover"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[var(--ink-primary)]">
                        {displayAnimalName(animal)}
                      </p>
                      <p className="truncate text-xs scientific-name text-[var(--ink-muted)]">
                        {animal.scientificName}
                      </p>
                      <p className="truncate text-[0.7rem] text-[var(--ink-muted)] mt-0.5">
                        {animal.classification.className || animal.classification.family}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 text-sm text-[var(--ink-muted)]">
                Your recent observations will appear here as you explore species profiles.
              </div>
            )}
          </div>

          <div className="flex flex-col justify-between rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
            <div>
              <span className="eyebrow-label">Workbench</span>
              <h3 className="mt-1 text-lg font-extrabold text-[var(--ink-primary)]">
                Research &amp; Study Tools
              </h3>
              <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                <Link
                  to="/compare"
                  className="flex items-center gap-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 hover:border-[var(--accent-primary)] transition"
                >
                  <Layers className="h-4 w-4 text-[var(--accent-primary)] shrink-0" />
                  <div>
                    <p className="font-bold text-[var(--ink-primary)]">Compare Lab</p>
                    <p className="text-[var(--ink-muted)]">Traits &amp; scale</p>
                  </div>
                </Link>
                <Link
                  to="/ai"
                  className="flex items-center gap-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 hover:border-[var(--accent-primary)] transition"
                >
                  <Sparkles className="h-4 w-4 text-[var(--accent-primary)] shrink-0" />
                  <div>
                    <p className="font-bold text-[var(--ink-primary)]">AI Naturalist</p>
                    <p className="text-[var(--ink-muted)]">Grounded Q&amp;A</p>
                  </div>
                </Link>
                <Link
                  to="/collection?tab=fav"
                  className="flex items-center gap-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 hover:border-[var(--accent-primary)] transition"
                >
                  <Compass className="h-4 w-4 text-[var(--accent-eucalyptus-deep)] shrink-0" />
                  <div>
                    <p className="font-bold text-[var(--ink-primary)]">{favorites.size} Favorites</p>
                    <p className="text-[var(--ink-muted)]">Saved records</p>
                  </div>
                </Link>
                <Link
                  to="/collection?tab=bookm"
                  className="flex items-center gap-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 hover:border-[var(--accent-primary)] transition"
                >
                  <Bookmark className="h-4 w-4 text-[var(--accent-eucalyptus-deep)] shrink-0" />
                  <div>
                    <p className="font-bold text-[var(--ink-primary)]">{bookmarks.size} Bookmarks</p>
                    <p className="text-[var(--ink-muted)]">Field journal</p>
                  </div>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
