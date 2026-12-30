import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ImageDown, Loader2, RotateCcw, Scissors, X } from "lucide-react";
import { useCutout } from "../../hooks/useCutout";
import { useSpeciesMedia } from "../../hooks/useSpeciesMedia";
import { reportError } from "../../services/errorReporter";
import {
  cancelActiveCutout,
  creditLine,
  CutoutError,
  editablePhotos,
  exportCutout,
  makeCutout,
  removeCutout,
  saveCutout,
  type CutoutFailure,
  type CutoutPhoto,
  type CutoutStage,
  type MadeCutout,
} from "../../services/specimenCutoutService";
import { toastService } from "../../services/toastService";
import type { Animal } from "../../types/animal";
import type { CutoutIssue } from "../../utils/cutoutMask";
import { displayNameOf } from "../../utils/lineage";
import { Dialog } from "../Dialog";

const FAILURES: Record<CutoutFailure, string> = {
  nothingFound: "No animal stands out clearly from the background in this photo. Pick another one below.",
  photoUnavailable: "This photo could not be loaded. Check the connection, or pick another one below.",
  noModel: "The cut-out model is missing from this build. Run scripts/prepareCutoutModel.py once, then try again.",
  timedOut: "Cutting took too long and was stopped so the app stays responsive. Try again or pick another photo.",
  cancelled: "Cut-out cancelled.",
  failed: "The cut-out failed. Try again, or pick another photo below.",
};

const STAGE_LABELS: Record<CutoutStage, string> = {
  fetchingPhoto: "Downloading photo…",
  loadingModel: "Loading cut-out model (first run only)…",
  initializing: "Starting segmentation engine…",
  segmenting: "Removing background…",
  refining: "Refining edges…",
};

const ISSUES: Record<CutoutIssue, string> = {
  cropped: "The animal runs out of the frame, so part of it is missing.",
  several: "More than one animal was cut out.",
  soft: "The edges are uncertain here. Look closely before you use it.",
};

type CachedResult = { made: MadeCutout; url: string };
type Job =
  | { status: "idle" }
  | { status: "working"; stage: CutoutStage; engine?: "webgpu" | "wasm" }
  | { status: "done"; made: MadeCutout; url: string }
  | { status: "failed"; reason: CutoutFailure };

