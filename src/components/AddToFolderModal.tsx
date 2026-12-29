import { useEffect, useState, type FormEvent } from "react";
import { Check } from "lucide-react";
import { createFolder, getFolders, toggleAnimalInFolder } from "../services/cache";
import { toastService } from "../services/toastService";
import type { Animal, Folder } from "../types/animal";
import { displayNameOf } from "../utils/lineage";
import { Dialog } from "./Dialog";
import { FolderIconDisplay } from "./FolderIconDisplay";

type AddToFolderModalProps = { animal: Animal; isOpen: boolean; onClose: () => void };

function FolderPicker({ animal, onClose }: { animal: Animal; onClose: () => void }) {
  const [folders, setFolders] = useState(getFolders);
  const [newName, setNewName] = useState("");
  const name = displayNameOf(animal);

  useEffect(() => {
    const refresh = () => setFolders(getFolders());
    window.addEventListener("biblos-cache-updated", refresh);
    return () => window.removeEventListener("biblos-cache-updated", refresh);
  }, []);

  const toggle = (folder: Folder) => {
    const member = folder.animalIds.includes(animal.id);
    toggleAnimalInFolder(folder.id, animal.id);
    toastService.success(member ? `Took ${name} out of ${folder.name}` : `Put ${name} in ${folder.name}`);
  };

  const create = (event: FormEvent) => {
    event.preventDefault();
    if (!newName.trim()) return;
    const folder = createFolder(newName.trim(), "", "folder");
    toggleAnimalInFolder(folder.id, animal.id);
    toastService.success(`Created ${folder.name} with ${name} in it`);
    setNewName("");
  };

  return (
    <Dialog
      title={`File ${name}`}
      onClose={onClose}
      footer={
        <button type="button" className="primary-button" onClick={onClose}>
          Done
        </button>
      }
    >
      {folders.length > 0 && (
        <ul className="mb-5">
          {folders.map((folder) => {
            const member = folder.animalIds.includes(animal.id);
            return (
              <li key={folder.id}>
                <button type="button" aria-pressed={member} onClick={() => toggle(folder)} className="flex w-full cursor-pointer items-center gap-3 border-b border-[var(--border-hairline)] py-3 text-left hover:text-[var(--accent-primary)]">
                  <FolderIconDisplay iconKey={folder.icon} className="h-5 w-5 shrink-0 text-[var(--accent-primary)]" />
                  <span className="flex-1 font-semibold">{folder.name}</span>
                  <span className="text-[0.84rem] text-[var(--ink-muted)] tabular-nums">{folder.animalIds.length}</span>
                  <Check className={`h-5 w-5 ${member ? "text-[var(--accent-primary)]" : "opacity-15"}`} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <form onSubmit={create} className="flex items-end gap-3">
        <label className="grid flex-1 gap-1 text-[0.88rem]">
          <span className="text-[var(--ink-muted)]">{folders.length > 0 ? "Or start a new folder" : "You have no folders yet. Name your first one"}</span>
          <input value={newName} onChange={(event) => setNewName(event.target.value)} placeholder="Night hunters" className="line-input" />
        </label>
        <button type="submit" disabled={!newName.trim()} className="ghost-button">
          Create
        </button>
      </form>
    </Dialog>
  );
}

export function AddToFolderModal({ animal, isOpen, onClose }: AddToFolderModalProps) {
  return isOpen ? <FolderPicker animal={animal} onClose={onClose} /> : null;
}
