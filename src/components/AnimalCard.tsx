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
import { SaveFolderPopover } from "./SaveFolderPopover";
import { getSpeciesMedia } from "../services/speciesMedia";
import { isLatinText } from "../services/gbifService";
import { assetUrl } from "../services/assetPackLoader";
import { binomialOf, lineageOf } from "../utils/lineage";
import { LineageFrame } from "./living/LineageFrame";

/** Only statuses worth a warning get a mark. Least Concern and Unknown stay quiet. */
const STATUS_MARKS: Partial<Record<Animal["conservationStatus"], string>> = {
  "Near Threatened": "#B99A45",
  Vulnerable: "#CC8438",
  Endangered: "#CB5A42",
  "Critically Endangered": "#A32F2A",
};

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

  const lineage = lineageOf(animal);
  const { className, order, family } = animal.classification;
  const taxonomy = [className, order, family].filter((name) => name && name !== "Unknown").slice(-2).join(", ");
  const status = STATUS_MARKS[animal.conservationStatus];
  const swallow = (event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
  };

  const cardInner = (
    <>
      <div className={`relative ${compact ? "aspect-[4/3]" : "aspect-[5/4]"}`}>
        <img src={assetUrl(lineage.sprig)} alt="" aria-hidden="true" loading="lazy" className="specimen-sprig" />
        <LineageFrame shape={lineage.shape} className="z-10 h-full w-full">
          <SpeciesImage
            animal={animal}
            imageUrl={selectedImage ?? animal.heroImage ?? animal.images[0] ?? null}
            className="h-full w-full"
            fitClassName="h-full w-full object-cover"
          />
        </LineageFrame>
        <button
          type="button"
          className="absolute bottom-2 right-2 z-20 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-[#18211F]/75 text-[#F2F0E6] opacity-0 backdrop-blur-sm transition hover:bg-[var(--accent-primary)] focus-visible:opacity-100 group-hover:opacity-100 disabled:cursor-wait"
          onClick={handleRefreshImage}
          disabled={imageRefreshing}
          title="Show another photo"
          aria-label={`Show another photo of ${displayName}`}
        >
          <RefreshIcon className={imageRefreshing ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} />
        </button>
      </div>

      <div className="mt-3.5 flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-[1.14rem] font-medium leading-[1.2] tracking-[-0.01em]">
            <span className="specimen-name pb-px group-hover:text-[var(--accent-primary)]">{displayName}</span>
          </h3>
          <p className="scientific-name mt-0.5 truncate text-[0.86rem] text-[var(--ink-muted)]" title={animal.scientificName}>
            {binomialOf(animal)}
          </p>
          <p className="mt-1 truncate text-[0.78rem] text-[var(--ink-secondary)]">{taxonomy}</p>
        </div>
        <div className="-mr-1 flex shrink-0 flex-col" onClick={swallow}>
          <button
            type="button"
            className={`flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition hover:text-[var(--accent-primary)] ${isFavorite ? "text-[var(--accent-primary)]" : "text-[var(--ink-muted)]"}`}
            onClick={handleToggleFavorite}
            title={isFavorite ? "Remove favorite" : "Add favorite"}
            aria-pressed={isFavorite}
            aria-label={`Favorite ${displayName}`}
          >
            {isFavorite ? <HeartSolidIcon className="h-4 w-4" /> : <HeartIcon className="h-4 w-4" />}
          </button>
          <SaveFolderPopover
            animalId={animal.id}
            animalName={displayName}
            bookmarked={isBookmarked}
            onOpenFolderModal={() => setIsFolderModalOpen(true)}
            buttonClassName={`flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition hover:text-[var(--accent-primary)] ${isBookmarked ? "text-[var(--accent-primary)]" : "text-[var(--ink-muted)]"}`}
            renderIcon={(active) =>
              active ? (
                <BookmarkSolidIcon className="h-4 w-4 text-[var(--accent-primary)]" />
              ) : (
                <BookmarkIcon className="h-4 w-4" />
              )
            }
          />
        </div>
      </div>

      {(status || animal.isExtinct) && (
        <p className="mt-1.5 flex items-center gap-1.5 text-[0.78rem] font-medium text-[var(--ink-secondary)]">
          <span
            aria-hidden="true"
            className="h-2.5 w-2.5 [border-radius:0_70%_0_70%]"
            style={{ backgroundColor: status ?? "#8A7B62" }}
          />
          {animal.isExtinct ? `Extinct${animal.geologicalEra ? `, ${animal.geologicalEra}` : ""}` : animal.conservationStatus}
        </p>
      )}

      {!compact && animal.shortDescription && !animal.shortDescription.toLowerCase().includes("pending") && (
        <p className="mt-2 line-clamp-2 text-[0.82rem] leading-relaxed text-[var(--ink-muted)]">{animal.shortDescription}</p>
      )}
    </>
  );

  const sharedClassName = `group block h-full cursor-pointer rounded-sm text-left focus-visible:outline-offset-8 ${selected ? "is-selected" : ""}`;

  return (
    <>
      {onSelect ? (
        <div
          role="button"
          tabIndex={0}
          onClick={() => onSelect(animal)}
          onDoubleClick={() => navigate(`/species/${animal.id}`, { state: { preview: animal } })}
          aria-pressed={selected}
          onKeyDown={(e) => {
            if (e.target !== e.currentTarget) return;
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
          state={{ preview: animal }}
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
                navigate(`/species/${animal.id}`, { state: { preview: animal } });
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
