export type OrganicHeroTemplate = {
  id: string;
  eyebrow: string;
  titleLine1: string;
  titleLine2: string;
  subtitle: string;
  ctaLabel: string;
  ctaRoute: string;
  backdropAssetId: string;
  backdropClass?: string;
  foregroundAssetId: string;
  foregroundAlt: string;
  foregroundClass: string;
  leftBotanicalAssetId: string;
  leftAccentAssetId?: string;
  rightBotanicalAssetId: string;
  rightAccentAssetId?: string;
  credit: string;
};

export type LivingCabinetSpecimen = {
  id: string;
  assetId: string;
  title: string;
  taxonLabel: string;
  isExtinct?: boolean;
  route: string;
};

export type PhenomenonFeatureTemplate = {
  id: string;
  eyebrow: string;
  titleLine1: string;
  titleLine2: string;
  description: string;
  ctaLabel: string;
  ctaRoute: string;
  macroTextureAssetId: string;
  macroTextureUrl?: string;
  habitatBackdropAssetId: string;
  habitatBackdropUrl?: string;
  foregroundSpecimenAssetId: string;
  /** When set, renders a pixel-aligned popout over habitatBackdropUrl at identical inset-0 object-cover bounds (zero floating-sticker seam). */
  alignedPopoutUrl?: string;
  foregroundAlt: string;
  engravingAssetId: string;
  engravingCaption: string;
  annotations: [string, string, string];
  photoCredit?: string;
};

/**
 * Dynamic, semantically matched Organic Hero templates using Asset Pack v2.
 * Each combines a curved natural habitat backdrop, an overflowing foreground
 * transparent specimen cutout, and edge-framing botanical assets.
 */
export const ORGANIC_HERO_TEMPLATES: OrganicHeroTemplate[] = [
  {
    id: "kingfisher-canopy",
    eyebrow: "THE DIVERSITY OF LIFE",
    titleLine1: "Discover",
    titleLine2: "the living world",
    subtitle: "A living field guide to Earth's extraordinary diversity — from the smallest cells to the mightiest forests.",
    ctaLabel: "Explore Life",
    ctaRoute: "/species",
    backdropAssetId: "hero/botanical_canopy",
    backdropClass: "-scale-x-100 scale-[1.04]",
    foregroundAssetId: "feature/kingfisher",
    foregroundAlt: "Kingfisher specimen illustration soaring across botanical canopy curve",
    foregroundClass: "left-[7%] lg:left-[10%] top-[4%] h-[88%] max-h-[30rem] w-auto -rotate-1",
    leftBotanicalAssetId: "botanical/olive",
    leftAccentAssetId: "botanical/heliconia",
    rightBotanicalAssetId: "overlay/fern_frond",
    rightAccentAssetId: "botanical/heliconia",
    credit: "Editorial composition · Living Systems Atlas",
  },
  {
    id: "beetle-architecture",
    eyebrow: "ARCHITECTURE OF FORM",
    titleLine1: "Life,",
    titleLine2: "in every form",
    subtitle: "Explore iridescent armor, microscopic symmetries, and evolutionary blueprints across Earth's realms.",
    ctaLabel: "Explore Tree of Life",
    ctaRoute: "/tree",
    backdropAssetId: "habitat/rainforest",
    backdropClass: "scale-[1.03]",
    foregroundAssetId: "feature/beetle",
    foregroundAlt: "Iridescent jewel beetle specimen cutout",
    foregroundClass: "left-[7%] lg:left-[9%] top-[10%] h-[78%] max-h-[26rem] w-auto rotate-2",
    leftBotanicalAssetId: "botanical/olive",
    rightBotanicalAssetId: "overlay/fern_frond",
    rightAccentAssetId: "botanical/eucalyptus",
    credit: "Editorial composition · Macro Form Series",
  },
  {
    id: "octopus-abyss",
    eyebrow: "OCEANS & DEPTHS",
    titleLine1: "Beneath",
    titleLine2: "the living sea",
    subtitle: "From sunlit coral gardens to aphotic hydrothermal vents, trace marine intelligence and adaptation.",
    ctaLabel: "Explore Deep Sea",
    ctaRoute: "/species?realm=DeepSea",
    backdropAssetId: "hero/deep_ocean",
    backdropClass: "scale-[1.03]",
    foregroundAssetId: "feature/octopus",
    foregroundAlt: "Octopus specimen cutout extending over deep ocean curve",
    foregroundClass: "left-[6%] lg:left-[9%] top-[8%] h-[84%] max-h-[28rem] w-auto",
    leftBotanicalAssetId: "engraving/coral",
    rightBotanicalAssetId: "botanical/lichen",
    credit: "Editorial composition · Abyssal Atlas",
  },
];

