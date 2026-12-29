import { useState } from "react";
import type { Folder } from "../types/animal";
import { createFolder, updateFolder } from "../services/cache";
import { toastService } from "../services/toastService";
import { FOLDER_ICON_OPTIONS, FolderIconDisplay } from "./FolderIconDisplay";

type FolderModalProps = {
  folder?: Folder | null;
  isOpen: boolean;
  onClose: () => void;
  onSaved?: (folder: Folder) => void;
};

export function FolderModal({ folder, isOpen, onClose, onSaved }: FolderModalProps) {
  const [name, setName] = useState(folder?.name ?? "");
  const [description, setDescription] = useState(folder?.description ?? "");
  const [icon, setIcon] = useState(folder?.icon ?? "folder");

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toastService.error("Folder name is required");
      return;
    }

    if (folder) {
      const updated = updateFolder(folder.id, {
        name: name.trim(),
        description: description.trim(),
        icon,
      });
      if (updated) {
        toastService.success(`Folder "${updated.name}" updated`);
        onSaved?.(updated);
      }
    } else {
      const created = createFolder(name.trim(), description.trim(), icon);
      toastService.success(`Folder "${created.name}" created`);
      onSaved?.(created);
    }

    onClose();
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
          <h2 className="text-lg font-extrabold text-[var(--ink-primary)] flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
              <FolderIconDisplay iconKey={icon} className="h-5 w-5 text-[var(--accent-primary)]" />
            </span>
            <span>{folder ? "Edit Folder" : "Create New Folder"}</span>
          </h2>
          <button
            type="button"
            className="text-[var(--ink-muted)] hover:text-[var(--ink-primary)] transition p-1 cursor-pointer"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)] mb-1.5">
              Folder Name *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Apex Predators, Deep Sea Wonders"
              autoFocus
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)] mb-1.5">
              Description (Optional)
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief summary of what goes in this collection..."
              rows={2}
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-primary)] focus:outline-none resize-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)] mb-1.5">
              Choose Icon
            </label>
            <div className="grid grid-cols-6 gap-2 min-h-40 overflow-y-auto p-1.5 border border-[var(--border-hairline)] rounded-xl bg-[var(--bg-canvas)]">
              {FOLDER_ICON_OPTIONS.map((opt) => {
                const isSelected = icon === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    title={opt.label}
                    onClick={() => setIcon(opt.key)}
                    className={`h-10 w-full rounded-lg flex items-center justify-center transition cursor-pointer ${
                      isSelected
                        ? "bg-[var(--accent-primary-soft)] border border-[var(--accent-primary)] text-[var(--accent-primary)]"
                        : "bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-muted)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] border border-transparent"
                    }`}
                  >
                    <FolderIconDisplay iconKey={opt.key} className="h-5 w-5" />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-6 flex justify-end gap-3 border-t border-white/10 pt-4">
            <button
              type="button"
              className="ghost-button px-4 py-2 text-xs rounded-xl min-h-0 cursor-pointer"
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="primary-button px-5 py-2 text-xs rounded-xl min-h-0 cursor-pointer"
            >
              {folder ? "Save Changes" : "Create Folder"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
