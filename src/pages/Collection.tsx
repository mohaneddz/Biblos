import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  Bookmark,
  Clock,
  EyeOff,
  Folder as FolderLucide,
  FolderPlus,
  Heart,
  NotebookPen,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { AnimalCard } from "../components/AnimalCard";
import { EditorialOrnament } from "../components/EditorialOrnament";
import { FolderIconDisplay } from "../components/FolderIconDisplay";
import { FolderModal } from "../components/FolderModal";
import { SpeciesImage } from "../components/SpeciesImage";
import { animalMap } from "../data/animals";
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
import { isLatinText } from "../services/gbifService";

const NOTES_PREFIX = "biblos.field_notes.";

function getFieldNote(id: string): string {
  if (typeof window === "undefined") return "";
  return window.localStorage.getItem(`${NOTES_PREFIX}${id}`) ?? "";
}

function saveFieldNote(id: string, note: string): void {
  if (typeof window === "undefined") return;
  if (note.trim()) {
    window.localStorage.setItem(`${NOTES_PREFIX}${id}`, note);
  } else {
    window.localStorage.removeItem(`${NOTES_PREFIX}${id}`);
  }
}

function nameOf(a: Animal) {
  return isLatinText(a.commonName) ? a.commonName : a.classification?.species || a.scientificName;
}

