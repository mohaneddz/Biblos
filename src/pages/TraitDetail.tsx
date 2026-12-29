import { useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { AmbientParticles } from "../components/living/AmbientParticles";
import { FloraBand } from "../components/living/FloraBand";
import { SpecimenBrowser } from "../components/species/SpecimenBrowser";
import type { ParticleKind } from "../data/biomeScenes";
import { assetUrl } from "../services/assetPackLoader";
import type { LocalSearchFilters } from "../types/speciesStore";
import type { FloraKind } from "../utils/flora";

type TraitCategory = "diet" | "status" | "activity";

type Trait = {
  title: string;
  tagline: string;
  art: string;
  sky: string;
  ground: string;
  haze: string;
  flora: FloraKind;
  particles: ParticleKind;
};

const DUSK = { sky: "#4A2F3D", ground: "#1D141B", haze: "#7A4A55" };

const TRAITS: Record<string, Trait> = {
  carnivore: { title: "Carnivore", tagline: "Predators and scavengers, built to find, catch and digest meat.", art: "engraving/feline_skull", sky: "#4B2119", ground: "#25100C", haze: "#7D3A2B", flora: "grass", particles: "sand" },
  herbivore: { title: "Herbivore", tagline: "Grazers and browsers that turn leaves into everything else on the menu.", art: "engraving/leaf_veins", sky: "#24452E", ground: "#11241A", haze: "#4F7F57", flora: "grass", particles: "pollen" },
  omnivore: { title: "Omnivore", tagline: "Generalists that eat what the season offers, plant or animal.", art: "engraving/mammal_skull", sky: "#4A3A1C", ground: "#251D0E", haze: "#87703A", flora: "ferns", particles: "leaves" },
  insectivore: { title: "Insectivore", tagline: "Specialists in small, armoured and very numerous prey.", art: "engraving/beetle", sky: "#3A431E", ground: "#1C210F", haze: "#74803F", flora: "ferns", particles: "fireflies" },
  piscivore: { title: "Piscivore", tagline: "Fish eaters, from diving birds to deep-water hunters.", art: "engraving/fish_skeleton", sky: "#1C4150", ground: "#0D212B", haze: "#3F788C", flora: "seagrass", particles: "bubbles" },
  "filter feeder": { title: "Filter Feeder", tagline: "They strain a living from the water, one mouthful of plankton at a time.", art: "engraving/radiolarian", sky: "#173C5C", ground: "#0A1E32", haze: "#3A739C", flora: "swell", particles: "marineSnow" },
  detritivore: { title: "Detritivore", tagline: "The clean-up crew. They return the dead to the soil.", art: "engraving/mushrooms", sky: "#3D2A1D", ground: "#1E140D", haze: "#7B563B", flora: "ferns", particles: "pollen" },
  autotroph: { title: "Autotroph", tagline: "Plants and algae that build themselves from light, water and air.", art: "engraving/fern", sky: "#1F4A34", ground: "#0F261A", haze: "#4B8A62", flora: "ferns", particles: "pollen" },
  "critically endangered": { title: "Critically Endangered", tagline: "One step from extinct in the wild.", art: "engraving/feather", sky: "#5A1F1C", ground: "#2A0E0D", haze: "#96423A", flora: "grass", particles: "leaves" },
  endangered: { title: "Endangered", tagline: "Facing a very high risk of extinction in the wild.", art: "engraving/bird", sky: "#5E2E20", ground: "#2C150E", haze: "#A3573F", flora: "grass", particles: "leaves" },
  vulnerable: { title: "Vulnerable", tagline: "In decline, and at high risk unless the threats ease.", art: "engraving/butterfly_wing", sky: "#5C4120", ground: "#2B1E0E", haze: "#A57A40", flora: "grass", particles: "pollen" },
  "near threatened": { title: "Near Threatened", tagline: "Not yet at risk, but close to the line.", art: "engraving/dragonfly", sky: "#4D4722", ground: "#242110", haze: "#8F8545", flora: "reeds", particles: "pollen" },
  "least concern": { title: "Least Concern", tagline: "Assessed, widespread, and holding steady for now.", art: "engraving/seed_pod", sky: "#27492F", ground: "#12241A", haze: "#55875E", flora: "grass", particles: "pollen" },
  extinct: { title: "Extinct", tagline: "The last one has died. What is left is bone, stone and memory.", art: "engraving/ammonite", sky: "#3B3429", ground: "#1C1813", haze: "#756850", flora: "crags", particles: "sand" },
  diurnal: { title: "Diurnal", tagline: "Awake with the sun. They live by sight and warmth.", art: "engraving/butterfly_wing", sky: "#C9954A", ground: "#33260F", haze: "#8F6A2C", flora: "grass", particles: "pollen" },
  nocturnal: { title: "Nocturnal", tagline: "They come out after dark, led by ears, noses and very large eyes.", art: "engraving/lizard", sky: "#141C33", ground: "#090D18", haze: "#2C3A5E", flora: "ferns", particles: "fireflies" },
  crepuscular: { title: "Crepuscular", tagline: "Active at dawn and dusk, in the hour between two worlds.", art: "engraving/dragonfly", ...DUSK, flora: "reeds", particles: "fireflies" },
  cathemeral: { title: "Cathemeral", tagline: "Day or night, whenever it suits them.", art: "engraving/mammal_skull", ...DUSK, flora: "grass", particles: "pollen" },
};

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
