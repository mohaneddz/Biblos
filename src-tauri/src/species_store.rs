use std::{
    cmp::Ordering,
    collections::{HashMap, HashSet},
    env, fs,
    path::{Path, PathBuf},
    sync::{Mutex, OnceLock},
};

use anyhow::{anyhow, Context, Result};
use chrono::Utc;
use reqwest::Client;
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::{AppHandle, Manager};

const SEED_PAGE_SIZE: usize = 100;
const BIBLOS_USER_AGENT: &str = "Biblos/0.9.0 (contact@biblos.app)";
const GBIF_BACKBONE_DATASET_KEY: &str = "d7dddbf4-2cf0-4f39-9b2a-bb099caae36c";

fn build_http_client(timeout_secs: u64) -> Result<Client> {
    Client::builder()
        .user_agent(BIBLOS_USER_AGENT)
        .timeout(std::time::Duration::from_secs(timeout_secs))
        .build()
        .map_err(Into::into)
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SpeciesSearchHit {
    pub id: String,
    pub gbif_taxon_key: i64,
    pub scientific_name: String,
    pub canonical_name: String,
    pub common_name: Option<String>,
    pub rank: String,
    #[serde(default)]
    pub realm: Option<String>,
    pub kingdom: Option<String>,
    pub phylum: Option<String>,
    pub class_name: Option<String>,
    pub order_name: Option<String>,
    pub family: Option<String>,
    pub genus: Option<String>,
    pub habitat: Option<String>,
    pub diet: Option<String>,
    pub activity_pattern: Option<String>,
    pub conservation_status: Option<String>,
    pub continents: Option<String>,
    /// Alternate vernacular names / synonyms (populated from iNaturalist or GBIF vernacularNames)
    pub aliases: Vec<String>,
    /// iNaturalist taxon ID — None when the hit was not sourced from iNaturalist
    pub inat_taxon_id: Option<i64>,
    /// Global observation count (from iNaturalist)
    #[serde(default)]
    pub observations_count: i64,
    /// Popularity score normalised to 0-1 globally
    pub popularity_score: f64,
    /// Whether the species is extinct / prehistoric
    #[serde(default)]
    pub is_extinct: bool,
    /// Ocean depth zone for deep-sea / Abyssal species
    #[serde(default)]
    pub depth_zone: Option<String>,
    /// Geological era for extinct/prehistoric species (e.g. Late Cretaceous)
    #[serde(default)]
    pub geological_era: Option<String>,
    /// Wikidata entity Q-ID (e.g. Q140)
    #[serde(default)]
    pub wikidata_id: Option<String>,
    /// Adult mass in kilograms (Wikidata)
    #[serde(default)]
    pub weight_kg: Option<f64>,
    /// Body length in centimeters (Wikidata)
    #[serde(default)]
    pub length_cm: Option<f64>,
    /// Wingspan in centimeters (Wikidata)
    #[serde(default)]
    pub wingspan_cm: Option<f64>,
    /// Lifespan in years (Wikidata)
    #[serde(default)]
    pub lifespan_years: Option<f64>,
    /// Top speed in km/h (Wikidata)
    #[serde(default)]
    pub top_speed_kmh: Option<f64>,
    /// Concise 1-2 sentence species description
    #[serde(default)]
    pub summary: Option<String>,
    /// Verified English Wikipedia article URL
    #[serde(default)]
    pub wikipedia_url: Option<String>,
    /// Checked medium-size image URL (life photo or paleoart reconstruction)
    #[serde(default)]
    pub image_url: Option<String>,
    /// Open license string for image_url
    #[serde(default)]
    pub image_license: Option<String>,
    /// Attribution credit for image_url
    #[serde(default)]
    pub image_credit: Option<String>,
    /// Source of image_url (e.g. iNaturalist, Wikimedia Commons)
    #[serde(default)]
    pub image_source: Option<String>,
    /// True if image_license permits commercial use (CC0, PD, CC BY, CC BY-SA, CC BY-ND)
    #[serde(default)]
    pub image_commercial_ok: bool,
    pub source: String,
    pub updated_at: String,
    pub score: f64,
    pub match_reason: String,
    pub is_live_fallback: bool,
}

/// Optional server-side filters for `search_species_local`.
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct SearchFilters {
    pub realm: Option<String>,
    pub kingdom: Option<String>,
    pub phylum: Option<String>,
    pub class_name: Option<String>,
    pub order: Option<String>,
    pub family: Option<String>,
    pub genus: Option<String>,
    pub species: Option<String>,
    pub taxon: Option<String>,
    pub habitat: Option<String>,
    pub diet: Option<String>,
    pub activity_pattern: Option<String>,
    pub conservation_status: Option<String>,
    pub continent: Option<String>,
    pub country: Option<String>,
    pub depth_zone: Option<String>,
    pub extinct_only: Option<bool>,
    pub deep_sea_only: Option<bool>,
    /// Any of these, matched inside `geological_era`, so "jurassic" also finds "Late Jurassic".
    pub era_tokens: Option<Vec<String>>,
    /// Numeric measurement filters (cm, kg, years, km/h)
    pub min_length_cm: Option<f64>,
    pub max_length_cm: Option<f64>,
    pub min_weight_kg: Option<f64>,
    pub max_weight_kg: Option<f64>,
    pub min_lifespan_years: Option<f64>,
    pub max_lifespan_years: Option<f64>,
    pub min_speed_kmh: Option<f64>,
    /// Server-side sort order ("relevance" | "name-asc" | "class" | "largest" | "heaviest" | "longest-lived" | "fastest")
    pub sort_by: Option<String>,
}

/// Result type for the `parse_query_to_filters` command.
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct StructuredFilters {
    pub habitat: Option<String>,
    pub diet: Option<String>,
    pub activity_pattern: Option<String>,
    pub conservation_status: Option<String>,
    pub continent: Option<String>,
    pub class_name: Option<String>,
    pub text_remainder: Option<String>,
}

/// Result type for the `search_inat_autocomplete` command.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InatAutocompleteResponse {
    pub hits: Vec<SpeciesSearchHit>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SearchResponse {
    pub hits: Vec<SpeciesSearchHit>,
    pub used_live_fallback: bool,
    #[serde(default)]
    pub total_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct FilterCounts {
    pub realms: HashMap<String, usize>,
    pub classes: HashMap<String, usize>,
    pub statuses: HashMap<String, usize>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SpeciesProfilePayload {
    pub id: String,
    pub gbif_taxon_key: i64,
    pub animal: Value,
    pub cached: bool,
    pub partial: bool,
}

#[derive(Debug, Clone, Deserialize)]
struct GbifSearchResponse {
    #[serde(default)]
    results: Vec<GbifSpeciesSearchItem>,
}

#[derive(Debug, Clone, Deserialize)]
struct GbifSpeciesSearchItem {
    #[serde(rename = "key")]
    key: Option<i64>,
    #[serde(rename = "nubKey")]
    nub_key: Option<i64>,
    #[serde(rename = "taxonKey")]
    taxon_key: Option<i64>,
    #[serde(rename = "acceptedTaxonKey")]
    accepted_taxon_key: Option<i64>,
    #[serde(rename = "acceptedKey")]
    accepted_key: Option<i64>,
    #[serde(rename = "scientificName")]
    scientific_name: Option<String>,
    #[serde(rename = "canonicalName")]
    canonical_name: Option<String>,
    #[serde(rename = "vernacularName")]
    vernacular_name: Option<String>,
    #[serde(rename = "vernacularNames", default)]
    vernacular_names: Vec<GbifVernacularName>,
    rank: Option<String>,
    kingdom: Option<String>,
    phylum: Option<String>,
    #[serde(rename = "class")]
    class_name: Option<String>,
    order: Option<String>,
    family: Option<String>,
    genus: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
struct GbifVernacularName {
    #[serde(rename = "vernacularName")]
    vernacular_name: Option<String>,
    language: Option<String>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
struct GbifSpeciesDetails {
    #[serde(rename = "taxonKey", alias = "key")]
    taxon_key: Option<i64>,
    #[serde(rename = "scientificName")]
    scientific_name: Option<String>,
    #[serde(rename = "canonicalName")]
    canonical_name: Option<String>,
    #[serde(rename = "vernacularName")]
    vernacular_name: Option<String>,
    rank: Option<String>,
    kingdom: Option<String>,
    phylum: Option<String>,
    #[serde(rename = "class")]
    class_name: Option<String>,
    order: Option<String>,
    family: Option<String>,
    genus: Option<String>,
    species: Option<String>,
    habitat: Option<String>,
    threat: Option<String>,
    native: Option<bool>,
    extinct: Option<bool>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
struct WikipediaSummary {
    title: Option<String>,
    extract: Option<String>,
    thumbnail: Option<WikipediaImage>,
    originalimage: Option<WikipediaImage>,
    content_urls: Option<WikipediaContentUrls>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
struct WikipediaImage {
    source: Option<String>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
struct WikipediaContentUrls {
    desktop: Option<WikipediaDesktopUrl>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
struct WikipediaDesktopUrl {
    page: Option<String>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
struct WikidataSearchResponse {
    #[serde(default)]
    search: Vec<WikidataSearchItem>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
struct WikidataSearchItem {
    id: Option<String>,
    label: Option<String>,
    description: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
struct INaturalistSearchResponse {
    #[serde(default)]
    results: Vec<INaturalistTaxon>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
struct INaturalistTaxon {
    id: Option<i64>,
    name: Option<String>,
    preferred_common_name: Option<String>,
    iconic_taxon_name: Option<String>,
    default_photo: Option<INaturalistPhoto>,
    #[serde(default)]
    observations_count: Option<i64>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
struct INaturalistPhoto {
    medium_url: Option<String>,
    large_url: Option<String>,
    original_url: Option<String>,
    license_code: Option<String>,
    attribution: Option<String>,
    attribution_name: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
struct GroqChatResponse {
    choices: Vec<GroqChoice>,
}

#[derive(Debug, Clone, Deserialize)]
struct GroqChoice {
    message: GroqMessage,
}

#[derive(Debug, Clone, Deserialize)]
struct GroqMessage {
    content: Option<String>,
}

#[derive(Debug, Clone)]
struct IndexRecord {
    gbif_taxon_key: i64,
    scientific_name: String,
    canonical_name: String,
    common_name: Option<String>,
    /// Tab-separated alternate names stored in DB, split on read
    aliases: Vec<String>,
    inat_taxon_id: Option<i64>,
    observations_count: i64,
    popularity_score: f64,
    rank: String,
    realm: Option<String>,
    kingdom: Option<String>,
    phylum: Option<String>,
    class_name: Option<String>,
    order_name: Option<String>,
    family: Option<String>,
    genus: Option<String>,
    habitat: Option<String>,
    diet: Option<String>,
    activity_pattern: Option<String>,
    conservation_status: Option<String>,
    continents: Option<String>,
    is_extinct: bool,
    depth_zone: Option<String>,
    geological_era: Option<String>,
    wikidata_id: Option<String>,
    weight_kg: Option<f64>,
    length_cm: Option<f64>,
    wingspan_cm: Option<f64>,
    lifespan_years: Option<f64>,
    top_speed_kmh: Option<f64>,
    summary: Option<String>,
    wikipedia_url: Option<String>,
    image_url: Option<String>,
    image_license: Option<String>,
    image_credit: Option<String>,
    image_source: Option<String>,
    image_commercial_ok: bool,
    source: String,
    updated_at: String,
}

pub fn db_path_for_app(app: Option<&AppHandle>) -> Result<PathBuf> {
    dotenvy::dotenv().ok();

    if let Ok(explicit) = env::var("BIBLOS_DB_PATH") {
        let path = PathBuf::from(explicit);
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)?;
        }
        return Ok(path);
    }

    if let Some(app) = app {
        let dir = app
            .path()
            .app_local_data_dir()
            .map_err(|error| anyhow!("failed to resolve app data dir: {error}"))?;
        fs::create_dir_all(&dir)?;
        let target_path = dir.join("biblos.sqlite3");
        let mut potential_bundles = vec![
            PathBuf::from("src-tauri").join("biblos.sqlite3"),
            PathBuf::from("biblos.sqlite3"),
        ];
        if let Ok(res_dir) = app.path().resource_dir() {
            potential_bundles.push(res_dir.join("biblos.sqlite3"));
        }

        for bundled_path in potential_bundles {
            if bundled_path.exists() {
                let bundled_size = fs::metadata(&bundled_path).map(|m| m.len()).unwrap_or(0);
                let target_size = fs::metadata(&target_path).map(|m| m.len()).unwrap_or(0);
                if bundled_size > target_size {
                    let _ = fs::copy(&bundled_path, &target_path);
                    break;
                }
            }
        }
        return Ok(target_path);
    }

    let path = PathBuf::from("src-tauri").join("biblos.sqlite3");
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    Ok(path)
}
fn open_connection(path: &Path) -> Result<Connection> {
    let connection = Connection::open(path)?;
    connection.execute_batch(
        "
        PRAGMA journal_mode = WAL;
        PRAGMA synchronous = NORMAL;
        PRAGMA foreign_keys = ON;
        PRAGMA temp_store = MEMORY;

        CREATE TABLE IF NOT EXISTS species_index (
          id TEXT PRIMARY KEY,
          gbif_taxon_key INTEGER NOT NULL UNIQUE,
          scientific_name TEXT NOT NULL,
          canonical_name TEXT NOT NULL,
          common_name TEXT,
          rank TEXT NOT NULL,
          kingdom TEXT,
          phylum TEXT,
          class_name TEXT,
          order_name TEXT,
          family TEXT,
          genus TEXT,
          source TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS species_profiles (
          gbif_taxon_key INTEGER PRIMARY KEY,
          full_json TEXT NOT NULL,
          hydrated_at TEXT NOT NULL
        );
        ",
    )?;

    // Backwards-compatible column migrations — SQLite ignores duplicate ADD COLUMN errors.
    for sql in [
        "ALTER TABLE species_index ADD COLUMN aliases TEXT",
        "ALTER TABLE species_index ADD COLUMN inat_taxon_id INTEGER",
        "ALTER TABLE species_index ADD COLUMN observations_count INTEGER DEFAULT 0",
        "ALTER TABLE species_index ADD COLUMN popularity_score REAL DEFAULT 0.0",
        "ALTER TABLE species_index ADD COLUMN habitat TEXT",
        "ALTER TABLE species_index ADD COLUMN diet TEXT",
        "ALTER TABLE species_index ADD COLUMN activity_pattern TEXT",
        "ALTER TABLE species_index ADD COLUMN conservation_status TEXT",
        "ALTER TABLE species_index ADD COLUMN continents TEXT",
        "ALTER TABLE species_index ADD COLUMN realm TEXT DEFAULT 'Animals'",
        "ALTER TABLE species_index ADD COLUMN depth_zone TEXT",
        "ALTER TABLE species_index ADD COLUMN is_extinct INTEGER DEFAULT 0",
        "ALTER TABLE species_index ADD COLUMN geological_era TEXT",
        "ALTER TABLE species_index ADD COLUMN wikidata_id TEXT",
        "ALTER TABLE species_index ADD COLUMN weight_kg REAL",
        "ALTER TABLE species_index ADD COLUMN length_cm REAL",
        "ALTER TABLE species_index ADD COLUMN wingspan_cm REAL",
        "ALTER TABLE species_index ADD COLUMN lifespan_years REAL",
        "ALTER TABLE species_index ADD COLUMN top_speed_kmh REAL",
        "ALTER TABLE species_index ADD COLUMN summary TEXT",
        "ALTER TABLE species_index ADD COLUMN wikipedia_url TEXT",
        "ALTER TABLE species_index ADD COLUMN image_url TEXT",
        "ALTER TABLE species_index ADD COLUMN image_license TEXT",
        "ALTER TABLE species_index ADD COLUMN image_credit TEXT",
        "ALTER TABLE species_index ADD COLUMN image_source TEXT",
        "ALTER TABLE species_index ADD COLUMN image_commercial_ok INTEGER DEFAULT 0",
    ] {
        let _ = connection.execute(sql, []);
    }

    connection.execute_batch(
        "
        CREATE VIRTUAL TABLE IF NOT EXISTS species_index_fts USING fts5(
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

        -- Recreate these triggers so existing databases receive trigger fixes.
        DROP TRIGGER IF EXISTS species_index_ai;
        DROP TRIGGER IF EXISTS species_index_ad;
        DROP TRIGGER IF EXISTS species_index_au;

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
        ",
    )?;

    // Self-heal FTS5 table if rows were inserted before FTS triggers existed or got out of sync.
    let index_count: i64 = connection
        .query_row("SELECT COUNT(*) FROM species_index", [], |row| row.get(0))
        .unwrap_or(0);
    let fts_count: i64 = connection
        .query_row("SELECT COUNT(*) FROM species_index_fts", [], |row| row.get(0))
        .unwrap_or(0);
    if index_count != fts_count {
        connection.execute_batch(
            "
            DELETE FROM species_index_fts
            WHERE rowid NOT IN (SELECT rowid FROM species_index);

            INSERT INTO species_index_fts (rowid, id, scientific_name, canonical_name, common_name, aliases, class_name, family, genus)
            SELECT rowid, id, scientific_name, canonical_name,
                   coalesce(common_name, ''), coalesce(aliases, ''),
                   coalesce(class_name, ''), coalesce(family, ''), coalesce(genus, '')
            FROM species_index
            WHERE rowid NOT IN (SELECT rowid FROM species_index_fts);
            ",
        )?;
    }
    Ok(connection)
}

static CONNECTION_POOL: OnceLock<Mutex<HashMap<PathBuf, Connection>>> = OnceLock::new();

/// Runs `f` against a cached SQLite connection for `path`, initializing schema
/// and FTS5 triggers only once per database path instead of on every query.
fn with_cached_connection<T>(
    path: &Path,
    f: impl FnOnce(&Connection) -> Result<T>,
) -> Result<T> {
    let pool = CONNECTION_POOL.get_or_init(|| Mutex::new(HashMap::new()));
    let mut guard = pool
        .lock()
        .map_err(|_| anyhow!("species_store connection pool lock poisoned"))?;
    if !guard.contains_key(path) {
        let conn = open_connection(path)?;
        guard.insert(path.to_path_buf(), conn);
    }
    let conn = guard
        .get(path)
        .ok_or_else(|| anyhow!("missing cached connection"))?;
    f(conn)
}

/// HTTP GET with exponential back-off on transient 429 / 502 / 503 / 504 responses.
/// Honors numeric `Retry-After` headers (capped at 5s) when provided.
async fn get_with_retry(client: &Client, url: &str) -> Result<reqwest::Response> {
    let delays_ms: &[u64] = &[0, 1000, 3000];
    let mut last_err: anyhow::Error = anyhow!("no attempts made");
    let mut next_retry_after_ms: Option<u64> = None;
    for (attempt, &default_delay) in delays_ms.iter().enumerate() {
        let delay = next_retry_after_ms.take().unwrap_or(default_delay);
        if delay > 0 {
            tokio::time::sleep(std::time::Duration::from_millis(delay)).await;
        }
        match client.get(url).send().await {
            Ok(resp)
                if matches!(resp.status().as_u16(), 429 | 502 | 503 | 504)
                    && attempt + 1 < delays_ms.len() =>
            {
                next_retry_after_ms = resp
                    .headers()
                    .get(reqwest::header::RETRY_AFTER)
                    .and_then(|v| v.to_str().ok())
                    .and_then(|s| s.trim().parse::<u64>().ok())
                    .map(|secs| (secs * 1000).min(5000));
                last_err = anyhow!(
                    "transient HTTP {} (attempt {})",
                    resp.status(),
                    attempt + 1
                );
                continue;
            }
            Ok(resp) => return Ok(resp),
            Err(err) => {
                last_err = err.into();
            }
        }
    }
    Err(last_err)
}

fn resolve_gbif_item_key(item: &GbifSpeciesSearchItem) -> Option<i64> {
    item.accepted_taxon_key
        .or(item.accepted_key)
        .or(item.taxon_key)
        .or(item.nub_key)
        .or(item.key)
        .filter(|&k| k > 1)
}

fn is_acceptable_species_rank(rank: Option<&str>) -> bool {
    match rank.map(|r| r.trim().to_ascii_uppercase()) {
        None => true,
        Some(r) if r.is_empty() => true,
        Some(r) => matches!(
            r.as_str(),
            "SPECIES" | "SUBSPECIES" | "VARIETY" | "FORM" | "INFRASPECIFIC_NAME"
        ),
    }
}

/// Validates a GBIF `/v1/species/match` JSON payload for species-level Animalia records.
/// Rejects `matchType=NONE` and `matchType=HIGHERRANK` (which GBIF returns with
/// `usageKey=1` / `rank=KINGDOM` when an unknown name is queried with `kingdom=Animalia`).
fn is_valid_gbif_species_match(data: &Value) -> bool {
    let match_type = data
        .get("matchType")
        .and_then(Value::as_str)
        .unwrap_or("NONE");
    if match_type.eq_ignore_ascii_case("NONE") || match_type.eq_ignore_ascii_case("HIGHERRANK") {
        return false;
    }

    let kingdom = data
        .get("kingdom")
        .and_then(Value::as_str)
        .unwrap_or("")
        .trim();
    if !kingdom.is_empty() && !kingdom.eq_ignore_ascii_case("animalia") {
        return false;
    }

    let usage_key = data.get("usageKey").and_then(Value::as_i64).unwrap_or(0);
    if usage_key <= 1 {
        return false;
    }

    let rank = data.get("rank").and_then(Value::as_str);
    is_acceptable_species_rank(rank)
}

/// Detects Latin binomial names like `"Panthera leo"` (2 tokens, Titlecase genus + lowercase epithet),
/// without falsely rejecting capitalized multi-word natural-language queries like
/// `"Small nocturnal desert mammal"`.
fn looks_like_binomial(query: &str) -> bool {
    let words: Vec<&str> = query.split_whitespace().collect();
    if words.len() != 2 {
        return false;
    }
    let mut first_chars = words[0].chars();
    let first_ok = matches!(first_chars.next(), Some(c) if c.is_ascii_uppercase())
        && first_chars.all(|c| c.is_ascii_lowercase());
    let mut second_chars = words[1].chars();
    let second_ok = matches!(second_chars.next(), Some(c) if c.is_ascii_lowercase())
        && second_chars.all(|c| c.is_ascii_lowercase() || c == '-');
    first_ok && second_ok
}

fn make_species_id(gbif_taxon_key: i64) -> String {
    format!("gbif-{gbif_taxon_key}")
}

fn normalize(value: &str) -> String {
    value
        .chars()
        .map(|ch| {
            if ch.is_alphanumeric() {
                ch.to_lowercase().to_string()
            } else {
                " ".to_string()
            }
        })
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

fn fts_query(query: &str) -> String {
    normalize(query)
        .split_whitespace()
        .map(|term| format!("{}*", term.replace('"', "")))
        .collect::<Vec<_>>()
        .join(" ")
}

fn has_whole_word(haystack: &str, needle: &str) -> bool {
    if haystack.is_empty() || needle.is_empty() {
        return false;
    }
    haystack.split_whitespace().any(|word| word == needle)
}

fn score_local_hit(record: &IndexRecord, query: &str, fts_rank: f64) -> (f64, String) {
    let q = normalize(query);
    let pop = record.popularity_score.clamp(0.0, 1.0);
    let common = record
        .common_name
        .as_deref()
        .map(normalize)
        .unwrap_or_default();
    let scientific = normalize(&record.scientific_name);
    let canonical = normalize(&record.canonical_name);
    let normalized_aliases: Vec<String> = record.aliases.iter().map(|a| normalize(a)).collect();

    // Tier 1: Exact common name or exact scientific/canonical name
    if !common.is_empty() && common == q {
        return (1000.0 + pop * 100.0, "exact_common".into());
    }
    if canonical == q || scientific == q {
        return (960.0 + pop * 100.0, "exact_scientific".into());
    }

    // Tier 2: Exact alias match (e.g. "wolf" -> Gray Wolf, "cat" -> Domestic Cat, "shark" -> Great White Shark)
    if normalized_aliases.iter().any(|a| !a.is_empty() && a == &q) {
        return (850.0 + pop * 110.0, "exact_alias".into());
    }

    // Tier 3: Whole-word or multi-word phrase match in common name (with head-noun
    // suffix bonus so "Great White Shark" beats "Shark Bay Seasnake")
    let is_multi_word = q.contains(' ');
    if !common.is_empty() && (has_whole_word(&common, &q) || (is_multi_word && common.contains(&q))) {
        let head_noun_bonus = if common.ends_with(&q) { 35.0 } else { 0.0 };
        return (
            700.0 + head_noun_bonus + pop * 120.0,
            "word_common".into(),
        );
    }

    // Tier 4: Word-prefix match in common name (e.g. "crocodil" -> "Saltwater Crocodile"
    // beats "Crocodile Flathead" via head-noun bonus + popularity), or canonical prefix
    if !common.is_empty() && common.starts_with(&q) {
        return (560.0 + pop * 120.0, "prefix_common".into());
    }
    if !common.is_empty() && !is_multi_word {
        let words: Vec<&str> = common.split_whitespace().collect();
        if words.iter().any(|w| w.starts_with(&q)) {
            let head_bonus = if words.last().map(|w| w.starts_with(&q)).unwrap_or(false) {
                40.0
            } else {
                0.0
            };
            return (
                560.0 + head_bonus + pop * 120.0,
                "word_prefix_common".into(),
            );
        }
    }
    if canonical.starts_with(&q) || scientific.starts_with(&q) {
        return (540.0 + pop * 120.0, "prefix_scientific".into());
    }

    // Tier 5: Whole-word or prefix match in aliases
    if normalized_aliases
        .iter()
        .any(|a| !a.is_empty() && (has_whole_word(a, &q) || a.starts_with(&q)))
    {
        return (430.0 + pop * 110.0, "prefix_alias".into());
    }

    // Tier 6: Multi-word / substring / taxonomy FTS match, strongly guided by popularity
    let token_hits = q
        .split_whitespace()
        .filter(|token| !token.is_empty())
        .map(|token| {
            let alias_hit = normalized_aliases.iter().any(|a| a.contains(token));
            if common.contains(token)
                || canonical.contains(token)
                || scientific.contains(token)
                || alias_hit
            {
                25.0
            } else {
                0.0
            }
        })
        .sum::<f64>();

    let bm25_bonus = fts_rank.clamp(0.0, 20.0);
    (200.0 + pop * 140.0 + token_hits + bm25_bonus, "fts".into())
}

fn phonetic_fold(value: &str) -> String {
    let folded = value
        .replace("ph", "f")
        .replace("ck", "k")
        .replace("gh", "g");
    let mut out = String::with_capacity(folded.len());
    let mut prev: Option<char> = None;
    for ch in folded.chars() {
        if prev != Some(ch) {
            out.push(ch);
            prev = Some(ch);
        }
    }
    out
}

fn best_similarity(query: &str, values: &[&str]) -> f64 {
    let q_phon = phonetic_fold(query);
    values
        .iter()
        .filter(|value| !value.is_empty())
        .map(|value| {
            let raw = normalized_similarity(query, value);
            let phon = normalized_similarity(&q_phon, &phonetic_fold(value)) * 0.98;
            raw.max(phon)
        })
        .fold(0.0, f64::max)
}

fn normalized_similarity(a: &str, b: &str) -> f64 {
    if a.is_empty() || b.is_empty() {
        return 0.0;
    }
    if a == b {
        return 1.0;
    }
    let distance = levenshtein(a, b) as f64;
    let max_len = a.len().max(b.len()) as f64;
    (1.0 - distance / max_len).max(0.0)
}

fn levenshtein(a: &str, b: &str) -> usize {
    let a_chars: Vec<char> = a.chars().collect();
    let b_chars: Vec<char> = b.chars().collect();
    let mut costs: Vec<usize> = (0..=b_chars.len()).collect();

    for (i, ca) in a_chars.iter().enumerate() {
        let mut last = i;
        costs[0] = i + 1;

        for (j, cb) in b_chars.iter().enumerate() {
            let current = costs[j + 1];
            costs[j + 1] = if ca == cb {
                last
            } else {
                1 + last.min(costs[j]).min(costs[j + 1])
            };
            last = current;
        }
    }

    costs[b_chars.len()]
}

fn row_to_record(row: &rusqlite::Row<'_>) -> rusqlite::Result<IndexRecord> {
    let aliases_raw: Option<String> = row.get("aliases").ok().flatten();
    let aliases = aliases_raw
        .as_deref()
        .unwrap_or("")
        .split('\t')
        .filter(|s| !s.is_empty())
        .map(ToOwned::to_owned)
        .collect();
    Ok(IndexRecord {
        gbif_taxon_key: row.get("gbif_taxon_key")?,
        scientific_name: row.get("scientific_name")?,
        canonical_name: row.get("canonical_name")?,
        common_name: row.get("common_name")?,
        aliases,
        inat_taxon_id: row.get("inat_taxon_id").ok().flatten(),
        observations_count: row
            .get::<_, Option<i64>>("observations_count")
            .ok()
            .flatten()
            .unwrap_or(0),
        popularity_score: row
            .get::<_, Option<f64>>("popularity_score")
            .ok()
            .flatten()
            .unwrap_or(0.0),
        rank: row.get("rank")?,
        realm: row.get("realm").ok().flatten(),
        kingdom: row.get("kingdom")?,
        phylum: row.get("phylum")?,
        class_name: row.get("class_name")?,
        order_name: row.get("order_name")?,
        family: row.get("family")?,
        genus: row.get("genus")?,
        habitat: row.get("habitat").ok().flatten(),
        diet: row.get("diet").ok().flatten(),
        activity_pattern: row.get("activity_pattern").ok().flatten(),
        conservation_status: row.get("conservation_status").ok().flatten(),
        continents: row.get("continents").ok().flatten(),
        is_extinct: row
            .get::<_, Option<i64>>("is_extinct")
            .ok()
            .flatten()
            .unwrap_or(0)
            != 0,
        depth_zone: row.get("depth_zone").ok().flatten(),
        geological_era: row.get("geological_era").ok().flatten(),
        wikidata_id: row.get("wikidata_id").ok().flatten(),
        weight_kg: row.get("weight_kg").ok().flatten(),
        length_cm: row.get("length_cm").ok().flatten(),
        wingspan_cm: row.get("wingspan_cm").ok().flatten(),
        lifespan_years: row.get("lifespan_years").ok().flatten(),
        top_speed_kmh: row.get("top_speed_kmh").ok().flatten(),
        summary: row.get("summary").ok().flatten(),
        wikipedia_url: row.get("wikipedia_url").ok().flatten(),
        image_url: row.get("image_url").ok().flatten(),
        image_license: row.get("image_license").ok().flatten(),
        image_credit: row.get("image_credit").ok().flatten(),
        image_source: row.get("image_source").ok().flatten(),
        image_commercial_ok: row
            .get::<_, Option<i64>>("image_commercial_ok")
            .ok()
            .flatten()
            .unwrap_or(0)
            != 0,
        source: row.get("source")?,
        updated_at: row.get("updated_at")?,
    })
}

fn to_search_hit(
    record: IndexRecord,
    score: f64,
    match_reason: String,
    is_live_fallback: bool,
) -> SpeciesSearchHit {
    SpeciesSearchHit {
        id: make_species_id(record.gbif_taxon_key),
        gbif_taxon_key: record.gbif_taxon_key,
        scientific_name: record.scientific_name,
        canonical_name: record.canonical_name,
        common_name: record.common_name,
        aliases: record.aliases,
        inat_taxon_id: record.inat_taxon_id,
        observations_count: record.observations_count,
        popularity_score: record.popularity_score,
        is_extinct: record.is_extinct,
        depth_zone: record.depth_zone,
        geological_era: record.geological_era,
        wikidata_id: record.wikidata_id,
        weight_kg: record.weight_kg,
        length_cm: record.length_cm,
        wingspan_cm: record.wingspan_cm,
        lifespan_years: record.lifespan_years,
        top_speed_kmh: record.top_speed_kmh,
        summary: record.summary,
        wikipedia_url: record.wikipedia_url,
        image_url: record.image_url,
        image_license: record.image_license,
        image_credit: record.image_credit,
        image_source: record.image_source,
        image_commercial_ok: record.image_commercial_ok,
        rank: record.rank,
        realm: record.realm,
        kingdom: record.kingdom,
        phylum: record.phylum,
        class_name: record.class_name,
        order_name: record.order_name,
        family: record.family,
        genus: record.genus,
        habitat: record.habitat,
        diet: record.diet,
        activity_pattern: record.activity_pattern,
        conservation_status: record.conservation_status,
        continents: record.continents,
        source: record.source,
        updated_at: record.updated_at,
        score,
        match_reason,
        is_live_fallback,
    }
}

fn search_hit_key(hit: &SpeciesSearchHit) -> String {
    let canonical = normalize(&hit.canonical_name);
    if !canonical.is_empty() {
        return canonical;
    }

    let scientific = normalize(&hit.scientific_name);
    if !scientific.is_empty() {
        return scientific;
    }

    let common = hit
        .common_name
        .as_deref()
        .map(normalize)
        .unwrap_or_default();
    if !common.is_empty() {
        return common;
    }

    hit.id.clone()
}

fn better_search_hit(candidate: &SpeciesSearchHit, existing: &SpeciesSearchHit) -> bool {
    candidate.score > existing.score
        || (candidate.score == existing.score
            && candidate.common_name.is_some()
            && existing.common_name.is_none())
        || (candidate.score == existing.score
            && candidate.is_live_fallback
            && !existing.is_live_fallback)
}

fn dedupe_search_hits(hits: Vec<SpeciesSearchHit>) -> Vec<SpeciesSearchHit> {
    let mut deduped: HashMap<String, SpeciesSearchHit> = HashMap::new();

    for hit in hits {
        let key = search_hit_key(&hit);
        match deduped.get_mut(&key) {
            Some(existing) => {
                if better_search_hit(&hit, existing) {
                    *existing = hit;
                }
            }
            None => {
                deduped.insert(key, hit);
            }
        }
    }

    let mut values = deduped.into_values().collect::<Vec<_>>();
    values.sort_by(|a, b| {
        b.score
            .partial_cmp(&a.score)
            .unwrap_or(Ordering::Equal)
            .then_with(|| a.canonical_name.cmp(&b.canonical_name))
    });
    values
}

pub fn initialize_database(app: Option<&AppHandle>) -> Result<PathBuf> {
    let path = db_path_for_app(app)?;
    with_cached_connection(&path, merge_period_fossils)?;
    Ok(path)
}

/// Built by scripts/import_period_fossils.py.
const PERIOD_FOSSILS_JSON: &str = include_str!("../data/period_fossils.json");

#[derive(Deserialize)]
struct PeriodFossil {
    id: String,
    gbif_taxon_key: i64,
    scientific_name: String,
    canonical_name: String,
    common_name: String,
    phylum: Option<String>,
    class_name: Option<String>,
    order_name: Option<String>,
    family: Option<String>,
    genus: String,
    habitat: String,
    diet: String,
    continents: Option<String>,
    geological_era: String,
    popularity_score: f64,
    summary: String,
    wikipedia_url: Option<String>,
    image_url: Option<String>,
    image_license: Option<String>,
    image_credit: Option<String>,
    image_source: Option<String>,
    image_commercial_ok: i64,
    source: String,
    updated_at: String,
}

/// Adds the bundled fossils to a catalogue that lacks them, which an app update
/// cannot do by replacing the database. A record already there only gains a
/// missing geological period.
fn merge_period_fossils(connection: &Connection) -> Result<()> {
    let fossils: Vec<PeriodFossil> = serde_json::from_str(PERIOD_FOSSILS_JSON)?;
    let transaction = connection.unchecked_transaction()?;
    for fossil in &fossils {
        let known = transaction.execute(
            "UPDATE species_index
             SET geological_era = coalesce(nullif(trim(geological_era), ''), ?1), is_extinct = 1
             WHERE gbif_taxon_key = ?2 OR canonical_name = ?3",
            params![fossil.geological_era, fossil.gbif_taxon_key, fossil.canonical_name],
        )?;
        if known > 0 {
            continue;
        }
        transaction.execute(
            "INSERT INTO species_index (
               id, gbif_taxon_key, scientific_name, canonical_name, common_name, rank, realm, kingdom,
               phylum, class_name, order_name, family, genus, habitat, diet, conservation_status, continents,
               is_extinct, geological_era, popularity_score, summary, wikipedia_url,
               image_url, image_license, image_credit, image_source, image_commercial_ok, source, updated_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, 'SPECIES', 'Animals', 'Animalia', ?6, ?7, ?8, ?9, ?10, ?11, ?12,
                       'Extinct', ?13, 1, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23, ?24)",
            params![
                fossil.id,
                fossil.gbif_taxon_key,
                fossil.scientific_name,
                fossil.canonical_name,
                fossil.common_name,
                fossil.phylum,
                fossil.class_name,
                fossil.order_name,
                fossil.family,
                fossil.genus,
                fossil.habitat,
                fossil.diet,
                fossil.continents,
                fossil.geological_era,
                fossil.popularity_score,
                fossil.summary,
                fossil.wikipedia_url,
                fossil.image_url,
                fossil.image_license,
                fossil.image_credit,
                fossil.image_source,
                fossil.image_commercial_ok,
                fossil.source,
                fossil.updated_at,
            ],
        )?;
    }
    transaction.commit()?;
    Ok(())
}

fn upsert_species_index(connection: &Connection, record: &IndexRecord) -> Result<()> {
    let aliases_str = record.aliases.join("\t");
    connection.execute(
        "
        INSERT INTO species_index (
          id, gbif_taxon_key, scientific_name, canonical_name, common_name, aliases,
          inat_taxon_id, observations_count, popularity_score, rank, kingdom, phylum, class_name, order_name, family, genus,
          habitat, diet, activity_pattern, conservation_status, continents,
          is_extinct, image_url, image_license, image_credit, image_source, source, updated_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23, ?24, ?25, ?26, ?27, ?28)
        ON CONFLICT(gbif_taxon_key) DO UPDATE SET
          id = excluded.id,
          scientific_name = excluded.scientific_name,
          canonical_name = excluded.canonical_name,
          common_name = coalesce(excluded.common_name, species_index.common_name),
          aliases = case when excluded.aliases != '' then excluded.aliases else species_index.aliases end,
          inat_taxon_id = coalesce(excluded.inat_taxon_id, species_index.inat_taxon_id),
          observations_count = case when excluded.observations_count > 0 then excluded.observations_count else species_index.observations_count end,
          popularity_score = case when excluded.popularity_score > 0 then excluded.popularity_score else species_index.popularity_score end,
          rank = excluded.rank,
          kingdom = excluded.kingdom,
          phylum = excluded.phylum,
          class_name = excluded.class_name,
          order_name = excluded.order_name,
          family = excluded.family,
          genus = excluded.genus,
          habitat = coalesce(excluded.habitat, species_index.habitat),
          diet = coalesce(excluded.diet, species_index.diet),
          activity_pattern = coalesce(excluded.activity_pattern, species_index.activity_pattern),
          conservation_status = coalesce(excluded.conservation_status, species_index.conservation_status),
          continents = coalesce(excluded.continents, species_index.continents),
          is_extinct = case when excluded.is_extinct != 0 then excluded.is_extinct else species_index.is_extinct end,
          image_url = coalesce(excluded.image_url, species_index.image_url),
          image_license = coalesce(excluded.image_license, species_index.image_license),
          image_credit = coalesce(excluded.image_credit, species_index.image_credit),
          image_source = coalesce(excluded.image_source, species_index.image_source),
          source = excluded.source,
          updated_at = excluded.updated_at
        ",
        params![
            make_species_id(record.gbif_taxon_key),
            record.gbif_taxon_key,
            record.scientific_name,
            record.canonical_name,
            record.common_name,
            if aliases_str.is_empty() { None } else { Some(aliases_str) },
            record.inat_taxon_id,
            record.observations_count,
            record.popularity_score,
            record.rank,
            record.kingdom,
            record.phylum,
            record.class_name,
            record.order_name,
            record.family,
            record.genus,
            record.habitat,
            record.diet,
            record.activity_pattern,
            record.conservation_status,
            record.continents,
            if record.is_extinct { 1_i64 } else { 0_i64 },
            record.image_url,
            record.image_license,
            record.image_credit,
            record.image_source,
            record.source,
            record.updated_at,
        ],
    )?;
    Ok(())
}

fn gbif_item_to_record(
    item: &GbifSpeciesSearchItem,
    common_name: Option<String>,
) -> Option<IndexRecord> {
    let gbif_taxon_key = resolve_gbif_item_key(item)?;
    if let Some(kingdom) = item.kingdom.as_deref() {
        if !kingdom.trim().is_empty() && !kingdom.eq_ignore_ascii_case("animalia") {
            return None;
        }
    }
    if !is_acceptable_species_rank(item.rank.as_deref()) {
        return None;
    }
    let scientific_name = item.scientific_name.clone()?;
    let canonical_name = item
        .canonical_name
        .clone()
        .unwrap_or_else(|| scientific_name.clone());

    // Collect all vernacular names as aliases (excluding the preferred common name already stored)
    let preferred = common_name.as_deref().map(|s| s.to_lowercase());
    let aliases: Vec<String> = item
        .vernacular_names
        .iter()
        .filter_map(|entry| {
            entry
                .vernacular_name
                .as_deref()
                .map(|s| s.trim().to_owned())
        })
        .filter(|name| !name.is_empty())
        .filter(|name| preferred.as_deref() != Some(&name.to_lowercase()))
        .collect::<std::collections::HashSet<_>>()
        .into_iter()
        .take(10)
        .collect();

    Some(IndexRecord {
        gbif_taxon_key,
        scientific_name,
        canonical_name,
        common_name,
        aliases,
        inat_taxon_id: None,
        observations_count: 0,
        popularity_score: 0.0,
        rank: item.rank.clone().unwrap_or_else(|| "SPECIES".into()),
        realm: Some("Animals".into()),
        kingdom: item.kingdom.clone(),
        phylum: item.phylum.clone(),
        class_name: item.class_name.clone(),
        order_name: item.order.clone(),
        family: item.family.clone(),
        genus: item.genus.clone(),
        habitat: None,
        diet: None,
        activity_pattern: None,
        conservation_status: None,
        continents: None,
        is_extinct: false,
        depth_zone: None,
        geological_era: None,
        wikidata_id: None,
        weight_kg: None,
        length_cm: None,
        wingspan_cm: None,
        lifespan_years: None,
        top_speed_kmh: None,
        summary: None,
        wikipedia_url: None,
        image_url: None,
        image_license: None,
        image_credit: None,
        image_source: None,
        image_commercial_ok: false,
        source: "GBIF".into(),
        updated_at: Utc::now().to_rfc3339(),
    })
}

pub fn delete_species_record(app: Option<&AppHandle>, id: &str) -> Result<()> {
    let path = db_path_for_app(app)?;
    let conn = open_connection(&path)?;

    let gbif_taxon_key: Option<i64> = id.strip_prefix("gbif-").and_then(|k| k.parse::<i64>().ok());

    if let Some(key) = gbif_taxon_key {
        let _ = conn.execute(
            "DELETE FROM species_profiles WHERE gbif_taxon_key = ?1",
            params![key],
        );
        let _ = conn.execute(
            "DELETE FROM species_index WHERE gbif_taxon_key = ?1",
            params![key],
        );
    }
    let _ = conn.execute("DELETE FROM species_index WHERE id = ?1", params![id]);

    Ok(())
}

fn preferred_common_name(item: &GbifSpeciesSearchItem) -> Option<String> {
    item.vernacular_name
        .clone()
        .or_else(|| {
            item.vernacular_names
                .iter()
                .find(|entry| {
                    entry
                        .language
                        .as_deref()
                        .map(|language| language.eq_ignore_ascii_case("eng"))
                        .unwrap_or(false)
                })
                .and_then(|entry| entry.vernacular_name.clone())
        })
        .or_else(|| {
            item.vernacular_names
                .iter()
                .find_map(|entry| entry.vernacular_name.clone())
        })
}

struct PrioritySeed<'a> {
    limit: usize,
    taxon_key: i64,
    class_name: &'a str,
    quota: usize,
}

async fn seed_priority_class(
    client: &Client,
    db_path: PathBuf,
    seen: &mut HashSet<i64>,
    inserted: &mut usize,
    seed: PrioritySeed<'_>,
) -> Result<()> {
    let mut offset = 0usize;
    let mut class_inserted = 0usize;

    while *inserted < seed.limit && class_inserted < seed.quota {
        let batch_limit = SEED_PAGE_SIZE.min(seed.quota - class_inserted);
        let url = format!(
            "https://api.gbif.org/v1/species/search?highertaxon_key={}&rank=SPECIES&status=ACCEPTED&limit={batch_limit}&offset={offset}",
            seed.taxon_key,
        );
        let response = match get_with_retry(client, &url).await {
            Ok(response) if response.status().is_success() => response,
            _ => break,
        };
        let payload: GbifSearchResponse = match response.json().await {
            Ok(payload) => payload,
            Err(_) => break,
        };
        if payload.results.is_empty() {
            break;
        }

        let fetched_count = payload.results.len();
        let connection = open_connection(&db_path)?;
        for item in payload.results {
            if *inserted >= seed.limit || class_inserted >= seed.quota {
                break;
            }
            let Some(gbif_taxon_key) = item.accepted_taxon_key.or(item.taxon_key).or(item.key)
            else {
                continue;
            };
            if !seen.insert(gbif_taxon_key) {
                continue;
            }
            let Some(common_name) = preferred_common_name(&item) else {
                continue;
            };
            let Some(record) = gbif_item_to_record(&item, Some(common_name)) else {
                continue;
            };
            if upsert_species_index(&connection, &record).is_ok() {
                *inserted += 1;
                class_inserted += 1;
                if (*inserted).is_multiple_of(25) || *inserted >= seed.limit {
                    println!(
                        "--> Priority class {}: indexed {}/{}",
                        seed.class_name, *inserted, seed.limit
                    );
                }
            }
        }
        offset += fetched_count;
    }

    Ok(())
}

/// Curated dinosaur-lineage species (Paleobiology Database, body-fossil
/// taxa only — ichnotaxa/ootaxa and modern bird orders excluded).
/// Bundled at compile time since there's no single GBIF highertaxon node
/// that cleanly groups "Dinosauria" the way the priority classes above do.
#[derive(Debug, Clone, Deserialize)]
struct FossilSeed {
    name: String,
    common: Option<String>,
    clade: Option<String>,
    group: Option<String>,
    phylum: Option<String>,
    #[serde(rename = "class")]
    class_name: Option<String>,
    order: Option<String>,
    family: Option<String>,
}

const DINOSAUR_SEED_JSON: &str = include_str!("../data/dinosaurs.json");
const PREHISTORIC_SEED_JSON: &str = include_str!("../data/prehistoric_species.json");

struct FossilSeedConfig<'a> {
    label: &'a str,
    source: &'a str,
    default_class: Option<&'a str>,
    default_order: Option<&'a str>,
    clade_as_order: bool,
}

fn synapsid_overrides(entry: &FossilSeed) -> (Option<String>, Option<String>) {
    if entry.group.as_deref() != Some("Synapsida")
        || entry.class_name.as_deref() == Some("Mammalia")
    {
        return (None, None);
    }

    let order = if entry.order.as_deref() == Some("Cotylosauria") {
        match entry.family.as_deref() {
            Some("Sphenacodontidae") => "Sphenacodontia".to_owned(),
            Some("Edaphosauridae") => "Eupelycosauria".to_owned(),
            _ => "Synapsida".to_owned(),
        }
    } else {
        entry
            .order
            .clone()
            .unwrap_or_else(|| "Synapsida".to_owned())
    };
    (Some("Synapsida".to_owned()), Some(order))
}

fn refresh_existing_fossil(
    connection: &Connection,
    entry: &FossilSeed,
    config: &FossilSeedConfig<'_>,
) -> Result<()> {
    let (class_override, order_override) = synapsid_overrides(entry);
    connection.execute(
        "
        UPDATE species_index SET
          class_name = coalesce(?1, class_name),
          order_name = coalesce(?2, order_name),
          family = coalesce(?3, family),
          conservation_status = 'Extinct',
          source = ?4,
          updated_at = ?5
        WHERE lower(canonical_name) = lower(?6)
        ",
        params![
            class_override,
            order_override,
            entry.family.as_deref(),
            config.source,
            Utc::now().to_rfc3339(),
            entry.name.as_str(),
        ],
    )?;
    Ok(())
}

async fn seed_fossils(
    client: &Client,
    db_path: PathBuf,
    seen: &mut HashSet<i64>,
    seen_names: &mut HashSet<String>,
    inserted: &mut usize,
    limit: usize,
    seed_json: &str,
    config: FossilSeedConfig<'_>,
) -> Result<()> {
    let entries: Vec<FossilSeed> = serde_json::from_str(seed_json)?;
    let mut indexed = 0usize;

    for entry in &entries {
        if *inserted >= limit {
            break;
        }

        let seed_name_key = normalize(&entry.name);
        if seen_names.contains(&seed_name_key) {
            let connection = open_connection(&db_path)?;
            refresh_existing_fossil(&connection, entry, &config)?;
            continue;
        }

        let gbif_url = format!(
            "https://api.gbif.org/v1/species/match?name={}&kingdom=Animalia",
            urlencoding::encode(&entry.name)
        );
        let gbif_resp = match get_with_retry(client, &gbif_url).await {
            Ok(r) if r.status().is_success() => r,
            _ => continue,
        };
        let gbif_data: Value = match gbif_resp.json().await {
            Ok(d) => d,
            Err(_) => continue,
        };

        if !is_valid_gbif_species_match(&gbif_data) {
            continue;
        }
        let gbif_taxon_key = match gbif_data.get("usageKey").and_then(|v| v.as_i64()) {
            Some(k) if k > 1 => k,
            _ => continue,
        };
        let is_new_key = seen.insert(gbif_taxon_key);

        let canonical = gbif_data
            .get("canonicalName")
            .and_then(|v| v.as_str())
            .unwrap_or(&entry.name)
            .to_owned();
        let sci_name = gbif_data
            .get("scientificName")
            .and_then(|v| v.as_str())
            .unwrap_or(&entry.name)
            .to_owned();
        let canonical_key = normalize(&canonical);
        if is_new_key && seen_names.contains(&canonical_key) {
            continue;
        }
        let genus = gbif_data
            .get("genus")
            .and_then(|v| v.as_str())
            .map(ToOwned::to_owned)
            .or_else(|| canonical.split_whitespace().next().map(ToOwned::to_owned));

        // Most non-avian dinosaur species have no popular vernacular name —
        // the genus name itself is how the public refers to them (nobody
        // says "tyrant lizard king", everyone says "Tyrannosaurus").
        let common_name = entry
            .common
            .clone()
            .or_else(|| genus.clone())
            .unwrap_or_else(|| canonical.clone());

        let (class_override, order_override) = synapsid_overrides(entry);
        let pbdb_class = if class_override.is_some() {
            class_override
        } else {
            entry.class_name.clone()
        };
        let pbdb_order = order_override.or_else(|| entry.order.clone());

        let record = IndexRecord {
            gbif_taxon_key,
            scientific_name: sci_name,
            canonical_name: canonical,
            common_name: Some(common_name),
            aliases: Vec::new(),
            inat_taxon_id: None,
            observations_count: 0,
            popularity_score: 0.0,
            rank: "SPECIES".into(),
            realm: Some("Animals".into()),
            kingdom: gbif_data
                .get("kingdom")
                .and_then(|v| v.as_str())
                .map(ToOwned::to_owned),
            phylum: gbif_data
                .get("phylum")
                .and_then(|v| v.as_str())
                .map(ToOwned::to_owned)
                .or_else(|| entry.phylum.clone()),
            class_name: config
                .default_class
                .map(ToOwned::to_owned)
                .or(pbdb_class)
                .or_else(|| {
                    gbif_data
                        .get("class")
                        .and_then(|v| v.as_str())
                        .map(ToOwned::to_owned)
                }),
            // PBDB exposes Ornithischia/Saurischia as its `class` value for
            // many taxa, but leaves numerous theropods at Reptilia. Under the
            // traditional dinosaur split, every remaining dinosaur-lineage
            // taxon belongs to Saurischia (including extinct bird lineages).
            order_name: if config.clade_as_order {
                entry
                    .clade
                    .clone()
                    .or_else(|| config.default_order.map(ToOwned::to_owned))
            } else {
                gbif_data
                    .get("order")
                    .and_then(|v| v.as_str())
                    .map(ToOwned::to_owned)
                    .or(pbdb_order)
                    .or_else(|| entry.group.clone())
            },
            family: gbif_data
                .get("family")
                .and_then(|v| v.as_str())
                .map(ToOwned::to_owned)
                .or_else(|| entry.family.clone()),
            genus,
            habitat: None,
            diet: None,
            activity_pattern: None,
            conservation_status: Some("Extinct".into()),
            continents: None,
            is_extinct: true,
            depth_zone: None,
            geological_era: None,
            wikidata_id: None,
            weight_kg: None,
            length_cm: None,
            wingspan_cm: None,
            lifespan_years: None,
            top_speed_kmh: None,
            summary: None,
            wikipedia_url: None,
            image_url: None,
            image_license: None,
            image_credit: None,
            image_source: None,
            image_commercial_ok: false,
            source: config.source.into(),
            updated_at: Utc::now().to_rfc3339(),
        };

        let connection = open_connection(&db_path)?;
        if upsert_species_index(&connection, &record).is_ok() && is_new_key {
            seen_names.insert(canonical_key);
            *inserted += 1;
            indexed += 1;
            if indexed.is_multiple_of(25) {
                println!(
                    "--> {}: indexed {indexed}/{} ({}/{})",
                    config.label,
                    entries.len(),
                    *inserted,
                    limit
                );
            }
        }
    }

    println!(
        "--> {}: indexed {indexed}/{} total",
        config.label,
        entries.len()
    );
    Ok(())
}

pub async fn seed_index(app: Option<&AppHandle>, limit: usize) -> Result<usize> {
    let path = initialize_database(app)?;
    let connection = open_connection(&path)?;
    let client = build_http_client(20)?;
    let mut seen = HashSet::new();
    let mut seen_names = HashSet::new();
    let mut inserted: usize;

    // Load existing keys from database so we don't re-fetch
    {
        let mut stmt =
            connection.prepare("SELECT gbif_taxon_key, canonical_name FROM species_index")?;
        let rows = stmt.query_map([], |row| {
            Ok((row.get::<_, i64>(0)?, row.get::<_, String>(1)?))
        })?;
        for (key, canonical_name) in rows.flatten() {
            seen.insert(key);
            seen_names.insert(normalize(&canonical_name));
        }
        inserted = seen.len();
        println!(
            "Database currently has {} species indexed. Target: {}",
            inserted, limit
        );
        if inserted >= limit {
            return Ok(inserted);
        }
    }

    // Curated dinosaur-lineage species (Jurassic update) go first and get first
    // claim on the budget — priority_classes below share one quota where the
    // first class with enough supply can consume all of it, so anything
    // placed after that loop isn't guaranteed to run at all.
    seed_fossils(
        &client,
        path.clone(),
        &mut seen,
        &mut seen_names,
        &mut inserted,
        limit,
        DINOSAUR_SEED_JSON,
        FossilSeedConfig {
            label: "Dinosaurs",
            source: "PBDB+GBIF",
            default_class: Some("Reptilia"),
            default_order: Some("Saurischia"),
            clade_as_order: true,
        },
    )
    .await?;

    // Broader prehistoric life follows dinosaurs so pterosaurs, marine
    // reptiles, synapsids, trilobites, ammonoids, placoderms, eurypterids,
    // and other fossil groups are represented before modern-animal phases.
    seed_fossils(
        &client,
        path.clone(),
        &mut seen,
        &mut seen_names,
        &mut inserted,
        limit,
        PREHISTORIC_SEED_JSON,
        FossilSeedConfig {
            label: "Prehistoric life",
            source: "PBDB+GBIF Prehistoric",
            default_class: None,
            default_order: None,
            clade_as_order: false,
        },
    )
    .await?;

    // Prioritize low-coverage classes before the broad animal seed. These are
    // real GBIF classes under sparsely represented branches of the life tree.
    // Reptilia is represented by its accepted GBIF child classes (Squamata,
    // Testudines, and Crocodylia), since GBIF treats Reptilia as a higher clade.
    let priority_classes: &[(i64, &str)] = &[
        (11592253, "Squamata"),
        (11418114, "Testudines"),
        (11493978, "Crocodylia"),
        (136, "Cephalopoda"),
        (131, "Amphibia"),
        (137, "Bivalvia"),
        (206, "Anthozoa"),
        (214, "Asteroidea"),
        (205, "Hydrozoa"),
        (221, "Echinoidea"),
        (255, "Clitellata"),
        (229, "Malacostraca"),
        (225, "Gastropoda"),
        (361, "Diplopoda"),
        (360, "Chilopoda"),
        (121, "Elasmobranchii"),
        (120, "Holocephali"),
    ];
    let priority_quota = limit.saturating_sub(inserted).max(1);
    for (taxon_key, class_name) in priority_classes {
        if inserted >= limit {
            break;
        }
        seed_priority_class(
            &client,
            path.clone(),
            &mut seen,
            &mut inserted,
            PrioritySeed {
                limit,
                taxon_key: *taxon_key,
                class_name,
                quota: priority_quota,
            },
        )
        .await?;
    }

    // Phase 1: Seed from iNaturalist top observed animal taxa (most famous/observed species first)
    let per_page = 100;
    let mut page = 1;
    let max_pages = 25;

    while inserted < limit && page <= max_pages {
        let url = format!(
            "https://api.inaturalist.org/v1/taxa?taxon_id=1&rank=species&order_by=observations_count&per_page={}&page={}",
            per_page, page
        );

        let resp = match get_with_retry(&client, &url).await {
            Ok(r) if r.status().is_success() => r,
            _ => {
                page += 1;
                continue;
            }
        };

        let inat_data: INaturalistSearchResponse = match resp.json().await {
            Ok(d) => d,
            Err(_) => {
                page += 1;
                continue;
            }
        };

        if inat_data.results.is_empty() {
            break;
        }

        let max_obs = inat_data
            .results
            .iter()
            .filter_map(|t| t.observations_count)
            .max()
            .unwrap_or(1)
            .max(1) as f64;

        for taxon in inat_data.results {
            let scientific_name = match taxon.name.as_deref() {
                Some(s) if !s.is_empty() => s.to_owned(),
                _ => continue,
            };
            let common_name = taxon.preferred_common_name.clone();
            // High quality filter: require a common name!
            let Some(ref c_name) = common_name else {
                continue;
            };
            if c_name.trim().is_empty() {
                continue;
            }

            let obs_count = taxon.observations_count.unwrap_or(0);
            let popularity = (obs_count as f64 / max_obs).clamp(0.0, 1.0);

            // GBIF strict match to get canonical taxonomy & usage key
            let gbif_url = format!(
                "https://api.gbif.org/v1/species/match?name={}&kingdom=Animalia",
                urlencoding::encode(&scientific_name)
            );
            let gbif_resp = match get_with_retry(&client, &gbif_url).await {
                Ok(r) if r.status().is_success() => r,
                _ => continue,
            };
            let gbif_data: serde_json::Value = match gbif_resp.json().await {
                Ok(d) => d,
                Err(_) => continue,
            };

            if !is_valid_gbif_species_match(&gbif_data) {
                continue;
            }

            let gbif_taxon_key = match gbif_data.get("usageKey").and_then(|v| v.as_i64()) {
                Some(k) if k > 1 => k,
                _ => continue,
            };

            if !seen.insert(gbif_taxon_key) {
                continue;
            }

            let canonical = gbif_data
                .get("canonicalName")
                .and_then(|v| v.as_str())
                .unwrap_or(&scientific_name)
                .to_owned();
            let sci_name = gbif_data
                .get("scientificName")
                .and_then(|v| v.as_str())
                .unwrap_or(&scientific_name)
                .to_owned();

            let mut aliases: Vec<String> = vec![];
            aliases.push(c_name.clone());
            if let Some(icon) = &taxon.iconic_taxon_name {
                if !icon.is_empty() {
                    aliases.push(icon.clone());
                }
            }
            aliases.dedup();

            let class_name = gbif_data
                .get("class")
                .and_then(|v| v.as_str())
                .map(ToOwned::to_owned)
                .or_else(|| {
                    let order = gbif_data
                        .get("order")
                        .and_then(|v| v.as_str())
                        .unwrap_or("")
                        .to_lowercase();
                    if [
                        "carnivora",
                        "primates",
                        "rodentia",
                        "cetacea",
                        "chiroptera",
                        "artiodactyla",
                        "perissodactyla",
                        "diprotodontia",
                        "eulipotyphla",
                        "lagomorpha",
                        "proboscidea",
                    ]
                    .contains(&order.as_str())
                    {
                        Some("Mammalia".into())
                    } else if [
                        "passeriformes",
                        "accipitriformes",
                        "falconiformes",
                        "anseriformes",
                        "columbiformes",
                        "psittaciformes",
                        "charadriiformes",
                        "pelecaniformes",
                        "sphenisciformes",
                        "strigiformes",
                    ]
                    .contains(&order.as_str())
                    {
                        Some("Aves".into())
                    } else if ["squamata", "testudines", "crocodilia"].contains(&order.as_str()) {
                        Some("Reptilia".into())
                    } else if ["anura", "caudata"].contains(&order.as_str()) {
                        Some("Amphibia".into())
                    } else if [
                        "perciformes",
                        "cypriniformes",
                        "siluriformes",
                        "salmoniformes",
                    ]
                    .contains(&order.as_str())
                    {
                        Some("Actinopterygii".into())
                    } else {
                        Some("Mammalia".into())
                    }
                });

            let record = IndexRecord {
                gbif_taxon_key,
                scientific_name: sci_name,
                canonical_name: canonical,
                common_name: Some(c_name.clone()),
                aliases,
                inat_taxon_id: taxon.id,
                observations_count: taxon.observations_count.unwrap_or(0),
                popularity_score: popularity,
                rank: "SPECIES".into(),
                realm: Some("Animals".into()),
                kingdom: gbif_data
                    .get("kingdom")
                    .and_then(|v| v.as_str())
                    .map(ToOwned::to_owned),
                phylum: gbif_data
                    .get("phylum")
                    .and_then(|v| v.as_str())
                    .map(ToOwned::to_owned),
                class_name,
                order_name: gbif_data
                    .get("order")
                    .and_then(|v| v.as_str())
                    .map(ToOwned::to_owned),
                family: gbif_data
                    .get("family")
                    .and_then(|v| v.as_str())
                    .map(ToOwned::to_owned),
                genus: gbif_data
                    .get("genus")
                    .and_then(|v| v.as_str())
                    .map(ToOwned::to_owned),
                habitat: None,
                diet: None,
                activity_pattern: None,
                conservation_status: None,
                continents: None,
                is_extinct: false,
                depth_zone: None,
                geological_era: None,
                wikidata_id: None,
                weight_kg: None,
                length_cm: None,
                wingspan_cm: None,
                lifespan_years: None,
                top_speed_kmh: None,
                summary: None,
                wikipedia_url: None,
                image_url: None,
                image_license: None,
                image_credit: None,
                image_source: None,
                image_commercial_ok: false,
                source: "iNaturalist".into(),
                updated_at: Utc::now().to_rfc3339(),
            };

            if upsert_species_index(&connection, &record).is_ok() {
                inserted += 1;
                if inserted.is_multiple_of(25) || inserted >= limit {
                    println!(
                        "--> Progress: indexed {}/{} high-quality species",
                        inserted, limit
                    );
                }
                if inserted >= limit {
                    break;
                }
            }
        }
        page += 1;
    }

    // Phase 2: If we still need more, query GBIF search but filter strictly for items with common names
    let mut offset = 0usize;
    while inserted < limit {
        let batch_limit = SEED_PAGE_SIZE.min(limit - inserted);
        let url = format!(
            "https://api.gbif.org/v1/species/search?datasetKey={GBIF_BACKBONE_DATASET_KEY}&highertaxon_key=1&rank=SPECIES&status=ACCEPTED&limit={batch_limit}&offset={offset}"
        );
        let response = match get_with_retry(&client, &url).await {
            Ok(r) if r.status().is_success() => r,
            _ => {
                offset += batch_limit;
                continue;
            }
        };
        let payload: GbifSearchResponse = match response.json().await {
            Ok(p) => p,
            Err(_) => {
                offset += batch_limit;
                continue;
            }
        };

        if payload.results.is_empty() {
            break;
        }

        let fetched_count = payload.results.len();

        for item in payload.results {
            let Some(taxon_key) = resolve_gbif_item_key(&item) else {
                continue;
            };
            if !seen.insert(taxon_key) {
                continue;
            }

            let common_name = preferred_common_name(&item);
            // Require common name for high quality!
            if common_name.is_none() {
                continue;
            }

            if let Some(record) = gbif_item_to_record(&item, common_name) {
                if upsert_species_index(&connection, &record).is_ok() {
                    inserted += 1;
                    if inserted.is_multiple_of(25) || inserted >= limit {
                        println!(
                            "--> Progress: indexed {}/{} high-quality species",
                            inserted, limit
                        );
                    }
                    if inserted >= limit {
                        break;
                    }
                }
            }
        }

        offset += fetched_count;
    }

    println!(
        "Seeding completed! Successfully indexed {} high-quality species into {}",
        inserted,
        path.display()
    );

    // Also copy to AppData local directory if it exists so the running Tauri app sees all 1000 items!
    if let Ok(appdata) = std::env::var("LOCALAPPDATA") {
        for app_dir_name in [
            "com.biblos.app",
            "tauri-playtoys",
            "com.tauri-playtoys.dev",
            "biblos",
        ] {
            let target_dir = PathBuf::from(&appdata).join(app_dir_name);
            if target_dir.exists() {
                let target_file = target_dir.join("biblos.sqlite3");
                let _ = std::fs::copy(&path, &target_file);
                println!("Synced database to {}", target_file.display());
            }
        }
    }

    Ok(inserted)
}

const SELECT_SPECIES_COLUMNS: &str =
    "gbif_taxon_key, scientific_name, canonical_name, common_name, aliases, inat_taxon_id, observations_count, popularity_score, rank, realm, kingdom, phylum, class_name, order_name, family, genus, habitat, diet, activity_pattern, conservation_status, continents, is_extinct, depth_zone, geological_era, wikidata_id, weight_kg, length_cm, wingspan_cm, lifespan_years, top_speed_kmh, summary, wikipedia_url, image_url, image_license, image_credit, image_source, image_commercial_ok, source, updated_at";

const SELECT_SPECIES_COLUMNS_ALIASED: &str =
    "si.gbif_taxon_key, si.scientific_name, si.canonical_name, si.common_name, si.aliases, si.inat_taxon_id, si.observations_count, si.popularity_score, si.rank, si.realm, si.kingdom, si.phylum, si.class_name, si.order_name, si.family, si.genus, si.habitat, si.diet, si.activity_pattern, si.conservation_status, si.continents, si.is_extinct, si.depth_zone, si.geological_era, si.wikidata_id, si.weight_kg, si.length_cm, si.wingspan_cm, si.lifespan_years, si.top_speed_kmh, si.summary, si.wikipedia_url, si.image_url, si.image_license, si.image_credit, si.image_source, si.image_commercial_ok, si.source, si.updated_at";

fn record_matches_filters(record: &IndexRecord, filters: Option<&SearchFilters>) -> bool {
    let Some(f) = filters else {
        return true;
    };
    let eq_ci = |field: Option<&str>, target: &Option<String>| -> bool {
        match target.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            None => true,
            Some(want) => field
                .map(|v| v.trim().eq_ignore_ascii_case(want))
                .unwrap_or(false),
        }
    };
    let contains_ci = |field: Option<&str>, target: &Option<String>| -> bool {
        match target.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            None => true,
            Some(want) => field
                .map(|v| v.to_ascii_lowercase().contains(&want.to_ascii_lowercase()))
                .unwrap_or(false),
        }
    };

    if let Some(ref want_realm) = f.realm.as_deref().map(str::trim).filter(|s| !s.is_empty() && !s.eq_ignore_ascii_case("All")) {
        if !record.realm.as_deref().unwrap_or("Animals").eq_ignore_ascii_case(want_realm) {
            return false;
        }
    }
    if f.extinct_only == Some(true) && !record.is_extinct {
        return false;
    }
    if f.deep_sea_only == Some(true) && record.depth_zone.is_none() {
        return false;
    }
    if let Some(tokens) = f.era_tokens.as_deref().filter(|t| !t.is_empty()) {
        let era = record.geological_era.as_deref().unwrap_or("").to_ascii_lowercase();
        if !tokens.iter().any(|token| era.contains(&token.to_ascii_lowercase())) {
            return false;
        }
    }
    if !eq_ci(record.depth_zone.as_deref(), &f.depth_zone) {
        return false;
    }
    if !eq_ci(record.kingdom.as_deref(), &f.kingdom) {
        return false;
    }
    if !eq_ci(record.phylum.as_deref(), &f.phylum) {
        return false;
    }
    if !eq_ci(record.class_name.as_deref(), &f.class_name) {
        return false;
    }
    if !eq_ci(record.order_name.as_deref(), &f.order) {
        return false;
    }
    if !eq_ci(record.family.as_deref(), &f.family) {
        return false;
    }
    if !eq_ci(record.genus.as_deref(), &f.genus) {
        return false;
    }
    if let Some(sp) = f.species.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        if !record.canonical_name.eq_ignore_ascii_case(sp)
            && !record.scientific_name.eq_ignore_ascii_case(sp)
        {
            return false;
        }
    }
    if let Some(taxon) = f.taxon.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        let t = taxon.to_ascii_lowercase();
        let matched = [
            record.kingdom.as_deref(),
            record.phylum.as_deref(),
            record.class_name.as_deref(),
            record.order_name.as_deref(),
            record.family.as_deref(),
            record.genus.as_deref(),
            Some(record.canonical_name.as_str()),
        ]
        .into_iter()
        .flatten()
        .any(|val| val.to_ascii_lowercase() == t);
        if !matched {
            return false;
        }
    }
    if !contains_ci(record.habitat.as_deref(), &f.habitat) {
        return false;
    }
    if !contains_ci(record.diet.as_deref(), &f.diet) {
        return false;
    }
    if !eq_ci(record.activity_pattern.as_deref(), &f.activity_pattern) {
        return false;
    }
    if !eq_ci(record.conservation_status.as_deref(), &f.conservation_status) {
        return false;
    }
    if !contains_ci(record.continents.as_deref(), &f.continent) {
        return false;
    }
    if let Some(min_l) = f.min_length_cm {
        if record.length_cm.map(|v| v < min_l).unwrap_or(true) {
            return false;
        }
    }
    if let Some(max_l) = f.max_length_cm {
        if record.length_cm.map(|v| v > max_l).unwrap_or(true) {
            return false;
        }
    }
    if let Some(min_w) = f.min_weight_kg {
        if record.weight_kg.map(|v| v < min_w).unwrap_or(true) {
            return false;
        }
    }
    if let Some(max_w) = f.max_weight_kg {
        if record.weight_kg.map(|v| v > max_w).unwrap_or(true) {
            return false;
        }
    }
    if let Some(min_lf) = f.min_lifespan_years {
        if record.lifespan_years.map(|v| v < min_lf).unwrap_or(true) {
            return false;
        }
    }
    if let Some(max_lf) = f.max_lifespan_years {
        if record.lifespan_years.map(|v| v > max_lf).unwrap_or(true) {
            return false;
        }
    }
    if let Some(min_sp) = f.min_speed_kmh {
        if record.top_speed_kmh.map(|v| v < min_sp).unwrap_or(true) {
            return false;
        }
    }
    true
}

fn build_filter_sql_clauses(
    prefix: &str,
    filters: Option<&SearchFilters>,
) -> (String, Vec<String>) {
    let mut clauses: Vec<String> = Vec::new();
    let mut binds: Vec<String> = Vec::new();
    let Some(f) = filters else {
        return (String::new(), binds);
    };

    fn push_eq(clauses: &mut Vec<String>, binds: &mut Vec<String>, prefix: &str, col: &str, val: &Option<String>) {
        if let Some(v) = val.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            clauses.push(format!("lower(coalesce({prefix}{col}, '')) = lower(?)"));
            binds.push(v.to_string());
        }
    }
    fn push_like(clauses: &mut Vec<String>, binds: &mut Vec<String>, prefix: &str, col: &str, val: &Option<String>) {
        if let Some(v) = val.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            clauses.push(format!("lower(coalesce({prefix}{col}, '')) LIKE lower(?)"));
            binds.push(format!("%{v}%"));
        }
    }

    if let Some(r) = f.realm.as_deref().map(str::trim).filter(|s| !s.is_empty() && !s.eq_ignore_ascii_case("All")) {
        clauses.push(format!("lower(coalesce({prefix}realm, 'Animals')) = lower(?)"));
        binds.push(r.to_string());
    }
    if f.extinct_only == Some(true) {
        clauses.push(format!("coalesce({prefix}is_extinct, 0) = 1"));
    }
    if f.deep_sea_only == Some(true) {
        clauses.push(format!("{prefix}depth_zone IS NOT NULL AND trim({prefix}depth_zone) != ''"));
    }
    if let Some(tokens) = f.era_tokens.as_deref().filter(|t| !t.is_empty()) {
        let any = vec![format!("lower(coalesce({prefix}geological_era, '')) LIKE lower(?)"); tokens.len()];
        clauses.push(format!("({})", any.join(" OR ")));
        binds.extend(tokens.iter().map(|token| format!("%{token}%")));
    }
    push_eq(&mut clauses, &mut binds, prefix, "depth_zone", &f.depth_zone);
    push_eq(&mut clauses, &mut binds, prefix, "kingdom", &f.kingdom);
    push_eq(&mut clauses, &mut binds, prefix, "phylum", &f.phylum);
    if let Some(cls) = f.class_name.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        if cls.eq_ignore_ascii_case("Chondrichthyes") {
            clauses.push(format!(
                "lower(coalesce({prefix}class_name, '')) IN ('chondrichthyes', 'elasmobranchii', 'holocephali')"
            ));
        } else {
            clauses.push(format!("lower(coalesce({prefix}class_name, '')) = lower(?)"));
            binds.push(cls.to_string());
        }
    }
    if let Some(ord) = f.order.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        if ord.eq_ignore_ascii_case("Urodela") || ord.eq_ignore_ascii_case("Caudata") {
            clauses.push(format!(
                "lower(coalesce({prefix}order_name, '')) IN ('urodela', 'caudata')"
            ));
        } else {
            clauses.push(format!("lower(coalesce({prefix}order_name, '')) = lower(?)"));
            binds.push(ord.to_string());
        }
    }
    push_eq(&mut clauses, &mut binds, prefix, "family", &f.family);
    push_eq(&mut clauses, &mut binds, prefix, "genus", &f.genus);
    if let Some(sp) = f.species.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        clauses.push(format!(
            "(lower({prefix}canonical_name) = lower(?) OR lower({prefix}scientific_name) = lower(?))"
        ));
        binds.push(sp.to_string());
        binds.push(sp.to_string());
    }
    if let Some(taxon) = f.taxon.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        clauses.push(format!(
            "(lower(coalesce({prefix}kingdom,'')) = lower(?) OR lower(coalesce({prefix}phylum,'')) = lower(?) OR lower(coalesce({prefix}class_name,'')) = lower(?) OR lower(coalesce({prefix}order_name,'')) = lower(?) OR lower(coalesce({prefix}family,'')) = lower(?) OR lower(coalesce({prefix}genus,'')) = lower(?) OR lower({prefix}canonical_name) = lower(?))"
        ));
        for _ in 0..7 {
            binds.push(taxon.to_string());
        }
    }
    push_like(&mut clauses, &mut binds, prefix, "habitat", &f.habitat);
    push_like(&mut clauses, &mut binds, prefix, "diet", &f.diet);
    push_eq(&mut clauses, &mut binds, prefix, "activity_pattern", &f.activity_pattern);
    push_eq(&mut clauses, &mut binds, prefix, "conservation_status", &f.conservation_status);
    push_like(&mut clauses, &mut binds, prefix, "continents", &f.continent);

    if let Some(min_l) = f.min_length_cm {
        clauses.push(format!("{prefix}length_cm IS NOT NULL AND {prefix}length_cm >= {min_l}"));
    }
    if let Some(max_l) = f.max_length_cm {
        clauses.push(format!("{prefix}length_cm IS NOT NULL AND {prefix}length_cm <= {max_l}"));
    }
    if let Some(min_w) = f.min_weight_kg {
        clauses.push(format!("{prefix}weight_kg IS NOT NULL AND {prefix}weight_kg >= {min_w}"));
    }
    if let Some(max_w) = f.max_weight_kg {
        clauses.push(format!("{prefix}weight_kg IS NOT NULL AND {prefix}weight_kg <= {max_w}"));
    }
    if let Some(min_lf) = f.min_lifespan_years {
        clauses.push(format!("{prefix}lifespan_years IS NOT NULL AND {prefix}lifespan_years >= {min_lf}"));
    }
    if let Some(max_lf) = f.max_lifespan_years {
        clauses.push(format!("{prefix}lifespan_years IS NOT NULL AND {prefix}lifespan_years <= {max_lf}"));
    }
    if let Some(min_sp) = f.min_speed_kmh {
        clauses.push(format!("{prefix}top_speed_kmh IS NOT NULL AND {prefix}top_speed_kmh >= {min_sp}"));
    }

    if clauses.is_empty() {
        (String::new(), binds)
    } else {
        (clauses.join(" AND "), binds)
    }
}

fn country_search_terms(country: &str) -> Vec<String> {
    let raw = normalize(country);
    if raw.is_empty() {
        return Vec::new();
    }

    let mut terms: Vec<String> = vec![raw.clone()];

    // Handle Natural Earth abbreviations & well-known country aliases/demonyms
    let extras: &[&str] = match raw.as_str() {
        "united states of america" | "united states" => &["united states", "usa", "american"],
        "united kingdom" => &["united kingdom", "britain", "british", "england", "scotland", "wales"],
        "dem rep congo" | "democratic republic of the congo" => &[
            "democratic republic of the congo",
            "dr congo",
            "congo",
            "congolese",
        ],
        "congo" | "republic of the congo" => &["republic of the congo", "congo", "congolese"],
        "central african rep" | "central african republic" => &["central african republic"],
        "s sudan" | "south sudan" => &["south sudan", "south sudanese"],
        "eq guinea" | "equatorial guinea" => &["equatorial guinea"],
        "w sahara" | "western sahara" => &["western sahara", "sahara"],
        "bosnia and herz" | "bosnia and herzegovina" => &["bosnia", "herzegovina", "bosnian"],
        "dominican rep" | "dominican republic" => &["dominican republic", "hispaniola"],
        "falkland is" | "falkland islands" => &["falkland islands", "falkland"],
        "solomon is" | "solomon islands" => &["solomon islands"],
        "n cyprus" | "northern cyprus" => &["cyprus", "cypriot"],
        "cote d ivoire" | "ivory coast" => &["ivory coast", "cote d ivoire", "ivorian"],
        "eswatini" | "swaziland" => &["eswatini", "swaziland"],
        "czechia" | "czech republic" => &["czech republic", "czechia", "czech"],
        "north macedonia" | "macedonia" => &["north macedonia", "macedonia", "macedonian"],
        "myanmar" | "burma" => &["myanmar", "burma", "burmese"],
        "russia" | "russian federation" => &["russia", "russian", "siberia", "siberian"],
        "south africa" => &["south africa", "south african"],
        "new zealand" => &["new zealand"],
        "algeria" => &["algeria", "algerian"],
        "morocco" => &["morocco", "moroccan"],
        "tunisia" => &["tunisia", "tunisian"],
        "egypt" => &["egypt", "egyptian"],
        "libya" => &["libya", "libyan"],
        "nigeria" => &["nigeria", "nigerian"],
        "ethiopia" => &["ethiopia", "ethiopian"],
        "kenya" => &["kenya", "kenyan"],
        "tanzania" => &["tanzania", "tanzanian"],
        "madagascar" => &["madagascar", "malagasy"],
        "japan" => &["japan", "japanese"],
        "china" => &["china", "chinese"],
        "india" => &["india", "indian"],
        "brazil" => &["brazil", "brazilian"],
        "mexico" => &["mexico", "mexican"],
        "canada" => &["canada", "canadian"],
        "australia" => &["australia", "australian"],
        "france" => &["france", "french"],
        "spain" => &["spain", "spanish", "iberian"],
        "italy" => &["italy", "italian"],
        "germany" => &["germany", "german"],
        "greece" => &["greece", "greek"],
        "turkey" => &["turkey", "turkish", "anatolia"],
        "iran" => &["iran", "iranian", "persian"],
        "iraq" => &["iraq", "iraqi"],
        "saudi arabia" => &["saudi arabia", "arabian"],
        "vietnam" => &["vietnam", "vietnamese"],
        "thailand" => &["thailand", "thai"],
        "indonesia" => &["indonesia", "indonesian", "borneo", "sumatra", "java", "sulawesi"],
        "philippines" => &["philippines", "philippine"],
        "malaysia" => &["malaysia", "malaysian"],
        "south korea" => &["south korea", "korea", "korean"],
        "north korea" => &["north korea", "korea", "korean"],
        "peru" => &["peru", "peruvian"],
        "colombia" => &["colombia", "colombian"],
        "argentina" => &["argentina", "argentine", "argentinian"],
        "chile" => &["chile", "chilean"],
        "venezuela" => &["venezuela", "venezuelan"],
        "ecuador" => &["ecuador", "ecuadorian", "galapagos"],
        "bolivia" => &["bolivia", "bolivian"],
        "norway" => &["norway", "norwegian"],
        "sweden" => &["sweden", "swedish"],
        "finland" => &["finland", "finnish"],
        "iceland" => &["iceland", "icelandic"],
        "ireland" => &["ireland", "irish"],
        "portugal" => &["portugal", "portuguese"],
        "poland" => &["poland", "polish"],
        "ukraine" => &["ukraine", "ukrainian"],
        "romania" => &["romania", "romanian"],
        "hungary" => &["hungary", "hungarian"],
        "switzerland" => &["switzerland", "swiss"],
        "netherlands" => &["netherlands", "dutch"],
        "belgium" => &["belgium", "belgian"],
        "austria" => &["austria", "austrian"],
        "denmark" => &["denmark", "danish"],
        "greenland" => &["greenland", "greenlandic"],
        "papua new guinea" => &["papua new guinea", "new guinea"],
        "sri lanka" => &["sri lanka", "sri lankan"],
        "pakistan" => &["pakistan", "pakistani"],
        "afghanistan" => &["afghanistan", "afghan"],
        "nepal" => &["nepal", "nepalese"],
        "mongolia" => &["mongolia", "mongolian"],
        "kazakhstan" => &["kazakhstan", "kazakh"],
        "namibia" => &["namibia", "namibian"],
        "botswana" => &["botswana"],
        "zimbabwe" => &["zimbabwe", "zimbabwean"],
        "zambia" => &["zambia", "zambian"],
        "mozambique" => &["mozambique"],
        "angola" => &["angola", "angolan"],
        "cameroon" => &["cameroon", "cameroonian"],
        "ghana" => &["ghana", "ghanaian"],
        "senegal" => &["senegal", "senegalese"],
        "somalia" => &["somalia", "somali"],
        "uganda" => &["uganda", "ugandan"],
        "sudan" => &["sudan", "sudanese"],
        "cuba" => &["cuba", "cuban"],
        "jamaica" => &["jamaica", "jamaican"],
        "costa rica" => &["costa rica", "costa rican"],
        "panama" => &["panama", "panamanian"],
        "guatemala" => &["guatemala", "guatemalan"],
        "honduras" => &["honduras", "honduran"],
        "nicaragua" => &["nicaragua", "nicaraguan"],
        _ => &[],
    };

    for &extra in extras {
        if !terms.iter().any(|t| t == extra) {
            terms.push(extra.to_string());
        }
    }

    // Generic demonym fallback for countries not in the explicit table (e.g., "Mauritania" -> "mauritanian")
    if extras.is_empty() && raw.len() >= 4 && raw.ends_with('a') {
        let demonym = format!("{raw}n");
        if !terms.iter().any(|t| t == &demonym) {
            terms.push(demonym);
        }
    }

    terms
}

/// Checks whether `needle` appears in `haystack` on ASCII alphanumeric word boundaries.
/// Prevents false positives like "niger" matching "nigeria" or "oman" matching "romania".
fn contains_word_boundary(haystack: &str, needle: &str) -> bool {
    if needle.is_empty() || haystack.len() < needle.len() {
        return false;
    }
    let h_bytes = haystack.as_bytes();
    let n_len = needle.len();
    let mut start = 0;
    while let Some(pos) = haystack[start..].find(needle) {
        let abs = start + pos;
        let left_ok = abs == 0 || !h_bytes[abs - 1].is_ascii_alphanumeric();
        let right_idx = abs + n_len;
        let right_ok = right_idx >= h_bytes.len() || !h_bytes[right_idx].is_ascii_alphanumeric();
        if left_ok && right_ok {
            return true;
        }
        start = abs + 1;
    }
    false
}

fn record_matches_country(record: &IndexRecord, terms: &[String]) -> bool {
    if terms.is_empty() {
        return false;
    }
    let mut combined = String::new();
    if let Some(common) = record.common_name.as_deref() {
        combined.push_str(common);
        combined.push(' ');
    }
    if !record.aliases.is_empty() {
        combined.push_str(&record.aliases.join(" "));
        combined.push(' ');
    }
    if let Some(summary) = record.summary.as_deref() {
        combined.push_str(summary);
    }
    if combined.is_empty() {
        return false;
    }
    let norm = normalize(&combined);
    terms.iter().any(|term| contains_word_boundary(&norm, term))
}

fn local_fts_search(
    connection: &Connection,
    query: &str,
    limit: usize,
    offset: usize,
    filters: Option<&SearchFilters>,
) -> Result<(Vec<SpeciesSearchHit>, usize)> {
    let clamped_limit = limit.clamp(1, 200);
    let country_terms: Vec<String> = filters
        .and_then(|f| f.country.as_deref())
        .map(country_search_terms)
        .unwrap_or_default();

    if query.trim().is_empty() {
        let order_sql = match filters.and_then(|f| f.sort_by.as_deref()) {
            Some("name-asc") => "coalesce(common_name, canonical_name) ASC, canonical_name ASC",
            Some("class") => "coalesce(class_name, 'ZZZ') ASC, popularity_score DESC",
            Some("largest") => "length_cm IS NULL, length_cm DESC, popularity_score DESC",
            Some("heaviest") => "weight_kg IS NULL, weight_kg DESC, popularity_score DESC",
            Some("longest-lived") => "lifespan_years IS NULL, lifespan_years DESC, popularity_score DESC",
            Some("fastest") => "top_speed_kmh IS NULL, top_speed_kmh DESC, popularity_score DESC",
            _ => "popularity_score DESC, common_name IS NULL, common_name ASC, canonical_name ASC",
        };

        // Country-priority browse: species known in the selected country float to the top,
        // followed by the rest of the selected continent (or full catalog if no continent).
        if !country_terms.is_empty() {
            // 1. Fetch country candidates honoring all non-continent filters (habitat, realm, etc.)
            let mut non_continent_filters = filters.cloned().unwrap_or_default();
            non_continent_filters.continent = None;
            let (base_where, mut country_binds) =
                build_filter_sql_clauses("", Some(&non_continent_filters));

            let like_or = country_terms
                .iter()
                .map(|_| {
                    "lower(coalesce(common_name,'') || ' ' || coalesce(aliases,'') || ' ' || coalesce(summary,'')) LIKE ?"
                })
                .collect::<Vec<_>>()
                .join(" OR ");
            for term in &country_terms {
                country_binds.push(format!("%{term}%"));
            }

            let country_where = if base_where.is_empty() {
                format!("WHERE ({like_or})")
            } else {
                format!("WHERE {base_where} AND ({like_or})")
            };

            let country_sql = format!(
                "SELECT {SELECT_SPECIES_COLUMNS}
                 FROM species_index
                 {country_where}
                 ORDER BY {order_sql}"
            );
            let mut country_stmt = connection.prepare(&country_sql)?;
            let country_rows = country_stmt.query_map(
                rusqlite::params_from_iter(country_binds.iter()),
                row_to_record,
            )?;

            let mut country_hits: Vec<SpeciesSearchHit> = Vec::new();
            let mut country_keys: HashSet<i64> = HashSet::new();
            let mut extra_outside_continent = 0usize;
            let continent_filter = filters
                .and_then(|f| f.continent.as_deref())
                .map(|c| c.trim().to_ascii_lowercase())
                .filter(|c| !c.is_empty());

            for row in country_rows {
                let record = row?;
                if !record_matches_country(&record, &country_terms) {
                    continue;
                }
                if let Some(ref cont) = continent_filter {
                    let in_continent = record
                        .continents
                        .as_deref()
                        .map(|v| v.to_ascii_lowercase().contains(cont))
                        .unwrap_or(false);
                    if !in_continent {
                        extra_outside_continent += 1;
                    }
                }
                country_keys.insert(record.gbif_taxon_key);
                let score = 500.0 + record.popularity_score * 100.0;
                country_hits.push(to_search_hit(record, score, "country".into(), false));
            }

            // 2. Count & page the continent (or full) pool, excluding already-promoted country IDs
            let (where_clause, filter_binds) = build_filter_sql_clauses("", filters);
            let where_sql = if where_clause.is_empty() {
                String::new()
            } else {
                format!("WHERE {where_clause}")
            };

            let count_sql = format!("SELECT COUNT(*) FROM species_index {where_sql}");
            let base_total: usize = connection
                .query_row(
                    &count_sql,
                    rusqlite::params_from_iter(filter_binds.iter()),
                    |row| row.get(0),
                )
                .unwrap_or(0);
            let total_count = base_total + extra_outside_continent;

            let country_count = country_hits.len();
            let mut hits: Vec<SpeciesSearchHit> = if offset < country_count {
                country_hits
                    .into_iter()
                    .skip(offset)
                    .take(clamped_limit)
                    .collect()
            } else {
                Vec::new()
            };

            let remaining = clamped_limit.saturating_sub(hits.len());
            if remaining > 0 {
                let skip_in_rest = offset.saturating_sub(country_count);
                let fetch_limit = skip_in_rest + remaining + country_count;
                let browse_sql = format!(
                    "SELECT {SELECT_SPECIES_COLUMNS}
                     FROM species_index
                     {where_sql}
                     ORDER BY {order_sql}
                     LIMIT ?"
                );
                let mut rest_params: Vec<rusqlite::types::Value> = filter_binds
                    .into_iter()
                    .map(rusqlite::types::Value::Text)
                    .collect();
                rest_params.push(rusqlite::types::Value::Integer(fetch_limit as i64));

                let mut stmt = connection.prepare(&browse_sql)?;
                let rows =
                    stmt.query_map(rusqlite::params_from_iter(rest_params), row_to_record)?;
                let mut skipped = 0usize;
                for row in rows {
                    let record = row?;
                    if country_keys.contains(&record.gbif_taxon_key) {
                        continue;
                    }
                    if skipped < skip_in_rest {
                        skipped += 1;
                        continue;
                    }
                    let score = record.popularity_score * 100.0;
                    hits.push(to_search_hit(record, score, "browse".into(), false));
                    if hits.len() >= clamped_limit {
                        break;
                    }
                }
            }

            return Ok((hits, total_count));
        }

        let (where_clause, filter_binds) = build_filter_sql_clauses("", filters);
        let where_sql = if where_clause.is_empty() {
            String::new()
        } else {
            format!("WHERE {where_clause}")
        };

        let count_sql = format!("SELECT COUNT(*) FROM species_index {where_sql}");
        let total_count: usize = connection
            .query_row(
                &count_sql,
                rusqlite::params_from_iter(filter_binds.iter()),
                |row| row.get(0),
            )
            .unwrap_or(0);

        let browse_sql = format!(
            "SELECT {SELECT_SPECIES_COLUMNS}
             FROM species_index
             {where_sql}
             ORDER BY {order_sql}
             LIMIT ? OFFSET ?"
        );
        let mut all_params: Vec<rusqlite::types::Value> = filter_binds
            .into_iter()
            .map(rusqlite::types::Value::Text)
            .collect();
        all_params.push(rusqlite::types::Value::Integer(clamped_limit as i64));
        all_params.push(rusqlite::types::Value::Integer(offset as i64));

        let mut stmt = connection.prepare(&browse_sql)?;
        let rows = stmt.query_map(rusqlite::params_from_iter(all_params), row_to_record)?;
        let mut hits = Vec::new();
        for row in rows {
            let record = row?;
            let score = record.popularity_score * 100.0;
            hits.push(to_search_hit(record, score, "browse".into(), false));
        }
        return Ok((hits, total_count));
    }

    let mut results = Vec::new();
    let fts = fts_query(query);
    if !fts.is_empty() {
        let (filter_clause, filter_binds) = build_filter_sql_clauses("si.", filters);
        let extra_where = if filter_clause.is_empty() {
            String::new()
        } else {
            format!("AND {filter_clause}")
        };

        // Order candidate pool by popularity_score DESC so popular species are never
        // truncated out when a short query matches hundreds of rows.
        let search_sql = format!(
            "SELECT {SELECT_SPECIES_COLUMNS_ALIASED}, bm25(species_index_fts) AS rank_score
             FROM species_index_fts
             JOIN species_index si ON si.rowid = species_index_fts.rowid
             WHERE species_index_fts MATCH ?
             {extra_where}
             ORDER BY si.popularity_score DESC
             LIMIT 2000"
        );
        let mut sql_params: Vec<rusqlite::types::Value> =
            vec![rusqlite::types::Value::Text(fts)];
        sql_params.extend(filter_binds.into_iter().map(rusqlite::types::Value::Text));

        let mut stmt = connection.prepare(&search_sql)?;
        let rows = stmt.query_map(rusqlite::params_from_iter(sql_params), |row| {
            Ok((row_to_record(row)?, row.get::<_, f64>("rank_score")?))
        })?;

        for row in rows {
            let (record, rank_score) = row?;
            let (mut score, mut match_reason) = score_local_hit(&record, query, -rank_score);
            if !country_terms.is_empty() && record_matches_country(&record, &country_terms) {
                score += 500.0;
                match_reason = "country".into();
            }
            results.push(to_search_hit(record, score, match_reason, false));
        }
    }

    // Typo-tolerant fuzzy fallback only when FTS returns zero matches
    if results.is_empty() {
        let fallback_sql = format!(
            "SELECT {SELECT_SPECIES_COLUMNS} FROM species_index ORDER BY popularity_score DESC LIMIT 2500"
        );
        let mut fallback_stmt = connection.prepare(&fallback_sql)?;
        let rows = fallback_stmt.query_map([], row_to_record)?;
        let norm_q = normalize(query);
        for row in rows {
            let record = row?;
            if !record_matches_filters(&record, filters) {
                continue;
            }
            let common_norm = record
                .common_name
                .as_deref()
                .map(normalize)
                .unwrap_or_default();
            let canon_norm = normalize(&record.canonical_name);
            let alias_norms: Vec<String> = record.aliases.iter().map(|a| normalize(a)).collect();
            let mut candidates: Vec<&str> = vec![
                common_norm.as_str(),
                canon_norm.as_str(),
                record.genus.as_deref().unwrap_or(""),
                record.family.as_deref().unwrap_or(""),
            ];
            for word in common_norm.split_whitespace() {
                if word.len() >= 3 {
                    candidates.push(word);
                }
            }
            for alias in &alias_norms {
                candidates.push(alias.as_str());
                for word in alias.split_whitespace() {
                    if word.len() >= 3 {
                        candidates.push(word);
                    }
                }
            }
            let similarity = best_similarity(&norm_q, &candidates);
            if similarity >= 0.72 {
                let pop = record.popularity_score.clamp(0.0, 1.0);
                results.push(to_search_hit(
                    record,
                    100.0 + similarity * 120.0 + pop * 90.0,
                    "fuzzy".into(),
                    false,
                ));
            }
        }
    }

    let mut results = dedupe_search_hits(results);
    let search_total = results.len();
    if offset < results.len() {
        results = results.into_iter().skip(offset).take(clamped_limit).collect();
    } else {
        results.clear();
    }
    Ok((results, search_total))
}

pub fn search_index(
    app: Option<&AppHandle>,
    query: &str,
    limit: usize,
    offset: usize,
    filters: Option<&SearchFilters>,
) -> Result<SearchResponse> {
    let path = db_path_for_app(app)?;
    let (hits, total_count) = with_cached_connection(&path, |connection| {
        local_fts_search(connection, query, limit, offset, filters)
    })?;
    Ok(SearchResponse {
        hits,
        used_live_fallback: false,
        total_count,
    })
}

pub fn get_filter_counts(
    app: Option<&AppHandle>,
    realm: Option<&str>,
) -> Result<FilterCounts> {
    let path = db_path_for_app(app)?;
    with_cached_connection(&path, |connection| {
        let mut counts = FilterCounts::default();

        // 1. Realm counts
        let total: usize = connection
            .query_row("SELECT COUNT(*) FROM species_index", [], |r| r.get(0))
            .unwrap_or(0);
        counts.realms.insert("All".into(), total);

        let mut stmt = connection.prepare(
            "SELECT coalesce(realm, 'Animals'), COUNT(*) FROM species_index GROUP BY coalesce(realm, 'Animals')",
        )?;
        let rows = stmt.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, usize>(1)?)))?;
        for row in rows.flatten() {
            counts.realms.insert(row.0, row.1);
        }

        let extinct_cnt: usize = connection
            .query_row(
                "SELECT COUNT(*) FROM species_index WHERE coalesce(is_extinct, 0) = 1",
                [],
                |r| r.get(0),
            )
            .unwrap_or(0);
        counts.realms.insert("Prehistoric".into(), extinct_cnt);

        let deep_sea_cnt: usize = connection
            .query_row(
                "SELECT COUNT(*) FROM species_index WHERE depth_zone IS NOT NULL AND trim(depth_zone) != ''",
                [],
                |r| r.get(0),
            )
            .unwrap_or(0);
        counts.realms.insert("DeepSea".into(), deep_sea_cnt);

        // 2. Animal class counts (including Chondrichthyes rollup)
        let mut cls_stmt = connection.prepare(
            "SELECT class_name, COUNT(*) FROM species_index WHERE coalesce(realm, 'Animals') = 'Animals' AND class_name IS NOT NULL GROUP BY class_name",
        )?;
        let cls_rows =
            cls_stmt.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, usize>(1)?)))?;
        let mut chondrichthyes_sum = 0usize;
        for (cls, cnt) in cls_rows.flatten() {
            if cls.eq_ignore_ascii_case("Elasmobranchii")
                || cls.eq_ignore_ascii_case("Holocephali")
                || cls.eq_ignore_ascii_case("Chondrichthyes")
            {
                chondrichthyes_sum += cnt;
            }
            counts.classes.insert(cls, cnt);
        }
        if chondrichthyes_sum > 0 {
            counts.classes.insert("Chondrichthyes".into(), chondrichthyes_sum);
        }

        // 3. Conservation status counts scoped to active realm
        let status_where = match realm.map(str::trim) {
            Some("Prehistoric") => "WHERE coalesce(is_extinct, 0) = 1".to_string(),
            Some("DeepSea") => "WHERE depth_zone IS NOT NULL AND trim(depth_zone) != ''".to_string(),
            Some("All") | None | Some("") => String::new(),
            Some(r) => format!(
                "WHERE lower(coalesce(realm, 'Animals')) = lower('{}')",
                r.replace('\'', "''")
            ),
        };
        let status_sql = format!(
            "SELECT conservation_status, COUNT(*) FROM species_index {status_where} GROUP BY conservation_status"
        );
        let mut st_stmt = connection.prepare(&status_sql)?;
        let st_rows = st_stmt.query_map([], |r| {
            Ok((r.get::<_, Option<String>>(0)?, r.get::<_, usize>(1)?))
        })?;
        for (st_opt, cnt) in st_rows.flatten() {
            if let Some(st) = st_opt {
                if !st.trim().is_empty() {
                    counts.statuses.insert(st, cnt);
                }
            }
        }

        Ok(counts)
    })
}

