import type { ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowLeftRight, Crop, FolderPlus, GitCompare, Heart, MapPin, Scissors, Sparkles } from "lucide-react";
import { sceneFor } from "../../data/biomeScenes";
import type { Ecosystem } from "../../data/ecosystems";
import { assetUrl } from "../../services/assetPackLoader";
import { toggleFavorite } from "../../services/cache";
import { toastService } from "../../services/toastService";
import type { Animal } from "../../types/animal";
import { binomialOf, displayNameOf, lineageOf } from "../../utils/lineage";
import { knownList, knownText, measuresOf, TRAIT_ICONS, type TraitIcon } from "../../utils/measures";
import { FloraBand } from "../living/FloraBand";
import { LineageFrame } from "../living/LineageFrame";
import { SaveFolderPopover } from "../SaveFolderPopover";
import { SpeciesImage } from "../SpeciesImage";
import { STATUS_LADDER } from "../../data/conservationStatus";

type ProfileHeroProps = {
  animal: Animal;
  /** Sets the plants and soil. `habitatConfirmed` says whether the record itself names this habitat. */
  habitat: Ecosystem;
  habitatConfirmed: boolean;
  favorite: boolean;
  bookmarked: boolean;
  onAddToFolder: () => void;
  onCutOut: () => void;
  onEditFraming?: () => void;
  onSwapImage?: () => void;
  canSwapImage?: boolean;
  swapLabel?: string;
  /** Section tabs, set into the soil. */
  children: ReactNode;
};

/** Px the plants may reach. The columns keep clear of it, so nothing grows over the buttons. */
const PLANT_RISE = 112;

