import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";
import { assetUrl } from "../../services/assetPackLoader";
import type { Animal, SpeciesVideo } from "../../types/animal";
import { displayNameOf } from "../../utils/lineage";

type ProfileVideosProps = {
  animal: Animal;
  videos: SpeciesVideo[];
  loading: boolean;
  hasKey: boolean;
  onOpen: (url: string) => void;
};

export function ProfileVideos({ animal, videos, loading, hasKey, onOpen }: ProfileVideosProps) {
  const [index, setIndex] = useState(0);
  const video = videos[Math.min(index, videos.length - 1)];
  const name = displayNameOf(animal);
  const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(`${name} ${animal.scientificName} wildlife documentary`)}`;

  if (!video) {
    return (
      <div className="mx-auto flex max-w-[34rem] flex-col items-center py-10 text-center">
        <img src={assetUrl("engraving/dragonfly")} alt="" className="engraving-ink h-40" />
        <h2 className="section-heading mt-6">{loading ? "Looking for footage" : hasKey ? "No footage found" : "Footage needs a key"}</h2>
        <p className="mt-3 text-[0.96rem] leading-relaxed text-[var(--ink-secondary)]">
          {loading
            ? `Searching YouTube for documentaries about ${name}.`
            : hasKey
              ? "YouTube returned nothing that fits. A search in your browser may do better."
              : "To play documentaries here, add a free YouTube Data API key in Settings. You can also search YouTube in your browser."}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {!hasKey && (
            <Link to="/settings" className="primary-button">
              Open Settings
            </Link>
          )}
          <button type="button" onClick={() => onOpen(searchUrl)} className="ghost-button">
            Search YouTube <ArrowUpRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  const step = (by: number) => setIndex((current) => (current + by + videos.length) % videos.length);

  return (
    <div className="grid items-start gap-x-10 gap-y-8 xl:grid-cols-[minmax(0,1fr)_21rem]">
      <div>
        <div className="aspect-video w-full overflow-hidden bg-[#0b100d]">
          <iframe
            key={video.youtubeId}
            src={`https://www.youtube.com/embed/${video.youtubeId}`}
            title={video.title}
            className="h-full w-full"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        </div>
        <div className="mt-4 flex items-start justify-between gap-6">
          <div>
            <h2 className="font-display text-[1.5rem] font-medium leading-snug">{video.title}</h2>
            <p className="mt-1 text-[0.88rem] text-[var(--ink-muted)]">{[video.channelName, video.duration].filter(Boolean).join(", ")}</p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {videos.length > 1 && (
              <>
                <button type="button" className="quiet-button" aria-label="Previous video" onClick={() => step(-1)}>
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button type="button" className="quiet-button" aria-label="Next video" onClick={() => step(1)}>
                  <ChevronRight className="h-5 w-5" />
                </button>
              </>
            )}
            <button type="button" className="ghost-button" onClick={() => onOpen(`https://www.youtube.com/watch?v=${video.youtubeId}`)}>
              YouTube <ArrowUpRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
      {videos.length > 1 && (
        <ul className="grid gap-4 xl:max-h-[36rem] xl:overflow-y-auto">
          {videos.map((entry, i) => (
            <li key={entry.youtubeId}>
              <button type="button" aria-pressed={i === index} onClick={() => setIndex(i)} className="group flex w-full cursor-pointer items-center gap-3.5 text-left">
                <img
                  src={`https://i.ytimg.com/vi/${entry.youtubeId}/mqdefault.jpg`}
                  alt=""
                  loading="lazy"
                  className="h-16 w-28 shrink-0 object-cover"
                  style={{ clipPath: "var(--shape-open)" }}
                />
                <span className="min-w-0">
                  <span className={`line-clamp-2 text-[0.9rem] font-semibold leading-snug group-hover:text-[var(--accent-primary)] ${i === index ? "text-[var(--accent-primary)]" : ""}`}>
                    {entry.title}
                  </span>
                  <span className="mt-0.5 block truncate text-[0.8rem] text-[var(--ink-muted)]">{entry.channelName || entry.type}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
