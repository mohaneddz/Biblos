import { useEffect, useState } from "react";
import { fetchWithRetry } from "./httpClient";

export type WikipediaSummary = {
  title: string;
  extract?: string;
  thumbnailUrl?: string | null;
  pageUrl?: string;
};

const cache = new Map<string, WikipediaSummary>();

export function clearWikipediaSummaryCache() {
  cache.clear();
}

export async function fetchWikipediaSummary(title: string): Promise<WikipediaSummary> {
  const key = title.trim();
  if (!key) {
    return { title, thumbnailUrl: null };
  }
  if (cache.has(key)) {
    return cache.get(key)!;
  }

  try {
    const response = await fetchWithRetry(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(key)}`,
      { headers: { Accept: "application/json" } },
    );
    if (!response.ok) {
      const fallback: WikipediaSummary = { title: key, thumbnailUrl: null };
      // Only cache deterministic 404 misses; never permanently cache 429/5xx transient failures.
      if (response.status === 404) {
        cache.set(key, fallback);
      }
      return fallback;
    }

    const payload = (await response.json()) as {
      title?: string;
      extract?: string;
      thumbnail?: { source?: string };
      content_urls?: { desktop?: { page?: string } };
    };

    const summary = {
      title: payload.title ?? key,
      extract: payload.extract,
      thumbnailUrl: payload.thumbnail?.source ?? null,
      pageUrl: payload.content_urls?.desktop?.page,
    } satisfies WikipediaSummary;
    cache.set(key, summary);
    return summary;
  } catch {
    return { title: key, thumbnailUrl: null };
  }
}

export function useWikipediaSummaries(titles: string[]) {
  const [summaries, setSummaries] = useState<Record<string, WikipediaSummary>>({});

  useEffect(() => {
    let active = true;
    const pending = titles.filter((title) => !summaries[title]);
    if (pending.length === 0) {
      return;
    }

    void Promise.all(pending.map((title) => fetchWikipediaSummary(title))).then((results) => {
      if (!active) {
        return;
      }

      setSummaries((current) => {
        const next = { ...current };
        for (const result of results) {
          next[result.title] = result;
        }
        for (let index = 0; index < pending.length; index += 1) {
          next[pending[index]] = results[index];
        }
        return next;
      });
    });

    return () => {
      active = false;
    };
  }, [summaries, titles]);

  return summaries;
}
