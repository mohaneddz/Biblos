import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowUpRight, Box, Download, Search, Trash2 } from "lucide-react";
import { defaultEnvironmentForHabitats } from "../../data/modelEnvironments";
import { useSavedModels } from "../../hooks/useSavedModels";
import { assetUrl } from "../../services/assetPackLoader";
import { confirmService } from "../../services/confirmService";
import { reportError } from "../../services/errorReporter";
import { exportModel, formatOf } from "../../services/models/exportModel";
import { modelFile, removeModel } from "../../services/models/modelStore";
import { openExternal } from "../../services/openExternal";
import { toastService } from "../../services/toastService";
import type { Animal } from "../../types/animal";
import type { SavedModel } from "../../types/model3d";
import { binomialOf, displayNameOf } from "../../utils/lineage";
import { ModelMakerDialog } from "./ModelMakerDialog";
import { ModelSearchDialog } from "./ModelSearchDialog";
import { ModelViewer } from "./ModelViewer";
import { ORIGIN_NAMES, sizeWords } from "./modelWords";

function creditOf({ origin, title, author, license }: SavedModel): string {
  if (origin === "photo") return `Modelled by AI from a photo: ${[author, license].filter(Boolean).join(", ")}. Whatever the photo does not show is a guess.`;
  return `"${title}" by ${author}, ${license || "no licence given"}, from ${ORIGIN_NAMES[origin]}.`;
}

export default function ScanTab({ animal }: { animal: Animal }) {
  const name = displayNameOf(animal);
  const models = useSavedModels(animal.id);
  const [dialog, setDialog] = useState<"search" | "maker" | null>(null);
  const [shownId, setShownId] = useState<string | null>(null);
  const [file, setFile] = useState<Blob | null>(null);
  const shown = models?.find(({ id }) => id === shownId) ?? models?.[0] ?? null;
  const openId = shown?.id;

  useEffect(() => {
    setFile(null);
    if (!openId) return;
    let active = true;
    modelFile(openId)
      .then((found) => active && setFile(found ?? null))
      .catch((error) => reportError("Could not read the saved model", error));
    return () => {
      active = false;
    };
  }, [openId]);

  const saved = (model: SavedModel) => {
    setShownId(model.id);
    setDialog(null);
  };

  const download = async () => {
    if (!shown || !file) return;
    try {
      const path = await exportModel(shown.title, file);
      toastService.success(path ? `Saved to ${path}` : `Saved the ${formatOf(file)}`);
    } catch (error) {
      reportError(`Could not save the model "${shown.title}"`, error);
    }
  };

  const remove = (model: SavedModel) =>
    confirmService.show({
      title: `Remove "${model.title}"?`,
      message: model.origin === "photo" ? "The model is deleted from this computer. Making it again may turn out differently." : "The model is deleted from this computer. You can download it again.",
      confirmText: "Remove",
      onConfirm: () => void removeModel(model.id).catch((error) => reportError(`Could not remove "${model.title}"`, error)),
    });

  const actions = (
    <div className="flex flex-wrap justify-center gap-3">
      <button type="button" className="primary-button" onClick={() => setDialog("maker")}>
        <Box className="h-4 w-4" /> Make one from a photo
      </button>
      <button type="button" className="ghost-button" onClick={() => setDialog("search")}>
        <Search className="h-4 w-4" /> Search Sketchfab and the Smithsonian
      </button>
      <button type="button" className="ghost-button" onClick={() => void openExternal(`https://www.morphosource.org/catalog/media?q=${encodeURIComponent(binomialOf(animal))}`)}>
        MorphoSource <ArrowUpRight className="h-4 w-4" />
      </button>
    </div>
  );

  return (
    <div className="mx-auto max-w-[64rem]">
      {shown && (
        <>
          <div className="h-[min(38rem,64vh)] rounded-lg bg-[var(--bg-surface-muted)]">
            {file && (
              <ModelViewer
                file={file}
                label={shown.title}
                front={shown.front}
                matte={shown.origin === "photo"}
                defaultEnvironment={defaultEnvironmentForHabitats(animal.habitat)}
                className="h-full w-full rounded-lg"
              />
            )}
          </div>
          <div className="mt-4 flex flex-wrap items-start justify-between gap-x-8 gap-y-3">
            <p className="max-w-[40rem] text-[0.88rem] leading-relaxed text-[var(--ink-muted)]">
              {creditOf(shown)}{" "}
              <button type="button" onClick={() => void openExternal(shown.sourceUrl)} className="cursor-pointer underline underline-offset-4 hover:text-[var(--accent-primary)]">
                Source
              </button>
            </p>
            <div className="flex gap-2">
              <button type="button" className="ghost-button" disabled={!file} onClick={() => void download()}>
                <Download className="h-4 w-4" /> {file ? formatOf(file) : "File"}, {sizeWords(shown.bytes)}
              </button>
              <button type="button" className="ghost-button" onClick={() => remove(shown)}>
                <Trash2 className="h-4 w-4" /> Remove
              </button>
            </div>
          </div>
          {models && models.length > 1 && (
            <div role="group" aria-label="Saved models" className="mt-6 flex flex-wrap gap-2">
              {models.map((model) => (
                <button
                  key={model.id}
                  type="button"
                  aria-pressed={model.id === shown.id}
                  onClick={() => setShownId(model.id)}
                  className={`max-w-[16rem] cursor-pointer rounded-md border px-4 py-2 text-left ${model.id === shown.id ? "border-[var(--accent-primary)]" : "border-[var(--border-strong)] hover:border-[var(--ink-primary)]"}`}
                >
                  <span className="block truncate text-[0.92rem] font-semibold">{model.title}</span>
                  <span className="block text-[0.8rem] text-[var(--ink-muted)]">{ORIGIN_NAMES[model.origin]}</span>
                </button>
              ))}
            </div>
          )}
          <div className="mt-10">{actions}</div>
        </>
      )}

      {models?.length === 0 && (
        <div className="flex flex-col items-center py-8 text-center">
          <img src={assetUrl("fossil/vertebra")} alt="" className="h-52" />
          <h2 className="section-heading mt-6">No 3D model yet</h2>
          <p className="mb-6 mt-3 max-w-[36rem] text-[0.96rem] leading-relaxed text-[var(--ink-secondary)]">
            Build one of {name} from a photo, or save a scan from an open collection. Saved models stay on this computer and open without a connection.
          </p>
          {actions}
        </div>
      )}

      {/* The tab panel is animated with a transform, which would hold a fixed dialog inside it. */}
      {dialog &&
        createPortal(
          dialog === "maker" ? (
            <ModelMakerDialog animal={animal} onClose={() => setDialog(null)} onSaved={saved} />
          ) : (
            <ModelSearchDialog animal={animal} onClose={() => setDialog(null)} onSaved={saved} />
          ),
          document.body,
        )}
    </div>
  );
}
