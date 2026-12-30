import { invoke } from "@tauri-apps/api/core";
import { animals } from "../data/animals";
import { ecosystems } from "../data/ecosystems";
import { flattenTree, treeOfLife } from "../data/treeOfLife";
import { DEFAULT_GROQ_MODEL, normalizeGroqModel } from "../data/groqModels";
import type { Animal } from "../types/animal";
import { getSpeciesMedia } from "./speciesMedia";
import { getHabitatAssetUrl } from "./assetPackLoader";
import { getSettings } from "./cache";
import { fetchWithRetry } from "./httpClient";

export type NaturalistContextHit = {
  id: string;
  title: string;
  kind: "species" | "biome" | "taxonomy";
  score: number;
  excerpt: string;
  payload: string;
};

export type NaturalistOfflineReason = "no-api-key" | "offline-runtime" | "provider-error";

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

function classifyFallbackReason(err: unknown): NaturalistOfflineReason {
  const msg = (err instanceof Error ? err.message : String(err ?? "")).toLowerCase();
  if (
    msg.includes("no groq api key") ||
    msg.includes("invalid_api_key") ||
    msg.includes("invalid api key") ||
    msg.includes("401")
  ) {
    return "no-api-key";
  }
  if (msg.includes("__tauri") || msg.includes("invoke") || msg.includes("not running in tauri")) {
    return "offline-runtime";
  }
  return "provider-error";
}

function summarizeProviderError(err: unknown): string {
  const raw = (err instanceof Error ? err.message : String(err ?? "")).trim();
  if (!raw) return "";
  // Never leak any token-like substring
  const scrubbed = raw.replace(/gsk_[a-zA-Z0-9_-]+/g, "[redacted]");
  const jsonMsgMatch = scrubbed.match(/"message"\s*:\s*"([^"]+)"/);
  if (jsonMsgMatch?.[1]) {
    const statusMatch = scrubbed.match(/status\s+(\d{3})/i);
    return statusMatch ? `HTTP ${statusMatch[1]}: ${jsonMsgMatch[1]}` : jsonMsgMatch[1];
  }
  return scrubbed.length > 160 ? `${scrubbed.slice(0, 157)}...` : scrubbed;
}

/**
 * Builds a structured Markdown field-guide response directly from the local Biblos
 * retrieval corpus whenever Groq AI is unconfigured, offline, or unavailable.
 */
export function buildOfflineNaturalistResponse(
  question: string,
  contextHits: NaturalistContextHit[],
  reason: NaturalistOfflineReason = "no-api-key",
  errorDetail?: string,
): string {
  const detailSuffix = errorDetail ? ` *(${errorDetail})*` : "";
  const notice =
    reason === "no-api-key"
      ? `> **Local Naturalist Mode (Groq Key Missing or Rejected):** Showing a grounded synthesis directly from Biblos's local species, biome, and taxonomy records. Check your Groq API key in [Settings](/settings) or \`.env\` for full conversational AI answers.${detailSuffix}`
      : reason === "offline-runtime"
      ? "> **Local Naturalist Mode (Offline / Browser Preview):** Desktop AI commands require the Tauri runtime and a Groq API key. Showing matching records directly from the local Biblos directory."
      : `> **Local Naturalist Mode (Provider Unavailable):** Could not reach Groq right now, so here is a synthesis from Biblos's local biodiversity records.${detailSuffix}`;

  if (contextHits.length === 0) {
    const fallbackFollowups = [
      "Tell me about the African Lion.",
      "Which endangered species live in wetlands or rainforests?",
      "Explain where Reptilia sits in the Tree of Life.",
    ];
    return [
      `# Local Naturalist Summary`,
      "",
      notice,
      "",
      `No direct match was found in the bundled local corpus for **"${question.trim()}"**.`,
      "",
      "Try searching by a common or scientific name in the [Species](/species) directory, or ask about a featured animal, biome, or taxonomic group.",
      "",
      "[FOLLOWUP]",
      ...fallbackFollowups.map((item, index) => `${index + 1}. ${item}`),
    ].join("\n");
  }

  const topScore = contextHits[0]?.score ?? 0;
  const focusedHits =
    topScore >= 30
      ? contextHits.filter((hit, idx) => idx === 0 || hit.score >= topScore * 0.65).slice(0, 2)
      : contextHits.slice(0, 3);

  const sections = focusedHits.map((hit) => {
    const rawLines = hit.payload.split("\n");
    let firstImage = "";
    let internalLink = "";
    const bullets: string[] = [];

    for (const line of rawLines) {
      if (line.startsWith("Image:")) {
        if (!firstImage) firstImage = line.slice("Image:".length).trim();
        continue;
      }
      if (line.startsWith("Images:")) {
        if (!firstImage) {
          firstImage = line
            .slice("Images:".length)
            .split(",")
            .map((s) => s.trim())
            .find(Boolean) ?? "";
        }
        continue;
      }
      if (line.startsWith("Biblos Link:")) {
        internalLink = line.slice("Biblos Link:".length).trim();
        continue;
      }
      if (line.startsWith("Source: Wikipedia (") && line.endsWith(")")) {
        const url = line.slice("Source: Wikipedia (".length, -1).trim();
        if (url) {
          bullets.push(`- **Source:** [Wikipedia — ${hit.title}](${url})`);
          continue;
        }
      }
      if (bullets.length < 8) {
        bullets.push(`- ${line}`);
      }
    }

    const heading = internalLink
      ? `## [${hit.title}](${internalLink}) (\`${hit.kind}\`)`
      : `## ${hit.title} (\`${hit.kind}\`)`;

    return [
      heading,
      ...(firstImage ? ["", `![${hit.title}](${firstImage})`] : []),
      "",
      ...bullets,
    ].join("\n");
  });

  const primaryTitle = contextHits[0].title;
  const secondTitle = contextHits[1]?.title;
  const followups = [
    `What habitats and conservation threats affect ${primaryTitle}?`,
    secondTitle
      ? `How do ${primaryTitle} and ${secondTitle} compare ecologically?`
      : `Where does ${primaryTitle} sit in the Tree of Life?`,
    "Which endangered species in Biblos share a similar ecosystem?",
  ];

  return [
    `# Local Naturalist Guide`,
    "",
    notice,
    "",
    sections.join("\n\n---\n\n"),
    "",
    "[FOLLOWUP]",
    ...followups.map((item, index) => `${index + 1}. ${item}`),
  ].join("\n");
}