fn ingest_gbif_results(
    connection: &Connection,
    payload: GbifSearchResponse,
) -> Result<Vec<IndexRecord>> {
    let mut inserted = Vec::new();

    for item in payload.results {
        if resolve_gbif_item_key(&item).is_none() {
            continue;
        }
        if let Some(record) = gbif_item_to_record(&item, preferred_common_name(&item)) {
            upsert_species_index(connection, &record)?;
            inserted.push(record);
        }
    }

    Ok(inserted)
}

pub async fn live_search_fallback(
    app: Option<&AppHandle>,
    query: &str,
    limit: usize,
) -> Result<SearchResponse> {
    let trimmed = query.trim();
    if trimmed.is_empty() {
        return Ok(SearchResponse {
            hits: Vec::new(),
            used_live_fallback: false,
            total_count: 0,
        });
    }

    let local = search_index(app, trimmed, limit, 0, None)?;
    let strong_local = local
        .hits
        .first()
        .map(|hit| hit.score >= 180.0)
        .unwrap_or(false);
    if strong_local || !local.hits.is_empty() {
        return Ok(local);
    }

    let path = initialize_database(app)?;
    let connection = open_connection(&path)?;
    let client = build_http_client(20)?;
    let url = format!(
        "https://api.gbif.org/v1/species/search?q={}&datasetKey={GBIF_BACKBONE_DATASET_KEY}&highertaxon_key=1&rank=SPECIES&status=ACCEPTED&limit={}",
        urlencoding::encode(trimmed),
        limit
    );

    let response = get_with_retry(&client, &url).await?;
    if !response.status().is_success() {
        return Ok(local);
    }

    let payload: GbifSearchResponse = response.json().await?;
    let records = ingest_gbif_results(&connection, payload)?;
    let mut hits = Vec::new();
    for record in records {
        let (score, reason) = score_local_hit(&record, trimmed, 0.0);
        hits.push(to_search_hit(record, score, reason, true));
    }

    let mut hits = dedupe_search_hits(hits);
    hits.truncate(limit);

    let hits_len = hits.len();
    Ok(SearchResponse {
        hits,
        used_live_fallback: true,
        total_count: hits_len,
    })
}

