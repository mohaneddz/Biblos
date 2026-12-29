export type GeologicalPeriod = {
  id: string;
  /** Colour of the layer, after the ICS chart but toned down to rock. */
  rock: string;
  /** Cutout set into the layer. A symbol of the period, not a dated specimen. */
  fossil: string;
  name: string;
  era: "Paleozoic" | "Mesozoic" | "Cenozoic";
  ageRangeMa: string;
  summary: string;
  matchTokens: string[];
};

/** Sourced from International Commission on Stratigraphy (ICS 2024 Chronostratigraphic Chart) */
export const GEOLOGICAL_PERIODS: GeologicalPeriod[] = [
  {
    id: "cambrian",
    rock: "#4F5D43",
    fossil: "specimen/trilobite",
    name: "Cambrian",
    era: "Paleozoic",
    ageRangeMa: "538.8 to 485.4 million years ago",
    summary: "Rapid diversification of marine animal body plans, arthropods including trilobites, and early chordates.",
    matchTokens: ["cambrian"],
  },
  {
    id: "ordovician",
    rock: "#2F6355",
    fossil: "fossil/bivalve_fossil",
    name: "Ordovician",
    era: "Paleozoic",
    ageRangeMa: "485.4 to 443.8 million years ago",
    summary: "Major radiation of marine invertebrates, cephalopods, corals, and early jawless fishes.",
    matchTokens: ["ordovician"],
  },
  {
    id: "silurian",
    rock: "#5F7F72",
    fossil: "fossil/crinoid_imprint",
    name: "Silurian",
    era: "Paleozoic",
    ageRangeMa: "443.8 to 419.2 million years ago",
    summary: "Colonization of land by vascular plants and arthropods alongside eurypterids and early jawed fishes.",
    matchTokens: ["silurian"],
  },
  {
    id: "devonian",
    rock: "#8A5A34",
    fossil: "engraving/fish_skeleton",
    name: "Devonian",
    era: "Paleozoic",
    ageRangeMa: "419.2 to 358.9 million years ago",
    summary: "Diversification of armored placoderms, ammonoids, early forests, and the first tetrapods.",
    matchTokens: ["devonian"],
  },
  {
    id: "carboniferous",
    rock: "#3B4A48",
    fossil: "fossil/fern_imprint",
    name: "Carboniferous",
    era: "Paleozoic",
    ageRangeMa: "358.9 to 298.9 million years ago",
    summary: "Vast coal-forming swamp forests, giant arthropods, early amniotes, and flourishing sharks.",
    matchTokens: ["carboniferous", "mississippian", "pennsylvanian"],
  },
  {
    id: "permian",
    rock: "#99472F",
    fossil: "fossil/vertebra",
    name: "Permian",
    era: "Paleozoic",
    ageRangeMa: "298.9 to 251.9 million years ago",
    summary: "Supercontinent Pangaea dominated by synapsids and early archosaurs prior to the end-Permian extinction.",
    matchTokens: ["permian"],
  },
  {
    id: "triassic",
    rock: "#6B4468",
    fossil: "fossil/petrified_wood",
    name: "Triassic",
    era: "Mesozoic",
    ageRangeMa: "251.9 to 201.4 million years ago",
    summary: "Post-extinction recovery witnessing the origin of dinosaurs, pterosaurs, marine reptiles, and early mammals.",
    matchTokens: ["triassic"],
  },
  {
    id: "jurassic",
    rock: "#2F6C80",
    fossil: "specimen/ammonite",
    name: "Jurassic",
    era: "Mesozoic",
    ageRangeMa: "201.4 to 145.0 million years ago",
    summary: "Warm greenhouse climates with conifer-cycad forests, giant sauropods, theropods, ammonites, and early birds.",
    matchTokens: ["jurassic"],
  },
  {
    id: "cretaceous",
    rock: "#6E8A44",
    fossil: "fossil/vertebra",
    name: "Cretaceous",
    era: "Mesozoic",
    ageRangeMa: "145.0 to 66.0 million years ago",
    summary: "Rise of flowering plants (angiosperms), horned and duck-billed dinosaurs, mosasaurs, and tyrannosaurs.",
    matchTokens: ["cretaceous"],
  },
  {
    id: "paleogene",
    rock: "#B27A46",
    fossil: "fossil/bivalve_fossil",
    name: "Paleogene",
    era: "Cenozoic",
    ageRangeMa: "66.0 to 23.0 million years ago",
    summary: "Rapid mammalian and avian radiation into terrestrial and marine niches following the Cretaceous-Paleogene extinction.",
    matchTokens: ["paleogene", "paleocene", "eocene", "oligocene"],
  },
  {
    id: "neogene",
    rock: "#B99A48",
    fossil: "fossil/shark_tooth",
    name: "Neogene",
    era: "Cenozoic",
    ageRangeMa: "23.0 to 2.58 million years ago",
    summary: "Expansion of grasslands, grazing mammals, modern marine megafauna, and early hominins.",
    matchTokens: ["neogene", "miocene", "pliocene"],
  },
  {
    id: "quaternary",
    rock: "#8F8663",
    fossil: "engraving/mammal_skull",
    name: "Quaternary",
    era: "Cenozoic",
    ageRangeMa: "2.58 million years ago to today",
    summary: "Ice Age megafauna including mammoths and saber-toothed cats transitioning into Holocene ecosystems.",
    matchTokens: ["quaternary", "pleistocene", "holocene"],
  },
];
