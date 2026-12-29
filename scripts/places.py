"""Which of the catalogue's regions a country, botanical region or place name belongs to.

The catalogue has eight region labels. "Australia" stands for the Australasian realm
(Australia, New Zealand, New Guinea), as in the app's own `infer_continents`. Pacific and
Atlantic islands far from any continent have no label, so they are listed in none of the
tables and resolve to nothing.
"""

from __future__ import annotations

import re

AFRICA = "Africa"
ASIA = "Asia"
EUROPE = "Europe"
NORTH_AMERICA = "North America"
SOUTH_AMERICA = "South America"
AUSTRALIA = "Australia"
ANTARCTICA = "Antarctica"
OCEANS = "Oceans"

REGION_ORDER = (AFRICA, ASIA, EUROPE, NORTH_AMERICA, SOUTH_AMERICA, AUSTRALIA, ANTARCTICA, OCEANS)

# ISO 3166 code, then the English names used in prose.
COUNTRIES = {
    AFRICA: """
        DZ Algeria|AO Angola|BJ Benin|BW Botswana|BF Burkina Faso|BI Burundi|CM Cameroon|CF Central African Republic
        TD Chad|KM Comoros|CG Republic of the Congo|CD Democratic Republic of the Congo/Democratic Republic of Congo/Congo
        CI Ivory Coast/Côte d'Ivoire|DJ Djibouti|EG Egypt|GQ Equatorial Guinea|ER Eritrea|SZ Eswatini/Swaziland
        ET Ethiopia|GA Gabon|GM Gambia|GH Ghana|GN Guinea|GW Guinea-Bissau|KE Kenya|LS Lesotho|LR Liberia|LY Libya
        MG Madagascar|MW Malawi|ML Mali|MR Mauritania|MU Mauritius|MA Morocco|MZ Mozambique|NA Namibia|NE Niger
        NG Nigeria|RE Réunion|RW Rwanda|SN Senegal|SC Seychelles|SL Sierra Leone|SO Somalia|ZA South Africa
        SS South Sudan|SD Sudan|TZ Tanzania|TG Togo|TN Tunisia|UG Uganda|EH Western Sahara|YT Mayotte|ZM Zambia|ZW Zimbabwe
    """,
    ASIA: """
        AF Afghanistan|AM Armenia|AZ Azerbaijan|BH Bahrain|BD Bangladesh|BT Bhutan|BN Brunei|KH Cambodia|CN China
        HK Hong Kong|IN India|ID Indonesia|IR Iran|IQ Iraq|IL Israel|JP Japan|JO Jordan|KZ Kazakhstan|KW Kuwait
        KG Kyrgyzstan|LA Laos|LB Lebanon|MO Macau|MY Malaysia|MV Maldives|MN Mongolia|MM Myanmar/Burma|NP Nepal
        KP North Korea|OM Oman|PK Pakistan|PS Palestine|PH Philippines|QA Qatar|SA Saudi Arabia|SG Singapore
        KR South Korea|LK Sri Lanka|SY Syria|TW Taiwan|TJ Tajikistan|TH Thailand|TL East Timor/Timor-Leste
        TM Turkmenistan|AE United Arab Emirates|UZ Uzbekistan|VN Vietnam|YE Yemen
    """,
    EUROPE: """
        AL Albania|AD Andorra|AT Austria|BY Belarus|BE Belgium|BA Bosnia and Herzegovina|BG Bulgaria|HR Croatia
        CZ Czech Republic/Czechia|DK Denmark|EE Estonia|FO Faroe Islands|FI Finland|FR France|DE Germany|GI Gibraltar
        GR Greece|GG Guernsey|HU Hungary|IS Iceland|IE Ireland|IM Isle of Man|IT Italy|JE Jersey|LV Latvia
        LI Liechtenstein|LT Lithuania|LU Luxembourg|MT Malta|MD Moldova|MC Monaco|ME Montenegro|NL Netherlands
        MK North Macedonia|NO Norway|PL Poland|PT Portugal|RO Romania|SM San Marino|RS Serbia|SK Slovakia
        SI Slovenia|ES Spain|SJ Svalbard|SE Sweden|CH Switzerland|UA Ukraine|GB United Kingdom|XK Kosovo
    """,
    NORTH_AMERICA: """
        AI Anguilla|AG Antigua and Barbuda|AW Aruba|BS Bahamas|BB Barbados|BZ Belize|BM Bermuda|VG British Virgin Islands
        CA Canada|KY Cayman Islands|CR Costa Rica|CU Cuba|CW Curaçao|DM Dominica|DO Dominican Republic|SV El Salvador
        GL Greenland|GD Grenada|GP Guadeloupe|GT Guatemala|HT Haiti|HN Honduras|JM Jamaica|MQ Martinique|MX Mexico
        MS Montserrat|NI Nicaragua|PA Panama|PR Puerto Rico|BL Saint Barthélemy|KN Saint Kitts and Nevis
        LC Saint Lucia|MF Saint Martin|PM Saint Pierre and Miquelon|VC Saint Vincent and the Grenadines
        SX Sint Maarten|BQ Bonaire|TT Trinidad and Tobago/Trinidad|TC Turks and Caicos Islands
        US United States/United States of America/USA|VI United States Virgin Islands
    """,
    SOUTH_AMERICA: """
        AR Argentina|BO Bolivia|BR Brazil|CL Chile|CO Colombia|EC Ecuador|FK Falkland Islands|GF French Guiana
        GY Guyana|PY Paraguay|PE Peru|SR Suriname|UY Uruguay|VE Venezuela
    """,
    AUSTRALIA: "AU Australia|NZ New Zealand|PG Papua New Guinea",
    ANTARCTICA: "AQ Antarctica",
}