pub async fn lookup_and_store_species(
    app: Option<&AppHandle>,
    query: &str,
    limit: usize,
) -> Result<SearchResponse> {
    let trimmed = query.trim();
    if trimmed.is_empty() {
        return Ok(SearchResponse {
            hits: Vec::new(),
            used_live_fallback: false,
            total_count: 0,
        });
    }

    let path = initialize_database(app)?;
    let connection = open_connection(&path)?;
    let client = build_http_client(20)?;
    let url = format!(
        "https://api.gbif.org/v1/species/search?q={}&datasetKey={GBIF_BACKBONE_DATASET_KEY}&highertaxon_key=1&rank=SPECIES&status=ACCEPTED&limit={}",
        urlencoding::encode(trimmed),
        limit.max(20)
    );
    let response = get_with_retry(&client, &url).await?;
    if !response.status().is_success() {
        return search_index(app, trimmed, limit, 0, None);
    }

    let payload: GbifSearchResponse = response.json().await?;
    let records = ingest_gbif_results(&connection, payload)?;
    let mut hits = Vec::new();
    for record in records {
        let (score, reason) = score_local_hit(&record, trimmed, 0.0);
        hits.push(to_search_hit(record, score, reason, false));
    }
    let mut hits = dedupe_search_hits(hits);
    hits.truncate(limit);

    let hits_len = hits.len();
    Ok(SearchResponse {
        hits,
        used_live_fallback: false,
        total_count: hits_len,
    })
}

