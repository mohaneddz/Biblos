#!/usr/bin/env python3
"""Fill the geological periods the main catalogue build leaves empty or thin.

Writes src-tauri/data/period_fossils.json, which the app merges into the user's
catalogue on start, so it reaches existing installs and fresh builds alike.

Which animals to include is a hand-picked list. Each one is kept only if GBIF
knows the species and PBDB dates it, or its genus, inside the listed period.

Usage:
  python scripts/import_period_fossils.py
"""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import json
import urllib.parse

from rebuild_catalog import (
    COMMERCIAL_OK_LICENSES,
    REPO_ROOT,
    fetch_wikimedia_checked_image,
    fetch_wikipedia_batch,
    http_get_json,
    match_gbif_backbone,
)

OUTPUT = REPO_ROOT / "src-tauri" / "data" / "period_fossils.json"

# Millions of years, oldest then youngest (ICS 2024, as in geologicalPeriods.ts).
PERIOD_AGES = {
    "Cambrian": (538.8, 485.4),
    "Ordovician": (485.4, 443.8),
    "Silurian": (443.8, 419.2),
    "Devonian": (419.2, 358.9),
    "Carboniferous": (358.9, 298.9),
    "Permian": (298.9, 251.9),
    "Paleogene": (66.0, 23.0),
    "Neogene": (23.0, 2.58),
    "Quaternary": (2.58, 0.0),
}

SEA = ("Ocean", "Oceans")
FRESH = ("Freshwater, Wetlands", None)
LAND = ("Forest, Wetlands", None)

