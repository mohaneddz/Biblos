#!/usr/bin/env python3
"""Reproducible Animalia catalog builder for Biblos.

Builds a clean, deduplicated SQLite database (`species_index` + `species_index_fts`)
containing Animalia species only, one row per canonical binomial, clean English
common names, global log-normalized popularity, ecological metadata, and one
checked medium-size open-licensed photo (or life reconstruction for extinct fauna)
with explicit license and credit.

Sources:
  - iNaturalist API v1 (taxa, observation counts, CC-licensed medium photos)
  - GBIF Backbone Taxonomy API v1 (CC BY 4.0)
  - Paleobiology Database (PBDB) via src-tauri/data/*.json (CC BY 4.0)
  - Wikimedia Commons API (open-licensed medium thumbnails, paleoart/life photos)

Usage:
  python scripts/rebuild_catalog.py
  python scripts/rebuild_catalog.py --no-sync-live
"""

from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
import html
import json
import math
import os
from pathlib import Path
import re
import shutil
import sqlite3
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request

from realm_harvesters import (
    DEEP_SEA_CLADE_TARGETS,
    FUNGI_CLADE_TARGETS,
    ICONIC_DEEP_SEA,
    ICONIC_FUNGI,
    ICONIC_MICROCOSMOS,
    ICONIC_PLANTS,
    MICROCOSMOS_CLADE_TARGETS,
    PLANT_CLADE_TARGETS,
    TREE_GAP_ANIMAL_CLADES,
    fetch_inat_realm_clades,
)


REPO_ROOT = Path(__file__).resolve().parent.parent
CACHE_DIR = REPO_ROOT / "scripts" / "cache"
SEED_DB_PATH = REPO_ROOT / "src-tauri" / "biblos.sqlite3"
DINOSAURS_JSON = REPO_ROOT / "src-tauri" / "data" / "dinosaurs.json"
PREHISTORIC_JSON = REPO_ROOT / "src-tauri" / "data" / "prehistoric_species.json"

USER_AGENT = "Biblos/0.9.0 (https://github.com/mohaneddz/Biblos; catalog rebuild)"

# Strictly two-word Latin binomial: "Genus species"
BINOMIAL_RE = re.compile(r"^[A-Z][a-z]{1,35}\s+[a-z][a-z-]{1,35}$")
HTML_TAG_RE = re.compile(r"<[^>]+>")

# Open licenses accepted for stored photo links.
# Strictly excludes "all-rights-reserved" / None / empty.
OPEN_LICENSE_MAP = {
    "cc0": "CC0 1.0",
    "pd": "Public Domain",
    "public domain": "Public Domain",
    "cc-by": "CC BY 4.0",
    "cc-by-sa": "CC BY-SA 4.0",
    "cc-by-nc": "CC BY-NC 4.0",
    "cc-by-nd": "CC BY-ND 4.0",
    "cc-by-nc-sa": "CC BY-NC-SA 4.0",
    "cc-by-nc-nd": "CC BY-NC-ND 4.0",
}

COMMERCIAL_OK_LICENSES = {
    "CC0 1.0",
    "Public Domain",
    "CC BY 4.0",
    "CC BY-SA 4.0",
    "CC BY-ND 4.0",
}

NOISY_ALIAS_TOKENS = {
    "animalia", "chordata", "arthropoda", "mollusca", "cnidaria", "echinodermata",
    "mammalia", "aves", "reptilia", "amphibia", "actinopterygii", "elasmobranchii",
    "insecta", "arachnida", "malacostraca", "gastropoda", "bivalvia", "cephalopoda",
    "squamata", "testudines", "crocodylia", "anthozoa", "hydrozoa", "scyphozoa",
    "asteroidea", "echinoidea", "placodermi", "synapsida", "trilobita",
    "birds", "mammals", "insects", "reptiles", "amphibians", "fishes", "mollusks", "arachnids",
}

# Keywords that indicate skeletons, museum specimens, diagrams, maps, or text scans.
FORBIDDEN_IMAGE_TOKENS = (
    "skeleton",
    "skull",
    "cranium",
    "fossil",
    "bone",
    "bones",
    "vertebra",
    "vertebrae",
    "ribcage",
    "tooth",
    "teeth",
    "jawbone",
    "mandible",
    "claw",
    "footprint",
    "ichnite",
    "trackway",
    "cast",
    "mount",
    "mounted",
    "museum",
    "specimen",
    "holotype",
    "paratype",
    "lectotype",
    "syntype",
    "neotype",
    "exhibit",
    "slab",
    "matrix",
    "diagram",
    "cladogram",
    "phylogeny",
    "chart",
    "graph",
    "distribution",
    "range_map",
    "rangemap",
    "area_map",
    "map_",
    "_map",
    "scale_bar",
    "size_comparison",
    "comparison",
    "silhouette",
    "label",
    "text",
    "page_",
    "_page",
    "book_",
    "plate_",
    "scan",
    "stamp",
    "postage",
    "coin",
    "logo",
    "icon",
    "flag",
    "coat_of_arms",
    "x-ray",
    "xray",
    "ct_scan",
    "preserved",
    "ethanol",
    "alcohol",
    "pinned",
    "drawer",
    "taxidermy",
    "stuffed",
    "roadkill",
    "carcass",
    "dead_",
    "_dead",
    "dissection",
    "anatomy",
    "micrograph",
    "histology",
    "karyotype",
)

FORBIDDEN_IMAGE_EXTENSIONS = (".svg", ".pdf", ".djvu", ".tif", ".tiff", ".ogv", ".webm", ".ogg")

LIFE_RECONSTRUCTION_HINTS = (
    "restoration",
    "reconstruction",
    "life",
    "paleoart",
    "nobu_tamura",
    "nobu tamura",
    "dmitry_bogdanov",
    "dmitry bogdanov",
    "fred_wierum",
    "fred wierum",
    "funkmonk",
    "durbed",
    "steveoc",
    "_nt.",
    "_db.",
    "_bw.",
    "nt_small",
    "living",
)

# iNaturalist clades to harvest top extant Animalia species from:
# (clade_name, inat_taxon_id, pages_of_200)
INAT_CLADE_TARGETS = [
    ("Mammalia", 40151, 7),        # up to 1,400 mammals
    ("Aves", 3, 9),                # up to 1,800 birds
    ("Reptilia", 26036, 5),        # up to 1,000 reptiles
    ("Amphibia", 20978, 3),        # up to 600 amphibians
    ("Actinopterygii", 47178, 5),  # up to 1,000 ray-finned fishes
    ("Elasmobranchii", 47273, 2),  # up to 400 sharks & rays
    ("Insecta", 47158, 6),         # up to 1,200 insects
    ("Arachnida", 47119, 2),       # up to 400 arachnids
    ("Mollusca", 47115, 3),        # up to 600 mollusks
    ("Malacostraca", 47187, 2),    # up to 400 crustaceans
    ("Cnidaria", 47534, 2),        # up to 400 cnidarians
    ("Echinodermata", 47549, 1),   # up to 200 echinoderms
]