fn open_profile_cache(
    connection: &Connection,
    gbif_taxon_key: i64,
) -> Result<Option<SpeciesProfilePayload>> {
    let row: Option<(String, String)> = connection
        .query_row(
            "SELECT full_json, hydrated_at FROM species_profiles WHERE gbif_taxon_key = ?1",
            params![gbif_taxon_key],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .optional()?;

    if let Some((full_json, _hydrated_at)) = row {
        let animal: Value = serde_json::from_str(&full_json)?;
        let id = animal
            .get("id")
            .and_then(Value::as_str)
            .unwrap_or("")
            .to_string();
        let partial = animal
            .get("partial")
            .and_then(Value::as_bool)
            .unwrap_or(false);
        return Ok(Some(SpeciesProfilePayload {
            id,
            gbif_taxon_key,
            animal,
            cached: true,
            partial,
        }));
    }

    Ok(None)
}

async fn fetch_json<T: for<'de> Deserialize<'de>>(client: &Client, url: &str) -> Option<T> {
    let response = get_with_retry(client, url).await.ok()?;
    if !response.status().is_success() {
        return None;
    }
    response.json::<T>().await.ok()
}

async fn fetch_wikipedia_summary(client: &Client, candidate: &str) -> Option<WikipediaSummary> {
    let title = candidate.replace(' ', "_");
    let url = format!(
        "https://en.wikipedia.org/api/rest_v1/page/summary/{}",
        urlencoding::encode(&title)
    );
    fetch_json(client, &url).await
}

async fn fetch_wikidata_search(client: &Client, candidate: &str) -> Option<WikidataSearchResponse> {
    let url = format!(
        "https://www.wikidata.org/w/api.php?action=wbsearchentities&search={}&language=en&format=json&limit=5",
        urlencoding::encode(candidate)
    );
    fetch_json(client, &url).await
}

async fn fetch_inaturalist_taxon(
    client: &Client,
    scientific_name: &str,
    common_name: Option<&str>,
) -> Option<INaturalistTaxon> {
    for candidate in [Some(scientific_name), common_name].into_iter().flatten() {
        let url = format!(
            "https://api.inaturalist.org/v1/taxa?q={}&per_page=5",
            urlencoding::encode(candidate)
        );
        let response: INaturalistSearchResponse = fetch_json(client, &url).await?;
        if let Some(exact) = response
            .results
            .iter()
            .find(|item| item.name.as_deref().map(normalize) == Some(normalize(scientific_name)))
        {
            return Some(exact.clone());
        }
        if let Some(first) = response.results.into_iter().next() {
            return Some(first);
        }
    }
    None
}

fn infer_conservation_status(raw: &[String], gbif: &GbifSpeciesDetails) -> &'static str {
    let joined = normalize(&raw.join(" "));
    if gbif.extinct.unwrap_or(false) {
        "Extinct"
    } else if joined.contains("listed as critically endangered")
        || joined.contains("classified as critically endangered")
        || joined.contains("critically endangered species")
    {
        "Critically Endangered"
    } else if joined.contains("listed as endangered")
        || joined.contains("classified as endangered")
        || joined.contains("endangered by the iucn")
    {
        "Endangered"
    } else if joined.contains("listed as vulnerable")
        || joined.contains("classified as vulnerable")
        || joined.contains("vulnerable by the iucn")
    {
        "Vulnerable"
    } else if joined.contains("listed as near threatened")
        || joined.contains("classified as near threatened")
    {
        "Near Threatened"
    } else {
        "Unknown"
    }
}