# period -> (species, phylum, class, (habitat, continents), diet)
FOSSILS: dict[str, list[tuple]] = {
    "Cambrian": [
        ("Anomalocaris canadensis", "Arthropoda", "Dinocaridida", SEA, "Carnivore"),
        ("Opabinia regalis", "Arthropoda", "Dinocaridida", SEA, "Carnivore"),
        ("Hurdia victoria", "Arthropoda", "Dinocaridida", SEA, "Carnivore"),
        ("Hallucigenia sparsa", "Lobopodia", "Xenusia", SEA, "Omnivore"),
        ("Aysheaia pedunculata", "Lobopodia", "Xenusia", SEA, "Carnivore"),
        ("Wiwaxia corrugata", "Mollusca", None, SEA, "Herbivore"),
        ("Pikaia gracilens", "Chordata", None, SEA, "Filter Feeder"),
        ("Metaspriggina walcotti", "Chordata", None, SEA, "Filter Feeder"),
        ("Marrella splendens", "Arthropoda", "Marrellomorpha", SEA, "Detritivore"),
        ("Waptia fieldensis", "Arthropoda", None, SEA, "Omnivore"),
        ("Canadaspis perfecta", "Arthropoda", None, SEA, "Detritivore"),
        ("Sidneyia inexpectans", "Arthropoda", None, SEA, "Carnivore"),
        ("Elrathia kingii", "Arthropoda", "Trilobita", SEA, "Detritivore"),
        ("Olenoides serratus", "Arthropoda", "Trilobita", SEA, "Carnivore"),
        ("Paradoxides paradoxissimus", "Arthropoda", "Trilobita", SEA, "Detritivore"),
        ("Peronopsis interstricta", "Arthropoda", "Trilobita", SEA, "Detritivore"),
        ("Ottoia prolifica", "Priapulida", None, SEA, "Carnivore"),
        ("Burgessochaeta setigera", "Annelida", "Polychaeta", SEA, "Detritivore"),
        ("Odontogriphus omalus", "Mollusca", None, SEA, "Herbivore"),
        ("Vauxia gracilenta", "Porifera", "Demospongiae", SEA, "Filter Feeder"),
    ],
    "Ordovician": [
        ("Isotelus rex", "Arthropoda", "Trilobita", SEA, "Carnivore"),
        ("Isotelus maximus", "Arthropoda", "Trilobita", SEA, "Carnivore"),
        ("Flexicalymene meeki", "Arthropoda", "Trilobita", SEA, "Detritivore"),
        ("Asaphus expansus", "Arthropoda", "Trilobita", SEA, "Detritivore"),
        ("Triarthrus eatoni", "Arthropoda", "Trilobita", SEA, "Detritivore"),
        ("Cryptolithus tesselatus", "Arthropoda", "Trilobita", SEA, "Filter Feeder"),
        ("Megalograptus ohioensis", "Arthropoda", "Merostomata", SEA, "Carnivore"),
        ("Pentecopterus decorahensis", "Arthropoda", "Merostomata", SEA, "Carnivore"),
        ("Aegirocassis benmoulai", "Arthropoda", "Dinocaridida", SEA, "Filter Feeder"),
        ("Cameroceras trentonense", "Mollusca", "Cephalopoda", SEA, "Carnivore"),
        ("Endoceras proteiforme", "Mollusca", "Cephalopoda", SEA, "Carnivore"),
        ("Arandaspis prionotolepis", "Chordata", None, SEA, "Filter Feeder"),
        ("Sacabambaspis janvieri", "Chordata", None, SEA, "Filter Feeder"),
        ("Astraspis desiderata", "Chordata", None, SEA, "Filter Feeder"),
        ("Promissum pulchrum", "Chordata", "Conodonta", SEA, "Carnivore"),
        ("Platystrophia ponderosa", "Brachiopoda", "Rhynchonellata", SEA, "Filter Feeder"),
        ("Rafinesquina alternata", "Brachiopoda", "Strophomenata", SEA, "Filter Feeder"),
        ("Hebertella occidentalis", "Brachiopoda", "Rhynchonellata", SEA, "Filter Feeder"),
    ],
    "Silurian": [
        ("Eurypterus remipes", "Arthropoda", "Merostomata", SEA, "Carnivore"),
        ("Pterygotus anglicus", "Arthropoda", "Merostomata", SEA, "Carnivore"),
        ("Acutiramus cummingsi", "Arthropoda", "Merostomata", SEA, "Carnivore"),
        ("Mixopterus kiaeri", "Arthropoda", "Merostomata", SEA, "Carnivore"),
        ("Carcinosoma newlini", "Arthropoda", "Merostomata", SEA, "Carnivore"),
        ("Slimonia acuminata", "Arthropoda", "Merostomata", SEA, "Carnivore"),
        ("Brontoscorpio anglicus", "Arthropoda", "Arachnida", SEA, "Carnivore"),
        ("Pneumodesmus newmani", "Arthropoda", "Diplopoda", LAND, "Detritivore"),
        ("Calymene blumenbachii", "Arthropoda", "Trilobita", SEA, "Detritivore"),
        ("Dalmanites limulurus", "Arthropoda", "Trilobita", SEA, "Detritivore"),
        ("Encrinurus punctatus", "Arthropoda", "Trilobita", SEA, "Detritivore"),
        ("Arctinurus boltoni", "Arthropoda", "Trilobita", SEA, "Detritivore"),
        ("Birkenia elegans", "Chordata", None, FRESH, "Filter Feeder"),
        ("Andreolepis hedei", "Chordata", "Actinopterygii", SEA, "Carnivore"),
        ("Guiyu oneiros", "Chordata", "Sarcopterygii", SEA, "Carnivore"),
        ("Entelognathus primordialis", "Chordata", "Placodermi", SEA, "Carnivore"),
        ("Pentamerus oblongus", "Brachiopoda", "Rhynchonellata", SEA, "Filter Feeder"),
        ("Halysites catenularius", "Cnidaria", "Anthozoa", SEA, "Filter Feeder"),
    ],
    "Devonian": [
        ("Dunkleosteus terrelli", "Chordata", "Placodermi", SEA, "Carnivore"),
        ("Bothriolepis canadensis", "Chordata", "Placodermi", FRESH, "Detritivore"),
        ("Coccosteus cuspidatus", "Chordata", "Placodermi", FRESH, "Carnivore"),
        ("Cladoselache fyleri", "Chordata", "Elasmobranchii", SEA, "Carnivore"),
        ("Cephalaspis lyelli", "Chordata", None, FRESH, "Detritivore"),
        ("Tiktaalik roseae", "Chordata", "Sarcopterygii", FRESH, "Carnivore"),
        ("Eusthenopteron foordi", "Chordata", "Sarcopterygii", FRESH, "Carnivore"),
        ("Panderichthys rhombolepis", "Chordata", "Sarcopterygii", FRESH, "Carnivore"),
        ("Acanthostega gunnari", "Chordata", "Amphibia", FRESH, "Carnivore"),
        ("Ichthyostega stensioei", "Chordata", "Amphibia", FRESH, "Carnivore"),
        ("Jaekelopterus rhenaniae", "Arthropoda", "Merostomata", FRESH, "Carnivore"),
        ("Walliserops trifurcatus", "Arthropoda", "Trilobita", SEA, "Detritivore"),
        ("Eldredgeops rana", "Arthropoda", "Trilobita", SEA, "Detritivore"),
        ("Terataspis grandis", "Arthropoda", "Trilobita", SEA, "Carnivore"),
        ("Mucrospirifer mucronatus", "Brachiopoda", "Rhynchonellata", SEA, "Filter Feeder"),
    ],
    "Carboniferous": [
        ("Meganeura monyi", "Arthropoda", "Insecta", LAND, "Carnivore"),
        ("Arthropleura armata", "Arthropoda", "Diplopoda", LAND, "Detritivore"),
        ("Pulmonoscorpius kirktonensis", "Arthropoda", "Arachnida", LAND, "Carnivore"),
        ("Megarachne servinei", "Arthropoda", "Merostomata", FRESH, "Omnivore"),
        ("Euproops danae", "Arthropoda", "Merostomata", FRESH, "Omnivore"),
        ("Tullimonstrum gregarium", "Incertae sedis", None, SEA, "Carnivore"),
        ("Stethacanthus altonensis", "Chordata", "Elasmobranchii", SEA, "Carnivore"),
        ("Edestus giganteus", "Chordata", "Chondrichthyes", SEA, "Carnivore"),
        ("Falcatus falcatus", "Chordata", "Chondrichthyes", SEA, "Carnivore"),
        ("Rhizodus hibberti", "Chordata", "Sarcopterygii", FRESH, "Carnivore"),
        ("Pederpes finneyae", "Chordata", "Amphibia", LAND, "Carnivore"),
        ("Crassigyrinus scoticus", "Chordata", "Amphibia", FRESH, "Carnivore"),
        ("Proterogyrinus scheelei", "Chordata", "Amphibia", FRESH, "Carnivore"),
        ("Hylonomus lyelli", "Chordata", "Reptilia", LAND, "Insectivore"),
        ("Petrolacosaurus kansensis", "Chordata", "Reptilia", LAND, "Insectivore"),
        ("Archaeothyris florensis", "Chordata", "Synapsida", LAND, "Carnivore"),
        ("Ophiacodon mirus", "Chordata", "Synapsida", LAND, "Carnivore"),
    ],
    "Permian": [
        ("Dimetrodon limbatus", "Chordata", "Synapsida", LAND, "Carnivore"),
        ("Edaphosaurus pogonias", "Chordata", "Synapsida", LAND, "Herbivore"),
        ("Cotylorhynchus romeri", "Chordata", "Synapsida", LAND, "Herbivore"),
        ("Moschops capensis", "Chordata", "Synapsida", LAND, "Herbivore"),
        ("Estemmenosuchus uralensis", "Chordata", "Synapsida", LAND, "Omnivore"),
        ("Inostrancevia alexandri", "Chordata", "Synapsida", LAND, "Carnivore"),
        ("Gorgonops torvus", "Chordata", "Synapsida", LAND, "Carnivore"),
        ("Dicynodon lacerticeps", "Chordata", "Synapsida", LAND, "Herbivore"),
        ("Scutosaurus karpinskii", "Chordata", "Reptilia", LAND, "Herbivore"),
        ("Mesosaurus tenuidens", "Chordata", "Reptilia", FRESH, "Carnivore"),
        ("Diplocaulus magnicornis", "Chordata", "Amphibia", FRESH, "Carnivore"),
        ("Eryops megacephalus", "Chordata", "Amphibia", FRESH, "Carnivore"),
        ("Seymouria baylorensis", "Chordata", "Amphibia", LAND, "Carnivore"),
        ("Helicoprion bessonowi", "Chordata", "Chondrichthyes", SEA, "Carnivore"),
    ],
    "Paleogene": [
        ("Titanoboa cerrejonensis", "Chordata", "Reptilia", FRESH, "Carnivore"),
        ("Gastornis parisiensis", "Chordata", "Aves", LAND, "Herbivore"),
        ("Pakicetus inachus", "Chordata", "Mammalia", FRESH, "Carnivore"),
        ("Ambulocetus natans", "Chordata", "Mammalia", FRESH, "Carnivore"),
        ("Basilosaurus cetoides", "Chordata", "Mammalia", SEA, "Carnivore"),
        ("Dorudon atrox", "Chordata", "Mammalia", SEA, "Carnivore"),
        ("Uintatherium anceps", "Chordata", "Mammalia", LAND, "Herbivore"),
        ("Moeritherium lyonsi", "Chordata", "Mammalia", FRESH, "Herbivore"),
        ("Arsinoitherium zitteli", "Chordata", "Mammalia", LAND, "Herbivore"),
        ("Darwinius masillae", "Chordata", "Mammalia", LAND, "Herbivore"),
        ("Icaronycteris index", "Chordata", "Mammalia", LAND, "Insectivore"),
        ("Mesohippus bairdii", "Chordata", "Mammalia", LAND, "Herbivore"),
        ("Hyaenodon horridus", "Chordata", "Mammalia", LAND, "Carnivore"),
        ("Archaeotherium mortoni", "Chordata", "Mammalia", LAND, "Omnivore"),
    ],
    "Neogene": [
        ("Deinotherium giganteum", "Chordata", "Mammalia", LAND, "Herbivore"),
        ("Platybelodon grangeri", "Chordata", "Mammalia", LAND, "Herbivore"),
        ("Chalicotherium goldfussi", "Chordata", "Mammalia", LAND, "Herbivore"),
        ("Amphicyon ingens", "Chordata", "Mammalia", LAND, "Carnivore"),
        ("Livyatan melvillei", "Chordata", "Mammalia", SEA, "Carnivore"),
        ("Thylacosmilus atrox", "Chordata", "Mammalia", LAND, "Carnivore"),
        ("Sivatherium giganteum", "Chordata", "Mammalia", LAND, "Herbivore"),
        ("Australopithecus afarensis", "Chordata", "Mammalia", LAND, "Omnivore"),
        ("Argentavis magnificens", "Chordata", "Aves", LAND, "Carnivore"),
        ("Kelenken guillermoi", "Chordata", "Aves", LAND, "Carnivore"),
        ("Pelagornis sandersi", "Chordata", "Aves", SEA, "Piscivore"),
        ("Purussaurus brasiliensis", "Chordata", "Reptilia", FRESH, "Carnivore"),
        ("Stupendemys geographica", "Chordata", "Reptilia", FRESH, "Omnivore"),
    ],
    "Quaternary": [
        ("Smilodon fatalis", "Chordata", "Mammalia", LAND, "Carnivore"),
        ("Mammut americanum", "Chordata", "Mammalia", LAND, "Herbivore"),
        ("Mammuthus columbi", "Chordata", "Mammalia", LAND, "Herbivore"),
        ("Coelodonta antiquitatis", "Chordata", "Mammalia", LAND, "Herbivore"),
        ("Megaloceros giganteus", "Chordata", "Mammalia", LAND, "Herbivore"),
        ("Megatherium americanum", "Chordata", "Mammalia", LAND, "Herbivore"),
        ("Glyptodon clavipes", "Chordata", "Mammalia", LAND, "Herbivore"),
        ("Arctodus simus", "Chordata", "Mammalia", LAND, "Omnivore"),
        ("Canis dirus", "Chordata", "Mammalia", LAND, "Carnivore"),
        ("Panthera spelaea", "Chordata", "Mammalia", LAND, "Carnivore"),
        ("Ursus spelaeus", "Chordata", "Mammalia", LAND, "Omnivore"),
        ("Diprotodon optatum", "Chordata", "Mammalia", LAND, "Herbivore"),
        ("Thylacoleo carnifex", "Chordata", "Mammalia", LAND, "Carnivore"),
        ("Gigantopithecus blacki", "Chordata", "Mammalia", LAND, "Herbivore"),
        ("Homo neanderthalensis", "Chordata", "Mammalia", LAND, "Omnivore"),
    ],
}