# Universally expected extant animals guaranteed to be present with crisp common names & aliases.
ICONIC_EXTANT_SPECIES: list[dict[str, object]] = [
    {"canonical": "Panthera leo", "common": "Lion", "aliases": ["African Lion"], "habitat": "Savannah, Grassland", "diet": "Carnivore", "activity": "Cathemeral", "status": "Vulnerable", "continents": "Africa, Asia"},
    {"canonical": "Panthera tigris", "common": "Tiger", "aliases": ["Bengal Tiger", "Siberian Tiger"], "habitat": "Tropical Rainforest, Forest", "diet": "Carnivore", "activity": "Nocturnal", "status": "Endangered", "continents": "Asia"},
    {"canonical": "Panthera pardus", "common": "Leopard", "aliases": ["African Leopard"], "habitat": "Savannah, Forest, Mountains", "diet": "Carnivore", "activity": "Nocturnal", "status": "Vulnerable", "continents": "Africa, Asia"},
    {"canonical": "Panthera onca", "common": "Jaguar", "aliases": [], "habitat": "Tropical Rainforest, Wetlands", "diet": "Carnivore", "activity": "Crepuscular", "status": "Near Threatened", "continents": "South America, North America"},
    {"canonical": "Panthera uncia", "common": "Snow Leopard", "aliases": ["Ounce"], "habitat": "Mountains", "diet": "Carnivore", "activity": "Crepuscular", "status": "Vulnerable", "continents": "Asia"},
    {"canonical": "Acinonyx jubatus", "common": "Cheetah", "aliases": [], "habitat": "Savannah, Grassland", "diet": "Carnivore", "activity": "Diurnal", "status": "Vulnerable", "continents": "Africa, Asia"},
    {"canonical": "Felis catus", "common": "Domestic Cat", "aliases": ["Cat", "House Cat"], "habitat": "Forest, Grassland", "diet": "Carnivore", "activity": "Crepuscular", "status": "Least Concern", "continents": "Africa, Asia, Europe, North America, South America, Australia"},
    {"canonical": "Felis silvestris", "common": "European Wildcat", "aliases": ["Wildcat", "Wild Cat"], "habitat": "Forest", "diet": "Carnivore", "activity": "Nocturnal", "status": "Least Concern", "continents": "Europe, Asia, Africa"},
    {"canonical": "Puma concolor", "common": "Cougar", "aliases": ["Mountain Lion", "Puma", "Panther"], "habitat": "Mountains, Forest", "diet": "Carnivore", "activity": "Crepuscular", "status": "Least Concern", "continents": "North America, South America"},
    {"canonical": "Lynx rufus", "common": "Bobcat", "aliases": ["Red Lynx"], "habitat": "Forest, Desert, Mountains", "diet": "Carnivore", "activity": "Crepuscular", "status": "Least Concern", "continents": "North America"},
    {"canonical": "Canis lupus", "common": "Grey Wolf", "aliases": ["Gray Wolf", "Wolf", "Timber Wolf"], "habitat": "Forest, Arctic & Tundra, Mountains", "diet": "Carnivore", "activity": "Crepuscular", "status": "Least Concern", "continents": "North America, Europe, Asia"},
    {"canonical": "Canis familiaris", "common": "Domestic Dog", "aliases": ["Dog"], "habitat": "Grassland, Forest", "diet": "Omnivore", "activity": "Diurnal", "status": "Least Concern", "continents": "Africa, Asia, Europe, North America, South America, Australia"},
    {"canonical": "Vulpes vulpes", "common": "Red Fox", "aliases": ["Fox"], "habitat": "Forest, Grassland, Mountains", "diet": "Omnivore", "activity": "Nocturnal", "status": "Least Concern", "continents": "North America, Europe, Asia, Africa, Australia"},
    {"canonical": "Vulpes lagopus", "common": "Arctic Fox", "aliases": ["White Fox", "Polar Fox"], "habitat": "Arctic & Tundra", "diet": "Carnivore", "activity": "Cathemeral", "status": "Least Concern", "continents": "North America, Europe, Asia"},
    {"canonical": "Vulpes zerda", "common": "Fennec Fox", "aliases": ["Desert Fox"], "habitat": "Desert", "diet": "Omnivore", "activity": "Nocturnal", "status": "Least Concern", "continents": "Africa"},
    {"canonical": "Ursus maritimus", "common": "Polar Bear", "aliases": ["Bear"], "habitat": "Arctic & Tundra, Coastal", "diet": "Carnivore", "activity": "Diurnal", "status": "Vulnerable", "continents": "North America, Europe, Asia"},
    {"canonical": "Ursus arctos", "common": "Brown Bear", "aliases": ["Grizzly Bear", "Kodiak Bear", "Bear"], "habitat": "Forest, Mountains, Arctic & Tundra", "diet": "Omnivore", "activity": "Crepuscular", "status": "Least Concern", "continents": "North America, Europe, Asia"},
    {"canonical": "Ursus americanus", "common": "American Black Bear", "aliases": ["Black Bear", "Bear"], "habitat": "Forest, Mountains", "diet": "Omnivore", "activity": "Crepuscular", "status": "Least Concern", "continents": "North America"},
    {"canonical": "Ailuropoda melanoleuca", "common": "Giant Panda", "aliases": ["Panda", "Panda Bear"], "habitat": "Forest, Mountains", "diet": "Herbivore", "activity": "Cathemeral", "status": "Vulnerable", "continents": "Asia"},
    {"canonical": "Ailurus fulgens", "common": "Red Panda", "aliases": ["Lesser Panda"], "habitat": "Forest, Mountains", "diet": "Herbivore", "activity": "Crepuscular", "status": "Endangered", "continents": "Asia"},
    {"canonical": "Loxodonta africana", "common": "African Savanna Elephant", "aliases": ["African Elephant", "Elephant"], "habitat": "Savannah, Grassland", "diet": "Herbivore", "activity": "Diurnal", "status": "Endangered", "continents": "Africa"},
    {"canonical": "Elephas maximus", "common": "Asian Elephant", "aliases": ["Indian Elephant", "Elephant"], "habitat": "Tropical Rainforest, Forest, Grassland", "diet": "Herbivore", "activity": "Cathemeral", "status": "Endangered", "continents": "Asia"},
    {"canonical": "Giraffa camelopardalis", "common": "Giraffe", "aliases": ["Northern Giraffe"], "habitat": "Savannah", "diet": "Herbivore", "activity": "Diurnal", "status": "Vulnerable", "continents": "Africa"},
    {"canonical": "Hippopotamus amphibius", "common": "Hippopotamus", "aliases": ["Hippo"], "habitat": "Freshwater, Wetlands, Savannah", "diet": "Herbivore", "activity": "Nocturnal", "status": "Vulnerable", "continents": "Africa"},
    {"canonical": "Ceratotherium simum", "common": "White Rhinoceros", "aliases": ["White Rhino", "Rhino"], "habitat": "Savannah, Grassland", "diet": "Herbivore", "activity": "Diurnal", "status": "Near Threatened", "continents": "Africa"},
    {"canonical": "Diceros bicornis", "common": "Black Rhinoceros", "aliases": ["Black Rhino", "Rhino"], "habitat": "Savannah, Desert", "diet": "Herbivore", "activity": "Crepuscular", "status": "Critically Endangered", "continents": "Africa"},
    {"canonical": "Equus quagga", "common": "Plains Zebra", "aliases": ["Zebra", "Common Zebra"], "habitat": "Savannah, Grassland", "diet": "Herbivore", "activity": "Diurnal", "status": "Near Threatened", "continents": "Africa"},
    {"canonical": "Gorilla gorilla", "common": "Western Gorilla", "aliases": ["Gorilla"], "habitat": "Tropical Rainforest", "diet": "Herbivore", "activity": "Diurnal", "status": "Critically Endangered", "continents": "Africa"},
    {"canonical": "Pan troglodytes", "common": "Chimpanzee", "aliases": ["Chimp"], "habitat": "Tropical Rainforest, Savannah", "diet": "Omnivore", "activity": "Diurnal", "status": "Endangered", "continents": "Africa"},
    {"canonical": "Pongo pygmaeus", "common": "Bornean Orangutan", "aliases": ["Orangutan"], "habitat": "Tropical Rainforest", "diet": "Frugivore", "activity": "Diurnal", "status": "Critically Endangered", "continents": "Asia"},
    {"canonical": "Phascolarctos cinereus", "common": "Koala", "aliases": [], "habitat": "Forest", "diet": "Herbivore", "activity": "Nocturnal", "status": "Vulnerable", "continents": "Australia"},
    {"canonical": "Osphranter rufus", "common": "Red Kangaroo", "aliases": ["Kangaroo"], "habitat": "Grassland, Desert", "diet": "Herbivore", "activity": "Crepuscular", "status": "Least Concern", "continents": "Australia"},
    {"canonical": "Ornithorhynchus anatinus", "common": "Platypus", "aliases": ["Duck-billed Platypus"], "habitat": "Freshwater", "diet": "Carnivore", "activity": "Crepuscular", "status": "Near Threatened", "continents": "Australia"},
    {"canonical": "Bradypus tridactylus", "common": "Pale-throated Sloth", "aliases": ["Three-toed Sloth", "Sloth"], "habitat": "Tropical Rainforest", "diet": "Herbivore", "activity": "Cathemeral", "status": "Least Concern", "continents": "South America"},
    {"canonical": "Orcinus orca", "common": "Orca", "aliases": ["Killer Whale"], "habitat": "Ocean", "diet": "Carnivore", "activity": "Cathemeral", "status": "Least Concern", "continents": "Oceans"},
    {"canonical": "Balaenoptera musculus", "common": "Blue Whale", "aliases": ["Whale"], "habitat": "Ocean", "diet": "Carnivore", "activity": "Cathemeral", "status": "Endangered", "continents": "Oceans"},
    {"canonical": "Megaptera novaeangliae", "common": "Humpback Whale", "aliases": ["Whale"], "habitat": "Ocean", "diet": "Carnivore", "activity": "Cathemeral", "status": "Least Concern", "continents": "Oceans"},
    {"canonical": "Tursiops truncatus", "common": "Common Bottlenose Dolphin", "aliases": ["Bottlenose Dolphin", "Dolphin"], "habitat": "Ocean, Coastal", "diet": "Piscivore", "activity": "Cathemeral", "status": "Least Concern", "continents": "Oceans"},
    {"canonical": "Physeter macrocephalus", "common": "Sperm Whale", "aliases": ["Cachalot"], "habitat": "Ocean", "diet": "Carnivore", "activity": "Cathemeral", "status": "Vulnerable", "continents": "Oceans"},
    {"canonical": "Carcharodon carcharias", "common": "Great White Shark", "aliases": ["White Shark", "Shark"], "habitat": "Ocean, Coastal", "diet": "Carnivore", "activity": "Cathemeral", "status": "Vulnerable", "continents": "Oceans"},
    {"canonical": "Rhincodon typus", "common": "Whale Shark", "aliases": ["Shark"], "habitat": "Ocean", "diet": "Carnivore", "activity": "Cathemeral", "status": "Endangered", "continents": "Oceans"},
    {"canonical": "Galeocerdo cuvier", "common": "Tiger Shark", "aliases": ["Shark"], "habitat": "Ocean, Coastal, Coral Reef", "diet": "Carnivore", "activity": "Nocturnal", "status": "Near Threatened", "continents": "Oceans"},
    {"canonical": "Carcharhinus leucas", "common": "Bull Shark", "aliases": ["Shark"], "habitat": "Coastal, Ocean, Freshwater", "diet": "Carnivore", "activity": "Cathemeral", "status": "Vulnerable", "continents": "Oceans"},
    {"canonical": "Sphyrna mokarran", "common": "Great Hammerhead", "aliases": ["Hammerhead Shark", "Shark"], "habitat": "Ocean, Coastal, Coral Reef", "diet": "Carnivore", "activity": "Nocturnal", "status": "Critically Endangered", "continents": "Oceans"},
    {"canonical": "Carcharhinus melanopterus", "common": "Blacktip Reef Shark", "aliases": ["Reef Shark", "Shark"], "habitat": "Coral Reef, Coastal", "diet": "Piscivore", "activity": "Cathemeral", "status": "Vulnerable", "continents": "Oceans"},
    {"canonical": "Ginglymostoma cirratum", "common": "Nurse Shark", "aliases": ["Shark"], "habitat": "Coral Reef, Coastal", "diet": "Carnivore", "activity": "Nocturnal", "status": "Vulnerable", "continents": "Oceans"},
    {"canonical": "Triakis semifasciata", "common": "Leopard Shark", "aliases": ["Shark"], "habitat": "Coastal, Ocean", "diet": "Carnivore", "activity": "Nocturnal", "status": "Least Concern", "continents": "Oceans"},
    {"canonical": "Mobula birostris", "common": "Giant Oceanic Manta Ray", "aliases": ["Manta Ray"], "habitat": "Ocean, Coral Reef", "diet": "Carnivore", "activity": "Diurnal", "status": "Endangered", "continents": "Oceans"},
    {"canonical": "Amphiprion ocellaris", "common": "Ocellaris Clownfish", "aliases": ["Clownfish", "Anemonefish"], "habitat": "Coral Reef", "diet": "Omnivore", "activity": "Diurnal", "status": "Least Concern", "continents": "Oceans"},
    {"canonical": "Hippocampus kuda", "common": "Spotted Seahorse", "aliases": ["Seahorse"], "habitat": "Coastal, Coral Reef", "diet": "Carnivore", "activity": "Diurnal", "status": "Vulnerable", "continents": "Oceans"},
    {"canonical": "Octopus vulgaris", "common": "Common Octopus", "aliases": ["Octopus"], "habitat": "Ocean, Coastal, Coral Reef", "diet": "Carnivore", "activity": "Nocturnal", "status": "Least Concern", "continents": "Oceans"},
    {"canonical": "Enteroctopus dofleini", "common": "Giant Pacific Octopus", "aliases": ["Octopus"], "habitat": "Ocean, Coastal", "diet": "Carnivore", "activity": "Nocturnal", "status": "Least Concern", "continents": "Oceans"},
    {"canonical": "Haliaeetus leucocephalus", "common": "Bald Eagle", "aliases": ["Eagle"], "habitat": "Coastal, Freshwater, Forest", "diet": "Piscivore", "activity": "Diurnal", "status": "Least Concern", "continents": "North America"},
    {"canonical": "Aquila chrysaetos", "common": "Golden Eagle", "aliases": ["Eagle"], "habitat": "Mountains, Grassland", "diet": "Carnivore", "activity": "Diurnal", "status": "Least Concern", "continents": "North America, Europe, Asia, Africa"},
    {"canonical": "Falco peregrinus", "common": "Peregrine Falcon", "aliases": ["Falcon"], "habitat": "Mountains, Coastal, Grassland", "diet": "Carnivore", "activity": "Diurnal", "status": "Least Concern", "continents": "North America, South America, Europe, Asia, Africa, Australia"},
    {"canonical": "Aptenodytes forsteri", "common": "Emperor Penguin", "aliases": ["Penguin"], "habitat": "Arctic & Tundra, Coastal", "diet": "Piscivore", "activity": "Diurnal", "status": "Near Threatened", "continents": "Antarctica"},
    {"canonical": "Tyto alba", "common": "Barn Owl", "aliases": ["Owl"], "habitat": "Grassland, Forest", "diet": "Carnivore", "activity": "Nocturnal", "status": "Least Concern", "continents": "North America, South America, Europe, Asia, Africa, Australia"},
    {"canonical": "Bubo scandiacus", "common": "Snowy Owl", "aliases": ["Owl"], "habitat": "Arctic & Tundra", "diet": "Carnivore", "activity": "Diurnal", "status": "Vulnerable", "continents": "North America, Europe, Asia"},
    {"canonical": "Phoenicopterus roseus", "common": "Greater Flamingo", "aliases": ["Flamingo"], "habitat": "Wetlands, Coastal", "diet": "Omnivore", "activity": "Diurnal", "status": "Least Concern", "continents": "Africa, Asia, Europe"},
    {"canonical": "Pavo cristatus", "common": "Indian Peafowl", "aliases": ["Peacock"], "habitat": "Forest", "diet": "Omnivore", "activity": "Diurnal", "status": "Least Concern", "continents": "Asia"},
    {"canonical": "Ramphastos toco", "common": "Toco Toucan", "aliases": ["Toucan"], "habitat": "Tropical Rainforest", "diet": "Frugivore", "activity": "Diurnal", "status": "Least Concern", "continents": "South America"},
    {"canonical": "Varanus komodoensis", "common": "Komodo Dragon", "aliases": [], "habitat": "Savannah, Forest", "diet": "Carnivore", "activity": "Diurnal", "status": "Endangered", "continents": "Asia"},
    {"canonical": "Ophiophagus hannah", "common": "King Cobra", "aliases": ["Cobra"], "habitat": "Tropical Rainforest, Forest", "diet": "Carnivore", "activity": "Diurnal", "status": "Vulnerable", "continents": "Asia"},
    {"canonical": "Crocodylus porosus", "common": "Saltwater Crocodile", "aliases": ["Crocodile"], "habitat": "Coastal, Wetlands, Freshwater", "diet": "Carnivore", "activity": "Cathemeral", "status": "Least Concern", "continents": "Asia, Australia"},
    {"canonical": "Alligator mississippiensis", "common": "American Alligator", "aliases": ["Alligator"], "habitat": "Wetlands, Freshwater", "diet": "Carnivore", "activity": "Nocturnal", "status": "Least Concern", "continents": "North America"},
    {"canonical": "Chelonia mydas", "common": "Green Sea Turtle", "aliases": ["Sea Turtle", "Turtle"], "habitat": "Ocean, Coral Reef, Coastal", "diet": "Herbivore", "activity": "Diurnal", "status": "Endangered", "continents": "Oceans"},
    {"canonical": "Ambystoma mexicanum", "common": "Axolotl", "aliases": ["Mexican Walking Fish"], "habitat": "Freshwater", "diet": "Carnivore", "activity": "Nocturnal", "status": "Critically Endangered", "continents": "North America"},
    {"canonical": "Agalychnis callidryas", "common": "Red-eyed Tree Frog", "aliases": ["Tree Frog"], "habitat": "Tropical Rainforest", "diet": "Insectivore", "activity": "Nocturnal", "status": "Least Concern", "continents": "North America, South America"},
    {"canonical": "Dendrobates tinctorius", "common": "Dyeing Poison Frog", "aliases": ["Poison Dart Frog"], "habitat": "Tropical Rainforest", "diet": "Insectivore", "activity": "Diurnal", "status": "Least Concern", "continents": "South America"},
    {"canonical": "Danaus plexippus", "common": "Monarch Butterfly", "aliases": ["Monarch"], "habitat": "Grassland, Forest", "diet": "Herbivore", "activity": "Diurnal", "status": "Vulnerable", "continents": "North America, South America, Australia"},
    {"canonical": "Apis mellifera", "common": "Western Honey Bee", "aliases": ["Honey Bee", "Bee"], "habitat": "Grassland, Forest", "diet": "Herbivore", "activity": "Diurnal", "status": "Least Concern", "continents": "Europe, Africa, Asia, North America, South America, Australia"},
    {"canonical": "Mantis religiosa", "common": "European Mantis", "aliases": ["Praying Mantis"], "habitat": "Grassland, Forest", "diet": "Insectivore", "activity": "Diurnal", "status": "Least Concern", "continents": "Europe, Asia, Africa, North America"},
]

