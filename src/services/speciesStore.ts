import { invoke } from "@tauri-apps/api/core";
import { animalMap, animals } from "../data/animals";
import { getCachedSpecies, getSettings, setCachedSpecies } from "./cache";
import type { ActivityPattern, Animal, ConservationStatus, Continent } from "../types/animal";
import type {
  SpeciesSearchHit,
  SearchResponse,
  HydratedProfileResponse,
  LocalSearchFilters,
} from "../types/speciesStore";
import { hydrateSpeciesWithAI } from "./aiSpeciesService";
import {
  fetchGbifSearch,
  fetchGbifSpeciesDetails,
  buildSpeciesFromGbifDetails,
  normalizeSearchText,
  dedupeSearchHits,
} from "./gbifService";
import { reportError } from "./errorReporter";
import { fetchWithRetry } from "./httpClient";

// Re-export types for backward compatibility
export type { SpeciesSearchHit, SearchResponse, HydratedProfileResponse };
export { hydrateSpeciesWithAI };

/**
 * Reciprocal Rank Fusion (RRF) merge for multiple ranked hit lists.
 *
 * Formula: score(d) = Σ 1/(k + rank_i), k=60
 *
 * Properties:
 * - Exact lexical matches from any list float to the top regardless of source
 * - iNat popularity_score adds a small boost (up to +0.5 RRF points) to break ties
 * - Profile richness (non-partial, has coolFacts) only breaks ties at equal RRF score
 * - Filter hard constraints are applied by the caller BEFORE calling this function
 */
export function reciprocalRankFusion(
  lists: SpeciesSearchHit[][],
  { k = 60 }: { k?: number } = {},
): SpeciesSearchHit[] {
  const scores = new Map<string, { score: number; hit: SpeciesSearchHit }>();

  for (const list of lists) {
    list.forEach((hit, rankIdx) => {
      const rrf = 1 / (k + rankIdx + 1);
      // Small popularity tiebreaker (max +0.5 relative to 1/(60+1) ≈ 0.016)
      const popBoost = (hit.popularity_score ?? 0) * 0.5 * rrf;
      const key = hit.id;
      const existing = scores.get(key);
      if (existing) {
        existing.score += rrf + popBoost;
        // Keep the hit with the most information (prefer non-partial, has common name)
        if (!existing.hit.common_name && hit.common_name) {
          existing.hit = hit;
        }
      } else {
        scores.set(key, { score: rrf + popBoost, hit });
      }
    });
  }

  return [...scores.values()]
    .sort((a, b) => b.score - a.score)
    .map((entry) => ({ ...entry.hit, score: entry.score }));
}

let initialization: Promise<string> | null = null;

function asConservationStatus(value: string | undefined): ConservationStatus {
  const allowed: ConservationStatus[] = [
    "Least Concern",
    "Near Threatened",
    "Vulnerable",
    "Endangered",
    "Critically Endangered",
    "Extinct",
    "Unknown",
  ];
  return allowed.includes(value as ConservationStatus) ? (value as ConservationStatus) : "Unknown";
}

function asActivityPattern(value: string | undefined): ActivityPattern {
  const allowed: ActivityPattern[] = ["Diurnal", "Nocturnal", "Crepuscular", "Cathemeral", "Unknown"];
  return allowed.includes(value as ActivityPattern) ? (value as ActivityPattern) : "Unknown";
}

function asContinents(values: string[] | undefined): Continent[] {
  const allowed = new Set<Continent>([
    "Africa",
    "Asia",
    "Europe",
    "North America",
    "South America",
    "Australia",
    "Antarctica",
    "Oceans",
    "Unknown",
  ]);
  const normalized = (values ?? []).filter((value): value is Continent => allowed.has(value as Continent));
  return normalized.length > 0 ? normalized : ["Unknown"];
}

