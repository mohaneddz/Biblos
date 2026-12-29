import { useEffect, useState } from "react";
import { listOut } from "../../utils/measures";

export type RecordFetch =
  | { phase: "sources" }
  | { phase: "ai" }
  | { phase: "done"; changes: string[]; aiFailed: boolean }
  | { phase: "failed" };

/** Reads that finish sooner than this come from the local cache and need no indicator. */
const SHOW_AFTER_MS = 250;
const RESULT_VISIBLE_MS = 7000;

type Stage = { leaves: number; title: string; detail: string };

function progressOf(fetch: RecordFetch, loadingPhotos: boolean): Stage | null {
  if (fetch.phase === "sources") return { leaves: 0, title: "Fetching the full record", detail: "This page will update when it arrives." };
  if (fetch.phase === "ai") return { leaves: 1, title: "Adding details with AI", detail: "Descriptions and traits may still change." };
  if (fetch.phase === "done" && loadingPhotos) return { leaves: 2, title: "Finding photographs", detail: "The written record is ready." };
  return null;
}

function resultOf(fetch: RecordFetch): Stage {
  if (fetch.phase !== "done") return { leaves: 2, title: "Fetch failed", detail: "This is the saved record." };
  const summary = fetch.changes.length > 0 ? `Updated ${listOut(fetch.changes, "and")}.` : "Nothing changed.";
  return { leaves: 3, title: "Record complete", detail: fetch.aiFailed ? `${summary} AI details could not be added.` : summary };
}

const LEAVES = ["translate(18.6 47) scale(-1 1)", "translate(20.3 36)", "translate(21 24) scale(-0.82 0.82)"];
const PETALS = [0, 72, 144, 216, 288];

/** Puts out a leaf for each finished stage and flowers once the record is complete. */
function FetchSprig({ leaves, state }: { leaves: number; state: "growing" | "flowering" | "wilted" }) {
  return (
    <svg viewBox="-4 -2 48 62" aria-hidden="true" className={`fetch-sprig is-${state}`}>
      <path d="M18,60 C17,44 24,30 20,10" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      {LEAVES.map((placement, i) => (
        <g key={placement} transform={placement}>
          <g className={`fetch-leaf ${i < leaves ? "is-open" : i === leaves && state === "growing" ? "is-sprouting" : ""}`}>
            <path d="M0,0 C3,-9 12,-13 21,-11 C20,-2 10,5 0,0Z" fill="currentColor" />
            <path d="M1,-0.5 C7,-3 13,-7 18,-9.5" fill="none" stroke="var(--bg-surface)" strokeWidth="0.8" />
          </g>
        </g>
      ))}
      <g transform="translate(20 10)">
        <circle r="2.4" fill="currentColor" />
        <g className="fetch-bloom">
          {PETALS.map((angle) => (
            <path key={angle} transform={`rotate(${angle})`} d="M0,0 C-5,-4 -4,-10 0,-11 C4,-10 5,-4 0,0Z" fill="var(--accent-primary)" />
          ))}
          <circle r="2.5" fill="var(--accent-brass)" />
        </g>
      </g>
    </svg>
  );
}

/** Follows a background fetch of the open record, then says what it changed. */
export function RecordFetchStatus({ fetch, loadingPhotos }: { fetch: RecordFetch | null; loadingPhotos: boolean }) {
  const [visible, setVisible] = useState(false);
  const progress = fetch && progressOf(fetch, loadingPhotos);
  const running = Boolean(progress);
  const failed = fetch?.phase === "failed";
  const stage = progress ?? (fetch && resultOf(fetch));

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
      {stage && visible && (
        <div className="fetch-label">
          <FetchSprig leaves={stage.leaves} state={failed ? "wilted" : running ? "growing" : "flowering"} />
          <div>
            <p className="font-display text-[1.12rem] font-medium leading-tight tracking-[-0.01em]">{stage.title}</p>
            <p className="mt-1 text-[0.82rem] leading-snug text-[var(--ink-muted)]">{stage.detail}</p>
          </div>
        </div>
      )}
    </div>
  );
}