export default function Collection() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get("tab") || "fav";

  const [version, setVersion] = useState(0);
  const [filterQuery, setFilterQuery] = useState("");
  const [isFolderModalOpen, setIsFolderModalOpen] = useState(false);
  const [editingFolder, setEditingFolder] = useState<Folder | null>(null);
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [selectedSpecimenId, setSelectedSpecimenId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [isAddingToFolder, setIsAddingToFolder] = useState(false);
  const [folderAddQuery, setFolderAddQuery] = useState("");

  useEffect(() => {
    const handler = () => setVersion((v) => v + 1);
    window.addEventListener("biblos-cache-updated", handler);
    return () => window.removeEventListener("biblos-cache-updated", handler);
  }, []);

  const setTab = (tabKey: string) => {
    setSearchParams({ tab: tabKey }, { replace: true });
    setFilterQuery("");
    if (tabKey !== "folders") setSelectedFolderId(null);
  };

  const hidden = useMemo(() => getHiddenSpecies(), [version]);

  const favoriteAnimals = useMemo(
    () =>
      getFavorites()
        .filter((id) => !hidden.includes(id))
        .map((id) => getCachedSpecies(id) ?? animalMap.get(id))
        .filter((a): a is Animal => Boolean(a)),
    [hidden],
  );

  const bookmarkedAnimals = useMemo(
    () =>
      getBookmarkedSpecies()
        .filter((id) => !hidden.includes(id))
        .map((id) => getCachedSpecies(id) ?? animalMap.get(id))
        .filter((a): a is Animal => Boolean(a)),
    [hidden],
  );

  const recentlyViewed = useMemo(
    () => getRecentlyViewedAnimals().filter((a) => !hidden.includes(a.id)),
    [hidden],
  );

  const folders = useMemo(() => getFolders(), [version]);
  const selectedFolder = useMemo(
    () => folders.find((f) => f.id === selectedFolderId) ?? null,
    [folders, selectedFolderId],
  );

  const selectedFolderAnimals = useMemo(() => {
    if (!selectedFolder) return [];
    return selectedFolder.animalIds
      .filter((id) => !hidden.includes(id))
      .map((id) => getCachedSpecies(id) ?? animalMap.get(id))
      .filter((a): a is Animal => Boolean(a));
  }, [selectedFolder, hidden]);

  const hiddenAnimals = useMemo(
    () =>
      hidden
        .map((id) => getCachedSpecies(id) ?? animalMap.get(id))
        .filter((a): a is Animal => Boolean(a)),
    [hidden],
  );

  const activeList = useMemo(() => {
    const base =
      activeTab === "bookm"
        ? bookmarkedAnimals
        : activeTab === "folders" && selectedFolder
          ? selectedFolderAnimals
          : activeTab === "others"
            ? recentlyViewed
            : favoriteAnimals;

    const q = filterQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (a) =>
        a.commonName.toLowerCase().includes(q) ||
        a.scientificName.toLowerCase().includes(q) ||
        a.classification.family.toLowerCase().includes(q),
    );
  }, [activeTab, bookmarkedAnimals, favoriteAnimals, selectedFolder, selectedFolderAnimals, recentlyViewed, filterQuery]);

  const selectedSpecimen = useMemo(() => {
    if (selectedSpecimenId) {
      const match =
        activeList.find((a) => a.id === selectedSpecimenId) ??
        getCachedSpecies(selectedSpecimenId) ??
        animalMap.get(selectedSpecimenId);
      if (match) return match;
    }
    return activeList[0] ?? recentlyViewed[0] ?? null;
  }, [activeList, recentlyViewed, selectedSpecimenId]);

  useEffect(() => {
    if (selectedSpecimen) {
      setNoteDraft(getFieldNote(selectedSpecimen.id));
    } else {
      setNoteDraft("");
    }
  }, [selectedSpecimen?.id]);

  const uniqueSavedCount = useMemo(() => {
    const set = new Set<string>([
      ...favoriteAnimals.map((a) => a.id),
      ...bookmarkedAnimals.map((a) => a.id),
    ]);
    folders.forEach((f) => f.animalIds.forEach((id) => set.add(id)));
    return set.size;
  }, [favoriteAnimals, bookmarkedAnimals, folders]);

  const handleDeleteFolder = (folder: Folder) => {
    confirmService.show({
      title: "Delete Collection Folder",
      message: `Delete "${folder.name}"? Species records will remain in Biblos.`,
      confirmText: "Delete",
      onConfirm: () => {
        deleteFolder(folder.id);
        if (selectedFolderId === folder.id) setSelectedFolderId(null);
        toastService.success(`Deleted folder "${folder.name}"`);
      },
    });
  };

  const addableSpecies = useMemo(() => {
    if (!selectedFolder) return [];
    const existing = new Set(selectedFolder.animalIds);
    const q = folderAddQuery.trim().toLowerCase();
    return [...animalMap.values()].filter(
      (a) =>
        !existing.has(a.id) &&
        (!q || a.commonName.toLowerCase().includes(q) || a.scientificName.toLowerCase().includes(q)),
    );
  }, [selectedFolder, folderAddQuery]);

  return (
    <div className="page-frame relative">
      {/* Top Field Journal Discovery Strip (matches 08_Collection.png) */}
      <section className="relative overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 py-4">
        <EditorialOrnament
          slot="collection-journal-margin"
          className="hidden xl:block absolute right-2 -top-4 w-28 opacity-30"
        />
        <div className="relative z-10 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <span className="eyebrow-label">Personal Archive</span>
            <h1 className="page-title !text-2xl sm:!text-3xl mt-0.5">Your Field Journal</h1>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs">
            <div>
              <span className="block text-[0.65rem] font-bold uppercase tracking-[0.14em] text-[var(--ink-muted)]">
                Saved Specimens
              </span>
              <strong className="text-lg font-extrabold text-[var(--ink-primary)] tabular-nums">
                {uniqueSavedCount}
              </strong>
            </div>
            <div className="h-7 w-px bg-[var(--border-hairline)]" />
            <div>
              <span className="block text-[0.65rem] font-bold uppercase tracking-[0.14em] text-[var(--ink-muted)]">
                Custom Folders
              </span>
              <strong className="text-lg font-extrabold text-[var(--ink-primary)] tabular-nums">
                {folders.length}
              </strong>
            </div>
            <div className="h-7 w-px bg-[var(--border-hairline)]" />
            <div>
              <span className="block text-[0.65rem] font-bold uppercase tracking-[0.14em] text-[var(--ink-muted)]">
                Recent Views
              </span>
              <strong className="text-lg font-extrabold text-[var(--ink-primary)] tabular-nums">
                {recentlyViewed.length}
              </strong>
            </div>
          </div>
        </div>
      </section>

      {/* 3-Pane Field Journal Layout */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[15.5rem_minmax(0,1fr)] xl:grid-cols-[15.5rem_minmax(0,1fr)_20rem] items-start">
        {/* Left Collections Rail */}
        <aside className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-[0.68rem] font-extrabold uppercase tracking-[0.16em] text-[var(--ink-muted)]">
              My Collections
            </span>
            <button
              type="button"
              onClick={() => {
                setEditingFolder(null);
                setIsFolderModalOpen(true);
              }}
              className="flex h-6 w-6 items-center justify-center rounded border border-[var(--border-strong)] text-[var(--ink-secondary)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] transition cursor-pointer"
              title="New folder"
              aria-label="Create new collection folder"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          <nav className="grid gap-1 text-xs">
            <button
              type="button"
              onClick={() => setTab("fav")}
              className={`flex items-center justify-between rounded-lg px-3 py-2 font-semibold transition cursor-pointer ${
                activeTab === "fav"
                  ? "bg-[var(--accent-primary)] text-white"
                  : "text-[var(--ink-secondary)] hover:bg-[var(--bg-surface-muted)]"
              }`}
            >
              <span className="flex items-center gap-2">
                <Heart className="h-3.5 w-3.5" /> Favorites
              </span>
              <span className="tabular-nums opacity-85">{favoriteAnimals.length}</span>
            </button>

            <button
              type="button"
              onClick={() => setTab("bookm")}
              className={`flex items-center justify-between rounded-lg px-3 py-2 font-semibold transition cursor-pointer ${
                activeTab === "bookm"
                  ? "bg-[var(--accent-primary)] text-white"
                  : "text-[var(--ink-secondary)] hover:bg-[var(--bg-surface-muted)]"
              }`}
            >
              <span className="flex items-center gap-2">
                <Bookmark className="h-3.5 w-3.5" /> Bookmarks
              </span>
              <span className="tabular-nums opacity-85">{bookmarkedAnimals.length}</span>
            </button>

            <button
              type="button"
              onClick={() => setTab("others")}
              className={`flex items-center justify-between rounded-lg px-3 py-2 font-semibold transition cursor-pointer ${
                activeTab === "others"
                  ? "bg-[var(--accent-primary)] text-white"
                  : "text-[var(--ink-secondary)] hover:bg-[var(--bg-surface-muted)]"
              }`}
            >
              <span className="flex items-center gap-2">
                <Clock className="h-3.5 w-3.5" /> Recent &amp; Hidden
              </span>
              <span className="tabular-nums opacity-85">{recentlyViewed.length}</span>
            </button>
          </nav>

          {/* Custom Folders List */}
          <div className="border-t border-[var(--border-hairline)] pt-3">
            <p className="text-[0.65rem] font-extrabold uppercase tracking-[0.14em] text-[var(--ink-muted)] mb-2">
              Folders ({folders.length})
            </p>
            <div className="grid gap-1">
              {folders.map((folder) => {
                const active = activeTab === "folders" && selectedFolderId === folder.id;
                return (
                  <div key={folder.id} className="group flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFolderId(folder.id);
                        setSearchParams({ tab: "folders" }, { replace: true });
                      }}
                      className={`flex flex-1 min-w-0 items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                        active
                          ? "bg-[var(--accent-primary-soft)] font-bold text-[var(--accent-primary)]"
                          : "text-[var(--ink-secondary)] hover:bg-[var(--bg-surface-muted)]"
                      }`}
                    >
                      <span className="flex items-center gap-2 truncate">
                        <FolderIconDisplay iconKey={folder.icon} className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{folder.name}</span>
                      </span>
                      <span className="tabular-nums opacity-75">{folder.animalIds.length}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteFolder(folder)}
                      aria-label={`Delete folder ${folder.name}`}
                      className="opacity-0 group-hover:opacity-100 p-1 text-[var(--ink-muted)] hover:text-[#CB5A42] transition cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}
              {folders.length === 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingFolder(null);
                    setIsFolderModalOpen(true);
                  }}
                  className="flex items-center gap-2 rounded-lg border border-dashed border-[var(--border-strong)] px-3 py-2 text-xs text-[var(--ink-muted)] hover:border-[var(--accent-primary)] hover:text-[var(--ink-primary)] transition cursor-pointer"
                >
                  <FolderPlus className="h-3.5 w-3.5" /> Create first folder
                </button>
              )}
            </div>
          </div>
        </aside>

        {/* Center Specimen Cabinet */}
        <div className="space-y-4 min-w-0">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-xl font-extrabold text-[var(--ink-primary)]">
                {activeTab === "bookm"
                  ? "Bookmarked Specimens"
                  : activeTab === "folders" && selectedFolder
                    ? selectedFolder.name
                    : activeTab === "others"
                      ? "Recently Viewed & Hidden"
                      : "Favorite Specimens"}
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative w-full sm:w-56">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-muted)]" />
                <input
                  type="text"
                  value={filterQuery}
                  onChange={(e) => setFilterQuery(e.target.value)}
                  placeholder="Filter cabinet..."
                  className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] py-1.5 pl-8 pr-3 text-xs"
                />
              </div>

              {activeTab === "folders" && selectedFolder && (
                <button
                  type="button"
                  onClick={() => setIsAddingToFolder((v) => !v)}
                  className="primary-button !rounded-lg !min-h-8 !px-3 text-xs shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" /> Add species
                </button>
              )}
            </div>
          </div>

          {activeTab === "folders" && selectedFolder && isAddingToFolder && (
            <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[var(--ink-primary)]">
                  Add curated species to {selectedFolder.name}
                </span>
                <input
                  type="text"
                  value={folderAddQuery}
                  onChange={(e) => setFolderAddQuery(e.target.value)}
                  placeholder="Filter species..."
                  className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs"
                />
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                {addableSpecies.slice(0, 18).map((sp) => (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() => {
                      addAnimalToFolder(selectedFolder.id, sp.id);
                      toastService.success(`Added ${sp.commonName} to ${selectedFolder.name}`);
                    }}
                    className="tag-chip"
                  >
                    + {sp.commonName}
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeList.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-3">
              {activeList.map((animal) => (
                <div key={animal.id} className="relative">
                  <AnimalCard
                    animal={animal}
                    compact
                    selected={selectedSpecimen?.id === animal.id}
                    onSelect={(item) => setSelectedSpecimenId(item.id)}
                  />
                  {activeTab === "folders" && selectedFolder && (
                    <button
                      type="button"
                      onClick={() => {
                        removeAnimalFromFolder(selectedFolder.id, animal.id);
                        toastService.info(`Removed ${nameOf(animal)} from ${selectedFolder.name}`);
                      }}
                      className="absolute top-2 left-2 z-20 rounded bg-[#18211F]/80 px-2 py-0.5 text-[0.65rem] font-semibold text-white hover:bg-[#CB5A42] transition cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-10 text-center">
              <FolderLucide className="mx-auto h-8 w-8 text-[var(--ink-muted)]" />
              <p className="mt-3 text-base font-bold text-[var(--ink-primary)]">
                No specimens in this section yet
              </p>
              <p className="mt-1 text-xs text-[var(--ink-muted)]">
                Bookmark or favorite any species from Discover or the Species Catalogue to build your field journal.
              </p>
              <Link to="/species" className="primary-button mt-4 inline-flex text-xs">
                Browse Species Catalogue <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}

          {/* Recent & Hidden Management */}
          {activeTab === "others" && (
            <div className="space-y-4 border-t border-[var(--border-hairline)] pt-4">
              {recentlyViewed.length > 0 && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      clearRecentlyViewed();
                      toastService.info("Cleared recent history");
                    }}
                    className="ghost-button !rounded-lg !min-h-8 !px-3 text-xs"
                  >
                    Clear recently viewed
                  </button>
                </div>
              )}

              {hiddenAnimals.length > 0 && (
                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
                  <div className="flex items-center justify-between mb-3">
                    <span className="flex items-center gap-1.5 text-xs font-bold text-[var(--ink-primary)]">
                      <EyeOff className="h-3.5 w-3.5 text-[var(--accent-primary)]" /> Hidden Species ({hiddenAnimals.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        clearHiddenSpecies();
                        toastService.success("Restored all hidden species");
                      }}
                      className="text-xs font-semibold text-[var(--accent-primary)] hover:underline cursor-pointer"
                    >
                      Unhide all
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {hiddenAnimals.map((sp) => (
                      <button
                        key={sp.id}
                        type="button"
                        onClick={() => {
                          showSpecies(sp.id);
                          toastService.success(`Restored ${nameOf(sp)}`);
                        }}
                        className="tag-chip"
                      >
                        Restore {nameOf(sp)}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Specimen Field Notes Inspector */}
        {selectedSpecimen && (
          <aside className="hidden xl:flex flex-col rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sticky top-4 space-y-3.5">
            <div>
              <span className="eyebrow-label">Specimen Notes</span>
              <h3 className="mt-0.5 text-2xl font-extrabold leading-tight text-[var(--ink-primary)]">
                {nameOf(selectedSpecimen)}
              </h3>
              <p className="text-xs scientific-name text-[var(--ink-muted)]">
                {selectedSpecimen.scientificName}
              </p>
            </div>

            <div className="aspect-[16/10] w-full overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]">
              <SpeciesImage
                animal={selectedSpecimen}
                className="h-full w-full"
                fitClassName="h-full w-full object-cover"
              />
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs font-bold text-[var(--ink-primary)] mb-1.5">
                <NotebookPen className="h-3.5 w-3.5 text-[var(--accent-primary)]" /> My Field Notes
              </label>
              <textarea
                rows={5}
                value={noteDraft}
                onChange={(e) => {
                  const val = e.target.value;
                  setNoteDraft(val);
                  saveFieldNote(selectedSpecimen.id, val);
                }}
                placeholder="Write observations, habitat notes, or study reminders (saved automatically locally)..."
                className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-2.5 text-xs leading-relaxed text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] resize-y"
              />
            </div>

            <Link
              to={`/species/${selectedSpecimen.id}`}
              className="primary-button !rounded-lg w-full text-xs"
            >
              Open Full Species Profile <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </aside>
        )}
      </div>

      <FolderModal
        isOpen={isFolderModalOpen}
        folder={editingFolder}
        onClose={() => setIsFolderModalOpen(false)}
      />
    </div>
  );
}