type NaturalistMessage = {
  role: "user" | "assistant";
  content: string;
};

function normalize(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenSet(value: string) {
  return new Set(normalize(value).split(" ").filter(Boolean));
}

export type ChatSettings = {
  model: string;
  useLocal: boolean;
  useCached: boolean;
  useWebSearch: boolean;
  useImages: boolean;
  fontSize: "sm" | "base" | "lg" | "xl";
};

function currentChatModel(model: string | undefined) {
  return normalizeGroqModel(model);
}

export function getChatSettings(): ChatSettings {
  if (typeof window === "undefined" || typeof window.localStorage === "undefined") {
    return {
      model: DEFAULT_GROQ_MODEL,
      useLocal: true,
      useCached: true,
      useWebSearch: true,
      useImages: true,
      fontSize: "base",
    };
  }
  try {
    const raw = window.localStorage.getItem("biblos.chat-settings");
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        model: currentChatModel(parsed.model),
        useLocal: parsed.useLocal ?? true,
        useCached: parsed.useCached ?? true,
        useWebSearch: parsed.useWebSearch ?? true,
        useImages: parsed.useImages ?? true,
        fontSize: parsed.fontSize ?? "base",
      };
    }
  } catch {
    // ignore
  }
  return {
    model: DEFAULT_GROQ_MODEL,
    useLocal: true,
    useCached: true,
    useWebSearch: true,
    useImages: true,
    fontSize: "base",
  };
}

