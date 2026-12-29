import { afterEach, describe, expect, it, vi } from "vitest";
import { searchSmithsonian, thumbnailBeside } from "./smithsonian";

const folder = "https://3d-api.si.edu/content/document/3d_package:a";
const row = (id: string, quality: string, usage = "Web3D") => ({
  title: "Skull",
  content: { uri: `${folder}/Skull-150k-2048-${quality.toLowerCase()}.glb`, quality, usage, model_url: `3d_package:${id}` },
});

afterEach(() => vi.unstubAllGlobals());

describe("thumbnailBeside", () => {
  it("finds the picture next to every way a model file is named", () => {
    for (const ending of ["150k-2048-medium", "20k-thumb", "100k-ar"]) {
      expect(thumbnailBeside(`${folder}/Skull-${ending}.glb`)).toBe(`${folder}/Skull-image-low.jpg`);
    }
  });
});

describe("searchSmithsonian", () => {
  it("lists each specimen once, however many files and pieces it has", async () => {
    vi.stubGlobal("DOMParser", class { parseFromString = (text: string) => ({ body: { textContent: text } }); });
    const rows = [row("a", "Thumb"), row("a", "Medium"), row("a", "Medium"), row("a", "Medium", "App3D"), row("b", "Medium")];
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ rows, rowCount: 400 })));
    const page = await searchSmithsonian("skull", null, new AbortController().signal);
    expect(page.hits.map(({ uid }) => uid)).toEqual(["3d_package:a", "3d_package:b"]);
    expect(page.next).toBe("160");
  });
});