function matchesCountryText(text: string, country: string): boolean {
  const normCountry = normalizeSearchText(country);
  if (!normCountry) return false;
  const escaped = normCountry.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const basePattern = new RegExp(`\\b${escaped}\\b`, "i");
  const normText = normalizeSearchText(text);
  if (basePattern.test(normText)) return true;
  if (normCountry.length >= 4 && normCountry.endsWith("a")) {
    const demonymPattern = new RegExp(`\\b${escaped}n\\b`, "i");
    if (demonymPattern.test(normText)) return true;
  }
  return false;
}

function mockSearch(
  query: string,
  limit = 36,
  offset = 0,
  filters?: LocalSearchFilters,
): SearchResponse {
  const q = normalizeSearchText(query);
  const eq = (a: string | undefined, b: string | undefined) =>
    !b || (a ?? "").toLowerCase() === b.toLowerCase();
  const inc = (a: string | undefined, b: string | undefined) =>
    !b || (a ?? "").toLowerCase().includes(b.toLowerCase());

  const filtered = animals.filter((animal) => {
    if (
      q &&
      !normalizeSearchText(
        `${animal.commonName} ${animal.scientificName} ${animal.classification.className} ${animal.classification.family} ${animal.habitat.join(" ")}`,
      ).includes(q)
    ) {
      return false;
    }
    if (filters) {
      if (filters.kingdom && !eq(animal.classification.kingdom, filters.kingdom)) return false;
      if (filters.phylum && !eq(animal.classification.phylum, filters.phylum)) return false;
      if (filters.className && !eq(animal.classification.className, filters.className)) return false;
      if (filters.order && !eq(animal.classification.order, filters.order)) return false;
      if (filters.family && !eq(animal.classification.family, filters.family)) return false;
      if (filters.genus && !eq(animal.classification.genus, filters.genus)) return false;
      if (filters.diet && !inc(animal.diet, filters.diet)) return false;
      if (filters.activityPattern && !eq(animal.activityPattern, filters.activityPattern)) return false;
      if (filters.conservationStatus && !eq(animal.conservationStatus, filters.conservationStatus)) return false;
      if (
        filters.habitat &&
        !animal.habitat.some((h) => h.toLowerCase().includes(filters.habitat!.toLowerCase()))
      ) {
        return false;
      }
      if (
        filters.continent &&
        !animal.continents.some((c) => c.toLowerCase() === filters.continent!.toLowerCase()) &&
        !(
          filters.country &&
          matchesCountryText(
            `${animal.commonName} ${animal.shortDescription} ${animal.detailedDescription}`,
            filters.country,
          )
        )
      ) {
        return false;
      }
      if (filters.extinctOnly && !animal.isExtinct) return false;
      if (filters.eraTokens && !filters.eraTokens.some((token) => animal.geologicalEra?.toLowerCase().includes(token))) return false;
      if (filters.deepSeaOnly && !animal.depthZone && !animal.continents.includes("Oceans")) {
        return false;
      }
      if (filters.realm && filters.realm !== "All" && filters.realm !== "Animals") {
        if ((animal.realm ?? "Animals").toLowerCase() !== filters.realm.toLowerCase()) {
          return false;
        }
      }
      if (filters.minLengthCm != null && (animal.size.lengthCm == null || animal.size.lengthCm < filters.minLengthCm)) {
        return false;
      }
      if (filters.maxLengthCm != null && (animal.size.lengthCm == null || animal.size.lengthCm > filters.maxLengthCm)) {
        return false;
      }
      if (filters.minWeightKg != null && (animal.weightKg == null || animal.weightKg < filters.minWeightKg)) {
        return false;
      }
      if (filters.maxWeightKg != null && (animal.weightKg == null || animal.weightKg > filters.maxWeightKg)) {
        return false;
      }
      if (
        filters.minLifespanYears != null &&
        (animal.averageLifespanYears == null || animal.averageLifespanYears < filters.minLifespanYears)
      ) {
        return false;
      }
      if (
        filters.maxLifespanYears != null &&
        (animal.averageLifespanYears == null || animal.averageLifespanYears > filters.maxLifespanYears)
      ) {
        return false;
      }
      if (filters.minSpeedKmh != null && (animal.topSpeedKmh == null || animal.topSpeedKmh < filters.minSpeedKmh)) {
        return false;
      }
    }
    return true;
  });

  if (filters?.sortBy === "largest") {
    filtered.sort((a, b) => (b.size.lengthCm ?? -1) - (a.size.lengthCm ?? -1));
  } else if (filters?.sortBy === "heaviest") {
    filtered.sort((a, b) => (b.weightKg ?? -1) - (a.weightKg ?? -1));
  } else if (filters?.sortBy === "longest-lived") {
    filtered.sort((a, b) => (b.averageLifespanYears ?? -1) - (a.averageLifespanYears ?? -1));
  } else if (filters?.sortBy === "fastest") {
    filtered.sort((a, b) => (b.topSpeedKmh ?? -1) - (a.topSpeedKmh ?? -1));
  }

  const countryMatchIds = new Set<string>();
  if (filters?.country) {
    for (const animal of filtered) {
      if (
        matchesCountryText(
          `${animal.commonName} ${animal.shortDescription} ${animal.detailedDescription}`,
          filters.country,
        )
      ) {
        countryMatchIds.add(animal.id);
      }
    }
    filtered.sort((a, b) => Number(countryMatchIds.has(b.id)) - Number(countryMatchIds.has(a.id)));
  }

  const hits = filtered.slice(offset, offset + limit).map<SpeciesSearchHit>((animal, index) => ({
    id: animal.id,
    gbif_taxon_key: animal.gbifTaxonKey ?? index + 1,
    scientific_name: animal.scientificName,
    canonical_name: animal.scientificName,
    common_name: animal.commonName,
    rank: "SPECIES",
    realm: animal.realm ?? "Animals",
    kingdom: animal.classification.kingdom,
    phylum: animal.classification.phylum,
    class_name: animal.classification.className,
    order_name: animal.classification.order,
    family: animal.classification.family,
    genus: animal.classification.genus,
    habitat: animal.habitat.join(", "),
    diet: animal.diet,
    activity_pattern: animal.activityPattern,
    conservation_status: animal.conservationStatus,
    continents: animal.continents.join(", "),
    is_extinct: Boolean(animal.isExtinct),
    depth_zone: animal.depthZone ?? null,
    geological_era: animal.geologicalEra ?? null,
    weight_kg: animal.weightKg ?? null,
    length_cm: animal.size.lengthCm ?? null,
    wingspan_cm: animal.size.wingspanCm ?? null,
    lifespan_years: animal.averageLifespanYears ?? null,
    summary: animal.shortDescription,
    source: "mock",
    updated_at: new Date().toISOString(),
    image_url: animal.heroImage ?? animal.images[0] ?? null,
    score: countryMatchIds.has(animal.id) ? 500 : q ? 100 : 0,
    match_reason: countryMatchIds.has(animal.id) ? "country" : "mock",
    is_live_fallback: false,
  }));

  return { hits, used_live_fallback: false, total_count: filtered.length } satisfies SearchResponse;
}

