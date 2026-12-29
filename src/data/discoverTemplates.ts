export type HeroOrnamentLayer = {
  id: string;
  assetId: string;
  layer: "mid" | "fore";
  className: string;
  parallaxDepth: number;
};

export type OrganicHeroTemplate = {
  id: string;
  titleLine1: string;
  titleLine2: string;
  subtitle: string;
  ctaLabel: string;
  ctaRoute: string;
  clipPathD: string;
  backdropAssetId: string;
  backdropClass: string;
  vignetteCss: string;
  foregroundAssetId: string;
  foregroundAlt: string;
  foregroundClass: string;
  foregroundShadow: string;
  specimenParallax: number;
  typographySide: "right" | "left";
  ornaments: HeroOrnamentLayer[];
  credit: string;
};

export type LivingCabinetSpecimen = {
  id: string;
  assetId: string;
  title: string;
  isBinomial?: boolean;
  taxonLabel: string;
  contextNote: string;
  isExtinct?: boolean;
  route: string;
};

export type EngravingAnnotation = {
  label: string;
  /** Target dot [x%, y%] on the engraving plate for accurate anatomical leader lines */
  targetX: number;
  targetY: number;
};

export type PhenomenonFeatureTemplate = {
  id: string;
  titleLine1: string;
  titleLine2: string;
  description: string;
  ctaLabel: string;
  ctaRoute: string;
  layout: "left-sweep" | "right-sweep";
  outerClipPathD: string;
  seamClipPathD: string;
  macroTextureAssetId: string;
  macroTextureUrl?: string;
  habitatBackdropAssetId: string;
  habitatBackdropUrl?: string;
  foregroundSpecimenAssetId: string;
  /** Pixel-aligned popout matching habitatBackdropUrl 1:1 (eliminates floating-sticker seam). */
  alignedPopoutUrl?: string;
  foregroundClass?: string;
  foregroundAlt: string;
  engravingAssetId: string;
  engravingCaption: string;
  annotations: [EngravingAnnotation, EngravingAnnotation, EngravingAnnotation];
  photoCredit?: string;
};

export type PlanetHabitatBranch = {
  id: string;
  title: string;
  subtitle: string;
  coordinates: string;
  assetId: string;
  to: string;
  focusLat: number;
  focusLon: number;
  regionLabel: string;
  accentHex: string;
};

/**
 * Dynamic, art-directed Organic Hero composition configurations.
 * Each template specifies its own organic mask, lighting vignette, specimen placement,
 * multi-depth vegetation/ornament layers, and parallax factors.
 */
