import { convertFileSrc } from "@tauri-apps/api/core";
import katex from "katex";
import { marked, type Tokens } from "marked";
import { assetUrl } from "../services/assetPackLoader";

export type NaturalistImageSourceKind = "web" | "atlas" | "local" | "embedded";

export type ResolvedNaturalistImage = {
  src: string;
  sourceKind: NaturalistImageSourceKind;
  sourceLabel: string;
};

export type ResolvedNaturalistLink =
  | { kind: "internal"; href: string; label?: string }
  | { kind: "external"; href: string; hostLabel: string }
  | { kind: "blocked" };

const INTERNAL_ROUTE_PREFIXES = [
  "/species",
  "/ecosystems",
  "/tree",
  "/life-class",
  "/explorer",
  "/explore",
  "/compare",
  "/collection",
  "/settings",
  "/ai",
];

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function isTauriEnvironment(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

function friendlyHostLabel(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.replace(/^www\./, "").toLowerCase();
    if (host.endsWith("wikipedia.org")) return "Wikipedia";
    if (host.endsWith("wikimedia.org")) return "Wikimedia";
    if (host.endsWith("inaturalist.org") || host.includes("inaturalist-open-data")) return "iNaturalist";
    if (host.endsWith("gbif.org")) return "GBIF";
    if (host.endsWith("youtube.com") || host === "youtu.be") return "YouTube";
    if (host.endsWith("iucnredlist.org")) return "IUCN Red List";
    return host;
  } catch {
    return "Web";
  }
}

function prettifyBareUrlLabel(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.replace(/^www\./, "");
    if (host.endsWith("wikipedia.org") && parsed.pathname.startsWith("/wiki/")) {
      const topic = decodeURIComponent(parsed.pathname.slice("/wiki/".length)).replace(/_/g, " ");
      return `Wikipedia — ${topic}`;
    }
    const cleanPath = decodeURIComponent(parsed.pathname).replace(/\/+$/, "");
    const combined = cleanPath && cleanPath !== "/" ? `${host}${cleanPath}` : host;
    return combined.length > 56 ? `${combined.slice(0, 53)}…` : combined;
  } catch {
    return rawUrl;
  }
}

function isWindowsDrivePath(value: string): boolean {
  return /^[a-zA-Z]:[\\/]/.test(value);
}

