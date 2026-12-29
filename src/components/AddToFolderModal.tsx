import { useState, useEffect } from "react";
import type { Animal, Folder } from "../types/animal";
import { getFolders, toggleAnimalInFolder, createFolder } from "../services/cache";
import { toastService } from "../services/toastService";
import { FolderIcon } from "./icons";
import { SpeciesImage } from "./SpeciesImage";
import { FOLDER_ICON_OPTIONS, FolderIconDisplay } from "./FolderIconDisplay";

type AddToFolderModalProps = {
  animal: Animal | null;
  isOpen: boolean;
  onClose: () => void;
};

export function AddToFolderModal({ animal, isOpen, onClose }: AddToFolderModalProps) {
  const [folders, setFolders] = useState<Folder[]>([]);
  const [isCreatingInline, setIsCreatingInline] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [newFolderIcon, setNewFolderIcon] = useState("folder");

  useEffect(() => {
    if (isOpen) {
      setFolders(getFolders());
      const handleCacheUpdated = () => setFolders(getFolders());
      window.addEventListener("biblos-cache-updated", handleCacheUpdated);
      return () => window.removeEventListener("biblos-cache-updated", handleCacheUpdated);
    }
  }, [isOpen]);

  if (!isOpen || !animal) return null;

  const handleToggle = (folder: Folder) => {
    const isMember = folder.animalIds.includes(animal.id);
    toggleAnimalInFolder(folder.id, animal.id);
    toastService.success(
      isMember
        ? `Removed "${animal.commonName}" from ${folder.name}`
        : `Added "${animal.commonName}" to ${folder.name}`
    );
  };

  const handleCreateInline = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    const newFolder = createFolder(newFolderName.trim(), "", newFolderIcon);
    toggleAnimalInFolder(newFolder.id, animal.id);
    toastService.success(`Created folder "${newFolder.name}" and added "${animal.commonName}"`);
    setNewFolderName("");
    setIsCreatingInline(false);
  };

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/55 backdrop-blur-sm p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-primary)] p-6 shadow-2xl animate-zoom-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 overflow-hidden rounded-xl border border-[var(--border-hairline)] shrink-0">
              <SpeciesImage animal={animal} className="h-full w-full object-cover" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[var(--ink-primary)]">Add to Collection</h2>
              <p className="text-xs scientific-name text-[var(--ink-muted)]">{animal.commonName}</p>
            </div>
          </div>
          <button
            type="button"
            className="text-[var(--ink-muted)] hover:text-[var(--ink-primary)] transition p-1 cursor-pointer"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        <div className="mt-4 max-h-64 overflow-y-auto space-y-2 pr-1">
          {folders.length > 0 ? (
            folders.map((folder) => {
              const isMember = folder.animalIds.includes(animal.id);
              return (
                <div
                  key={folder.id}
                  onClick={() => handleToggle(folder)}
                  className={`flex items-center justify-between p-3 rounded-xl border transition cursor-pointer ${
                    isMember
                      ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--ink-primary)]"
                      : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)] text-[var(--ink-secondary)]"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--accent-primary)] shrink-0">
                      <FolderIconDisplay iconKey={folder.icon} className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-sm font-bold leading-tight text-[var(--ink-primary)]">{folder.name}</p>
                      <p className="text-[11px] text-[var(--ink-muted)]">
                        {folder.animalIds.length} species
                      </p>
                    </div>
                  </div>
                  <div
                    className={`h-5 w-5 rounded-md border flex items-center justify-center transition ${
                      isMember ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white" : "border-[var(--border-strong)] bg-[var(--bg-surface)]"
                    }`}
                  >
                    {isMember && <span className="text-xs font-bold">✓</span>}
                  </div>
                </div>
              );
            })
          ) : (
            <div className="p-4 text-center text-xs text-[var(--ink-muted)] bg-[var(--bg-canvas)] rounded-xl border border-[var(--border-hairline)]">
              No custom folders created yet.
            </div>
          )}
        </div>

        {/* Quick Inline Create Folder */}
        {isCreatingInline ? (
          <form onSubmit={handleCreateInline} className="mt-4 p-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] space-y-3">
            <div className="flex gap-2">
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="Folder name..."
                autoFocus
                className="flex-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--accent-primary)]"
              />
              <select
                value={newFolderIcon}
                onChange={(e) => setNewFolderIcon(e.target.value)}
                className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1.5 text-xs text-[var(--ink-primary)] focus:outline-none"
              >
                {FOLDER_ICON_OPTIONS.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                className="ghost-button !rounded-lg !min-h-7 !px-3 text-[11px]"
                onClick={() => setIsCreatingInline(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="primary-button !rounded-lg !min-h-7 !px-3 text-[11px]"
              >
                Add Folder
              </button>
            </div>
          </form>
        ) : (
          <div className="mt-4 flex items-center justify-between border-t border-[var(--border-hairline)] pt-4">
            <button
              type="button"
              className="flex items-center gap-2 text-xs font-semibold text-[var(--accent-primary)] hover:underline cursor-pointer"
              onClick={() => setIsCreatingInline(true)}
            >
              <FolderIcon className="h-4 w-4" />
              <span>+ Create new folder</span>
            </button>
            <button
              type="button"
              className="primary-button !rounded-lg !min-h-8 !px-4 text-xs"
              onClick={onClose}
            >
              Done
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