fn infer_diet(text: &str) -> &'static str {
    let mut value = normalize(text);
    // Strip passive prey mentions so prey animals (deer, rabbits, squirrels) are never labeled Carnivore
    for passive in [
        "predators include",
        "natural predators",
        "primary predators",
        "main predators",
        "avoid predators",
        "escape predators",
        "preyed upon by",
        "prey for",
    ] {
        value = value.replace(passive, " ");
    }
    // Check specific diet categories before the broad herbivore/omnivore/carnivore
    // buckets — e.g. "frugivore" and "resident frugivore" never contain "herbiv".
    if value.contains("frugivor") {
        "Frugivore"
    } else if value.contains("piscivor") {
        "Piscivore"
    } else if value.contains("insectivor") {
        "Insectivore"
    } else if value.contains("filter feed")
        || value.contains("filter-feed")
        || value.contains("planktivor")
    {
        "Filter Feeder"
    } else if value.contains("detritivor") || value.contains("scaveng") {
        "Detritivore"
    } else if value.contains("herbiv")
        || value.contains("folivor")
        || value.contains("granivor")
        || value.contains("nectarivor")
    {
        "Herbivore"
    } else if value.contains("omniv") {
        "Omnivore"
    } else if value.contains("carniv")
        || value.contains("apex predator")
        || value.contains("top predator")
        || value.contains("is a predator")
        || value.contains("prey on")
        || value.contains("preys on")
    {
        "Carnivore"
    } else {
        "Unknown"
    }
}

