"""Decide what the catalogue may state about a species, from the cached source records.

Each value comes from a source that says so about this species, or it is None. Nothing is
derived from the class, order or kingdom except "Photosynthetic" for green plants.

Precedence:
  ranks         GBIF Backbone, then iNaturalist ancestry for ranks GBIF leaves empty
  status        IUCN Red List category (through GBIF), then Wikidata's IUCN statement
  continents    curated entry; marine species are "Oceans"; otherwise native range from the
                World Checklist of Vascular Plants, the IOC, ITIS and Catalogue of Life
                region lists, native country records and the Wikipedia lead; if none of those
                exists, the continents where GBIF holds a meaningful share of the records
  habitat       curated entry, then the Wikipedia lead, Wikidata and marine/freshwater flags
  activity      curated entry, then the Wikipedia lead, then Wikidata's diel cycle for land vertebrates
  diet          curated entry, then the Wikipedia lead
"""

from __future__ import annotations

from collections import Counter
from dataclasses import dataclass, field
import json
from pathlib import Path
import re
import sqlite3
import urllib.parse

import places
from species_sources import SOURCE_CACHE_PATH, WIKIDATA_PROPERTIES, SourceCache, accepted_key, match_key


RANKS = {"phylum": "phylum", "class_name": "class", "order_name": "order", "family": "family", "genus": "genus"}
FACT_COLUMNS = ("habitat", "diet", "activity_pattern", "conservation_status", "continents")

IUCN_LABELS = {
    "LC": "Least Concern",
    "NT": "Near Threatened",
    "VU": "Vulnerable",
    "EN": "Endangered",
    "CR": "Critically Endangered",
    "EW": "Extinct in the Wild",
    "EX": "Extinct",
    "DD": "Data Deficient",
}

# A region list entry needs at least this share of the species' GBIF records behind it, which
# drops vagrants and splits combined regions such as "Europe & Northern Asia". A species with
# millions of records elsewhere is confirmed by their number instead.
CONFIRMING_SHARE = 0.01
CONFIRMING_RECORDS = 1000
# Without any published range, a continent needs this many records and this share of them.
STANDALONE_RECORDS = 5
STANDALONE_SHARE = 0.05

ABSENT_STATUSES = {"ABSENT", "IRREGULAR", "DOUBTFUL", "EXCLUDED", "EXTINCT", "ERRONEOUS", "MISIDENTIFIED"}
ALIEN_MEANS = {"INTRODUCED", "INVASIVE", "NATURALISED", "MANAGED", "INTRODUCEDASSISTEDCOLONISATION", "VAGRANT", "UNCERTAIN"}
NATIVE_MEANS = {"NATIVE", "ENDEMIC", "NATIVEREINTRODUCED"}


@dataclass
class Facts:
    values: dict[str, object] = field(default_factory=dict)
    sources: dict[str, str] = field(default_factory=dict)

    def state(self, column: str, value: object, source: str) -> None:
        if value and not self.values.get(column):
            self.values[column] = value
            self.sources[column] = source


# ─── Wikipedia lead ─────────────────────────────────────────────────────────

