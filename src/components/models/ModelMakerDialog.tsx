import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Box, Scissors } from "lucide-react";
import { defaultEnvironmentForAnimal } from "../../data/modelEnvironments";
import { useCutout } from "../../hooks/useCutout";
import { useSpeciesMedia } from "../../hooks/useSpeciesMedia";
import { reportError } from "../../services/errorReporter";
import { reasonOf, type ModelFailure } from "../../services/models/modelError";
import {
  DEFAULT_LOCAL_CHOICES,
  DEFAULT_TRELLIS_CHOICES,
  localModellerStatus,
  localTrellisStatus,
  type LocalModeller,
  type LocalTrellis,
} from "../../services/models/localModeller";
import { ENGINES, makeModel, type EngineId, type MadeModel, type MakingStep } from "../../services/models/modelMaker";
import { saveModel, savedModelId } from "../../services/models/modelStore";
import { creditLine, CutoutError, cutOutBitmap, editablePhotos, loadPhoto, type CutoutPhoto, type MadeCutout } from "../../services/specimenCutoutService";
import { toastService } from "../../services/toastService";
import type { Animal } from "../../types/animal";
import type { SavedModel } from "../../types/model3d";
import { FULL_FRAME, framePixels, type CropFrame } from "../../utils/cropFrame";
import { displayNameOf } from "../../utils/lineage";
import { Dialog } from "../Dialog";
import { LocalModellerPanel } from "./LocalModellerPanel";
import { LocalTrellisPanel } from "./LocalTrellisPanel";
import { ModelViewer } from "./ModelViewer";
import { MODEL_FAILURES, stepWords } from "./modelWords";
import { PhotoCrop } from "./PhotoCrop";
import { ServiceKey } from "./ServiceKey";

type Work =
  | { at: "framing" }
  | { at: "cutting" }
  | { at: "cut"; cutout: MadeCutout; url: string; fromSaved?: boolean }
  | { at: "making"; cutout: MadeCutout; url: string; step: MakingStep; fromSaved?: boolean }
  | { at: "made"; cutout: MadeCutout; url: string; model: MadeModel; fromSaved?: boolean };

async function cutFrame(photo: CutoutPhoto, frame: CropFrame): Promise<MadeCutout> {
  const whole = await loadPhoto(photo.url);
  const { left, top, width, height } = framePixels(frame, whole.width, whole.height);
  const part = await createImageBitmap(whole, left, top, width, height);
  whole.close();
  return cutOutBitmap(part);
}