function normalizeLocalFilePath(raw: string): string {
  if (raw.toLowerCase().startsWith("file://")) {
    let stripped = decodeURIComponent(raw.replace(/^file:\/\//i, ""));
    // On Windows, file:///C:/foo -> C:/foo
    if (/^\/[a-zA-Z]:\//.test(stripped)) {
      stripped = stripped.slice(1);
    }
    return stripped;
  }
  return raw;
}

/**
 * Resolves web, Biblos asset-pack, data-URI, and local file image URLs into a
 * safe renderable `src` plus source metadata for captions/lightboxes.
 */
export function resolveNaturalistImageSrc(rawHref: string | undefined | null): ResolvedNaturalistImage | null {
  const trimmed = (rawHref ?? "").trim();
  if (!trimmed || trimmed.includes("undefined") || trimmed.includes("null")) {
    return null;
  }

  const lower = trimmed.toLowerCase();
  if (lower.startsWith("javascript:") || lower.startsWith("vbscript:")) {
    return null;
  }

  // 1. Biblos asset-pack shorthand: biblos-asset:habitat/coral_reef
  if (lower.startsWith("biblos-asset:")) {
    const assetId = trimmed.slice("biblos-asset:".length).trim().replace(/^\/+/, "");
    if (!assetId) return null;
    return {
      src: assetUrl(assetId),
      sourceKind: "atlas",
      sourceLabel: "Biblos Atlas",
    };
  }

  // 2. Safe base64 image data URIs
  if (/^data:image\/(png|jpe?g|webp|gif|avif|svg\+xml);base64,/i.test(trimmed)) {
    return {
      src: trimmed,
      sourceKind: "embedded",
      sourceLabel: "Embedded image",
    };
  }
  if (lower.startsWith("data:")) {
    return null;
  }

  // 3. Tauri asset protocol URLs
  if (lower.startsWith("asset://") || lower.startsWith("https://asset.localhost/") || lower.startsWith("http://asset.localhost/")) {
    return {
      src: trimmed,
      sourceKind: "local",
      sourceLabel: "Local file",
    };
  }

  // 4. Web URLs
  if (lower.startsWith("https://") || lower.startsWith("http://")) {
    return {
      src: trimmed,
      sourceKind: "web",
      sourceLabel: friendlyHostLabel(trimmed),
    };
  }

  // 5. Local filesystem paths (file:// or Windows C:\...)
  if (lower.startsWith("file://") || isWindowsDrivePath(trimmed)) {
    const filePath = normalizeLocalFilePath(trimmed);
    const resolved = isTauriEnvironment() ? convertFileSrc(filePath) : trimmed;
    return {
      src: resolved,
      sourceKind: "local",
      sourceLabel: "Local file",
    };
  }

  // 6. Bundled app-relative assets (e.g. /asset-pack/habitat/rainforest.webp)
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return {
      src: trimmed,
      sourceKind: "atlas",
      sourceLabel: "Biblos Atlas",
    };
  }

  return null;
}

/**
 * Classifies Markdown links into safe internal Biblos routes, external browser
 * links, or blocked unsafe schemes.
 */
export function resolveNaturalistLink(rawHref: string | undefined | null): ResolvedNaturalistLink {
  const trimmed = (rawHref ?? "").trim();
  if (!trimmed) return { kind: "blocked" };

  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith("javascript:") ||
    lower.startsWith("vbscript:") ||
    lower.startsWith("data:")
  ) {
    return { kind: "blocked" };
  }

  // Custom biblos:// shorthand links
  if (lower.startsWith("biblos://")) {
    const rest = trimmed.slice("biblos://".length).replace(/^\/+/, "");
    const [section, ...tail] = rest.split("/");
    const slug = tail.join("/");
    switch (section.toLowerCase()) {
      case "species":
        return { kind: "internal", href: slug ? `/species/${slug}` : "/species" };
      case "ecosystem":
      case "ecosystems":
      case "biome":
      case "biomes":
        return { kind: "internal", href: slug ? `/ecosystems/${slug}` : "/ecosystems" };
      case "tree":
        return { kind: "internal", href: "/tree" };
      case "life-class":
      case "class":
        return { kind: "internal", href: slug ? `/life-class/${slug}` : "/tree" };
      case "explorer":
        return { kind: "internal", href: "/explorer" };
      case "compare":
        return { kind: "internal", href: "/compare" };
      case "collection":
        return { kind: "internal", href: "/collection" };
      case "settings":
        return { kind: "internal", href: "/settings" };
      default:
        return { kind: "internal", href: "/" };
    }
  }

  // Direct internal app routes
  if (
    trimmed === "/" ||
    INTERNAL_ROUTE_PREFIXES.some((prefix) => trimmed === prefix || trimmed.startsWith(`${prefix}/`) || trimmed.startsWith(`${prefix}?`))
  ) {
    return { kind: "internal", href: trimmed };
  }

  // External HTTP/HTTPS links
  if (lower.startsWith("https://") || lower.startsWith("http://")) {
    return {
      kind: "external",
      href: trimmed,
      hostLabel: friendlyHostLabel(trimmed),
    };
  }

  return { kind: "blocked" };
}

/**
 * Renders Naturalist Markdown + KaTeX math into rich editorial HTML with
 * framed figures (web + local + asset pack), galleries, and safe internal/external links.
 */
