import { useEffect, useMemo, useRef, useState } from "react";
import { ImageDown } from "lucide-react";
import { useCutout } from "../../hooks/useCutout";
import { useSpeciesMedia } from "../../hooks/useSpeciesMedia";
import { reportError } from "../../services/errorReporter";
import {
  creditLine,
  CutoutError,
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
import { cutoutRight } from "../../utils/imageRights";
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

type Job = { status: "idle" } | { status: "working" } | { status: "done"; made: MadeCutout; url: string } | { status: "failed"; reason: CutoutFailure };

export function CutoutDialog({ animal, onClose }: { animal: Animal; onClose: () => void }) {
  const name = displayNameOf(animal);
  const saved = useCutout(animal.id);
  const { gallery, loading } = useSpeciesMedia(animal, "full");
  const [chosen, setChosen] = useState<CutoutPhoto | null>(null);
  const [job, setJob] = useState<Job>({ status: "idle" });
  const [wholeAnimal, setWholeAnimal] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const exporting = useRef(false);

  const { photos, withheld } = useMemo(() => {
    const hero = animal.heroImage ?? animal.images[0];
    const all: CutoutPhoto[] = [
      ...(hero ? [{ url: hero, credit: animal.imageCredit ?? "", license: animal.imageLicense ?? "" }] : []),
      ...gallery.map((asset) => ({ url: asset.url, credit: asset.attribution ?? "", license: asset.license ?? "", sourceUrl: asset.sourceUrl })),
    ];
    const known = all.filter((photo, i) => all.findIndex(({ url }) => url === photo.url) === i);
    const usable = known.filter((photo) => cutoutRight(photo.license) === "allowed");
    return { photos: usable.slice(0, 12), withheld: known.length - usable.length };
  }, [animal, gallery]);

  const photo = chosen ?? photos[0] ?? null;
  const photoUrl = photo?.url;

  useEffect(() => {
    if (!photo) return;
    let active = true;
    let url = "";
    setJob({ status: "working" });
    makeCutout(photo)
      .then((made) => {
        if (!active) return;
        url = URL.createObjectURL(made.png);
        setWholeAnimal(!made.issues.includes("cropped") && !made.issues.includes("several"));
        setJob({ status: "done", made, url });
      })
      .catch((error: unknown) => {
        if (!active) return;
        const reason = error instanceof CutoutError ? error.reason : "failed";
        if (reason === "failed") reportError(`Could not cut out "${name}"`, error);
        setJob({ status: "failed", reason });
      });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
    // The photo object is rebuilt whenever the gallery loads. Only a different photo is a new job.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photoUrl, attempt]);

  const keep = async () => {
    if (job.status !== "done" || !photo) return;
    try {
      const { png, width, height, issues } = job.made;
      await saveCutout({ speciesId: animal.id, png, width, height, issues, photo, wholeAnimal });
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
          <button type="button" className="ghost-button" disabled={!done} onClick={() => void download()}>
            <ImageDown className="h-4 w-4" /> Save PNG
          </button>
          <button type="button" className="primary-button" disabled={!done} onClick={() => void keep()}>
            Use in comparisons
          </button>
        </>
      }
    >
      <div className="cutout-stage relative flex h-[min(24rem,42vh)] items-center justify-center overflow-hidden rounded-md p-5" aria-busy={job.status === "working"}>
        {done && <img src={job.url} alt={`${name} without its background`} className="reveal-in max-h-full max-w-full object-contain" />}
        {job.status === "working" && photo && (
          <>
            <img src={photo.url} alt="" className="max-h-full max-w-full object-contain opacity-40" />
            <p role="status" className="absolute rounded-full bg-[var(--bg-surface)] px-4 py-2 text-[0.9rem] font-medium">
              Cutting out
            </p>
          </>
        )}
        {job.status === "failed" && (
          <div role="alert" className="max-w-[26rem] text-center text-[0.96rem] leading-relaxed">
            <p>{FAILURES[job.reason]}</p>
            {job.reason !== "nothingFound" && (
              <button type="button" className="ghost-button mt-4" onClick={() => setAttempt((count) => count + 1)}>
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