SENTENCE_END = re.compile(r"(?<=[a-z0-9)\]][.!?])\s+(?=[A-Z])|\n+")
LOCATION_VERB = re.compile(
    r"\b(?:native (?:to|of|from|in)|endemic (?:to|in)|indigenous to|restricted to|confined to|resident in|widespread (?:in|across|throughout)"
    r"|(?:is|are|be|been|being|commonly|widely|mainly|mostly|primarily|only|usually|often|typically|also|and|species) (?:found|distributed|seen)"
    r"|found (?:only |mainly |mostly |primarily |chiefly |commonly |widely |naturally )?(?:in|on|across|throughout|from|along|at|off|around|near)"
    r"|distributed (?:in|across|throughout|from|along)|occur(?:s|ring)? (?:\w+ly )?(?:in|on|across|throughout|from|along|at|near|as)"
    r"|range(?:s|d)? (?:from|across|includes|extends|covers|is|in)|ranging from|distribution (?:includes|extends|is|ranges|covers)"
    r"|live(?:s|d)? (?:\w+ly )?(?:in|on|among|along|near|at)|living (?:in|on)|inhabit(?:s|ed|ing)?|breed(?:s|ing)? (?:in|on|across|from|throughout)"
    r"|nests? (?:in|on)|grow(?:s|ing) (?:\w+ly )?(?:in|on|along|at|as|near|from)|known (?:only )?from|dwells? in|dwelling in|common (?:in|on|across|throughout)"
    r"|prefer(?:s|red|ring)?|frequents?|thrives? in|habitats? (?:is|are|includes?|ranges?|of|include|consists?)|favou?rs?)\b"
)
# What follows these words is no longer about where the species naturally lives.
CLAUSE_STOP = re.compile(
    r";|\bwith (?:the|its) [\w' -]+ being\b|\b(?:introduced|introduction|naturali[sz]ed|invasive|vagrants?|escaped|escapes|cultivated|planted|captivity|farmed|except|excluding"
    r"|absent|avoid(?:s|ing)?|extirpated|extinct|not|never|rarely|rather than|unlike|formerly|historically|imported|feral|threatened|threats?"
    r"|destruction|loss|clearing|deforestation|whereas|while|although|though|but|named|related|similar to|differs|resembles|replaced"
    r"|preys?|preying|feeds?|feeding|eats?|eating|diet|collected|described|discovered|zoos?)\b",
    re.IGNORECASE,
)
OTHER_SUBJECT = re.compile(
    r"^(?:The (?:genus|family|subfamily|order|name|word|term|epithet|specific|scientific|generic|common name)|Other|Its (?:relatives|closest|name|predators|prey|diet|scientific)"
    r"|Members of|Unlike|Many|Some|Most|Larvae|The larvae|Threats|Predators)\b"
)

HABITAT_TERMS = (
    ("Coral Reef", r"coral reefs?|reefs?"),
    ("Ocean", r"oceans|open (?:sea|ocean)|open waters|pelagic|deep[- ]sea|deep waters|marine|seabed|sea ?floor|offshore|seagrass(?:es)?|kelp forests?"),
    ("Coastal", r"coastal (?=[a-z])(?!states?|plains?|cit(?:y|ies)|towns?|provinces?)|estuar(?:y|ies|ine)|intertidal|mangroves?|shorelines?|(?:rocky|sandy|sea) ?shores?|beaches|salt ?marsh(?:es)?|mud ?flats|lagoons?|tide ?pools?|sea ?cliffs?"),
    ("Freshwater", r"fresh ?water|(?:rivers?|lakes?|streams?|ponds?|creeks?|springs)(?! (?:valley|bank|basin|system|drainage|shore|edge|margin|side))"),
    ("Wetlands", r"wetlands?|marsh(?:es|y|lands?)?|swamps?|swampy|bogs?|fens?|peatlands?|floodplains?|flooded"),
    ("Tropical Rainforest", r"(?<!temperate )rain ?forests?|tropical (?:and subtropical )?(?:moist |wet |humid |evergreen |lowland |montane )*forests?|jungles?"),
    ("Forest", r"temperate rain ?forests?|forests?|forested|woodlands?|woods|wooded|taiga"),
    ("Savannah", r"savannah?s?"),
    ("Grassland", r"grass ?lands?|grassy|prairies?|steppes?|meadows?|pastures?|pampas|open fields?"),
    ("Desert", r"(?:semi-?)?deserts?|(?:semi-?)?arid(?! (?:#|grass|wood|savann|forest|steppe))|xeric"),
    ("Mountains", r"mountains?|mountainous|montane|sub-?alpine|alpine|highlands?"),
    ("Arctic & Tundra", r"tundra|Arctic(?! Ocean)|sea ice|pack ice|polar regions"),
)
HABITAT_PATTERNS = [(label, re.compile(rf"\b(?:{pattern})")) for label, pattern in HABITAT_TERMS]
BESIDE_WATER = re.compile(r"(?:near|along|beside|by|banks of|edges? of|shores of|sides of|close to|north|south|east|west|between)\W+(?:\w+\W+){0,5}$")
# "a species of freshwater fish", "is a marine gastropod"
WATER_KIND = re.compile(r"\b(?:is|are) (?:a|an|the|one)\b[^.;]{0,70}?\b(marine|saltwater|pelagic|deep[- ]sea|freshwater)\b (?!and terrestrial)[a-z]")

ACTIVITY_TERMS = {
    "Nocturnal": re.compile(r"\bnocturnal(?:ly)?\b(?! (?:moths?|insects?|pollinators?|predators?|animals|mammals|birds|primates|species))"),
    "Diurnal": re.compile(r"\bdiurnal(?:ly)?\b(?! (?:raptors?|predators?|birds of prey|animals|vertical|migration|species|ecological|equivalents?|counterparts?))"),
    "Crepuscular": re.compile(r"\bcrepuscular\b"),
    "Cathemeral": re.compile(r"\bcathemeral\b"),
}
NOT_ABOUT_IT = re.compile(r"\b(?:not|unlike|never|rather than|whereas|other|others|most|neither|than|instead of|both|partly|sometimes|less|more|either)\b(?:\W+\w+){0,6}\W*$", re.IGNORECASE)

