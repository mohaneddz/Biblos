import type { Animal } from "./animal";

export type SpeciesSearchHit = {
  id: string;
  gbif_taxon_key: number;
  scientific_name: string;
  canonical_name: string;
  common_name: string | null;
  rank: string;
  realm?: string | null;
  kingdom: string | null;
  phylum: string | null;
  class_name: string | null;
  order_name: string | null;
  family: string | null;
  genus: string | null;
  habitat?: string | null;
  diet?: string | null;
  activity_pattern?: string | null;
  conservation_status?: string | null;
  continents?: string | null;
  /** Comma-separated synonym / alternate vernacular names stored in the index */
  aliases?: string[];
  /** iNaturalist taxon ID — set when the hit was resolved via iNaturalist */
  inat_taxon_id?: number;
  /** Global iNaturalist observation count */
  observations_count?: number;
  /** Normalised global observation popularity score (0–1) */
  popularity_score?: number;
  /** True for extinct / prehistoric fauna */
  is_extinct?: boolean;
  /** Ocean depth zone for deep-sea / Abyssal species */
  depth_zone?: string | null;
  /** Geological era for extinct / prehistoric fauna */
  geological_era?: string | null;
  /** Wikidata entity Q-ID */
  wikidata_id?: string | null;
  /** Adult mass in kilograms (Wikidata) */
  weight_kg?: number | null;
  /** Body length in centimeters (Wikidata) */
  length_cm?: number | null;
  /** Wingspan in centimeters (Wikidata) */
  wingspan_cm?: number | null;
  /** Lifespan in years (Wikidata) */
  lifespan_years?: number | null;
  /** Top speed in km/h (Wikidata) */
  top_speed_kmh?: number | null;
  /** Concise 1-2 sentence species description */
  summary?: string | null;
  /** Verified English Wikipedia article URL */
  wikipedia_url?: string | null;
  /** Checked medium-size image URL stored in SQLite */
  image_url?: string | null;
  /** Explicit open license string for image_url */
  image_license?: string | null;
  /** Attribution credit for image_url */
  image_credit?: string | null;
  /** Image source name (iNaturalist, Wikimedia Commons, etc.) */
  image_source?: string | null;
  /** True when image_license permits commercial use */
  image_commercial_ok?: boolean;
  source: string;
  updated_at: string;
  score: number;
  match_reason: string;
  is_live_fallback: boolean;
};

/**
 * Structured filter object produced by the NL query parser (Groq JSON-schema mode).
 * All fields are optional — only those confidently parsed will be set.
 * `text_remainder` holds any part of the query not mapped to a filter.
 */
export type StructuredFilters = {
  habitat?: string;
  diet?: string;
  activityPattern?: string;
  conservationStatus?: string;
  continent?: string;
  className?: string;
  textRemainder?: string;
};

export type LocalSearchFilters = {
  realm?: string;
  kingdom?: string;
  phylum?: string;
  className?: string;
  order?: string;
  family?: string;
  genus?: string;
  species?: string;
  taxon?: string;
  habitat?: string;
  diet?: string;
  activityPattern?: string;
  conservationStatus?: string;
  continent?: string;
  country?: string;
  depthZone?: string;
  extinctOnly?: boolean;
  deepSeaOnly?: boolean;
  eraTokens?: string[];
  minLengthCm?: number;
  maxLengthCm?: number;
  minWeightKg?: number;
  maxWeightKg?: number;
  minLifespanYears?: number;
  maxLifespanYears?: number;
  minSpeedKmh?: number;
  sortBy?: "relevance" | "name-asc" | "class" | "largest" | "heaviest" | "longest-lived" | "fastest";
};

export type SearchResponse = {
  hits: SpeciesSearchHit[];
  used_live_fallback: boolean;
  total_count?: number;
};

export type HydratedProfileResponse = {
  id: string;
  gbif_taxon_key: number;
  animal: Animal;
  cached: boolean;
  partial: boolean;
};

export type GbifVernacularName = {
  vernacularName?: string;
  language?: string;
};

export type GbifSearchItem = {
  key?: number;
  nubKey?: number;
  taxonKey?: number;
  acceptedTaxonKey?: number;
  acceptedKey?: number;
  scientificName?: string;
  canonicalName?: string;
  vernacularName?: string;
  vernacularNames?: GbifVernacularName[];
  rank?: string;
  kingdom?: string;
  phylum?: string;
  class?: string;
  order?: string;
  family?: string;
  genus?: string;
};

export type GbifSearchPayload = {
  results?: GbifSearchItem[];
};

export type GbifSpeciesDetails = {
  key?: number;
  nubKey?: number;
  taxonKey?: number;
  scientificName?: string;
  canonicalName?: string;
  vernacularName?: string;
  rank?: string;
  kingdom?: string;
  phylum?: string;
  class?: string;
  order?: string;
  family?: string;
  genus?: string;
  species?: string;
  habitat?: string;
  threat?: string;
  extinct?: boolean;
};