export const ORGANIC_HERO_TEMPLATES: OrganicHeroTemplate[] = [
  {
    id: "kingfisher-canopy",
    titleLine1: "Discover",
    titleLine2: "the living world",
    subtitle:
      "A living field guide to Earth's extraordinary diversity, from the smallest cells to the mightiest forests.",
    ctaLabel: "Explore life",
    ctaRoute: "/species",
    clipPathD:
      "M 0,0.46 C 0.07,0.20 0.21,0.03 0.39,0.01 C 0.56,0 0.78,0 1,0 L 1,0.89 C 0.88,0.84 0.74,0.97 0.58,0.94 C 0.43,0.91 0.30,0.82 0.16,0.87 C 0.07,0.90 0.02,0.94 0,0.97 Z",
    backdropAssetId: "hero/botanical_canopy",
    backdropClass: "-scale-x-100 scale-[1.06] object-center",
    vignetteCss:
      "radial-gradient(ellipse at 67% 46%, rgba(10, 22, 15, 0.80) 0%, rgba(14, 26, 18, 0.52) 52%, rgba(10, 18, 13, 0.22) 100%)",
    foregroundAssetId: "feature/kingfisher",
    foregroundAlt: "Kingfisher specimen soaring across botanical canopy curve",
    foregroundClass: "left-[6%] lg:left-[8.5%] top-[2%] h-[92%] max-h-[32rem] w-auto -rotate-1",
    foregroundShadow: "drop-shadow(0 26px 34px rgba(10, 22, 16, 0.46))",
    specimenParallax: 14,
    typographySide: "right",
    ornaments: [
      {
        id: "kf-mid-fern-left",
        assetId: "botanical/fern",
        layer: "mid",
        className: "hidden lg:block -left-8 bottom-2 w-56 rotate-[22deg] opacity-60",
        parallaxDepth: 6,
      },
      {
        id: "kf-fore-olive-tl",
        assetId: "botanical/olive",
        layer: "fore",
        className: "hidden sm:block -left-12 -top-10 w-44 md:w-52 lg:w-60 rotate-[142deg] opacity-95",
        parallaxDepth: 20,
      },
      {
        id: "kf-fore-heliconia-tl",
        assetId: "botanical/heliconia",
        layer: "fore",
        className: "hidden md:block -left-4 top-10 w-24 lg:w-28 rotate-[152deg] opacity-95",
        parallaxDepth: 24,
      },
      {
        id: "kf-fore-fern-tr",
        assetId: "overlay/fern_frond",
        layer: "fore",
        className: "hidden md:block -right-14 -top-12 w-72 lg:w-96 rotate-[162deg] opacity-95",
        parallaxDepth: 18,
      },
      {
        id: "kf-fore-heliconia-tr",
        assetId: "botanical/heliconia",
        layer: "fore",
        className: "hidden md:block -right-6 -top-6 w-48 lg:w-60 -rotate-[138deg] opacity-95",
        parallaxDepth: 24,
      },
      {
        id: "kf-bridge-fern-br",
        assetId: "overlay/fern_frond",
        layer: "fore",
        className: "hidden lg:block -right-14 -bottom-11 w-72 -scale-x-100 -rotate-[16deg] opacity-90",
        parallaxDepth: 16,
      },
    ],
    credit: "Editorial composition · Living Systems Atlas",
  },
  {
    id: "beetle-architecture",
    titleLine1: "Life,",
    titleLine2: "in every form",
    subtitle:
      "Explore iridescent armor, microscopic symmetries, and evolutionary blueprints across Earth's realms.",
    ctaLabel: "Climb the Tree of Life",
    ctaRoute: "/tree",
    clipPathD:
      "M 0,0.40 C 0.08,0.16 0.24,0.03 0.44,0.01 C 0.64,0 0.82,0.01 1,0 L 1,0.92 C 0.85,0.86 0.70,0.98 0.54,0.94 C 0.37,0.90 0.22,0.83 0.09,0.89 C 0.04,0.91 0.01,0.94 0,0.96 Z",
    backdropAssetId: "habitat/rainforest",
    backdropClass: "scale-[1.06] object-center brightness-[0.88]",
    vignetteCss:
      "radial-gradient(ellipse at 68% 48%, rgba(12, 24, 15, 0.82) 0%, rgba(15, 28, 18, 0.54) 54%, rgba(12, 20, 14, 0.24) 100%)",
    foregroundAssetId: "feature/beetle",
    foregroundAlt: "Iridescent jewel beetle specimen cutout",
    foregroundClass: "left-[2.5%] lg:left-[4%] top-[14%] w-[40%] max-w-[31rem] h-auto rotate-2",
    foregroundShadow: "drop-shadow(0 28px 34px rgba(10, 24, 14, 0.50))",
    specimenParallax: 15,
    typographySide: "right",
    ornaments: [
      {
        id: "bt-mid-euc",
        assetId: "botanical/eucalyptus",
        layer: "mid",
        className: "hidden lg:block left-[2%] bottom-0 w-52 rotate-[18deg] opacity-55",
        parallaxDepth: 7,
      },
      {
        id: "bt-fore-olive-tl",
        assetId: "botanical/olive",
        layer: "fore",
        className: "hidden sm:block -left-10 -top-10 w-44 lg:w-56 rotate-[138deg] opacity-92",
        parallaxDepth: 20,
      },
      {
        id: "bt-fore-fern-tr",
        assetId: "overlay/fern_frond",
        layer: "fore",
        className: "hidden md:block -right-12 -top-10 w-72 lg:w-88 rotate-[160deg] opacity-92",
        parallaxDepth: 22,
      },
      {
        id: "bt-fore-euc-tr",
        assetId: "botanical/eucalyptus",
        layer: "fore",
        className: "hidden lg:block -right-8 top-24 w-48 -rotate-[128deg] opacity-88",
        parallaxDepth: 18,
      },
      {
        id: "bt-bridge-fern-br",
        assetId: "overlay/fern_frond",
        layer: "fore",
        className: "hidden lg:block -right-14 -bottom-10 w-68 -scale-x-100 -rotate-[14deg] opacity-85",
        parallaxDepth: 15,
      },
    ],
    credit: "Editorial composition · Macro Form Series",
  },
  {
    id: "octopus-abyss",
    titleLine1: "Beneath",
    titleLine2: "the living sea",
    subtitle:
      "From sunlit coral gardens to aphotic hydrothermal vents, trace marine intelligence and adaptation.",
    ctaLabel: "Go to the deep sea",
    ctaRoute: "/species?realm=DeepSea",
    clipPathD:
      "M 0,0.44 C 0.08,0.20 0.22,0.04 0.41,0.01 C 0.60,0 0.80,0.02 1,0 L 1,0.90 C 0.86,0.96 0.72,0.85 0.56,0.93 C 0.40,0.98 0.24,0.85 0.10,0.90 C 0.04,0.92 0.01,0.94 0,0.96 Z",
    backdropAssetId: "hero/deep_ocean",
    backdropClass: "scale-[1.05] object-center",
    vignetteCss:
      "radial-gradient(ellipse at 66% 48%, rgba(8, 22, 32, 0.82) 0%, rgba(10, 26, 36, 0.54) 52%, rgba(8, 18, 26, 0.26) 100%)",
    foregroundAssetId: "feature/octopus",
    foregroundAlt: "Octopus specimen extending across deep ocean arch",
    foregroundClass: "left-[5.5%] lg:left-[8%] top-[5%] h-[88%] max-h-[30rem] w-auto",
    foregroundShadow: "drop-shadow(0 28px 38px rgba(6, 18, 28, 0.56))",
    specimenParallax: 14,
    typographySide: "right",
    ornaments: [
      {
        id: "oc-fore-coral-tl",
        assetId: "engraving/coral",
        layer: "fore",
        className: "hidden sm:block -left-8 -top-6 w-40 lg:w-48 rotate-[145deg] opacity-65 invert",
        parallaxDepth: 18,
      },
      {
        id: "oc-fore-lichen-tr",
        assetId: "botanical/lichen",
        layer: "fore",
        className: "hidden md:block -right-8 -top-8 w-56 lg:w-64 -rotate-[130deg] opacity-80",
        parallaxDepth: 20,
      },
    ],
    credit: "Editorial composition · Abyssal Atlas",
  },
];

