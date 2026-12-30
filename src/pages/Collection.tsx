import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, Bookmark, Clock, Heart, Plus, Search, Trash2, X } from "lucide-react";
import { AnimalCard } from "../components/AnimalCard";
import { FolderIconDisplay } from "../components/FolderIconDisplay";
import { FolderModal } from "../components/FolderModal";
import { LineageFrame } from "../components/living/LineageFrame";
import { SpeciesImage } from "../components/SpeciesImage";
import { animalMap } from "../data/animals";
import { assetUrl } from "../services/assetPackLoader";
import {
  addAnimalToFolder,
  clearHiddenSpecies,
  clearRecentlyViewed,
  deleteFolder,
  getBookmarkedSpecies,
  getCachedSpecies,
  getFavorites,
  getFolders,
  getHiddenSpecies,
  getRecentlyViewedAnimals,
  removeAnimalFromFolder,
  showSpecies,
} from "../services/cache";
import { confirmService } from "../services/confirmService";
import { toastService } from "../services/toastService";
import type { Animal, Folder } from "../types/animal";
import { binomialOf, displayNameOf, lineageShapeOf, type LineageShape } from "../utils/lineage";

const NOTES_PREFIX = "biblos.field_notes.";
const WALNUT = "#2B1D13";

const DRAWERS = [
  { id: "fav", label: "Favorites", Icon: Heart },
  { id: "bookm", label: "Bookmarks", Icon: Bookmark },
  { id: "others", label: "Lately seen", Icon: Clock },
] as const;

/** Pressed plants lying across the header. */
const PRESSED = [
  { asset: "botanical/ginkgo", className: "right-[31%] top-9 w-28 rotate-[-24deg]" },
  { asset: "overlay/amber_skeleton_leaf", className: "right-[16%] top-5 w-52 rotate-[14deg]" },
  { asset: "botanical/maple", className: "right-[7%] top-12 w-28 rotate-[22deg]" },
  { asset: "botanical/wildflowers", className: "right-[24%] top-8 w-32 rotate-[38deg]" },
];

const EMPTY_PINS: LineageShape[] = ["mammal", "bird", "insect", "fish", "leaf"];

const findAnimals = (ids: string[]) => ids.map((id) => getCachedSpecies(id) ?? animalMap.get(id)).filter((animal): animal is Animal => Boolean(animal));

function saveNote(id: string, note: string) {
  if (note.trim()) window.localStorage.setItem(NOTES_PREFIX + id, note);
  else window.localStorage.removeItem(NOTES_PREFIX + id);
}

function FieldNotebook({ animal }: { animal: Animal }) {
  const [note, setNote] = useState(() => window.localStorage.getItem(NOTES_PREFIX + animal.id) ?? "");

  return (
    <div className="reveal-in">
      <LineageFrame shape={lineageShapeOf(animal)} className="aspect-[5/4] w-full">
        <SpeciesImage animal={animal} className="h-full w-full" fitClassName="h-full w-full object-cover" />
      </LineageFrame>
      <h2 className="mt-5 font-display text-[1.8rem] font-medium leading-tight">{displayNameOf(animal)}</h2>
      <p className="scientific-name text-[1rem] text-[var(--ink-muted)]">{binomialOf(animal)}</p>
      <label className="mt-5 block">
        <span className="text-[0.88rem] text-[var(--ink-muted)]">Your notes, saved as you write</span>
        <textarea
          rows={7}
          value={note}
          onChange={(event) => {
            setNote(event.target.value);
            saveNote(animal.id, event.target.value);
          }}
          placeholder="Where you saw it, what it was doing"
          className="ruled-paper mt-2 w-full resize-none"
        />
      </label>
      <Link to={`/species/${animal.id}`} className="text-link mt-4">
        Open full profile <ArrowRight className="h-4 w-4" />
      </Link>
    </div>
  );
}