# World Geographical Scheme for Recording Plant Distributions, level 3 codes.
BOTANICAL_REGIONS = {
    EUROPE: """
        DEN FIN FOR GRB ICE IRE NOR SVA SWE AUT BGM CZE GER HUN NET POL SWI BAL COR FRA POR SAR SPA ALB BUL GRC
        ITA KRI ROM SIC TUE YUG BLR BLT KRY RUC RUE RUN RUS RUW UKR
    """,
    AFRICA: """
        ALG EGY LBY MOR TUN WSA BEN BKN GAM GHA GNB GUI IVO LBR MLI MTN NGA NGR SEN SIE TOG BUR CAB CAF CMN CON
        EQG GAB GGI RWA ZAI CHA DJI ERI ETH SOC SOM SUD KEN TAN UGA ANG MLW MOZ ZAM ZIM BOT CPP CPV LES NAM NAT
        OFS SWZ TVL ALD COM MAU MDG REU ROD SEY
    """,
    ASIA: """
        ALT AMU BRY CTA IRK KAM KHA KRA KUR MAG PRM SAK TVA WSB YAK KAZ KGZ TKM TZK UZB TCS AFG CYP EAI IRN IRQ
        LBS PAL SIN TUR GST KUW OMA SAU YEM CHC CHH CHI CHM CHN CHQ CHS CHT CHX MON JAP KOR KZN NNS TAI ASS BAN
        EHM IND LDV MDV NEP PAK SRL WHM AND CBD LAO MYA NCB THA VIE BOR JAW LSI MLY MOL PHI SUL SUM
    """,
    AUSTRALIA: "NWG BIS NSW NTA QLD SOA TAS VIC WAU NZN NZS",
    NORTH_AMERICA: """
        ASK ALU GNL NUN NWT YUK ABT BRC MAN SAS LAB NBR NFL NSC ONT PEI QUE COL IDA MNT ORE WAS WYO ILL IOW KAN
        MIN MSO NDA NEB OKL SDA WIS CNT INI MAI MAS MIC NWH NWJ NWY OHI PEN RHO VER WVA ARI CAL NEV UTA NWM TEX
        ALA ARK DEL FLA GEO KTY LOU MRY MSI NCA SCA TEN VRG WDC MXC MXE MXG MXI MXN MXS MXT BLZ COS ELS GUA HON
        NIC PAN ARU BAH BER CAY CUB DOM HAI JAM LEE NLA PUE SWC TCI TRT VNA WIN
    """,
    SOUTH_AMERICA: "FRG GUY SUR VEN BOL CLM ECU GAL PER BZC BZE BZL BZN BZS AGE AGS AGW CLC CLN CLS JNF PAR URU FAL",
    ANTARCTICA: "ANT",
}

# Region names used by global checklists. Two regions mean "one or both of these".
CHECKLIST_REGIONS = {
    "africa": (AFRICA,),
    "asia": (ASIA,),
    "southern asia": (ASIA,),
    "southeast asia": (ASIA,),
    "southeastern asia": (ASIA,),
    "oriental region": (ASIA,),
    "china": (ASIA,),
    "middle east": (ASIA,),
    "europe": (EUROPE,),
    "european union": (EUROPE,),
    "pal": (ASIA, EUROPE),
    "eurasia": (ASIA, EUROPE),
    "europe & northern asia (excluding china)": (ASIA, EUROPE),
    "north america": (NORTH_AMERICA,),
    "middle america": (NORTH_AMERICA,),
    "central america": (NORTH_AMERICA,),
    "caribbean": (NORTH_AMERICA,),
    "latin america": (NORTH_AMERICA, SOUTH_AMERICA),
    "south america": (SOUTH_AMERICA,),
    "australia": (AUSTRALIA,),
    "australasia": (AUSTRALIA,),
    "antarctica": (ANTARCTICA,),
}

