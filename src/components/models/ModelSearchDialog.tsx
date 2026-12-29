import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowUpRight, Check, Download, Search } from "lucide-react";
import { useSavedModels } from "../../hooks/useSavedModels";
import { downloadGlb, type OnProgress } from "../../services/models/modelDownload";
import { ModelError, reasonOf, type ModelFailure } from "../../services/models/modelError";
import { saveModel, savedModelId } from "../../services/models/modelStore";
import { downloadFromSketchfab, searchSketchfab, sketchfabEmbedUrl, sketchfabToken } from "../../services/models/sketchfab";
import { searchSmithsonian, smithsonianEmbedUrl } from "../../services/models/smithsonian";
import { openExternal } from "../../services/openExternal";
import { toastService } from "../../services/toastService";
import type { Animal } from "../../types/animal";
import type { ModelHit, ModelPage, SavedModel } from "../../types/model3d";
import { binomialOf, displayNameOf } from "../../utils/lineage";
import { Dialog } from "../Dialog";
import { MODEL_FAILURES, sizeWords } from "./modelWords";
import { ServiceKey } from "./ServiceKey";

type Source = ModelHit["origin"];

const SOURCES: Record<Source, { name: string; search: (query: string, next: string | null, signal: AbortSignal) => Promise<ModelPage>; embed: (uid: string) => string }> = {
  sketchfab: { name: "Sketchfab", search: searchSketchfab, embed: sketchfabEmbedUrl },
  smithsonian: { name: "Smithsonian", search: searchSmithsonian, embed: smithsonianEmbedUrl },
};

/** Pages already fetched since the app opened, so going back to a search costs nothing. */
const fetched = new Map<string, ModelPage>();

async function pageOf(source: Source, query: string, next: string | null, signal: AbortSignal): Promise<ModelPage> {
  const key = [source, query.toLowerCase(), next ?? ""].join("\n");
  const known = fetched.get(key);
  if (known) return known;
  const page = await SOURCES[source].search(query, next, signal);
  fetched.set(key, page);
  return page;
}

/** Scans are filed under the scientific name, the common name, or only the genus. */
function namesToTry(animal: Animal, source: Source): string[] {
  const latin = binomialOf(animal);
  // The Smithsonian search covers every museum, so "red fox" there finds sneakers.
  const common = source === "smithsonian" ? [] : [displayNameOf(animal)];
  return [...new Set([latin, ...common, latin.split(" ")[0]])].filter(Boolean);
}

const download = (hit: ModelHit, onProgress: OnProgress, signal: AbortSignal) => {
  if (hit.origin === "sketchfab") return downloadFromSketchfab(hit, onProgress, signal);
  if (!hit.fileUrl) throw new ModelError("notOffered");
  return downloadGlb(hit.fileUrl, onProgress, signal);
};

type Results = { status: "searching" | "ready" | "failed"; hits: ModelHit[]; next: string | null; failure?: ModelFailure };
type Saving = { status: "idle" } | { status: "saving"; share: number | null; received: number } | { status: "failed"; reason: ModelFailure };