# Curated iconic prehistoric / extinct species (with clean common names, ecology, popularity, and paleontological measurements).
ICONIC_PREHISTORIC_SPECIES: list[dict[str, object]] = [
    {"canonical": "Tyrannosaurus rex", "common": "Tyrannosaurus Rex", "aliases": ["T. rex", "Tyrannosaurus"], "class_name": "Reptilia", "order_name": "Saurischia", "family": "Tyrannosauridae", "habitat": "Forest, Grassland", "diet": "Carnivore", "continents": "North America", "pop": 0.90, "weight_kg": 8400.0, "length_cm": 1230.0, "lifespan_years": 28.0, "top_speed_kmh": 27.0},
    {"canonical": "Velociraptor mongoliensis", "common": "Velociraptor", "aliases": ["Raptor"], "class_name": "Reptilia", "order_name": "Saurischia", "family": "Dromaeosauridae", "habitat": "Desert, Grassland", "diet": "Carnivore", "continents": "Asia", "pop": 0.87, "weight_kg": 15.0, "length_cm": 200.0, "lifespan_years": 15.0, "top_speed_kmh": 40.0},
    {"canonical": "Triceratops horridus", "common": "Triceratops", "aliases": [], "class_name": "Reptilia", "order_name": "Ornithischia", "family": "Ceratopsidae", "habitat": "Forest, Grassland", "diet": "Herbivore", "continents": "North America", "pop": 0.86, "weight_kg": 9000.0, "length_cm": 900.0, "lifespan_years": 30.0, "top_speed_kmh": 25.0},
    {"canonical": "Stegosaurus stenops", "common": "Stegosaurus", "aliases": [], "class_name": "Reptilia", "order_name": "Ornithischia", "family": "Stegosauridae", "habitat": "Forest, Grassland", "diet": "Herbivore", "continents": "North America", "pop": 0.85, "weight_kg": 5000.0, "length_cm": 900.0, "lifespan_years": 25.0, "top_speed_kmh": 18.0},
    {"canonical": "Brachiosaurus altithorax", "common": "Brachiosaurus", "aliases": [], "class_name": "Reptilia", "order_name": "Saurischia", "family": "Brachiosauridae", "habitat": "Forest, Savannah", "diet": "Herbivore", "continents": "North America", "pop": 0.84, "weight_kg": 56000.0, "length_cm": 2200.0, "lifespan_years": 70.0, "top_speed_kmh": 15.0},
    {"canonical": "Spinosaurus aegyptiacus", "common": "Spinosaurus", "aliases": [], "class_name": "Reptilia", "order_name": "Saurischia", "family": "Spinosauridae", "habitat": "Wetlands, Freshwater", "diet": "Piscivore", "continents": "Africa", "pop": 0.84, "weight_kg": 7400.0, "length_cm": 1500.0, "lifespan_years": 30.0, "top_speed_kmh": 24.0},
    {"canonical": "Allosaurus fragilis", "common": "Allosaurus", "aliases": [], "class_name": "Reptilia", "order_name": "Saurischia", "family": "Allosauridae", "habitat": "Grassland, Forest", "diet": "Carnivore", "continents": "North America", "pop": 0.82, "weight_kg": 2300.0, "length_cm": 970.0, "lifespan_years": 25.0, "top_speed_kmh": 34.0},
    {"canonical": "Diplodocus carnegii", "common": "Diplodocus", "aliases": [], "class_name": "Reptilia", "order_name": "Saurischia", "family": "Diplodocidae", "habitat": "Grassland, Forest", "diet": "Herbivore", "continents": "North America", "pop": 0.82, "weight_kg": 15000.0, "length_cm": 2600.0, "lifespan_years": 60.0, "top_speed_kmh": 16.0},
    {"canonical": "Ankylosaurus magniventris", "common": "Ankylosaurus", "aliases": [], "class_name": "Reptilia", "order_name": "Ornithischia", "family": "Ankylosauridae", "habitat": "Forest, Coastal", "diet": "Herbivore", "continents": "North America", "pop": 0.81, "weight_kg": 6000.0, "length_cm": 800.0, "lifespan_years": 30.0, "top_speed_kmh": 10.0},
    {"canonical": "Parasaurolophus walkeri", "common": "Parasaurolophus", "aliases": [], "class_name": "Reptilia", "order_name": "Ornithischia", "family": "Hadrosauridae", "habitat": "Wetlands, Forest", "diet": "Herbivore", "continents": "North America", "pop": 0.79, "weight_kg": 2500.0, "length_cm": 950.0, "lifespan_years": 20.0, "top_speed_kmh": 35.0},
    {"canonical": "Iguanodon bernissartensis", "common": "Iguanodon", "aliases": [], "class_name": "Reptilia", "order_name": "Ornithischia", "family": "Iguanodontidae", "habitat": "Forest, Wetlands", "diet": "Herbivore", "continents": "Europe", "pop": 0.78, "weight_kg": 3500.0, "length_cm": 1000.0, "lifespan_years": 25.0, "top_speed_kmh": 24.0},
    {"canonical": "Carnotaurus sastrei", "common": "Carnotaurus", "aliases": [], "class_name": "Reptilia", "order_name": "Saurischia", "family": "Abelisauridae", "habitat": "Grassland, Savannah", "diet": "Carnivore", "continents": "South America", "pop": 0.78, "weight_kg": 1600.0, "length_cm": 800.0, "lifespan_years": 20.0, "top_speed_kmh": 48.0},
    {"canonical": "Giganotosaurus carolinii", "common": "Giganotosaurus", "aliases": [], "class_name": "Reptilia", "order_name": "Saurischia", "family": "Carcharodontosauridae", "habitat": "Grassland, Forest", "diet": "Carnivore", "continents": "South America", "pop": 0.78, "weight_kg": 8000.0, "length_cm": 1300.0, "lifespan_years": 28.0, "top_speed_kmh": 30.0},
    {"canonical": "Dilophosaurus wetherilli", "common": "Dilophosaurus", "aliases": [], "class_name": "Reptilia", "order_name": "Saurischia", "family": "Dilophosauridae", "habitat": "Forest, Freshwater", "diet": "Carnivore", "continents": "North America", "pop": 0.77, "weight_kg": 400.0, "length_cm": 700.0, "lifespan_years": 18.0, "top_speed_kmh": 38.0},
    {"canonical": "Archaeopteryx lithographica", "common": "Archaeopteryx", "aliases": [], "class_name": "Aves", "order_name": "Archaeopterygiformes", "family": "Archaeopterygidae", "habitat": "Coastal, Forest", "diet": "Carnivore", "continents": "Europe", "pop": 0.80, "weight_kg": 0.9, "length_cm": 50.0, "wingspan_cm": 60.0},
    {"canonical": "Deinonychus antirrhopus", "common": "Deinonychus", "aliases": [], "class_name": "Reptilia", "order_name": "Saurischia", "family": "Dromaeosauridae", "habitat": "Forest, Wetlands", "diet": "Carnivore", "continents": "North America", "pop": 0.76, "weight_kg": 73.0, "length_cm": 340.0, "top_speed_kmh": 40.0},
    {"canonical": "Therizinosaurus cheloniformis", "common": "Therizinosaurus", "aliases": [], "class_name": "Reptilia", "order_name": "Saurischia", "family": "Therizinosauridae", "habitat": "Forest, Wetlands", "diet": "Herbivore", "continents": "Asia", "pop": 0.76, "weight_kg": 5000.0, "length_cm": 1000.0},
    {"canonical": "Pachycephalosaurus wyomingensis", "common": "Pachycephalosaurus", "aliases": [], "class_name": "Reptilia", "order_name": "Ornithischia", "family": "Pachycephalosauridae", "habitat": "Forest, Grassland", "diet": "Herbivore", "continents": "North America", "pop": 0.75, "weight_kg": 450.0, "length_cm": 450.0},
    {"canonical": "Apatosaurus ajax", "common": "Apatosaurus", "aliases": ["Brontosaurus"], "class_name": "Reptilia", "order_name": "Saurischia", "family": "Diplodocidae", "habitat": "Forest, Grassland", "diet": "Herbivore", "continents": "North America", "pop": 0.79, "weight_kg": 22000.0, "length_cm": 2300.0, "lifespan_years": 70.0},
    {"canonical": "Baryonyx walkeri", "common": "Baryonyx", "aliases": [], "class_name": "Reptilia", "order_name": "Saurischia", "family": "Spinosauridae", "habitat": "Wetlands, Freshwater", "diet": "Piscivore", "continents": "Europe", "pop": 0.75, "weight_kg": 1700.0, "length_cm": 900.0},
    {"canonical": "Compsognathus longipes", "common": "Compsognathus", "aliases": [], "class_name": "Reptilia", "order_name": "Saurischia", "family": "Compsognathidae", "habitat": "Coastal, Forest", "diet": "Carnivore", "continents": "Europe", "pop": 0.74, "weight_kg": 3.0, "length_cm": 100.0, "top_speed_kmh": 64.0},
    {"canonical": "Gallimimus bullatus", "common": "Gallimimus", "aliases": [], "class_name": "Reptilia", "order_name": "Saurischia", "family": "Ornithomimidae", "habitat": "Grassland, Desert", "diet": "Omnivore", "continents": "Asia", "pop": 0.74, "weight_kg": 440.0, "length_cm": 600.0, "top_speed_kmh": 55.0},
    {"canonical": "Pteranodon longiceps", "common": "Pteranodon", "aliases": ["Pterosaur"], "class_name": "Reptilia", "order_name": "Pterosauria", "family": "Pteranodontidae", "habitat": "Coastal, Ocean", "diet": "Piscivore", "continents": "North America", "pop": 0.81, "weight_kg": 35.0, "wingspan_cm": 650.0, "top_speed_kmh": 50.0},
    {"canonical": "Quetzalcoatlus northropi", "common": "Quetzalcoatlus", "aliases": ["Pterosaur"], "class_name": "Reptilia", "order_name": "Pterosauria", "family": "Azhdarchidae", "habitat": "Grassland, Wetlands", "diet": "Carnivore", "continents": "North America", "pop": 0.79, "weight_kg": 220.0, "wingspan_cm": 1050.0, "top_speed_kmh": 80.0},
    {"canonical": "Pterodactylus antiquus", "common": "Pterodactylus", "aliases": ["Pterodactyl"], "class_name": "Reptilia", "order_name": "Pterosauria", "family": "Pterodactylidae", "habitat": "Coastal", "diet": "Piscivore", "continents": "Europe", "pop": 0.78, "weight_kg": 2.0, "wingspan_cm": 104.0},
    {"canonical": "Mosasaurus hoffmannii", "common": "Mosasaurus", "aliases": [], "class_name": "Squamata", "order_name": "Squamata", "family": "Mosasauridae", "habitat": "Ocean", "diet": "Carnivore", "continents": "Oceans", "pop": 0.82, "weight_kg": 15000.0, "length_cm": 1500.0, "top_speed_kmh": 45.0},
    {"canonical": "Plesiosaurus dolichodeirus", "common": "Plesiosaurus", "aliases": ["Plesiosaur"], "class_name": "Reptilia", "order_name": "Plesiosauria", "family": "Plesiosauridae", "habitat": "Ocean", "diet": "Piscivore", "continents": "Oceans", "pop": 0.80, "weight_kg": 450.0, "length_cm": 350.0},
    {"canonical": "Ichthyosaurus communis", "common": "Ichthyosaurus", "aliases": ["Ichthyosaur"], "class_name": "Reptilia", "order_name": "Ichthyosauria", "family": "Ichthyosauridae", "habitat": "Ocean", "diet": "Piscivore", "continents": "Oceans", "pop": 0.78, "weight_kg": 100.0, "length_cm": 250.0, "top_speed_kmh": 40.0},
    {"canonical": "Liopleurodon ferox", "common": "Liopleurodon", "aliases": [], "class_name": "Reptilia", "order_name": "Plesiosauria", "family": "Pliosauridae", "habitat": "Ocean", "diet": "Carnivore", "continents": "Oceans", "pop": 0.77, "weight_kg": 2500.0, "length_cm": 650.0},
    {"canonical": "Elasmosaurus platyurus", "common": "Elasmosaurus", "aliases": [], "class_name": "Reptilia", "order_name": "Plesiosauria", "family": "Elasmosauridae", "habitat": "Ocean", "diet": "Piscivore", "continents": "Oceans", "pop": 0.76, "weight_kg": 2000.0, "length_cm": 1030.0},
    {"canonical": "Otodus megalodon", "common": "Megalodon", "aliases": ["Megalodon Shark"], "class_name": "Elasmobranchii", "order_name": "Lamniformes", "family": "Otodontidae", "habitat": "Ocean", "diet": "Carnivore", "continents": "Oceans", "pop": 0.86, "weight_kg": 50000.0, "length_cm": 1600.0, "lifespan_years": 90.0, "top_speed_kmh": 35.0},
    {"canonical": "Dunkleosteus terrelli", "common": "Dunkleosteus", "aliases": [], "class_name": "Placodermi", "order_name": "Arthrodira", "family": "Dunkleosteidae", "habitat": "Ocean", "diet": "Carnivore", "continents": "Oceans", "pop": 0.78, "weight_kg": 1000.0, "length_cm": 410.0},
    {"canonical": "Dimetrodon grandis", "common": "Dimetrodon", "aliases": [], "class_name": "Synapsida", "order_name": "Pelycosauria", "family": "Sphenacodontidae", "habitat": "Wetlands, Desert", "diet": "Carnivore", "continents": "North America", "pop": 0.79, "weight_kg": 250.0, "length_cm": 330.0},
    {"canonical": "Mammuthus primigenius", "common": "Woolly Mammoth", "aliases": ["Mammoth"], "class_name": "Mammalia", "order_name": "Proboscidea", "family": "Elephantidae", "habitat": "Arctic & Tundra, Grassland", "diet": "Herbivore", "continents": "North America, Europe, Asia", "pop": 0.85, "weight_kg": 6000.0, "length_cm": 340.0, "lifespan_years": 60.0},
    {"canonical": "Smilodon fatalis", "common": "Saber-toothed Cat", "aliases": ["Smilodon", "Sabre-toothed Tiger"], "class_name": "Mammalia", "order_name": "Carnivora", "family": "Felidae", "habitat": "Grassland, Forest", "diet": "Carnivore", "continents": "North America, South America", "pop": 0.83, "weight_kg": 220.0, "length_cm": 175.0, "lifespan_years": 15.0, "top_speed_kmh": 50.0},
    {"canonical": "Megatherium americanum", "common": "Giant Ground Sloth", "aliases": ["Megatherium"], "class_name": "Mammalia", "order_name": "Pilosa", "family": "Megatheriidae", "habitat": "Grassland, Forest", "diet": "Herbivore", "continents": "South America", "pop": 0.76, "weight_kg": 4000.0, "length_cm": 600.0},
    {"canonical": "Coelodonta antiquitatis", "common": "Woolly Rhinoceros", "aliases": [], "class_name": "Mammalia", "order_name": "Perissodactyla", "family": "Rhinocerotidae", "habitat": "Arctic & Tundra, Grassland", "diet": "Herbivore", "continents": "Europe, Asia", "pop": 0.75, "weight_kg": 2000.0, "length_cm": 360.0},
    {"canonical": "Aenocyon dirus", "common": "Dire Wolf", "aliases": ["Canis dirus"], "class_name": "Mammalia", "order_name": "Carnivora", "family": "Canidae", "habitat": "Grassland, Forest", "diet": "Carnivore", "continents": "North America, South America", "pop": 0.80, "weight_kg": 68.0, "length_cm": 150.0, "top_speed_kmh": 55.0},
    {"canonical": "Titanoboa cerrejonensis", "common": "Titanoboa", "aliases": [], "class_name": "Squamata", "order_name": "Squamata", "family": "Boidae", "habitat": "Tropical Rainforest, Wetlands", "diet": "Carnivore", "continents": "South America", "pop": 0.78, "weight_kg": 1135.0, "length_cm": 1300.0},
    {"canonical": "Sarcosuchus imperator", "common": "Sarcosuchus", "aliases": ["SuperCroc"], "class_name": "Crocodylia", "order_name": "Crocodylia", "family": "Pholidosauridae", "habitat": "Freshwater, Wetlands", "diet": "Carnivore", "continents": "Africa", "pop": 0.76, "weight_kg": 3500.0, "length_cm": 950.0},
    {"canonical": "Anomalocaris canadensis", "common": "Anomalocaris", "aliases": [], "class_name": "Dinocaridida", "order_name": "Radiodonta", "family": "Anomalocarididae", "habitat": "Ocean", "diet": "Carnivore", "continents": "Oceans", "pop": 0.75, "length_cm": 38.0},
    {"canonical": "Tiktaalik roseae", "common": "Tiktaalik", "aliases": [], "class_name": "Sarcopterygii", "order_name": "Elpistostegalia", "family": "Elpistostegidae", "habitat": "Freshwater, Wetlands", "diet": "Carnivore", "continents": "North America", "pop": 0.74, "length_cm": 270.0},
    {"canonical": "Raphus cucullatus", "common": "Dodo", "aliases": [], "class_name": "Aves", "order_name": "Columbiformes", "family": "Columbidae", "habitat": "Forest, Coastal", "diet": "Frugivore", "continents": "Africa", "pop": 0.84, "weight_kg": 14.0, "length_cm": 100.0},
    {"canonical": "Thylacinus cynocephalus", "common": "Thylacine", "aliases": ["Tasmanian Tiger", "Tasmanian Wolf"], "class_name": "Mammalia", "order_name": "Dasyuromorphia", "family": "Thylacinidae", "habitat": "Forest, Grassland", "diet": "Carnivore", "continents": "Australia", "pop": 0.82, "weight_kg": 25.0, "length_cm": 130.0, "lifespan_years": 7.0},
]


