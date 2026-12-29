#!/usr/bin/env python3
"""Multi-realm biodiversity harvest modules for Biblos (Plants, Fungi, Deep Sea, Microcosmos).

Imported by scripts/rebuild_catalog.py so every major update is cleanly modular,
cached in scripts/cache/, and 100% reproducible.
"""

from __future__ import annotations

import json
from pathlib import Path
import time
import urllib.parse


# ─── UPDATE 1: THE VERDANT UPDATE (PLANTS / PLANTAE) ─────────────────────────
# (clade_name, inat_taxon_id, pages_of_200)
PLANT_CLADE_TARGETS = [
    ("Magnoliopsida", 47124, 15),   # up to 3,000 dicots / flowering plants & trees
    ("Liliopsida", 47163, 6),       # up to 1,200 monocots (orchids, palms, grasses, lilies)
    ("Pinopsida", 136329, 2),       # up to 400 conifers (pines, redwoods, cedars)
    ("Polypodiopsida", 121943, 2),  # up to 400 ferns
    ("Bryophyta", 311249, 2),       # up to 400 mosses
    ("Cactaceae", 47903, 3),        # up to 600 cacti & succulents
    ("Orchidaceae", 47217, 3),      # up to 600 orchids
    ("Arecaceae", 48867, 2),        # up to 400 palms
    ("Rosaceae", 47148, 3),         # up to 600 roses, apples, cherries, berries
    ("Fabaceae", 47122, 4),         # up to 800 legumes, acacias, wisteria, clovers
    ("Asteraceae", 47604, 5),       # up to 1,000 sunflowers, daisies, asters
    ("Solanaceae", 48516, 2),       # up to 400 nightshades, peppers, tomatoes
]

