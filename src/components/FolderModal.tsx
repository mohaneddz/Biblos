import { useState, type FormEvent } from "react";
import { createFolder } from "../services/cache";
import { toastService } from "../services/toastService";
import { Dialog } from "./Dialog";
import { FOLDER_ICON_OPTIONS, FolderIconDisplay } from "./FolderIconDisplay";

export function FolderModal({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [icon, setIcon] = useState("folder");

  const save = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    const created = createFolder(name.trim(), description.trim(), icon);
    toastService.success(`Created ${created.name}`);
    onClose();
  };

  return (
    <Dialog title="New folder" onClose={onClose}>
      <form onSubmit={save} className="grid gap-5">
        <label className="grid gap-1.5 text-[0.9rem]">
          <span className="text-[var(--ink-muted)]">Name</span>
          <input value={name} onChange={(event) => setName(event.target.value)} required autoFocus placeholder="Night hunters" className="line-input" />
        </label>
        <label className="grid gap-1.5 text-[0.9rem]">
          <span className="text-[var(--ink-muted)]">What it is for (optional)</span>
          <input value={description} onChange={(event) => setDescription(event.target.value)} className="line-input" />
        </label>
        <fieldset>
          <legend className="mb-2 text-[0.9rem] text-[var(--ink-muted)]">Mark</legend>
          <div className="grid grid-cols-8 gap-1">
            {FOLDER_ICON_OPTIONS.map((option) => (
              <button
                key={option.key}
                type="button"
                title={option.label}
                aria-label={option.label}
                aria-pressed={icon === option.key}
                onClick={() => setIcon(option.key)}
                className={`flex h-10 cursor-pointer items-center justify-center rounded-full transition ${icon === option.key ? "bg-[var(--accent-primary)] text-white" : "text-[var(--ink-secondary)] hover:bg-[var(--bg-surface-muted)]"}`}
              >
                <FolderIconDisplay iconKey={option.key} className="h-5 w-5" />
              </button>
            ))}
          </div>
        </fieldset>
        <div className="flex justify-end gap-3">
          <button type="button" className="ghost-button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary-button" disabled={!name.trim()}>
            Create folder
          </button>
        </div>
      </form>
    </Dialog>
  );
}