DIET_TERMS = {
    "Herbivore": r"herbivorous|herbivores?",
    "Carnivore": r"carnivorous|carnivores?",
    "Omnivore": r"omnivorous|omnivores?",
    "Insectivore": r"insectivorous|insectivores?",
    "Piscivore": r"piscivorous|piscivores?",
    "Frugivore": r"frugivorous|frugivores?",
    "Detritivore": r"detritivorous|detritivores?",
    "Filter Feeder": r"filter[- ]feed(?:er|ers|ing)",
}
DIET_PATTERNS = {label: re.compile(rf"\b(?:{pattern})\b") for label, pattern in DIET_TERMS.items()}
DIET_SUBJECT = re.compile(r"\b(?:is|are|was|were|as|of|it|they)\b[^.;]{0,90}$", re.IGNORECASE)
SAPROTROPH = re.compile(r"\b(?:saprotroph(?:ic|s)?|saprobic|saprobe|saprophytic)\b")
WITHOUT_CHLOROPHYLL = re.compile(
    r"\b(?:holoparasit\w+|mycoheterotroph\w*|myco-heterotroph\w*|lacks? chlorophyll|no chlorophyll|without chlorophyll|non-?photosynthetic|achlorophyllous)\b",
    re.IGNORECASE,
)


def sentences(text: str) -> list[str]:
    return [part.strip() for part in SENTENCE_END.split(text) if part and part.strip()]


def location_clauses(lead: str) -> list[str]:
    """The part of each sentence that says where the species lives."""
    clauses = []
    for sentence in sentences(lead):
        if OTHER_SUBJECT.match(sentence):
            continue
        trigger = LOCATION_VERB.search(sentence)
        while trigger:
            stop = CLAUSE_STOP.search(sentence, trigger.end())
            end = stop.start() if stop else len(sentence)
            before = sentence[max(0, trigger.start() - 25) : trigger.start()]
            about_another = re.search(r"\bwith (?:the|its) [\w' -]+ being $", sentence[: trigger.start()])
            if not about_another and not re.search(r"\b(?:not|never|no longer|introduced|rarely|genus|family)\W+(?:\w+\W+){0,2}$", before):
                clauses.append(sentence[trigger.start() : end])
            trigger = LOCATION_VERB.search(sentence, max(end, trigger.end()))
    return clauses


def habitats_in(clause: str) -> list[tuple[int, str]]:
    found = []
    masked = clause
    for label, pattern in HABITAT_PATTERNS:
        for match in pattern.finditer(masked):
            if label == "Freshwater" and BESIDE_WATER.search(clause[: match.start()]):
                continue
            found.append((match.start(), label))
            # "coral reefs" and "rainforest" must not also count as "reef" water or plain forest.
            masked = masked[: match.start()] + "#" * (match.end() - match.start()) + masked[match.end() :]
    return found


def habitats_from_lead(lead: str) -> list[str]:
    ordered: list[str] = []
    first = sentences(lead)[:1]
    kind = WATER_KIND.search(first[0]) if first else None
    if kind:
        ordered.append("Freshwater" if kind.group(1) == "freshwater" else "Ocean")
    for clause in location_clauses(lead):
        ordered.extend(label for _, label in sorted(habitats_in(clause)))
    return list(dict.fromkeys(ordered))


def single_term(lead: str, patterns: dict[str, re.Pattern], needs_subject: bool) -> str | None:
    """The one label the lead applies to the species, or None when it is silent or mixed."""
    found = set()
    for sentence in sentences(lead):
        if OTHER_SUBJECT.match(sentence):
            continue
        for label, pattern in patterns.items():
            for match in pattern.finditer(sentence):
                before = sentence[: match.start()]
                if NOT_ABOUT_IT.search(before):
                    return None
                if needs_subject and not DIET_SUBJECT.search(before):
                    continue
                found.add(label)
    return found.pop() if len(found) == 1 else None


# ─── GBIF distributions and profiles ────────────────────────────────────────