def http_get_json(url: str, timeout: int = 20, retries: int = 3) -> dict | list | None:
    """GET JSON with User-Agent and exponential backoff on transient failures."""
    req = urllib.request.Request(
        url,
        headers={"User-Agent": USER_AGENT, "Accept": "application/json"},
    )
    for attempt in range(retries):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as err:
            if err.code in (429, 502, 503, 504) and attempt + 1 < retries:
                time.sleep(1.5 * (attempt + 1))
                continue
            return None
        except Exception:
            if attempt + 1 < retries:
                time.sleep(1.0 * (attempt + 1))
                continue
            return None
    return None


def strip_html(value: str | None) -> str:
    if not value:
        return ""
    cleaned = HTML_TAG_RE.sub("", html.unescape(value))
    return " ".join(cleaned.split()).strip()


def is_clean_latin_name(value: str | None) -> bool:
    """Return True if value is readable Latin text without mojibake or non-Latin scripts."""
    if not value:
        return False
    text = value.strip()
    if len(text) < 2 or len(text) > 90:
        return False
    if "\ufffd" in text or "Ã" in text or "â€" in text:
        return False
    has_letter = False
    for ch in text:
        if ch.isalpha():
            has_letter = True
            cat = unicodedata.name(ch, "")
            if "LATIN" not in cat:
                return False
        elif ch not in " -'.,()&":
            return False
    return has_letter


def extract_canonical_binomial(raw_name: str | None) -> str | None:
    """Extract strict 'Genus species' binomial or return None."""
    if not raw_name:
        return None
    parts = raw_name.strip().split()
    if len(parts) < 2:
        return None
    candidate = f"{parts[0]} {parts[1]}"
    if BINOMIAL_RE.match(candidate):
        return candidate
    return None


def clean_common_name(raw_common: str | None, canonical: str) -> str | None:
    """Validate and normalize a common name; reject junk or raw Latin binomials."""
    if not raw_common:
        return None
    name = " ".join(raw_common.strip().split())
    if not is_clean_latin_name(name):
        return None
    if name.lower() == canonical.lower():
        return None
    if name.lower() in ("test animal", "animalia", "unknown", "none", "n/a"):
        return None
    # Title-case all-lowercase names cleanly without mangling apostrophes/hyphens.
    if name.islower():
        name = " ".join(w[:1].upper() + w[1:] for w in name.split())
    return name


def normalize_open_license(raw_license: str | None) -> str | None:
    """Return normalized open license string or None if unlicensed / all-rights-reserved."""
    if not raw_license:
        return None
    low = raw_license.strip().lower()
    if not low or "all rights reserved" in low or low == "none":
        return None
    if low in OPEN_LICENSE_MAP:
        return OPEN_LICENSE_MAP[low]
    if "cc0" in low or "zero" in low:
        return "CC0 1.0"
    if "public domain" in low or low.startswith("pd"):
        return "Public Domain"
    if "cc-by-nc-nd" in low or "by-nc-nd" in low:
        return "CC BY-NC-ND 4.0"
    if "cc-by-nc-sa" in low or "by-nc-sa" in low:
        return "CC BY-NC-SA 4.0"
    if "cc-by-nc" in low or "by-nc" in low:
        return "CC BY-NC 4.0"
    if "cc-by-nd" in low or "by-nd" in low:
        return "CC BY-ND 4.0"
    if "cc-by-sa" in low or "by-sa" in low:
        return "CC BY-SA 4.0"
    if "cc-by" in low or "cc by" in low or "/by/" in low:
        return "CC BY 4.0"
    return None


def is_rejected_image(url: str, title: str = "", description: str = "") -> bool:
    """Reject skeletons, museum specimens, diagrams, maps, and text/document scans."""
    combined = f"{url} {title} {description}".lower()
    if any(url.lower().split("?")[0].endswith(ext) for ext in FORBIDDEN_IMAGE_EXTENSIONS):
        return True
    for token in FORBIDDEN_IMAGE_TOKENS:
        if token in combined:
            return True
    return False


def has_life_reconstruction_hint(title: str, description: str = "") -> bool:
    combined = f"{title} {description}".lower()
    return any(hint in combined for hint in LIFE_RECONSTRUCTION_HINTS)


def infer_ecology(
    class_name: str | None,
    order_name: str | None,
    family: str | None,
    is_extinct: bool,
) -> tuple[str, str, str, str, str]:
    """Infer clean fallback (habitat, diet, activity_pattern, conservation_status, continents)."""
    cls = (class_name or "").lower()
    ord_ = (order_name or "").lower()
    fam = (family or "").lower()

    status = "Extinct" if is_extinct else "Least Concern"
    activity = "Diurnal"
    continents = "Oceans" if cls in (
        "actinopterygii", "elasmobranchii", "chondrichthyes", "cephalopoda",
        "anthozoa", "scyphozoa", "hydrozoa", "asteroidea", "echinoidea",
        "placodermi", "trilobita", "dinocaridida", "malacostraca", "bivalvia",
    ) else "Africa, Asia, Europe, North America"

    if cls in ("elasmobranchii", "chondrichthyes", "placodermi"):
        return ("Ocean, Coastal", "Carnivore", "Cathemeral", status, "Oceans")
    if cls in ("actinopterygii", "sarcopterygii"):
        return ("Ocean, Freshwater", "Omnivore", "Diurnal", status, "Oceans")
    if cls in ("cephalopoda", "anthozoa", "scyphozoa", "hydrozoa", "asteroidea", "echinoidea", "trilobita", "dinocaridida"):
        return ("Ocean, Coral Reef", "Carnivore", "Cathemeral", status, "Oceans")
    if cls in ("malacostraca", "bivalvia"):
        return ("Coastal, Ocean", "Omnivore", "Nocturnal", status, "Oceans")
    if cls == "gastropoda":
        return ("Forest, Coastal", "Herbivore", "Nocturnal", status, continents)
    if cls == "amphibia":
        return ("Freshwater, Tropical Rainforest", "Insectivore", "Nocturnal", status, continents)
    if cls == "arachnida":
        return ("Forest, Grassland", "Insectivore", "Nocturnal", status, continents)
    if cls == "insecta":
        if ord_ in ("lepidoptera", "hymenoptera"):
            return ("Grassland, Forest", "Herbivore", "Diurnal", status, continents)
        return ("Forest, Grassland", "Omnivore", "Diurnal", status, continents)
    if cls == "aves":
        if ord_ in ("strigiformes",):
            return ("Forest, Grassland", "Carnivore", "Nocturnal", status, continents)
        if ord_ in ("accipitriformes", "falconiformes"):
            return ("Mountains, Forest", "Carnivore", "Diurnal", status, continents)
        if ord_ in ("sphenisciformes", "pelecaniformes", "charadriiformes", "procellariiformes"):
            return ("Coastal, Ocean", "Piscivore", "Diurnal", status, "Oceans")
        return ("Forest, Wetlands", "Omnivore", "Diurnal", status, continents)
    if cls in ("reptilia", "squamata", "testudines", "crocodylia"):
        if ord_ in ("plesiosauria", "ichthyosauria") or "mosasaur" in fam:
            return ("Ocean", "Carnivore", "Cathemeral", status, "Oceans")
        if ord_ == "pterosauria":
            return ("Coastal", "Piscivore", "Diurnal", status, continents)
        if ord_ == "ornithischia":
            return ("Forest, Grassland", "Herbivore", "Diurnal", status, continents)
        if ord_ == "saurischia":
            if any(k in fam for k in ("sauropod", "diplodoc", "brachiosaur", "titanosaur", "camarasaur")):
                return ("Forest, Grassland", "Herbivore", "Diurnal", status, continents)
            return ("Forest, Grassland", "Carnivore", "Diurnal", status, continents)
        if cls == "crocodylia":
            return ("Freshwater, Wetlands", "Carnivore", "Cathemeral", status, continents)
        if cls == "testudines":
            return ("Freshwater, Coastal", "Omnivore", "Diurnal", status, continents)
        return ("Forest, Desert", "Carnivore", "Diurnal", status, continents)
    if cls == "mammalia":
        if ord_ in ("cetacea",):
            return ("Ocean", "Carnivore", "Cathemeral", status, "Oceans")
        if ord_ in ("chiroptera",):
            return ("Forest, Mountains", "Insectivore", "Nocturnal", status, continents)
        if ord_ in ("carnivora",):
            return ("Forest, Grassland", "Carnivore", "Crepuscular", status, continents)
        if ord_ in ("artiodactyla", "perissodactyla", "proboscidea", "lagomorpha"):
            return ("Grassland, Forest", "Herbivore", "Diurnal", status, continents)
        if ord_ in ("primates",):
            return ("Tropical Rainforest, Forest", "Omnivore", "Diurnal", status, "Africa, Asia, South America")
        return ("Forest, Grassland", "Omnivore", "Nocturnal", status, continents)
    return ("Forest, Grassland", "Omnivore", activity, status, continents)


def fetch_inat_clades() -> dict[str, dict]:
    """Fetch top extant Animalia species from iNaturalist (cached locally)."""
    cache_path = CACHE_DIR / "inat_clades.json"
    if cache_path.exists():
        print(f"[cache] Loading iNaturalist clades from {cache_path}")
        return json.loads(cache_path.read_text(encoding="utf-8"))

    species_map: dict[str, dict] = {}
    for clade_name, taxon_id, pages in INAT_CLADE_TARGETS:
        print(f"[iNat] Fetching top {clade_name} (taxon_id={taxon_id}, {pages} pages)...")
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
                    med_url = None
                    lic = None
                    credit = None
                else:
                    # Ensure medium_url (not original)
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

    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    cache_path.write_text(json.dumps(species_map), encoding="utf-8")
    print(f"[iNat] Cached {len(species_map)} unique extant species.")
    return species_map


def fetch_inat_single(canonical: str) -> dict | None:
    """Fetch a single taxon from iNaturalist by exact canonical name."""
    url = (
        f"https://api.inaturalist.org/v1/taxa?q={urllib.parse.quote(canonical)}"
        f"&rank=species&is_active=true&per_page=5&locale=en"
    )
    payload = http_get_json(url, timeout=20)
    if not isinstance(payload, dict):
        return None
    for item in payload.get("results") or []:
        name = extract_canonical_binomial(item.get("name"))
        if name and name.lower() == canonical.lower():
            photo = item.get("default_photo") or {}
            lic = normalize_open_license(photo.get("license_code"))
            med_url = photo.get("medium_url") or ""
            credit = strip_html(photo.get("attribution"))
            if not lic or not med_url or is_rejected_image(med_url, credit):
                med_url, lic, credit = None, None, None
            else:
                med_url = med_url.replace("/original.", "/medium.").replace("/large.", "/medium.")
            return {
                "canonical_name": name,
                "common_name": clean_common_name(item.get("preferred_common_name"), name),
                "inat_taxon_id": item.get("id"),
                "observations_count": int(item.get("observations_count") or 0),
                "image_url": med_url,
                "image_license": lic,
                "image_credit": credit or ("iNaturalist contributor" if med_url else None),
                "image_source": "iNaturalist" if med_url else None,
            }
    return None


def fetch_wikimedia_checked_image(
    canonical: str,
    is_extinct: bool,
    common_name: str | None = None,
) -> tuple[str | None, str | None, str | None, str | None]:
    """Fetch a checked medium-size (640px) open-licensed photo or life reconstruction from Wikimedia Commons."""
    genus = canonical.split()[0]
    if is_extinct:
        queries = [
            f"{canonical} restoration",
            f"{genus} life restoration",
            f"{genus} paleoart",
            f"{genus} reconstruction",
            f"{genus} NT",
            f"{genus} DB",
            f"{genus} BW",
        ]
        if common_name and common_name.lower() != genus.lower():
            queries.append(f"{common_name} restoration")
    else:
        queries = [canonical]
        if common_name:
            queries.append(common_name)

    for q in queries:
        search_url = (
            "https://commons.wikimedia.org/w/api.php?action=query"
            "&generator=search&gsrnamespace=6&gsrlimit=12"
            f"&gsrsearch={urllib.parse.quote(q)}"
            "&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=640&format=json"
        )
        payload = http_get_json(search_url, timeout=20)
        if not isinstance(payload, dict):
            continue
        pages = (payload.get("query") or {}).get("pages") or {}
        scored_candidates: list[tuple[int, str, str, str]] = []
        for page in pages.values():
            title = page.get("title") or ""
            infos = page.get("imageinfo") or []
            if not infos:
                continue
            info = infos[0]
            thumb_url = info.get("thumburl") or info.get("url") or ""
            orig_url = info.get("url") or ""
            if not thumb_url:
                continue
            meta = info.get("extmetadata") or {}
            desc = strip_html((meta.get("ImageDescription") or {}).get("value"))
            artist = strip_html((meta.get("Artist") or {}).get("value")) or title.replace("File:", "")
            lic_raw = (meta.get("LicenseShortName") or {}).get("value") or (meta.get("License") or {}).get("value") or ""
            lic = normalize_open_license(lic_raw)
            if not lic:
                continue
            if is_rejected_image(orig_url, title, desc) or is_rejected_image(thumb_url, title, desc):
                continue

            genus_low = genus.lower()
            title_low = title.lower()
            common_low = (common_name or "").lower()
            if (
                genus_low not in title_low
                and genus_low not in desc.lower()
                and (not common_low or common_low not in title_low)
            ):
                continue

            score = 0
            if is_extinct:
                if has_life_reconstruction_hint(title, desc):
                    score += 100
                elif any(k in title_low for k in ("model", "sculpture", "painting", "drawing", "artist", "sergiodlarosa", "knight", "zdenek", "burian")):
                    score += 75
                else:
                    # Skip ambiguous non-restoration files for extinct species so skeletons never sneak in
                    continue
            else:
                if canonical.lower().replace(" ", "_") in title_low or canonical.lower() in title_low:
                    score += 50
                if genus_low in title_low:
                    score += 20

            scored_candidates.append((score, thumb_url, lic, artist[:180]))

        if scored_candidates:
            scored_candidates.sort(key=lambda x: x[0], reverse=True)
            _, best_url, best_lic, best_credit = scored_candidates[0]
            return (best_url, best_lic, best_credit, "Wikimedia Commons")

    return (None, None, None, None)