/**
 * Borderless transparent specimens displayed directly on the warm ivory canvas
 * in The Living Cabinet (horizontal browsable gallery).
 */
export const LIVING_CABINET_SPECIMENS: LivingCabinetSpecimen[] = [
  {
    id: "nautilus",
    assetId: "specimen/nautilus",
    title: "Nautilus",
    taxonLabel: "Mollusca",
    route: "/life-class/mollusca",
  },
  {
    id: "amanita",
    assetId: "specimen/mushroom",
    title: "Amanita muscaria",
    taxonLabel: "Fungi",
    route: "/species?realm=Fungi",
  },
  {
    id: "jewel-beetle",
    assetId: "specimen/jewel_beetle",
    title: "Chrysochroa fulgidissima",
    taxonLabel: "Arthropoda",
    route: "/life-class/insecta",
  },
  {
    id: "ginkgo",
    assetId: "botanical/ginkgo",
    title: "Ginkgo biloba",
    taxonLabel: "Plantae",
    route: "/species?realm=Plants",
  },
  {
    id: "tree-frog",
    assetId: "specimen/tree_frog",
    title: "Agalychnis callidryas",
    taxonLabel: "Chordata",
    route: "/life-class/amphibia",
  },
  {
    id: "ammonite",
    assetId: "specimen/ammonite",
    title: "Ammonites (fossil)",
    taxonLabel: "Ammonoidea",
    isExtinct: true,
    route: "/explorer?mode=deeptime",
  },
  {
    id: "coelacanth",
    assetId: "specimen/coelacanth",
    title: "Latimeria chalumnae",
    taxonLabel: "Sarcopterygii",
    route: "/species?realm=DeepSea",
  },
  {
    id: "monarch",
    assetId: "specimen/butterfly",
    title: "Danaus plexippus",
    taxonLabel: "Lepidoptera",
    route: "/life-class/insecta",
  },
  {
    id: "trilobite",
    assetId: "specimen/trilobite",
    title: "Trilobita (fossil)",
    taxonLabel: "Arthropoda",
    isExtinct: true,
    route: "/explorer?mode=deeptime",
  },
  {
    id: "sea-star",
    assetId: "specimen/sea_star",
    title: "Asteroidea",
    taxonLabel: "Echinodermata",
    route: "/species?realm=DeepSea",
  },
  {
    id: "radiolarian",
    assetId: "specimen/radiolarian",
    title: "Radiolaria",
    taxonLabel: "Microcosmos",
    route: "/species?realm=Microcosmos",
  },
  {
    id: "salamander",
    assetId: "specimen/fire_salamander",
    title: "Salamandra salamandra",
    taxonLabel: "Amphibia",
    route: "/life-class/amphibia",
  },
];

/**
 * Branching taxonomy navigation strip directly below The Living Cabinet.
 */
export const CABINET_TAXONOMY_BRANCHES = [
  { id: "bacteria", label: "Bacteria", to: "/life-class/bacteria" },
  { id: "archaea", label: "Archaea", to: "/life-class/archaea" },
  { id: "protists", label: "Protists", to: "/life-class/protists" },
  { id: "fungi", label: "Fungi", to: "/life-class/fungi" },
  { id: "plantae", label: "Plants", to: "/life-class/plantae" },
  { id: "metazoa", label: "Animals", to: "/life-class/metazoa" },
] as const;

