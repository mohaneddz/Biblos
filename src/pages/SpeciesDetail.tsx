import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { openUrl } from "@tauri-apps/plugin-opener";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  Box,
  Compass,
  ExternalLink,
  FolderPlus,
  GitCompare,
  GitFork,
  Globe,
  Heart,
  Image as ImageIcon,
  KeyRound,
  Layers,
  MapPin,
  Play,
  RefreshCw,
  RotateCw,
  Ruler,
  Shield,
  Sparkles,
  Sun,
  Trees,
  Utensils,
} from "lucide-react";
import { AnimalCard } from "../components/AnimalCard";
import { ClassificationTree } from "../components/ClassificationTree";
import { FactGrid } from "../components/FactGrid";
import { SpeciesImage } from "../components/SpeciesImage";
import { AddToFolderModal } from "../components/AddToFolderModal";
import { EditorialOrnament } from "../components/EditorialOrnament";
import { useSpeciesMedia } from "../hooks/useSpeciesMedia";
import { clearAnimalMediaCache } from "../services/speciesMedia";
import { animalMap, animals } from "../data/animals";
import { findMatchingEcosystem } from "../data/ecosystems";
import {
  deleteSpeciesRecordOnly,
  getAllCachedSpecies,
  getBookmarkedSpecies,
  getCachedSpecies,
  getFavorites,
  pushRecentlyViewed,
  setCachedSpecies,
  toggleBookmark,
  toggleFavorite,
} from "../services/cache";
import {
  hydrateSpeciesProfile,
  hydrateSpeciesWithAI,
  previewAnimalFromHit,
  searchSpeciesLocal,
} from "../services/speciesStore";
import { hasYouTubeApiKey, searchSpeciesVideos } from "../services/youtubeService";
import type { Animal, SpeciesVideo } from "../types/animal";
import { toastService } from "../services/toastService";
import { reportError } from "../services/errorReporter";
import { isLatinText } from "../services/gbifService";

type ProfileTab = "overview" | "characteristics" | "evolution" | "gallery" | "videos" | "model3d";

function hasUnknownClassification(animal: Animal | null): boolean {
  if (!animal || !animal.classification) return true;
  const c = animal.classification;
  const fields = [c.kingdom, c.phylum, c.className, c.order, c.family, c.genus, c.species];
  return fields.some(
    (f) => !f || f.toLowerCase().trim() === "unknown" || f.toLowerCase().trim() === "n/a",
  );
}