def fetch_wikipedia_batch(names: list[str]) -> dict[str, dict]:
    """Fetch 2-sentence summaries, URLs, and 640px pageimages from Wikipedia in batches of 20 (MediaWiki exlimit max)."""
    cache_path = CACHE_DIR / "wikipedia_batch_cache.json"
    cache: dict[str, dict | None] = {}
    if cache_path.exists():
        cache = json.loads(cache_path.read_text(encoding="utf-8"))

    # Refetch entries that were missing OR had a URL from the 50-title pass but hit MediaWiki's exlimit=20 cap
    missing = [
        n
        for n in names
        if n.lower() not in cache
        or (isinstance(cache.get(n.lower()), dict) and cache[n.lower()].get("wikipedia_url") and not cache[n.lower()].get("summary"))
    ]
    if missing:
        batches = [missing[i : i + 20] for i in range(0, len(missing), 20)]
        print(f"[Wikipedia] Fetching summaries + thumbnails for {len(missing)} species ({len(batches)} batches of 20, 6 workers)...")

        def fetch_one_batch(batch: list[str]) -> dict[str, dict | None]:
            titles_param = "|".join(batch)
            url = (
                "https://en.wikipedia.org/w/api.php?action=query"
                "&prop=extracts|pageimages|info&exintro=1&explaintext=1&exsentences=2&exlimit=20"
                "&pithumbsize=640&inprop=url&redirects=1&format=json"
                f"&titles={urllib.parse.quote(titles_param)}"
            )
            payload = http_get_json(url, timeout=25)
            out: dict[str, dict | None] = {n.lower(): None for n in batch}
            if not isinstance(payload, dict):
                return out
            query = payload.get("query") or {}

            # Follow normalized + redirect chains back to original requested names
            norm_map: dict[str, str] = {}
            for item in query.get("normalized") or []:
                norm_map[item.get("from", "")] = item.get("to", "")
            redir_map: dict[str, str] = {}
            for item in query.get("redirects") or []:
                redir_map[item.get("from", "")] = item.get("to", "")

            pages_by_title: dict[str, dict] = {}
            for page in (query.get("pages") or {}).values():
                if page.get("missing") is not None or not page.get("title"):
                    continue
                pages_by_title[page["title"]] = page

            for req_name in batch:
                cur = norm_map.get(req_name, req_name)
                cur = redir_map.get(cur, cur)
                page = pages_by_title.get(cur)
                if not page:
                    continue
                extract = " ".join((page.get("extract") or "").split()).strip()
                if len(extract) > 480:
                    extract = extract[:477].rsplit(" ", 1)[0] + "..."
                thumb = (page.get("thumbnail") or {}).get("source")
                pageimage = page.get("pageimage")
                fullurl = page.get("fullurl")
                out[req_name.lower()] = {
                    "summary": extract or None,
                    "wikipedia_url": fullurl,
                    "thumb_url": thumb,
                    "pageimage": pageimage,
                }
            return out

        done_batches = 0
        with ThreadPoolExecutor(max_workers=6) as pool:
            futures = [pool.submit(fetch_one_batch, b) for b in batches]
            for fut in as_completed(futures):
                try:
                    batch_res = fut.result()
                    cache.update(batch_res)
                except Exception:
                    pass
                done_batches += 1
                if done_batches % 25 == 0 or done_batches == len(batches):
                    print(f"  [Wikipedia] {done_batches}/{len(batches)} batches complete")

        CACHE_DIR.mkdir(parents=True, exist_ok=True)
        cache_path.write_text(json.dumps(cache), encoding="utf-8")

    return {k: v for k, v in cache.items() if v}


def fetch_commons_file_licenses(filenames: list[str]) -> dict[str, dict]:
    """Resolve exact Wikimedia Commons license and artist credit in batches of 50 filenames."""
    cache_path = CACHE_DIR / "commons_license_cache.json"
    cache: dict[str, dict | None] = {}
    if cache_path.exists():
        cache = json.loads(cache_path.read_text(encoding="utf-8"))

    unique_files = sorted({f for f in filenames if f and f not in cache})
    if unique_files:
        batches = [unique_files[i : i + 50] for i in range(0, len(unique_files), 50)]
        print(f"[Commons] Resolving licenses & credits for {len(unique_files)} Wikipedia thumbnails ({len(batches)} batches)...")

        def fetch_one_batch(batch: list[str]) -> dict[str, dict | None]:
            titles = "|".join(f"File:{name}" for name in batch)
            url = (
                "https://commons.wikimedia.org/w/api.php?action=query"
                "&prop=imageinfo&iiprop=url|extmetadata&format=json"
                f"&titles={urllib.parse.quote(titles)}"
            )
            payload = http_get_json(url, timeout=25)
            out: dict[str, dict | None] = {name: None for name in batch}
            if not isinstance(payload, dict):
                return out
            query = payload.get("query") or {}
            norm_map = {item.get("from", ""): item.get("to", "") for item in (query.get("normalized") or [])}
            pages_by_title = {
                page.get("title", ""): page
                for page in (query.get("pages") or {}).values()
                if page.get("imageinfo")
            }
            for fname in batch:
                title_key = norm_map.get(f"File:{fname}", f"File:{fname}")
                page = pages_by_title.get(title_key) or pages_by_title.get(f"File:{fname.replace('_', ' ')}")
                if not page:
                    continue
                info = (page.get("imageinfo") or [{}])[0]
                meta = info.get("extmetadata") or {}
                lic_raw = (meta.get("LicenseShortName") or {}).get("value") or (meta.get("License") or {}).get("value") or ""
                lic = normalize_open_license(lic_raw)
                desc = strip_html((meta.get("ImageDescription") or {}).get("value"))
                artist = strip_html((meta.get("Artist") or {}).get("value")) or fname.replace("_", " ")
                if lic:
                    out[fname] = {
                        "image_license": lic,
                        "image_credit": artist[:180],
                        "description": desc[:240],
                    }
            return out

        with ThreadPoolExecutor(max_workers=6) as pool:
            futures = [pool.submit(fetch_one_batch, b) for b in batches]
            for fut in as_completed(futures):
                try:
                    cache.update(fut.result())
                except Exception:
                    pass

        CACHE_DIR.mkdir(parents=True, exist_ok=True)
        cache_path.write_text(json.dumps(cache), encoding="utf-8")

    return {k: v for k, v in cache.items() if v}


def normalize_iucn_label(raw: str | None) -> str | None:
    if not raw:
        return None
    low = raw.strip().lower()
    mapping = {
        "least concern": "Least Concern",
        "near threatened": "Near Threatened",
        "vulnerable": "Vulnerable",
        "endangered": "Endangered",
        "critically endangered": "Critically Endangered",
        "extinct": "Extinct",
        "extinct in the wild": "Extinct",
        "data deficient": "Data Deficient",
    }
    return mapping.get(low)


def fetch_wikidata_traits_batch(names: list[str]) -> dict[str, dict]:
    """Fetch Wikidata Q-IDs, official IUCN status, mass, length, wingspan, lifespan, and speed (CC0 1.0)."""
    cache_path = CACHE_DIR / "wikidata_traits_cache.json"
    cache: dict[str, dict | None] = {}
    if cache_path.exists():
        cache = json.loads(cache_path.read_text(encoding="utf-8"))

    missing = [n for n in names if n.lower() not in cache]
    if missing:
        batches = [missing[i : i + 180] for i in range(0, len(missing), 180)]
        print(f"[Wikidata] Querying SPARQL traits + official IUCN for {len(missing)} species ({len(batches)} batches, 3 workers)...")

        def fetch_one_batch(batch: list[str]) -> dict[str, dict | None]:
            values = " ".join('"' + n.replace('"', "") + '"' for n in batch)
            sparql = (
                "SELECT ?taxon ?item ?iucnLabel ?mass ?length ?wingspan ?lifespan ?speed WHERE { "
                f"VALUES ?taxon {{ {values} }} "
                "?item wdt:P225 ?taxon . "
                "OPTIONAL { ?item wdt:P141 ?iucn . } "
                "OPTIONAL { ?item p:P2067/psn:P2067/wikibase:quantityAmount ?mass . } "
                "OPTIONAL { ?item p:P2043/psn:P2043/wikibase:quantityAmount ?length . } "
                "OPTIONAL { ?item p:P2050/psn:P2050/wikibase:quantityAmount ?wingspan . } "
                "OPTIONAL { ?item p:P2250/psn:P2250/wikibase:quantityAmount ?lifespan . } "
                "OPTIONAL { ?item p:P2052/psn:P2052/wikibase:quantityAmount ?speed . } "
                'SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } '
                "}"
            )
            url = "https://query.wikidata.org/sparql?format=json&query=" + urllib.parse.quote(sparql)
            req = urllib.request.Request(
                url,
                headers={
                    "User-Agent": USER_AGENT,
                    "Accept": "application/sparql-results+json",
                },
            )
            out: dict[str, dict | None] = {n.lower(): None for n in batch}
            payload = None
            for attempt in range(3):
                try:
                    with urllib.request.urlopen(req, timeout=45) as resp:
                        payload = json.loads(resp.read().decode("utf-8"))
                    break
                except urllib.error.HTTPError as err:
                    if err.code in (429, 502, 503, 504) and attempt < 2:
                        time.sleep(2.5 * (attempt + 1))
                        continue
                    return out
                except Exception:
                    if attempt < 2:
                        time.sleep(2.0 * (attempt + 1))
                        continue
                    return out

            if not isinstance(payload, dict):
                return out

            for b in (payload.get("results") or {}).get("bindings") or []:
                taxon = (b.get("taxon") or {}).get("value")
                if not taxon:
                    continue
                key = taxon.lower()
                entry = out.get(key) or {
                    "wikidata_id": None,
                    "iucn_status": None,
                    "weight_kg": None,
                    "length_cm": None,
                    "wingspan_cm": None,
                    "lifespan_years": None,
                    "top_speed_kmh": None,
                }
                item_uri = (b.get("item") or {}).get("value") or ""
                if "/entity/Q" in item_uri and not entry["wikidata_id"]:
                    entry["wikidata_id"] = item_uri.rsplit("/", 1)[-1]

                iucn = normalize_iucn_label((b.get("iucnLabel") or {}).get("value"))
                if iucn and not entry["iucn_status"]:
                    entry["iucn_status"] = iucn

                def parse_num(field: str) -> float | None:
                    raw = (b.get(field) or {}).get("value")
                    if raw is None:
                        return None
                    try:
                        val = float(raw)
                        return val if math.isfinite(val) and val > 0 else None
                    except ValueError:
                        return None

                # Take max reasonable adult value across multiple Wikidata statements
                mass_kg = parse_num("mass")
                if mass_kg is not None and 0.0001 <= mass_kg <= 250_000.0:
                    prev = entry["weight_kg"]
                    entry["weight_kg"] = round(max(prev, mass_kg) if prev else mass_kg, 3)

                len_m = parse_num("length")
                if len_m is not None:
                    len_cm = len_m * 100.0
                    if 0.1 <= len_cm <= 4_000.0:
                        prev = entry["length_cm"]
                        entry["length_cm"] = round(max(prev, len_cm) if prev else len_cm, 1)

                ws_m = parse_num("wingspan")
                if ws_m is not None:
                    ws_cm = ws_m * 100.0
                    if 0.5 <= ws_cm <= 1_500.0:
                        prev = entry["wingspan_cm"]
                        entry["wingspan_cm"] = round(max(prev, ws_cm) if prev else ws_cm, 1)

                life_s = parse_num("lifespan")
                if life_s is not None:
                    life_yr = life_s / 31_557_600.0
                    if 0.1 <= life_yr <= 500.0:
                        prev = entry["lifespan_years"]
                        entry["lifespan_years"] = round(max(prev, life_yr) if prev else life_yr, 1)

                speed_ms = parse_num("speed")
                if speed_ms is not None:
                    speed_kmh = speed_ms * 3.6
                    if 0.5 <= speed_kmh <= 450.0:
                        prev = entry["top_speed_kmh"]
                        entry["top_speed_kmh"] = round(max(prev, speed_kmh) if prev else speed_kmh, 1)

                out[key] = entry
            return out

        done = 0
        with ThreadPoolExecutor(max_workers=3) as pool:
            futures = [pool.submit(fetch_one_batch, b) for b in batches]
            for fut in as_completed(futures):
                try:
                    cache.update(fut.result())
                except Exception:
                    pass
                done += 1
                if done % 10 == 0 or done == len(batches):
                    print(f"  [Wikidata] {done}/{len(batches)} batches complete")

        CACHE_DIR.mkdir(parents=True, exist_ok=True)
        cache_path.write_text(json.dumps(cache), encoding="utf-8")

    return {k: v for k, v in cache.items() if v}