import { isLatinText } from "./gbifService";

export function previewAnimalFromHit(hit: SpeciesSearchHit): Animal {
  // Only what the record holds. A guessed order or diet would read as fact on the page.
  const recorded = (value: string | null | undefined) => value?.trim() || "Unknown";
  const list = (value: string | null | undefined) => (value ?? "").split(/,\s*/).filter(Boolean);
  const className = recorded(hit.class_name);
  const family = recorded(hit.family);

  // Stripped pronunciation templates leave empty brackets behind.
  const summary = hit.summary?.replace(/\s*\(\s*\)/g, "").trim();
  const rawCommon = hit.common_name?.trim();
  const validCommonName = rawCommon && isLatinText(rawCommon) ? rawCommon : (hit.canonical_name || hit.scientific_name);

  return {
    id: hit.id,
    gbifTaxonKey: hit.gbif_taxon_key,
    commonName: validCommonName,
    scientificName: hit.scientific_name,
    averageLifespanYears: hit.lifespan_years ?? null,
    shortDescription:
      summary ||
      [className, family].filter((rank) => rank !== "Unknown").join(", ") ||
      "Indexed species entry ready for hydration.",
    detailedDescription:
      summary || "Open this entry to hydrate its full profile from biodiversity sources.",
    coolFacts: [],
    classification: {
      kingdom: recorded(hit.kingdom),
      phylum: recorded(hit.phylum),
      className,
      order: recorded(hit.order_name),
      family,
      genus: recorded(hit.genus || hit.canonical_name?.split(" ")[0]),
      species: hit.canonical_name || hit.scientific_name,
    },
    habitat: list(hit.habitat),
    diet: recorded(hit.diet),
    activityPattern: asActivityPattern(hit.activity_pattern ?? undefined),
    continents: asContinents(list(hit.continents)),
    conservationStatus: asConservationStatus(hit.conservation_status ?? undefined),
    size: {
      lengthCm: hit.length_cm ?? null,
      wingspanCm: hit.wingspan_cm ?? null,
    },
    weightKg: hit.weight_kg ?? null,
    topSpeedKmh: hit.top_speed_kmh ?? null,
    wikidataId: hit.wikidata_id ?? null,
    images: hit.image_url ? [hit.image_url] : [],
    heroImage: hit.image_url ?? null,
    imageLicense: hit.image_license ?? null,
    imageCredit: hit.image_credit ?? null,
    imageSource: hit.image_source ?? null,
    imageCommercialOk: Boolean(hit.image_commercial_ok),
    isExtinct: Boolean(hit.is_extinct),
    realm: hit.realm ?? "Animals",
    depthZone: hit.depth_zone ?? null,
    geologicalEra: hit.geological_era ?? null,
    has3DModel: false,
    sourceUrls: hit.wikipedia_url ? [hit.wikipedia_url] : [],
    lastFetchedAt: hit.updated_at,
    partial: true,
  };
}

function hasTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export async function initializeSpeciesStore() {
  if (!hasTauriRuntime()) {
    return "mock";
  }
  if (!initialization) {
    initialization = invoke<string>("initialize_species_store").catch((err) => {
      reportError("Failed to initialize backend species store", err);
      return "mock";
    });
  }
  return initialization;
}

export type SpeciesFilterCounts = {
  realms: Record<string, number>;
  classes: Record<string, number>;
  statuses: Record<string, number>;
};

export async function getSpeciesFilterCounts(realm?: string): Promise<SpeciesFilterCounts | null> {
  if (!hasTauriRuntime()) {
    return null;
  }
  await initializeSpeciesStore();
  try {
    return await invoke<SpeciesFilterCounts>("get_species_filter_counts", {
      realm: realm ?? null,
    });
  } catch {
    return null;
  }
}

export async function searchSpeciesLocal(
  query: string,
  limit = 36,
  offset = 0,
  filters?: LocalSearchFilters,
) {
  if (!hasTauriRuntime()) {
    return mockSearch(query, limit, offset, filters);
  }
  await initializeSpeciesStore();

  const cleanFilters = filters
    ? Object.fromEntries(
        Object.entries(filters).filter(([, v]) =>
          typeof v === "boolean" ? v : typeof v === "string" && v.trim().length > 0,
        ),
      )
    : undefined;
  const hasFilters = cleanFilters && Object.keys(cleanFilters).length > 0;

  try {
    const response = await invoke<SearchResponse>("search_species_local", {
      query,
      limit,
      offset,
      filters: hasFilters ? cleanFilters : null,
    });
    // Preserve exact backend ranking order (match tier + global popularity)
    return response;
  } catch (err) {
    reportError(`Local species search failed for query "${query}"`, err);
    return mockSearch(query, limit, offset, filters);
  }
}