# Names in prose beyond the countries. An empty tuple stops a shorter name from matching inside.
PROSE_PLACES = {
    AFRICA: """
        Africa|African continent|African mainland|Sahara|Sahel|Maghreb|Congo Basin|Horn of Africa|Zanzibar|Kalahari|Serengeti|KwaZulu-Natal|Cape Province
    """,
    ASIA: """
        Asia|Southeast Asia|Middle East|Arabian Peninsula|Arabia|Himalayas|Himalaya|Siberia|Indian subcontinent|Borneo
        Sumatra|Java|Sulawesi|Bali|Malay Peninsula|Malay Archipelago|Peninsular Malaysia|Indochina|Tibet|Western Ghats
        Yunnan|Sichuan|Taiwan|Hokkaido|Honshu|Japanese Alps|Okinawa|Sri Lanka|Kamchatka|Sakhalin|Luzon|Mindanao|Assam|Kerala
    """,
    EUROPE: """
        Europe|Scandinavia|Great Britain|Britain|British Isles|England|Scotland|Wales|Iberian Peninsula|Iberia|Balkans
        Alps|Pyrenees|Corsica|Sardinia|Sicily|Crete|Carpathians
    """,
    NORTH_AMERICA: """
        North America|Central America|Mesoamerica|Caribbean|West Indies|Greater Antilles|Lesser Antilles|Hispaniola
        Baja California|Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|Florida|Idaho
        Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi
        Missouri|Montana|Nebraska|Nevada|New Hampshire|New Jersey|New Mexico|New York|North Carolina|North Dakota
        Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|South Carolina|South Dakota|Tennessee|Texas|Utah|Vermont
        Virginia|West Virginia|Wisconsin|Wyoming|Washington state|New England|Great Plains|Rocky Mountains|Appalachia
        Appalachian Mountains|Ontario|Quebec|Alberta|British Columbia|Manitoba|Saskatchewan|Nova Scotia|New Brunswick
        Newfoundland|Labrador|Yukon|Sonoran Desert|Mojave Desert|Chihuahuan Desert|Sierra Nevada of California|Oaxaca
        Chiapas|Veracruz
    """,
    SOUTH_AMERICA: """
        South America|Amazon|Amazonia|Amazon Basin|Amazon basin|Amazon rainforest|Andes|Patagonia|Galápagos Islands
        Galápagos|Galapagos Islands|Galapagos|Guianas|Guiana Shield|Atlantic Forest|Cerrado|Pantanal|Tierra del Fuego
    """,
    AUSTRALIA: """
        New Guinea|Tasmania|Queensland|New South Wales|Western Australia|South Australia|Northern Territory|Victoria (Australia)
        North Island|South Island|Australian Alps|Southern Alps
    """,
    ANTARCTICA: "Antarctic Peninsula",
}
AMBIGUOUS_PROSE = {
    "Eurasia": (ASIA, EUROPE),
    "the Americas": (NORTH_AMERICA, SOUTH_AMERICA),
    "North and South America": (NORTH_AMERICA, SOUTH_AMERICA),
    "North, Central and South America": (NORTH_AMERICA, SOUTH_AMERICA),
    "North, Central, and South America": (NORTH_AMERICA, SOUTH_AMERICA),
    "Central and South America": (NORTH_AMERICA, SOUTH_AMERICA),
    "Gulf of Mexico": (),
    "Gulf of California": (),
    "Gulf of Guinea": (),
    "Gulf of Alaska": (),
    "Caribbean Sea": (),
    "Sea of Japan": (),
    "South China Sea": (),
    "East China Sea": (),
    "Java Sea": (),
    "Indian Ocean": (),
}


def entries(text: str) -> list[str]:
    return [entry.strip() for line in text.strip().splitlines() for entry in line.split("|") if entry.strip()]


COUNTRY_REGION: dict[str, str] = {}
PLACE_REGIONS: dict[str, tuple[str, ...]] = dict(AMBIGUOUS_PROSE)
for region, text in COUNTRIES.items():
    for entry in entries(text):
        code, names = entry.split(" ", 1)
        COUNTRY_REGION[code] = region
        for name in names.split("/"):
            PLACE_REGIONS[name] = (region,)
for region, text in PROSE_PLACES.items():
    for name in entries(text):
        PLACE_REGIONS[name] = (region,)
# Too often the bird, the name, the US state or the river rather than the country.
for name in ("Jordan", "Jersey", "Chad", "Dominica", "Guinea", "Niger", "Mali"):
    PLACE_REGIONS.pop(name, None)

COUNTRIES_OF_AUSTRALIA = tuple(code for code, region in COUNTRY_REGION.items() if region == AUSTRALIA)
BOTANICAL_REGION = {code: region for region, text in BOTANICAL_REGIONS.items() for code in text.split()}

PLACE_PATTERN = re.compile(
    r"(?<![\w-])(" + "|".join(re.escape(name) for name in sorted(PLACE_REGIONS, key=len, reverse=True)) + r")(?![\w-])"
)


def regions_named_in(text: str) -> set[str]:
    found: set[str] = set()
    for match in PLACE_PATTERN.finditer(text):
        found.update(PLACE_REGIONS[match.group(1)])
    return found


def in_region_order(regions: set[str]) -> list[str]:
    return [region for region in REGION_ORDER if region in regions]