def water_flags(profiles: list[dict]) -> dict[str, bool | None]:
    """Majority vote of the contributing checklists on marine, freshwater and terrestrial."""
    votes: dict[str, dict[str, bool]] = {"marine": {}, "freshwater": {}, "terrestrial": {}}
    words = {"marine": r"marin", "freshwater": r"fresh ?water|agua_doce|dulce", "terrestrial": r"terrest"}
    for index, profile in enumerate(profiles):
        source = profile.get("source") or f"unnamed {index}"
        text = (profile.get("habitat") or "").lower()
        named = {kind for kind, pattern in words.items() if re.search(pattern, text)}
        for kind in votes:
            if profile.get(kind) is not None:
                votes[kind][source] = bool(profile[kind])
            elif named:
                votes[kind].setdefault(source, kind in named)
    flags: dict[str, bool | None] = {}
    for kind, by_source in votes.items():
        positive = sum(by_source.values())
        flags[kind] = None if not by_source or positive * 2 == len(by_source) else positive * 2 > len(by_source)
    return flags


def is_plant_checklist(entry: dict) -> bool:
    """Botanical region codes. Catalogue of Life uses the same codes for some animals."""
    return (entry.get("locationId") or "").lower().startswith("tdwg:") and (
        "Vascular Plants" in (entry.get("source") or "") or (entry.get("source") or "") == "Catalogue of Life"
    )


def is_region_checklist(entry: dict) -> bool:
    source = entry.get("source") or ""
    return source.startswith(("IOC World Bird List", "The Integrated Taxonomic Information System", "Catalogue of Life"))


@dataclass
class Range:
    """What the distribution records of one species say, sorted by how much each can carry."""

    botanical: set[str] = field(default_factory=set)
    on_remote_islands: bool = False
    listed: list[tuple[str, ...]] = field(default_factory=list)
    breeding: list[tuple[str, ...]] = field(default_factory=list)
    native: set[str] = field(default_factory=set)
    alien_countries: dict[str, set[str]] = field(default_factory=dict)
    other_countries: dict[str, set[str]] = field(default_factory=dict)

    def mostly_alien(self, region: str) -> bool:
        alien = self.alien_countries.get(region, set()) - self.other_countries.get(region, set())
        return len(alien) > len(self.other_countries.get(region, set()))


def read_distributions(entries: list[dict], is_plant: bool) -> Range:
    found = Range()
    native_countries: set[str] = set()
    alien: set[str] = set()
    unspecified: set[str] = set()
    for entry in entries:
        if (entry.get("status") or "").upper() in ABSENT_STATUSES:
            continue
        means = (entry.get("establishmentMeans") or "").upper().replace("_", "")
        if is_plant_checklist(entry):
            region = places.BOTANICAL_REGION.get(entry["locationId"].split(":", 1)[1][:3].upper())
            if region and means not in ALIEN_MEANS:
                found.botanical.add(region) if is_plant else found.listed.append((region,))
            elif not region and is_plant and means not in ALIEN_MEANS:
                found.on_remote_islands = True
            continue
        regions = places.CHECKLIST_REGIONS.get((entry.get("locality") or "").strip().lower())
        if regions and is_region_checklist(entry) and means not in ALIEN_MEANS:
            target = found.breeding if entry.get("remarks") == "Breeding region" else found.listed
            target.append(regions)
            continue
        country = entry.get("country")
        if country not in places.COUNTRY_REGION:
            continue
        if means in NATIVE_MEANS:
            native_countries.add(country)
        elif means in ALIEN_MEANS:
            alien.add(country)
        else:
            unspecified.add(country)
    found.native = {places.COUNTRY_REGION[country] for country in native_countries}
    for country in alien - native_countries:
        found.alien_countries.setdefault(places.COUNTRY_REGION[country], set()).add(country)
    for country in native_countries | (unspecified - alien):
        found.other_countries.setdefault(places.COUNTRY_REGION[country], set()).add(country)
    return found


CONTINENT_FACETS = {
    "AFRICA": places.AFRICA,
    "ASIA": places.ASIA,
    "EUROPE": places.EUROPE,
    "NORTH_AMERICA": places.NORTH_AMERICA,
    "SOUTH_AMERICA": places.SOUTH_AMERICA,
    "ANTARCTICA": places.ANTARCTICA,
}