ICONIC_PLANTS: list[dict[str, object]] = [
    {"canonical": "Sequoiadendron giganteum", "common": "Giant Sequoia", "aliases": ["Sierra Redwood", "Sequoia", "Plant"], "habitat": "Forest, Mountains", "continents": "North America", "pop": 0.90},
    {"canonical": "Sequoia sempervirens", "common": "Coast Redwood", "aliases": ["Redwood", "California Redwood"], "habitat": "Forest, Coastal", "continents": "North America", "pop": 0.89},
    {"canonical": "Dionaea muscipula", "common": "Venus Flytrap", "aliases": ["Flytrap", "Carnivorous Plant"], "habitat": "Wetlands", "continents": "North America", "pop": 0.92},
    {"canonical": "Adansonia digitata", "common": "African Baobab", "aliases": ["Baobab", "Tree of Life"], "habitat": "Savannah, Desert", "continents": "Africa", "pop": 0.88},
    {"canonical": "Ginkgo biloba", "common": "Ginkgo", "aliases": ["Maidenhair Tree", "Living Fossil"], "habitat": "Forest", "continents": "Asia", "pop": 0.89},
    {"canonical": "Rafflesia arnoldii", "common": "Corpse Lily", "aliases": ["Rafflesia", "Stinking Corpse Lily"], "habitat": "Tropical Rainforest", "continents": "Asia", "pop": 0.87},
    {"canonical": "Amorphophallus titanum", "common": "Titan Arum", "aliases": ["Corpse Flower"], "habitat": "Tropical Rainforest", "continents": "Asia", "pop": 0.87},
    {"canonical": "Welwitschia mirabilis", "common": "Welwitschia", "aliases": ["Tree Tumbo"], "habitat": "Desert", "continents": "Africa", "pop": 0.84},
    {"canonical": "Monstera deliciosa", "common": "Swiss Cheese Plant", "aliases": ["Monstera"], "habitat": "Tropical Rainforest", "continents": "North America, South America", "pop": 0.88},
    {"canonical": "Helianthus annuus", "common": "Common Sunflower", "aliases": ["Sunflower"], "habitat": "Grassland", "continents": "North America", "pop": 0.93},
    {"canonical": "Nelumbo nucifera", "common": "Sacred Lotus", "aliases": ["Lotus", "Indian Lotus"], "habitat": "Freshwater, Wetlands", "continents": "Asia, Australia", "pop": 0.88},
    {"canonical": "Victoria amazonica", "common": "Giant Water Lily", "aliases": ["Amazon Water Lily"], "habitat": "Freshwater, Tropical Rainforest", "continents": "South America", "pop": 0.86},
    {"canonical": "Aloe vera", "common": "Aloe Vera", "aliases": ["True Aloe"], "habitat": "Desert", "continents": "Africa, Asia", "pop": 0.89},
    {"canonical": "Carnegiea gigantea", "common": "Saguaro", "aliases": ["Saguaro Cactus", "Cactus"], "habitat": "Desert", "continents": "North America", "pop": 0.88},
    {"canonical": "Quercus robur", "common": "English Oak", "aliases": ["Pedunculate Oak", "Oak"], "habitat": "Forest", "continents": "Europe", "pop": 0.90},
    {"canonical": "Prunus serrulata", "common": "Japanese Cherry", "aliases": ["Sakura", "Cherry Blossom"], "habitat": "Forest", "continents": "Asia", "pop": 0.89},
    {"canonical": "Ficus benghalensis", "common": "Banyan", "aliases": ["Indian Banyan", "Banyan Tree"], "habitat": "Tropical Rainforest, Forest", "continents": "Asia", "pop": 0.86},
    {"canonical": "Dracaena cinnabari", "common": "Socotra Dragon Tree", "aliases": ["Dragon Blood Tree"], "habitat": "Mountains, Desert", "continents": "Asia", "pop": 0.86},
    {"canonical": "Nepenthes rajah", "common": "Giant Montane Pitcher Plant", "aliases": ["Pitcher Plant", "Carnivorous Plant"], "habitat": "Tropical Rainforest, Mountains", "continents": "Asia", "pop": 0.85},
    {"canonical": "Drosera rotundifolia", "common": "Round-leaved Sundew", "aliases": ["Sundew", "Carnivorous Plant"], "habitat": "Wetlands", "continents": "North America, Europe, Asia", "pop": 0.85},
    {"canonical": "Mimosa pudica", "common": "Sensitive Plant", "aliases": ["Shameplant", "Touch-me-not"], "habitat": "Tropical Rainforest, Grassland", "continents": "South America, North America", "pop": 0.87},
    {"canonical": "Coffea arabica", "common": "Arabian Coffee", "aliases": ["Coffee Plant", "Coffee"], "habitat": "Tropical Rainforest, Mountains", "continents": "Africa", "pop": 0.88},
    {"canonical": "Theobroma cacao", "common": "Cacao Tree", "aliases": ["Cocoa Tree", "Chocolate Tree"], "habitat": "Tropical Rainforest", "continents": "South America", "pop": 0.87},
    {"canonical": "Lavandula angustifolia", "common": "English Lavender", "aliases": ["Lavender"], "habitat": "Mountains, Grassland", "continents": "Europe", "pop": 0.88},
    {"canonical": "Taraxacum officinale", "common": "Common Dandelion", "aliases": ["Dandelion"], "habitat": "Grassland, Forest", "continents": "Europe, Asia, North America", "pop": 0.92},
    {"canonical": "Citrus sinensis", "common": "Sweet Orange", "aliases": ["Orange Tree", "Orange"], "habitat": "Forest", "continents": "Asia", "pop": 0.88},
    {"canonical": "Camellia sinensis", "common": "Tea Plant", "aliases": ["Tea", "Green Tea"], "habitat": "Forest, Mountains", "continents": "Asia", "pop": 0.88},
]


# ─── UPDATE 2: THE MYCELIUM UPDATE (FUNGI) ───────────────────────────────────
FUNGI_CLADE_TARGETS = [
    ("Agaricomycetes", 50814, 12),   # up to 2,400 mushrooms, boletes, brackets, chanterelles, puffballs
    ("Lecanoromycetes", 54743, 4),   # up to 800 lichens
    ("Pezizomycetes", 152032, 3),    # up to 600 morels, truffles, cup fungi
    ("Sordariomycetes", 53539, 3),   # up to 600 cordyceps, dead man's fingers, crust fungi
]

