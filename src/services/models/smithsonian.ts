import type { ModelHit, ModelPage } from "../../types/model3d";
import { ModelError } from "./modelError";

const API = "https://3d-api.si.edu";
/** The search lists files, and each specimen has about eight of them. */
const FILES_PER_PAGE = 160;

type SmithsonianFile = {
  title: string;
  content: { uri: string; quality: string; usage: string; model_url: string };
};

const plainText = (html: string) => new DOMParser().parseFromString(html, "text/html").body.textContent?.trim() ?? "";

/** Files are named like "Skull-150k-4096-medium.glb" and sit beside "Skull-image-low.jpg". */
export function thumbnailBeside(fileUrl: string): string {
  return fileUrl.replace(/-\d+k(-\d+)?-[a-z]+\.glb$/i, "-image-low.jpg");
}

export const smithsonianEmbedUrl = (uid: string) => `${API}/voyager/${uid}`;

export async function searchSmithsonian(query: string, next: string | null, signal: AbortSignal): Promise<ModelPage> {
  const start = Number(next ?? 0);
  const search = new URLSearchParams({ q: query, file_type: "glb", rows: String(FILES_PER_PAGE), start: String(start) });
  const response = await fetch(`${API}/api/v1.0/content/file/search?${search}`, { signal });
  if (!response.ok) throw new ModelError("failed", `The Smithsonian answered ${response.status}.`);
  const { rows = [], rowCount = 0 } = (await response.json()) as { rows?: SmithsonianFile[]; rowCount?: number };

  const hits: ModelHit[] = rows
    .filter(({ content }) => content.usage === "Web3D" && content.quality === "Medium")
    // A specimen scanned in several pieces is listed once for each of them.
    .filter(({ content }, i, medium) => medium.findIndex((other) => other.content.model_url === content.model_url) === i)
    .map(({ title, content }) => ({
      uid: content.model_url,
      origin: "smithsonian",
      title: plainText(title) || "Untitled specimen",
      author: "Smithsonian Institution",
      license: "Smithsonian terms of use",
      sourceUrl: smithsonianEmbedUrl(content.model_url),
      thumbnailUrl: thumbnailBeside(content.uri),
      bytes: null,
      faces: null,
      animated: false,
      fileUrl: content.uri,
    }));
  const end = start + FILES_PER_PAGE;
  return { hits, next: end < rowCount ? String(end) : null };
}