def extract_ecology_from_summary(summary: str | None, is_extinct: bool) -> dict[str, str | None]:
    """Extract grounded habitat, diet, activity, continents, status, and geological_era from Wikipedia text."""
    if not summary:
        return {}
    low = summary.lower()
    out: dict[str, str | None] = {}

    # Continents
    found_continents: list[str] = []
    continent_patterns = [
        ("Africa", ("africa", "madagascar", "sahara", "serengeti", "congo", "kenya", "tanzania", "south africa")),
        ("Asia", ("asia", "india", "china", "japan", "indonesia", "borneo", "sumatra", "siberia", "himalaya", "thailand", "vietnam", "malaysia", "mongolia")),
        ("Europe", ("europe", "eurasia", "mediterranean", "britain", "scandinavia", "alps", "france", "germany", "spain", "italy")),
        ("North America", ("north america", "united states", "canada", "mexico", "alaska", "california", "florida", "caribbean", "central america")),
        ("South America", ("south america", "amazon", "brazil", "andes", "patagonia", "argentina", "peru", "colombia", "ecuador", "galapagos", "galápagos")),
        ("Australia", ("australia", "tasmania", "new zealand", "oceania", "new guinea", "papua")),
        ("Antarctica", ("antarctic", "antarctica", "southern ocean")),
        ("Oceans", ("pacific ocean", "atlantic ocean", "indian ocean", "arctic ocean", "marine", "pelagic", "coral reef", "open ocean", "deep sea")),
    ]
    for label, keywords in continent_patterns:
        if any(k in low for k in keywords):
            found_continents.append(label)
    if found_continents:
        out["continents"] = ", ".join(found_continents[:4])

    # Habitats
    found_habitats: list[str] = []
    habitat_patterns = [
        ("Coral Reef", ("coral reef", "reefs")),
        ("Ocean", ("marine", "ocean", "pelagic", "deep sea", "sea floor", "saltwater")),
        ("Coastal", ("coastal", "estuar", "intertidal", "mangrove", "shoreline", "beaches")),
        ("Freshwater", ("freshwater", "river", "lake", "stream", "pond", "creek")),
        ("Wetlands", ("wetland", "marsh", "swamp", "bog", "fen", "floodplain")),
        ("Tropical Rainforest", ("rainforest", "tropical forest", "jungle")),
        ("Forest", ("forest", "woodland", "taiga", "coniferous", "deciduous")),
        ("Savannah", ("savanna", "savannah")),
        ("Grassland", ("grassland", "prairie", "steppe", "meadow", "plains", "pampas")),
        ("Desert", ("desert", "arid", "semi-arid", "dunes", "xeric")),
        ("Mountains", ("mountain", "alpine", "montane", "highland", "cliff")),
        ("Arctic & Tundra", ("arctic", "tundra", "polar", "ice sheet", "subarctic")),
    ]
    for label, keywords in habitat_patterns:
        if any(k in low for k in keywords):
            found_habitats.append(label)
    if found_habitats:
        out["habitat"] = ", ".join(found_habitats[:3])

    # Diet (exclude passive prey phrasing like "predators include wolves" so deer/rabbits never become Carnivore)
    cleaned_diet_txt = re.sub(
        r"\b(?:predators?\s+(?:include|are|of|such\s+as)|natural\s+predators?|primary\s+predators?|"
        r"avoid(?:ing|s)?\s+predators?|escap(?:e|ing|es)\s+predators?|prey(?:ed)?\s+(?:upon|on)\s+by|"
        r"prey\s+(?:for|of|to)|vulnerable\s+to\s+predators?)\b",
        " ",
        low,
    )
    if any(k in cleaned_diet_txt for k in ("frugivor", "fruit-eating", "feeds primarily on fruit")):
        out["diet"] = "Frugivore"
    elif any(k in cleaned_diet_txt for k in ("piscivor", "fish-eating", "feeds primarily on fish")):
        out["diet"] = "Piscivore"
    elif any(k in cleaned_diet_txt for k in ("insectivor", "feeds on insects", "preys on insects")):
        out["diet"] = "Insectivore"
    elif any(k in cleaned_diet_txt for k in ("filter feeder", "filter-feeding", "feeds on plankton")):
        out["diet"] = "Filter Feeder"
    elif any(k in cleaned_diet_txt for k in ("herbivor", "plant-eating", "grazer", "browser", "feeds on plants", "folivor")):
        out["diet"] = "Herbivore"
    elif any(k in cleaned_diet_txt for k in ("omnivor",)):
        out["diet"] = "Omnivore"
    elif any(k in cleaned_diet_txt for k in ("carnivor", "preys on", "apex predator", "top predator", "flesh-eating", "theropod")):
        out["diet"] = "Carnivore"

    # Activity pattern
    if "nocturnal" in low:
        out["activity_pattern"] = "Nocturnal"
    elif "crepuscular" in low or "dawn and dusk" in low:
        out["activity_pattern"] = "Crepuscular"
    elif "diurnal" in low:
        out["activity_pattern"] = "Diurnal"
    elif "cathemeral" in low:
        out["activity_pattern"] = "Cathemeral"

    # Conservation status (ONLY explicit IUCN phrasing — never stray prose mentions of "endangered")
    if is_extinct:
        out["conservation_status"] = "Extinct"
    elif re.search(r"\b(?:listed|classified|assessed|rated)\s+as\s+critically\s+endangered\b", low):
        out["conservation_status"] = "Critically Endangered"
    elif re.search(r"\b(?:listed|classified|assessed|rated)\s+as\s+endangered\b", low):
        out["conservation_status"] = "Endangered"
    elif re.search(r"\b(?:listed|classified|assessed|rated)\s+as\s+vulnerable\b", low):
        out["conservation_status"] = "Vulnerable"
    elif re.search(r"\b(?:listed|classified|assessed|rated)\s+as\s+near\s+threatened\b", low):
        out["conservation_status"] = "Near Threatened"

    # Geological era (for extinct / prehistoric taxa)
    if is_extinct:
        era_patterns = [
            ("Late Cretaceous", ("late cretaceous", "maastrichtian", "campanian")),
            ("Early Cretaceous", ("early cretaceous", "albian", "aptian", "barremian")),
            ("Cretaceous", ("cretaceous",)),
            ("Late Jurassic", ("late jurassic", "kimmeridgian", "tithonian", "oxfordian")),
            ("Middle Jurassic", ("middle jurassic",)),
            ("Early Jurassic", ("early jurassic",)),
            ("Jurassic", ("jurassic",)),
            ("Late Triassic", ("late triassic",)),
            ("Triassic", ("triassic",)),
            ("Permian", ("permian",)),
            ("Carboniferous", ("carboniferous",)),
            ("Devonian", ("devonian",)),
            ("Silurian", ("silurian",)),
            ("Ordovician", ("ordovician",)),
            ("Cambrian", ("cambrian",)),
            ("Pleistocene", ("pleistocene", "ice age")),
            ("Pliocene", ("pliocene",)),
            ("Miocene", ("miocene",)),
            ("Oligocene", ("oligocene",)),
            ("Eocene", ("eocene",)),
            ("Paleocene", ("paleocene",)),
            ("Holocene", ("holocene", "17th century", "19th century", "20th century")),
        ]
        for era_label, kws in era_patterns:
            if any(k in low for k in kws):
                out["geological_era"] = era_label
                break

    return out


def load_existing_gbif_lookup() -> dict[str, dict]:
    """Harvest verified GBIF taxon keys and ecological data from the local backup DB."""
    lookup: dict[str, dict] = {}
    candidates = [
        Path(os.environ.get("LOCALAPPDATA", "")) / "com.biblos.app" / "biblos.sqlite3.bak-20261228-2225",
        SEED_DB_PATH,
    ]
    db_path = next((p for p in candidates if p.exists()), None)
    if not db_path:
        return lookup

    print(f"[seed-lookup] Reading verified GBIF keys from {db_path}")
    con = sqlite3.connect(str(db_path))
    con.row_factory = sqlite3.Row
    cur = con.cursor()
    # Never harvest legacy ecology columns (diet/habitat/status) from old backup DBs — only taxonomy keys
    rows = cur.execute(
        """
        SELECT gbif_taxon_key, scientific_name, canonical_name, common_name, aliases,
               phylum, class_name, order_name, family, genus
        FROM species_index
        WHERE lower(kingdom) = 'animalia'
          AND gbif_taxon_key > 1
          AND gbif_taxon_key < 900000000
        """
    ).fetchall()
    con.close()

    for r in rows:
        canonical = extract_canonical_binomial(r["canonical_name"]) or extract_canonical_binomial(r["scientific_name"])
        if not canonical:
            continue
        key = canonical.lower()
        existing = lookup.get(key)
        # Prefer lower (older/backbone) GBIF keys and rows with richer taxonomy/ecology.
        if not existing or (r["gbif_taxon_key"] < existing["gbif_taxon_key"] and r["family"]):
            lookup[key] = dict(r)
            lookup[key]["canonical_name"] = canonical

    print(f"[seed-lookup] Loaded {len(lookup)} unique Animalia GBIF keys.")
    return lookup


VALID_KINGDOMS = {"Animalia", "Plantae", "Fungi", "Chromista", "Protozoa", "Bacteria", "Archaea"}


def match_gbif_backbone(canonical: str, kingdom_hint: str | None = "Animalia") -> dict | None:
    """Resolve official GBIF Backbone Taxonomy metadata (CC BY 4.0)."""
    kingdom_param = f"&kingdom={urllib.parse.quote(kingdom_hint)}" if kingdom_hint else ""
    url = (
        f"https://api.gbif.org/v1/species/match?"
        f"name={urllib.parse.quote(canonical)}{kingdom_param}&strict=true"
    )
    data = http_get_json(url, timeout=15)
    if not isinstance(data, dict):
        return None
    match_type = (data.get("matchType") or "NONE").upper()
    if match_type in ("NONE", "HIGHERRANK"):
        return None
    kingdom = (data.get("kingdom") or "").strip()
    if kingdom not in VALID_KINGDOMS:
        return None
    if kingdom_hint and kingdom.lower() != kingdom_hint.lower():
        return None
    usage_key = data.get("usageKey")
    if not isinstance(usage_key, int) or usage_key <= 1:
        return None
    rank = (data.get("rank") or "").upper()
    if rank not in ("SPECIES", "SUBSPECIES", ""):
        return None
    return {
        "gbif_taxon_key": usage_key,
        "scientific_name": data.get("scientificName") or canonical,
        "canonical_name": extract_canonical_binomial(data.get("canonicalName")) or canonical,
        "kingdom": kingdom,
        "phylum": data.get("phylum"),
        "class_name": data.get("class"),
        "order_name": data.get("order"),
        "family": data.get("family"),
        "genus": data.get("genus") or canonical.split()[0],
    }


def resolve_gbif_batch(
    name_kingdom_pairs: list[tuple[str, str | None]],
    existing_lookup: dict[str, dict],
) -> dict[str, dict]:
    """Resolve missing GBIF Backbone records concurrently with local cache."""
    cache_path = CACHE_DIR / "gbif_match_cache.json"
    cache: dict[str, dict | None] = {}
    if cache_path.exists():
        cache = json.loads(cache_path.read_text(encoding="utf-8"))

    to_fetch = [
        (n, kh)
        for (n, kh) in name_kingdom_pairs
        if n.lower() not in existing_lookup and n.lower() not in cache
    ]
    if to_fetch:
        print(f"[GBIF] Matching {len(to_fetch)} species against GBIF Backbone (8 workers)...")
        done = 0
        with ThreadPoolExecutor(max_workers=8) as pool:
            futures = {pool.submit(match_gbif_backbone, n, kh): n for (n, kh) in to_fetch}
            for fut in as_completed(futures):
                n = futures[fut]
                try:
                    cache[n.lower()] = fut.result()
                except Exception:
                    cache[n.lower()] = None
                done += 1
                if done % 250 == 0 or done == len(to_fetch):
                    print(f"  [GBIF] {done}/{len(to_fetch)} matched")
        CACHE_DIR.mkdir(parents=True, exist_ok=True)
        cache_path.write_text(json.dumps(cache), encoding="utf-8")

    merged = dict(existing_lookup)
    for k, v in cache.items():
        if v and k not in merged:
            merged[k] = v
    return merged


def resolve_wikimedia_batch(targets: list[tuple[str, bool, str | None]]) -> dict[str, dict]:
    """Resolve Wikimedia Commons medium thumbnails concurrently with local cache (merging v1 + v2)."""
    v1_path = CACHE_DIR / "wikimedia_image_cache.json"
    v2_path = CACHE_DIR / "wikimedia_image_cache_v2.json"
    merged_v1: dict[str, dict | None] = (
        json.loads(v1_path.read_text(encoding="utf-8")) if v1_path.exists() else {}
    )
    cache: dict[str, dict | None] = (
        json.loads(v2_path.read_text(encoding="utf-8")) if v2_path.exists() else {}
    )
    # Preserve any valid checked image found in v1 when v2 missed it
    for k, v in merged_v1.items():
        if v and not cache.get(k):
            cache[k] = v

    to_fetch = [(name, ext, common) for (name, ext, common) in targets if name.lower() not in cache]
    if to_fetch:
        print(f"[Wikimedia] Checking life photos/paleoart for {len(to_fetch)} species (6 workers)...")
        done = 0
        with ThreadPoolExecutor(max_workers=6) as pool:
            futures = {
                pool.submit(fetch_wikimedia_checked_image, n, ext, common): n
                for (n, ext, common) in to_fetch
            }
            for fut in as_completed(futures):
                n = futures[fut]
                try:
                    url, lic, credit, src = fut.result()
                    cache[n.lower()] = (
                        {"image_url": url, "image_license": lic, "image_credit": credit, "image_source": src}
                        if url
                        else None
                    )
                except Exception:
                    cache[n.lower()] = None
                done += 1
                if done % 25 == 0 or done == len(to_fetch):
                    print(f"  [Wikimedia] {done}/{len(to_fetch)} checked")
        CACHE_DIR.mkdir(parents=True, exist_ok=True)
        v2_path.write_text(json.dumps(cache), encoding="utf-8")

    return {k: v for k, v in cache.items() if v}