# The Commons search returned another animal, an outdated or whole-scene picture, or a paper figure.
REJECTED_PICTURES = {
    "Canis dirus",
    "Darwinius masillae",
    "Homo neanderthalensis",
    "Megarachne servinei",
    "Falcatus falcatus",
    "Flexicalymene meeki",
    "Guiyu oneiros",
    "Megalograptus ohioensis",
    "Ottoia prolifica",
    "Vauxia gracilenta",
}


def pbdb_range(name: str) -> tuple[float, float] | None:
    url = f"https://paleobiodb.org/data1.2/taxa/single.json?show=app&name={urllib.parse.quote(name)}"
    payload = http_get_json(url, timeout=30)
    records = payload.get("records") if isinstance(payload, dict) else None
    if not records or "fea" not in records[0]:
        return None
    return float(records[0]["fea"]), float(records[0]["lla"])


def build(period: str, entry: tuple) -> tuple[dict | None, str]:
    name, phylum, class_name, (habitat, continents), diet = entry
    genus = name.split()[0]
    age = pbdb_range(name) or pbdb_range(genus)
    oldest, youngest = PERIOD_AGES[period]
    if not age or not (age[0] > youngest and age[1] < oldest):
        return None, f"{name}: PBDB age {age} is not inside the {period}"
    gbif = match_gbif_backbone(name, "Animalia")
    if not gbif or gbif["canonical_name"] != name:
        return None, f"{name}: no exact GBIF species"
    image_url, image_license, image_credit, image_source = (
        (None, None, None, None) if name in REJECTED_PICTURES else fetch_wikimedia_checked_image(name, True, genus)
    )
    return {
        "id": f"gbif-{gbif['gbif_taxon_key']}",
        "gbif_taxon_key": gbif["gbif_taxon_key"],
        "scientific_name": gbif["scientific_name"],
        "canonical_name": name,
        "common_name": genus,
        "rank": "SPECIES",
        "realm": "Animals",
        "kingdom": "Animalia",
        "phylum": gbif["phylum"] or phylum,
        "class_name": class_name or gbif["class_name"],
        "order_name": gbif["order_name"],
        "family": gbif["family"],
        "genus": genus,
        "habitat": habitat,
        "diet": diet,
        "conservation_status": "Extinct",
        "continents": continents,
        "is_extinct": 1,
        "geological_era": period,
        "popularity_score": 0.6,
        "image_url": image_url,
        "image_license": image_license,
        "image_credit": image_credit,
        "image_source": image_source,
        "image_commercial_ok": int(bool(image_url) and image_license in COMMERCIAL_OK_LICENSES),
        "source": "PBDB+GBIF",
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }, ""


def main() -> None:
    jobs = [(period, entry) for period, entries in FOSSILS.items() for entry in entries]
    with ThreadPoolExecutor(max_workers=4) as pool:
        results = list(pool.map(lambda job: build(*job), jobs))
    records = [record for record, _ in results if record]
    for _, reason in results:
        if reason:
            print(f"[skipped] {reason}")

    wiki = fetch_wikipedia_batch([record["canonical_name"] for record in records])
    for record in records:
        page = wiki.get(record["canonical_name"].lower()) or {}
        record["summary"] = page.get("summary") or f"{record['genus']} is an extinct animal known from the {record['geological_era']} period."
        record["wikipedia_url"] = page.get("wikipedia_url")

    OUTPUT.write_text(json.dumps(records, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    for period in PERIOD_AGES:
        kept = [record for record in records if record["geological_era"] == period]
        pictured = sum(1 for record in kept if record["image_url"])
        print(f"{period}: {len(kept)} species, {pictured} with a picture")


if __name__ == "__main__":
    main()
