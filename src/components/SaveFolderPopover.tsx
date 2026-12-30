import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Bookmark, Check, Folder as FolderIcon, FolderPlus } from "lucide-react";
import {
  getBookmarkedSpecies,
  getFolders,
  toggleAnimalInFolder,
  toggleBookmark,
} from "../services/cache";
import { toastService } from "../services/toastService";
import type { Folder } from "../types/animal";

type SaveFolderPopoverProps = {
  animalId: string;
  animalName: string;
  bookmarked?: boolean;
  onOpenFolderModal?: () => void;
  buttonClassName?: string;
  renderIcon?: (active: boolean) => ReactNode;
};

/**
 * Bookmark/Save button that reveals a hover popup of the user's folders so they can
 * file a species directly into a folder with a single click instead of only general bookmarking.
 */
export function SaveFolderPopover({
  animalId,
  animalName,
  bookmarked: bookmarkedProp,
  onOpenFolderModal,
  buttonClassName = "quiet-button",
  renderIcon,
}: SaveFolderPopoverProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeTimer = useRef<number | null>(null);
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; placeAbove: boolean } | null>(null);
  const [folders, setFolders] = useState<Folder[]>(() => getFolders());
  const [bookmarked, setBookmarked] = useState<boolean>(
    () => bookmarkedProp ?? getBookmarkedSpecies().includes(animalId),
  );

  useEffect(() => {
    if (bookmarkedProp !== undefined) setBookmarked(bookmarkedProp);
  }, [bookmarkedProp]);

  useEffect(() => {
    const sync = () => {
      setFolders(getFolders());
      setBookmarked(getBookmarkedSpecies().includes(animalId));
    };
    sync();
    window.addEventListener("biblos-cache-updated", sync);
    return () => window.removeEventListener("biblos-cache-updated", sync);
  }, [animalId]);

  useEffect(
    () => () => {
      if (closeTimer.current) window.clearTimeout(closeTimer.current);
    },
    [],
  );

  const cancelClose = () => {
    if (closeTimer.current) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  };

  const scheduleClose = () => {
    cancelClose();
    closeTimer.current = window.setTimeout(() => setOpen(false), 180);
  };

  const openMenu = () => {
    cancelClose();
    setFolders(getFolders());
    const rect = triggerRef.current?.getBoundingClientRect();
    if (rect) {
      const menuWidth = 224;
      const estimatedHeight = Math.min(300, 96 + getFolders().length * 36);
      const placeAbove = window.innerHeight - rect.bottom < estimatedHeight && rect.top > estimatedHeight;
      const left = Math.max(12, Math.min(rect.left + rect.width / 2 - menuWidth / 2, window.innerWidth - menuWidth - 12));
      const top = placeAbove ? rect.top - 8 : rect.bottom + 8;
      setCoords({ top, left, placeAbove });
    }
    setOpen(true);
  };

  const inAnyFolder = folders.some((f) => f.animalIds.includes(animalId));
  const isSaved = bookmarked || inAnyFolder;

  const handleToggleBookmark = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    toggleBookmark(animalId);
    const next = !bookmarked;
    setBookmarked(next);
    toastService.success(next ? `Bookmarked ${animalName}` : `Removed ${animalName} from bookmarks`);
  };

  const handleToggleFolder = (e: React.MouseEvent, folder: Folder) => {
    e.preventDefault();
    e.stopPropagation();
    const wasIn = folder.animalIds.includes(animalId);
    toggleAnimalInFolder(folder.id, animalId);
    setFolders(getFolders());
    toastService.success(wasIn ? `Removed from "${folder.name}"` : `Saved to "${folder.name}"`);
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-pressed={isSaved}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Save ${animalName} to folder or bookmarks`}
        title={isSaved ? "Saved — hover to choose a folder" : "Save — hover to choose a folder"}
        className={buttonClassName}
        onMouseEnter={openMenu}
        onMouseLeave={scheduleClose}
        onFocus={openMenu}
        onBlur={scheduleClose}
        onClick={handleToggleBookmark}
      >
        {renderIcon ? (
          renderIcon(isSaved)
        ) : (
          <Bookmark className={`h-[1.15rem] w-[1.15rem] ${isSaved ? "fill-current text-[var(--accent-primary)]" : ""}`} />
        )}
      </button>

      {open &&
        coords &&
        createPortal(
          <div
            role="menu"
            aria-label={`Save ${animalName} to folder`}
            onMouseEnter={cancelClose}
            onMouseLeave={scheduleClose}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            style={{
              top: coords.top,
              left: coords.left,
              transform: coords.placeAbove ? "translateY(-100%)" : undefined,
            }}
            className="fixed z-[120] w-56 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1.5 text-[var(--ink-primary)] shadow-[var(--shadow-panel)] backdrop-blur-md animate-fade-in"
          >
            <p className="px-2.5 pb-1 pt-1 text-[0.7rem] font-semibold uppercase tracking-[0.08em] text-[var(--ink-muted)]">
              Save to folder
            </p>

            {folders.length > 0 ? (
              <div className="max-h-48 space-y-0.5 overflow-y-auto">
                {folders.map((folder) => {
                  const checked = folder.animalIds.includes(animalId);
                  return (
                    <button
                      key={folder.id}
                      type="button"
                      role="menuitemcheckbox"
                      aria-checked={checked}
                      onClick={(e) => handleToggleFolder(e, folder)}
                      className={`flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[0.82rem] transition ${
                        checked
                          ? "bg-[var(--accent-primary)]/12 font-semibold text-[var(--accent-primary)]"
                          : "text-[var(--ink-primary)] hover:bg-[var(--bg-surface-muted)]"
                      }`}
                    >
                      <FolderIcon className="h-3.5 w-3.5 shrink-0 opacity-80" />
                      <span className="min-w-0 flex-1 truncate">{folder.name}</span>
                      <span className="text-[0.72rem] tabular-nums opacity-65">{folder.animalIds.length}</span>
                      {checked && <Check className="h-3.5 w-3.5 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="px-2.5 py-1.5 text-[0.78rem] text-[var(--ink-muted)]">No folders yet.</p>
            )}

            <hr className="my-1 border-t border-[var(--border-hairline)]" />

            <button
              type="button"
              role="menuitemcheckbox"
              aria-checked={bookmarked}
              onClick={handleToggleBookmark}
              className={`flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[0.82rem] transition ${
                bookmarked
                  ? "font-semibold text-[var(--accent-primary)] hover:bg-[var(--bg-surface-muted)]"
                  : "text-[var(--ink-secondary)] hover:bg-[var(--bg-surface-muted)]"
              }`}
            >
              <Bookmark className={`h-3.5 w-3.5 shrink-0 ${bookmarked ? "fill-current" : ""}`} />
              <span className="flex-1">{bookmarked ? "Bookmarked" : "General bookmarks"}</span>
              {bookmarked && <Check className="h-3.5 w-3.5 shrink-0" />}
            </button>

            {onOpenFolderModal && (
              <button
                type="button"
                role="menuitem"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setOpen(false);
                  onOpenFolderModal();
                }}
                className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[0.82rem] font-medium text-[var(--ink-secondary)] transition hover:bg-[var(--bg-surface-muted)] hover:text-[var(--ink-primary)]"
              >
                <FolderPlus className="h-3.5 w-3.5 shrink-0" />
                <span>New / manage folders…</span>
              </button>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