/**
 * Curated transparent specimens displayed directly on the warm ivory canvas
 * in The Living Cabinet (dynamically enriched with live local counts & cutouts).
 */
export const LIVING_CABINET_SPECIMENS: LivingCabinetSpecimen[] = [
  {
    id: "nautilus",
    assetId: "specimen/nautilus",
    title: "Nautilus",
    isBinomial: false,
    taxonLabel: "Mollusca",
    contextNote: "Chambered pelagic cephalopod · Indo-Pacific reefs",
    route: "/life-class/mollusca",
  },
  {
    id: "amanita",
    assetId: "specimen/mushroom",
    title: "Amanita muscaria",
    isBinomial: true,
    taxonLabel: "Fungi",
    contextNote: "Mycorrhizal woodland agaric · Boreal forests",
    route: "/species?realm=Fungi",
  },
  {
    id: "jewel-beetle",
    assetId: "specimen/jewel_beetle",
    title: "Chrysochroa fulgidissima",
    isBinomial: true,
    taxonLabel: "Arthropoda",
    contextNote: "Structural photonic iridescence · East Asia",
    route: "/life-class/insecta",
  },
  {
    id: "ginkgo",
    assetId: "botanical/ginkgo",
    title: "Ginkgo biloba",
    isBinomial: true,
    taxonLabel: "Plantae",
    contextNote: "270-million-year living gymnosperm lineage",
    route: "/species?realm=Plants",
  },
  {
    id: "tree-frog",
    assetId: "specimen/tree_frog",
    title: "Agalychnis callidryas",
    isBinomial: true,
    taxonLabel: "Chordata",
    contextNote: "Nocturnal arboreal amphibian · Neotropics",
    route: "/life-class/amphibia",
  },
  {
    id: "ammonite",
    assetId: "specimen/ammonite",
    title: "Ammonites (fossil)",
    isBinomial: false,
    taxonLabel: "Ammonoidea",
    contextNote: "Extinct Mesozoic coiled cephalopod · 400–66 Ma",
    isExtinct: true,
    route: "/explorer?mode=deeptime",
  },
  {
    id: "coelacanth",
    assetId: "specimen/coelacanth",
    title: "Latimeria chalumnae",
    isBinomial: true,
    taxonLabel: "Sarcopterygii",
    contextNote: "Deep-reef lobe-finned fish · Western Indian Ocean",
    route: "/species?realm=DeepSea",
  },
  {
    id: "monarch",
    assetId: "specimen/butterfly",
    title: "Danaus plexippus",
    isBinomial: true,
    taxonLabel: "Lepidoptera",
    contextNote: "Multi-generational 4,000 km continental migrant",
    route: "/life-class/insecta",
  },
  {
    id: "trilobite",
    assetId: "specimen/trilobite",
    title: "Trilobita (fossil)",
    isBinomial: false,
    taxonLabel: "Arthropoda",
    contextNote: "Calcite-eyed Paleozoic marine arthropod",
    isExtinct: true,
    route: "/explorer?mode=deeptime",
  },
  {
    id: "sea-star",
    assetId: "specimen/sea_star",
    title: "Asteroidea",
    isBinomial: false,
    taxonLabel: "Echinodermata",
    contextNote: "Pentamerous marine predator · Regenerative arms",
    route: "/species?realm=DeepSea",
  },
  {
    id: "radiolarian",
    assetId: "specimen/radiolarian",
    title: "Radiolaria",
    isBinomial: false,
    taxonLabel: "Microcosmos",
    contextNote: "Intricate opal-silica marine plankton skeleton",
    route: "/species?realm=Microcosmos",
  },
  {
    id: "salamander",
    assetId: "specimen/fire_salamander",
    title: "Salamandra salamandra",
    isBinomial: true,
    taxonLabel: "Amphibia",
    contextNote: "Aposematic woodland amphibian · Europe",
    route: "/life-class/amphibia",
  },
];