def write_sqlite_database(records: list[dict], out_path: Path) -> None:
    """Create a fresh SQLite database with FTS5 index, triggers, and performance indexes."""
    tmp_path = out_path.with_suffix(".sqlite3.tmp")
    if tmp_path.exists():
        tmp_path.unlink()

    con = sqlite3.connect(str(tmp_path))
    cur = con.cursor()
    cur.executescript(
        """
        PRAGMA journal_mode = DELETE;
        PRAGMA synchronous = NORMAL;
        PRAGMA temp_store = MEMORY;

        CREATE TABLE species_index (
          id TEXT PRIMARY KEY,
          gbif_taxon_key INTEGER NOT NULL UNIQUE,
          scientific_name TEXT NOT NULL,
          canonical_name TEXT NOT NULL UNIQUE,
          common_name TEXT,
          aliases TEXT,
          inat_taxon_id INTEGER,
          observations_count INTEGER DEFAULT 0,
          popularity_score REAL DEFAULT 0.0,
          rank TEXT NOT NULL DEFAULT 'SPECIES',
          realm TEXT NOT NULL DEFAULT 'Animals',
          kingdom TEXT NOT NULL DEFAULT 'Animalia',
          phylum TEXT,
          class_name TEXT,
          order_name TEXT,
          family TEXT,
          genus TEXT,
          habitat TEXT,
          diet TEXT,
          activity_pattern TEXT,
          conservation_status TEXT,
          continents TEXT,
          is_extinct INTEGER DEFAULT 0,
          depth_zone TEXT,
          geological_era TEXT,
          wikidata_id TEXT,
          weight_kg REAL,
          length_cm REAL,
          wingspan_cm REAL,
          lifespan_years REAL,
          top_speed_kmh REAL,
          summary TEXT,
          wikipedia_url TEXT,
          image_url TEXT,
          image_license TEXT,
          image_credit TEXT,
          image_source TEXT,
          image_commercial_ok INTEGER DEFAULT 0,
          source TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE species_profiles (
          gbif_taxon_key INTEGER PRIMARY KEY,
          full_json TEXT NOT NULL,
          hydrated_at TEXT NOT NULL
        );

        CREATE INDEX idx_species_popularity ON species_index(popularity_score DESC, common_name ASC);
        CREATE INDEX idx_species_realm ON species_index(realm, popularity_score DESC);
        CREATE INDEX idx_species_kingdom ON species_index(kingdom);
        CREATE INDEX idx_species_depth_zone ON species_index(depth_zone);
        CREATE INDEX idx_species_class ON species_index(class_name);
        CREATE INDEX idx_species_status ON species_index(conservation_status);
        CREATE INDEX idx_species_extinct ON species_index(is_extinct);

        CREATE VIRTUAL TABLE species_index_fts USING fts5(
          id UNINDEXED,
          scientific_name,
          canonical_name,
          common_name,
          aliases,
          class_name,
          family,
          genus,
          tokenize = 'unicode61 remove_diacritics 1'
        );

        CREATE TRIGGER species_index_ai AFTER INSERT ON species_index BEGIN
          INSERT INTO species_index_fts (rowid, id, scientific_name, canonical_name, common_name, aliases, class_name, family, genus)
          VALUES (new.rowid, new.id, new.scientific_name, new.canonical_name,
                  coalesce(new.common_name, ''), coalesce(new.aliases, ''),
                  coalesce(new.class_name, ''), coalesce(new.family, ''), coalesce(new.genus, ''));
        END;

        CREATE TRIGGER species_index_ad AFTER DELETE ON species_index BEGIN
          DELETE FROM species_index_fts WHERE rowid = old.rowid;
        END;

        CREATE TRIGGER species_index_au AFTER UPDATE ON species_index BEGIN
          DELETE FROM species_index_fts WHERE rowid = old.rowid;
          INSERT INTO species_index_fts (rowid, id, scientific_name, canonical_name, common_name, aliases, class_name, family, genus)
          VALUES (new.rowid, new.id, new.scientific_name, new.canonical_name,
                  coalesce(new.common_name, ''), coalesce(new.aliases, ''),
                  coalesce(new.class_name, ''), coalesce(new.family, ''), coalesce(new.genus, ''));
        END;
        """
    )

    cur.executemany(
        """
        INSERT INTO species_index (
          id, gbif_taxon_key, scientific_name, canonical_name, common_name, aliases,
          inat_taxon_id, observations_count, popularity_score, rank, realm, kingdom,
          phylum, class_name, order_name, family, genus,
          habitat, diet, activity_pattern, conservation_status, continents,
          is_extinct, depth_zone, geological_era, wikidata_id,
          weight_kg, length_cm, wingspan_cm, lifespan_years, top_speed_kmh,
          summary, wikipedia_url,
          image_url, image_license, image_credit, image_source, image_commercial_ok,
          source, updated_at
        ) VALUES (
          :id, :gbif_taxon_key, :scientific_name, :canonical_name, :common_name, :aliases,
          :inat_taxon_id, :observations_count, :popularity_score, :rank, :realm, :kingdom,
          :phylum, :class_name, :order_name, :family, :genus,
          :habitat, :diet, :activity_pattern, :conservation_status, :continents,
          :is_extinct, :depth_zone, :geological_era, :wikidata_id,
          :weight_kg, :length_cm, :wingspan_cm, :lifespan_years, :top_speed_kmh,
          :summary, :wikipedia_url,
          :image_url, :image_license, :image_credit, :image_source, :image_commercial_ok,
          :source, :updated_at
        )
        """,
        records,
    )

    con.commit()

    # Integrity assertions
    total_rows = cur.execute("SELECT COUNT(*) FROM species_index").fetchone()[0]
    fts_rows = cur.execute("SELECT COUNT(*) FROM species_index_fts").fetchone()[0]
    invalid_kingdom = cur.execute(
        "SELECT COUNT(*) FROM species_index WHERE kingdom NOT IN ('Animalia','Plantae','Fungi','Chromista','Protozoa','Bacteria','Archaea')"
    ).fetchone()[0]
    missing_eco = cur.execute(
        "SELECT COUNT(*) FROM species_index WHERE habitat IS NULL OR trim(habitat)='' OR diet IS NULL OR trim(diet)=''"
    ).fetchone()[0]
    with_img = cur.execute("SELECT COUNT(*) FROM species_index WHERE image_url IS NOT NULL").fetchone()[0]
    comm_img = cur.execute("SELECT COUNT(*) FROM species_index WHERE image_commercial_ok = 1").fetchone()[0]
    with_sum = cur.execute("SELECT COUNT(*) FROM species_index WHERE summary IS NOT NULL AND trim(summary) != ''").fetchone()[0]
    with_wiki = cur.execute("SELECT COUNT(*) FROM species_index WHERE wikipedia_url IS NOT NULL").fetchone()[0]
    with_wd = cur.execute("SELECT COUNT(*) FROM species_index WHERE wikidata_id IS NOT NULL").fetchone()[0]
    with_traits = cur.execute(
        "SELECT COUNT(*) FROM species_index WHERE weight_kg IS NOT NULL OR length_cm IS NOT NULL OR wingspan_cm IS NOT NULL OR lifespan_years IS NOT NULL OR top_speed_kmh IS NOT NULL"
    ).fetchone()[0]
    extinct_total = cur.execute("SELECT COUNT(*) FROM species_index WHERE is_extinct = 1").fetchone()[0]
    extinct_img = cur.execute("SELECT COUNT(*) FROM species_index WHERE is_extinct = 1 AND image_url IS NOT NULL").fetchone()[0]
    extinct_era = cur.execute("SELECT COUNT(*) FROM species_index WHERE is_extinct = 1 AND geological_era IS NOT NULL").fetchone()[0]
    deep_sea_total = cur.execute("SELECT COUNT(*) FROM species_index WHERE depth_zone IS NOT NULL").fetchone()[0]
    realm_breakdown = cur.execute("SELECT realm, COUNT(*) FROM species_index GROUP BY realm ORDER BY COUNT(*) DESC").fetchall()

    assert total_rows == fts_rows, f"FTS mismatch: {total_rows} != {fts_rows}"
    assert invalid_kingdom == 0, f"Found {invalid_kingdom} invalid kingdom rows!"
    assert missing_eco == 0, f"Found {missing_eco} rows missing habitat/diet!"

    cur.execute("VACUUM")
    con.close()

    shutil.move(str(tmp_path), str(out_path))
    print(f"\n[OK] Built {out_path} ({out_path.stat().st_size / 1_048_576:.2f} MB)")
    print(f"     Total Life species     : {total_rows} | Realms: {dict(realm_breakdown)}")
    print(f"     FTS5 indexed rows      : {fts_rows} (100% synced)")
    print(f"     With summary           : {with_sum} ({100.0 * with_sum / max(1, total_rows):.1f}%)")
    print(f"     With Wikipedia URL     : {with_wiki} ({100.0 * with_wiki / max(1, total_rows):.1f}%)")
    print(f"     With Wikidata Q-ID     : {with_wd} ({100.0 * with_wd / max(1, total_rows):.1f}%, {with_traits} with physical traits)")
    print(f"     With checked photo     : {with_img} ({100.0 * with_img / max(1, total_rows):.1f}%, {comm_img} commercial-safe)")
    print(f"     Deep Sea tagged        : {deep_sea_total}")
    print(f"     Prehistoric/Extinct    : {extinct_total} ({extinct_img} life reconstructions, {extinct_era} with geological era)")


