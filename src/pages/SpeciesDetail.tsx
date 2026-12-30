import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { ArrowRight, ArrowUpRight, Check, Image as ImageIcon, Link2, RefreshCw } from "lucide-react";
import { AddToFolderModal } from "../components/AddToFolderModal";
import { AnimalCard } from "../components/AnimalCard";
import { CutoutDialog } from "../components/cutout/CutoutDialog";
import { ImageFramingModal } from "../components/profile/ImageFramingModal";
import { ScaleStrip } from "../components/compare/ScaleStrip";
import { LineageVine } from "../components/profile/LineageVine";
import { ProfileHero } from "../components/profile/ProfileHero";
import { ProfileVideos } from "../components/profile/ProfileVideos";
import { RecordFetchStatus, type RecordFetch } from "../components/profile/RecordFetchStatus";
import { useSpeciesMedia } from "../hooks/useSpeciesMedia";
import {
  clearAnimalMediaCache,
  getAssetFingerprint,
  getPreferredHeroImage,
  setPreferredHeroImage,
} from "../services/speciesMedia";
import { toastService } from "../services/toastService";
import { animalMap, animals } from "../data/animals";
import { habitatOf } from "../data/ecosystems";
import { assetUrl } from "../services/assetPackLoader";
import {
  deleteSpeciesRecordOnly,
  getAllCachedSpecies,
  getBookmarkedSpecies,
  getCachedSpecies,
  getFavorites,
  pushRecentlyViewed,
  setCachedSpecies,
} from "../services/cache";
import {
  hydrateSpeciesProfile,
  hydrateSpeciesWithAI,
  previewAnimalFromHit,
  searchSpeciesLocal,
} from "../services/speciesStore";
import { isAiHydrationAvailable } from "../services/aiSpeciesService";
import { openExternal } from "../services/openExternal";
import { hasYouTubeApiKey, searchSpeciesVideos } from "../services/youtubeService";
import type { Animal, SpeciesVideo } from "../types/animal";
import type { SpeciesImageAsset } from "../types/media";
import { reportError } from "../services/errorReporter";
import { binomialOf, displayNameOf } from "../utils/lineage";
import { changedParts } from "../utils/recordChanges";
import { knownList, knownText, listOut, measuresOf, TRAIT_ICONS, type TraitIcon } from "../utils/measures";

// three.js is large, so it loads only when the tab is opened.
const ScanTab = lazy(() => import("../components/models/ScanTab"));