export function ProfileHero({
  animal,
  habitat,
  habitatConfirmed,
  favorite,
  bookmarked,
  onAddToFolder,
  onCutOut,
  onEditFraming,
  onSwapImage,
  canSwapImage = false,
  swapLabel,
  children,
}: ProfileHeroProps) {
  const navigate = useNavigate();
  const lineage = lineageOf(animal);
  const scene = sceneFor(habitat.id);
  const name = displayNameOf(animal);
  const { known } = measuresOf(animal);
  const { kingdom, phylum, className, order, family, genus } = animal.classification;
  const ranks = [kingdom, phylum, className, order, family, genus].filter(knownText);
  const status = STATUS_LADDER.find((tier) => tier.label === animal.conservationStatus);
  const credit = [animal.imageCredit, animal.imageLicense].filter(Boolean).join(", ");

  const facts: [string, TraitIcon, ReactNode][] = [];
  const habitats = knownList(animal.habitat);
  if (habitats.length > 0) facts.push(["Habitat", TRAIT_ICONS.habitat, habitats.join(", ")]);
  const ecology = [animal.diet, animal.activityPattern].filter(knownText).join(", ");
  if (ecology) facts.push(["Way of life", TRAIT_ICONS.diet, ecology]);
  if (status) {
    facts.push([
      "Status",
      TRAIT_ICONS.status,
      <span className="inline-flex items-center gap-2">
        <span aria-hidden="true" className="h-3 w-3 [border-radius:0_70%_0_70%]" style={{ backgroundColor: status.color }} />
        {status.label}
      </span>,
    ]);
  }
  if (animal.geologicalEra) facts.push(["Lived in", TRAIT_ICONS.era, animal.geologicalEra]);
  if (animal.depthZone) facts.push(["Depth", TRAIT_ICONS.depth, animal.depthZone]);

  return (
    <>
      <header className="relative overflow-clip">
        <div className="absolute inset-0">
          <FloraBand kind={scene.flora} seed={scene.floraSeed} ground={scene.ground} haze={scene.haze} rise={PLANT_RISE} low={0.5} soil={12} />
        </div>

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 px-6 pt-5 text-[0.84rem] sm:px-10 lg:px-14">
          <button type="button" onClick={() => navigate(-1)} className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-[var(--ink-secondary)] hover:text-[var(--accent-primary)]">
            <ArrowLeft className="h-4 w-4" /> Back
          </button>
          <nav aria-label="Classification" className="flex flex-wrap items-center gap-x-1.5 text-[var(--ink-muted)]">
            {ranks.map((rank, i) => (
              <span key={`${rank}-${i}`} className="inline-flex items-center gap-1.5">
                {i > 0 && <span aria-hidden="true">›</span>}
                <Link to={`/species?realm=All&taxon=${encodeURIComponent(rank)}`} className="hover:text-[var(--accent-primary)]">
                  {rank}
                </Link>
              </span>
            ))}
          </nav>
        </div>

        <div className="relative z-10 grid items-center gap-x-[clamp(2rem,4vw,4.5rem)] gap-y-8 px-6 pt-5 sm:px-10 md:grid-cols-[1.08fr_1fr] lg:px-14" style={{ paddingBottom: PLANT_RISE + 12 }}>
          <div className="group/hero relative md:-mb-12">
            <img src={assetUrl(lineage.sprig)} alt="" aria-hidden="true" className="profile-sprig" />
            <LineageFrame shape={lineage.shape} className="h-[clamp(17rem,52vh,31rem)] w-full">
              <SpeciesImage key={animal.id} animal={animal} allowLiveFetch className="h-full w-full" fitClassName="h-full w-full object-cover" />
            </LineageFrame>
            {((onSwapImage && canSwapImage) || onEditFraming) && (
              <div className="absolute left-8 top-6 z-20 flex items-center gap-1.5 opacity-0 transition-opacity duration-200 ease-out focus-within:opacity-100 group-hover/hero:opacity-100 motion-reduce:transition-none [@media(hover:none)]:opacity-80">
                {onSwapImage && canSwapImage && (
                  <button
                    type="button"
                    onClick={onSwapImage}
                    aria-label="Swap main photograph"
                    title={swapLabel ? `Swap photo (${swapLabel})` : "Swap photo"}
                    className="group/swap flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-black/35 text-white/85 backdrop-blur-sm transition hover:bg-black/60 hover:text-white active:scale-95"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover/swap:rotate-180 motion-reduce:transition-none" />
                  </button>
                )}
                {onEditFraming && (
                  <button
                    type="button"
                    onClick={onEditFraming}
                    aria-label="Adjust photo zoom, flip, and focus"
                    title="Frame, zoom & flip photo"
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-black/35 text-white/85 backdrop-blur-sm transition hover:bg-black/60 hover:text-white active:scale-95"
                  >
                    <Crop className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="reveal-in">
            <h1 className="font-display text-[clamp(2.7rem,5.2vw,5rem)] font-medium leading-[0.95] tracking-[-0.03em] text-balance">{name}</h1>
            <p className="scientific-name mt-3 text-[1.3rem] text-[var(--ink-muted)]">{binomialOf(animal)}</p>
            <p className="mt-5 line-clamp-5 max-w-[36rem] text-[1.02rem] leading-[1.7] text-[var(--ink-secondary)]">{animal.shortDescription}</p>

            {known.length > 0 && (
              <dl className="mt-6 flex flex-wrap gap-x-9 gap-y-3">
                {known.slice(0, 4).map(({ label, icon: Icon, text }) => (
                  <div key={label} className="flex flex-col-reverse">
                    <dt className="flex items-center gap-1.5 text-[0.8rem] text-[var(--ink-muted)]">
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      {label}
                    </dt>
                    <dd className="font-display text-[1.7rem] font-medium leading-tight tabular-nums">{text}</dd>
                  </div>
                ))}
              </dl>
            )}

            <dl className="mt-5 grid max-w-[32rem] grid-cols-[7.4rem_1fr] gap-y-1.5 text-[0.92rem] leading-snug">
              {facts.map(([label, Icon, value]) => (
                <div key={label} className="contents">
                  <dt className="flex items-start gap-2 text-[var(--ink-muted)]">
                    <Icon className="mt-[0.2em] h-3.5 w-3.5 shrink-0" />
                    {label}
                  </dt>
                  <dd className="font-medium">{value}</dd>
                </div>
              ))}
              {habitatConfirmed && (
                <div className="contents">
                  <dt className="flex items-start gap-2 text-[var(--ink-muted)]">
                    <MapPin className="mt-[0.2em] h-3.5 w-3.5 shrink-0" />
                    See it in
                  </dt>
                  <dd>
                    <Link to={`/ecosystems/${habitat.id}`} className="font-semibold text-[var(--accent-primary)] underline-offset-4 hover:underline">
                      {habitat.title}
                    </Link>
                  </dd>
                </div>
              )}
            </dl>

            <div className="mt-6 flex flex-wrap items-center gap-1.5">
              <Link to={`/compare?left=${encodeURIComponent(animal.id)}`} className="primary-button mr-1.5">
                <GitCompare className="h-4 w-4" /> Compare
              </Link>
              <button
                type="button"
                aria-pressed={favorite}
                aria-label="Favorite"
                title={favorite ? "Remove from favorites" : "Add to favorites"}
                className="quiet-button"
                onClick={() => {
                  toggleFavorite(animal.id);
                  toastService.success(favorite ? "Removed from favorites" : "Added to favorites");
                }}
              >
                <Heart className={`h-[1.15rem] w-[1.15rem] ${favorite ? "fill-current text-[var(--accent-primary)]" : ""}`} />
              </button>
              <SaveFolderPopover
                animalId={animal.id}
                animalName={name}
                bookmarked={bookmarked}
                onOpenFolderModal={onAddToFolder}
              />
              <button type="button" aria-label="Add to a folder" title="Add to a folder" className="quiet-button" onClick={onAddToFolder}>
                <FolderPlus className="h-[1.15rem] w-[1.15rem]" />
              </button>
              <button type="button" aria-label="Make a cut-out" title="Make a cut-out (transparent PNG)" className="quiet-button" onClick={onCutOut}>
                <Scissors className="h-[1.15rem] w-[1.15rem]" />
              </button>
              {onEditFraming && (
                <button
                  type="button"
                  aria-label="Frame, zoom & flip main photo"
                  title="Frame, zoom & flip main photo"
                  className="quiet-button"
                  onClick={onEditFraming}
                >
                  <Crop className="h-[1.15rem] w-[1.15rem]" />
                </button>
              )}
              {onSwapImage && (
                <button
                  type="button"
                  aria-label="Swap main image"
                  title={
                    canSwapImage
                      ? swapLabel
                        ? `Swap main image (${swapLabel})`
                        : "Swap main image"
                      : "No other gallery photos available to swap yet"
                  }
                  disabled={!canSwapImage}
                  className="quiet-button disabled:cursor-not-allowed disabled:opacity-40"
                  onClick={onSwapImage}
                >
                  <ArrowLeftRight className="h-[1.15rem] w-[1.15rem]" />
                </button>
              )}
              <Link to={`/ai?species=${encodeURIComponent(name)}`} aria-label="Ask the Naturalist" title="Ask the Naturalist" className="quiet-button">
                <Sparkles className="h-[1.15rem] w-[1.15rem]" />
              </Link>
            </div>
          </div>
        </div>
      </header>

      <div className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-x-6 px-6 text-[#F2F0E6] sm:px-10 lg:px-14" style={{ backgroundColor: scene.ground, "--tab-accent": scene.accent } as React.CSSProperties}>
        {children}
      </div>
      {credit && <p className="px-6 pt-3 text-right text-[0.76rem] text-[var(--ink-muted)] sm:px-10 lg:px-14">Photo: {credit}</p>}
    </>
  );
}