function getDynamicCorpus(settings: ChatSettings): NaturalistContextHit[] {
  const cachedAnimalsMap = new Map<string, Animal>();
  if (settings.useCached && typeof window !== "undefined" && typeof window.localStorage !== "undefined") {
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith("biblos.species.")) {
        try {
          const cached = JSON.parse(window.localStorage.getItem(key) || "") as Animal;
          if (cached && cached.id) {
            cachedAnimalsMap.set(cached.id, cached);
          }
        } catch {
          // ignore
        }
      }
    }
  }

  // Combine base animals with cached animals (cached version overrides static)
  const allAnimals = settings.useLocal ? [...animals] : [];
  const combinedAnimals = allAnimals.map(a => cachedAnimalsMap.get(a.id) ?? a);
  const staticIds = new Set(allAnimals.map(a => a.id));
  
  if (settings.useCached) {
    for (const [id, cached] of cachedAnimalsMap.entries()) {
      if (!staticIds.has(id)) {
        combinedAnimals.push(cached);
      }
    }
  }

  return [
    ...combinedAnimals.map((animal) => {
      const animalImages = [
        ...(animal.heroImage ? [animal.heroImage] : []),
        ...(animal.images ?? []),
      ].filter((url, idx, arr) => Boolean(url) && arr.indexOf(url) === idx);
      return {
        id: animal.id,
        title: animal.commonName,
        kind: "species" as const,
        score: 0,
        excerpt: `${animal.commonName} (${animal.scientificName}) • ${animal.conservationStatus} • ${animal.habitat.join(", ")}`,
        payload: [
          `Species: ${animal.commonName} (${animal.scientificName})`,
          `Biblos Link: /species/${animal.id}`,
          `Taxonomy: ${animal.classification.kingdom} > ${animal.classification.phylum} > ${animal.classification.className} > ${animal.classification.order} > ${animal.classification.family} > ${animal.classification.genus} > ${animal.classification.species}`,
          `Summary: ${animal.shortDescription}`,
          `Detail: ${animal.detailedDescription}`,
          `Habitats: ${animal.habitat.join(", ")}`,
          `Diet: ${animal.diet}`,
          `Activity: ${animal.activityPattern}`,
          `Continents: ${animal.continents.join(", ")}`,
          `Conservation: ${animal.conservationStatus}`,
          `Facts: ${animal.coolFacts.join(" ")}`,
          settings.useImages && animalImages.length > 0
            ? `Images: ${animalImages.slice(0, 3).join(", ")}`
            : "",
        ].filter(Boolean).join("\n"),
      };
    }),
    ...ecosystems.map((ecosystem) => ({
      id: ecosystem.id,
      title: ecosystem.title,
      kind: "biome" as const,
      score: 0,
      excerpt: `${ecosystem.title} • ${ecosystem.climate} • ${ecosystem.region}`,
      payload: [
        `Biome: ${ecosystem.title}`,
        `Biblos Link: /ecosystems/${ecosystem.id}`,
        `Subtitle: ${ecosystem.subtitle}`,
        `Climate: ${ecosystem.climate}`,
        `Region: ${ecosystem.region}`,
        `Description: ${ecosystem.description}`,
        `Highlights: ${ecosystem.highlights.join(", ")}`,
        `Field notes: ${ecosystem.fieldNotes.join(" ")}`,
        `Habitat keys: ${ecosystem.habitatFilters.join(", ")}`,
        settings.useImages ? `Image: ${getHabitatAssetUrl(ecosystem.id)}` : "",
      ].filter(Boolean).join("\n"),
    })),
    ...flattenTree(treeOfLife)
      .filter((node) => node.id !== "life")
      .map((node) => ({
        id: node.id,
        title: node.label,
        kind: "taxonomy" as const,
        score: 0,
        excerpt: `${node.rank} • ${node.description}`,
        payload: [`Taxon: ${node.label}`, `Rank: ${node.rank}`, `Description: ${node.description}`].join("\n"),
      })),
  ];
}

async function searchWikipediaSummary(query: string): Promise<{ title: string; extract: string; pageUrl?: string; thumbnailUrl?: string } | null> {
  try {
    // 1. Search Wikipedia for the term
    const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json&origin=*`;
    const searchRes = await fetchWithRetry(searchUrl, { headers: { Accept: "application/json" } });
    if (!searchRes.ok) return null;
    const searchData = await searchRes.json();
    const topResult = searchData.query?.search?.[0];
    if (!topResult) return null;

    const title = topResult.title;

    // 2. Fetch page summary for the top result
    const summaryUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`;
    const summaryRes = await fetchWithRetry(summaryUrl, { headers: { Accept: "application/json" } });
    if (!summaryRes.ok) return null;
    const summaryData = await summaryRes.json();

    return {
      title: summaryData.title ?? title,
      extract: summaryData.extract ?? "",
      pageUrl: summaryData.content_urls?.desktop?.page,
      thumbnailUrl: summaryData.thumbnail?.source,
    };
  } catch (err) {
    console.warn("Wikipedia lookup failed:", err);
    return null;
  }
}

const QUERY_STOPWORDS = new Set([
  "a", "an", "and", "are", "about", "as", "at", "be", "by", "can", "could",
  "describe", "do", "does", "explain", "find", "for", "from", "give", "how",
  "i", "in", "info", "information", "is", "it", "me", "more", "of", "on",
  "or", "please", "search", "show", "some", "tell", "that", "the", "their",
  "them", "they", "this", "to", "what", "where", "which", "who", "why", "with", "you",
]);