def records_by_region(occurrences: dict | None) -> dict[str, int]:
    if not occurrences:
        return {}
    continents = occurrences.get("continent") or {}
    counts = {region: continents.get(facet, 0) for facet, region in CONTINENT_FACETS.items()}
    countries = occurrences.get("country") or {}
    counts[places.AUSTRALIA] = min(
        continents.get("OCEANIA", 0), sum(countries.get(code, 0) for code in places.COUNTRIES_OF_AUSTRALIA)
    )
    return {region: count for region, count in counts.items() if count}


# ─── Resolver ───────────────────────────────────────────────────────────────


def cached_summaries() -> dict[str, dict]:
    """The two-sentence summaries `rebuild_catalog.py` keeps, for leads not fetched yet."""
    path = SOURCE_CACHE_PATH.parent / "wikipedia_batch_cache.json"
    if not path.exists():
        return {}
    pages = {}
    for name, entry in json.loads(path.read_text(encoding="utf-8")).items():
        if entry and entry.get("summary") and entry.get("wikipedia_url"):
            title = urllib.parse.unquote(entry["wikipedia_url"].rsplit("/", 1)[-1]).replace("_", " ")
            pages[name.capitalize()] = {"title": title, "lead": entry["summary"], "disambiguation": False}
    return pages


class Evidence:
    """All cached source records, indexed for one catalogue."""

    def __init__(self, cache: SourceCache) -> None:
        self.matches = cache.load("gbif_match")
        self.distributions = cache.load("gbif_distributions")
        self.profiles = cache.load("gbif_profiles")
        self.iucn = cache.load("gbif_iucn")
        self.occurrences = cache.load("gbif_occurrences")
        self.leads = {**cached_summaries(), **cache.load("wikipedia_lead")}
        self.wikidata = cache.load("wikidata")
        self.ancestry = cache.load("inat_ancestry")
        self.fossils = cache.load("pbdb")
        self.usual_order = self.usual_parent("family", "order")
        self.usual_class = self.usual_parent("order", "class")
        self.usual_phylum = self.usual_parent("class", "phylum")

    def usual_parent(self, child: str, parent: str) -> dict[str, str]:
        """Which order GBIF files most of a family under, and so on up the ranks."""
        seen: dict[str, Counter] = {}
        for match in self.matches.values():
            ranks = normalize_ranks({column: (match or {}).get(rank) for column, rank in RANKS.items()})
            by_name = {rank: ranks[column] for column, rank in RANKS.items()}
            if by_name[child] and by_name[parent]:
                seen.setdefault(by_name[child], Counter())[by_name[parent]] += 1
        return {name: parents.most_common(1)[0][0] for name, parents in seen.items()}

    def match(self, name: str, kingdom: str | None) -> dict | None:
        match = self.matches.get(match_key(name, kingdom)) or self.matches.get(match_key(name, None))
        return match if accepted_key(match) else None

    def lead(self, name: str) -> str:
        """The Wikipedia lead, only when the article is about this species."""
        page = self.leads.get(name)
        if not page or page["disambiguation"]:
            return ""
        genus, epithet = name.split(" ", 1)
        about_it = page["title"] == name or re.search(rf"\b{re.escape(genus)} (?:\([^)]*\) )?{re.escape(epithet)}\b", page["lead"][:600])
        return page["lead"] if about_it else ""

    def genus_lead(self, name: str) -> str:
        page = self.leads.get(name)
        genus = name.split(" ", 1)[0]
        if page and page["title"].split(" (")[0] == genus and re.search(r"\bgenus\b", page["lead"][:250]):
            return page["lead"]
        return ""

    def wikidata_labels(self, item: str | None, prop: str) -> list[str]:
        return (self.wikidata.get(WIKIDATA_PROPERTIES[prop]) or {}).get(item or "", [])


def normalize_ranks(ranks: dict[str, str | None]) -> dict[str, str | None]:
    """GBIF files the reptile orders as classes; the app's tree expects orders of Reptilia."""
    if ranks.get("class_name") in ("Squamata", "Testudines", "Crocodylia", "Sphenodontia"):
        ranks["order_name"] = "Rhynchocephalia" if ranks["class_name"] == "Sphenodontia" else ranks["class_name"]
        ranks["class_name"] = "Reptilia"
    if ranks.get("order_name") == "Caudata":
        ranks["order_name"] = "Urodela"
    return ranks