export function CutoutDialog({ animal, onClose }: { animal: Animal; onClose: () => void }) {
  const name = displayNameOf(animal);
  const saved = useCutout(animal.id);
  const { gallery, loading } = useSpeciesMedia(animal, "full");
  const [chosen, setChosen] = useState<CutoutPhoto | null>(null);
  const [job, setJob] = useState<Job>({ status: "idle" });
  const [wholeAnimal, setWholeAnimal] = useState(false);
  const exporting = useRef(false);
  const requestIdRef = useRef(0);
  const resultsCacheRef = useRef<Map<string, CachedResult>>(new Map());
  const stageRef = useRef<HTMLDivElement>(null);
  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

  useLayoutEffect(() => {
    const node = stageRef.current;
    if (!node) return;
    const measure = () => {
      const rect = node.getBoundingClientRect();
      setStageSize({ w: rect.width, h: rect.height });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const { photos, withheld } = useMemo(() => editablePhotos(animal, gallery), [animal, gallery]);

  const photo = chosen ?? photos[0] ?? null;
  const photoUrl = photo?.url;

  // Revoke any object URLs and cancel any in-flight worker job when unmounting.
  useEffect(() => {
    const cache = resultsCacheRef.current;
    return () => {
      cancelActiveCutout();
      for (const entry of cache.values()) URL.revokeObjectURL(entry.url);
      cache.clear();
    };
  }, []);

  // Switching photos cancels any in-flight cut-out and previews the newly selected photo.
  useEffect(() => {
    requestIdRef.current += 1;
    cancelActiveCutout();
    if (!photoUrl) {
      setJob({ status: "idle" });
      return;
    }
    const cached = resultsCacheRef.current.get(photoUrl);
    if (cached) {
      setWholeAnimal(!cached.made.issues.includes("cropped") && !cached.made.issues.includes("several"));
      setJob({ status: "done", made: cached.made, url: cached.url });
      return;
    }
    setJob({ status: "idle" });
  }, [photoUrl]);

  const runCutout = () => {
    if (!photo) return;
    const targetUrl = photo.url;
    const requestId = ++requestIdRef.current;
    setJob({ status: "working", stage: "fetchingPhoto" });
    makeCutout(photo, (stage, engine) => {
      if (requestIdRef.current !== requestId) return;
      setJob({ status: "working", stage, engine });
    })
      .then((made) => {
        const url = URL.createObjectURL(made.png);
        const previous = resultsCacheRef.current.get(targetUrl);
        if (previous) URL.revokeObjectURL(previous.url);
        resultsCacheRef.current.set(targetUrl, { made, url });
        if (requestIdRef.current !== requestId) return;
        setWholeAnimal(!made.issues.includes("cropped") && !made.issues.includes("several"));
        setJob({ status: "done", made, url });
      })
      .catch((error: unknown) => {
        if (requestIdRef.current !== requestId) return;
        const reason = error instanceof CutoutError ? error.reason : "failed";
        if (reason === "cancelled") {
          setJob({ status: "idle" });
          return;
        }
        if (reason === "failed") reportError(`Could not cut out "${name}"`, error);
        setJob({ status: "failed", reason });
      });
  };

  const stopCutout = () => {
    requestIdRef.current += 1;
    cancelActiveCutout();
    setJob({ status: "idle" });
  };

  const keep = async () => {
    if (job.status !== "done" || !photo) return;
    try {
      const { png, width, height, issues, metrics } = job.made;
      await saveCutout({ speciesId: animal.id, png, width, height, issues, metrics, photo, wholeAnimal });
      toastService.success(`${name} now stands in your comparisons`);
      onClose();
    } catch (error) {
      reportError(`Could not keep the cut-out of "${name}"`, error);
    }
  };

  const download = async () => {
    if (job.status !== "done" || !photo || exporting.current) return;
    exporting.current = true;
    try {
      const path = await exportCutout(name, job.made.png, photo);
      toastService.success(path ? `Saved to ${path}` : "Saved the PNG");
    } catch (error) {
      reportError(`Could not save the cut-out of "${name}"`, error);
    } finally {
      exporting.current = false;
    }
  };

  const done = job.status === "done";
  const working = job.status === "working";

  return (
    <Dialog
      title={`Cut out ${name}`}
      onClose={onClose}
      className="max-w-[46rem]"
      footer={
        <>
          {saved && (
            <button
              type="button"
              className="ghost-button mr-auto"
              onClick={() => {
                void removeCutout(animal.id).then(() => toastService.success("Removed the cut-out"));
              }}
            >
              Remove the one in use
            </button>
          )}
          {done ? (
            <>
              <button type="button" className="ghost-button" onClick={runCutout} title="Run cut-out again on this photo">
                <RotateCcw className="h-4 w-4" /> Re-cut
              </button>
              <button type="button" className="ghost-button" onClick={() => void download()}>
                <ImageDown className="h-4 w-4" /> Save PNG
              </button>
              <button type="button" className="primary-button" onClick={() => void keep()}>
                Use in comparisons
              </button>
            </>
          ) : working ? (
            <button type="button" className="ghost-button" onClick={stopCutout}>
              <X className="h-4 w-4" /> Cancel
            </button>
          ) : (
            <button type="button" className="primary-button" disabled={!photo} onClick={runCutout}>
              <Scissors className="h-4 w-4" /> Cut out photo
            </button>
          )}
        </>
      }
    >
      <div
        ref={stageRef}
        className="relative flex h-[min(24rem,42vh)] items-center justify-center overflow-hidden rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/55"
        aria-busy={working}
      >
        {done && (() => {
          const fitted =
            stageSize.w > 0 && stageSize.h > 0 && job.made.width > 0 && job.made.height > 0
              ? (() => {
                  const s = Math.min(stageSize.w / job.made.width, stageSize.h / job.made.height);
                  return { width: Math.round(job.made.width * s), height: Math.round(job.made.height * s) };
                })()
              : null;
          return (
            <div
              className="cutout-stage relative flex items-center justify-center overflow-hidden"
              style={fitted ? { width: fitted.width, height: fitted.height } : undefined}
            >
              <img
                src={job.url}
                alt={`${name} without its background`}
                className={`reveal-in ${fitted ? "h-full w-full" : "max-h-full max-w-full"} object-contain`}
              />
            </div>
          );
        })()}
        {job.status === "idle" && photo && (
          <img src={photo.url} alt={`Selected photo of ${name}`} className="h-full w-full object-contain" />
        )}
        {job.status === "working" && photo && (
          <>
            <img src={photo.url} alt="" className="h-full w-full object-contain brightness-75 transition" />
            <p role="status" className="absolute inline-flex items-center gap-2 rounded-full bg-[var(--bg-surface)] px-4 py-2 text-[0.88rem] font-medium shadow-md">
              <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-primary)]" />
              <span>{STAGE_LABELS[job.stage]}</span>
              {job.engine && (
                <span className="text-[0.72rem] uppercase tracking-wider text-[var(--ink-muted)]">
                  {job.engine === "webgpu" ? "GPU" : "CPU"}
                </span>
              )}
            </p>
          </>
        )}
        {job.status === "failed" && (
          <div role="alert" className="max-w-[26rem] text-center text-[0.96rem] leading-relaxed">
            <p>{FAILURES[job.reason]}</p>
            {job.reason !== "nothingFound" && (
              <button type="button" className="ghost-button mt-4" onClick={runCutout}>
                Try again
              </button>
            )}
          </div>
        )}
        {!photo && (
          <p className="max-w-[26rem] text-center text-[0.96rem] leading-relaxed">
            {loading ? "Looking for photos" : "No photo of this species has a licence that allows an edited version."}
          </p>
        )}
      </div>

      {job.status === "idle" && photo && (
        <p className="mt-4 text-[0.9rem] text-[var(--ink-secondary)]">
          {photos.length > 1
            ? "Pick the clearest full-body photo below, then click Cut out photo."
            : "Click Cut out photo to remove the background."}
        </p>
      )}
      {done && job.made.issues.length > 0 && (
        <p role="status" className="mt-4 text-[0.92rem] font-medium leading-relaxed text-[var(--accent-primary)]">
          {job.made.issues.map((issue) => ISSUES[issue]).join(" ")}
        </p>
      )}
      {done && (
        <label className="mt-4 flex w-fit cursor-pointer items-center gap-2.5 text-[0.92rem]">
          <input type="checkbox" checked={wholeAnimal} onChange={(event) => setWholeAnimal(event.target.checked)} />
          This shows one whole animal, so it can be drawn to scale
        </label>
      )}

      {photos.length > 1 && (
        <div role="group" aria-label="Photos to cut from" className="no-scrollbar -mx-1 mt-5 flex gap-2.5 overflow-x-auto p-1">
          {photos.map((option, i) => (
            <button
              key={option.url}
              type="button"
              aria-label={`Photo ${i + 1}, ${creditLine(option)}`}
              title={creditLine(option)}
              aria-pressed={option.url === photoUrl}
              onClick={() => setChosen(option)}
              className={`h-16 w-20 shrink-0 cursor-pointer overflow-hidden rounded-sm ${option.url === photoUrl ? "outline-2 outline-offset-2 outline-[var(--accent-primary)]" : "opacity-75 hover:opacity-100"}`}
            >
              <img src={option.url} alt="" loading="lazy" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}

      <p className="mt-4 text-[0.8rem] leading-relaxed text-[var(--ink-muted)]">
        {photo && `Photo: ${creditLine(photo)}. The credit is saved inside the PNG, and the licence still applies to it. `}
        {withheld > 0 &&
          `${withheld} ${withheld === 1 ? "photo is" : "photos are"} left out because the licence forbids edited versions or is not recorded.`}
      </p>
    </Dialog>
  );
}