export async function searchSpeciesLiveFallback(query: string, limit = 12) {
  await initializeSpeciesStore();

  try {
    const response = await invoke<SearchResponse>("search_species_live_fallback", { query, limit });
    return {
      ...response,
      hits: dedupeSearchHits(response.hits, query).slice(0, limit),
    };
  } catch (err) {
    reportError(`Live fallback search failed for query "${query}", querying GBIF directly`, err);
    return fetchGbifSearch(query, limit).catch(() => mockSearch(query));
  }
}

export async function lookupSpeciesAndStore(query: string, limit = 50) {
  await initializeSpeciesStore();

  try {
    // Authoritative-first: backend runs GBIF search + iNat (no AI seeding).
    // AI only parses the query into structured filters (handled separately in Species.tsx).
    const localLookupPromise = invoke<SearchResponse>("lookup_species_and_store", { query, limit }).catch((err) => {
      reportError(`Backend species lookup & storage failed for query "${query}"`, err);
      return { hits: [], used_live_fallback: false, total_count: 0 } as SearchResponse;
    });

    const localLookup = await localLookupPromise;
    const deduped = {
      ...localLookup,
      hits: dedupeSearchHits(localLookup.hits, query).slice(0, limit),
    };

    if (deduped.hits.length > 0) {
      return deduped;
    }
    const fallback = await fetchGbifSearch(query, limit).catch(() => deduped);
    return fallback;
  } catch (err) {
    reportError(`Species lookup failed for query "${query}", running fallback search`, err);
    const fallback = await fetchGbifSearch(query, limit).catch(() => mockSearch(query));
    return fallback;
  }
}

