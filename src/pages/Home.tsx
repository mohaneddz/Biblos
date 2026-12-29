import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Bookmark,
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
import { EDITORIAL_ASSETS } from "../data/assetManifest";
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
import { useWikipediaSummaries } from "../services/wikipedia";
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

const REALM_CARDS = [
  {
    id: "Animals",
    title: "Animals",
    countKey: "animals" as const,
    subtitle: "Vertebrates, arthropods, molluscs & marine fauna",
    to: "/species?realm=Animals",
    image: "/images/home/species-bald-eagle.jpg",
  },
  {
    id: "Plants",
    title: "Plants",
    countKey: "plants" as const,
    subtitle: "Flowering flora, conifers, ferns & bryophytes",
    to: "/species?realm=Plants",
    image: "/images/home/ecosystem-tropical-rainforest.jpg",
  },
  {
    id: "Fungi",
    title: "Fungi",
    countKey: "fungi" as const,
    subtitle: "Mushrooms, lichens, decomposers & symbionts",
    to: "/species?realm=Fungi",
    image: "/images/home/explore-tree-of-life.jpg",
  },
  {
    id: "Prehistoric",
    title: "Prehistoric",
    countKey: "prehistoric" as const,
    subtitle: "Dinosaurs, trilobites, ammonoids & ancient lineages",
    to: "/species?realm=Prehistoric",
    image: EDITORIAL_ASSETS.deepTimeMesozoic.filepath,
  },
  {
    id: "DeepSea",
    title: "Deep Sea",
    countKey: "deepSea" as const,
    subtitle: "Aphotic, bathypelagic & hydrothermal fauna",
    to: "/species?realm=DeepSea",
    image: "/images/home/species-giant-pacific-octopus.jpg",
  },
  {
    id: "Microcosmos",
    title: "Microcosmos",
    countKey: "microcosmos" as const,
    subtitle: "Bacteria, archaea, protists & diatoms",
    to: "/species?realm=Microcosmos",
    image: "/images/home/ecosystem-coral-reef.jpg",
  },
] as const;

const HABITAT_FALLBACK_IMAGES: Record<string, string> = {
  "tropical-rainforest": "/images/home/ecosystem-tropical-rainforest.jpg",
  "coral-reef": "/images/home/ecosystem-coral-reef.jpg",
  "african-savanna": "/images/home/ecosystem-african-savanna.jpg",
  tundra: "/images/home/ecosystem-arctic-tundra.jpg",
  "open-ocean": "/images/home/species-blue-whale.jpg",
  "kelp-forest": "/images/home/species-giant-pacific-octopus.jpg",
  alpine: "/images/home/species-snow-leopard.jpg",
};

function displayAnimalName(animal: Animal) {
  return isLatinText(animal.commonName)
    ? animal.commonName
    : animal.classification?.species || animal.scientificName;
}