function significantTokens(value: string): string[] {
  const all = normalize(value).split(" ").filter(Boolean);
  const filtered = all.filter((token) => token.length > 1 && !QUERY_STOPWORDS.has(token));
  return filtered.length > 0 ? filtered : all;
}

function scoreHit(query: string, hit: NaturalistContextHit) {
  const queryTerms = significantTokens(query);
  const cleanQuery = queryTerms.join(" ");
  if (!cleanQuery) return 0;

  const title = normalize(hit.title);
  const titleTokens = tokenSet(hit.title);
  const payloadTokens = tokenSet(hit.payload);

  let score = 0;
  if (title === cleanQuery) {
    score += 80;
  } else if (title.includes(cleanQuery) && cleanQuery.length > 2) {
    score += 45;
  } else if (cleanQuery.includes(title) && title.length > 3) {
    score += 35;
  }

  let matchedTitleTokens = 0;
  let matchedPayloadTokens = 0;
  for (const token of queryTerms) {
    if (titleTokens.has(token)) {
      score += 12;
      matchedTitleTokens += 1;
    } else if (payloadTokens.has(token)) {
      score += 3;
      matchedPayloadTokens += 1;
    }
  }

  // Strong bonus when ALL meaningful query words appear in the title (e.g. "spotted jelly")
  if (queryTerms.length > 1 && matchedTitleTokens === queryTerms.length) {
    score += 35;
  } else if (queryTerms.length > 1 && matchedTitleTokens + matchedPayloadTokens === queryTerms.length) {
    score += 10;
  }

  // Avoid loose single-word noise when user asked a multi-word question and only 1 generic word matched
  if (queryTerms.length >= 2 && matchedTitleTokens <= 1 && matchedPayloadTokens === 0 && score < 25) {
    score = Math.floor(score * 0.4);
  }

  if (hit.kind === "species" && /(compare|habitat|status|diet|class|family|species|animal)/.test(cleanQuery)) {
    score += 3;
  }
  if (hit.kind === "biome" && /(biome|ecosystem|forest|reef|wetland|desert|ocean|savanna|tundra)/.test(cleanQuery)) {
    score += 3;
  }

  return score;
}

export function retrieveNaturalistContext(query: string, limit = 3) {
  const settings = getChatSettings();
  const dynamicCorpus = getDynamicCorpus(settings);
  const ranked = dynamicCorpus
    .map((hit) => ({ ...hit, score: scoreHit(query, hit) }))
    .filter((hit) => hit.score >= 8)
    .sort((left, right) => right.score - left.score || left.title.localeCompare(right.title));

  if (ranked.length === 0) return [];
  const topScore = ranked[0].score;
  // When there's a strong direct hit, drop weakly related hangers-on so we don't bloat tokens or ramble.
  const minScore = topScore >= 35 ? Math.max(12, Math.floor(topScore * 0.55)) : 8;
  return ranked.filter((hit) => hit.score >= minScore).slice(0, limit);
}