export async function hydrateSpeciesProfile(id: string, forceRefresh = false) {
  await initializeSpeciesStore();

  // 1. Static local animal
  if (!id.startsWith("gbif-") && !id.startsWith("wiki-") && animalMap.has(id)) {
    return {
      id,
      gbif_taxon_key: animalMap.get(id)?.gbifTaxonKey ?? 0,
      animal: animalMap.get(id)!,
      cached: true,
      partial: false,
    } satisfies HydratedProfileResponse;
  }

  // 2. Wikipedia-sourced species (id = "wiki-<slug>")
  if (id.startsWith("wiki-")) {
    // Check cache first unless forced
    const cached = getCachedSpecies(id);
    if (cached && !forceRefresh) {
      return { id, gbif_taxon_key: 0, animal: cached, cached: true, partial: cached.partial ?? true } satisfies HydratedProfileResponse;
    }

    // Derive a human-readable name from the slug: "wiki-killer-whale" → "killer whale"
    const slug = id.replace(/^wiki-/, "").replace(/-/g, " ");

    try {
      // Fetch Wikipedia REST summary
      const summaryUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(slug)}`;
      const res = await fetchWithRetry(summaryUrl, { headers: { Accept: "application/json" } });
      if (!res.ok) throw new Error(`Wikipedia returned ${res.status} for "${slug}"`);
      const data = await res.json() as {
        title?: string;
        description?: string;
        extract?: string;
        thumbnail?: { source?: string };
        content_urls?: { desktop?: { page?: string } };
      };

      const commonName = data.title ?? slug;
      const description = data.description ?? "";
      const extract = data.extract ?? "";
      const thumbnailUrl = data.thumbnail?.source ?? null;
      const wikiUrl = data.content_urls?.desktop?.page ?? null;

      const wikiAnimal: Animal = {
        id,
        gbifTaxonKey: undefined,
        commonName,
        scientificName: description || commonName,
        averageLifespanYears: null,
        shortDescription: extract.slice(0, 300) || `Wikipedia entry for ${commonName}.`,
        detailedDescription: extract || `No detailed description available for ${commonName}.`,
        coolFacts: [],
        classification: {
          kingdom: "Animalia",
          phylum: "Unknown",
          className: "Unknown",
          order: "Unknown",
          family: "Unknown",
          genus: "Unknown",
          species: description || commonName,
        },
        habitat: [],
        diet: "Unknown",
        activityPattern: "Unknown",
        continents: ["Unknown"],
        conservationStatus: "Unknown",
        size: {},
        weightKg: null,
        images: thumbnailUrl ? [thumbnailUrl] : [],
        has3DModel: false,
        sourceUrls: wikiUrl ? [wikiUrl] : [],
        lastFetchedAt: new Date().toISOString(),
        partial: true,
      };

      // Persist to localStorage so subsequent navigations are instant
      setCachedSpecies(wikiAnimal);

      return { id, gbif_taxon_key: 0, animal: wikiAnimal, cached: false, partial: true } satisfies HydratedProfileResponse;
    } catch (err) {
      reportError(`Unable to hydrate Wikipedia species profile for ID "${id}"`, err);
      throw err;
    }
  }

  let response: HydratedProfileResponse;
  try {
    const settings = getSettings();
    response = await invoke<HydratedProfileResponse>("hydrate_species_profile", {
      id,
      forceRefresh,
      groqApiKey: settings.groqApiKey?.trim() || null,
      model: settings.aiModel || null,
    });
  } catch (err) {
    // Expected for GBIF species — the Tauri backend doesn't store arbitrary GBIF IDs.
    // The fallback path below handles this gracefully via direct GBIF API calls.
    console.debug(`[species-store] Backend hydration unavailable for "${id}", using GBIF fallback`, err);
    const fallback = animalMap.get(id);
    if (!fallback) {
      if (id.startsWith("gbif-")) {
        const taxonKey = Number(id.replace(/^gbif-/, ""));
        if (Number.isFinite(taxonKey) && taxonKey > 0) {
          const cached = getCachedSpecies(id);
          const details = await fetchGbifSpeciesDetails(taxonKey);
          response = {
            id,
            gbif_taxon_key: taxonKey,
            animal: buildSpeciesFromGbifDetails(id, details, cached),
            cached: Boolean(cached),
            partial: true,
          };
        } else {
          const err = new Error(`Invalid taxon key for species ${id}`);
          reportError(`Unable to hydrate species profile for ID "${id}"`, err);
          throw err;
        }
      } else {
        const err = new Error(`Unable to hydrate species ${id}`);
        reportError(`Unable to hydrate species profile for ID "${id}"`, err);
        throw err;
      }
    } else {
      response = {
        id,
        gbif_taxon_key: fallback.gbifTaxonKey ?? 0,
        animal: fallback,
        cached: true,
        partial: false,
      };
    }
  }

  return {
    ...response,
    animal: {
      ...response.animal,
      id: response.animal.id ?? id,
      gbifTaxonKey: response.animal.gbifTaxonKey ?? response.gbif_taxon_key,
      averageLifespanYears: response.animal.averageLifespanYears ?? null,
      coolFacts: response.animal.coolFacts ?? [],
      habitat: response.animal.habitat ?? [],
      images: response.animal.images ?? [],
      diet: response.animal.diet || "Unknown",
      activityPattern: asActivityPattern(response.animal.activityPattern),
      conservationStatus: asConservationStatus(response.animal.conservationStatus),
      continents: asContinents(response.animal.continents),
      partial: response.partial ?? response.animal.partial ?? false,
    },
  };
}

export async function getCachedSpeciesProfiles(ids: string[]) {
  await initializeSpeciesStore();

  try {
    return await invoke<Animal[]>("get_cached_species_profiles", { ids });
  } catch (err) {
    reportError(`Failed to fetch cached species profiles for multiple IDs`, err);
    return ids
      .map((id) => animalMap.get(id))
      .filter((animal): animal is Animal => Boolean(animal));
  }
}
