/**
 * inatService.ts
 *
 * Wraps the iNaturalist taxa autocomplete API for the frontend.
 * Provides debounced, cancellable autocomplete with stale-while-revalidate caching.
 *
 * Role in the authoritative-first pipeline:
 *   - iNaturalist → common-name richness + popularity signals
 *   - GBIF match → canonical taxonomy (handled in Rust backend)
 *   - No AI involvement — candidates only come from authoritative sources.
 */

import { invoke } from "@tauri-apps/api/core";
import type { SpeciesSearchHit } from "../types/speciesStore";
import { reportError } from "./errorReporter";
import { fetchWithRetry } from "./httpClient";
import { fetchGbifMatchStrict } from "./gbifService";

// ── Session-level stale-while-revalidate cache ─────────────────────────────

const SESSION_CACHE_KEY_PREFIX = "biblos:inat:autocomplete:";
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

type CacheEntry = {
  hits: SpeciesSearchHit[];
  timestamp: number;
};

type InatApiTaxon = {
  id?: number;
  name?: string;
  preferred_common_name?: string;
  iconic_taxon_name?: string;
  observations_count?: number;
};

function hasSessionStorage(): boolean {
  return typeof sessionStorage !== "undefined";
}

function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function clearInatAutocompleteCache() {
  if (!hasSessionStorage()) return;
  try {
    const keys: string[] = [];
    for (let i = 0; i < sessionStorage.length; i += 1) {
      const k = sessionStorage.key(i);
      if (k && k.startsWith(SESSION_CACHE_KEY_PREFIX)) keys.push(k);
    }
    keys.forEach((k) => sessionStorage.removeItem(k));
  } catch {
    // ignore
  }
}

function readCache(query: string): SpeciesSearchHit[] | null {
  if (!hasSessionStorage()) return null;
  try {
    const raw = sessionStorage.getItem(SESSION_CACHE_KEY_PREFIX + query.toLowerCase());
    if (!raw) return null;
    const entry = JSON.parse(raw) as CacheEntry;
    if (Date.now() - entry.timestamp > CACHE_TTL_MS) {
      sessionStorage.removeItem(SESSION_CACHE_KEY_PREFIX + query.toLowerCase());
      return null;
    }
    return entry.hits;
  } catch {
    return null;
  }
}

function writeCache(query: string, hits: SpeciesSearchHit[]) {
  if (!hasSessionStorage()) return;
  try {
    const entry: CacheEntry = { hits, timestamp: Date.now() };
    sessionStorage.setItem(SESSION_CACHE_KEY_PREFIX + query.toLowerCase(), JSON.stringify(entry));
  } catch {
    // sessionStorage quota exceeded — ignore
  }
}

/**
 * Direct HTTP fallback for iNaturalist autocomplete (used in browser-only / `pnpm dev`
 * mode when the Tauri backend is unavailable). Canonicalises hits via GBIF strict match.
 */
export async function fetchInatAutocompleteDirect(
  query: string,
  limit = 20,
): Promise<SpeciesSearchHit[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const clampedLimit = Math.min(Math.max(limit, 1), 30);
  const url =
    `https://api.inaturalist.org/v1/taxa?q=${encodeURIComponent(trimmed)}` +
    `&taxon_id=1&per_page=${clampedLimit}&order_by=observations_count&rank=species,subspecies`;

  const response = await fetchWithRetry(url, { headers: { Accept: "application/json" } });
  if (!response.ok) return [];

  const payload = (await response.json()) as { results?: InatApiTaxon[] };
  const taxa = payload.results ?? [];
  if (taxa.length === 0) return [];

  const maxObs = Math.max(1, ...taxa.map((t) => t.observations_count ?? 0));

  const settled = await Promise.allSettled(
    taxa.slice(0, clampedLimit).map(async (taxon): Promise<SpeciesSearchHit | null> => {
      const scientificName = taxon.name?.trim();
      if (!scientificName) return null;
      const commonName = taxon.preferred_common_name?.trim() ?? "";
      const hit = await fetchGbifMatchStrict(scientificName, commonName, trimmed);
      if (!hit) return null;

      const popularity = Math.min(1, Math.max(0, (taxon.observations_count ?? 0) / maxObs));
      const aliases = [commonName, taxon.iconic_taxon_name ?? ""]
        .map((v) => v.trim())
        .filter((v, i, arr) => Boolean(v) && arr.indexOf(v) === i);

      return {
        ...hit,
        inat_taxon_id: taxon.id,
        popularity_score: popularity,
        aliases,
        source: "iNaturalist",
        score: hit.score + popularity * 30,
      } satisfies SpeciesSearchHit;
    }),
  );

  return settled
    .filter((r): r is PromiseFulfilledResult<SpeciesSearchHit | null> => r.status === "fulfilled")
    .map((r) => r.value)
    .filter((hit): hit is SpeciesSearchHit => Boolean(hit))
    .sort((a, b) => b.score - a.score);
}

// ── Debounced autocomplete ─────────────────────────────────────────────────

/** Pending debounce timer for the iNat autocomplete call */
let debounceTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Requests iNaturalist autocomplete results for the given query.
 *
 * - Results are debounced at 250ms to avoid hammering the API on every keystroke.
 * - Stale cached results are returned immediately while a fresh request is in flight.
 * - Calls the Tauri `search_inat_autocomplete` backend command which:
 *     1. Queries iNaturalist API (ordered by observations_count)
 *     2. Canonicalises each hit through GBIF match (rejects matchType=NONE)
 *     3. Upserts resolved records into the local SQLite index
 * - The returned AbortController can be used to cancel a pending debounce.
 *
 * @param query - Search term
 * @param onResults - Callback invoked when hits arrive (may be called twice: stale then fresh)
 * @param limit - Maximum number of hits to return (default 20)
 * @returns A cleanup function that cancels any pending debounced call
 */
export function searchInatAutocomplete(
  query: string,
  onResults: (hits: SpeciesSearchHit[]) => void,
  limit = 20,
): () => void {
  const trimmed = query.trim();

  // Clear any pending debounce
  if (debounceTimer !== null) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }

  if (!trimmed) {
    onResults([]);
    return () => {};
  }

  // Serve stale cache immediately (stale-while-revalidate)
  const cached = readCache(trimmed);
  if (cached) {
    onResults(cached);
  }

  let cancelled = false;

  debounceTimer = setTimeout(async () => {
    if (cancelled) return;
    try {
      let hits: SpeciesSearchHit[];
      if (isTauriRuntime()) {
        const response = await invoke<{ hits: SpeciesSearchHit[] }>("search_inat_autocomplete", {
          query: trimmed,
          limit,
        });
        hits = response.hits ?? [];
      } else {
        hits = await fetchInatAutocompleteDirect(trimmed, limit);
      }
      if (cancelled) return;
      writeCache(trimmed, hits);
      onResults(hits);
    } catch (err) {
      if (cancelled) return;
      reportError(`iNaturalist autocomplete failed for query "${trimmed}"`, err);
      // Don't clear results if we already served stale cache
      if (!cached) onResults([]);
    }
  }, 250);

  return () => {
    cancelled = true;
    if (debounceTimer !== null) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
  };
}
