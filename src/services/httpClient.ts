export type FetchRetryOptions = {
  /** Maximum number of attempts (including the initial request). Defaults to 3. */
  maxAttempts?: number;
  /** Backoff delays in milliseconds before each retry attempt. */
  retryDelaysMs?: number[];
  /** Per-attempt request timeout in milliseconds. Defaults to 15000. */
  timeoutMs?: number;
};

const RETRYABLE_STATUSES = new Set([429, 502, 503, 504]);
const DEFAULT_RETRY_DELAYS_MS = [400, 1200];

function parseRetryAfterMs(headerValue: string | null): number | null {
  if (!headerValue) return null;
  const seconds = Number(headerValue.trim());
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(seconds * 1000, 5000);
  }
  return null;
}

function sleep(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Fetch wrapper with per-attempt timeout and exponential backoff retry on
 * transient HTTP statuses (429, 502, 503, 504) and transient network failures.
 */
export async function fetchWithRetry(
  url: string,
  init: RequestInit = {},
  options: FetchRetryOptions = {},
): Promise<Response> {
  const maxAttempts = Math.max(1, options.maxAttempts ?? 3);
  const retryDelays = options.retryDelaysMs ?? DEFAULT_RETRY_DELAYS_MS;
  const timeoutMs = options.timeoutMs ?? 15_000;

  let lastError: unknown = null;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    if (init.signal?.aborted) {
      throw init.signal.reason ?? new DOMException("Aborted", "AbortError");
    }

    const controller = new AbortController();
    const onExternalAbort = () => controller.abort(init.signal?.reason);
    init.signal?.addEventListener("abort", onExternalAbort, { once: true });

    const timer =
      timeoutMs > 0
        ? setTimeout(() => controller.abort(new Error(`Request timed out after ${timeoutMs}ms`)), timeoutMs)
        : null;

    try {
      const response = await fetch(url, {
        ...init,
        signal: controller.signal,
      });

      if (RETRYABLE_STATUSES.has(response.status) && attempt + 1 < maxAttempts) {
        const retryAfterMs = parseRetryAfterMs(response.headers?.get?.("retry-after") ?? null);
        const delayMs = retryAfterMs ?? retryDelays[attempt] ?? retryDelays[retryDelays.length - 1] ?? 500;
        await sleep(delayMs);
        continue;
      }

      return response;
    } catch (err) {
      lastError = err;
      if (init.signal?.aborted || attempt + 1 >= maxAttempts) {
        throw err;
      }
      const delayMs = retryDelays[attempt] ?? retryDelays[retryDelays.length - 1] ?? 500;
      await sleep(delayMs);
    } finally {
      if (timer !== null) clearTimeout(timer);
      init.signal?.removeEventListener("abort", onExternalAbort);
    }
  }

  throw lastError ?? new Error(`Request failed for ${url}`);
}