export function renderNaturalistMarkdown(text: string): string {
  const mathBlocks: string[] = [];
  const codeSpans: string[] = [];
  let processed = text;

  // 0. Temporarily protect fenced code blocks and inline code spans from math parsing
  processed = processed.replace(/```[\s\S]*?```|`[^`\n]+`/g, (match) => {
    const token = `@@BIBLOSCODESPAN${codeSpans.length}@@`;
    codeSpans.push(match);
    return token;
  });

  // 1. Extract block math $$...$$
  processed = processed.replace(/\$\$([\s\S]+?)\$\$/g, (raw, math) => {
    try {
      const rendered = katex.renderToString(math.trim(), {
        displayMode: true,
        throwOnError: false,
      });
      const placeholder = `@@BIBLOSMATHBLOCK${mathBlocks.length}@@`;
      mathBlocks.push(rendered);
      return placeholder;
    } catch {
      return raw;
    }
  });

  // 2. Extract inline math $...$
  processed = processed.replace(/\$([^$\n]+?)\$/g, (raw, math) => {
    try {
      const rendered = katex.renderToString(math.trim(), {
        displayMode: false,
        throwOnError: false,
      });
      const placeholder = `@@BIBLOSMATHBLOCK${mathBlocks.length}@@`;
      mathBlocks.push(rendered);
      return placeholder;
    } catch {
      return raw;
    }
  });

  // Restore code spans before marked parses them (use function replacer so `$` isn't interpreted)
  codeSpans.forEach((code, index) => {
    processed = processed.replace(`@@BIBLOSCODESPAN${index}@@`, () => code);
  });

  // 3. Configure custom renderer for rich images & links
  const renderer = new marked.Renderer();

  renderer.image = function ({ href, title, text: altText }: Tokens.Image): string {
    const resolved = resolveNaturalistImageSrc(href);
    if (!resolved) {
      return "";
    }

    const safeSrc = escapeHtml(resolved.src);
    const captionText = (title || altText || "").trim();
    const safeAlt = escapeHtml(altText || captionText || "Natural history illustration");
    const safeCaption = escapeHtml(captionText);
    const safeSource = escapeHtml(resolved.sourceLabel);

    const captionHtml =
      captionText || resolved.sourceLabel
        ? `<figcaption class="naturalist-figcaption">${
            safeCaption ? `<span class="naturalist-figcaption-text">${safeCaption}</span>` : ""
          }<span class="naturalist-figcaption-source">${safeSource}</span></figcaption>`
        : "";

    return `<figure class="naturalist-figure" data-source-kind="${resolved.sourceKind}"><button type="button" class="naturalist-figure-trigger" data-naturalist-lightbox-src="${safeSrc}" data-naturalist-lightbox-alt="${safeAlt}" data-naturalist-lightbox-caption="${safeCaption}" data-naturalist-lightbox-source="${safeSource}" aria-label="Inspect image: ${safeAlt}"><img src="${safeSrc}" alt="${safeAlt}" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="var f=this.closest('figure');if(f){var g=f.parentElement;f.remove();if(g&&g.classList.contains('naturalist-gallery')&&!g.children.length)g.remove();}" /></button>${captionHtml}</figure>`;
  };

  renderer.link = function ({ href, title, text: linkText, tokens }: Tokens.Link): string {
    const resolved = resolveNaturalistLink(href);
    const renderedInner = tokens ? this.parser.parseInline(tokens) : escapeHtml(linkText || href || "");

    if (resolved.kind === "blocked") {
      return renderedInner;
    }

    if (resolved.kind === "internal") {
      const safeHref = escapeHtml(resolved.href);
      const safeTitle = title ? ` title="${escapeHtml(title)}"` : ` title="Open in Biblos (${safeHref})"`;
      return `<a href="${safeHref}" data-internal-href="${safeHref}" class="naturalist-link naturalist-link--internal"${safeTitle}>${renderedInner}</a>`;
    }

    const safeHref = escapeHtml(resolved.href);
    const isBareUrl = linkText.trim() === href.trim();
    const labelHtml = isBareUrl ? escapeHtml(prettifyBareUrlLabel(resolved.href)) : renderedInner;
    const tooltip = title ? escapeHtml(title) : `${escapeHtml(resolved.hostLabel)} — ${safeHref}`;

    return `<a href="${safeHref}" data-external-href="${safeHref}" target="_blank" rel="noopener noreferrer" title="${tooltip}" class="naturalist-link naturalist-link--external">${labelHtml}<span class="naturalist-link-ext" aria-hidden="true">↗</span></a>`;
  };

  let html = marked.parse(processed, { renderer, async: false, gfm: true }) as string;

  // Unwrap <p> tags that only contain one or more <figure> elements
  html = html.replace(/<p>\s*((?:<figure class="naturalist-figure"[\s\S]*?<\/figure>\s*)+)<\/p>/g, (_, figures: string) => {
    const count = (figures.match(/<figure class="naturalist-figure"/g) ?? []).length;
    return count > 1 ? `<div class="naturalist-gallery">${figures}</div>` : figures;
  });

  // Group adjacent standalone <figure> elements into a gallery grid
  html = html.replace(
    /(?:<figure class="naturalist-figure"[\s\S]*?<\/figure>\s*){2,}/g,
    (group) => `<div class="naturalist-gallery">${group}</div>`,
  );

  // 4. Restore math HTML (function replacer avoids special `$` substitution)
  mathBlocks.forEach((mathHtml, index) => {
    html = html.replace(`@@BIBLOSMATHBLOCK${index}@@`, () => mathHtml);
  });

  return html;
}