export async function askNaturalist(params: {
  question: string;
  history: NaturalistMessage[];
  apiKey?: string;
  model?: string;
  extraContext?: string;
  allowOfflineFallback?: boolean;
}) {
  const allowOfflineFallback = params.allowOfflineFallback !== false;
  const settings = getChatSettings();
  const corpusHits = retrieveNaturalistContext(params.question);
  let contextHits = corpusHits;

  // Check if we have any high-scoring species match in our database
  const hasHighScoringSpecies = corpusHits.some(hit => hit.kind === "species" && hit.score >= 20);

  if (settings.useWebSearch && !hasHighScoringSpecies) {
    // Attempt online search fallback
    const cleanQuery = params.question
      .replace(/^(what is|tell me about|who is|explain|what are|search|find|does anyone know about|tell me about the)\s+/i, "")
      .replace(/\?+$/, "")
      .trim();

    if (cleanQuery.length > 2) {
      const wikiData = await searchWikipediaSummary(cleanQuery);
      if (wikiData && wikiData.extract) {
        const wikiHit: NaturalistContextHit = {
          id: `wiki-${normalize(wikiData.title)}`,
          title: wikiData.title,
          kind: "species",
          score: 50,
          excerpt: wikiData.extract.slice(0, 150) + "...",
          payload: `Source: Wikipedia (${wikiData.pageUrl || ""})\nTopic: ${wikiData.title}\nSummary: ${wikiData.extract}${
            settings.useImages && wikiData.thumbnailUrl ? `\nImage: ${wikiData.thumbnailUrl}` : ""
          }`,
        };
        // Put Wikipedia search hit first in the context
        contextHits = [wikiHit, ...contextHits];
      }
    }
  }

  // Graceful fallback when running outside Tauri (e.g. browser preview / tests)
  if (!isTauriRuntime()) {
    if (allowOfflineFallback) {
      return {
        answer: buildOfflineNaturalistResponse(params.question, contextHits, "offline-runtime"),
        contextHits,
        offlineFallback: true,
      };
    }
    throw new Error("AI Naturalist backend requires the Tauri desktop runtime.");
  }

  // For any species hits in the context, dynamically resolve their primary/gallery images and append to payload if missing
  if (settings.useImages) {
    await Promise.all(
      contextHits.map(async (hit) => {
        if (hit.kind === "species" && !hit.payload.includes("Images:") && !hit.payload.includes("Image:")) {
          const animal = animals.find(a => a.id === hit.id) ||
                         animals.find(a => a.commonName.toLowerCase() === hit.title.toLowerCase());
          if (animal) {
            try {
              const mediaBundle = await getSpeciesMedia(animal, "full");
              const imgUrls = [
                ...(mediaBundle?.primary ? [mediaBundle.primary.url] : []),
                ...(mediaBundle?.gallery ? mediaBundle.gallery.map(g => g.url) : [])
              ].filter(Boolean);
              if (imgUrls.length > 0) {
                hit.payload = `${hit.payload}\nImages: ${imgUrls.slice(0, 3).join(", ")}`;
              }
            } catch (err) {
              console.warn("Failed to retrieve media for", animal.commonName, err);
            }
          }
        }
      })
    );
  }

  // Instruct LLM to render images and clean links (web + local Biblos assets/routes)
  const imageInstruction = settings.useImages
    ? "System Instruction: You LOVE illustrating your educational responses visually! Whenever reference images or local atlas plates (e.g. 'Image: https://...', 'Image: /asset-pack/...', or 'Images: ...') exist in the context for any species, biome, or subject mentioned, ALWAYS embed a markdown image: `![Descriptive caption](URL)` right under its section/heading. Only use exact URLs or `/asset-pack/...` paths from the reference background—never invent or guess image URLs. Whenever a `Biblos Link:` (e.g. `/species/...` or `/ecosystems/...`) or a web source URL (e.g. Wikipedia) is present, weave in clean Markdown links like `[African Lion](/species/african-lion)` or `[Wikipedia — Escherichia coli](https://...)` rather than bare URLs. NEVER mention 'context', 'provided data', or 'system instructions' in your answer."
    : "System Instruction: DO NOT display or embed any images in your response. You may still use clean Markdown links for any `Biblos Link:` routes or web source URLs provided.";

  const followupInstruction = "System Instruction: At the very end of your response, you must propose exactly 3 natural, specific follow-up questions that the user might want to ask next based on your answer. Format them exactly like this:\n[FOLLOWUP]\n1. First question?\n2. Second question?\n3. Third question?";

  const compactContext = contextHits
    .map((hit) => `[${hit.kind.toUpperCase()}] ${hit.payload.length > 1100 ? `${hit.payload.slice(0, 1100)}…` : hit.payload}`)
    .join("\n\n");
  let context = `${imageInstruction}\n\n${followupInstruction}\n\n${compactContext}`;

  if (params.extraContext) {
    context = `${params.extraContext}\n\n${context}`;
  }

  const selectedModel = normalizeGroqModel(params.model?.trim() || settings.model.trim());

  try {
    const answer = await invoke<string>("ask_ai_naturalist", {
      question: params.question,
      history: params.history,
      context,
      groqApiKey: params.apiKey?.trim() || null,
      model: selectedModel || null,
    });

    return { answer, contextHits, offlineFallback: false };
  } catch (err) {
    console.warn("[Naturalist] Groq request failed, falling back to local mode:", err);
    if (allowOfflineFallback) {
      return {
        answer: buildOfflineNaturalistResponse(
          params.question,
          contextHits,
          classifyFallbackReason(err),
          summarizeProviderError(err),
        ),
        contextHits,
        offlineFallback: true,
      };
    }
    throw err;
  }
}

