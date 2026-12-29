import { useEffect, useState } from "react";
import { Check, Loader2, TriangleAlert } from "lucide-react";
import { listOut } from "../../utils/measures";

export type RecordFetch =
  | { phase: "sources" }
  | { phase: "ai" }
  | { phase: "done"; changes: string[]; aiFailed: boolean }
  | { phase: "failed" };

/** Reads that finish sooner than this come from the local cache and need no indicator. */
const SHOW_AFTER_MS = 250;
const RESULT_VISIBLE_MS = 7000;

function progressText(fetch: RecordFetch, loadingPhotos: boolean): string | null {
  if (fetch.phase === "sources") return "Fetching the full record";
  if (fetch.phase === "ai") return "Adding details with AI";
  if (fetch.phase === "done" && loadingPhotos) return "Record ready. Finding photographs";
  return null;
}

function resultText(fetch: RecordFetch): string {
  if (fetch.phase !== "done") return "Fetch failed. This is the saved record.";
  const summary = fetch.changes.length > 0 ? `Record complete. Updated ${listOut(fetch.changes, "and")}.` : "Record complete. Nothing changed.";
  return fetch.aiFailed ? `${summary} AI details could not be added.` : summary;
}

/** Follows a background fetch of the open record, then says what it changed. */
export function RecordFetchStatus({ fetch, loadingPhotos }: { fetch: RecordFetch | null; loadingPhotos: boolean }) {
  const [visible, setVisible] = useState(false);
  const progress = fetch && progressText(fetch, loadingPhotos);
  const running = Boolean(progress);
  const failed = fetch?.phase === "failed";

  useEffect(() => {
    if (!fetch) {
      setVisible(false);
      return;
    }
    if (failed) setVisible(true);
    const timer = window.setTimeout(() => setVisible(running), running ? SHOW_AFTER_MS : RESULT_VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [fetch, running, failed]);

  return (
    <div role="status" className="pointer-events-none sticky bottom-6 z-40 flex h-0 items-end justify-center px-6">
      {fetch && visible && (
        <p className="animate-fade-in flex max-w-[34rem] items-center gap-3 rounded-lg bg-[#16211b] px-4 py-3 text-[0.92rem] leading-snug text-[#F2F0E6] shadow-[0_14px_34px_rgba(8,14,11,0.36)]">
          {running ? (
            <Loader2 aria-hidden="true" className="h-4 w-4 shrink-0 animate-spin text-[#D9B45B]" />
          ) : failed ? (
            <TriangleAlert aria-hidden="true" className="h-4 w-4 shrink-0 text-[#E0694F]" />
          ) : (
            <Check aria-hidden="true" className="h-4 w-4 shrink-0 text-[#8FC078]" />
          )}
          {progress ?? resultText(fetch)}
        </p>
      )}
    </div>
  );
}