fn infer_activity(text: &str) -> &'static str {
    let value = normalize(text);
    if value.contains("nocturn") {
        "Nocturnal"
    } else if value.contains("crepus")
        || value.contains("dawn and dusk")
        || value.contains("dusk and dawn")
    {
        "Crepuscular"
    } else if value.contains("cathemer") {
        "Cathemeral"
    } else if value.contains("diurn")
        || value.contains("active during the day")
        || value.contains("active by day")
    {
        "Diurnal"
    } else {
        "Unknown"
    }
}

fn infer_habitat(parts: &[String], gbif: &GbifSpeciesDetails) -> Vec<String> {
    let mut habitats = Vec::new();
    if let Some(habitat) = &gbif.habitat {
        habitats.push(habitat.clone());
    }
    for keyword in [
        "forest",
        "grassland",
        "savannah",
        "wetland",
        "ocean",
        "coast",
        "mountain",
        "desert",
        "tundra",
        "rainforest",
        "mangrove",
        "urban",
        "reef",
        "river",
        "lake",
        "cave",
    ] {
        if parts.iter().any(|part| normalize(part).contains(keyword)) {
            habitats.push(keyword.to_string());
        }
    }
    habitats.sort();
    habitats.dedup();
    if habitats.is_empty() {
        habitats.push("Unknown".into());
    }
    habitats
}

/// Coarse keyword-based continent/region inference from raw reference text
/// (Wikipedia extract, Wikidata description, GBIF habitat/threat fields).
/// Used only when the Groq normalization pass is unavailable or fails — a
/// best-effort fallback, not authoritative range data.
fn infer_continents(parts: &[String]) -> Vec<String> {
    let joined = normalize(&parts.join(" "));
    let checks: &[(&str, &str)] = &[
        ("north america", "North America"),
        ("south america", "South America"),
        ("central america", "South America"),
        ("africa", "Africa"),
        ("madagascar", "Africa"),
        ("sahara", "Africa"),
        ("sub-saharan", "Africa"),
        ("europe", "Europe"),
        ("scandinavia", "Europe"),
        ("mediterranean", "Europe"),
        ("united kingdom", "Europe"),
        ("britain", "Europe"),
        ("asia", "Asia"),
        ("himalaya", "Asia"),
        ("siberia", "Asia"),
        ("southeast asia", "Asia"),
        ("indian subcontinent", "Asia"),
        ("china", "Asia"),
        ("india", "Asia"),
        ("japan", "Asia"),
        ("australia", "Australia"),
        ("oceania", "Australia"),
        ("new guinea", "Australia"),
        ("new zealand", "Australia"),
        ("antarctica", "Antarctica"),
        ("antarctic", "Antarctica"),
        ("pacific ocean", "Oceans"),
        ("atlantic ocean", "Oceans"),
        ("indian ocean", "Oceans"),
        ("arctic ocean", "Oceans"),
        ("indo-pacific", "Oceans"),
        ("pelagic", "Oceans"),
        ("amazon", "South America"),
        ("brazil", "South America"),
        ("andes", "South America"),
    ];

    let mut found: Vec<String> = checks
        .iter()
        .filter(|(needle, _)| joined.contains(needle))
        .map(|(_, continent)| continent.to_string())
        .collect();
    found.sort();
    found.dedup();
    if found.is_empty() {
        found.push("Unknown".into());
    }
    found
}

/// Normalizes retired/deprecated Groq model IDs onto active supported production models.
pub fn normalize_groq_model(model: Option<&str>) -> String {
    let trimmed = model.map(str::trim).unwrap_or("");
    if trimmed.is_empty() {
        return "openai/gpt-oss-20b".to_string();
    }
    match trimmed {
        "mixtral-8x7b-32768"
        | "llama-3.2-90b-vision-preview"
        | "meta-llama/llama-4-scout-17b-16e-instruct"
        | "meta-llama/llama-4-maverick-17b-128e-instruct"
        | "moonshotai/kimi-k2-instruct"
        | "moonshotai/kimi-k2-instruct-0905"
        | "groq/compound"
        | "deepseek-r1-distill-llama-70b" => "openai/gpt-oss-120b".to_string(),
        "groq/compound-mini"
        | "gemma2-9b-it"
        | "gemma-7b-it"
        | "llama3-8b-8192"
        | "llama-3.1-8b-instant" => "openai/gpt-oss-20b".to_string(),
        "llama3-70b-8192"
        | "llama-3.1-70b-versatile"
        | "llama-3.3-70b-versatile" => "openai/gpt-oss-120b".to_string(),
        "qwen/qwen3-32b" | "qwen/qwen3.6-27b" | "qwen-qwq-32b" => "qwen/qwen3.8-27b".to_string(),
        other => other.to_string(),
    }
}

/// Applies current Groq API conventions (`max_completion_tokens` instead of deprecated `max_tokens`,
/// plus mutually-exclusive model-family reasoning parameters so JSON mode and chat responses stay clean).
pub fn apply_groq_model_params(
    body: &mut serde_json::Map<String, serde_json::Value>,
    model: &str,
    json_mode: bool,
    max_completion_tokens: u32,
) {
    body.insert("max_completion_tokens".to_string(), json!(max_completion_tokens));

    if model.starts_with("openai/gpt-oss") {
        body.insert("include_reasoning".to_string(), json!(false));
        body.insert(
            "reasoning_effort".to_string(),
            json!(if json_mode { "low" } else { "medium" }),
        );
    } else if model.starts_with("qwen/qwen3") {
        body.insert("reasoning_format".to_string(), json!("hidden"));
        body.insert(
            "reasoning_effort".to_string(),
            json!(if json_mode { "none" } else { "default" }),
        );
    }
}

/// Defensively strips any stray `<think>...</think>` blocks emitted by custom/preview reasoning models.
pub fn strip_think_tags(raw: &str) -> String {
    let mut output = raw.to_string();
    while let Some(start) = output.find("<think>") {
        if let Some(end_rel) = output[start..].find("</think>") {
            let end = start + end_rel + "</think>".len();
            output.replace_range(start..end, "");
        } else {
            break;
        }
    }
    output.trim().to_string()
}

async fn groq_enrich(
    raw: &Value,
    api_key_override: Option<&str>,
    model: Option<&str>,
) -> Option<Value> {
    dotenvy::dotenv().ok();
    // Settings-configured key (from the frontend) takes priority; .env is only
    // the fallback for users who never opened Settings.
    let api_key = api_key_override
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_owned)
        .or_else(|| env::var("GROQ_API_KEY").ok())?;
    if api_key.trim().is_empty() {
        return None;
    }

    let client = build_http_client(45).ok()?;
    // Mirrors the schema used by the manual "Enrich with AI" action (aiSpeciesService.ts)
    // so the automatic, on-open hydration reaches the same completeness — including the
    // numeric fields (lifespan/size/weight) the raw APIs rarely provide directly.
    let prompt = format!(
        "You are a world-class zoologist normalizing animal encyclopedia data. Ground short_description, \
        detailed_description, habitat, cool_facts, and conservation_status in the raw reference facts provided. \
        For diet, activity_pattern, continents, and the numeric fields, use the raw facts when present, otherwise \
        estimate from known family/order biology — never output 'Unknown' or null for a field unless truly nothing \
        can be reasonably inferred. Return ONLY a raw JSON object with exactly these keys: \
        short_description (1 sentence), detailed_description (3-5 sentences), \
        habitat (array of 2-3 specific habitat types), \
        diet (one of: Herbivore, Carnivore, Omnivore, Insectivore, Piscivore, Frugivore, Filter Feeder, Detritivore, Scavenger), \
        activity_pattern (one of: Diurnal, Nocturnal, Crepuscular, Cathemeral), \
        conservation_status (one of: Least Concern, Near Threatened, Vulnerable, Endangered, Critically Endangered, Extinct, Data Deficient), \
        continents (array of continents/oceans where found), \
        cool_facts (array of 3-5 specific facts), \
        average_lifespan_years (number, estimate from family/order averages if exact data is unavailable), \
        length_cm (number or null), height_cm (number or null), wingspan_cm (number or null, birds/bats/insects only), \
        weight_kg (number, estimate from family/order averages if exact data is unavailable). \
        Raw reference data: {}",
        raw
    );

    let selected_model = normalize_groq_model(model);
    let mut body_map = serde_json::Map::new();
    body_map.insert("model".to_string(), json!(selected_model));
    body_map.insert("temperature".to_string(), json!(0.2));
    body_map.insert("response_format".to_string(), json!({ "type": "json_object" }));
    body_map.insert(
        "messages".to_string(),
        json!([
            {"role": "system", "content": "Return only a single valid JSON object matching the requested schema. No markdown, no commentary, no code fences."},
            {"role": "user", "content": prompt}
        ]),
    );
    apply_groq_model_params(&mut body_map, &selected_model, true, 2048);
    let body = serde_json::Value::Object(body_map);

    for (attempt, delay_ms) in [0_u64, 1000, 3000].into_iter().enumerate() {
        if delay_ms > 0 {
            tokio::time::sleep(std::time::Duration::from_millis(delay_ms)).await;
        }
        let response = client
            .post("https://api.groq.com/openai/v1/chat/completions")
            .bearer_auth(&api_key)
            .json(&body)
            .send()
            .await
            .ok()?;
        if (response.status().as_u16() == 429 || response.status().is_server_error()) && attempt < 2
        {
            continue;
        }
        if !response.status().is_success() {
            return None;
        }
        let payload: GroqChatResponse = response.json().await.ok()?;
        let content = strip_think_tags(payload.choices.first()?.message.content.as_deref()?);
        return serde_json::from_str(&content).ok();
    }
    None
}

fn string_array(value: Option<&Value>) -> Vec<String> {
    value
        .and_then(Value::as_array)
        .map(|items| {
            items
                .iter()
                .filter_map(Value::as_str)
                .map(ToOwned::to_owned)
                .collect::<Vec<_>>()
        })
        .unwrap_or_default()
}

async fn hydrate_species_record(
    record: &IndexRecord,
    groq_api_key: Option<&str>,
    groq_model: Option<&str>,
) -> Result<Value> {
    let client = build_http_client(20)?;
    let gbif_details: GbifSpeciesDetails = fetch_json(
        &client,
        &format!("https://api.gbif.org/v1/species/{}", record.gbif_taxon_key),
    )
    .await
    .ok_or_else(|| anyhow!("GBIF details not found"))?;

    // Wikipedia's summary endpoint expects a page title and usually rejects
    // GBIF names containing authorship (for example, "Osborn, 1905").
    let wiki_summary =
        if let Some(summary) = fetch_wikipedia_summary(&client, &record.canonical_name).await {
            Some(summary)
        } else if let Some(common_name) = record.common_name.as_deref() {
            fetch_wikipedia_summary(&client, common_name).await
        } else {
            None
        };

    let wikidata =
        if let Some(summary) = fetch_wikidata_search(&client, &record.canonical_name).await {
            Some(summary)
        } else if let Some(common_name) = record.common_name.as_deref() {
            fetch_wikidata_search(&client, common_name).await
        } else {
            None
        };

    let inat = fetch_inaturalist_taxon(
        &client,
        &record.canonical_name,
        record.common_name.as_deref(),
    )
    .await;

    let hero_image = wiki_summary
        .as_ref()
        .and_then(|summary| {
            summary
                .originalimage
                .as_ref()
                .and_then(|image| image.source.clone())
        })
        .or_else(|| {
            wiki_summary.as_ref().and_then(|summary| {
                summary
                    .thumbnail
                    .as_ref()
                    .and_then(|image| image.source.clone())
            })
        })
        .or_else(|| {
            inat.as_ref().and_then(|taxon| {
                taxon.default_photo.as_ref().and_then(|photo| {
                    photo
                        .large_url
                        .clone()
                        .or(photo.original_url.clone())
                        .or(photo.medium_url.clone())
                })
            })
        });

    let sources = vec![
        Some("https://www.gbif.org/".to_string()),
        wiki_summary
            .as_ref()
            .and_then(|summary| summary.content_urls.as_ref())
            .and_then(|urls| urls.desktop.as_ref())
            .and_then(|desktop| desktop.page.clone()),
        Some("https://www.wikidata.org/".to_string()),
        inat.as_ref().and_then(|taxon| {
            taxon
                .id
                .map(|id| format!("https://www.inaturalist.org/taxa/{id}"))
        }),
    ]
    .into_iter()
    .flatten()
    .collect::<Vec<_>>();

    let raw_text_parts = vec![
        wiki_summary
            .as_ref()
            .and_then(|summary| summary.extract.clone()),
        wikidata
            .as_ref()
            .and_then(|payload| payload.search.first())
            .and_then(|item| item.description.clone()),
        gbif_details.habitat.clone(),
        gbif_details.threat.clone(),
    ]
    .into_iter()
    .flatten()
    .collect::<Vec<_>>();

    let raw_payload = json!({
        "gbif": gbif_details,
        "wikipedia": wiki_summary,
        "wikidata": wikidata,
        "inat": inat,
        "source_urls": sources,
    });

    let ai = groq_enrich(&raw_payload, groq_api_key, groq_model).await;
    let summary_text = ai
        .as_ref()
        .and_then(|value| value.get("short_description"))
        .and_then(Value::as_str)
        .map(ToOwned::to_owned)
        .or_else(|| {
            wiki_summary
                .as_ref()
                .and_then(|summary| summary.extract.clone())
        })
        .unwrap_or_else(|| {
            format!(
                "{} profile is still being hydrated from open biodiversity sources.",
                record.canonical_name
            )
        });

    let detail_text = ai
        .as_ref()
        .and_then(|value| value.get("detailed_description"))
        .and_then(Value::as_str)
        .map(ToOwned::to_owned)
        .or_else(|| {
            wiki_summary
                .as_ref()
                .and_then(|summary| summary.extract.clone())
        })
        .unwrap_or_else(|| summary_text.clone());

    let habitats = {
        let from_ai = string_array(ai.as_ref().and_then(|value| value.get("habitat")));
        if from_ai.is_empty() {
            infer_habitat(&raw_text_parts, &gbif_details)
        } else {
            from_ai
        }
    };

    let diet = ai
        .as_ref()
        .and_then(|value| value.get("diet"))
        .and_then(Value::as_str)
        .unwrap_or_else(|| infer_diet(&raw_text_parts.join(" ")))
        .to_string();
    let activity = ai
        .as_ref()
        .and_then(|value| value.get("activity_pattern"))
        .and_then(Value::as_str)
        .unwrap_or_else(|| infer_activity(&raw_text_parts.join(" ")))
        .to_string();
    let conservation_status = ai
        .as_ref()
        .and_then(|value| value.get("conservation_status"))
        .and_then(Value::as_str)
        .or_else(|| record.conservation_status.as_deref())
        .unwrap_or_else(|| infer_conservation_status(&raw_text_parts, &gbif_details))
        .to_string();

    let cool_facts = {
        let from_ai = string_array(ai.as_ref().and_then(|value| value.get("cool_facts")));
        if from_ai.is_empty() {
            raw_text_parts.iter().take(3).cloned().collect::<Vec<_>>()
        } else {
            from_ai
        }
    };

    let continents = {
        let from_ai = string_array(ai.as_ref().and_then(|value| value.get("continents")));
        if from_ai.is_empty() {
            infer_continents(&raw_text_parts)
        } else {
            from_ai
        }
    };

    // Always preserve verified SQLite / Wikidata / Wikipedia measurements even when AI is offline!
    let average_lifespan_years = ai
        .as_ref()
        .and_then(|value| value.get("average_lifespan_years"))
        .and_then(Value::as_f64)
        .or(record.lifespan_years);
    let length_cm = ai
        .as_ref()
        .and_then(|value| value.get("length_cm"))
        .and_then(Value::as_f64)
        .or(record.length_cm);
    let height_cm = ai
        .as_ref()
        .and_then(|value| value.get("height_cm"))
        .and_then(Value::as_f64);
    let wingspan_cm = ai
        .as_ref()
        .and_then(|value| value.get("wingspan_cm"))
        .and_then(Value::as_f64)
        .or(record.wingspan_cm);
    let weight_kg = ai
        .as_ref()
        .and_then(|value| value.get("weight_kg"))
        .and_then(Value::as_f64)
        .or(record.weight_kg);
    let top_speed_kmh = ai
        .as_ref()
        .and_then(|value| value.get("top_speed_kmh"))
        .and_then(Value::as_f64)
        .or(record.top_speed_kmh);

    Ok(json!({
        "id": make_species_id(record.gbif_taxon_key),
        "gbifTaxonKey": record.gbif_taxon_key,
        "commonName": record.common_name.clone().unwrap_or_else(|| record.canonical_name.clone()),
        "scientificName": record.scientific_name,
        "averageLifespanYears": average_lifespan_years,
        "shortDescription": summary_text,
        "detailedDescription": detail_text,
        "coolFacts": cool_facts,
        "classification": {
            "kingdom": gbif_details.kingdom.or(record.kingdom.clone()).unwrap_or_else(|| "Animalia".into()),
            "phylum": gbif_details.phylum.or(record.phylum.clone()).unwrap_or_else(|| "Unknown".into()),
            "className": gbif_details.class_name.or(record.class_name.clone()).unwrap_or_else(|| "Unknown".into()),
            "order": gbif_details.order.or(record.order_name.clone()).unwrap_or_else(|| "Unknown".into()),
            "family": gbif_details.family.or(record.family.clone()).unwrap_or_else(|| "Unknown".into()),
            "genus": gbif_details.genus.or(record.genus.clone()).unwrap_or_else(|| "Unknown".into()),
            "species": gbif_details.species.unwrap_or_else(|| record.canonical_name.clone())
        },
        "habitat": habitats,
        "diet": diet,
        "activityPattern": activity,
        "continents": continents,
        "conservationStatus": conservation_status,
        "size": {
            "lengthCm": length_cm,
            "heightCm": height_cm,
            "wingspanCm": wingspan_cm
        },
        "weightKg": weight_kg,
        "topSpeedKmh": top_speed_kmh,
        "wikidataId": record.wikidata_id,
        "isExtinct": record.is_extinct,
        "realm": record.realm,
        "depthZone": record.depth_zone,
        "geologicalEra": record.geological_era,
        "images": hero_image.clone().map(|value| vec![value]).unwrap_or_default(),
        "heroImage": hero_image,
        "has3DModel": false,
        "sourceUrls": sources,
        "lastFetchedAt": Utc::now().to_rfc3339(),
        "partial": false
    }))
}