export function buildOfflineComparisonSummary(left: Animal, right: Animal): string {
  const sharedHabitats = left.habitat.filter((h) =>
    right.habitat.some((rh) => rh.toLowerCase() === h.toLowerCase()),
  );
  const sharedClass =
    left.classification.className.toLowerCase() === right.classification.className.toLowerCase();

  return [
    `## ${left.commonName} vs ${right.commonName}`,
    "",
    "> **Local Comparison Summary (No Groq API Key / Offline):** Generated directly from Biblos's structured species records. Configure a Groq API key in **Settings** for extended AI essays.",
    "",
    `## ${left.commonName} (*${left.scientificName}*)`,
    `- **Taxonomy:** \`${left.classification.className}\` → \`${left.classification.order}\` → \`${left.classification.family}\``,
    `- **Diet & Activity:** ${left.diet} · ${left.activityPattern}`,
    `- **Habitats:** ${left.habitat.join(", ") || "Unknown"}`,
    `- **Conservation:** ${left.conservationStatus}`,
    "",
    "---",
    "",
    `## ${right.commonName} (*${right.scientificName}*)`,
    `- **Taxonomy:** \`${right.classification.className}\` → \`${right.classification.order}\` → \`${right.classification.family}\``,
    `- **Diet & Activity:** ${right.diet} · ${right.activityPattern}`,
    `- **Habitats:** ${right.habitat.join(", ") || "Unknown"}`,
    `- **Conservation:** ${right.conservationStatus}`,
    "",
    "---",
    "",
    "## Key Ecological Contrasts",
    `- **Evolutionary Placement:** ${
      sharedClass
        ? `Both belong to class \`${left.classification.className}\`.`
        : `${left.commonName} is placed in \`${left.classification.className}\`, whereas ${right.commonName} belongs to \`${right.classification.className}\`.`
    }`,
    `- **Habitat Overlap:** ${
      sharedHabitats.length > 0
        ? `Both occur in ${sharedHabitats.join(", ")}.`
        : "They occupy distinct primary habitats."
    }`,
  ].join("\n");
}

export async function generateComparisonSummary(left: Animal, right: Animal) {
  const settings = getSettings();

  if (!isTauriRuntime()) {
    return buildOfflineComparisonSummary(left, right);
  }
  
  const leftContext = [
    `Species: ${left.commonName} (${left.scientificName})`,
    `Taxonomy: ${left.classification.kingdom} > ${left.classification.phylum} > ${left.classification.className} > ${left.classification.order} > ${left.classification.family} > ${left.classification.genus} > ${left.classification.species}`,
    `Summary: ${left.shortDescription}`,
    `Detail: ${left.detailedDescription}`,
    `Habitats: ${left.habitat.join(", ")}`,
    `Diet: ${left.diet}`,
    `Activity: ${left.activityPattern}`,
    `Continents: ${left.continents.join(", ")}`,
    `Conservation: ${left.conservationStatus}`,
    `Facts: ${left.coolFacts.join(" ")}`,
  ].join("\n");

  const rightContext = [
    `Species: ${right.commonName} (${right.scientificName})`,
    `Taxonomy: ${right.classification.kingdom} > ${right.classification.phylum} > ${right.classification.className} > ${right.classification.order} > ${right.classification.family} > ${right.classification.genus} > ${right.classification.species}`,
    `Summary: ${right.shortDescription}`,
    `Detail: ${right.detailedDescription}`,
    `Habitats: ${right.habitat.join(", ")}`,
    `Diet: ${right.diet}`,
    `Activity: ${right.activityPattern}`,
    `Continents: ${right.continents.join(", ")}`,
    `Conservation: ${right.conservationStatus}`,
    `Facts: ${right.coolFacts.join(" ")}`,
  ].join("\n");

  const question = `Compare the ${left.commonName} and ${right.commonName} based on the provided ecological, taxonomic, and behavioral data. Produce an engaging, deep comparative analysis.`;

  const context = `System Instruction: Compare the two species in an interesting, deeply scientific, and engaging way. Focus on physical adaptations, evolutionary divergence (Tree of Life differences), dietary strategies, and conservation. Make the writing style elegant and structured using markdown headings (##). Keep the comparative insights rich and educational.\n\n[SPECIES 1 DETAILS]\n${leftContext}\n\n[SPECIES 2 DETAILS]\n${rightContext}`;

  const selectedModel = normalizeGroqModel(settings.aiModel);

  try {
    const answer = await invoke<string>("ask_ai_naturalist", {
      question,
      history: [],
      context,
      groqApiKey: settings.groqApiKey?.trim() || null,
      model: selectedModel || null,
    });

    return answer;
  } catch {
    return buildOfflineComparisonSummary(left, right);
  }
}