/** Photo, frame, cut-out, model: turns one of a species' photos into something that can be turned around. */
export function ModelMakerDialog({ animal, onClose, onSaved }: { animal: Animal; onClose: () => void; onSaved: (model: SavedModel) => void }) {
  const name = displayNameOf(animal);
  const savedCutout = useCutout(animal.id);
  const { gallery, loading } = useSpeciesMedia(animal, "full");
  const { photos, withheld } = useMemo(() => editablePhotos(animal, gallery), [animal, gallery]);
  const [chosen, setChosen] = useState<CutoutPhoto | null>(null);
  const [frame, setFrame] = useState<CropFrame>(FULL_FRAME);
  const [engine, setEngine] = useState<EngineId>("quick");
  const [work, setWork] = useState<Work>({ at: "framing" });
  const [failure, setFailure] = useState<ModelFailure | null>(null);
  const [modeller, setModeller] = useState<LocalModeller | null>(null);
  const [trellis, setTrellis] = useState<LocalTrellis | null>(null);
  const [choices, setChoices] = useState(DEFAULT_LOCAL_CHOICES);
  const [trellisChoices, setTrellisChoices] = useState(DEFAULT_TRELLIS_CHOICES);
  const running = useRef<AbortController | null>(null);
  const cutoutUrl = useRef("");
  const initializedFromSaved = useRef(false);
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

  // Automatically reuse the saved comparison cutout PNG first until the user chooses a different photo.
  useEffect(() => {
    if (!savedCutout || initializedFromSaved.current) return;
    initializedFromSaved.current = true;
    setChosen(savedCutout.photo);
    setWork({ at: "cut", cutout: savedCutout, url: savedCutout.url, fromSaved: true });
  }, [savedCutout]);

  const photo = chosen ?? photos[0] ?? null;

  useEffect(
    () => () => {
      running.current?.abort();
      URL.revokeObjectURL(cutoutUrl.current);
    },
    [],
  );

  const checkModeller = () =>
    localModellerStatus()
      .then((status) => {
        setModeller(status);
        if (status?.installed && status.graphicsCard) {
          setEngine((prev) => (prev === "localTrellis" ? prev : "local"));
        }
      })
      .catch((error) => reportError("Could not look for the local modeller", error));

  const checkTrellis = () =>
    localTrellisStatus()
      .then((status) => {
        setTrellis(status);
        if (status?.installed && status.graphicsCard) setEngine("localTrellis");
      })
      .catch((error) => reportError("Could not look for local TRELLIS.2", error));

  useEffect(() => {
    void checkTrellis();
    void checkModeller();
  }, []);

  const begin = () => {
    running.current?.abort();
    running.current = new AbortController();
    setFailure(null);
    return running.current.signal;
  };

  const backToFraming = () => {
    begin();
    setWork({ at: "framing" });
  };

  const choose = (option: CutoutPhoto) => {
    backToFraming();
    setChosen(option);
    setFrame(FULL_FRAME);
  };

  const cut = async () => {
    if (!photo) return;
    const signal = begin();
    setWork({ at: "cutting" });
    try {
      const cutout = await cutFrame(photo, frame);
      if (signal.aborted) return;
      URL.revokeObjectURL(cutoutUrl.current);
      cutoutUrl.current = URL.createObjectURL(cutout.png);
      setWork({ at: "cut", cutout, url: cutoutUrl.current });
    } catch (error) {
      if (signal.aborted) return;
      const nothingFound = error instanceof CutoutError && error.reason === "nothingFound";
      if (!nothingFound) reportError(`Could not cut out "${name}"`, error);
      setFailure(nothingFound ? "nothingFound" : "failed");
      setWork({ at: "framing" });
    }
  };

  const make = async (cutout: MadeCutout, url: string, fromSaved?: boolean) => {
    const signal = begin();
    setWork({ at: "making", cutout, url, step: { stage: "sending" }, fromSaved });
    try {
      const model = await makeModel(
        engine,
        cutout.png,
        (step) =>
          !signal.aborted &&
          setWork((prev) => (prev.at === "making" ? { ...prev, step } : prev)),
        signal,
        choices,
        trellisChoices,
      );
      if (!signal.aborted) setWork({ at: "made", cutout, url, model, fromSaved });
    } catch (error) {
      if (signal.aborted) return;
      console.warn("Model making failed", error);
      setFailure(reasonOf(error));
      setWork({ at: "cut", cutout, url, fromSaved });
    }
  };

  const keep = async ({ file, front }: MadeModel) => {
    if (!photo) return;
    try {
      const saved = await saveModel(
        {
          id: savedModelId(animal.id, "photo", crypto.randomUUID()),
          speciesId: animal.id,
          origin: "photo",
          title: name,
          author: photo.credit || "Unknown photographer",
          license: photo.license,
          sourceUrl: photo.sourceUrl ?? photo.url,
          front,
        },
        file,
      );
      toastService.success(`Kept the model of ${name}`);
      onSaved(saved);
    } catch (error) {
      reportError(`Could not keep the model of "${name}"`, error);
    }
  };

  const busy = work.at === "cutting" || work.at === "making";
  /** The choices below the picture need the room. */
  const choosing = work.at === "cut";
  const method = ENGINES.find(({ id }) => id === engine)!;
  const methods = ENGINES.filter(({ id }) => {
    if (id === "local") return Boolean(modeller);
    if (id === "localTrellis") return Boolean(trellis);
    return true;
  });
  const ready =
    engine === "local"
      ? Boolean(modeller?.installed && modeller.graphicsCard)
      : engine === "localTrellis"
        ? Boolean(trellis?.installed && trellis.graphicsCard)
        : true;
  const keyFor = engine === "tripo" ? "tripo" : "huggingFace";
  const askForKey = engine !== "local" && engine !== "localTrellis" && (failure === "needsToken" || failure === "badToken" || failure === "quota") && work.at === "cut";

  return (
    <Dialog
      title={`Model ${name} in 3D`}
      onClose={onClose}
      className="max-w-[52rem]"
      footer={
        <>
          {work.at !== "framing" && (
            <button type="button" className="ghost-button mr-auto" onClick={backToFraming}>
              <ArrowLeft className="h-4 w-4" />{" "}
              {busy ? "Stop" : work.fromSaved ? "Use a different photo" : "Change the frame"}
            </button>
          )}
          {(work.at === "framing" || work.at === "cutting") && (
            <button type="button" className="primary-button" disabled={!photo || busy} onClick={() => void cut()}>
              <Scissors className="h-4 w-4" /> Cut out the animal
            </button>
          )}
          {(work.at === "cut" || work.at === "making") && (
            <button type="button" className="primary-button" disabled={busy || !ready} onClick={() => void make(work.cutout, work.url, work.fromSaved)}>
              <Box className="h-4 w-4" /> Make it 3D
            </button>
          )}
          {work.at === "made" && (
            <>
              <button type="button" className="ghost-button" onClick={() => setWork({ at: "cut", cutout: work.cutout, url: work.url, fromSaved: work.fromSaved })}>
                {engine === "local" || engine === "localTrellis" ? "Change the detail or method" : "Try another method"}
              </button>
              <button type="button" className="primary-button" onClick={() => void keep(work.model)}>
                Keep it
              </button>
            </>
          )}
        </>
      }
    >
      <div
        ref={stageRef}
        className={`relative flex ${choosing ? "h-[min(17rem,30vh)]" : "h-[min(26rem,46vh)]"} items-center justify-center overflow-hidden rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/55`}
        aria-busy={busy}
      >
        {work.at === "framing" && photo && <PhotoCrop url={photo.url} frame={frame} onChange={setFrame} />}
        {work.at === "cutting" && photo && (
          <img src={photo.url} alt="" className="h-full w-full object-contain brightness-75 transition" />
        )}
        {(work.at === "cut" || work.at === "making") && (() => {
          const fitted =
            stageSize.w > 0 && stageSize.h > 0 && work.cutout.width > 0 && work.cutout.height > 0
              ? (() => {
                  const s = Math.min(stageSize.w / work.cutout.width, stageSize.h / work.cutout.height);
                  return { width: Math.round(work.cutout.width * s), height: Math.round(work.cutout.height * s) };
                })()
              : null;
          return (
            <div
              className="cutout-stage relative flex items-center justify-center overflow-hidden"
              style={fitted ? { width: fitted.width, height: fitted.height } : undefined}
            >
              <img
                src={work.url}
                alt={`${name} without its background`}
                className={`${fitted ? "h-full w-full" : "max-h-full max-w-full"} object-contain ${busy ? "brightness-75" : ""}`}
              />
            </div>
          );
        })()}
        {work.at === "made" && (
          <ModelViewer
            file={work.model.file}
            label={name}
            front={work.model.front}
            matte
            defaultEnvironment={defaultEnvironmentForAnimal(animal)}
            className="h-full w-full"
          />
        )}
        {busy && (
          <p role="status" className="absolute rounded-full bg-[var(--bg-surface)] px-4 py-2 text-[0.9rem] font-medium shadow-md">
            {work.at === "making" ? stepWords(work.step) : "Cutting out"}
          </p>
        )}
        {!photo && (
          <p className="max-w-[26rem] text-center text-[0.96rem] leading-relaxed">
            {loading ? "Looking for photos" : "No photo of this species has a licence that allows an edited version."}
          </p>
        )}
      </div>

      {failure && (
        <p role="alert" className="mt-4 text-[0.92rem] font-medium leading-relaxed text-[var(--accent-primary)]">
          {MODEL_FAILURES[failure]}
        </p>
      )}

      {work.at === "framing" && photos.length > 1 && (
        <div role="group" aria-label="Photos to model from" className="no-scrollbar -mx-1 mt-5 flex gap-2.5 overflow-x-auto p-1">
          {photos.map((option, i) => (
            <button
              key={option.url}
              type="button"
              aria-label={`${i === 0 ? "Main photo" : `Photo ${i + 1}`}, ${creditLine(option)}`}
              title={creditLine(option)}
              aria-pressed={option.url === photo?.url}
              onClick={() => choose(option)}
              className={`h-16 w-20 shrink-0 cursor-pointer overflow-hidden rounded-sm ${option.url === photo?.url ? "outline-2 outline-offset-2 outline-[var(--accent-primary)]" : "opacity-75 hover:opacity-100"}`}
            >
              <img src={option.url} alt="" loading="lazy" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}

      {work.at === "cut" && (
        <fieldset className={`mt-5 grid gap-3 ${methods.length >= 4 ? "sm:grid-cols-2 lg:grid-cols-3" : "sm:grid-cols-3"}`}>
          <legend className="sr-only">Method</legend>
          {methods.map((option) => (
            <label
              key={option.id}
              className={`cursor-pointer rounded-md border p-3.5 has-focus-visible:outline-2 ${engine === option.id ? "border-[var(--accent-primary)]" : "border-[var(--border-strong)] hover:border-[var(--ink-primary)]"}`}
            >
              <input
                type="radio"
                name="engine"
                className="sr-only"
                checked={engine === option.id}
                onChange={() => {
                  setEngine(option.id);
                  setFailure(null);
                }}
              />
              <span className="font-semibold">{option.name}</span>
              <span className="mt-1 block text-[0.84rem] leading-snug text-[var(--ink-muted)]">{option.note}</span>
            </label>
          ))}
        </fieldset>
      )}

      {work.at === "cut" && engine === "localTrellis" && trellis && (
        <div className="mt-5">
          <LocalTrellisPanel trellis={trellis} choices={trellisChoices} onChoose={setTrellisChoices} onInstalled={() => void checkTrellis()} />
        </div>
      )}

      {work.at === "cut" && engine === "local" && modeller && (
        <div className="mt-5">
          <LocalModellerPanel modeller={modeller} choices={choices} onChoose={setChoices} onInstalled={() => void checkModeller()} />
        </div>
      )}

      {askForKey && (
        <div className="mt-5">
          <ServiceKey key={keyFor} service={keyFor} onReady={() => setFailure(null)} />
        </div>
      )}

      <p className="mt-4 text-[0.8rem] leading-relaxed text-[var(--ink-muted)]">
        {work.at === "framing" && "Three-quarter views showing both the front and side work best. Draw the frame around one animal. "}
        {work.at === "cut" && engine === "localTrellis" && "The photo stays on this computer. TRELLIS.2 builds a real watertight PBR mesh (.glb) offline on your GPU. "}
        {work.at === "cut" && engine === "local" && "The photo stays on this computer. The result is made of splats, which look like the photo but cannot be 3D printed. "}
        {work.at === "cut" && engine !== "local" && engine !== "localTrellis" && `The cut-out is sent to ${method.maker} over the internet. The cutting itself happens on this computer. `}
        {work.at === "made" && "Everything the photo does not show is the model's guess, the far side most of all. "}
        {photo && `Photo: ${creditLine(photo)}. `}
        {work.at === "framing" && withheld > 0 && `${withheld} ${withheld === 1 ? "photo is" : "photos are"} left out because the licence forbids edited versions or is not recorded.`}
      </p>
    </Dialog>
  );
}