function AddToDrawer({ folder }: { folder: Folder }) {
  const [query, setQuery] = useState("");
  const term = query.trim().toLowerCase();
  const candidates = [...animalMap.values()].filter(
    (animal) => !folder.animalIds.includes(animal.id) && (!term || `${animal.commonName} ${animal.scientificName}`.toLowerCase().includes(term)),
  );

  return (
    <div className="mb-10">
      <label className="flex max-w-sm items-center gap-2.5 border-b border-[var(--border-strong)] pb-1.5">
        <Search className="h-4 w-4 text-[var(--ink-muted)]" />
        <span className="sr-only">Find a species to add</span>
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a species to add" className="w-full bg-transparent text-[0.94rem]" />
      </label>
      <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2">
        {candidates.slice(0, 18).map((animal) => (
          <li key={animal.id}>
            <button
              type="button"
              onClick={() => {
                addAnimalToFolder(folder.id, animal.id);
                toastService.success(`Put ${animal.commonName} in ${folder.name}`);
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 text-[0.92rem] font-medium hover:text-[var(--accent-primary)]"
            >
              <Plus className="h-3.5 w-3.5 text-[var(--accent-primary)]" /> {animal.commonName}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function Collection() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [version, setVersion] = useState(0);
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [adding, setAdding] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    const refresh = () => setVersion((current) => current + 1);
    window.addEventListener("biblos-cache-updated", refresh);
    return () => window.removeEventListener("biblos-cache-updated", refresh);
  }, []);

  const { drawers, folders, hidden } = useMemo(() => {
    const hiddenIds = getHiddenSpecies();
    const visible = (animals: Animal[]) => animals.filter((animal) => !hiddenIds.includes(animal.id));
    return {
      drawers: {
        fav: visible(findAnimals(getFavorites())),
        bookm: visible(findAnimals(getBookmarkedSpecies())),
        others: visible(getRecentlyViewedAnimals()),
      },
      folders: getFolders(),
      hidden: findAnimals(hiddenIds),
    };
    // Everything here is read from local storage, and `version` ticks when that changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);

  const folder = folders.find((entry) => entry.id === searchParams.get("folder")) ?? null;
  const drawer = DRAWERS.find((entry) => entry.id === searchParams.get("tab"))?.id ?? "fav";
  const contents = folder ? findAnimals(folder.animalIds) : drawers[drawer];
  const term = query.trim().toLowerCase();
  const shown = term ? contents.filter((animal) => `${animal.commonName} ${animal.scientificName} ${animal.classification.family}`.toLowerCase().includes(term)) : contents;
  const selected = shown.find((animal) => animal.id === selectedId) ?? shown[0] ?? null;

  const openDrawer = (params: Record<string, string>) => {
    setSearchParams(params, { replace: true });
    setQuery("");
    setAdding(false);
  };

  const removeFolder = (entry: Folder) =>
    confirmService.show({
      title: `Delete ${entry.name}?`,
      message: "The folder goes away. The species in it stay in Biblos.",
      confirmText: "Delete folder",
      onConfirm: () => {
        deleteFolder(entry.id);
        openDrawer({ tab: "fav" });
        toastService.success(`Deleted ${entry.name}`);
      },
    });

  return (
    <div className="flex min-h-full flex-col">
      <header className="relative overflow-clip px-6 pb-9 pt-8 sm:px-10 lg:px-14">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 hidden md:block">
          {PRESSED.map(({ asset, className }) => (
            <img key={asset} src={assetUrl(asset)} alt="" className={`pressed-leaf absolute ${className}`} />
          ))}
        </div>
        <h1 className="relative font-display text-[clamp(2.6rem,4.6vw,4.4rem)] font-medium leading-[0.96] tracking-[-0.028em]">Your collection</h1>
        <p className="scientific-name relative mt-3 max-w-[30rem] text-[1.06rem] text-[var(--ink-secondary)]">Specimens you have kept, and what you wrote about them.</p>
      </header>

      <div className="walnut sticky top-0 z-30 flex flex-wrap items-center gap-x-7 px-6 text-[#F4EBDB] sm:px-10 lg:px-14" style={{ backgroundColor: WALNUT, "--tab-accent": "#D9B45B" } as React.CSSProperties}>
        <div role="tablist" aria-label="Drawers" className="no-scrollbar flex min-w-0 flex-1 items-center gap-x-7 overflow-x-auto">
          {DRAWERS.map(({ id, label, Icon }) => (
            <button key={id} type="button" role="tab" aria-selected={!folder && drawer === id} onClick={() => openDrawer({ tab: id })} className="ground-tab inline-flex items-center gap-2">
              <Icon className="h-4 w-4 opacity-80" />
              {label} <span className="ml-0.5 text-[0.84em] opacity-65 tabular-nums">{drawers[id].length}</span>
            </button>
          ))}
          <span aria-hidden="true" className="my-auto h-5 w-px shrink-0 bg-[#F4EBDB]/25" />
          {folders.map((entry) => (
            <button key={entry.id} type="button" role="tab" aria-selected={folder?.id === entry.id} onClick={() => openDrawer({ folder: entry.id })} className="ground-tab inline-flex items-center gap-2">
              <FolderIconDisplay iconKey={entry.icon} className="h-4 w-4" />
              {entry.name} <span className="text-[0.84em] opacity-65 tabular-nums">{entry.animalIds.length}</span>
            </button>
          ))}
          <button type="button" onClick={() => setCreating(true)} className="ground-tab inline-flex items-center gap-1.5">
            <Plus className="h-4 w-4" /> New folder
          </button>
        </div>
        {contents.length > 3 && (
          <label className="flex w-52 items-center gap-2 border-b border-[#F4EBDB]/35 pb-1">
            <Search className="h-4 w-4 opacity-70" />
            <span className="sr-only">Search this drawer</span>
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search this drawer" className="w-full bg-transparent text-[0.9rem] text-white placeholder:text-[#F4EBDB]/60" />
          </label>
        )}
      </div>

      <div className="specimen-drawer flex-1 px-6 pb-20 pt-9 sm:px-10 lg:px-14">
        {folder && (
          <div className="mb-8 flex flex-wrap items-center gap-x-6 gap-y-2">
            {folder.description && <p className="scientific-name mr-auto text-[1.06rem] text-[var(--ink-secondary)]">{folder.description}</p>}
            <button type="button" aria-expanded={adding} onClick={() => setAdding((open) => !open)} className="text-link">
              {adding ? "Done adding" : "Add species"} <Plus className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => removeFolder(folder)} className="inline-flex cursor-pointer items-center gap-1.5 text-[0.9rem] text-[var(--ink-muted)] hover:text-[var(--accent-primary)]">
              <Trash2 className="h-4 w-4" /> Delete folder
            </button>
          </div>
        )}
        {folder && adding && <AddToDrawer folder={folder} />}

        {shown.length > 0 && selected ? (
          <div className="grid items-start gap-x-14 gap-y-12 xl:grid-cols-[minmax(0,1fr)_19rem]">
            <ul className="specimen-grid">
              {shown.map((animal, i) => (
                <li key={animal.id} className="pinned relative" style={{ "--tilt": `${((i * 37) % 5) - 2}deg` } as React.CSSProperties}>
                  <span aria-hidden="true" className="pin" />
                  <AnimalCard animal={animal} compact selected={selected.id === animal.id} onSelect={(item) => setSelectedId(item.id)} />
                  {folder && (
                    <button
                      type="button"
                      onClick={() => {
                        removeAnimalFromFolder(folder.id, animal.id);
                        toastService.info(`Took ${displayNameOf(animal)} out of ${folder.name}`);
                      }}
                      aria-label={`Take ${displayNameOf(animal)} out of ${folder.name}`}
                      title="Take out of this folder"
                      className="absolute left-1 top-1 z-20 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-[#18211F]/75 text-white hover:bg-[var(--accent-primary)]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
            <aside aria-label="Field notes" className="hidden xl:sticky xl:top-20 xl:block">
              <FieldNotebook key={selected.id} animal={selected} />
            </aside>
          </div>
        ) : (
          <div className="flex flex-col items-center py-8 text-center">
            <div aria-hidden="true" className="flex flex-wrap justify-center gap-8">
              {EMPTY_PINS.map((shape, i) => (
                <span key={shape} className="pinned relative" style={{ "--tilt": `${(i % 3) * 3 - 3}deg` } as React.CSSProperties}>
                  <span className="pin" />
                  <span className="block h-24 w-28 bg-[var(--ink-primary)] opacity-[0.09]" style={{ clipPath: `var(--shape-${shape})` }} />
                </span>
              ))}
            </div>
            <h2 className="section-heading mt-10">{term ? "Nothing here by that name" : "This drawer is empty"}</h2>
            <p className="mt-3 max-w-[28rem] text-[0.98rem] leading-relaxed text-[var(--ink-secondary)]">
              {term ? "Try part of the common name, or the family." : drawer === "others" && !folder ? "Species you open will appear here." : "Use the heart or the bookmark on any species and it will be pinned here."}
            </p>
            {!term && (
              <Link to="/species" className="primary-button mt-6">
                Find a species <ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </div>
        )}

        {!folder && drawer === "others" && (drawers.others.length > 0 || hidden.length > 0) && (
          <div className="mt-16 grid gap-5 text-[0.94rem]">
            {drawers.others.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  clearRecentlyViewed();
                  toastService.info("Cleared the history");
                }}
                className="w-fit cursor-pointer text-[var(--ink-secondary)] underline decoration-[var(--border-strong)] underline-offset-4 hover:text-[var(--accent-primary)]"
              >
                Clear this history
              </button>
            )}
            {hidden.length > 0 && (
              <div>
                <h2 className="font-display text-[1.3rem] font-medium">Hidden from the catalogue</h2>
                <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1.5">
                  {hidden.map((animal) => (
                    <li key={animal.id}>
                      <button type="button" onClick={() => showSpecies(animal.id)} className="cursor-pointer font-medium underline decoration-[var(--border-strong)] underline-offset-4 hover:text-[var(--accent-primary)]">
                        Bring back {displayNameOf(animal)}
                      </button>
                    </li>
                  ))}
                  {hidden.length > 1 && (
                    <li>
                      <button type="button" onClick={clearHiddenSpecies} className="cursor-pointer font-semibold text-[var(--accent-primary)]">
                        Bring back all
                      </button>
                    </li>
                  )}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
      {creating && <FolderModal onClose={() => setCreating(false)} />}
    </div>
  );
}