/**
 * Dynamic Biological Phenomenon layered editorial compositions
 * (macro texture + curved habitat mask + boundary-crossing transparent specimen + engraving).
 */
export const PHENOMENON_TEMPLATES: PhenomenonFeatureTemplate[] = [
  {
    id: "camouflage",
    eyebrow: "FEATURE",
    titleLine1: "The art of",
    titleLine2: "camouflage",
    description: "How life hides in plain sight — from shifting chromatophores and dermal crystals to remarkable mimicry across canopy and reef.",
    ctaLabel: "Explore Reptiles & Traits",
    ctaRoute: "/life-class/reptilia",
    macroTextureAssetId: "texture/chameleon",
    macroTextureUrl: "/asset-pack/feature/chameleon_scales_macro_real.webp",
    habitatBackdropAssetId: "habitat/rainforest",
    habitatBackdropUrl: "/asset-pack/feature/chameleon_scene_real.webp",
    foregroundSpecimenAssetId: "specimen/chameleon",
    alignedPopoutUrl: "/asset-pack/feature/chameleon_popout_aligned.webp",
    foregroundAlt: "Panther chameleon (Furcifer pardalis) perched on branch crossing granular scale macro study",
    engravingAssetId: "engraving/lizard",
    engravingCaption: "Squamata morphological study (illustrative)",
    annotations: ["granular scales", "turreted eye orbit", "zygodactyl grip"],
    photoCredit: "Furcifer pardalis photography · Piotr Lukasik (CC-BY) & iNaturalist CC0",
  },
  {
    id: "structural-color",
    eyebrow: "FEATURE",
    titleLine1: "Light woven",
    titleLine2: "into wing & shell",
    description: "Microscopic photonic scales and chitin layers bend wavelengths without pigment, painting beetles and butterflies in living iridescence.",
    ctaLabel: "Explore Arthropods",
    ctaRoute: "/life-class/arthropoda",
    macroTextureAssetId: "texture/moth_scales",
    habitatBackdropAssetId: "habitat/temperate_forest",
    foregroundSpecimenAssetId: "specimen/butterfly",
    foregroundAlt: "Butterfly specimen over wing-scale macro texture",
    engravingAssetId: "engraving/butterfly_wing",
    engravingCaption: "Lepidoptera wing venation study (illustrative)",
    annotations: ["photonic scales", "chitin lamellae", "venation rib"],
  },
  {
    id: "cephalopod-intelligence",
    eyebrow: "FEATURE",
    titleLine1: "Minds of",
    titleLine2: "the living ocean",
    description: "Distributed nervous systems, skin papillae, and instantaneous pigment arrays make cephalopods masters of problem-solving and disguise.",
    ctaLabel: "Explore Cephalopods",
    ctaRoute: "/life-class/cephalopoda",
    macroTextureAssetId: "texture/coral_polyps",
    habitatBackdropAssetId: "habitat/coral_reef",
    foregroundSpecimenAssetId: "specimen/octopus",
    foregroundAlt: "Octopus specimen over coral polyp texture and reef backdrop",
    engravingAssetId: "engraving/tentacle",
    engravingCaption: "Cephalopoda arm & sucker study (illustrative)",
    annotations: ["chromatophores", "chemosensory suckers", "hydrostatic arm"],
  },
];

export const PLANET_HABITAT_BRANCHES = [
  {
    id: "tropical-rainforest",
    title: "Forests",
    subtitle: "Towering life, boundless diversity.",
    assetId: "habitat/rainforest",
    to: "/ecosystems/tropical-rainforest",
  },
  {
    id: "desert",
    title: "Deserts",
    subtitle: "Life in the extreme.",
    assetId: "habitat/desert",
    to: "/ecosystems/desert",
  },
  {
    id: "coral-reef",
    title: "Oceans",
    subtitle: "The planet's largest habitat.",
    assetId: "habitat/coral_reef",
    to: "/ecosystems/coral-reef",
  },
] as const;