export default function Home() {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [storageVersion, setStorageVersion] = useState(0);
  const [dayOffset, setDayOffset] = useState(0);
  const [indexedFeatured, setIndexedFeatured] = useState<Animal[]>([]);
  const [realmCounts, setRealmCounts] = useState<RealmCounts | null>(null);

  useEffect(() => {
    const handler = () => setStorageVersion((v) => v + 1);
    window.addEventListener("biblos-cache-updated", handler);
    return () => window.removeEventListener("biblos-cache-updated", handler);
  }, []);

  // Load real catalog counts & photo-verified popular species from local SQLite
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

  const heroPool = useMemo(() => {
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

  // Deterministic daily featured species (stable all day, user can cycle via "Next featured")
  const todaySeed = useMemo(() => {
    const d = new Date();
    const key = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    let hash = 0;
    for (let i = 0; i < key.length; i += 1) {
      hash = (hash << 5) - hash + key.charCodeAt(i);
      hash |= 0;
    }
    return Math.abs(hash);
  }, []);

  const featuredSpecies = useMemo(() => {
    if (heroPool.length === 0) return animals[0];
    return heroPool[(todaySeed + dayOffset) % heroPool.length];
  }, [heroPool, todaySeed, dayOffset]);

  const specimenStrip = useMemo(() => {
    const pool = heroPool.filter((a) => a.id !== featuredSpecies?.id);
    return pool.slice(0, 6);
  }, [heroPool, featuredSpecies]);

  const spotlightEcosystems = useMemo(() => ecosystems.slice(0, 6), []);
  const ecoSummaries = useWikipediaSummaries(spotlightEcosystems.map((e) => e.articleTitle));

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (trimmed) {
      navigate(`/species?q=${encodeURIComponent(trimmed)}`);
    } else {
      navigate("/species");
    }
  };

  const featuredBookmarked = featuredSpecies ? bookmarks.has(featuredSpecies.id) : false;

  return (
    <div className="relative min-h-full overflow-x-clip">
      {/* ── SECTION 1: LIVING SYSTEMS ASYMMETRIC EDITORIAL HERO ─────────────────── */}
      <section className="relative border-b border-[var(--border-hairline)] overflow-hidden">
        <div className="mx-auto grid max-w-[1680px] grid-cols-1 lg:grid-cols-[1.15fr_1fr] items-center gap-8 px-6 py-8 md:px-10 md:py-12">
          {/* Left: Immersive organic-framed natural-history cover photograph */}
          <div className="relative">
            <div className="relative aspect-[16/10] w-full overflow-hidden rounded-[2rem_2rem_6rem_2rem] border border-[var(--border-hairline)] shadow-[var(--shadow-panel)] bg-[var(--bg-dark-exhibit)]">
              <img
                src="/images/home/hero-african-lion.jpg"
                alt="African lion (Panthera leo) natural-history cover photograph"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#101814]/75 via-transparent to-transparent" />
              <div className="absolute bottom-4 left-5 right-5 flex items-end justify-between gap-3 text-[#F2F0E6]">
                <div>
                  <span className="text-[0.65rem] font-bold uppercase tracking-[0.2em] text-[#A5B8A2]">
                    Archival Plate · Living Systems
                  </span>
                  <p className="mt-0.5 text-sm font-medium">
                    African Lion{" "}
                    <span className="scientific-name text-[#E6E3D6]/85">Panthera leo</span>
                  </p>
                </div>
                <Link
                  to="/species/african-lion"
                  className="inline-flex items-center gap-1 rounded-full border border-white/25 bg-black/35 px-3 py-1 text-xs font-semibold text-white backdrop-blur-md hover:bg-[#CB5A42] hover:border-[#CB5A42] transition"
                >
                  Inspect <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            </div>
          </div>

          {/* Right: Editorial Display Title + Global Search + Real Index Stats */}
          <div className="relative z-10 flex flex-col items-start">
            <span className="eyebrow-label">Natural History Encyclopedia</span>
            <h1 className="mt-2 font-display text-[clamp(2.8rem,5.2vw,4.75rem)] font-extrabold leading-[0.95] tracking-[-0.04em] text-[var(--ink-primary)]">
              Life,
              <br />
              in every
              <br />
              form<span className="text-[var(--accent-primary)]">.</span>
            </h1>

            <p className="mt-4 max-w-md text-[0.96rem] leading-relaxed text-[var(--ink-secondary)]">
              A living desktop encyclopedia of Earth&apos;s organisms — from microscopic lineages
              and deep-sea habitats to prehistoric ecosystems.
            </p>

            {/* Primary Search Input */}
            <form onSubmit={handleHeroSearch} className="mt-6 flex w-full max-w-lg flex-col gap-3">
              <div className="flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1.5 pl-4 shadow-[var(--shadow-soft)] focus-within:border-[var(--accent-primary)] transition">
                <Search className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search for a species, clade, habitat, or era..."
                  className="min-w-0 flex-1 bg-transparent py-1.5 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]"
                />
                <button
                  type="submit"
                  className="primary-button !min-h-9 !px-4 text-xs shrink-0"
                >
                  Explore <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--ink-muted)]">
                <span className="font-semibold text-[var(--ink-secondary)]">Try:</span>
                {["Octopus", "Tyrannosaurus", "Snow Leopard", "Fungi", "Coral"].map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => navigate(`/species?q=${encodeURIComponent(term)}`)}
                    className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs text-[var(--ink-secondary)] hover:border-[var(--accent-primary)] hover:text-[var(--ink-primary)] transition cursor-pointer"
                  >
                    {term}
                  </button>
                ))}
              </div>
            </form>

            {/* Real Local Catalog Coverage Ribbon */}
            <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-[var(--border-hairline)] pt-4 text-xs text-[var(--ink-muted)]">
              <div>
                <span className="block text-base font-extrabold text-[var(--ink-primary)] tabular-nums">
                  {realmCounts ? realmCounts.total.toLocaleString() : "—"}
                </span>
                <span>Indexed local taxa</span>
              </div>
              <div className="h-7 w-px bg-[var(--border-hairline)]" />
              <div>
                <span className="block text-base font-extrabold text-[var(--ink-primary)] tabular-nums">
                  {ecosystems.length}
                </span>
                <span>Global biomes</span>
              </div>
              <div className="h-7 w-px bg-[var(--border-hairline)]" />
              <div>
                <span className="block text-base font-extrabold text-[var(--ink-primary)] tabular-nums">
                  {realmCounts ? realmCounts.prehistoric.toLocaleString() : "—"}
                </span>
                <span>Prehistoric records</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── SECTION 2: EXPLORE THE LIVING WORLD (TAXONOMY REALMS) ───────────────── */}
      <section className="relative border-b border-[var(--border-hairline)] overflow-hidden">
        {/* Decorative Skeletonized Leaf Margin Ornament (Non-evidentiary) */}
        <img
          src={EDITORIAL_ASSETS.leafSkeleton.filepath}
          alt=""
          aria-hidden="true"
          className="botanical-plate-subtle pointer-events-none hidden xl:block absolute -left-20 top-4 w-72 -rotate-12"
        />

        <div className="relative mx-auto max-w-[1680px] px-6 py-10 md:px-10">
          <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between mb-6">
            <div>
              <span className="eyebrow-label">Browse by Domain & Realm</span>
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

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            {REALM_CARDS.map((realm) => {
              const count = realmCounts ? realmCounts[realm.countKey] : null;
              return (
                <Link
                  key={realm.id}
                  to={realm.to}
                  className="group flex flex-col overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] transition hover:border-[var(--accent-primary)] hover:shadow-[var(--shadow-soft)]"
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-[var(--bg-surface-muted)]">
                    <img
                      src={realm.image}
                      alt={realm.title}
                      loading="lazy"
                      className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#101814]/65 via-transparent to-transparent" />
                    <span className="absolute bottom-2 left-2.5 rounded bg-[#101814]/75 px-2 py-0.5 text-[0.65rem] font-semibold text-[#F2F0E6] backdrop-blur-sm tabular-nums">
                      {count !== null ? `${count.toLocaleString()} taxa` : "Browse"}
                    </span>
                  </div>
                  <div className="flex flex-1 flex-col p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-base font-bold text-[var(--ink-primary)] group-hover:text-[var(--accent-primary)] transition">
                        {realm.title}
                      </h3>
                      <ArrowRight className="h-3.5 w-3.5 text-[var(--ink-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--accent-primary)]" />
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--ink-muted)]">
                      {realm.subtitle}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── SECTION 3: FEATURED SPECIES OF THE DAY (EDITORIAL SPLIT PLATE) ─────── */}
      {featuredSpecies && (
        <section className="relative border-b border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]/45 overflow-hidden">
          <img
            src={EDITORIAL_ASSETS.fernFrond.filepath}
            alt=""
            aria-hidden="true"
            className="botanical-plate-subtle pointer-events-none hidden lg:block absolute -right-14 -bottom-10 w-64 rotate-12"
          />

          <div className="relative mx-auto grid max-w-[1680px] grid-cols-1 lg:grid-cols-[1fr_1.15fr] items-center gap-8 px-6 py-11 md:px-10">
            <div className="flex flex-col items-start">
              <div className="flex items-center gap-3">
                <span className="eyebrow-label">Featured Species · Daily Selection</span>
                <button
                  type="button"
                  onClick={() => setDayOffset((n) => n + 1)}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-[0.7rem] font-semibold text-[var(--ink-secondary)] hover:border-[var(--accent-primary)] hover:text-[var(--ink-primary)] transition cursor-pointer"
                  title="Show another verified species from the local catalog"
                >
                  <RefreshCw className="h-3 w-3" /> Next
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

              {/* Verified Fact Strip */}
              <div className="mt-5 grid w-full max-w-lg grid-cols-3 gap-3 border-y border-[var(--border-hairline)] py-3.5 text-xs">
                <div>
                  <span className="block text-[0.65rem] font-bold uppercase tracking-[0.14em] text-[var(--ink-muted)]">
                    Classification
                  </span>
                  <span className="mt-0.5 block font-semibold text-[var(--ink-primary)] truncate">
                    {featuredSpecies.classification.className || featuredSpecies.classification.phylum || "Verified"}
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
                <Link
                  to={`/species/${featuredSpecies.id}`}
                  className="primary-button"
                >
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
                  <Bookmark className={`h-4 w-4 ${featuredBookmarked ? "fill-current text-[var(--accent-primary)]" : ""}`} />
                  {featuredBookmarked ? "Saved" : "Add to collection"}
                </button>
              </div>
            </div>

            {/* Right: Crisp Featured Specimen Photograph */}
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

      {/* ── SECTION 4: LIVING SPECIMEN CABINET STRIP ───────────────────────────── */}
      {specimenStrip.length > 0 && (
        <section className="relative border-b border-[var(--border-hairline)]">
          <div className="mx-auto max-w-[1680px] px-6 py-10 md:px-10">
            <div className="flex items-end justify-between gap-4 mb-5">
              <div>
                <span className="eyebrow-label">Specimen Cabinet</span>
                <h2 className="mt-1 text-2xl font-extrabold tracking-[-0.025em] text-[var(--ink-primary)]">
                  Curated entries from the local index
                </h2>
              </div>
              <Link
                to="/species"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--accent-primary)] hover:underline"
              >
                Full catalogue <ArrowRight className="h-4 w-4" />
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
        </section>
      )}

      {/* ── SECTION 5: NOCTURNAL EXHIBITS — TREE OF LIFE & DEEP TIME ───────────── */}
      <section className="border-b border-[var(--border-hairline)] bg-[var(--bg-dark-exhibit)] text-[#F2F0E6]">
        <div className="mx-auto max-w-[1680px] px-6 py-11 md:px-10">
          <div className="mb-6 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <span className="text-[0.68rem] font-bold uppercase tracking-[0.2em] text-[#C0A574]">
                Nocturnal Museum Exhibits
              </span>
              <h2 className="mt-1 text-2xl md:text-3xl font-extrabold tracking-[-0.025em] text-[#F2F0E6]">
                Trace evolution across clades, geography, and geological time.
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            {/* Exhibit 1: Tree of Life */}
            <Link
              to="/tree"
              className="group relative flex min-h-[16.5rem] flex-col justify-end overflow-hidden rounded-2xl border border-white/12 bg-[#16211B] p-6 transition hover:border-[#C0A574]"
            >
              <img
                src="/images/home/explore-tree-of-life.jpg"
                alt="Tree of Life exhibit"
                loading="lazy"
                className="absolute inset-0 h-full w-full object-cover opacity-45 transition duration-500 group-hover:scale-105 group-hover:opacity-55"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0B110E] via-[#0B110E]/60 to-transparent" />
              <div className="relative z-10">
                <span className="inline-flex items-center gap-1.5 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#A5B8A2]">
                  <GitFork className="h-3.5 w-3.5" /> Interactive Phylogeny
                </span>
                <h3 className="mt-1.5 text-2xl font-extrabold text-white">Tree of Life</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#D2D4CA]">
                  Pan, zoom, and trace lineages across Cladogram, Radial Canopy, and structured Taxonomic Outline modes.
                </p>
              </div>
            </Link>

            {/* Exhibit 2: Deep Time */}
            <Link
              to="/explorer?mode=deeptime"
              className="group relative flex min-h-[16.5rem] flex-col justify-end overflow-hidden rounded-2xl border border-white/12 bg-[#16211B] p-6 transition hover:border-[#CB5A42]"
            >
              <img
                src={EDITORIAL_ASSETS.deepTimeMesozoic.filepath}
                alt={EDITORIAL_ASSETS.deepTimeMesozoic.altText}
                loading="lazy"
                className="absolute inset-0 h-full w-full object-cover opacity-55 transition duration-500 group-hover:scale-105 group-hover:opacity-65"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0B110E] via-[#0B110E]/55 to-transparent" />
              <span className="absolute top-3 right-3 z-10 rounded bg-black/60 px-2 py-0.5 text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-[#E6E3D6]/85 backdrop-blur-sm">
                Artistic reconstruction
              </span>
              <div className="relative z-10">
                <span className="inline-flex items-center gap-1.5 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#C0A574]">
                  <History className="h-3.5 w-3.5" /> Geological Time
                </span>
                <h3 className="mt-1.5 text-2xl font-extrabold text-white">Deep Time</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#D2D4CA]">
                  Browse {realmCounts ? realmCounts.prehistoric.toLocaleString() : "hundreds of"} extinct fossil taxa across Paleozoic, Mesozoic, and Cenozoic eras.
                </p>
              </div>
            </Link>

            {/* Exhibit 3: Geographic Explorer */}
            <Link
              to="/explorer"
              className="group relative flex min-h-[16.5rem] flex-col justify-end overflow-hidden rounded-2xl border border-white/12 bg-[#16211B] p-6 transition hover:border-[#A5B8A2]"
            >
              <img
                src="/images/home/explore-atlas-earth.png"
                alt="Global geographic explorer"
                loading="lazy"
                className="absolute inset-0 h-full w-full object-cover opacity-50 transition duration-500 group-hover:scale-105 group-hover:opacity-60"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0B110E] via-[#0B110E]/60 to-transparent" />
              <div className="relative z-10">
                <span className="inline-flex items-center gap-1.5 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#A5B8A2]">
                  <Globe className="h-3.5 w-3.5" /> Spatial Atlas
                </span>
                <h3 className="mt-1.5 text-2xl font-extrabold text-white">Geographic Explorer</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#D2D4CA]">
                  Explore regional fauna across continents, traits, conservation tiers, and marine depth zones.
                </p>
              </div>
            </Link>
          </div>
        </div>
      </section>

      {/* ── SECTION 6: EXPLORE BY HABITAT ──────────────────────────────────────── */}
      <section className="relative border-b border-[var(--border-hairline)] overflow-hidden">
        <img
          src={EDITORIAL_ASSETS.diatomCells.filepath}
          alt=""
          aria-hidden="true"
          className="botanical-plate-subtle pointer-events-none hidden xl:block absolute -left-16 bottom-2 w-56"
        />

        <div className="relative mx-auto max-w-[1680px] px-6 py-10 md:px-10">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between mb-6">
            <div>
              <span className="eyebrow-label">Biomes & Ecosystems</span>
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
            {spotlightEcosystems.map((eco) => {
              const img =
                ecoSummaries[eco.articleTitle]?.thumbnailUrl ||
                HABITAT_FALLBACK_IMAGES[eco.id] ||
                "/images/home/ecosystem-tropical-rainforest.jpg";
              return (
                <Link
                  key={eco.id}
                  to={`/ecosystems/${eco.id}`}
                  className="group relative flex aspect-[4/3] flex-col justify-end overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-dark-exhibit)] p-3.5 transition hover:border-[var(--accent-primary)]"
                >
                  <img
                    src={img}
                    alt={eco.title}
                    loading="lazy"
                    className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0D1410]/90 via-[#0D1410]/25 to-transparent" />
                  <div className="relative z-10">
                    <h3 className="text-base font-bold text-white leading-tight">{eco.title}</h3>
                    <p className="mt-0.5 line-clamp-1 text-[0.7rem] text-[#D2D4CA]">
                      {eco.region}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── SECTION 7: PERSONAL FIELD JOURNAL ACTIVITY (ONLY REAL LOCAL DATA) ──── */}
      <section className="mx-auto max-w-[1680px] px-6 py-10 md:px-10">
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
                      <SpeciesImage animal={animal} className="h-full w-full" fitClassName="h-full w-full object-cover" />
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
                <div className="mt-3 flex flex-wrap gap-2">
                  <Link to="/species" className="ghost-button !min-h-8 !px-3 text-xs">
                    Browse Species Catalogue
                  </Link>
                  <Link to="/compare" className="ghost-button !min-h-8 !px-3 text-xs">
                    Compare Species
                  </Link>
                </div>
              </div>
            )}
          </div>

          {/* Local Library Summary & Tools */}
          <div className="flex flex-col justify-between rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
            <div>
              <span className="eyebrow-label">Workbench</span>
              <h3 className="mt-1 text-lg font-extrabold text-[var(--ink-primary)]">
                Research & Study Tools
              </h3>
              <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                <Link
                  to="/compare"
                  className="flex items-center gap-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 hover:border-[var(--accent-primary)] transition"
                >
                  <Layers className="h-4 w-4 text-[var(--accent-primary)] shrink-0" />
                  <div>
                    <p className="font-bold text-[var(--ink-primary)]">Compare Lab</p>
                    <p className="text-[var(--ink-muted)]">Traits & scale</p>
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