/**
 * Branching taxonomy navigation strip directly below The Living Cabinet.
 */
export const CABINET_TAXONOMY_BRANCHES = [
  { id: "bacteria", label: "Bacteria", rank: "Domain", to: "/life-class/bacteria" },
  { id: "archaea", label: "Archaea", rank: "Domain", to: "/life-class/archaea" },
  { id: "protists", label: "Protists", rank: "Clade", to: "/life-class/protists" },
  { id: "fungi", label: "Fungi", rank: "Kingdom", to: "/life-class/fungi" },
  { id: "plantae", label: "Plants", rank: "Kingdom", to: "/life-class/plantae" },
  { id: "metazoa", label: "Animals", rank: "Kingdom", to: "/life-class/metazoa" },
] as const;

/**
 * Dynamic Biological Phenomenon layered editorial compositions
 * with subject-matched organic masks, authentic macro textures, layouts,
 * and organism-accurate anatomical annotations.
 */
export const PHENOMENON_TEMPLATES: PhenomenonFeatureTemplate[] = [
  {
    id: "camouflage",
    titleLine1: "The art of",
    titleLine2: "camouflage",
    description:
      "How life hides in plain sight: from shifting chromatophores and dermal crystals to remarkable mimicry across canopy and reef.",
    ctaLabel: "Meet the reptiles",
    ctaRoute: "/life-class/reptilia",
    layout: "left-sweep",
    outerClipPathD:
      "M 0,0.07 C 0.16,0 0.30,0.06 0.46,0.025 C 0.62,-0.005 0.74,0.01 0.84,0.05 C 0.73,0.19 0.69,0.37 0.75,0.57 C 0.80,0.72 0.90,0.80 0.93,0.88 C 0.86,1.0 0.70,0.94 0.55,0.965 C 0.38,0.995 0.20,0.93 0,0.985 Z",
    seamClipPathD:
      "M 0,0 L 0.56,0 C 0.42,0.23 0.28,0.47 0.17,0.74 C 0.11,0.88 0.08,0.95 0.06,1 L 0,1 Z",
    macroTextureAssetId: "texture/chameleon",
    macroTextureUrl: "/asset-pack/feature/chameleon_scales_macro_real.webp",
    habitatBackdropAssetId: "habitat/rainforest",
    habitatBackdropUrl: "/asset-pack/feature/chameleon_scene_real.webp?v=2",
    foregroundSpecimenAssetId: "specimen/chameleon",
    alignedPopoutUrl: "/asset-pack/feature/chameleon_popout_aligned.webp?v=2",
    foregroundAlt: "Panther chameleon (Furcifer pardalis) perched on branch crossing granular scale macro study",
    engravingAssetId: "engraving/lizard",
    engravingCaption: "Squamata morphological study (illustrative)",
    annotations: [
      { label: "granular dermal scales", targetX: 52, targetY: 44 },
      { label: "turreted independent eye", targetX: 74, targetY: 22 },
      { label: "zygodactyl grasping grip", targetX: 60, targetY: 74 },
    ],
    photoCredit: "Furcifer pardalis photography · Piotr Lukasik (CC-BY) & iNaturalist CC0",
  },
  {
    id: "structural-color",
    titleLine1: "Light woven",
    titleLine2: "into wing & shell",
    description:
      "Microscopic photonic scales and chitin layers bend wavelengths without pigment, painting beetles and butterflies in living iridescence.",
    ctaLabel: "Meet the arthropods",
    ctaRoute: "/life-class/arthropoda",
    layout: "right-sweep",
    outerClipPathD:
      "M 0.16,0.05 C 0.28,0 0.44,0.05 0.60,0.025 C 0.76,0 0.88,0.06 1,0.03 L 1,0.975 C 0.84,0.93 0.70,1.0 0.52,0.97 C 0.36,0.94 0.18,1.0 0.07,0.88 C 0.11,0.80 0.19,0.73 0.24,0.56 C 0.30,0.36 0.27,0.19 0.16,0.05 Z",
    seamClipPathD:
      "M 0.44,0 L 1,0 L 1,1 L 0.93,1 C 0.91,0.94 0.87,0.86 0.81,0.72 C 0.70,0.46 0.56,0.22 0.44,0 Z",
    macroTextureAssetId: "texture/moth_scales",
    habitatBackdropAssetId: "habitat/temperate_forest",
    foregroundSpecimenAssetId: "specimen/butterfly",
    foregroundClass: "left-[20%] sm:left-[24%] bottom-[12%] w-[54%] max-w-[26rem] -rotate-6",
    foregroundAlt: "Butterfly specimen over wing-scale photonic macro texture",
    engravingAssetId: "engraving/butterfly_wing",
    engravingCaption: "Lepidoptera wing venation study (illustrative)",
    annotations: [
      { label: "photonic wing scales", targetX: 68, targetY: 28 },
      { label: "chitin nanolamellae", targetX: 54, targetY: 52 },
      { label: "radial venation ribs", targetX: 46, targetY: 74 },
    ],
    photoCredit: "Editorial plate · Structural Coloration Series",
  },
  {
    id: "cephalopod-intelligence",
    titleLine1: "Minds of",
    titleLine2: "the living ocean",
    description:
      "Distributed nervous systems, skin papillae, and instantaneous pigment arrays make cephalopods masters of problem-solving and disguise.",
    ctaLabel: "Meet the cephalopods",
    ctaRoute: "/life-class/cephalopoda",
    layout: "left-sweep",
    outerClipPathD:
      "M 0,0.03 C 0.18,0.08 0.34,0 0.52,0.03 C 0.66,0.05 0.76,0 0.85,0.05 C 0.74,0.20 0.70,0.38 0.76,0.58 C 0.81,0.73 0.90,0.80 0.92,0.88 C 0.84,1.0 0.66,0.93 0.50,0.97 C 0.32,1.0 0.16,0.94 0,0.975 Z",
    seamClipPathD:
      "M 0,0 L 0.54,0 C 0.41,0.24 0.27,0.48 0.16,0.74 C 0.11,0.87 0.07,0.95 0.05,1 L 0,1 Z",
    macroTextureAssetId: "texture/coral_polyps",
    habitatBackdropAssetId: "habitat/coral_reef",
    foregroundSpecimenAssetId: "specimen/octopus",
    foregroundClass: "left-[22%] sm:left-[25%] bottom-[6%] w-[56%] max-w-[27rem]",
    foregroundAlt: "Octopus specimen over coral polyp texture and reef backdrop",
    engravingAssetId: "engraving/tentacle",
    engravingCaption: "Cephalopoda arm & sucker study (illustrative)",
    annotations: [
      { label: "chromatophore arrays", targetX: 58, targetY: 26 },
      { label: "chemosensory suckers", targetX: 66, targetY: 54 },
      { label: "muscular hydrostat", targetX: 44, targetY: 78 },
    ],
    photoCredit: "Editorial plate · Marine Neurobiology Series",
  },
];

export const PLANET_HABITAT_BRANCHES: PlanetHabitatBranch[] = [
  {
    id: "tropical-rainforest",
    title: "Forests",
    subtitle: "Towering life, boundless diversity.",
    coordinates: "3°S · 60°W",
    assetId: "habitat/rainforest",
    to: "/ecosystems/tropical-rainforest",
    focusLat: -4,
    focusLon: -62,
    regionLabel: "Amazon Basin",
    accentHex: "#5B9A68",
  },
  {
    id: "desert",
    title: "Deserts",
    subtitle: "Life in the extreme.",
    coordinates: "23°N · 13°E",
    assetId: "habitat/desert",
    to: "/ecosystems/desert",
    focusLat: 23,
    focusLon: 13,
    regionLabel: "Sahara & Sahel",
    accentHex: "#CB5A42",
  },
  {
    id: "coral-reef",
    title: "Oceans",
    subtitle: "The planet's largest habitat.",
    coordinates: "8°S · 132°E",
    assetId: "habitat/coral_reef",
    to: "/ecosystems/coral-reef",
    focusLat: -8,
    focusLon: 132,
    regionLabel: "Coral Triangle",
    accentHex: "#4AA4C8",
  },
];
