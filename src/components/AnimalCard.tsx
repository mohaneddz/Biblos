import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { SpeciesImage } from "./SpeciesImage";
import type { Animal } from "../types/animal";
import {
  getBookmarkedSpecies,
  getFavorites,
  toggleBookmark,
  toggleFavorite,
  deleteCachedSpecies,
  hideSpecies,
  getCachedSpecies,
} from "../services/cache";
import { BookmarkSolidIcon, HeartSolidIcon, HeartIcon, BookmarkIcon, FolderIcon, RefreshIcon } from "./icons";
import { toastService } from "../services/toastService";
import { confirmService } from "../services/confirmService";
import { hydrateSpeciesWithAI } from "../services/speciesStore";
import { reportError } from "../services/errorReporter";
import { AddToFolderModal } from "./AddToFolderModal";
import { getSpeciesMedia } from "../services/speciesMedia";
import { isLatinText } from "../services/gbifService";

type AnimalCardProps = {
  animal: Animal;
  selected?: boolean;
  onSelect?: (animal: Animal) => void;
  compact?: boolean;
};

export function AnimalCard({ animal, selected = false, onSelect, compact = false }: AnimalCardProps) {
  const navigate = useNavigate();
  const [removed, setRemoved] = useState(false);
  const isFavorite = getFavorites().includes(animal.id);
  const isBookmarked = getBookmarkedSpecies().includes(animal.id);
  const isCached = animal.id.startsWith("gbif-") || getCachedSpecies(animal.id) !== null;
  const [menuPos, setMenuPos] = useState<{ x: number; y: number } | null>(null);
  const [isFolderModalOpen, setIsFolderModalOpen] = useState(false);
  const [selectedImage, setSelectedImage] = useState<string | null>(animal.heroImage ?? animal.images[0] ?? null);
  const [imageCandidates, setImageCandidates] = useState<string[]>(() => [
    ...(animal.heroImage ? [animal.heroImage] : []),
    ...animal.images,
  ]);
  const [imageRefreshing, setImageRefreshing] = useState(false);

  if (removed) {
    return null;
  }

  const displayName = isLatinText(animal.commonName)
    ? animal.commonName
    : animal.classification?.species || animal.scientificName;

  const handleRefreshImage = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (imageRefreshing) return;

    setImageRefreshing(true);
    try {
      const media = await getSpeciesMedia(animal, "full");
      const fetchedImages = [
        ...(media.primary ? [media.primary.url] : []),
        ...media.gallery.map((asset) => asset.url),
      ];
      const candidates = [...new Set([...imageCandidates, ...fetchedImages])];
      const current = selectedImage ?? candidates[0] ?? null;
      const currentIndex = current ? candidates.indexOf(current) : -1;
      const next =
        candidates.length > 1
          ? candidates[(currentIndex + 1 + candidates.length) % candidates.length]
          : null;

      setImageCandidates(candidates);
      if (next && next !== current) {
        setSelectedImage(next);
      } else {
        toastService.info(`No alternate image available for ${displayName}`);
      }
    } catch (error) {
      reportError(`Failed to refresh image for "${displayName}"`, error);
    } finally {
      setImageRefreshing(false);
    }
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setMenuPos({ x: e.clientX, y: e.clientY });
  };

  const handleToggleFavorite = () => {
    toggleFavorite(animal.id);
    toastService.success(`${isFavorite ? "Removed from" : "Added to"} favorites`);
  };

  const handleToggleBookmark = () => {
    toggleBookmark(animal.id);
    toastService.success(`${isBookmarked ? "Removed from" : "Added to"} bookmarks`);
  };

  const handleCopy = (label: string, text: string) => {
    navigator.clipboard
      .writeText(text)
      .then(() => toastService.success(`Copied ${label}`))
      .catch((err) => reportError(`Failed to copy ${label}`, err));
  };

  const handleHide = () => {
    setRemoved(true);
    hideSpecies(animal.id);
    toastService.success(`Hidden "${displayName}" from directory`);
  };

  const handleDelete = () => {
    confirmService.show({
      title: "Delete Cached Data",
      message: `Are you sure you want to delete all cached profile data for "${displayName}"?`,
      confirmText: "Delete",
      onConfirm: () => {
        setRemoved(true);
        deleteCachedSpecies(animal.id);
        toastService.success(`Deleted cached data for "${displayName}"`);
      },
    });
  };

  const handleAIEnrich = async () => {
    toastService.info(`Starting AI enrichment for "${displayName}"...`);
    try {
      await hydrateSpeciesWithAI(animal);
      toastService.success(`AI enrichment completed for "${displayName}"`);
    } catch (err) {
      reportError(`AI enrichment failed for "${displayName}"`, err);
    }
  };

  const x = menuPos ? Math.min(menuPos.x, window.innerWidth - 210) : 0;
  const y = menuPos ? Math.min(menuPos.y, window.innerHeight - 380) : 0;

  const btnClass =
    "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-surface-muted)] transition cursor-pointer";

  const cardInner = (
    <>
      {/* Specimen Photograph — consistent 4:3 museum aspect ratio */}
      <div className={`relative w-full overflow-hidden bg-[var(--bg-surface-muted)] ${compact ? "aspect-[4/3]" : "aspect-[16/11]"}`}>
        <SpeciesImage
          animal={animal}
          imageUrl={selectedImage ?? animal.heroImage ?? animal.images[0] ?? null}
          className="h-full w-full"
          fitClassName="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
        />
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between p-2.5">
          {animal.isExtinct ? (
            <span className="rounded bg-[#18211F]/85 px-2 py-0.5 text-[0.62rem] font-bold uppercase tracking-[0.14em] text-[#E6E3D6] backdrop-blur-sm">
              {animal.geologicalEra || "Extinct"}
            </span>
          ) : (
            <span />
          )}
          <button
            type="button"
            className="pointer-events-auto flex h-7 w-7 items-center justify-center rounded-full border border-white/20 bg-[#18211F]/70 text-[#F2F0E6] opacity-0 backdrop-blur-sm transition group-hover:opacity-100 hover:bg-[#CB5A42] disabled:cursor-wait cursor-pointer"
            onClick={handleRefreshImage}
            disabled={imageRefreshing}
            title="Show alternate verified photo"
            aria-label={`Show alternate cover photo for ${displayName}`}
          >
            <RefreshIcon className={imageRefreshing ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} />
          </button>
        </div>
      </div>

      {/* Field Atlas Specimen Plate Body */}
      <div className="flex flex-1 flex-col p-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="truncate text-[0.98rem] font-bold leading-snug tracking-[-0.015em] text-[var(--ink-primary)] group-hover:text-[var(--accent-primary)] transition">
              {displayName}
            </h3>
            <p className="truncate text-xs scientific-name text-[var(--ink-muted)] mt-0.5">
              {animal.scientificName}
            </p>
          </div>
          <div
            className="flex shrink-0 items-center gap-1"
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
            }}
          >
            <button
              type="button"
              className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--ink-muted)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--accent-primary)] transition cursor-pointer"
              onClick={(e) => {
                e.stopPropagation();
                e.preventDefault();
                handleToggleFavorite();
              }}
              title={isFavorite ? "Remove favorite" : "Add favorite"}
              aria-label={isFavorite ? "Remove favorite" : "Add favorite"}
            >
              {isFavorite ? (
                <HeartSolidIcon className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              ) : (
                <HeartIcon className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              type="button"
              className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--ink-muted)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--accent-primary)] transition cursor-pointer"
              onClick={(e) => {
                e.stopPropagation();
                e.preventDefault();
                handleToggleBookmark();
              }}
              title={isBookmarked ? "Remove bookmark" : "Bookmark species"}
              aria-label={isBookmarked ? "Remove bookmark" : "Bookmark species"}
            >
              {isBookmarked ? (
                <BookmarkSolidIcon className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              ) : (
                <BookmarkIcon className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Structured Taxonomic Ledger (matches 02_Species_Catalogue.png specimen plates) */}
        <dl className="mt-3 grid grid-cols-[4.2rem_minmax(0,1fr)] gap-x-2 gap-y-0.5 border-t border-[var(--border-hairline)] pt-2.5 text-[0.72rem] leading-5">
          {animal.classification.kingdom && animal.classification.kingdom !== "Unknown" && (
            <>
              <dt className="text-[var(--ink-muted)]">Kingdom</dt>
              <dd className="truncate font-medium text-[var(--ink-secondary)]">{animal.classification.kingdom}</dd>
            </>
          )}
          {animal.classification.className && animal.classification.className !== "Unknown" && (
            <>
              <dt className="text-[var(--ink-muted)]">Class</dt>
              <dd className="truncate font-medium text-[var(--ink-secondary)]">{animal.classification.className}</dd>
            </>
          )}
          {animal.classification.order && animal.classification.order !== "Unknown" && (
            <>
              <dt className="text-[var(--ink-muted)]">Order</dt>
              <dd className="truncate font-medium text-[var(--ink-secondary)]">{animal.classification.order}</dd>
            </>
          )}
          {animal.classification.family && animal.classification.family !== "Unknown" && (
            <>
              <dt className="text-[var(--ink-muted)]">Family</dt>
              <dd className="truncate font-medium text-[var(--ink-secondary)]">{animal.classification.family}</dd>
            </>
          )}
        </dl>

        {!compact && animal.shortDescription && !animal.shortDescription.toLowerCase().includes("pending") && (
          <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-[var(--ink-muted)]">
            {animal.shortDescription}
          </p>
        )}
      </div>
    </>
  );

  const sharedClassName = [
    "group flex h-full flex-col overflow-hidden rounded-xl border bg-[var(--bg-surface)] text-left transition duration-150 cursor-pointer",
    selected
      ? "border-[var(--accent-primary)] ring-2 ring-[var(--accent-primary-soft)] shadow-[var(--shadow-panel)]"
      : "border-[var(--border-hairline)] hover:border-[var(--border-strong)] hover:shadow-[var(--shadow-soft)]",
  ].join(" ");

  return (
    <>
      {onSelect ? (
        <div
          role="button"
          tabIndex={0}
          onClick={() => onSelect(animal)}
          onDoubleClick={() => navigate(`/species/${animal.id}`)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onSelect(animal);
            }
          }}
          onContextMenu={handleContextMenu}
          className={sharedClassName}
        >
          {cardInner}
        </div>
      ) : (
        <Link
          to={`/species/${animal.id}`}
          onContextMenu={handleContextMenu}
          className={sharedClassName}
        >
          {cardInner}
        </Link>
      )}

      {/* Right-click context menu */}
      {menuPos && (
        <>
          <div
            className="fixed inset-0 z-[100] cursor-default"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setMenuPos(null);
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setMenuPos(null);
            }}
          />
          <div
            style={{ top: y, left: x }}
            className="fixed z-[101] w-52 overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1.5 shadow-2xl animate-fade-in"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
          >
            <button
              type="button"
              className={btnClass}
              onClick={() => {
                navigate(`/species/${animal.id}`);
                setMenuPos(null);
              }}
            >
              <span>Open full profile</span>
            </button>
            <button
              type="button"
              className={btnClass}
              onClick={() => {
                handleToggleFavorite();
                setMenuPos(null);
              }}
            >
              {isFavorite ? (
                <HeartSolidIcon className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              ) : (
                <HeartIcon className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
              )}
              <span>{isFavorite ? "Remove favorite" : "Add to favorites"}</span>
            </button>
            <button
              type="button"
              className={btnClass}
              onClick={() => {
                handleToggleBookmark();
                setMenuPos(null);
              }}
            >
              {isBookmarked ? (
                <BookmarkSolidIcon className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              ) : (
                <BookmarkIcon className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
              )}
              <span>{isBookmarked ? "Remove bookmark" : "Bookmark species"}</span>
            </button>
            <button
              type="button"
              className={btnClass}
              onClick={() => {
                setMenuPos(null);
                setIsFolderModalOpen(true);
              }}
            >
              <FolderIcon className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              <span>Organize in Folders...</span>
            </button>

            <hr className="my-1 border-t border-[var(--border-hairline)]" />

            <button
              type="button"
              className={btnClass}
              onClick={() => {
                navigate(`/compare?left=${encodeURIComponent(animal.id)}`);
                setMenuPos(null);
              }}
            >
              <span>Compare as Left species</span>
            </button>
            <button
              type="button"
              className={btnClass}
              onClick={() => {
                navigate(`/compare?right=${encodeURIComponent(animal.id)}`);
                setMenuPos(null);
              }}
            >
              <span>Compare as Right species</span>
            </button>

            <hr className="my-1 border-t border-[var(--border-hairline)]" />

            <button
              type="button"
              className={btnClass}
              onClick={() => {
                handleCopy("common name", displayName);
                setMenuPos(null);
              }}
            >
              <span>Copy common name</span>
            </button>
            <button
              type="button"
              className={btnClass}
              onClick={() => {
                handleCopy("scientific name", animal.scientificName);
                setMenuPos(null);
              }}
            >
              <span>Copy scientific name</span>
            </button>
            <button
              type="button"
              className={btnClass}
              onClick={() => {
                void handleAIEnrich();
                setMenuPos(null);
              }}
            >
              <span>Enrich with AI</span>
            </button>
            <button
              type="button"
              className={btnClass}
              onClick={() => {
                handleHide();
                setMenuPos(null);
              }}
            >
              <span>Hide species</span>
            </button>
            {isCached && (
              <>
                <hr className="my-1 border-t border-[var(--border-hairline)]" />
                <button
                  type="button"
                  className={`${btnClass} text-[#CB5A42]`}
                  onClick={() => {
                    handleDelete();
                    setMenuPos(null);
                  }}
                >
                  <span>Delete cached data</span>
                </button>
              </>
            )}
          </div>
        </>
      )}

      <AddToFolderModal
        animal={animal}
        isOpen={isFolderModalOpen}
        onClose={() => setIsFolderModalOpen(false)}
      />
    </>
  );
}