async function fetchSimilarSpecies(currentAnimal: Animal): Promise<Animal[]> {
  const currentId = currentAnimal.id;
  const currentClass = currentAnimal.classification?.className?.toLowerCase() ?? "";
  const currentOrder = currentAnimal.classification?.order?.toLowerCase() ?? "";
  const currentFamily = currentAnimal.classification?.family?.toLowerCase() ?? "";
  const currentGenus = currentAnimal.classification?.genus?.toLowerCase() ?? "";
  const currentDiet = currentAnimal.diet?.toLowerCase() ?? "";
  const currentHabitats = new Set((currentAnimal.habitat ?? []).map((h) => h.toLowerCase()));
  const currentContinents = new Set((currentAnimal.continents ?? []).map((c) => c.toLowerCase()));

  let dbHits: Animal[] = [];
  try {
    const queryTerm = currentFamily || currentOrder || currentClass || currentAnimal.commonName;
    if (queryTerm && queryTerm.toLowerCase() !== "unknown") {
      const searchRes = await searchSpeciesLocal(queryTerm, 30);
      dbHits = searchRes.hits.map(previewAnimalFromHit);
    }
  } catch {
    // Graceful local fallback
  }

  const candidateMap = new Map<string, Animal>();
  [...animals, ...getAllCachedSpecies(), ...dbHits].forEach((a) => {
    if (a && a.id && a.id !== currentId && !candidateMap.has(a.id)) {
      candidateMap.set(a.id, a);
    }
  });

  const scored = [...candidateMap.values()].map((cand) => {
    let score = 0;
    if (cand.classification?.genus?.toLowerCase() === currentGenus && currentGenus) score += 100;
    if (cand.classification?.family?.toLowerCase() === currentFamily && currentFamily) score += 50;
    if (cand.classification?.order?.toLowerCase() === currentOrder && currentOrder) score += 25;
    if (cand.classification?.className?.toLowerCase() === currentClass && currentClass) score += 10;
    if (cand.diet?.toLowerCase() === currentDiet && currentDiet) score += 5;
    cand.habitat?.forEach((h) => {
      if (currentHabitats.has(h.toLowerCase())) score += 3;
    });
    cand.continents?.forEach((c) => {
      if (currentContinents.has(c.toLowerCase())) score += 3;
    });
    return { animal: cand, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const matched = scored.filter((s) => s.score > 0).map((s) => s.animal);
  if (matched.length >= 6) return matched;
  const fallback = animals.filter((a) => a.id !== currentId && !matched.some((m) => m.id === a.id));
  return [...matched, ...fallback];
}

function SpeciesDetailSkeleton() {
  return (
    <div className="page-frame animate-fade-in">
      <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr] rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
        <div className="aspect-[16/10] rounded-xl bg-[var(--bg-surface-muted)] animate-pulse" />
        <div className="space-y-4 py-2">
          <div className="h-3 w-48 rounded bg-[var(--bg-surface-muted)] animate-pulse" />
          <div className="h-10 w-3/4 rounded bg-[var(--bg-surface-muted)] animate-pulse" />
          <div className="h-5 w-1/2 rounded bg-[var(--bg-surface-muted)] animate-pulse" />
          <div className="h-24 w-full rounded bg-[var(--bg-surface-muted)] animate-pulse" />
        </div>
      </div>
    </div>
  );
}

export default function SpeciesDetail() {
  const navigate = useNavigate();
  const { id = "" } = useParams();
  const baseAnimal = animalMap.get(id);

  const [animal, setAnimal] = useState<Animal | null>(() => getCachedSpecies(id) ?? baseAnimal ?? null);
  const [loading, setLoading] = useState(() => !baseAnimal && (id.startsWith("gbif-") || id.startsWith("wiki-")));
  const [activeTab, setActiveTab] = useState<ProfileTab>("overview");
  const [favorites, setFavorites] = useState(() => getFavorites());
  const [bookmarks, setBookmarks] = useState(() => getBookmarkedSpecies());
  const [isFolderModalOpen, setIsFolderModalOpen] = useState(false);
  const [refreshingSection, setRefreshingSection] = useState<string | null>(null);
  const [localVideos, setLocalVideos] = useState<SpeciesVideo[]>(() => animal?.videos ?? []);
  const [currentVideoIndex, setCurrentVideoIndex] = useState(0);
  const [loadingVideos, setLoadingVideos] = useState(false);
  const [modelWireframe, setModelWireframe] = useState(false);
  const [modelAutoRotate, setModelAutoRotate] = useState(true);
  const [modelLighting, setModelLighting] = useState<"studio" | "museum">("studio");
  const [similarSpecies, setSimilarSpecies] = useState<Animal[]>([]);
  const [hasYtKey, setHasYtKey] = useState(() => hasYouTubeApiKey());

  const { gallery } = useSpeciesMedia(animal, "full");

  useEffect(() => {
    const sync = () => {
      setFavorites(getFavorites());
      setBookmarks(getBookmarkedSpecies());
      setHasYtKey(hasYouTubeApiKey());
    };
    window.addEventListener("biblos-cache-updated", sync);
    return () => window.removeEventListener("biblos-cache-updated", sync);
  }, []);

  useEffect(() => {
    if (!id) return;
    setActiveTab("overview");
    const cached = getCachedSpecies(id);
    const seeded = cached ?? animalMap.get(id) ?? null;
    setAnimal(seeded);
    pushRecentlyViewed(id);

    const needsClassification = hasUnknownClassification(seeded);
    const shouldHydrate =
      !seeded || seeded.partial || needsClassification || id.startsWith("gbif-") || id.startsWith("wiki-");
    if (!shouldHydrate) {
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(!seeded);
    void hydrateSpeciesProfile(id)
      .then(async (result) => {
        if (!active) return;
        const current = result.animal;
        setAnimal(current);
        setCachedSpecies(current);
        if (current.partial || hasUnknownClassification(current)) {
          try {
            const hydrated = await hydrateSpeciesWithAI(current);
            if (active) {
              setAnimal(hydrated);
              setCachedSpecies(hydrated);
            }
          } catch (err) {
            console.debug("Optional AI enrichment skipped:", err);
          }
        }
      })
      .catch((err) => {
        reportError(`Failed to load profile for "${id}"`, err);
        if (active) setAnimal(seeded);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  useEffect(() => {
    if (!animal) return;
    let active = true;
    void fetchSimilarSpecies(animal).then((list) => {
      if (active) setSimilarSpecies(list.slice(0, 6));
    });
    return () => {
      active = false;
    };
  }, [animal]);

  useEffect(() => {
    setLocalVideos(animal?.videos ?? []);
    setCurrentVideoIndex(0);
  }, [animal]);

  useEffect(() => {
    if (activeTab !== "videos" || !animal) return;
    if (localVideos.length > 0 || (animal.videos && animal.videos.length > 0)) return;
    // Never show a loading state or query YouTube when no YouTube Data API key is configured
    if (!hasYouTubeApiKey()) {
      setLoadingVideos(false);
      return;
    }
    let active = true;
    setLoadingVideos(true);
    void searchSpeciesVideos(animal.commonName, animal.scientificName)
      .then((vids) => {
        if (!active) return;
        setLocalVideos(vids);
        if (vids.length > 0) {
          const updated = { ...animal, videos: vids };
          setAnimal(updated);
          setCachedSpecies(updated);
        }
      })
      .finally(() => {
        if (active) setLoadingVideos(false);
      });
    return () => {
      active = false;
    };
  }, [activeTab, animal, hasYtKey, localVideos.length]);

  const primaryEcosystem = useMemo(
    () => (animal ? findMatchingEcosystem(animal) : null),
    [animal],
  );

  const ornamentContext = useMemo(
    () =>
      animal
        ? {
            realm: animal.realm ?? undefined,
            isExtinct: animal.isExtinct,
            habitat: animal.habitat,
          }
        : undefined,
    [animal],
  );

  async function handleResetAndReenrich() {
    if (!animal) return;
    setRefreshingSection("all");
    const prevAnimal = animal;
    try {
      deleteSpeciesRecordOnly(id);
      clearAnimalMediaCache(id);
      const next = await hydrateSpeciesProfile(id, true);
      const merged: Animal = {
        ...next.animal,
        // Preserve verified local DB traits & media if remote hydration returned Unknown/empty
        habitat:
          next.animal.habitat.length > 0 && next.animal.habitat[0] !== "Unknown"
            ? next.animal.habitat
            : prevAnimal.habitat,
        diet: next.animal.diet && next.animal.diet !== "Unknown" ? next.animal.diet : prevAnimal.diet,
        activityPattern:
          next.animal.activityPattern && next.animal.activityPattern !== "Unknown"
            ? next.animal.activityPattern
            : prevAnimal.activityPattern,
        weightKg: next.animal.weightKg ?? prevAnimal.weightKg ?? null,
        averageLifespanYears: next.animal.averageLifespanYears ?? prevAnimal.averageLifespanYears ?? null,
        topSpeedKmh: next.animal.topSpeedKmh ?? prevAnimal.topSpeedKmh ?? null,
        size: {
          lengthCm: next.animal.size?.lengthCm ?? prevAnimal.size?.lengthCm ?? null,
          heightCm: next.animal.size?.heightCm ?? prevAnimal.size?.heightCm ?? null,
          wingspanCm: next.animal.size?.wingspanCm ?? prevAnimal.size?.wingspanCm ?? null,
        },
        geologicalEra: next.animal.geologicalEra ?? prevAnimal.geologicalEra ?? null,
        depthZone: next.animal.depthZone ?? prevAnimal.depthZone ?? null,
        heroImage: prevAnimal.heroImage || next.animal.heroImage || null,
        images: prevAnimal.images.length > 0 ? prevAnimal.images : next.animal.images,
      };
      setAnimal(merged);
      setCachedSpecies(merged);

      // AI enrichment is optional — never fail the whole refresh if Groq is unavailable
      try {
        const hydrated = await hydrateSpeciesWithAI(merged);
        const finalAnimal: Animal = {
          ...hydrated,
          heroImage: merged.heroImage || hydrated.heroImage || null,
          images: merged.images.length > 0 ? merged.images : hydrated.images,
        };
        setAnimal(finalAnimal);
        setCachedSpecies(finalAnimal);
        toastService.success(`Updated record for "${finalAnimal.commonName}"`);
      } catch {
        toastService.success(`Refreshed record for "${merged.commonName}"`);
      }
    } catch (err) {
      reportError(`Failed to refresh profile for "${prevAnimal.commonName}"`, err);
    } finally {
      setRefreshingSection(null);
    }
  }

  async function handleOpenExternal(url: string) {
    try {
      if ("__TAURI_INTERNALS__" in window) {
        await openUrl(url);
      } else {
        window.open(url, "_blank", "noopener,noreferrer");
      }
    } catch {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  }

  if (loading && !animal) {
    return <SpeciesDetailSkeleton />;
  }

  if (!animal) {
    return (
      <div className="page-frame">
        <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-8 text-center">
          <h1 className="page-title">Species record not found</h1>
          <p className="mt-2 text-sm text-[var(--ink-muted)]">
            The requested record is not currently in the local encyclopedia index.
          </p>
          <Link to="/species" className="primary-button mt-5 inline-flex">
            Return to Species Catalogue
          </Link>
        </section>
      </div>
    );
  }

  const displayName = isLatinText(animal.commonName)
    ? animal.commonName
    : animal.classification?.species || animal.scientificName;
  const isFavorite = favorites.includes(animal.id);
  const isBookmarked = bookmarks.includes(animal.id);

  const breadcrumbs = [
    animal.classification.kingdom,
    animal.classification.phylum,
    animal.classification.className,
    animal.classification.order,
    animal.classification.family,
    animal.classification.genus,
  ].filter((x) => x && x !== "Unknown");

  const activeVideo = localVideos[currentVideoIndex];

  return (
    <div className="page-frame relative">
      {/* Replaceable contextual botanical/fossil margin accent (non-evidentiary) */}
      <EditorialOrnament
        slot="profile-context-margin"
        context={ornamentContext}
        className="hidden xl:block fixed right-6 bottom-6 w-48 opacity-20 z-0"
      />

      {/* Top Breadcrumb & Back Strip */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--accent-primary)] transition cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back
        </button>

        <nav aria-label="Taxonomic lineage" className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--ink-muted)]">
          {breadcrumbs.map((rank, idx) => (
            <span key={`${rank}-${idx}`} className="inline-flex items-center gap-1.5">
              {idx > 0 && <span className="opacity-45">›</span>}
              <Link
                to={`/species?q=${encodeURIComponent(rank)}`}
                className="hover:text-[var(--accent-primary)] transition"
              >
                {rank}
              </Link>
            </span>
          ))}
          <span className="opacity-45">›</span>
          <span className="scientific-name font-semibold text-[var(--ink-primary)]">
            {animal.scientificName}
          </span>
        </nav>
      </div>

      {/* ── FLAGSHIP EDITORIAL PLATE HERO (matches 03_Species_Profile.png) ──────── */}
      <section className="relative z-10 grid grid-cols-1 lg:grid-cols-[1.12fr_1fr] items-stretch rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] overflow-hidden shadow-[var(--shadow-panel)]">
        {/* Left: Consistent-Height Specimen Photograph */}
        <div className="relative h-[16rem] sm:h-[21rem] lg:h-full lg:min-h-[24rem] lg:max-h-[30rem] overflow-hidden bg-[var(--bg-dark-exhibit)]">
          <SpeciesImage
            animal={animal}
            allowLiveFetch
            className="h-full w-full"
            fitClassName="h-full w-full object-cover object-center"
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#101814]/80 to-transparent" />
          <div className="absolute bottom-3 left-4 right-4 flex flex-wrap items-center justify-between gap-2 text-[0.7rem] text-[#E6E3D6]/90">
            <div className="flex flex-wrap items-center gap-1.5">
              {animal.isExtinct && (
                <span className="rounded bg-[#CB5A42] px-2 py-0.5 font-bold uppercase tracking-[0.12em] text-white">
                  Extinct {animal.geologicalEra ? `· ${animal.geologicalEra}` : ""}
                </span>
              )}
              {animal.depthZone && (
                <span className="rounded bg-[#18211F]/80 px-2 py-0.5 font-semibold backdrop-blur-sm">
                  {animal.depthZone}
                </span>
              )}
            </div>
            {(animal.imageCredit || animal.imageLicense) && (
              <span className="rounded bg-black/55 px-2 py-0.5 backdrop-blur-sm">
                {[animal.imageCredit, animal.imageLicense].filter(Boolean).join(" · ")}
              </span>
            )}
          </div>
        </div>

        {/* Right: Identity, Actions & Quick Facts */}
        <div className="flex flex-col justify-between p-6 lg:p-7">
          <div>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h1 className="font-display text-3xl sm:text-4xl font-extrabold leading-[1.02] tracking-[-0.03em] text-[var(--ink-primary)]">
                  {displayName}
                </h1>
                <p className="mt-1.5 text-lg sm:text-xl scientific-name text-[var(--ink-muted)]">
                  {animal.scientificName}
                </p>
                <div className="mt-3 h-1 w-12 rounded-full bg-[var(--accent-primary)]" />
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    toggleBookmark(animal.id);
                    toastService.success(isBookmarked ? "Removed bookmark" : "Bookmarked");
                  }}
                  className="ghost-button !rounded-lg !min-h-9 !px-3 text-xs"
                >
                  <Bookmark className={`h-3.5 w-3.5 ${isBookmarked ? "fill-current text-[var(--accent-primary)]" : ""}`} />
                  {isBookmarked ? "Bookmarked" : "Bookmark"}
                </button>
                <Link
                  to={`/compare?left=${encodeURIComponent(animal.id)}`}
                  className="ghost-button !rounded-lg !min-h-9 !px-3 text-xs"
                >
                  <GitCompare className="h-3.5 w-3.5" /> Compare
                </Link>
              </div>
            </div>

            <p className="mt-4 text-sm leading-7 text-[var(--ink-secondary)]">
              {animal.shortDescription}
            </p>

            {/* Quick Facts Ledger */}
            <dl className="mt-5 divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)] text-xs">
              <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] py-2.5 gap-2">
                <dt className="flex items-center gap-1.5 font-bold uppercase tracking-[0.1em] text-[0.65rem] text-[var(--ink-muted)]">
                  <MapPin className="h-3.5 w-3.5 text-[var(--accent-primary)]" /> Habitat
                </dt>
                <dd className="text-[var(--ink-primary)] font-medium">
                  {animal.habitat.length > 0 ? animal.habitat.join(", ") : "Unknown"}
                </dd>
              </div>
              <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] py-2.5 gap-2">
                <dt className="flex items-center gap-1.5 font-bold uppercase tracking-[0.1em] text-[0.65rem] text-[var(--ink-muted)]">
                  <Shield className="h-3.5 w-3.5 text-[var(--accent-eucalyptus-deep)]" /> Conservation
                </dt>
                <dd className="font-semibold text-[var(--ink-primary)]">
                  {animal.conservationStatus || "Unassessed"}
                </dd>
              </div>
              <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] py-2.5 gap-2">
                <dt className="flex items-center gap-1.5 font-bold uppercase tracking-[0.1em] text-[0.65rem] text-[var(--ink-muted)]">
                  <Layers className="h-3.5 w-3.5 text-[var(--accent-primary)]" /> Ecology
                </dt>
                <dd className="text-[var(--ink-secondary)]">
                  {[animal.diet, animal.activityPattern].filter((x) => x && x !== "Unknown").join(" · ") || "Unknown"}
                </dd>
              </div>
            </dl>
          </div>

          {/* Secondary Utility Actions */}
          <div className="mt-5 flex flex-wrap items-center gap-2 pt-2">
            <Link
              to={`/ai?species=${encodeURIComponent(displayName)}`}
              className="primary-button !rounded-lg !min-h-9 !px-3.5 text-xs"
            >
              <Sparkles className="h-3.5 w-3.5" /> Ask AI Naturalist
            </Link>
            <button
              type="button"
              onClick={() => {
                toggleFavorite(animal.id);
                toastService.success(isFavorite ? "Removed from favorites" : "Added to favorites");
              }}
              className="ghost-button !rounded-lg !min-h-9 !px-3 text-xs"
            >
              <Heart className={`h-3.5 w-3.5 ${isFavorite ? "fill-current text-[var(--accent-primary)]" : ""}`} />
              {isFavorite ? "Favorited" : "Favorite"}
            </button>
            <button
              type="button"
              onClick={() => setIsFolderModalOpen(true)}
              className="ghost-button !rounded-lg !min-h-9 !px-3 text-xs"
            >
              <FolderPlus className="h-3.5 w-3.5" /> Add to Folder
            </button>
            {primaryEcosystem && (
              <Link
                to={`/ecosystems/${primaryEcosystem.id}`}
                className="ghost-button !rounded-lg !min-h-9 !px-3 text-xs"
              >
                <Compass className="h-3.5 w-3.5" /> {primaryEcosystem.title}
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* ── EDITORIAL SECTION TABS ─────────────────────────────────────────────── */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-3">
        <div role="tablist" aria-label="Species profile sections" className="flex flex-wrap gap-1.5">
          {(
            [
              ["overview", "Overview", BookOpen],
              ["characteristics", "Characteristics & Scale", Ruler],
              ["evolution", "Taxonomy & Relatives", GitFork],
              ["gallery", `Gallery (${gallery.length})`, ImageIcon],
              ["videos", localVideos.length > 0 ? `Videos (${localVideos.length})` : "Videos", Play],
              ["model3d", "3D Model", Box],
            ] as const
          ).map(([tabKey, tabLabel, TabIcon]) => (
            <button
              key={tabKey}
              type="button"
              role="tab"
              aria-selected={activeTab === tabKey}
              onClick={() => setActiveTab(tabKey)}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold transition cursor-pointer ${
                activeTab === tabKey
                  ? "bg-[var(--accent-primary)] text-white shadow-sm"
                  : "text-[var(--ink-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--ink-primary)]"
              }`}
            >
              <TabIcon className="h-3.5 w-3.5 shrink-0" />
              <span>{tabLabel}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => void handleResetAndReenrich()}
          disabled={refreshingSection === "all"}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--accent-primary)] transition cursor-pointer disabled:opacity-50"
          title="Refresh record from GBIF, Wikipedia, and AI enrichment"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshingSection === "all" ? "animate-spin" : ""}`} />
          Refresh record
        </button>
      </div>

      {/* ── TAB CONTENT ────────────────────────────────────────────────────────── */}
      {activeTab === "overview" && (
        <div className="relative z-10 grid grid-cols-1 gap-6 lg:grid-cols-[1.55fr_1fr] items-start">
          {/* Main Editorial Column */}
          <div className="space-y-6">
            <article className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
              <h2 className="text-xl font-extrabold tracking-[-0.02em] text-[var(--ink-primary)]">
                Biology & Natural History
              </h2>
              <p className="mt-3 text-sm leading-7 text-[var(--ink-secondary)] whitespace-pre-line">
                {animal.detailedDescription || animal.shortDescription}
              </p>

              {animal.habitat.length > 0 && (
                <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-[var(--border-hairline)] pt-4">
                  <span className="text-[0.68rem] font-bold uppercase tracking-[0.14em] text-[var(--ink-muted)] mr-1">
                    Habitats:
                  </span>
                  {animal.habitat.map((h) => (
                    <Link
                      key={h}
                      to={`/species?habitat=${encodeURIComponent(h)}`}
                      className="tag-chip"
                    >
                      {h}
                    </Link>
                  ))}
                </div>
              )}
            </article>

            {animal.coolFacts && animal.coolFacts.length > 0 && (
              <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
                <h2 className="text-xl font-extrabold tracking-[-0.02em] text-[var(--ink-primary)]">
                  Key Adaptations & Field Notes
                </h2>
                <ul className="mt-3 space-y-2.5 text-sm leading-6 text-[var(--ink-secondary)]">
                  {animal.coolFacts.map((fact, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent-primary)]" />
                      <span>{fact}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          {/* Right Sidebar: Range, Related Species, Sources */}
          <aside className="space-y-5">
            {/* Geographic Range Summary */}
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
              <h3 className="text-base font-extrabold text-[var(--ink-primary)]">Geographic Range</h3>
              {animal.continents.length > 0 ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  {animal.continents.map((continent) => (
                    <Link
                      key={continent}
                      to={`/explorer?continent=${encodeURIComponent(continent)}`}
                      className="tag-chip"
                    >
                      {continent}
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-xs text-[var(--ink-muted)]">
                  Regional range records have not yet been verified for this taxon.
                </p>
              )}
              <p className="mt-3 text-[0.72rem] text-[var(--ink-muted)]">
                Continental distribution reflects recorded occurrence metadata from GBIF and curated entries.
              </p>
            </div>

            {/* Related Species */}
            {similarSpecies.length > 0 && (
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-base font-extrabold text-[var(--ink-primary)]">Related Taxa</h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab("evolution")}
                    className="text-xs font-semibold text-[var(--accent-primary)] hover:underline cursor-pointer"
                  >
                    See all
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  {similarSpecies.slice(0, 3).map((rel) => (
                    <Link
                      key={rel.id}
                      to={`/species/${rel.id}`}
                      className="group flex flex-col overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--accent-primary)] transition"
                    >
                      <div className="aspect-square w-full overflow-hidden">
                        <SpeciesImage
                          animal={rel}
                          className="h-full w-full"
                          fitClassName="h-full w-full object-cover group-hover:scale-105 transition duration-300"
                        />
                      </div>
                      <div className="p-1.5">
                        <p className="truncate text-[0.72rem] font-bold text-[var(--ink-primary)]">
                          {isLatinText(rel.commonName) ? rel.commonName : rel.scientificName}
                        </p>
                        <p className="truncate text-[0.65rem] scientific-name text-[var(--ink-muted)]">
                          {rel.scientificName}
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {/* Sources & Citations */}
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
              <h3 className="flex items-center gap-2 text-base font-extrabold text-[var(--ink-primary)]">
                <BookOpen className="h-4 w-4 text-[var(--accent-primary)]" /> Sources & Citations
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-muted)]">
                Taxonomic backbone and verified summaries compiled from GBIF, iNaturalist, PBDB (fossil taxa), and Wikipedia.
              </p>
              {animal.sourceUrls && animal.sourceUrls.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {animal.sourceUrls.slice(0, 4).map((url) => {
                    let host = "Reference";
                    try {
                      host = new URL(url).hostname.replace(/^www\./, "");
                    } catch {
                      host = "Source";
                    }
                    return (
                      <button
                        key={url}
                        type="button"
                        onClick={() => void handleOpenExternal(url)}
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs font-medium text-[var(--ink-secondary)] hover:border-[var(--accent-primary)] hover:text-[var(--ink-primary)] transition cursor-pointer"
                      >
                        {host} <ExternalLink className="h-3 w-3" />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </aside>
        </div>
      )}

      {activeTab === "characteristics" && (
        <div className="relative z-10 space-y-6">
          <FactGrid animal={animal} />

          {/* Ecological & Behavioral Profile */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.14em] text-[var(--ink-muted)]">
                <Utensils className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                Dietary Profile
              </div>
              <p className="mt-2 text-base font-extrabold text-[var(--ink-primary)]">
                {animal.diet || "—"}
              </p>
            </div>
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.14em] text-[var(--ink-muted)]">
                <Sun className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                Activity Rhythm
              </div>
              <p className="mt-2 text-base font-extrabold text-[var(--ink-primary)]">
                {animal.activityPattern || "—"}
              </p>
            </div>
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.14em] text-[var(--ink-muted)]">
                <Trees className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                Habitats
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {(animal.habitat.length > 0 ? animal.habitat : ["—"]).map((h) => (
                  <span key={h} className="tag-chip text-[0.72rem]">
                    {h}
                  </span>
                ))}
              </div>
            </div>
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.14em] text-[var(--ink-muted)]">
                <Globe className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                Geographic Range
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {(animal.continents.length > 0 ? animal.continents : ["—"]).map((c) => (
                  <span key={c} className="tag-chip text-[0.72rem]">
                    {c}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === "evolution" && (
        <div className="relative z-10 grid grid-cols-1 gap-6 lg:grid-cols-[0.9fr_1.4fr] items-start">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="inline-flex items-center gap-2 text-xl font-extrabold text-[var(--ink-primary)]">
                <GitFork className="h-4.5 w-4.5 text-[var(--accent-primary)]" />
                Classification Lineage
              </h2>
              <span className="text-xs font-semibold text-[var(--ink-muted)]">
                7-rank hierarchy
              </span>
            </div>
            <ClassificationTree animal={animal} />
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="inline-flex items-center gap-2 text-xl font-extrabold text-[var(--ink-primary)]">
                <Layers className="h-4.5 w-4.5 text-[var(--accent-primary)]" />
                Taxonomically Related Species
              </h2>
              <Link
                to="/tree"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-primary)] hover:underline"
              >
                Open Tree of Life <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {similarSpecies.map((rel) => (
                <AnimalCard key={rel.id} animal={rel} compact />
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === "gallery" && (
        <div className="relative z-10 space-y-6">
          {/* Open-license Reference Gallery */}
          <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-[var(--ink-primary)] mb-4">
              <ImageIcon className="h-4 w-4 text-[var(--accent-primary)]" /> Verified Reference Gallery
            </h2>
            {gallery.length > 0 ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {gallery.map((asset) => (
                  <figure
                    key={asset.url}
                    className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]"
                  >
                    <div className="aspect-[16/10] w-full overflow-hidden">
                      <img
                        src={asset.url}
                        alt={displayName}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <figcaption className="p-2.5 text-[0.72rem] text-[var(--ink-muted)] truncate">
                      {asset.attribution || asset.source || "Open-license natural history archive"}
                    </figcaption>
                  </figure>
                ))}
              </div>
            ) : (
              <p className="text-sm text-[var(--ink-muted)]">
                No additional open-license gallery photographs are currently cached for this taxon.
              </p>
            )}
          </section>
        </div>
      )}

      {activeTab === "videos" && (
        <div className="relative z-10 space-y-6">
          <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h2 className="flex items-center gap-2 text-lg font-extrabold text-[var(--ink-primary)]">
                <Play className="h-4 w-4 text-[var(--accent-primary)]" /> Natural History Videos
              </h2>
              <button
                type="button"
                onClick={() =>
                  void handleOpenExternal(
                    `https://www.youtube.com/results?search_query=${encodeURIComponent(
                      `${displayName} ${animal.scientificName} wildlife documentary`,
                    )}`,
                  )
                }
                className="ghost-button !min-h-8 !px-3 text-xs"
              >
                Search on YouTube <ExternalLink className="h-3 w-3" />
              </button>
            </div>

            {activeVideo ? (
              <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.65fr)_23rem] items-start">
                {/* Main Cinema Theater Player */}
                <div className="space-y-3.5 min-w-0">
                  <div className="aspect-video w-full overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[#0b100d] shadow-[var(--shadow-panel)]">
                    <iframe
                      src={`https://www.youtube.com/embed/${activeVideo.youtubeId}`}
                      title={activeVideo.title}
                      className="h-full w-full"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  </div>

                  {/* Now Playing Control Strip */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-primary-soft)] px-2 py-0.5 text-[0.65rem] font-extrabold uppercase tracking-[0.12em] text-[var(--accent-primary)]">
                          <Play className="h-2.5 w-2.5 fill-current" /> Now Playing
                        </span>
                        <span className="text-[0.72rem] font-medium text-[var(--ink-muted)] truncate">
                          {activeVideo.channelName || "Natural History Documentary"}
                          {activeVideo.duration ? ` · ${activeVideo.duration}` : ""}
                        </span>
                      </div>
                      <p className="text-sm font-extrabold text-[var(--ink-primary)] line-clamp-2">
                        {activeVideo.title}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {localVideos.length > 1 && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setCurrentVideoIndex((i) => (i - 1 + localVideos.length) % localVideos.length)
                            }
                            className="ghost-button !rounded-lg !min-h-8 !px-2.5 text-xs"
                          >
                            Prev
                          </button>
                          <span className="px-1.5 text-xs font-mono font-semibold text-[var(--ink-muted)] tabular-nums">
                            {currentVideoIndex + 1}/{localVideos.length}
                          </span>
                          <button
                            type="button"
                            onClick={() => setCurrentVideoIndex((i) => (i + 1) % localVideos.length)}
                            className="ghost-button !rounded-lg !min-h-8 !px-2.5 text-xs"
                          >
                            Next
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          void handleOpenExternal(`https://www.youtube.com/watch?v=${activeVideo.youtubeId}`)
                        }
                        className="primary-button !rounded-lg !min-h-8 !px-3 text-xs"
                      >
                        YouTube <ExternalLink className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Right Playlist Rail with Real Thumbnails */}
                {localVideos.length > 1 && (
                  <aside className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 xl:max-h-[34rem] flex flex-col">
                    <div className="flex items-center justify-between px-1 pb-2.5 mb-2 border-b border-[var(--border-hairline)]">
                      <span className="text-[0.7rem] font-extrabold uppercase tracking-[0.14em] text-[var(--ink-primary)]">
                        Documentary Queue
                      </span>
                      <span className="font-mono text-[0.7rem] font-semibold text-[var(--ink-muted)]">
                        {localVideos.length} clips
                      </span>
                    </div>
                    <div className="grid gap-2 overflow-y-auto pr-1">
                      {localVideos.map((vid, idx) => {
                        const isPlaying = idx === currentVideoIndex;
                        return (
                          <button
                            key={vid.youtubeId}
                            type="button"
                            onClick={() => setCurrentVideoIndex(idx)}
                            className={`group flex items-center gap-2.5 rounded-xl border p-2 text-left transition cursor-pointer ${
                              isPlaying
                                ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] shadow-xs"
                                : "border-transparent bg-[var(--bg-surface)] hover:border-[var(--border-strong)]"
                            }`}
                          >
                            <div className="relative h-14 w-24 shrink-0 overflow-hidden rounded-lg bg-[#0b100d]">
                              <img
                                src={`https://i.ytimg.com/vi/${vid.youtubeId}/mqdefault.jpg`}
                                alt={vid.title}
                                loading="lazy"
                                className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                              />
                              <div className="absolute inset-0 flex items-center justify-center bg-black/25">
                                <span
                                  className={`flex h-6 w-6 items-center justify-center rounded-full ${
                                    isPlaying
                                      ? "bg-[var(--accent-primary)] text-white"
                                      : "bg-black/60 text-white/90 group-hover:bg-[var(--accent-primary)]"
                                  } transition`}
                                >
                                  <Play className="h-3 w-3 fill-current ml-0.5" />
                                </span>
                              </div>
                            </div>
                            <div className="min-w-0 flex-1">
                              <p
                                className={`text-xs font-bold leading-snug line-clamp-2 ${
                                  isPlaying ? "text-[var(--ink-primary)]" : "text-[var(--ink-secondary)] group-hover:text-[var(--ink-primary)]"
                                }`}
                              >
                                {vid.title}
                              </p>
                              <p className="mt-1 text-[0.68rem] text-[var(--ink-muted)] truncate">
                                {vid.channelName || vid.type || "Documentary"}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </aside>
                )}
              </div>
            ) : !hasYtKey ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] p-6">
                <div className="flex items-start gap-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]">
                    <KeyRound className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="text-sm font-bold text-[var(--ink-primary)]">
                      YouTube Data API key not configured
                    </h3>
                    <p className="mt-1 max-w-xl text-xs leading-relaxed text-[var(--ink-secondary)]">
                      Embedded wildlife documentary search is paused until you add a free YouTube Data API v3 key in Settings. You can also search YouTube directly in your browser anytime.
                    </p>
                  </div>
                </div>
                <Link
                  to="/settings"
                  className="primary-button shrink-0 !rounded-lg !min-h-9 !px-4 text-xs"
                >
                  Open Settings <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            ) : loadingVideos ? (
              <p className="text-sm text-[var(--ink-muted)]">Searching documentary clips for {displayName}...</p>
            ) : (
              <p className="text-sm text-[var(--ink-muted)]">
                No verified documentary clips were returned for <span className="scientific-name">{animal.scientificName}</span>. Try opening a YouTube search in your browser above.
              </p>
            )}
          </section>
        </div>
      )}

      {activeTab === "model3d" && (
        <div className="relative z-10 space-y-6">
          <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] overflow-hidden">
            {/* Viewer Top Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <Box className="h-4 w-4 text-[var(--accent-primary)]" />
                <h2 className="text-base font-extrabold text-[var(--ink-primary)]">
                  3D Specimen Stage
                </h2>
                <span className="rounded-full border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-0.5 text-[0.65rem] font-bold uppercase tracking-[0.14em] text-[var(--ink-muted)]">
                  Preview Shell · Not Wired Yet
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setModelAutoRotate((v) => !v)}
                  className={`ghost-button !rounded-lg !min-h-8 !px-3 text-xs ${
                    modelAutoRotate ? "!border-[var(--accent-primary)] !text-[var(--accent-primary)]" : ""
                  }`}
                >
                  <RotateCw className="h-3.5 w-3.5" /> Turntable {modelAutoRotate ? "On" : "Off"}
                </button>
                <button
                  type="button"
                  onClick={() => setModelWireframe((v) => !v)}
                  className={`ghost-button !rounded-lg !min-h-8 !px-3 text-xs ${
                    modelWireframe ? "!border-[var(--accent-primary)] !text-[var(--accent-primary)]" : ""
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" /> {modelWireframe ? "Wireframe" : "Solid"}
                </button>
                <button
                  type="button"
                  onClick={() => setModelLighting((m) => (m === "studio" ? "museum" : "studio"))}
                  className="ghost-button !rounded-lg !min-h-8 !px-3 text-xs"
                >
                  <Sun className="h-3.5 w-3.5" /> {modelLighting === "studio" ? "Studio Light" : "Museum Spot"}
                </button>
              </div>
            </div>

            {/* Museum Turntable Viewport Placeholder */}
            <div className="grid grid-cols-1 lg:grid-cols-[1.55fr_0.85fr]">
              <div
                className="relative flex min-h-[24rem] flex-col items-center justify-center overflow-hidden p-8 text-center"
                style={{
                  background:
                    modelLighting === "studio"
                      ? "radial-gradient(circle at 50% 42%, var(--bg-surface-muted) 0%, var(--bg-canvas) 75%)"
                      : "radial-gradient(circle at 50% 38%, rgba(24, 33, 31, 0.92) 0%, #101814 80%)",
                }}
              >
                {/* Perspective specimen grid */}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 420 220"
                  className="pointer-events-none absolute inset-x-0 bottom-0 w-full h-44 opacity-30"
                >
                  <ellipse
                    cx="210"
                    cy="152"
                    rx="165"
                    ry="40"
                    fill="none"
                    stroke="var(--accent-primary)"
                    strokeWidth="1.2"
                    strokeDasharray={modelWireframe ? "3 3" : "none"}
                  />
                  <ellipse
                    cx="210"
                    cy="152"
                    rx="110"
                    ry="26"
                    fill="none"
                    stroke="var(--ink-muted)"
                    strokeWidth="0.9"
                    strokeDasharray="4 4"
                  />
                  <line x1="45" y1="152" x2="375" y2="152" stroke="var(--ink-muted)" strokeWidth="0.8" />
                  <line x1="210" y1="112" x2="210" y2="192" stroke="var(--ink-muted)" strokeWidth="0.8" />
                </svg>

                {/* Stylized wireframe/solid specimen cube emblem */}
                <div
                  className={`relative z-10 flex h-28 w-28 items-center justify-center rounded-2xl border ${
                    modelWireframe
                      ? "border-dashed border-[var(--accent-primary)] bg-transparent"
                      : "border-[var(--border-strong)] bg-[var(--bg-surface)]/85 shadow-lg backdrop-blur-sm"
                  } transition duration-500 ${modelAutoRotate ? "hover:rotate-12" : ""}`}
                >
                  <Box
                    className={`h-12 w-12 ${
                      modelLighting === "museum" ? "text-[#E6E3D6]" : "text-[var(--accent-primary)]"
                    }`}
                  />
                </div>

                <h3
                  className={`relative z-10 mt-5 font-display text-xl font-semibold ${
                    modelLighting === "museum" ? "text-[#FAF8F2]" : "text-[var(--ink-primary)]"
                  }`}
                >
                  {displayName} — Interactive 3D Specimen
                </h3>
                <p
                  className={`relative z-10 mt-1.5 max-w-md text-xs leading-relaxed ${
                    modelLighting === "museum" ? "text-[#E6E3D6]/80" : "text-[var(--ink-secondary)]"
                  }`}
                >
                  No verified 3D scan (<code className="font-mono">.glb</code> / <code className="font-mono">.gltf</code>) is linked for{" "}
                  <span className="scientific-name">{animal.scientificName}</span> yet. This stage is ready to wire up Three.js / Sketchfab / MorphoSource museum scans.
                </p>

                <div className="relative z-10 mt-5 flex flex-wrap justify-center gap-2 text-[0.7rem]">
                  <span className="tag-chip">Format: glTF 2.0 / GLB</span>
                  <span className="tag-chip">Orbit + Zoom Ready</span>
                  <span className="tag-chip">True-Scale Reference</span>
                </div>
              </div>

              {/* Right Specimen Morphometrics & Wiring Specs */}
              <aside className="border-t lg:border-t-0 lg:border-l border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 flex flex-col justify-between gap-4">
                <div>
                  <p className="text-[0.68rem] font-bold uppercase tracking-[0.16em] text-[var(--ink-muted)]">
                    Specimen Scale Calibration
                  </p>
                  <dl className="mt-3 divide-y divide-[var(--border-hairline)] text-xs">
                    <div className="flex items-center justify-between py-2">
                      <dt className="text-[var(--ink-muted)]">Taxon</dt>
                      <dd className="scientific-name font-semibold text-[var(--ink-primary)]">
                        {animal.scientificName}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between py-2">
                      <dt className="text-[var(--ink-muted)]">Body Length</dt>
                      <dd className="font-medium text-[var(--ink-primary)]">
                        {animal.size?.lengthCm ? `${animal.size.lengthCm} cm` : "Unmeasured"}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between py-2">
                      <dt className="text-[var(--ink-muted)]">Height / Wingspan</dt>
                      <dd className="font-medium text-[var(--ink-primary)]">
                        {animal.size?.wingspanCm
                          ? `${animal.size.wingspanCm} cm wingspan`
                          : animal.size?.heightCm
                            ? `${animal.size.heightCm} cm height`
                            : "Unmeasured"}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between py-2">
                      <dt className="text-[var(--ink-muted)]">Mass</dt>
                      <dd className="font-medium text-[var(--ink-primary)]">
                        {animal.weightKg ? `${animal.weightKg} kg` : "Unmeasured"}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5 text-xs leading-relaxed text-[var(--ink-muted)]">
                  Planned sources: open-access natural history photogrammetry and CT osteology scans from MorphoSource, Smithsonian 3D Digitization, and Sketchfab CC-BY collections.
                </div>
              </aside>
            </div>
          </section>
        </div>
      )}

      <AddToFolderModal
        animal={animal}
        isOpen={isFolderModalOpen}
        onClose={() => setIsFolderModalOpen(false)}
      />
    </div>
  );
}
