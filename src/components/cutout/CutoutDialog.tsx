import { useEffect, useMemo, useRef, useState } from "react";
import { ImageDown, RotateCcw, Scissors } from "lucide-react";
import { useCutout } from "../../hooks/useCutout";
import { useSpeciesMedia } from "../../hooks/useSpeciesMedia";
import { reportError } from "../../services/errorReporter";
import {
  creditLine,
  CutoutError,
  editablePhotos,
  exportCutout,
  makeCutout,
  removeCutout,
  saveCutout,
  type CutoutFailure,
  type CutoutPhoto,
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
  failed: "The cut-out failed. Try again, or pick another photo below.",
};

const ISSUES: Record<CutoutIssue, string> = {
  cropped: "The animal runs out of the frame, so part of it is missing.",
  several: "More than one animal was cut out.",
  soft: "The edges are uncertain here. Look closely before you use it.",
};

type CachedResult = { made: MadeCutout; url: string };
type Job =
  | { status: "idle" }
  | { status: "working" }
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

  const { photos, withheld } = useMemo(() => editablePhotos(animal, gallery), [animal, gallery]);

  const photo = chosen ?? photos[0] ?? null;
  const photoUrl = photo?.url;

  // Revoke any object URLs created in this dialog session when unmounting.
  useEffect(() => {
    const cache = resultsCacheRef.current;
    return () => {
      for (const entry of cache.values()) URL.revokeObjectURL(entry.url);
      cache.clear();
    };
  }, []);

  // Switching photos only previews the selected image (or restores a cutout already made for it in this session).
  useEffect(() => {
    requestIdRef.current += 1;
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
    setJob({ status: "working" });
    makeCutout(photo)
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
        if (reason === "failed") reportError(`Could not cut out "${name}"`, error);
        setJob({ status: "failed", reason });
      });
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
          ) : (
            <button type="button" className="primary-button" disabled={!photo || working} onClick={runCutout}>
              <Scissors className="h-4 w-4" /> {working ? "Cutting out..." : "Cut out photo"}
            </button>
          )}
        </>
      }
    >
      <div className="relative flex h-[min(24rem,42vh)] items-center justify-center overflow-hidden rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/55 p-3" aria-busy={working}>
        {done && (
          <div className="cutout-stage relative inline-flex max-h-full max-w-full items-center justify-center overflow-hidden rounded-sm border border-[var(--border-subtle)]">
            <img
              src={job.url}
              alt={`${name} without its background`}
              className="reveal-in max-h-[calc(min(24rem,42vh)-1.5rem)] max-w-full object-contain"
            />
          </div>
        )}
        {job.status === "idle" && photo && (
          <img src={photo.url} alt={`Selected photo of ${name}`} className="max-h-full max-w-full rounded-sm object-contain" />
        )}
        {working && photo && (
          <>
            <img src={photo.url} alt="" className="max-h-full max-w-full rounded-sm object-contain brightness-75 transition" />
            <p role="status" className="absolute rounded-full bg-[var(--bg-surface)] px-4 py-2 text-[0.9rem] font-medium shadow-md">
              Cutting out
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