export function ModelSearchDialog({ animal, onClose, onSaved }: { animal: Animal; onClose: () => void; onSaved: (model: SavedModel) => void }) {
  const saved = useSavedModels(animal.id) ?? [];
  const [source, setSource] = useState<Source>("sketchfab");
  const [draft, setDraft] = useState(() => namesToTry(animal, "sketchfab")[0] ?? "");
  /** Null until the reader types a search, while the species' own names are tried in turn. */
  const [asked, setAsked] = useState<string | null>(null);
  const [results, setResults] = useState<Results>({ status: "searching", hits: [], next: null });
  const [opened, setOpened] = useState<ModelHit | null>(null);
  const [saving, setSaving] = useState<Saving>({ status: "idle" });
  const [usedQuery, setUsedQuery] = useState("");
  const [round, setRound] = useState(0);
  const searching = useRef<AbortController | null>(null);
  const downloading = useRef<AbortController | null>(null);

  useEffect(() => () => downloading.current?.abort(), []);

  useEffect(() => {
    const controller = new AbortController();
    searching.current = controller;
    setResults({ status: "searching", hits: [], next: null });
    void (async () => {
      try {
        for (const query of asked === null ? namesToTry(animal, source) : [asked]) {
          const page = await pageOf(source, query, null, controller.signal);
          if (controller.signal.aborted) return;
          setUsedQuery(query);
          setDraft(query);
          setResults({ status: "ready", ...page });
          if (page.hits.length > 0) return;
        }
      } catch (error) {
        if (!controller.signal.aborted) setResults({ status: "failed", hits: [], next: null, failure: reasonOf(error) });
      }
    })();
    return () => controller.abort();
  }, [animal, source, asked, round]);

  const search = (event: FormEvent) => {
    event.preventDefault();
    const query = draft.trim();
    if (!query) return;
    setAsked(query);
    setRound((count) => count + 1);
  };

  const more = async () => {
    const signal = searching.current?.signal;
    if (!results.next || !signal) return;
    setResults((now) => ({ ...now, status: "searching" }));
    try {
      const page = await pageOf(source, usedQuery, results.next, signal);
      if (!signal.aborted) setResults((now) => ({ status: "ready", hits: [...now.hits, ...page.hits.filter((hit) => now.hits.every(({ uid }) => uid !== hit.uid))], next: page.next }));
    } catch (error) {
      if (!signal.aborted) setResults((now) => ({ ...now, status: "failed", failure: reasonOf(error) }));
    }
  };

  const open = (hit: ModelHit | null) => {
    downloading.current?.abort();
    setSaving({ status: "idle" });
    setOpened(hit);
  };

  const keep = async (hit: ModelHit) => {
    downloading.current?.abort();
    const controller = new AbortController();
    downloading.current = controller;
    setSaving({ status: "saving", share: null, received: 0 });
    try {
      const file = await download(hit, (share, received) => !controller.signal.aborted && setSaving({ status: "saving", share, received }), controller.signal);
      if (controller.signal.aborted) return;
      const { uid, origin, title, author, license, sourceUrl } = hit;
      const model = await saveModel({ id: savedModelId(animal.id, origin, uid), speciesId: animal.id, origin, title, author, license, sourceUrl }, file);
      toastService.success(`Saved "${title}"`);
      onSaved(model);
    } catch (error) {
      if (controller.signal.aborted) return;
      console.warn("Model download failed", error);
      setSaving({ status: "failed", reason: reasonOf(error) });
    }
  };

  const savedCopy = opened && saved.find(({ id }) => id === savedModelId(animal.id, opened.origin, opened.uid));
  const needsKey = opened?.origin === "sketchfab" && (!sketchfabToken() || (saving.status === "failed" && saving.reason === "badToken"));

  return (
    <Dialog
      title={opened ? opened.title : `3D models of ${displayNameOf(animal)}`}
      onClose={onClose}
      className="max-w-[64rem]"
      footer={
        opened && (
          <>
            <button type="button" className="ghost-button mr-auto" onClick={() => open(null)}>
              <ArrowLeft className="h-4 w-4" /> Results
            </button>
            <button type="button" className="ghost-button" onClick={() => void openExternal(opened.sourceUrl)}>
              {SOURCES[opened.origin].name} page <ArrowUpRight className="h-4 w-4" />
            </button>
            {savedCopy ? (
              <button type="button" className="primary-button" onClick={() => onSaved(savedCopy)}>
                <Check className="h-4 w-4" /> Saved, show it
              </button>
            ) : (
              <button type="button" className="primary-button" disabled={saving.status === "saving" || needsKey} onClick={() => void keep(opened)}>
                <Download className="h-4 w-4" />
                {saving.status === "saving" ? `Saving ${saving.share === null ? sizeWords(saving.received) : `${Math.round(saving.share * 100)}%`}` : `Save to Biblos${opened.bytes ? `, ${sizeWords(opened.bytes)}` : ""}`}
              </button>
            )}
          </>
        )
      }
    >
      {opened ? (
        <>
          {/* The outside viewer takes a few seconds to start, so the picture stands in for it. */}
          <iframe
            key={opened.uid}
            style={{ backgroundImage: `url("${opened.thumbnailUrl}")` }}
            src={SOURCES[opened.origin].embed(opened.uid)}
            title={`${opened.title} on ${SOURCES[opened.origin].name}`}
            allow="autoplay; fullscreen; xr-spatial-tracking"
            sandbox="allow-scripts allow-same-origin allow-popups"
            className={`w-full rounded-md bg-[var(--bg-surface-muted)] bg-cover bg-center ${needsKey && !savedCopy ? "h-[min(24rem,38vh)]" : "h-[min(30rem,50vh)]"}`}
          />
          <p className="mt-4 text-[0.92rem]">
            By {opened.author}. {opened.license || "No licence given"}.
            {opened.faces ? ` ${opened.faces.toLocaleString()} faces.` : ""}
            {opened.animated ? " It moves." : ""}
          </p>
          {saving.status === "failed" && (
            <p role="alert" className="mt-3 text-[0.92rem] font-medium text-[var(--accent-primary)]">
              {MODEL_FAILURES[saving.reason]}
            </p>
          )}
          {needsKey && !savedCopy && (
            <div className="mt-5">
              <ServiceKey service="sketchfab" onReady={() => setSaving({ status: "idle" })} />
            </div>
          )}
        </>
      ) : (
        <>
          <form onSubmit={search} className="flex flex-wrap items-end gap-x-6 gap-y-4">
            <label className="flex min-w-[14rem] flex-1 items-center gap-3">
              <Search className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" />
              <span className="sr-only">Search for a model</span>
              <input type="search" value={draft} onChange={(event) => setDraft(event.target.value)} className="line-input" />
            </label>
            <div role="group" aria-label="Collection" className="flex gap-2">
              {(Object.keys(SOURCES) as Source[]).map((key) => (
                <button key={key} type="button" aria-pressed={source === key} onClick={() => setSource(key)} className={source === key ? "primary-button" : "ghost-button"}>
                  {SOURCES[key].name}
                </button>
              ))}
            </div>
          </form>

          {results.hits.length > 0 && (
            <ul className="mt-6 grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-x-5 gap-y-7">
              {results.hits.map((hit) => (
                <li key={hit.uid}>
                  <button type="button" onClick={() => open(hit)} className="group block w-full cursor-pointer text-left">
                    <span className="block aspect-[4/3] overflow-hidden rounded-md bg-[var(--bg-surface-muted)]">
                      <img src={hit.thumbnailUrl} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04] motion-reduce:transition-none" />
                    </span>
                    <span className="mt-2 line-clamp-2 block font-semibold leading-snug">{hit.title}</span>
                    <span className="mt-0.5 block text-[0.82rem] leading-snug text-[var(--ink-muted)]">
                      {[hit.author, hit.license, hit.bytes ? sizeWords(hit.bytes) : "", hit.animated ? "moves" : ""].filter(Boolean).join(", ")}
                    </span>
                    {saved.some(({ id }) => id === savedModelId(animal.id, hit.origin, hit.uid)) && (
                      <span className="mt-1 flex items-center gap-1 text-[0.82rem] font-medium text-[var(--accent-eucalyptus-deep)]">
                        <Check className="h-3.5 w-3.5" /> Saved
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div role="status" className="mt-8 flex justify-center pb-2 text-center text-[0.96rem] text-[var(--ink-secondary)]">
            {results.status === "searching" && `Searching ${SOURCES[source].name}`}
            {results.status === "failed" && MODEL_FAILURES[results.failure ?? "failed"]}
            {results.status === "ready" && results.hits.length === 0 && !results.next && (
              <p className="max-w-[28rem]">
                {SOURCES[source].name} has nothing under "{usedQuery}".{source === "smithsonian" ? " Its scans are mostly fossils and skulls, so try a broader word." : " Try the common name or a wider group."}
              </p>
            )}
            {results.status === "ready" && results.next && (
              <button type="button" className="ghost-button" onClick={() => void more()}>
                Show more
              </button>
            )}
          </div>
        </>
      )}
    </Dialog>
  );
}