def build_catalog(
    sync_live: bool = True,
    max_pbdb_extra: int = 800,
    enabled_realms: set[str] | None = None,
) -> None:
    if enabled_realms is None:
        enabled_realms = {"animals", "plants", "fungi", "deep_sea", "microcosmos"}
    now_iso = datetime.now(timezone.utc).isoformat()
    existing_gbif = load_existing_gbif_lookup()

    # 1. Fetch top extant Animalia from iNaturalist
    inat_species = fetch_inat_clades()

    # 2. Ensure all iconic extant species are present in inat_species
    iconic_cache_path = CACHE_DIR / "inat_iconic_extra.json"
    iconic_extra_cache: dict[str, dict | None] = (
        json.loads(iconic_cache_path.read_text(encoding="utf-8")) if iconic_cache_path.exists() else {}
    )
    iconic_missing = [
        item["canonical"]
        for item in ICONIC_EXTANT_SPECIES
        if str(item["canonical"]).lower() not in inat_species
        and str(item["canonical"]).lower() not in iconic_extra_cache
    ]
    if iconic_missing:
        print(f"[iNat] Fetching {len(iconic_missing)} iconic extant species...")
        for name in iconic_missing:
            iconic_extra_cache[name.lower()] = fetch_inat_single(name)
            time.sleep(0.25)
        CACHE_DIR.mkdir(parents=True, exist_ok=True)
        iconic_cache_path.write_text(json.dumps(iconic_extra_cache), encoding="utf-8")

    for k, v in iconic_extra_cache.items():
        if v and k not in inat_species:
            inat_species[k] = v

    # Map iconic extant overrides
    iconic_extant_map = {str(item["canonical"]).lower(): item for item in ICONIC_EXTANT_SPECIES}

    # 3. Collect all candidate species (extant + iconic prehistoric + cleaned PBDB dinosaurs)
    candidates: dict[str, dict] = {}
    for key, item in inat_species.items():
        canonical = item["canonical_name"]
        override = iconic_extant_map.get(key)
        common = (override["common"] if override else None) or item.get("common_name")
        aliases = list(override.get("aliases", [])) if override else []
        candidates[key] = {
            "canonical_name": canonical,
            "common_name": common,
            "aliases": aliases,
            "realm": "Animals",
            "kingdom_hint": "Animalia",
            "depth_zone": None,
            "inat_taxon_id": item.get("inat_taxon_id"),
            "observations_count": int(item.get("observations_count") or 0),
            "clade_hint": item.get("clade_hint"),
            "is_extinct": False,
            "iconic_override": override,
            "image_url": item.get("image_url"),
            "image_license": item.get("image_license"),
            "image_credit": item.get("image_credit"),
            "image_source": item.get("image_source"),
            "source": "iNaturalist+GBIF",
        }

    # Add curated iconic prehistoric species
    for item in ICONIC_PREHISTORIC_SPECIES:
        canonical = str(item["canonical"])
        key = canonical.lower()
        candidates[key] = {
            "canonical_name": canonical,
            "common_name": str(item["common"]),
            "aliases": list(item.get("aliases", [])),
            "realm": "Animals",
            "kingdom_hint": "Animalia",
            "depth_zone": None,
            "inat_taxon_id": None,
            "observations_count": 0,
            "curated_pop": float(item["pop"]),
            "class_hint": item.get("class_name"),
            "order_hint": item.get("order_name"),
            "family_hint": item.get("family"),
            "habitat_hint": item.get("habitat"),
            "diet_hint": item.get("diet"),
            "continents_hint": item.get("continents"),
            "is_extinct": True,
            "iconic_override": item,
            "image_url": None,
            "image_license": None,
            "image_credit": None,
            "image_source": None,
            "source": "PBDB+GBIF",
        }

    # Add cleaned PBDB dinosaurs from src-tauri/data/dinosaurs.json (deduped, Animalia binomials only)
    if DINOSAURS_JSON.exists():
        dinos = json.loads(DINOSAURS_JSON.read_text(encoding="utf-8"))
        added_pbdb = 0
        for row in dinos:
            if added_pbdb >= max_pbdb_extra:
                break
            canonical = extract_canonical_binomial(row.get("name"))
            if not canonical:
                continue
            key = canonical.lower()
            if key in candidates:
                continue
            # Prefer dinosaurs that already have a verified GBIF key in existing_gbif
            if key not in existing_gbif:
                continue
            clade = row.get("clade") or "Saurischia"
            candidates[key] = {
                "canonical_name": canonical,
                "common_name": None,
                "aliases": [canonical.split()[0]],
                "realm": "Animals",
                "kingdom_hint": "Animalia",
                "depth_zone": None,
                "inat_taxon_id": None,
                "observations_count": 0,
                "curated_pop": 0.18,
                "class_hint": "Reptilia",
                "order_hint": clade,
                "family_hint": None,
                "is_extinct": True,
                "iconic_override": None,
                "image_url": None,
                "image_license": None,
                "image_credit": None,
                "image_source": None,
                "source": "PBDB+GBIF",
            }
            added_pbdb += 1
        print(f"[PBDB] Added {added_pbdb} verified dinosaur species from dinosaurs.json.")

    # Helper to ingest additional realms cleanly
    def add_realm_candidates(
        realm_name: str,
        kingdom_hint: str | None,
        clade_targets: list[tuple[str, int, int]],
        iconic_list: list[dict[str, object]],
        cache_filename: str,
        source_label: str,
        default_depth_zone: str | None = None,
    ) -> None:
        fetched = fetch_inat_realm_clades(
            CACHE_DIR / cache_filename,
            clade_targets,
            realm_name,
            http_get_json,
            extract_canonical_binomial,
            clean_common_name,
            normalize_open_license,
            strip_html,
            is_rejected_image,
        )
        iconic_map = {str(x["canonical"]).lower(): x for x in iconic_list}
        for k, item in fetched.items():
            ov = iconic_map.get(k)
            if k in candidates:
                # Enrich existing Animalia row with depth_zone if this is Deep Sea
                if default_depth_zone and not candidates[k].get("depth_zone"):
                    candidates[k]["depth_zone"] = (ov.get("depth_zone") if ov else None) or default_depth_zone
                continue
            candidates[k] = {
                "canonical_name": item["canonical_name"],
                "common_name": (ov["common"] if ov else None) or item.get("common_name"),
                "aliases": list(ov.get("aliases", [])) if ov else [],
                "realm": realm_name,
                "kingdom_hint": (ov.get("kingdom") if ov else None) or kingdom_hint,
                "depth_zone": (ov.get("depth_zone") if ov else None) or default_depth_zone,
                "inat_taxon_id": item.get("inat_taxon_id"),
                "observations_count": int(item.get("observations_count") or 0),
                "curated_pop": float(ov["pop"]) if ov and ov.get("pop") else None,
                "clade_hint": item.get("clade_hint"),
                "is_extinct": False,
                "iconic_override": ov,
                "image_url": item.get("image_url"),
                "image_license": item.get("image_license"),
                "image_credit": item.get("image_credit"),
                "image_source": item.get("image_source"),
                "source": source_label,
            }
        # Ensure every iconic species for this realm is present even if not in top iNat pages
        for ov in iconic_list:
            canon = str(ov["canonical"])
            k = canon.lower()
            if k in candidates:
                if ov.get("depth_zone"):
                    candidates[k]["depth_zone"] = ov["depth_zone"]
                if ov.get("common"):
                    candidates[k]["common_name"] = str(ov["common"])
                candidates[k]["iconic_override"] = ov
                continue
            candidates[k] = {
                "canonical_name": canon,
                "common_name": str(ov["common"]),
                "aliases": list(ov.get("aliases", [])),
                "realm": realm_name,
                "kingdom_hint": ov.get("kingdom") or kingdom_hint,
                "depth_zone": ov.get("depth_zone") or default_depth_zone,
                "inat_taxon_id": None,
                "observations_count": 0,
                "curated_pop": float(ov.get("pop") or 0.85),
                "clade_hint": None,
                "is_extinct": False,
                "iconic_override": ov,
                "image_url": None,
                "image_license": None,
                "image_credit": None,
                "image_source": None,
                "source": source_label,
            }

    if "animals" in enabled_realms:
        add_realm_candidates(
            "Animals", "Animalia", TREE_GAP_ANIMAL_CLADES, [],
            "inat_tree_gaps_clades.json", "iNaturalist+GBIF",
        )
    if "plants" in enabled_realms:
        add_realm_candidates(
            "Plants", "Plantae", PLANT_CLADE_TARGETS, ICONIC_PLANTS,
            "inat_plants_clades_v2.json", "iNaturalist+GBIF",
        )
    if "fungi" in enabled_realms:
        add_realm_candidates(
            "Fungi", "Fungi", FUNGI_CLADE_TARGETS, ICONIC_FUNGI,
            "inat_fungi_clades_v2.json", "iNaturalist+GBIF",
        )
    if "deep_sea" in enabled_realms:
        add_realm_candidates(
            "Animals", "Animalia", DEEP_SEA_CLADE_TARGETS, ICONIC_DEEP_SEA,
            "inat_deep_sea_clades.json", "iNaturalist+GBIF",
            default_depth_zone="Mesopelagic",
        )
    if "microcosmos" in enabled_realms:
        add_realm_candidates(
            "Microcosmos", None, MICROCOSMOS_CLADE_TARGETS, ICONIC_MICROCOSMOS,
            "inat_microcosmos_clades.json", "iNaturalist+GBIF",
        )

    # 4. Resolve GBIF Backbone taxonomy & keys
    all_name_kingdoms = [(c["canonical_name"], c.get("kingdom_hint")) for c in candidates.values()]
    all_names = [c["canonical_name"] for c in candidates.values()]
    gbif_map = resolve_gbif_batch(all_name_kingdoms, existing_gbif)

    # 5. Batched Wikipedia enrichment (2-sentence summaries, URLs, 640px thumbnails)
    wiki_map = fetch_wikipedia_batch(all_names)

    # 5b. Batched Wikidata SPARQL enrichment (Q-ID, official IUCN status, weight, length, wingspan, lifespan, speed)
    wikidata_map = fetch_wikidata_traits_batch(all_names)

    # Resolve exact Commons licenses/credits for Wikipedia fallback thumbnails on extant species
    wiki_fallback_files: list[str] = []
    for key, cand in candidates.items():
        if cand["is_extinct"] or cand.get("image_url"):
            continue
        w = wiki_map.get(key)
        if w and w.get("pageimage") and w.get("thumb_url"):
            if not is_rejected_image(w["thumb_url"], w["pageimage"]):
                wiki_fallback_files.append(w["pageimage"])
    commons_lic_map = fetch_commons_file_licenses(wiki_fallback_files)

    # 6. Fetch Wikimedia Commons checked images for:
    #    - All iconic prehistoric species (paleoart / life reconstructions only!)
    #    - Any iconic extant species still missing a checked image
    wikimedia_targets: list[tuple[str, bool, str | None]] = []
    for key, cand in candidates.items():
        if cand["is_extinct"] and cand.get("iconic_override"):
            wikimedia_targets.append((cand["canonical_name"], True, cand.get("common_name")))
        elif not cand["is_extinct"] and not cand.get("image_url") and cand.get("iconic_override"):
            wikimedia_targets.append((cand["canonical_name"], False, cand.get("common_name")))
    wikimedia_map = resolve_wikimedia_batch(wikimedia_targets)

    # 7. Compute global log-normalized popularity score
    max_obs = max((c["observations_count"] for c in candidates.values()), default=1)
    log_denom = math.log1p(max(1, max_obs))

    # 8. Assemble final clean deduplicated rows
    records: list[dict] = []
    used_gbif_keys: set[int] = set()
    used_canonicals: set[str] = set()

    for key, cand in candidates.items():
        gbif = gbif_map.get(key)
        if not gbif:
            continue
        gbif_key = int(gbif["gbif_taxon_key"])
        if gbif_key <= 1 or gbif_key in used_gbif_keys:
            continue
        canonical = cand["canonical_name"]
        if canonical.lower() in used_canonicals:
            continue

        used_gbif_keys.add(gbif_key)
        used_canonicals.add(canonical.lower())

        realm = cand.get("realm") or "Animals"
        kingdom = gbif.get("kingdom") or cand.get("kingdom_hint") or "Animalia"
        # Strict kingdom guard so stray arthropods never leak into Plants or Fungi
        if realm == "Plants" and kingdom != "Plantae":
            continue
        if realm == "Fungi" and kingdom != "Fungi":
            continue
        if realm == "Animals" and kingdom != "Animalia":
            continue
        depth_zone = cand.get("depth_zone")
        class_name = gbif.get("class_name") or cand.get("class_hint") or cand.get("clade_hint")
        order_name = gbif.get("order_name") or cand.get("order_hint")
        family = gbif.get("family") or cand.get("family_hint")
        genus = gbif.get("genus") or canonical.split()[0]
        phylum = gbif.get("phylum") or ("Tracheophyta" if kingdom == "Plantae" else "Basidiomycota" if kingdom == "Fungi" else "Chordata")

        # Normalize GBIF taxonomic quirks so every Tree of Life branch matches cleanly
        if class_name == "Squamata":
            order_name = "Squamata"
            class_name = "Reptilia"
        elif class_name == "Testudines":
            order_name = "Testudines"
            class_name = "Reptilia"
        elif class_name == "Crocodylia":
            order_name = "Crocodylia"
            class_name = "Reptilia"
        if order_name == "Caudata":
            order_name = "Urodela"
        if class_name in ("Cephalopoda", "Gastropoda", "Bivalvia", "Polyplacophora"):
            phylum = "Mollusca"
        elif class_name in ("Insecta", "Arachnida", "Malacostraca", "Diplopoda", "Chilopoda", "Merostomata"):
            phylum = "Arthropoda"
        elif class_name in ("Anthozoa", "Hydrozoa", "Scyphozoa", "Cubozoa"):
            phylum = "Cnidaria"

        is_extinct = bool(cand["is_extinct"])
        wiki = wiki_map.get(key) or {}
        wd = wikidata_map.get(key) or {}
        summary = wiki.get("summary")
        wikipedia_url = wiki.get("wikipedia_url")
        wiki_eco = extract_ecology_from_summary(summary, is_extinct)

        if kingdom == "Plantae":
            inferred_hab, inferred_diet, inferred_act, inferred_status, inferred_cont = (
                "Forest, Grassland", "Photosynthetic", "Diurnal", "Least Concern", "Africa, Asia, Europe, North America"
            )
        elif kingdom == "Fungi":
            inferred_hab, inferred_diet, inferred_act, inferred_status, inferred_cont = (
                "Forest", "Saprotrophic", "Cathemeral", "Least Concern", "Europe, North America, Asia"
            )
        elif realm == "Microcosmos":
            inferred_hab, inferred_diet, inferred_act, inferred_status, inferred_cont = (
                "Freshwater, Ocean", "Omnivore", "Cathemeral", "Least Concern", "Africa, Asia, Europe, North America"
            )
        else:
            inferred_hab, inferred_diet, inferred_act, inferred_status, inferred_cont = infer_ecology(
                class_name, order_name, family, is_extinct
            )

        override = cand.get("iconic_override") or {}
        habitat = (
            override.get("habitat")
            or cand.get("habitat_hint")
            or wiki_eco.get("habitat")
            or gbif.get("habitat")
            or inferred_hab
        )
        diet = (
            override.get("diet")
            or cand.get("diet_hint")
            or wiki_eco.get("diet")
            or gbif.get("diet")
            or inferred_diet
        )
        activity = (
            override.get("activity")
            or wiki_eco.get("activity_pattern")
            or gbif.get("activity_pattern")
            or inferred_act
        )
        status = (
            "Extinct"
            if is_extinct
            else (
                override.get("status")
                or wd.get("iucn_status")
                or wiki_eco.get("conservation_status")
                or gbif.get("conservation_status")
                or inferred_status
            )
        )
        continents = (
            override.get("continents")
            or cand.get("continents_hint")
            or wiki_eco.get("continents")
            or gbif.get("continents")
            or inferred_cont
        )
        geological_era = wiki_eco.get("geological_era") if is_extinct else None

        if status == "Unknown" or not status:
            status = inferred_status
        if habitat == "Unknown" or not habitat:
            habitat = inferred_hab
        if diet == "Unknown" or not diet:
            diet = inferred_diet
        if activity == "Unknown" or not activity:
            activity = inferred_act
        if continents == "Unknown" or not continents:
            continents = inferred_cont

        # Common name & clean aliases (strip raw class/kingdom tokens like "Aves" or "Insecta")
        # For non-iconic extinct PBDB species, keep common_name = None so sister species don't
        # show duplicate genus-level common names (e.g. 4 identical "Triceratops" rows).
        if override and override.get("common"):
            common_name = str(override["common"]).strip()
        elif is_extinct:
            common_name = None
        else:
            common_name = clean_common_name(cand.get("common_name") or gbif.get("common_name"), canonical)
        raw_aliases = list(cand.get("aliases") or [])
        if gbif.get("aliases") and not is_extinct:
            raw_aliases.extend(str(gbif["aliases"]).split("\t"))
        if is_extinct and (order_name in ("Saurischia", "Ornithischia")):
            raw_aliases.append("Dinosaur")
        if is_extinct and order_name == "Pterosauria":
            raw_aliases.append("Pterosaur")
        clean_aliases = []
        seen_alias_low = {canonical.lower(), (common_name or "").lower()}
        for a in raw_aliases:
            cleaned = clean_common_name(a, canonical)
            if (
                cleaned
                and cleaned.lower() not in seen_alias_low
                and cleaned.lower() not in NOISY_ALIAS_TOKENS
            ):
                seen_alias_low.add(cleaned.lower())
                clean_aliases.append(cleaned)

        # Clean fallback summary if Wikipedia had no article
        if not summary:
            display = common_name or canonical
            era_part = f" from the {geological_era}" if geological_era else ""
            extinct_part = "extinct " if is_extinct else ""
            fam_part = f" in the family {family}" if family else ""
            cls_part = f" ({class_name})" if class_name else ""
            summary = (
                f"{display} ({canonical}) is an {extinct_part}animal species{fam_part}{cls_part}{era_part}, "
                f"associated with {habitat.lower()} habitats."
            )

        # Global popularity score
        if is_extinct:
            pop = float(cand.get("curated_pop") or 0.15)
        else:
            obs = int(cand["observations_count"])
            pop = round(math.log1p(obs) / log_denom, 6) if obs > 0 else 0.05
            if cand.get("curated_pop"):
                pop = max(pop, float(cand["curated_pop"]))
            if key in iconic_extant_map:
                pop = max(pop, 0.80)

        # Image selection priority:
        # 1. Checked open-licensed iNaturalist medium_url
        # 2. Checked Wikimedia Commons paleoart / life photo (for iconic extinct & extant)
        # 3. Checked Wikipedia pageimage thumbnail with verified Commons open license (extant only)
        img_url = cand.get("image_url")
        img_lic = cand.get("image_license")
        img_credit = cand.get("image_credit")
        img_src = cand.get("image_source")
        if not img_url and key in wikimedia_map:
            wm = wikimedia_map[key]
            img_url = wm["image_url"]
            img_lic = wm["image_license"]
            img_credit = wm["image_credit"]
            img_src = wm["image_source"]
        if not img_url and not is_extinct and wiki.get("pageimage") and wiki.get("thumb_url"):
            cinfo = commons_lic_map.get(wiki["pageimage"])
            if cinfo and not is_rejected_image(
                wiki["thumb_url"], wiki["pageimage"], cinfo.get("description", "")
            ):
                img_url = wiki["thumb_url"]
                img_lic = cinfo["image_license"]
                img_credit = cinfo["image_credit"]
                img_src = "Wikimedia Commons"

        img_commercial_ok = 1 if (img_url and img_lic in COMMERCIAL_OK_LICENSES) else 0

        records.append(
            {
                "id": f"gbif-{gbif_key}",
                "gbif_taxon_key": gbif_key,
                "scientific_name": gbif.get("scientific_name") or canonical,
                "canonical_name": canonical,
                "common_name": common_name,
                "aliases": "\t".join(clean_aliases[:8]) if clean_aliases else None,
                "inat_taxon_id": cand.get("inat_taxon_id"),
                "observations_count": int(cand["observations_count"]),
                "popularity_score": pop,
                "rank": "SPECIES",
                "realm": realm,
                "kingdom": kingdom,
                "phylum": phylum,
                "class_name": class_name,
                "order_name": order_name,
                "family": family,
                "genus": genus,
                "habitat": habitat,
                "diet": diet,
                "activity_pattern": activity,
                "conservation_status": status,
                "continents": continents,
                "is_extinct": 1 if is_extinct else 0,
                "depth_zone": depth_zone,
                "geological_era": geological_era,
                "wikidata_id": wd.get("wikidata_id"),
                "weight_kg": override.get("weight_kg") or wd.get("weight_kg"),
                "length_cm": override.get("length_cm") or wd.get("length_cm"),
                "wingspan_cm": override.get("wingspan_cm") or wd.get("wingspan_cm"),
                "lifespan_years": override.get("lifespan_years") or wd.get("lifespan_years"),
                "top_speed_kmh": override.get("top_speed_kmh") or wd.get("top_speed_kmh"),
                "summary": summary,
                "wikipedia_url": wikipedia_url,
                "image_url": img_url,
                "image_license": img_lic,
                "image_credit": img_credit,
                "image_source": img_src,
                "image_commercial_ok": img_commercial_ok,
                "source": cand["source"],
                "updated_at": now_iso,
            }
        )

    # Sort deterministically by popularity DESC, canonical ASC
    records.sort(key=lambda r: (-r["popularity_score"], r["canonical_name"]))

    write_sqlite_database(records, SEED_DB_PATH)

    if sync_live and os.environ.get("LOCALAPPDATA"):
        live_dir = Path(os.environ["LOCALAPPDATA"]) / "com.biblos.app"
        live_dir.mkdir(parents=True, exist_ok=True)
        live_db = live_dir / "biblos.sqlite3"
        # Remove stale WAL/SHM before replacing
        for suffix in ("-wal", "-shm"):
            sidecar = live_dir / f"biblos.sqlite3{suffix}"
            if sidecar.exists():
                try:
                    sidecar.unlink()
                except OSError:
                    pass
        shutil.copy2(str(SEED_DB_PATH), str(live_db))
        print(f"[OK] Synced live database to {live_db}")


def main() -> int:
    parser = argparse.ArgumentParser(description="Rebuild Biblos multi-realm SQLite catalog.")
    parser.add_argument("--no-sync-live", action="store_true", help="Do not copy rebuilt DB to LOCALAPPDATA.")
    parser.add_argument("--max-pbdb-extra", type=int, default=800, help="Max extra PBDB dinosaur species to include.")
    parser.add_argument(
        "--realms",
        default="animals,plants,fungi,deep_sea,microcosmos",
        help="Comma-separated realms to include (animals,plants,fungi,deep_sea,microcosmos).",
    )
    args = parser.parse_args()
    realms = {r.strip().lower() for r in args.realms.split(",") if r.strip()}
    build_catalog(sync_live=not args.no_sync_live, max_pbdb_extra=args.max_pbdb_extra, enabled_realms=realms)
    return 0


if __name__ == "__main__":
    sys.exit(main())