# ─── TREE-OF-LIFE GAP FILL CLADES (LOW-COUNT ANIMALIA BRANCHES) ──────────────
TREE_GAP_ANIMAL_CLADES = [
    ("Felidae", 41944, 1),           # all wild cats
    ("Canidae", 42043, 1),           # all wolves, foxes, jackals, wild dogs
    ("Sphenisciformes", 67564, 1),   # all 18 penguins
    ("Falconiformes", 67570, 1),     # all falcons & caracaras
    ("Testudines", 39532, 2),        # up to 400 turtles & tortoises
    ("Caudata", 26718, 2),           # up to 400 salamanders & newts (Urodela)
    ("Anura", 20979, 2),             # up to 400 frogs & toads
    ("Bivalvia", 47584, 2),          # up to 400 clams, oysters, mussels, scallops
    ("Gastropoda", 47114, 3),        # up to 600 snails, slugs, nudibranchs
]

ICONIC_FUNGI: list[dict[str, object]] = [
    {"canonical": "Amanita muscaria", "common": "Fly Agaric", "aliases": ["Fly Amanita", "Mushroom"], "habitat": "Forest", "continents": "Europe, Asia, North America", "pop": 0.95},
    {"canonical": "Amanita phalloides", "common": "Death Cap", "aliases": ["Mushroom"], "habitat": "Forest", "continents": "Europe, North America", "pop": 0.90},
    {"canonical": "Cantharellus cibarius", "common": "Golden Chanterelle", "aliases": ["Chanterelle", "Mushroom"], "habitat": "Forest", "continents": "Europe, Asia, North America", "pop": 0.91},
    {"canonical": "Boletus edulis", "common": "Porcini", "aliases": ["King Bolete", "Penny Bun", "Mushroom"], "habitat": "Forest", "continents": "Europe, Asia, North America", "pop": 0.91},
    {"canonical": "Hericium erinaceus", "common": "Lion's Mane", "aliases": ["Bearded Tooth Fungus", "Mushroom"], "habitat": "Forest", "continents": "North America, Europe, Asia", "pop": 0.90},
    {"canonical": "Morchella esculenta", "common": "Yellow Morel", "aliases": ["Morel", "Common Morel", "Mushroom"], "habitat": "Forest", "continents": "Europe, North America, Asia", "pop": 0.90},
    {"canonical": "Trametes versicolor", "common": "Turkey Tail", "aliases": ["Bracket Fungus"], "habitat": "Forest", "continents": "North America, Europe, Asia", "pop": 0.92},
    {"canonical": "Ganoderma lucidum", "common": "Reishi", "aliases": ["Lingzhi", "Varnished Conk"], "habitat": "Forest", "continents": "Asia, Europe", "pop": 0.89},
    {"canonical": "Laetiporus sulphureus", "common": "Chicken of the Woods", "aliases": ["Sulphur Shelf", "Mushroom"], "habitat": "Forest", "continents": "Europe, North America", "pop": 0.91},
    {"canonical": "Hydnellum peckii", "common": "Bleeding Tooth Fungus", "aliases": ["Devil's Tooth", "Strawberries and Cream"], "habitat": "Forest", "continents": "North America, Europe", "pop": 0.88},
    {"canonical": "Mycena chlorophos", "common": "Bioluminescent Mycena", "aliases": ["Glowing Mushroom", "Night Light Mushroom"], "habitat": "Tropical Rainforest, Forest", "continents": "Asia, Australia", "pop": 0.87},
    {"canonical": "Omphalotus olearius", "common": "Jack-o'-lantern Mushroom", "aliases": ["Bioluminescent Mushroom"], "habitat": "Forest", "continents": "Europe", "pop": 0.87},
    {"canonical": "Ophiocordyceps unilateralis", "common": "Zombie-ant Fungus", "aliases": ["Cordyceps"], "habitat": "Tropical Rainforest", "continents": "South America, Africa, Asia", "pop": 0.90},
    {"canonical": "Clathrus archeri", "common": "Devil's Fingers", "aliases": ["Octopus Stinkhorn"], "habitat": "Forest, Grassland", "continents": "Australia, Europe", "pop": 0.88},
    {"canonical": "Tuber melanosporum", "common": "Black Truffle", "aliases": ["Périgord Truffle", "Truffle"], "habitat": "Forest", "continents": "Europe", "pop": 0.89},
    {"canonical": "Pleurotus ostreatus", "common": "Oyster Mushroom", "aliases": ["Tree Oyster", "Mushroom"], "habitat": "Forest", "continents": "Europe, Asia, North America", "pop": 0.90},
    {"canonical": "Lentinula edodes", "common": "Shiitake", "aliases": ["Shiitake Mushroom", "Mushroom"], "habitat": "Forest", "continents": "Asia", "pop": 0.89},
    {"canonical": "Coprinus comatus", "common": "Shaggy Ink Cap", "aliases": ["Lawyer's Wig", "Inky Cap"], "habitat": "Grassland, Forest", "continents": "Europe, North America", "pop": 0.90},
    {"canonical": "Xylaria polymorpha", "common": "Dead Man's Fingers", "aliases": [], "habitat": "Forest", "continents": "Europe, North America", "pop": 0.89},
    {"canonical": "Lycoperdon perlatum", "common": "Common Puffball", "aliases": ["Puffball", "Gem-studded Puffball"], "habitat": "Forest", "continents": "Europe, North America, Asia", "pop": 0.89},
]