fn save_profile(connection: &Connection, gbif_taxon_key: i64, animal: &Value) -> Result<()> {
    connection.execute(
        "
        INSERT INTO species_profiles (gbif_taxon_key, full_json, hydrated_at)
        VALUES (?1, ?2, ?3)
        ON CONFLICT(gbif_taxon_key) DO UPDATE SET
          full_json = excluded.full_json,
          hydrated_at = excluded.hydrated_at
        ",
        params![
            gbif_taxon_key,
            serde_json::to_string(animal)?,
            Utc::now().to_rfc3339()
        ],
    )?;
    Ok(())
}

fn get_index_record(connection: &Connection, gbif_taxon_key: i64) -> Result<Option<IndexRecord>> {
    connection
        .query_row(
            "
            SELECT gbif_taxon_key, scientific_name, canonical_name, common_name, aliases, inat_taxon_id, popularity_score, rank, kingdom, phylum, class_name, order_name, family, genus, habitat, diet, activity_pattern, conservation_status, continents, source, updated_at
            FROM species_index
            WHERE gbif_taxon_key = ?1
            ",
            params![gbif_taxon_key],
            row_to_record,
        )
        .optional()
        .map_err(Into::into)
}

pub async fn get_or_hydrate_profile(
    app: Option<&AppHandle>,
    id: &str,
    force_refresh: bool,
    groq_api_key: Option<&str>,
    groq_model: Option<&str>,
) -> Result<SpeciesProfilePayload> {
    let path = initialize_database(app)?;
    let connection = open_connection(&path)?;
    let gbif_taxon_key: i64 = id
        .trim_start_matches("gbif-")
        .parse()
        .with_context(|| format!("invalid species id '{id}'"))?;

    if !force_refresh {
        if let Some(cached) = open_profile_cache(&connection, gbif_taxon_key)? {
            return Ok(cached);
        }
    }

    let record = get_index_record(&connection, gbif_taxon_key)?
        .ok_or_else(|| anyhow!("species index entry {gbif_taxon_key} not found"))?;

    let animal = match hydrate_species_record(&record, groq_api_key, groq_model).await {
        Ok(animal) => animal,
        Err(_) => json!({
            "id": make_species_id(record.gbif_taxon_key),
            "gbifTaxonKey": record.gbif_taxon_key,
            "commonName": record.common_name.clone().unwrap_or_else(|| record.canonical_name.clone()),
            "scientificName": record.scientific_name,
            "averageLifespanYears": Value::Null,
            "shortDescription": "This species record is not fully hydrated yet.",
            "detailedDescription": "Biblos found the indexed species name locally, but upstream profile sources did not return a complete record yet.",
            "coolFacts": [],
            "classification": {
                "kingdom": record.kingdom.clone().unwrap_or_else(|| "Animalia".into()),
                "phylum": record.phylum.clone().unwrap_or_else(|| "Unknown".into()),
                "className": record.class_name.clone().unwrap_or_else(|| "Unknown".into()),
                "order": record.order_name.clone().unwrap_or_else(|| "Unknown".into()),
                "family": record.family.clone().unwrap_or_else(|| "Unknown".into()),
                "genus": record.genus.clone().unwrap_or_else(|| "Unknown".into()),
                "species": record.canonical_name.clone()
            },
            "habitat": ["Unknown"],
            "diet": "Unknown",
            "activityPattern": "Unknown",
            "continents": ["Unknown"],
            "conservationStatus": "Unknown",
            "size": {
                "lengthCm": Value::Null,
                "heightCm": Value::Null,
                "wingspanCm": Value::Null
            },
            "weightKg": Value::Null,
            "images": [],
            "has3DModel": false,
            "sourceUrls": ["https://www.gbif.org/"],
            "lastFetchedAt": Utc::now().to_rfc3339(),
            "partial": true
        }),
    };

    save_profile(&connection, gbif_taxon_key, &animal)?;

    Ok(SpeciesProfilePayload {
        id: make_species_id(gbif_taxon_key),
        gbif_taxon_key,
        animal: animal.clone(),
        cached: false,
        partial: animal
            .get("partial")
            .and_then(Value::as_bool)
            .unwrap_or(false),
    })
}

pub fn list_profiles_by_ids(app: Option<&AppHandle>, ids: &[String]) -> Result<Vec<Value>> {
    let path = initialize_database(app)?;
    let connection = open_connection(&path)?;
    let mut animals = Vec::new();
    for id in ids {
        let gbif_taxon_key: i64 = match id.trim_start_matches("gbif-").parse() {
            Ok(value) => value,
            Err(_) => continue,
        };
        if let Some(cached) = open_profile_cache(&connection, gbif_taxon_key)? {
            animals.push(cached.animal);
        }
    }
    Ok(animals)
}

// ── iNaturalist autocomplete ──────────────────────────────────────────────────

/// Queries the iNaturalist taxa autocomplete API, canonicalises each result
/// through the GBIF match endpoint (strict: rejects matchType=NONE), upserts
/// the resolved records into the local species index, and returns ranked hits.
///
/// This is the authoritative-first path: iNat provides common-name richness
/// and popularity signals, GBIF provides canonical taxonomy.
pub async fn search_inat_autocomplete(
    app: Option<&AppHandle>,
    query: &str,
    limit: usize,
) -> Result<InatAutocompleteResponse> {
    let trimmed = query.trim();
    if trimmed.is_empty() {
        return Ok(InatAutocompleteResponse { hits: vec![] });
    }

    let path = initialize_database(app)?;
    let connection = open_connection(&path)?;
    let client = build_http_client(20)?;

    // 1. Query iNaturalist autocomplete — ordered by observations_count descending
    let inat_url = format!(
        "https://api.inaturalist.org/v1/taxa?q={}&taxon_id=1&per_page={}&order_by=observations_count&rank=species,subspecies",
        urlencoding::encode(trimmed),
        limit.min(30)
    );

    let inat_resp = match get_with_retry(&client, &inat_url).await {
        Ok(r) if r.status().is_success() => r,
        _ => return Ok(InatAutocompleteResponse { hits: vec![] }),
    };

    let inat_data: INaturalistSearchResponse = match inat_resp.json().await {
        Ok(d) => d,
        Err(_) => return Ok(InatAutocompleteResponse { hits: vec![] }),
    };

    // Normalise observations count for popularity score
    let max_obs = inat_data
        .results
        .iter()
        .filter_map(|t| t.observations_count)
        .max()
        .unwrap_or(1)
        .max(1) as f64;

    // 2. For each iNat taxon, canonicalise via GBIF match (reject NONE matches)
    let mut hits: Vec<SpeciesSearchHit> = vec![];

    for (rank_idx, taxon) in inat_data.results.into_iter().take(limit).enumerate() {
        let scientific_name = match taxon.name.as_deref() {
            Some(s) if !s.is_empty() => s.to_owned(),
            _ => continue,
        };
        let common_name = taxon.preferred_common_name.clone();
        let inat_id = taxon.id;
        let obs_count = taxon.observations_count.unwrap_or(0);
        let popularity = (obs_count as f64 / max_obs).clamp(0.0, 1.0);

        // GBIF strict match
        let gbif_url = format!(
            "https://api.gbif.org/v1/species/match?name={}&kingdom=Animalia",
            urlencoding::encode(&scientific_name)
        );
        let gbif_resp = match get_with_retry(&client, &gbif_url).await {
            Ok(r) if r.status().is_success() => r,
            _ => continue,
        };
        let gbif_data: serde_json::Value = match gbif_resp.json().await {
            Ok(d) => d,
            Err(_) => continue,
        };

        // Reject unresolved or higher-rank matches (e.g. HIGHERRANK / usageKey=1 Animalia)
        if !is_valid_gbif_species_match(&gbif_data) {
            continue;
        }

        let gbif_taxon_key = match gbif_data.get("usageKey").and_then(|v| v.as_i64()) {
            Some(k) if k > 1 => k,
            _ => continue,
        };

        let canonical = gbif_data
            .get("canonicalName")
            .and_then(|v| v.as_str())
            .unwrap_or(&scientific_name)
            .to_owned();
        let sci_name = gbif_data
            .get("scientificName")
            .and_then(|v| v.as_str())
            .unwrap_or(&scientific_name)
            .to_owned();

        // Build aliases: include iNat common name if different from GBIF vernacular
        let mut aliases: Vec<String> = vec![];
        if let Some(ref cn) = common_name {
            aliases.push(cn.clone());
        }
        if let Some(icon) = &taxon.iconic_taxon_name {
            if !icon.is_empty() {
                aliases.push(icon.clone());
            }
        }
        aliases.dedup();

        let record = IndexRecord {
            gbif_taxon_key,
            scientific_name: sci_name.clone(),
            canonical_name: canonical.clone(),
            common_name: common_name.clone(),
            aliases: aliases.clone(),
            inat_taxon_id: inat_id,
            observations_count: taxon.observations_count.unwrap_or(0),
            popularity_score: popularity,
            rank: "SPECIES".into(),
            realm: Some("Animals".into()),
            kingdom: gbif_data
                .get("kingdom")
                .and_then(|v| v.as_str())
                .map(ToOwned::to_owned),
            phylum: gbif_data
                .get("phylum")
                .and_then(|v| v.as_str())
                .map(ToOwned::to_owned),
            class_name: gbif_data
                .get("class")
                .and_then(|v| v.as_str())
                .map(ToOwned::to_owned),
            order_name: gbif_data
                .get("order")
                .and_then(|v| v.as_str())
                .map(ToOwned::to_owned),
            family: gbif_data
                .get("family")
                .and_then(|v| v.as_str())
                .map(ToOwned::to_owned),
            genus: gbif_data
                .get("genus")
                .and_then(|v| v.as_str())
                .map(ToOwned::to_owned),
            habitat: None,
            diet: None,
            activity_pattern: None,
            conservation_status: None,
            continents: None,
            is_extinct: false,
            depth_zone: None,
            geological_era: None,
            wikidata_id: None,
            weight_kg: None,
            length_cm: None,
            wingspan_cm: None,
            lifespan_years: None,
            top_speed_kmh: None,
            summary: None,
            wikipedia_url: None,
            image_url: None,
            image_license: None,
            image_credit: None,
            image_source: None,
            image_commercial_ok: false,
            source: "iNaturalist".into(),
            updated_at: Utc::now().to_rfc3339(),
        };

        let _ = upsert_species_index(&connection, &record);

        let (score, match_reason) = score_local_hit(&record, trimmed, (limit - rank_idx) as f64);
        // Boost by popularity (up to +30 points) — only breaks ties, never outranks exact match
        let final_score = score + popularity * 30.0;

        hits.push(SpeciesSearchHit {
            id: make_species_id(gbif_taxon_key),
            gbif_taxon_key,
            scientific_name: sci_name,
            canonical_name: canonical,
            common_name: common_name.clone(),
            aliases,
            inat_taxon_id: inat_id,
            observations_count: record.observations_count,
            popularity_score: popularity,
            is_extinct: false,
            depth_zone: None,
            geological_era: None,
            wikidata_id: None,
            weight_kg: None,
            length_cm: None,
            wingspan_cm: None,
            lifespan_years: None,
            top_speed_kmh: None,
            summary: None,
            wikipedia_url: None,
            image_url: None,
            image_license: None,
            image_credit: None,
            image_source: None,
            image_commercial_ok: false,
            rank: "SPECIES".into(),
            realm: Some("Animals".into()),
            kingdom: record.kingdom,
            phylum: record.phylum,
            class_name: record.class_name,
            order_name: record.order_name,
            family: record.family,
            genus: record.genus,
            habitat: record.habitat,
            diet: record.diet,
            activity_pattern: record.activity_pattern,
            conservation_status: record.conservation_status,
            continents: record.continents,
            source: "iNaturalist".into(),
            updated_at: record.updated_at,
            score: final_score,
            match_reason,
            is_live_fallback: true,
        });
    }

    // Apply lexical deduplication (same species key)
    let hits = dedupe_search_hits(hits);
    Ok(InatAutocompleteResponse { hits })
}

// ── Natural-language query parser (Groq JSON-schema mode) ────────────────────

/// Parses a natural-language query (e.g. "small nocturnal desert animal") into
/// structured filter fields using Groq's JSON-schema structured output mode.
///
/// IMPORTANT: This function **never** invents or suggests species names.
/// Its sole purpose is to convert user intent into filter constraints that the
/// authoritative search pipeline (FTS5 + GBIF + iNat) can apply.
///
/// Returns `StructuredFilters::default()` (all None) on error or for short queries.
pub async fn parse_query_to_filters(
    query: &str,
    groq_api_key: Option<String>,
    model: Option<String>,
) -> Result<StructuredFilters> {
    let trimmed = query.trim();
    // Only activate for phrases that look like natural language (>= 3 words, no binomial)
    let word_count = trimmed.split_whitespace().count();
    if word_count < 3 || looks_like_binomial(trimmed) {
        return Ok(StructuredFilters {
            text_remainder: Some(trimmed.to_owned()),
            ..Default::default()
        });
    }

    dotenvy::dotenv().ok();
    let api_key = groq_api_key
        .filter(|k| !k.trim().is_empty())
        .or_else(|| std::env::var("GROQ_API_KEY").ok())
        .filter(|k| !k.trim().is_empty());

    let Some(api_key) = api_key else {
        return Ok(StructuredFilters {
            text_remainder: Some(trimmed.to_owned()),
            ..Default::default()
        });
    };

    let selected_model = normalize_groq_model(model.as_deref());

    let system_prompt = "You are a taxonomy filter parser. Your ONLY job is to extract filter constraints from the user query. \
        You MUST NOT suggest, invent, or name any species. Return ONLY a JSON object with these optional string keys: \
        habitat (e.g. 'Desert', 'Ocean'), diet (one of: Carnivore, Herbivore, Omnivore, Detritivore, Filter Feeder, Scavenger, Planktivore), \
        activityPattern (one of: Diurnal, Nocturnal, Crepuscular, Cathemeral), \
        conservationStatus (one of: Least Concern, Near Threatened, Vulnerable, Endangered, Critically Endangered, Extinct), \
        continent (e.g. 'Africa', 'Asia', 'Europe', 'North America', 'South America', 'Australia', 'Antarctica', 'Oceans'), \
        className (e.g. 'Mammalia', 'Aves', 'Reptilia'), \
        text_remainder (any part of the query not mapped to a filter). Omit keys you are not confident about.";

    let mut body_map = serde_json::Map::new();
    body_map.insert("model".to_string(), json!(selected_model));
    body_map.insert("temperature".to_string(), json!(0.0));
    body_map.insert("response_format".to_string(), json!({ "type": "json_object" }));
    body_map.insert(
        "messages".to_string(),
        json!([
            { "role": "system", "content": system_prompt },
            { "role": "user", "content": format!("Parse this query into filters: \"{}\"", trimmed) }
        ]),
    );
    apply_groq_model_params(&mut body_map, &selected_model, true, 512);
    let body = serde_json::Value::Object(body_map);

    let client = build_http_client(30)?;
    let resp = client
        .post("https://api.groq.com/openai/v1/chat/completions")
        .bearer_auth(&api_key)
        .json(&body)
        .send()
        .await
        .map_err(|e| anyhow!("Groq request failed: {e}"))?;

    if !resp.status().is_success() {
        return Ok(StructuredFilters {
            text_remainder: Some(trimmed.to_owned()),
            ..Default::default()
        });
    }

    let payload: GroqChatResponse = resp
        .json()
        .await
        .map_err(|e| anyhow!("Groq parse error: {e}"))?;
    let content = payload
        .choices
        .into_iter()
        .next()
        .and_then(|c| c.message.content)
        .map(|s| strip_think_tags(&s))
        .unwrap_or_default();

    let data: serde_json::Value = serde_json::from_str(&content).unwrap_or_default();

    fn opt_str(v: &serde_json::Value, key: &str) -> Option<String> {
        v.get(key)
            .and_then(|x| x.as_str())
            .filter(|s| !s.is_empty())
            .map(ToOwned::to_owned)
    }

    Ok(StructuredFilters {
        habitat: opt_str(&data, "habitat"),
        diet: opt_str(&data, "diet"),
        activity_pattern: opt_str(&data, "activityPattern"),
        conservation_status: opt_str(&data, "conservationStatus"),
        continent: opt_str(&data, "continent"),
        class_name: opt_str(&data, "className"),
        text_remainder: opt_str(&data, "text_remainder").or_else(|| Some(trimmed.to_owned())),
    })
}


