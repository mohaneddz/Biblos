import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Compass } from "lucide-react";
import { getFeaturedEcosystemSpecies, type Ecosystem } from "../data/ecosystems";
import { useWikipediaSummaries } from "../services/wikipedia";

const FALLBACK_IMAGES: Record<string, string> = {
  "tropical-rainforest": "/images/home/ecosystem-tropical-rainforest.jpg",
  "coral-reef": "/images/home/ecosystem-coral-reef.jpg",
  "african-savanna": "/images/home/ecosystem-african-savanna.jpg",
  tundra: "/images/home/ecosystem-arctic-tundra.jpg",
  "open-ocean": "/images/home/species-blue-whale.jpg",
  "deep-ocean": "/images/home/species-giant-pacific-octopus.jpg",
};

export function EcosystemCard({ ecosystem }: { ecosystem: Ecosystem }) {
  const navigate = useNavigate();
  const featured = getFeaturedEcosystemSpecies(ecosystem);
  const summaries = useWikipediaSummaries([ecosystem.articleTitle]);
  const image =
    summaries[ecosystem.articleTitle]?.thumbnailUrl ||
    FALLBACK_IMAGES[ecosystem.id] ||
    "/images/home/ecosystem-tropical-rainforest.jpg";

  return (
    <Link
      to={`/ecosystems/${ecosystem.id}`}
      className="group flex h-full flex-col overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] transition hover:border-[var(--accent-primary)] hover:shadow-[var(--shadow-panel)]"
    >
      <div className="relative h-44 overflow-hidden bg-[#101814]">
        <img
          src={image}
          alt={ecosystem.title}
          loading="lazy"
          className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0D1410]/90 via-[#0D1410]/25 to-transparent" />

        <div className="absolute left-3 top-3 rounded-full bg-[#101814]/75 px-2.5 py-0.5 text-[0.68rem] font-semibold text-[#E6E3D6] backdrop-blur-sm">
          {ecosystem.region}
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            navigate(`/explorer?continent=${encodeURIComponent(ecosystem.continents[0] ?? "Africa")}`);
          }}
          title="Open region in Explorer"
          aria-label={`Open ${ecosystem.title} region in Explorer`}
          className="absolute right-3 top-3 flex h-7 w-7 items-center justify-center rounded-full bg-[#101814]/75 text-[#E6E3D6] backdrop-blur-sm hover:bg-[#CB5A42] hover:text-white transition cursor-pointer"
        >
          <Compass className="h-3.5 w-3.5" />
        </button>

        <div className="absolute bottom-3 left-3.5 right-3.5">
          <h3 className="text-xl font-extrabold leading-tight text-white">{ecosystem.title}</h3>
          <p className="mt-1 line-clamp-1 text-xs text-[#E6E3D6]/85">{ecosystem.subtitle}</p>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-3 p-4">
        <p className="line-clamp-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
          {ecosystem.description}
        </p>

        <div className="mt-auto flex items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-2.5 text-xs">
          <span className="truncate text-[var(--ink-muted)]">
            {featured.length > 0
              ? featured.map((a) => a.commonName).slice(0, 3).join(", ")
              : ecosystem.atlasLabel}
          </span>
          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)] transition-transform group-hover:translate-x-0.5" />
        </div>
      </div>
    </Link>
  );
}