# ─── UPDATE 3: THE ABYSSAL UPDATE (DEEP SEA & BIOLUMINESCENT FAUNA) ──────────
DEEP_SEA_CLADE_TARGETS = [
    ("Cephalopoda", 47459, 3),     # up to 600 squids, octopuses, nautiluses, cuttlefish
    ("Ctenophora", 51197, 1),      # up to 200 comb jellies
    ("Scyphozoa", 48332, 1),       # up to 200 true jellyfish
    ("Lophiiformes", 47789, 1),    # anglerfishes & frogfishes
    ("Chimaeriformes", 56691, 1),  # chimaeras / ghost sharks
]

ICONIC_DEEP_SEA: list[dict[str, object]] = [
    {"canonical": "Architeuthis dux", "common": "Giant Squid", "aliases": ["Deep Sea Squid", "Kraken"], "depth_zone": "Bathypelagic", "habitat": "Ocean", "diet": "Carnivore", "continents": "Oceans", "pop": 0.92},
    {"canonical": "Mesonychoteuthis hamiltoni", "common": "Colossal Squid", "aliases": ["Antarctic Cranch Squid"], "depth_zone": "Bathypelagic", "habitat": "Ocean", "diet": "Carnivore", "continents": "Oceans, Antarctica", "pop": 0.89},
    {"canonical": "Vampyroteuthis infernalis", "common": "Vampire Squid", "aliases": ["Vampire Squid from Hell"], "depth_zone": "Bathypelagic", "habitat": "Ocean", "diet": "Detritivore", "continents": "Oceans", "pop": 0.90},
    {"canonical": "Mitsukurina owstoni", "common": "Goblin Shark", "aliases": ["Deep Sea Shark", "Shark"], "depth_zone": "Bathypelagic", "habitat": "Ocean", "diet": "Carnivore", "continents": "Oceans", "pop": 0.89},
    {"canonical": "Chlamydoselachus anguineus", "common": "Frilled Shark", "aliases": ["Deep Sea Shark", "Shark"], "depth_zone": "Bathypelagic", "habitat": "Ocean", "diet": "Carnivore", "continents": "Oceans", "pop": 0.87},
    {"canonical": "Psychrolutes marcidus", "common": "Smooth-head Blobfish", "aliases": ["Blobfish"], "depth_zone": "Bathypelagic", "habitat": "Ocean", "diet": "Carnivore", "continents": "Oceans, Australia", "pop": 0.90},
    {"canonical": "Regalecus glesne", "common": "Giant Oarfish", "aliases": ["Oarfish", "King of Herrings"], "depth_zone": "Mesopelagic", "habitat": "Ocean", "diet": "Carnivore", "continents": "Oceans", "pop": 0.88},
    {"canonical": "Bathynomus giganteus", "common": "Giant Isopod", "aliases": ["Deep Sea Isopod"], "depth_zone": "Bathypelagic", "habitat": "Ocean", "diet": "Carnivore", "continents": "Oceans", "pop": 0.88},
    {"canonical": "Macropinna microstoma", "common": "Barreleye", "aliases": ["Spookfish", "Pacific Barreleye"], "depth_zone": "Mesopelagic", "habitat": "Ocean", "diet": "Carnivore", "continents": "Oceans", "pop": 0.88},
    {"canonical": "Riftia pachyptila", "common": "Giant Tube Worm", "aliases": ["Hydrothermal Vent Worm"], "depth_zone": "Hydrothermal Vent", "habitat": "Ocean", "diet": "Filter Feeder", "continents": "Oceans", "pop": 0.87},
    {"canonical": "Kiwa hirsuta", "common": "Yeti Crab", "aliases": ["Hairy Yeti Crab"], "depth_zone": "Hydrothermal Vent", "habitat": "Ocean", "diet": "Omnivore", "continents": "Oceans", "pop": 0.86},
    {"canonical": "Melanocetus johnsonii", "common": "Humpback Anglerfish", "aliases": ["Black Seadevil", "Anglerfish"], "depth_zone": "Bathypelagic", "habitat": "Ocean", "diet": "Carnivore", "continents": "Oceans", "pop": 0.89},
    {"canonical": "Chauliodus sloani", "common": "Sloane's Viperfish", "aliases": ["Viperfish"], "depth_zone": "Bathypelagic", "habitat": "Ocean", "diet": "Carnivore", "continents": "Oceans", "pop": 0.86},
    {"canonical": "Eurypharynx pelecanoides", "common": "Pelican Eel", "aliases": ["Gulper Eel", "Umbrella Mouth Gulper"], "depth_zone": "Bathypelagic", "habitat": "Ocean", "diet": "Carnivore", "continents": "Oceans", "pop": 0.86},
    {"canonical": "Latimeria chalumnae", "common": "West Indian Ocean Coelacanth", "aliases": ["Coelacanth", "Living Fossil"], "depth_zone": "Mesopelagic", "habitat": "Ocean", "diet": "Piscivore", "continents": "Oceans, Africa", "pop": 0.89},
    {"canonical": "Nautilus pompilius", "common": "Chambered Nautilus", "aliases": ["Nautilus"], "depth_zone": "Mesopelagic", "habitat": "Ocean, Coral Reef", "diet": "Carnivore", "continents": "Oceans", "pop": 0.88},
    {"canonical": "Somniosus microcephalus", "common": "Greenland Shark", "aliases": ["Sleeper Shark", "Shark"], "depth_zone": "Bathypelagic", "habitat": "Ocean, Arctic & Tundra", "diet": "Carnivore", "continents": "Oceans", "pop": 0.89},
    {"canonical": "Hexanchus griseus", "common": "Bluntnose Sixgill Shark", "aliases": ["Sixgill Shark", "Shark"], "depth_zone": "Bathypelagic", "habitat": "Ocean", "diet": "Carnivore", "continents": "Oceans", "pop": 0.85},
    {"canonical": "Pseudoliparis swirei", "common": "Mariana Snailfish", "aliases": ["Hadal Snailfish", "Deepest Fish"], "depth_zone": "Hadal", "habitat": "Ocean", "diet": "Carnivore", "continents": "Oceans", "pop": 0.86},
    {"canonical": "Chrysomallon squamiferum", "common": "Scaly-foot Gastropod", "aliases": ["Sea Pangolin", "Volcano Snail"], "depth_zone": "Hydrothermal Vent", "habitat": "Ocean", "diet": "Filter Feeder", "continents": "Oceans", "pop": 0.87},
    {"canonical": "Grimpoteuthis bathynectes", "common": "Dumbo Octopus", "aliases": ["Deep Sea Octopus", "Octopus"], "depth_zone": "Abyssopelagic", "habitat": "Ocean", "diet": "Carnivore", "continents": "Oceans", "pop": 0.89},
    {"canonical": "Atolla wyvillei", "common": "Atolla Jellyfish", "aliases": ["Alarm Jellyfish", "Crown Jellyfish"], "depth_zone": "Bathypelagic", "habitat": "Ocean", "diet": "Carnivore", "continents": "Oceans", "pop": 0.85},
    {"canonical": "Physalia physalis", "common": "Portuguese Man o' War", "aliases": ["Man of War", "Bluebottle"], "depth_zone": "Epipelagic", "habitat": "Ocean", "diet": "Carnivore", "continents": "Oceans", "pop": 0.90},
    {"canonical": "Stygiomedusa gigantea", "common": "Giant Phantom Jelly", "aliases": ["Phantom Jellyfish"], "depth_zone": "Bathypelagic", "habitat": "Ocean", "diet": "Carnivore", "continents": "Oceans", "pop": 0.87},
]