type ProfileTab = "overview" | "measurements" | "lineage" | "gallery" | "videos" | "scan";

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

  // The same species can be both a bundled profile and an index record.
  const ownLatin = binomialOf(currentAnimal).toLowerCase();
  const seenLatin = new Set<string>();
  const candidateMap = new Map<string, Animal>();
  [...animals, ...getAllCachedSpecies(), ...dbHits].forEach((a) => {
    const latin = a ? binomialOf(a).toLowerCase() : "";
    if (a?.id && a.id !== currentId && latin !== ownLatin && !seenLatin.has(latin)) {
      seenLatin.add(latin);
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

function ProfileSkeleton() {
  return (
    <div role="status" aria-label="Loading the species profile" className="grid items-center gap-14 px-6 pt-20 sm:px-10 md:grid-cols-[1.08fr_1fr] lg:px-14">
      <div className="h-[clamp(17rem,52vh,31rem)] animate-pulse bg-[var(--bg-surface-muted)]" style={{ clipPath: "var(--shape-bird)" }} />
      <div className="grid gap-5">
        <div className="h-16 w-3/4 animate-pulse rounded-sm bg-[var(--bg-surface-muted)]" />
        <div className="h-6 w-1/2 animate-pulse rounded-sm bg-[var(--bg-surface-muted)]" />
        <div className="h-28 animate-pulse rounded-sm bg-[var(--bg-surface-muted)]" />
      </div>
    </div>
  );
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "Source";
  }
}

// iNaturalist records only the species page, but the image address carries the photo's own id.
// Some GBIF records give a bare identifier instead of a page, so those fall back to the image file.
function sourcePageOf({ source, sourceUrl, url }: SpeciesImageAsset): string {
  const photoId = source === "iNaturalist" ? /\/photos\/(\d+)\//.exec(url)?.[1] : undefined;
  if (photoId) return `https://www.inaturalist.org/photos/${photoId}`;
  return sourceUrl && /^https?:\/\//i.test(sourceUrl) ? sourceUrl : url;
}

export default function SpeciesDetail() {
  const { id = "" } = useParams();
  // The page that linked here may already hold the index record. Show it while the full profile loads.
  const handedOver = (useLocation().state as { preview?: Animal } | null)?.preview;
  const baseAnimal = animalMap.get(id) ?? (handedOver?.id === id ? handedOver : undefined);

  const [animal, setAnimal] = useState<Animal | null>(() => getCachedSpecies(id) ?? baseAnimal ?? null);
  const [loading, setLoading] = useState(() => !baseAnimal && (id.startsWith("gbif-") || id.startsWith("wiki-")));
  const [activeTab, setActiveTab] = useState<ProfileTab>("overview");
  const [favorites, setFavorites] = useState(() => getFavorites());
  const [bookmarks, setBookmarks] = useState(() => getBookmarkedSpecies());
  const [isFolderModalOpen, setIsFolderModalOpen] = useState(false);
  const [isCutoutOpen, setIsCutoutOpen] = useState(false);
  const [isFramingOpen, setIsFramingOpen] = useState(false);
  const [recordFetch, setRecordFetch] = useState<RecordFetch | null>(null);
  const openId = useRef(id);
  const fetching = recordFetch?.phase === "sources" || recordFetch?.phase === "ai";
  const [localVideos, setLocalVideos] = useState<SpeciesVideo[]>(() => animal?.videos ?? []);
  const [loadingVideos, setLoadingVideos] = useState(false);
  const [similarSpecies, setSimilarSpecies] = useState<Animal[]>([]);
  const [hasYtKey, setHasYtKey] = useState(() => hasYouTubeApiKey());

  const { gallery, loading: loadingPhotos } = useSpeciesMedia(animal, "full");

  // Full candidate pool for swapping (current main photo + gallery photos, deduped by fingerprint)
  const swappablePhotos = useMemo<SpeciesImageAsset[]>(() => {
    const out: SpeciesImageAsset[] = [];
    const seen = new Set<string>();
    const pushUnique = (asset: SpeciesImageAsset) => {
      if (!asset?.url) return;
      const fp = getAssetFingerprint(asset.url);
      if (seen.has(fp)) return;
      seen.add(fp);
      out.push(asset);
    };
    const pref = animal ? getPreferredHeroImage(animal.id) : null;
    if (pref) pushUnique(pref);
    if (animal?.heroImage) {
      pushUnique({
        url: animal.heroImage,
        thumbnailUrl: animal.heroImage,
        source: (animal.imageSource as SpeciesImageAsset["source"]) || "Catalog",
        attribution: animal.imageCredit || undefined,
        license: animal.imageLicense || undefined,
        alt: displayNameOf(animal),
      });
    }
    for (const item of gallery) pushUnique(item);
    return out;
  }, [animal, gallery]);

  const activeHeroUrl = useMemo(() => {
    if (!animal) return null;
    return getPreferredHeroImage(animal.id)?.url || animal.heroImage || animal.images[0] || swappablePhotos[0]?.url || null;
  }, [animal, swappablePhotos]);

  const activeHeroFingerprint = useMemo(
    () => (activeHeroUrl ? getAssetFingerprint(activeHeroUrl) : null),
    [activeHeroUrl],
  );

  const activePhotoIndex = useMemo(() => {
    if (!activeHeroFingerprint || swappablePhotos.length === 0) return 0;
    const idx = swappablePhotos.findIndex((p) => getAssetFingerprint(p.url) === activeHeroFingerprint);
    return idx >= 0 ? idx : 0;
  }, [activeHeroFingerprint, swappablePhotos]);

  function handleSetMainImage(asset: SpeciesImageAsset, silent = false) {
    if (!animal || !asset?.url) return;
    setPreferredHeroImage(animal.id, asset);
    const updated: Animal = {
      ...animal,
      heroImage: asset.url,
      images: [asset.url, ...animal.images.filter((u) => getAssetFingerprint(u) !== getAssetFingerprint(asset.url))],
      imageCredit: asset.attribution ?? animal.imageCredit ?? null,
      imageLicense: asset.license ?? animal.imageLicense ?? null,
      imageSource: asset.source ?? animal.imageSource ?? null,
    };
    setAnimal(updated);
    setCachedSpecies(updated);
    if (!silent) {
      toastService.success("Updated main photograph");
    }
  }

  function handleSwapImage() {
    if (swappablePhotos.length < 2) return;
    const nextIdx = (activePhotoIndex + 1) % swappablePhotos.length;
    handleSetMainImage(swappablePhotos[nextIdx], true);
  }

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
    openId.current = id;
    setRecordFetch(null);
    setActiveTab("overview");
    const cached = getCachedSpecies(id);
    // Prefer fresh SQLite preview measurements/ecology when an older localStorage entry has nulls or stale values
    const seeded = cached && baseAnimal
      ? {
          ...cached,
          diet: baseAnimal.diet !== "Unknown" ? baseAnimal.diet : cached.diet,
          conservationStatus:
            baseAnimal.conservationStatus !== "Unknown" ? baseAnimal.conservationStatus : cached.conservationStatus,
          weightKg: cached.weightKg ?? baseAnimal.weightKg,
          averageLifespanYears: cached.averageLifespanYears ?? baseAnimal.averageLifespanYears,
          topSpeedKmh: cached.topSpeedKmh ?? baseAnimal.topSpeedKmh,
          size: {
            lengthCm: cached.size?.lengthCm ?? baseAnimal.size.lengthCm,
            heightCm: cached.size?.heightCm ?? baseAnimal.size.heightCm,
            wingspanCm: cached.size?.wingspanCm ?? baseAnimal.size.wingspanCm,
          },
        }
      : (cached ?? baseAnimal ?? null);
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
    setRecordFetch({ phase: "sources" });
    void hydrateSpeciesProfile(id)
      .then(async (result) => {
        if (!active) return;
        const prefHero = getPreferredHeroImage(id);
        let current = prefHero
          ? {
              ...result.animal,
              heroImage: prefHero.url,
              images: [prefHero.url, ...result.animal.images.filter((u) => u !== prefHero.url)],
              imageCredit: prefHero.attribution ?? result.animal.imageCredit ?? null,
              imageLicense: prefHero.license ?? result.animal.imageLicense ?? null,
            }
          : result.animal;
        let aiFailed = false;
        setAnimal(current);
        setCachedSpecies(current);
        if ((current.partial || hasUnknownClassification(current)) && (await isAiHydrationAvailable())) {
          if (!active) return;
          setRecordFetch({ phase: "ai" });
          try {
            const hydrated = await hydrateSpeciesWithAI(current);
            if (!active) return;
            current = hydrated;
            setAnimal(hydrated);
            setCachedSpecies(hydrated);
          } catch (err) {
            aiFailed = true;
            console.debug("Optional AI enrichment skipped:", err);
          }
        }
        if (active) setRecordFetch({ phase: "done", changes: changedParts(seeded, current), aiFailed });
      })
      .catch((err) => {
        reportError(`Failed to load profile for "${id}"`, err);
        if (!active) return;
        setAnimal(seeded);
        setRecordFetch({ phase: "failed" });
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

  const habitat = useMemo(() => (animal ? habitatOf(animal) : null), [animal]);

  async function handleResetAndReenrich() {
    if (!animal) return;
    const prevAnimal = animal;
    const isOpen = () => openId.current === id;
    setRecordFetch({ phase: "sources" });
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
      setCachedSpecies(merged);
      if (!isOpen()) return;
      setAnimal(merged);

      if (!(await isAiHydrationAvailable())) {
        if (isOpen()) setRecordFetch({ phase: "done", changes: changedParts(prevAnimal, merged), aiFailed: false });
        return;
      }
      if (!isOpen()) return;
      setRecordFetch({ phase: "ai" });
      // AI enrichment is optional — never fail the whole refresh if Groq is unavailable
      try {
        const hydrated = await hydrateSpeciesWithAI(merged);
        const finalAnimal: Animal = {
          ...hydrated,
          heroImage: merged.heroImage || hydrated.heroImage || null,
          images: merged.images.length > 0 ? merged.images : hydrated.images,
        };
        setCachedSpecies(finalAnimal);
        if (!isOpen()) return;
        setAnimal(finalAnimal);
        setRecordFetch({ phase: "done", changes: changedParts(prevAnimal, finalAnimal), aiFailed: false });
      } catch {
        if (isOpen()) setRecordFetch({ phase: "done", changes: changedParts(prevAnimal, merged), aiFailed: true });
      }
    } catch (err) {
      reportError(`Failed to refresh profile for "${prevAnimal.commonName}"`, err);
      if (isOpen()) setRecordFetch({ phase: "failed" });
    }
  }

  if (loading && !animal) return <ProfileSkeleton />;

  if (!animal || !habitat) {
    return (
      <div className="flex flex-col items-center px-6 py-24 text-center">
        <img src={assetUrl("fossil/fern_imprint")} alt="" className="h-48" />
        <h1 className="page-title mt-8">No record of this species</h1>
        <p className="mt-3 max-w-[28rem] text-[var(--ink-secondary)]">It is not in the local index. It may have been deleted, or the link is out of date.</p>
        <Link to="/species" className="primary-button mt-6">
          Back to the catalogue
        </Link>
      </div>
    );
  }

  const name = displayNameOf(animal);
  const { known, missing } = measuresOf(animal);
  const continents = knownList(animal.continents);
  const story = animal.detailedDescription || animal.shortDescription;

  const tabs: [ProfileTab, string][] = [
    ["overview", "Natural history"],
    ["measurements", "Measurements"],
    ["lineage", "Family tree"],
    ["gallery", gallery.length > 0 ? `Gallery (${gallery.length})` : "Gallery"],
    ["videos", localVideos.length > 0 ? `Videos (${localVideos.length})` : "Videos"],
    ["scan", "3D model"],
  ];

  const traits: [string, TraitIcon, string | null][] = [
    ["Diet", TRAIT_ICONS.diet, knownText(animal.diet)],
    ["Active", TRAIT_ICONS.active, knownText(animal.activityPattern)],
    ["Habitat", TRAIT_ICONS.habitat, knownList(animal.habitat).join(", ") || null],
    ["Range", TRAIT_ICONS.range, continents.join(", ") || null],
    ["Status", TRAIT_ICONS.status, knownText(animal.conservationStatus)],
    ["Era", TRAIT_ICONS.era, knownText(animal.geologicalEra)],
    ["Depth", TRAIT_ICONS.depth, knownText(animal.depthZone)],
  ];

  return (
    <article>
      <ProfileHero
        animal={animal}
        habitat={habitat.ecosystem}
        habitatConfirmed={habitat.confirmed}
        favorite={favorites.includes(animal.id)}
        bookmarked={bookmarks.includes(animal.id)}
        onAddToFolder={() => setIsFolderModalOpen(true)}
        onCutOut={() => setIsCutoutOpen(true)}
        onEditFraming={activeHeroUrl ? () => setIsFramingOpen(true) : undefined}
        onSwapImage={handleSwapImage}
        canSwapImage={swappablePhotos.length > 1}
        swapLabel={swappablePhotos.length > 1 ? `${activePhotoIndex + 1}/${swappablePhotos.length}` : undefined}
      >
        <div role="tablist" aria-label="Profile sections" className="no-scrollbar flex gap-x-7 overflow-x-auto">
          {tabs.map(([key, label]) => (
            <button key={key} type="button" role="tab" id={`tab-${key}`} aria-controls="profile-panel" aria-selected={activeTab === key} onClick={() => setActiveTab(key)} className="ground-tab">
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => void handleResetAndReenrich()}
          disabled={fetching}
          title="Fetch this record again from GBIF and Wikipedia"
          className="inline-flex cursor-pointer items-center gap-2 py-3 text-[0.84rem] text-[#F2F0E6]/65 hover:text-white disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${fetching ? "animate-spin" : ""}`} /> {fetching ? "Fetching" : "Refresh record"}
        </button>
      </ProfileHero>

      <div id="profile-panel" role="tabpanel" aria-labelledby={`tab-${activeTab}`} key={activeTab} className="reveal-in px-6 pb-20 pt-10 sm:px-10 lg:px-14">
        {activeTab === "overview" && (
          <>
            <div className="grid gap-x-20 gap-y-12 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
              <div>
                <p className="max-w-[44rem] whitespace-pre-line font-display text-[1.16rem] leading-[1.78] text-pretty first-letter:float-left first-letter:mr-2 first-letter:pt-1.5 first-letter:text-[4.4rem] first-letter:leading-[0.78] first-letter:text-[var(--accent-primary)]">
                  {story}
                </p>
                <p className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 text-[0.84rem] text-[var(--ink-muted)]">
                  <span>Compiled from{!animal.sourceUrls?.length && " the local species index"}</span>
                  {(animal.sourceUrls ?? []).slice(0, 4).map((url) => (
                    <button key={url} type="button" onClick={() => void openExternal(url)} className="inline-flex cursor-pointer items-center gap-1 underline underline-offset-4 hover:text-[var(--accent-primary)]">
                      {hostOf(url)} <ArrowUpRight className="h-3 w-3" />
                    </button>
                  ))}
                </p>
              </div>
              <div className="grid content-start gap-10">
                {animal.coolFacts.length > 0 && (
                  <section>
                    <h2 className="section-heading">Field notes</h2>
                    <ul className="mt-5 grid gap-5">
                      {animal.coolFacts.map((fact) => (
                        <li key={fact} className="scientific-name border-l-2 border-[var(--accent-primary)] pl-5 text-[1.1rem] leading-snug">
                          {fact}
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                {continents.length > 0 && (
                  <section>
                    <h2 className="section-heading">Recorded in</h2>
                    <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-1">
                      {continents.map((continent) => (
                        <li key={continent}>
                          <Link to={`/explorer?continent=${encodeURIComponent(continent)}`} className="text-link !text-[1rem]">
                            {continent} <ArrowRight className="h-4 w-4" />
                          </Link>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-3 text-[0.82rem] text-[var(--ink-muted)]">Continents come from occurrence records, not a mapped range.</p>
                  </section>
                )}
              </div>
            </div>
            {similarSpecies.length > 0 && (
              <section className="mt-20">
                <h2 className="section-heading mb-8">Close relatives</h2>
                <div className="specimen-grid">
                  {similarSpecies.map((relative) => (
                    <AnimalCard key={relative.id} animal={relative} compact />
                  ))}
                </div>
              </section>
            )}
          </>
        )}

        {activeTab === "measurements" && (
          <div className="mx-auto grid max-w-[1200px] gap-16">
            <ScaleStrip animals={[animal]} title={`${name}, to scale`} />
            {known.length > 0 && (
              <dl className="flex flex-wrap justify-center gap-x-16 gap-y-8 text-center">
                {known.map(({ label, icon: Icon, text }) => (
                  <div key={label} className="flex flex-col-reverse">
                    <dt className="flex items-center justify-center gap-2 text-[0.92rem] text-[var(--ink-muted)]">
                      <Icon className="h-[1.1rem] w-[1.1rem] shrink-0" />
                      {label}
                    </dt>
                    <dd className="font-display text-[clamp(2.4rem,4vw,3.6rem)] font-medium leading-[1.15] tabular-nums">{text}</dd>
                  </div>
                ))}
              </dl>
            )}
            <dl className="mx-auto grid w-full max-w-[40rem] grid-cols-[7rem_1fr] text-[1rem]">
              {traits.map(([label, Icon, value]) =>
                value ? (
                  <div key={label} className="contents">
                    <dt className="flex items-start gap-2.5 border-b border-[var(--border-hairline)] py-3 text-[var(--ink-muted)]">
                      <Icon className="mt-1 h-4 w-4 shrink-0" />
                      {label}
                    </dt>
                    <dd className="border-b border-[var(--border-hairline)] py-3 font-medium">{value}</dd>
                  </div>
                ) : null,
              )}
            </dl>
            {missing.length > 0 && (
              <p className="mx-auto max-w-[36rem] text-center text-[0.88rem] leading-relaxed text-[var(--ink-muted)]">
                No {listOut(missing)} is recorded for this species. Biblos leaves gaps open and does not estimate.
              </p>
            )}
          </div>
        )}

        {activeTab === "lineage" && (
          <div className="grid gap-x-16 gap-y-14 lg:grid-cols-[20rem_minmax(0,1fr)]">
            <div>
              <h2 className="section-heading mb-8">From kingdom to species</h2>
              <LineageVine animal={animal} />
              <Link to="/tree" className="text-link mt-10">
                Open the Tree of Life <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            <div>
              <h2 className="section-heading mb-8">Close relatives</h2>
              <div className="specimen-grid">
                {similarSpecies.map((relative) => (
                  <AnimalCard key={relative.id} animal={relative} compact />
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === "gallery" &&
          (gallery.length > 0 ? (
            <div className="grid items-start gap-x-8 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
              {gallery.map((asset) => {
                const isMain =
                  Boolean(activeHeroFingerprint) &&
                  getAssetFingerprint(asset.url) === activeHeroFingerprint;
                return (
                  <figure key={asset.url}>
                    <div className="group relative aspect-[4/3] bg-[var(--bg-surface-muted)]" style={{ clipPath: "var(--shape-open)" }}>
                      <img src={asset.url} alt={asset.alt || name} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                      {isMain && (
                        <span className="pointer-events-none absolute left-6 top-5 inline-flex items-center gap-1 rounded-full bg-[var(--accent-primary)] px-2.5 py-1 text-[0.72rem] font-semibold text-white shadow-md backdrop-blur-sm">
                          <Check className="h-3 w-3" />
                          Main photo
                        </span>
                      )}
                      <div className="absolute inset-x-6 bottom-6 flex items-center justify-between gap-2">
                        {isMain ? (
                          <span className="inline-flex translate-y-1.5 scale-90 items-center gap-1.5 rounded-full bg-[var(--accent-primary)]/90 px-3 py-1.5 text-[0.78rem] font-medium text-white opacity-0 backdrop-blur-sm transition-all duration-200 ease-out group-hover:translate-y-0 group-hover:scale-100 group-hover:opacity-100 motion-reduce:transition-none">
                            <Check className="h-3.5 w-3.5" />
                            Current main
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleSetMainImage(asset)}
                            aria-label="Set this photograph as main image"
                            title="Use as main cover photograph"
                            className="inline-flex translate-y-1.5 scale-90 cursor-pointer items-center gap-1.5 rounded-full bg-black/72 px-3 py-1.5 text-[0.78rem] font-medium text-white opacity-0 backdrop-blur-sm transition-all duration-200 ease-out hover:bg-[var(--accent-primary)] focus-visible:translate-y-0 focus-visible:scale-100 focus-visible:opacity-100 active:scale-95 group-hover:translate-y-0 group-hover:scale-100 group-hover:opacity-100 motion-reduce:transition-none [@media(hover:none)]:translate-y-0 [@media(hover:none)]:scale-100 [@media(hover:none)]:opacity-100"
                          >
                            <ImageIcon className="h-3.5 w-3.5" />
                            Set as main
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void openExternal(sourcePageOf(asset))}
                          aria-label={`Open the source of this photograph on ${hostOf(sourcePageOf(asset))}`}
                          title={sourcePageOf(asset)}
                          className="group/link inline-flex translate-y-1.5 scale-90 cursor-pointer items-center gap-1.5 rounded-full bg-black/70 px-3 py-1.5 text-[0.78rem] font-medium text-white opacity-0 backdrop-blur-sm transition-all duration-200 ease-out hover:bg-black/90 focus-visible:translate-y-0 focus-visible:scale-100 focus-visible:opacity-100 active:scale-95 group-hover:translate-y-0 group-hover:scale-100 group-hover:opacity-100 motion-reduce:transition-none [@media(hover:none)]:translate-y-0 [@media(hover:none)]:scale-100 [@media(hover:none)]:opacity-100"
                        >
                          <Link2 className="h-3.5 w-3.5 transition-transform duration-200 group-hover/link:-rotate-45 motion-reduce:transition-none" />
                          Link
                        </button>
                      </div>
                    </div>
                    <figcaption className="mt-2 text-[0.78rem] leading-snug text-[var(--ink-muted)]">{asset.attribution || asset.source}</figcaption>
                  </figure>
                );
              })}
            </div>
          ) : fetching || loadingPhotos ? (
            <div aria-hidden="true" className="grid items-start gap-x-8 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2].map((tile) => (
                <div key={tile} className="aspect-[4/3] animate-pulse bg-[var(--bg-surface-muted)]" style={{ clipPath: "var(--shape-open)", animationDelay: `${tile * 180}ms` }} />
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center py-10 text-center">
              <img src={assetUrl("engraving/butterfly_wing")} alt="" className="engraving-ink h-40" />
              <h2 className="section-heading mt-6">No more photographs yet</h2>
              <p className="mt-3 max-w-[28rem] text-[0.96rem] text-[var(--ink-secondary)]">Only openly licensed photographs are shown, and none beyond the main one were found.</p>
            </div>
          ))}

        {activeTab === "videos" && (
          <ProfileVideos animal={animal} videos={localVideos} loading={loadingVideos} hasKey={hasYtKey} onOpen={(url) => void openExternal(url)} />
        )}

        {activeTab === "scan" && (
          <Suspense fallback={<div role="status" aria-label="Loading the 3D view" className="mx-auto h-[min(38rem,64vh)] max-w-[64rem] animate-pulse rounded-lg bg-[var(--bg-surface-muted)]" />}>
            <ScanTab key={animal.id} animal={animal} />
          </Suspense>
        )}
      </div>

      <RecordFetchStatus key={id} fetch={recordFetch} loadingPhotos={loadingPhotos} />

      {isCutoutOpen && <CutoutDialog animal={animal} onClose={() => setIsCutoutOpen(false)} />}
      {isFramingOpen && activeHeroUrl && (
        <ImageFramingModal
          animal={animal}
          imageUrl={activeHeroUrl}
          onClose={() => setIsFramingOpen(false)}
        />
      )}
      <AddToFolderModal animal={animal} isOpen={isFolderModalOpen} onClose={() => setIsFolderModalOpen(false)} />
    </article>
  );
}
