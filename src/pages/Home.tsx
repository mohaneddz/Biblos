import { useEffect, useMemo, useState } from "react";
import { OrganicHeroComposition } from "../components/discover/OrganicHeroComposition";
import { LivingCabinetStrip } from "../components/discover/LivingCabinetStrip";
import { PhenomenonFeatureComposition } from "../components/discover/PhenomenonFeatureComposition";
import { ExplorePlanetComposition } from "../components/discover/ExplorePlanetComposition";
import { FieldJournalComposition } from "../components/discover/FieldJournalComposition";
import {
  ORGANIC_HERO_TEMPLATES,
  PHENOMENON_TEMPLATES,
} from "../data/discoverTemplates";
import { animalMap } from "../data/animals";
import {
  getBookmarkedSpecies,
  getCachedSpecies,
  getFavorites,
  getHiddenSpecies,
  getRecentlyViewedAnimals,
} from "../services/cache";
import { loadExternalAssetPack } from "../services/assetPackLoader";
import type { Animal } from "../types/animal";

function daySeedIndex(salt: string, length: number): number {
  const now = new Date();
  const key = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}-${salt}`;
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash << 5) - hash + key.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash) % Math.max(1, length);
}

export default function Home() {
  const [storageVersion, setStorageVersion] = useState(0);
  const [heroOffset, setHeroOffset] = useState(0);
  const [phenomOffset, setPhenomOffset] = useState(0);

  useEffect(() => {
    void loadExternalAssetPack();
    const handler = () => setStorageVersion((v) => v + 1);
    window.addEventListener("biblos-cache-updated", handler);
    return () => window.removeEventListener("biblos-cache-updated", handler);
  }, []);

  // Deterministic daily rotation across compatible organic hero compositions
  const heroIndex = useMemo(() => {
    const base = daySeedIndex("organic-hero", ORGANIC_HERO_TEMPLATES.length);
    return (((base + heroOffset) % ORGANIC_HERO_TEMPLATES.length) + ORGANIC_HERO_TEMPLATES.length) % ORGANIC_HERO_TEMPLATES.length;
  }, [heroOffset]);

  const phenomIndex = useMemo(() => {
    const base = daySeedIndex("phenomenon", PHENOMENON_TEMPLATES.length);
    return (((base + phenomOffset) % PHENOMENON_TEMPLATES.length) + PHENOMENON_TEMPLATES.length) % PHENOMENON_TEMPLATES.length;
  }, [phenomOffset]);

  const hidden = useMemo(() => new Set(getHiddenSpecies()), [storageVersion]);

  const recentAnimals = useMemo(
    () => getRecentlyViewedAnimals().filter((a) => !hidden.has(a.id)),
    [hidden],
  );

  const savedAnimals = useMemo(() => {
    const ids = [...new Set([...getBookmarkedSpecies(), ...getFavorites()])].filter(
      (id) => !hidden.has(id),
    );
    return ids
      .map((id) => getCachedSpecies(id) ?? animalMap.get(id))
      .filter((a): a is Animal => Boolean(a));
  }, [hidden]);

  return (
    <div className="relative min-h-full overflow-x-clip bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      {/* 1. Organic Curved Hero with Overflowing Foreground Specimen */}
      <OrganicHeroComposition
        template={ORGANIC_HERO_TEMPLATES[heroIndex]}
        index={heroIndex}
        total={ORGANIC_HERO_TEMPLATES.length}
        onPrev={() => setHeroOffset((n) => n - 1)}
        onNext={() => setHeroOffset((n) => n + 1)}
      />

      {/* 2. The Living Cabinet — Borderless Transparent Specimens + Branching Tree Rail */}
      <LivingCabinetStrip />

      {/* 3. Featured Biological Phenomenon — Layered Macro Texture, Curved Mask & Engraving */}
      <PhenomenonFeatureComposition
        feature={PHENOMENON_TEMPLATES[phenomIndex]}
        onCycle={() => setPhenomOffset((n) => n + 1)}
      />

      {/* 4. Explore the Planet — Branching Habitat Pills, Sweeping Earth & Overlapping Leaf */}
      <ExplorePlanetComposition />

      {/* 5. Your Field Journal — Cardless Editorial Columns + Natural-History Engravings */}
      <FieldJournalComposition
        recentAnimals={recentAnimals}
        savedAnimals={savedAnimals}
      />
    </div>
  );
}