# ─── UPDATE 4: THE MICROCOSMOS UPDATE (MICROBES, PROTISTS & SLIME MOLDS) ─────
MICROCOSMOS_CLADE_TARGETS = [
    ("Protozoa", 47686, 4),        # up to 800 slime molds (Myxogastrea), amoebae, ciliates
    ("Chromista", 48222, 4),       # up to 800 kelp, diatoms, dinoflagellates, brown algae
    ("Bacteria", 67333, 2),        # up to 400 cyanobacteria & bacteria on iNat
    ("Tardigrada", 124417, 1),     # water bears
    ("Rotifera", 51487, 1),        # rotifers
]

ICONIC_MICROCOSMOS: list[dict[str, object]] = [
    {"canonical": "Physarum polycephalum", "common": "Many-headed Slime Mold", "aliases": ["Blob", "Slime Mold", "Microbe"], "kingdom": "Protozoa", "habitat": "Forest", "diet": "Detritivore", "continents": "North America, Europe, Asia", "pop": 0.91},
    {"canonical": "Fuligo septica", "common": "Dog Vomit Slime Mold", "aliases": ["Scrambled Egg Slime", "Slime Mold"], "kingdom": "Protozoa", "habitat": "Forest", "diet": "Detritivore", "continents": "North America, Europe, Asia", "pop": 0.90},
    {"canonical": "Hypsibius exemplaris", "common": "Water Bear", "aliases": ["Tardigrade", "Moss Piglet", "Microbe"], "kingdom": "Animalia", "habitat": "Freshwater, Forest", "diet": "Herbivore", "continents": "Europe, North America", "pop": 0.92},
    {"canonical": "Milnesium tardigradum", "common": "Predatory Tardigrade", "aliases": ["Tardigrade", "Water Bear"], "kingdom": "Animalia", "habitat": "Freshwater, Forest", "diet": "Carnivore", "continents": "Europe, North America, Asia", "pop": 0.88},
    {"canonical": "Escherichia coli", "common": "E. coli", "aliases": ["Bacteria", "Microbe"], "kingdom": "Bacteria", "habitat": "Freshwater", "diet": "Omnivore", "continents": "Africa, Asia, Europe, North America", "pop": 0.92},
    {"canonical": "Deinococcus radiodurans", "common": "Conan the Bacterium", "aliases": ["Radiation-resistant Bacterium", "Extremophile", "Bacteria", "Microbe"], "kingdom": "Bacteria", "habitat": "Desert", "diet": "Omnivore", "continents": "Africa, Asia, Europe, North America", "pop": 0.89},
    {"canonical": "Thermus aquaticus", "common": "Thermus Aquaticus", "aliases": ["Taq Bacterium", "Extremophile", "Bacteria", "Microbe"], "kingdom": "Bacteria", "habitat": "Freshwater", "diet": "Omnivore", "continents": "North America", "pop": 0.88},
    {"canonical": "Vibrio fischeri", "common": "Bioluminescent Vibrio", "aliases": ["Aliivibrio fischeri", "Bioluminescent Bacteria", "Microbe"], "kingdom": "Bacteria", "habitat": "Ocean", "diet": "Omnivore", "continents": "Oceans", "pop": 0.87},
    {"canonical": "Arthrospira platensis", "common": "Spirulina", "aliases": ["Cyanobacteria", "Blue-green Algae", "Microbe"], "kingdom": "Bacteria", "habitat": "Freshwater", "diet": "Herbivore", "continents": "Africa, Asia, South America", "pop": 0.89},
    {"canonical": "Halobacterium salinarum", "common": "Salt-loving Archaea", "aliases": ["Halophile", "Extremophile", "Archaea", "Microbe"], "kingdom": "Archaea", "habitat": "Coastal, Wetlands", "diet": "Omnivore", "continents": "Africa, Asia, Europe, North America", "pop": 0.86},
    {"canonical": "Paramecium caudatum", "common": "Slipper Ciliate", "aliases": ["Paramecium", "Protist", "Microbe"], "kingdom": "Chromista", "habitat": "Freshwater", "diet": "Omnivore", "continents": "Africa, Asia, Europe, North America", "pop": 0.89},
    {"canonical": "Amoeba proteus", "common": "Giant Amoeba", "aliases": ["Amoeba", "Protist", "Microbe"], "kingdom": "Protozoa", "habitat": "Freshwater", "diet": "Carnivore", "continents": "Africa, Asia, Europe, North America", "pop": 0.90},
    {"canonical": "Euglena viridis", "common": "Green Euglena", "aliases": ["Euglena", "Protist", "Microbe"], "kingdom": "Protozoa", "habitat": "Freshwater", "diet": "Omnivore", "continents": "Africa, Asia, Europe, North America", "pop": 0.87},
    {"canonical": "Noctiluca scintillans", "common": "Sea Sparkle", "aliases": ["Bioluminescent Dinoflagellate", "Microbe"], "kingdom": "Chromista", "habitat": "Ocean, Coastal", "diet": "Omnivore", "continents": "Oceans", "pop": 0.89},
    {"canonical": "Macrocystis pyrifera", "common": "Giant Kelp", "aliases": ["Kelp", "Brown Algae"], "kingdom": "Chromista", "habitat": "Ocean, Coastal", "diet": "Herbivore", "continents": "Oceans", "pop": 0.90},
    {"canonical": "Stentor coeruleus", "common": "Blue Trumpet Animalcule", "aliases": ["Stentor", "Ciliate", "Microbe"], "kingdom": "Chromista", "habitat": "Freshwater", "diet": "Omnivore", "continents": "Europe, North America", "pop": 0.86},
]