def resolve_ranks(row: dict, evidence: Evidence, facts: Facts) -> None:
    match = evidence.match(row["canonical_name"], row["kingdom"]) or {}
    ancestors = (evidence.ancestry.get(str(row["inat_taxon_id"])) or {}).get("ancestors") or {}
    if ancestors.get("kingdom") not in (None, row["kingdom"]) and row["kingdom"] in ("Animalia", "Plantae", "Fungi"):
        ancestors = {}
    backbone = normalize_ranks({column: match.get(rank) for column, rank in RANKS.items()})
    second = normalize_ranks({column: ancestors.get(rank) for column, rank in RANKS.items()})
    fossil = normalize_ranks({column: row.get(column) for column in RANKS}) if row["is_extinct"] else {}

    # From the family up, so that a gap is filled from the same classification where possible.
    for column in ("genus", "family", "order_name", "class_name", "phylum"):
        facts.state(column, backbone[column], "GBIF Backbone")
        if column == "order_name":
            facts.state(column, evidence.usual_order.get(facts.values.get("family")), "GBIF Backbone")
        if column == "class_name":
            facts.state(column, evidence.usual_class.get(facts.values.get("order_name")), "GBIF Backbone")
        facts.state(column, second[column], "iNaturalist")
        known = fossil.get(column)
        misplaced = column == "order_name" and evidence.usual_class.get(known) not in (None, backbone["class_name"] or fossil.get("class_name"))
        if not misplaced:
            facts.state(column, known, "Paleobiology Database")
        if column == "phylum":
            facts.state(column, evidence.usual_phylum.get(facts.values.get("class_name")), "GBIF Backbone")
    facts.state("genus", row["canonical_name"].split()[0], "Scientific name")


def resolve_status(row: dict, evidence: Evidence, taxon: str, wikidata_status: str | None, facts: Facts) -> None:
    if row["is_extinct"]:
        facts.state("conservation_status", "Extinct", "Fossil record")
        return
    code = (evidence.iucn.get(taxon) or {}).get("code")
    facts.state("conservation_status", IUCN_LABELS.get(code), "IUCN Red List")
    facts.state("conservation_status", wikidata_status, "Wikidata")


REMOTE_ISLANDS = re.compile(
    r"\b(?:Hawaii|Hawaiʻi|Hawaiian|Fiji|Samoa|Tonga|Guam|Mariana|Vanuatu|New Caledonia|Solomon Islands|Canary Islands|Madeira|Azores"
    r"|Cape Verde|French Polynesia|Society Islands|Marquesas|Tahiti|Micronesia|Norfolk Island|Lord Howe Island|Saint Helena|Palau)\b"
)


def is_island_endemic(lead: str) -> bool:
    """Lives only on islands the catalogue has no region for, whatever country they belong to."""
    return any(re.match(r"(?:endemic|native|restricted|confined)", clause) and REMOTE_ISLANDS.search(clause) for clause in location_clauses(lead))


def needs_record_counts(name: str, taxon: str, is_plant: bool, evidence: Evidence) -> bool:
    """True when no source publishes a range, so only the records can say where a species lives."""
    flags = water_flags(evidence.profiles.get(taxon) or [])
    if flags["marine"] and not flags["terrestrial"] and not flags["freshwater"]:
        return False
    published = read_distributions(evidence.distributions.get(taxon) or [], is_plant)
    if published.botanical or published.native or any(len(claim) == 1 for claim in published.listed + published.breeding):
        return False
    return not any(places.regions_named_in(clause) for clause in location_clauses(evidence.lead(name)))


