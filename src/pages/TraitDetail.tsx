import { useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { AmbientParticles } from "../components/living/AmbientParticles";
import { FloraBand } from "../components/living/FloraBand";
import { SpecimenBrowser } from "../components/species/SpecimenBrowser";
import { TRAITS, type Trait, type TraitCategory } from "../data/traits";
import { assetUrl } from "../services/assetPackLoader";
import type { LocalSearchFilters } from "../types/speciesStore";

const FILTER_KEY = { diet: "diet", status: "conservationStatus", activity: "activityPattern" } as const;

/** Diet names used here that the index stores differently. */
const INDEX_NAME: Record<string, string> = { Autotroph: "Photosynthetic", Detritivore: "Saprotrophic" };

export default function TraitDetail({ traitCategory = "diet" }: { traitCategory?: TraitCategory }) {
  const { value = "" } = useParams();
  const key = decodeURIComponent(value).toLowerCase().replace(/-/g, " ").trim();
  const trait: Trait = TRAITS[key] ?? { ...TRAITS.omnivore, title: key.replace(/\b\w/g, (letter) => letter.toUpperCase()), tagline: "Every species on record with this trait." };
  const scope = useMemo<LocalSearchFilters>(
    () => ({ realm: "All", [FILTER_KEY[traitCategory]]: INDEX_NAME[trait.title] ?? trait.title }),
    [traitCategory, trait.title],
  );

  return (
    <article key={key}>
      <header className="relative isolate overflow-clip text-[#F5F0E3]" style={{ background: `linear-gradient(to bottom, ${trait.sky}, color-mix(in srgb, ${trait.sky} 55%, ${trait.ground}))` }}>
        <AmbientParticles kind={trait.particles} className="absolute inset-0 -z-10" />
        <div className="absolute inset-0 -z-10">
          <FloraBand kind={trait.flora} seed={key.length * 11} ground={trait.ground} haze={trait.haze} className="h-40" stature={0.8} />
        </div>
        <div className="relative flex min-h-[clamp(21rem,48vh,29rem)] items-center justify-between gap-10 px-6 pb-24 pt-8 sm:px-10 lg:px-14">
          <div className="reveal-in">
            <Link to="/explorer?mode=traits" className="mb-6 inline-flex items-center gap-1.5 text-[0.88rem] text-[#F5F0E3]/80 hover:text-white">
              <ArrowLeft className="h-4 w-4" /> All traits
            </Link>
            <h1 className="font-display text-[clamp(3rem,6.4vw,6.2rem)] font-medium leading-[0.94] tracking-[-0.035em] text-balance">{trait.title}</h1>
            <p className="mt-5 max-w-[32rem] font-display text-[1.25rem] leading-[1.5] text-[#F5F0E3]/88">{trait.tagline}</p>
          </div>
          <img src={assetUrl(trait.art)} alt="" className="trait-engraving hidden h-[clamp(13rem,36vh,21rem)] shrink-0 md:block" />
        </div>
      </header>
      <SpecimenBrowser scope={scope} ground={trait.ground} noun={`${trait.title.toLowerCase()} species`} />
    </article>
  );
}