def fetch_inat_realm_clades(
    cache_path: Path,
    clade_targets: list[tuple[str, int, int]],
    realm_label: str,
    http_get_json,
    extract_canonical_binomial,
    clean_common_name,
    normalize_open_license,
    strip_html,
    is_rejected_image,
) -> dict[str, dict]:
    """Fetch top species for a given realm's clades from iNaturalist (cached)."""
    if cache_path.exists():
        print(f"[cache] Loading {realm_label} clades from {cache_path.name}")
        return json.loads(cache_path.read_text(encoding="utf-8"))

    species_map: dict[str, dict] = {}
    for clade_name, taxon_id, pages in clade_targets:
        print(f"[iNat:{realm_label}] Fetching top {clade_name} (taxon_id={taxon_id}, {pages} pages)...")
        for page in range(1, pages + 1):
            url = (
                f"https://api.inaturalist.org/v1/taxa?"
                f"taxon_id={taxon_id}&rank=species&is_active=true"
                f"&order_by=observations_count&order=desc&per_page=200&page={page}&locale=en"
            )
            payload = http_get_json(url, timeout=25)
            if not isinstance(payload, dict):
                break
            results = payload.get("results") or []
            if not results:
                break
            for item in results:
                canonical = extract_canonical_binomial(item.get("name"))
                if not canonical:
                    continue
                key = canonical.lower()
                obs = int(item.get("observations_count") or 0)
                common = clean_common_name(item.get("preferred_common_name"), canonical)
                photo = item.get("default_photo") or {}
                lic = normalize_open_license(photo.get("license_code"))
                med_url = photo.get("medium_url") or ""
                credit = strip_html(photo.get("attribution"))
                if not lic or not med_url or is_rejected_image(med_url, credit):
                    med_url, lic, credit = None, None, None
                else:
                    med_url = med_url.replace("/original.", "/medium.").replace("/large.", "/medium.")

                existing = species_map.get(key)
                if not existing or obs > existing["observations_count"]:
                    species_map[key] = {
                        "canonical_name": canonical,
                        "common_name": common,
                        "inat_taxon_id": item.get("id"),
                        "observations_count": obs,
                        "clade_hint": clade_name,
                        "iconic_taxon_name": item.get("iconic_taxon_name"),
                        "image_url": med_url,
                        "image_license": lic,
                        "image_credit": credit or ("iNaturalist contributor" if med_url else None),
                        "image_source": "iNaturalist" if med_url else None,
                    }
            time.sleep(0.35)

    cache_path.parent.mkdir(parents=True, exist_ok=True)
    cache_path.write_text(json.dumps(species_map), encoding="utf-8")
    print(f"[iNat:{realm_label}] Cached {len(species_map)} unique species.")
    return species_map