#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn temp_db_path(label: &str) -> PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        std::env::temp_dir().join(format!(
            "biblos_test_{label}_{}_{nanos}.sqlite3",
            std::process::id()
        ))
    }

    #[test]
    fn normalize_and_fts_query_strip_punctuation_and_diacritics() {
        assert_eq!(normalize("  Panthera   leo (Linnaeus, 1758)! "), "panthera leo linnaeus 1758");
        assert_eq!(fts_query("African-Lion!"), "african* lion*");
        assert_eq!(fts_query("   "), "");
    }

    #[test]
    fn looks_like_binomial_distinguishes_species_names_from_nl_sentences() {
        assert!(looks_like_binomial("Panthera leo"));
        assert!(looks_like_binomial("Tyrannosaurus rex"));
        assert!(looks_like_binomial("Canis lupus-familiaris"));
        // Capitalized 3+ word NL sentences must NOT be treated as binomials
        assert!(!looks_like_binomial("Small nocturnal desert mammal"));
        assert!(!looks_like_binomial("Endangered marine apex predator"));
        assert!(!looks_like_binomial("african lion"));
        assert!(!looks_like_binomial("Lion"));
        assert!(!looks_like_binomial("African Lion"));
    }

    #[test]
    fn gbif_species_match_validator_rejects_higherrank_and_none() {
        let bogus_higherrank = json!({
            "usageKey": 1,
            "scientificName": "Animalia",
            "canonicalName": "Animalia",
            "rank": "KINGDOM",
            "matchType": "HIGHERRANK",
            "kingdom": "Animalia"
        });
        assert!(!is_valid_gbif_species_match(&bogus_higherrank));

        let genus_fallback = json!({
            "usageKey": 3242735,
            "scientificName": "Astur Lacepède, 1799",
            "canonicalName": "Astur",
            "rank": "GENUS",
            "matchType": "HIGHERRANK",
            "kingdom": "Animalia"
        });
        assert!(!is_valid_gbif_species_match(&genus_fallback));

        let none_match = json!({ "matchType": "NONE" });
        assert!(!is_valid_gbif_species_match(&none_match));

        let plant_match = json!({
            "usageKey": 2878688,
            "canonicalName": "Quercus robur",
            "rank": "SPECIES",
            "matchType": "EXACT",
            "kingdom": "Plantae"
        });
        assert!(!is_valid_gbif_species_match(&plant_match));

        let valid_lion = json!({
            "usageKey": 5219404,
            "scientificName": "Panthera leo (Linnaeus, 1758)",
            "canonicalName": "Panthera leo",
            "rank": "SPECIES",
            "matchType": "EXACT",
            "kingdom": "Animalia"
        });
        assert!(is_valid_gbif_species_match(&valid_lion));
    }

    #[test]
    fn gbif_search_and_details_schema_deserialization_uses_key_and_nubkey() {
        // Real GBIF /v1/species/search returns `key` and `nubKey` (not `taxonKey`)
        let search_json = json!({
            "offset": 0,
            "limit": 3,
            "endOfRecords": false,
            "results": [
                {
                    "key": 5219404,
                    "nubKey": 5219404,
                    "kingdom": "Animalia",
                    "phylum": "Chordata",
                    "class": "Mammalia",
                    "order": "Carnivora",
                    "family": "Felidae",
                    "genus": "Panthera",
                    "scientificName": "Panthera leo (Linnaeus, 1758)",
                    "canonicalName": "Panthera leo",
                    "rank": "SPECIES",
                    "vernacularNames": [
                        { "vernacularName": "Lion", "language": "eng" },
                        { "vernacularName": "African Lion", "language": "eng" }
                    ]
                },
                {
                    "key": 2435099,
                    "nubKey": 2435099,
                    "kingdom": "Animalia",
                    "scientificName": "Panthera Oken, 1816",
                    "canonicalName": "Panthera",
                    "rank": "GENUS"
                }
            ]
        });

        let payload: GbifSearchResponse = serde_json::from_value(search_json).unwrap();
        assert_eq!(payload.results.len(), 2);
        assert_eq!(resolve_gbif_item_key(&payload.results[0]), Some(5219404));

        let path = temp_db_path("ingest");
        let conn = open_connection(&path).unwrap();
        let records = ingest_gbif_results(&conn, payload).unwrap();
        // Species ingested; GENUS filtered out
        assert_eq!(records.len(), 1);
        assert_eq!(records[0].gbif_taxon_key, 5219404);
        assert_eq!(records[0].common_name.as_deref(), Some("Lion"));
        assert!(records[0].aliases.contains(&"African Lion".to_string()));
        drop(conn);
        let _ = fs::remove_file(&path);

        // Real GBIF /v1/species/{key} returns `key`, not `taxonKey`
        let details_json = json!({
            "key": 5219404,
            "scientificName": "Panthera leo (Linnaeus, 1758)",
            "canonicalName": "Panthera leo",
            "rank": "SPECIES",
            "kingdom": "Animalia",
            "phylum": "Chordata",
            "class": "Mammalia",
            "order": "Carnivora",
            "family": "Felidae",
            "genus": "Panthera",
            "species": "Panthera leo"
        });
        let details: GbifSpeciesDetails = serde_json::from_value(details_json).unwrap();
        assert_eq!(details.taxon_key, Some(5219404));
        assert_eq!(details.class_name.as_deref(), Some("Mammalia"));
    }

    #[test]
    fn ecology_and_taxonomy_inference_helpers_handle_known_cases() {
        assert_eq!(infer_diet("A nocturnal frugivore of rainforest canopies"), "Frugivore");
        assert_eq!(infer_diet("Primarily piscivorous diving bird"), "Piscivore");
        assert_eq!(infer_diet("Filter feeding marine giant"), "Filter Feeder");
        assert_eq!(infer_diet("Apex predator that preys on ungulates"), "Carnivore");
        assert_eq!(infer_activity("Most active at dawn and dusk"), "Crepuscular");
        assert_eq!(infer_activity("Strictly nocturnal hunter"), "Nocturnal");

        let continents = infer_continents(&["Native to sub-Saharan Africa and Madagascar".into()]);
        assert_eq!(continents, vec!["Africa".to_string()]);

        let extinct_gbif = GbifSpeciesDetails {
            taxon_key: Some(3708911),
            scientific_name: Some("Tyrannosaurus rex".into()),
            canonical_name: Some("Tyrannosaurus rex".into()),
            vernacular_name: None,
            rank: Some("SPECIES".into()),
            kingdom: Some("Animalia".into()),
            phylum: Some("Chordata".into()),
            class_name: Some("Reptilia".into()),
            order: Some("Saurischia".into()),
            family: Some("Tyrannosauridae".into()),
            genus: Some("Tyrannosaurus".into()),
            species: Some("Tyrannosaurus rex".into()),
            habitat: None,
            threat: None,
            native: None,
            extinct: Some(true),
        };
        assert_eq!(infer_conservation_status(&[], &extinct_gbif), "Extinct");

        let synapsid = FossilSeed {
            name: "Dimetrodon grandis".into(),
            common: None,
            clade: None,
            group: Some("Synapsida".into()),
            phylum: Some("Chordata".into()),
            class_name: Some("Reptilia".into()),
            order: Some("Cotylosauria".into()),
            family: Some("Sphenacodontidae".into()),
        };
        assert_eq!(
            synapsid_overrides(&synapsid),
            (Some("Synapsida".into()), Some("Sphenacodontia".into()))
        );
    }

    #[test]
    fn sqlite_fts_self_heals_missing_rows_and_supports_search_and_delete() {
        let path = temp_db_path("fts_heal");
        {
            let conn = open_connection(&path).unwrap();
            let record = IndexRecord {
                gbif_taxon_key: 5219404,
                scientific_name: "Panthera leo (Linnaeus, 1758)".into(),
                canonical_name: "Panthera leo".into(),
                common_name: Some("African Lion".into()),
                aliases: vec!["King of Beasts".into()],
                inat_taxon_id: Some(41964),
                observations_count: 15000,
                popularity_score: 0.95,
                rank: "SPECIES".into(),
                realm: Some("Animals".into()),
                kingdom: Some("Animalia".into()),
                phylum: Some("Chordata".into()),
                class_name: Some("Mammalia".into()),
                order_name: Some("Carnivora".into()),
                family: Some("Felidae".into()),
                genus: Some("Panthera".into()),
                habitat: Some("Savannah".into()),
                diet: Some("Carnivore".into()),
                activity_pattern: Some("Cathemeral".into()),
                conservation_status: Some("Vulnerable".into()),
                continents: Some("Africa".into()),
                is_extinct: false,
                depth_zone: None,
                geological_era: None,
                wikidata_id: Some("Q140".into()),
                weight_kg: Some(188.0),
                length_cm: Some(250.0),
                wingspan_cm: None,
                lifespan_years: Some(14.0),
                top_speed_kmh: Some(80.0),
                summary: Some("Large social felid of African savannahs.".into()),
                wikipedia_url: Some("https://en.wikipedia.org/wiki/Lion".into()),
                image_url: Some("https://example.org/lion_medium.jpg".into()),
                image_license: Some("CC BY 4.0".into()),
                image_credit: Some("Test Photographer".into()),
                image_source: Some("iNaturalist".into()),
                image_commercial_ok: true,
                source: "GBIF".into(),
                updated_at: Utc::now().to_rfc3339(),
            };
            upsert_species_index(&conn, &record).unwrap();

            // Simulate out-of-sync FTS index (as observed in legacy seeded databases)
            conn.execute("DELETE FROM species_index_fts", []).unwrap();
            let fts_before: i64 = conn
                .query_row("SELECT COUNT(*) FROM species_index_fts", [], |r| r.get(0))
                .unwrap();
            assert_eq!(fts_before, 0);
        }

        // Re-opening connection should automatically heal FTS5 entries
        let conn = open_connection(&path).unwrap();
        let fts_after: i64 = conn
            .query_row("SELECT COUNT(*) FROM species_index_fts", [], |r| r.get(0))
            .unwrap();
        assert_eq!(fts_after, 1);

        let (hits, total) = local_fts_search(&conn, "African Lion", 10, 0, None).unwrap();
        assert_eq!(total, 1);
        assert_eq!(hits[0].id, "gbif-5219404");
        assert_eq!(hits[0].match_reason, "exact_common");
        assert_eq!(hits[0].image_url.as_deref(), Some("https://example.org/lion_medium.jpg"));

        // Alias search works via FTS5
        let (alias_hits, _) = local_fts_search(&conn, "King of Beasts", 10, 0, None).unwrap();
        assert_eq!(alias_hits.len(), 1);
        assert_eq!(alias_hits[0].match_reason, "exact_alias");

        // Profile save + cache read
        let profile = json!({
            "id": "gbif-5219404",
            "commonName": "African Lion",
            "partial": false
        });
        save_profile(&conn, 5219404, &profile).unwrap();
        let cached = open_profile_cache(&conn, 5219404).unwrap().unwrap();
        assert!(cached.cached);
        assert!(!cached.partial);
        assert_eq!(cached.id, "gbif-5219404");

        drop(conn);
        let _ = fs::remove_file(&path);
    }

    #[test]
    fn search_ranking_prioritizes_head_noun_and_popularity_over_obscure_prefixes() {
        let path = temp_db_path("ranking");
        let conn = open_connection(&path).unwrap();

        let make_rec = |key: i64, canonical: &str, common: &str, aliases: Vec<&str>, class_name: &str, pop: f64| IndexRecord {
            gbif_taxon_key: key,
            scientific_name: canonical.into(),
            canonical_name: canonical.into(),
            common_name: Some(common.into()),
            aliases: aliases.into_iter().map(String::from).collect(),
            inat_taxon_id: None,
            observations_count: (pop * 100_000.0) as i64,
            popularity_score: pop,
            rank: "SPECIES".into(),
            realm: Some("Animals".into()),
            kingdom: Some("Animalia".into()),
            phylum: Some("Chordata".into()),
            class_name: Some(class_name.into()),
            order_name: None,
            family: None,
            genus: Some(canonical.split_whitespace().next().unwrap_or("").into()),
            habitat: Some("Ocean".into()),
            diet: Some("Carnivore".into()),
            activity_pattern: Some("Diurnal".into()),
            conservation_status: Some("Least Concern".into()),
            continents: Some("Oceans".into()),
            is_extinct: false,
            depth_zone: None,
            geological_era: None,
            wikidata_id: None,
            weight_kg: None,
            length_cm: None,
            wingspan_cm: None,
            lifespan_years: None,
            top_speed_kmh: None,
            summary: None,
            wikipedia_url: None,
            image_url: None,
            image_license: None,
            image_credit: None,
            image_source: None,
            image_commercial_ok: false,
            source: "iNaturalist+GBIF".into(),
            updated_at: Utc::now().to_rfc3339(),
        };

        upsert_species_index(&conn, &make_rec(101, "Aipysurus pooleorum", "Shark Bay Seasnake", vec![], "Reptilia", 0.10)).unwrap();
        upsert_species_index(&conn, &make_rec(102, "Carcharodon carcharias", "Great White Shark", vec!["Shark"], "Elasmobranchii", 0.85)).unwrap();
        upsert_species_index(&conn, &make_rec(103, "Chimaera monstrosa", "Rabbit Fish", vec!["Cat Fish"], "Holocephali", 0.15)).unwrap();
        upsert_species_index(&conn, &make_rec(104, "Felis catus", "Domestic Cat", vec!["Cat"], "Mammalia", 0.92)).unwrap();
        upsert_species_index(&conn, &make_rec(105, "Canis lupus", "Grey Wolf", vec!["Wolf"], "Mammalia", 0.90)).unwrap();
        upsert_species_index(&conn, &make_rec(106, "Anarhichas lupus", "Atlantic Wolffish", vec![], "Actinopterygii", 0.20)).unwrap();

        let (shark_hits, _) = local_fts_search(&conn, "shark", 10, 0, None).unwrap();
        assert_eq!(shark_hits[0].canonical_name, "Carcharodon carcharias");

        let (cat_hits, _) = local_fts_search(&conn, "cat", 10, 0, None).unwrap();
        assert_eq!(cat_hits[0].canonical_name, "Felis catus");

        let (wolf_hits, _) = local_fts_search(&conn, "wolf", 10, 0, None).unwrap();
        assert_eq!(wolf_hits[0].canonical_name, "Canis lupus");

        // Server-side filter test
        let filter = SearchFilters {
            class_name: Some("Mammalia".into()),
            ..Default::default()
        };
        let (mammal_hits, mammal_total) = local_fts_search(&conn, "", 10, 0, Some(&filter)).unwrap();
        assert_eq!(mammal_total, 2);
        assert!(mammal_hits.iter().all(|h| h.class_name.as_deref() == Some("Mammalia")));

        drop(conn);
        let _ = fs::remove_file(&path);
    }

    #[test]
    fn era_filter_finds_every_stage_of_a_period() {
        let seed_path = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("biblos.sqlite3");
        if !seed_path.exists() {
            return;
        }
        let conn = open_connection(&seed_path).unwrap();
        let jurassic = SearchFilters {
            extinct_only: Some(true),
            era_tokens: Some(vec!["jurassic".into()]),
            ..Default::default()
        };

        let (hits, total) = local_fts_search(&conn, "", 200, 0, Some(&jurassic)).unwrap();

        assert!(total > 0);
        assert!(hits.iter().all(|hit| hit.geological_era.as_deref().is_some_and(|era| era.contains("Jurassic"))));
        assert!(hits.iter().any(|hit| hit.geological_era.as_deref() == Some("Late Jurassic")));
    }

    #[test]
    fn period_fossils_merge_once_into_an_existing_catalogue() {
        let path = temp_db_path("periodFossils");
        let conn = open_connection(&path).unwrap();
        let count = |sql: &str| conn.query_row(sql, [], |row| row.get::<_, i64>(0)).unwrap();

        merge_period_fossils(&conn).unwrap();
        let first = count("SELECT COUNT(*) FROM species_index");
        merge_period_fossils(&conn).unwrap();

        assert_eq!(count("SELECT COUNT(*) FROM species_index"), first);
        assert_eq!(count("SELECT COUNT(*) FROM species_index_fts"), first);
        for period in ["Cambrian", "Ordovician", "Silurian", "Carboniferous"] {
            assert!(count(&format!("SELECT COUNT(*) FROM species_index WHERE geological_era = '{period}'")) > 0);
        }
        drop(conn);
        let _ = fs::remove_file(&path);
    }

    #[test]
    fn rebuilt_catalog_search_smoke_test() {
        let seed_path = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("biblos.sqlite3");
        if !seed_path.exists() {
            return;
        }
        let conn = open_connection(&seed_path).unwrap();

        let animals_filter = SearchFilters {
            realm: Some("Animals".into()),
            ..Default::default()
        };

        for (query, expected_top) in [
            ("shark", "Shark"),
            ("cat", "Domestic Cat"),
            ("wolf", "Grey Wolf"),
            ("lion", "Lion"),
            ("orca", "Orca"),
            ("tyrannosaurus", "Tyrannosaurus Rex"),
            ("dinosaur", "Tyrannosaurus Rex"),
            ("crocodil", "Crocodile"),
            ("bear", "Bear"),
            ("elefant", "Elephant"),
            ("pengin", "Penguin"),
            ("dolfin", "Dolphin"),
            ("tyranosaurus", "Tyrannosaurus"),
        ] {
            let start = std::time::Instant::now();
            let (hits, total) = local_fts_search(&conn, query, 8, 0, Some(&animals_filter)).unwrap();
            let elapsed_ms = start.elapsed().as_secs_f64() * 1000.0;
            let top5: Vec<String> = hits
                .iter()
                .take(5)
                .map(|h| {
                    format!(
                        "{} ({}) [{:.0}]",
                        h.common_name.as_deref().unwrap_or(&h.canonical_name),
                        h.canonical_name,
                        h.score
                    )
                })
                .collect();
            println!("[smoke:Animals] '{query}' ({total} hits in {elapsed_ms:.2}ms): {top5:?}");
            assert!(!hits.is_empty(), "Expected hits for '{query}'");
            let first_label = hits[0]
                .common_name
                .as_deref()
                .unwrap_or(&hits[0].canonical_name);
            assert!(
                first_label.to_lowercase().contains(&expected_top.to_lowercase()),
                "Expected top hit for '{query}' to contain '{expected_top}', got '{first_label}'"
            );
        }

        // Verify multi-realm updates (Plants, Fungi, Deep Sea, Microcosmos)
        let realm_checks: Vec<(SearchFilters, &str, &str)> = vec![
            (SearchFilters { realm: Some("Plants".into()), ..Default::default() }, "venus flytrap", "Venus Flytrap"),
            (SearchFilters { realm: Some("Plants".into()), ..Default::default() }, "sequoia", "Sequoia"),
            (SearchFilters { realm: Some("Fungi".into()), ..Default::default() }, "chanterelle", "Chanterelle"),
            (SearchFilters { realm: Some("Fungi".into()), ..Default::default() }, "fly agaric", "Fly Agaric"),
            (SearchFilters { deep_sea_only: Some(true), ..Default::default() }, "squid", "Giant Squid"),
            (SearchFilters { realm: Some("Microcosmos".into()), ..Default::default() }, "tardigrade", "Water Bear"),
        ];
        for (flt, q, expected) in realm_checks {
            let (hits, total) = local_fts_search(&conn, q, 5, 0, Some(&flt)).unwrap();
            assert!(!hits.is_empty(), "Expected multi-realm hits for '{q}'");
            let first = hits[0].common_name.as_deref().unwrap_or(&hits[0].canonical_name);
            println!("[smoke:Realm] '{q}' ({total} hits) -> #1: {first} ({})", hits[0].canonical_name);
            assert!(
                first.to_lowercase().contains(&expected.to_lowercase()),
                "Expected top hit for '{q}' to contain '{expected}', got '{first}'"
            );
        }
    }

    #[test]
    fn country_priority_ranks_country_species_first_with_word_boundaries() {
        assert!(contains_word_boundary("native to niger and mali", "niger"));
        assert!(!contains_word_boundary("native to nigeria and ghana", "niger"));
        assert!(!contains_word_boundary("found across romania", "oman"));
        assert!(contains_word_boundary("endemic to oman", "oman"));

        let path = temp_db_path("country_priority");
        let conn = open_connection(&path).unwrap();

        let make_rec = |key: i64, name: &str, pop: f64, continents: &str, summary: &str| {
            IndexRecord {
                gbif_taxon_key: key,
                scientific_name: name.into(),
                canonical_name: name.into(),
                common_name: Some(name.into()),
                aliases: vec![],
                inat_taxon_id: None,
                observations_count: 100,
                popularity_score: pop,
                rank: "SPECIES".into(),
                realm: Some("Animals".into()),
                kingdom: Some("Animalia".into()),
                phylum: Some("Chordata".into()),
                class_name: Some("Mammalia".into()),
                order_name: Some("Carnivora".into()),
                family: Some("Testidae".into()),
                genus: Some("Testus".into()),
                habitat: Some("Desert".into()),
                diet: Some("Omnivore".into()),
                activity_pattern: Some("Nocturnal".into()),
                conservation_status: Some("Least Concern".into()),
                continents: Some(continents.into()),
                is_extinct: false,
                depth_zone: None,
                geological_era: None,
                wikidata_id: None,
                weight_kg: None,
                length_cm: None,
                wingspan_cm: None,
                lifespan_years: None,
                top_speed_kmh: None,
                summary: Some(summary.into()),
                wikipedia_url: None,
                image_url: None,
                image_license: None,
                image_credit: None,
                image_source: None,
                image_commercial_ok: false,
                source: "test".into(),
                updated_at: Utc::now().to_rfc3339(),
            }
        };

        // High-popularity general African species
        upsert_species_index(
            &conn,
            &make_rec(1, "African Lion", 0.99, "Africa", "Iconic savannah felid of sub-Saharan Africa."),
        )
        .unwrap();
        // Lower-popularity Algerian species
        upsert_species_index(
            &conn,
            &make_rec(2, "North African Hedgehog", 0.30, "Africa", "Native to Morocco, Algeria, and Tunisia."),
        )
        .unwrap();
        // Species with Algerian in common name even if continent column missed Africa
        upsert_species_index(
            &conn,
            &make_rec(3, "Algerian Mouse", 0.45, "Europe", "Western Mediterranean mouse."),
        )
        .unwrap();
        conn.execute(
            "UPDATE species_index SET summary = 'Iconic savannah felid of sub-Saharan Africa.' WHERE gbif_taxon_key = 1",
            [],
        )
        .unwrap();
        conn.execute(
            "UPDATE species_index SET summary = 'Native to Morocco, Algeria, and Tunisia.' WHERE gbif_taxon_key = 2",
            [],
        )
        .unwrap();
        conn.execute(
            "UPDATE species_index SET summary = 'Western Mediterranean mouse.' WHERE gbif_taxon_key = 3",
            [],
        )
        .unwrap();

        let filters = SearchFilters {
            continent: Some("Africa".into()),
            country: Some("Algeria".into()),
            ..Default::default()
        };
        let (hits, total) = local_fts_search(&conn, "", 10, 0, Some(&filters)).unwrap();
        assert_eq!(total, 3);
        assert_eq!(hits.len(), 3);
        // Country-matched species must come first (ordered by popularity among themselves)
        assert_eq!(hits[0].id, "gbif-3");
        assert_eq!(hits[0].match_reason, "country");
        assert_eq!(hits[1].id, "gbif-2");
        assert_eq!(hits[1].match_reason, "country");
        // General Africa species follows
        assert_eq!(hits[2].id, "gbif-1");
        assert_eq!(hits[2].match_reason, "browse");

        let _ = fs::remove_file(&path);
    }
}