def resolve_continents(row: dict, evidence: Evidence, taxon: str, lead: str, facts: Facts) -> None:
    if row["is_extinct"]:
        countries = evidence.fossils.get(row["canonical_name"]) or []
        regions = {places.COUNTRY_REGION[code] for code in countries if code in places.COUNTRY_REGION}
        facts.state("continents", ", ".join(places.in_region_order(regions)), "Paleobiology Database")
        return

    stated: set[str] = set()
    for clause in location_clauses(lead):
        stated |= places.regions_named_in(clause)

    flags = water_flags(evidence.profiles.get(taxon) or [])
    if flags["marine"] and not flags["terrestrial"] and not flags["freshwater"]:
        facts.state("continents", ", ".join(places.in_region_order(stated | {places.OCEANS})), "GBIF species profiles")
        return
    oceans = {places.OCEANS} if flags["marine"] else set()

    published = read_distributions(evidence.distributions.get(taxon) or [], row["kingdom"] == "Plantae")
    if published.botanical:
        facts.state("continents", ", ".join(places.in_region_order(published.botanical)), "World Checklist of Vascular Plants")
        return

    if published.on_remote_islands or (not stated and is_island_endemic(lead)):
        return

    records = records_by_region(evidence.occurrences.get(taxon))
    total = sum(records.values())
    share = {region: count / total for region, count in records.items()} if total else {}

    def confirmed(region: str) -> bool:
        return share.get(region, 0) >= CONFIRMING_SHARE or records.get(region, 0) >= CONFIRMING_RECORDS

    claims = published.listed + published.breeding
    supported: set[str] = set()
    for claim in claims:
        for region in claim:
            certain = len(claim) == 1 and (not total or claim in published.breeding)
            # A combined region is split by the countries that list the species.
            listed = len(claim) > 1 and not total and published.other_countries.get(region)
            if certain or listed or confirmed(region):
                supported.add(region)
    regions = {region for region in supported if not published.mostly_alien(region)}
    regions |= {region for region in published.native if not total or confirmed(region)}
    if not regions and not stated and len(supported) == 1:
        # Introduced within its only region, such as a salamander moved between US states.
        regions = supported
    if regions or stated:
        source = "GBIF distributions" if regions else "Wikipedia"
        facts.state("continents", ", ".join(places.in_region_order(regions | stated | oceans)), source)
        return

    recorded = {
        region
        for region, count in records.items()
        if count >= STANDALONE_RECORDS and share[region] >= STANDALONE_SHARE and not published.mostly_alien(region)
    }
    facts.state("continents", ", ".join(places.in_region_order(recorded | (oceans if recorded else set()))), "GBIF records")


def resolve_habitat(row: dict, evidence: Evidence, taxon: str, lead: str, facts: Facts) -> None:
    flags = water_flags(evidence.profiles.get(taxon) or [])
    found = habitats_from_lead(lead)
    source = "Wikipedia"
    if not found:
        source = "Wikidata"
        for label in evidence.wikidata_labels(row["wikidata_id"], "habitat"):
            found.extend(name for _, name in sorted(habitats_in(label)))
        found = list(dict.fromkeys(found))
    if flags["marine"] is False:
        found = [label for label in found if label not in ("Ocean", "Coral Reef")]
    if flags["marine"] and not flags["terrestrial"] and not {"Ocean", "Coral Reef", "Coastal"} & set(found):
        found = ["Ocean", *found]
    if flags["freshwater"] and flags["terrestrial"] is not True and "Freshwater" not in found:
        found = ["Freshwater", *found]
    if source == "Wikidata" and found in (["Ocean"], ["Freshwater"], ["Freshwater", "Ocean"]):
        source = "GBIF species profiles"
    facts.state("habitat", ", ".join(found[:4]), source)


DIEL_LABELS = (("nocturnal", "Nocturnal"), ("diurnal", "Diurnal"), ("crepuscular", "Crepuscular"), ("cathemeral", "Cathemeral"))


# Wikidata applies "diurnality" to insects in bulk, including known night-active ones.
CLASSES_WITH_DIEL_DATA = {"Aves", "Mammalia", "Reptilia", "Amphibia"}


def resolve_activity(row: dict, evidence: Evidence, lead: str, facts: Facts) -> None:
    if row["kingdom"] != "Animalia" or row["is_extinct"]:
        return
    facts.state("activity_pattern", single_term(lead, ACTIVITY_TERMS, needs_subject=False), "Wikipedia")
    if facts.values.get("class_name") not in CLASSES_WITH_DIEL_DATA:
        return
    labels = evidence.wikidata_labels(row["wikidata_id"], "diel_cycle")
    stated = {name for label in labels for word, name in DIEL_LABELS if word in label}
    if len(stated) == 1:
        facts.state("activity_pattern", stated.pop(), "Wikidata")


def resolve_diet(row: dict, evidence: Evidence, lead: str, facts: Facts) -> None:
    if row["kingdom"] == "Plantae":
        if not WITHOUT_CHLOROPHYLL.search(lead):
            facts.state("diet", "Photosynthetic", "Green plant")
    elif row["kingdom"] == "Fungi":
        found = SAPROTROPH.search(lead)
        if found and not NOT_ABOUT_IT.search(lead[: found.start()].rsplit(".", 1)[-1]):
            facts.state("diet", "Saprotrophic", "Wikipedia")
    elif row["kingdom"] == "Animalia":
        # A diet stated for a whole genus holds for each of its species.
        facts.state("diet", single_term(lead or evidence.genus_lead(row["canonical_name"]), DIET_PATTERNS, needs_subject=True), "Wikipedia")


# GBIF's records of people are mostly museum and burial finds.
HAND_ENTERED = {
    "Homo sapiens": {"continents": "Africa, Asia, Europe, North America, South America, Australia"},
}
CURATED_FIELDS = {
    "habitat": "habitat",
    "diet": "diet",
    "activity": "activity_pattern",
    "continents": "continents",
}


def resolve(row: dict, evidence: Evidence, curated: dict | None, wikidata_status: str | None) -> Facts:
    """Every rank and ecological fact the sources support for one species.

    `row` needs canonical_name, kingdom, inat_taxon_id, wikidata_id and is_extinct, plus the
    current ranks when the species is extinct.
    """
    facts = Facts()
    match = evidence.match(row["canonical_name"], row["kingdom"])
    taxon = str(accepted_key(match) or "")
    lead = evidence.lead(row["canonical_name"])
    for given, column in CURATED_FIELDS.items():
        facts.state(column, (curated or {}).get(given), "Curated")
        facts.state(column, HAND_ENTERED.get(row["canonical_name"], {}).get(given), "Curated")
    resolve_ranks(row, evidence, facts)
    resolve_status(row, evidence, taxon, wikidata_status, facts)
    resolve_continents(row, evidence, taxon, lead, facts)
    resolve_habitat(row, evidence, taxon, lead, facts)
    resolve_activity(row, evidence, lead, facts)
    resolve_diet(row, evidence, lead, facts)
    for column in (*RANKS, *FACT_COLUMNS):
        facts.values.setdefault(column, None)
    return facts


# ─── Summaries ──────────────────────────────────────────────────────────────

SUMMARY_LIMIT = 480
GENERATED_SUMMARY = re.compile(r" is an (?:extinct )?animal species\b|, associated with .* habitats\.$")
KINGDOM_NOUN = {
    "Animalia": "animal",
    "Plantae": "plant",
    "Fungi": "fungus",
    "Bacteria": "bacterium",
    "Archaea": "archaeon",
}


def clean_summary(text: str) -> str:
    """Remove what a stripped pronunciation template leaves behind: `()`, `(; meaning x)`."""
    text = re.sub(r"\(\s*[;,:]\s*(?!(?:or|and)\s*\))", "(", text)
    text = re.sub(r"\s*\((?:\s|[,;]|\bor\b|\band\b)*\)", "", text)
    text = re.sub(r"\(\s+", "(", text)
    return re.sub(r"\s+([,.;])", r"\1", re.sub(r"\s{2,}", " ", text)).strip()


def summary_from_lead(lead: str) -> str | None:
    text = " ".join(sentences(lead)[:2])
    if len(text) > SUMMARY_LIMIT:
        text = text[: SUMMARY_LIMIT - 3].rsplit(" ", 1)[0] + "..."
    return clean_summary(text) or None


def generated_summary(row: dict, facts: Facts) -> str:
    """One sentence for a species without an article, made only of its name, kingdom and family."""
    canonical = row["canonical_name"]
    name = f"{row['common_name']} ({canonical})" if row.get("common_name") else canonical
    noun = KINGDOM_NOUN.get(row["kingdom"], "organism")
    extinct = "extinct " if row["is_extinct"] else ""
    group = facts.values.get("family") or facts.values.get("order_name")
    placed = f" in the {'family' if facts.values.get('family') else 'order'} {group}" if group else ""
    return f"{name} is a species of {extinct}{noun}{placed}."


def is_generated(summary: str | None) -> bool:
    return bool(summary and GENERATED_SUMMARY.search(summary))


def write_fact_sources(path: Path, sources_by_key: dict[int, dict[str, str]]) -> None:
    """Record next to the index where every rank and fact came from, for `check_species_index.py`."""
    connection = sqlite3.connect(str(path))
    with connection:
        connection.execute("DROP TABLE IF EXISTS species_fact_sources")
        connection.execute("CREATE TABLE species_fact_sources (gbif_taxon_key INTEGER PRIMARY KEY, sources TEXT NOT NULL)")
        connection.executemany(
            "INSERT INTO species_fact_sources VALUES (?, ?)",
            [(key, json.dumps(sources, separators=(",", ":"))) for key, sources in sources_by_key.items()],
        )
    connection.close()


def tally_sources(all_facts: list[Facts]) -> dict[str, Counter]:
    tally: dict[str, Counter] = {}
    for facts in all_facts:
        for column in (*RANKS, *FACT_COLUMNS):
            tally.setdefault(column, Counter())[facts.sources.get(column, "unknown")] += 1
    return tally
