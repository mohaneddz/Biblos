import { describe, expect, it } from "vitest";
import {
  renderNaturalistMarkdown,
  resolveNaturalistImageSrc,
  resolveNaturalistLink,
} from "./naturalistMarkdown";

describe("resolveNaturalistImageSrc", () => {
  it("accepts web HTTPS images and labels known natural-history hosts", () => {
    const wiki = resolveNaturalistImageSrc("https://upload.wikimedia.org/wikipedia/commons/e/e1/E_coli.jpg");
    expect(wiki).toEqual({
      src: "https://upload.wikimedia.org/wikipedia/commons/e/e1/E_coli.jpg",
      sourceKind: "web",
      sourceLabel: "Wikimedia",
    });

    const inat = resolveNaturalistImageSrc("https://inaturalist-open-data.s3.amazonaws.com/photos/1/medium.jpg");
    expect(inat?.sourceKind).toBe("web");
    expect(inat?.sourceLabel).toBe("iNaturalist");
  });

  it("accepts local asset-pack paths, biblos-asset shorthand, data URIs, and local file paths", () => {
    const localAsset = resolveNaturalistImageSrc("/asset-pack/habitat/rainforest.webp");
    expect(localAsset).toEqual({
      src: "/asset-pack/habitat/rainforest.webp",
      sourceKind: "atlas",
      sourceLabel: "Biblos Atlas",
    });

    const shorthand = resolveNaturalistImageSrc("biblos-asset:habitat/coral_reef");
    expect(shorthand?.src).toBe("/asset-pack/habitat/coral_reef.webp");
    expect(shorthand?.sourceKind).toBe("atlas");

    const dataUri = resolveNaturalistImageSrc("data:image/png;base64,iVBORw0KGgo=");
    expect(dataUri?.sourceKind).toBe("embedded");

    const winPath = resolveNaturalistImageSrc("C:\\Users\\Mohaned\\Pictures\\beetle.png");
    expect(winPath?.sourceKind).toBe("local");
    expect(winPath?.sourceLabel).toBe("Local file");
  });

  it("rejects unsafe or invalid image sources", () => {
    expect(resolveNaturalistImageSrc("javascript:alert(1)")).toBeNull();
    expect(resolveNaturalistImageSrc("data:text/html;base64,PHNjcmlwdD4=")).toBeNull();
    expect(resolveNaturalistImageSrc("https://example.com/undefined.jpg")).toBeNull();
    expect(resolveNaturalistImageSrc("")).toBeNull();
  });
});

describe("resolveNaturalistLink", () => {
  it("routes internal Biblos paths and biblos:// shorthands internally", () => {
    expect(resolveNaturalistLink("/species/african-lion")).toEqual({
      kind: "internal",
      href: "/species/african-lion",
    });
    expect(resolveNaturalistLink("biblos://species/gray-wolf")).toEqual({
      kind: "internal",
      href: "/species/gray-wolf",
    });
    expect(resolveNaturalistLink("biblos://biome/coral-reef")).toEqual({
      kind: "internal",
      href: "/ecosystems/coral-reef",
    });
  });

  it("classifies external HTTP(S) links and blocks javascript: schemes", () => {
    expect(resolveNaturalistLink("https://en.wikipedia.org/wiki/Escherichia_coli")).toEqual({
      kind: "external",
      href: "https://en.wikipedia.org/wiki/Escherichia_coli",
      hostLabel: "Wikipedia",
    });
    expect(resolveNaturalistLink("javascript:alert(1)")).toEqual({ kind: "blocked" });
  });
});

describe("renderNaturalistMarkdown", () => {
  it("renders framed figures with lightbox attributes and groups consecutive images into a gallery", () => {
    const md = [
      "![Escherichia coli micrograph](https://upload.wikimedia.org/wikipedia/commons/e/e1/E_coli.jpg)",
      "![Rainforest canopy](/asset-pack/habitat/rainforest.webp)",
    ].join("\n\n");

    const html = renderNaturalistMarkdown(md);
    expect(html).toContain('class="naturalist-gallery"');
    expect(html).toContain('data-naturalist-lightbox-src="https://upload.wikimedia.org/wikipedia/commons/e/e1/E_coli.jpg"');
    expect(html).toContain('data-naturalist-lightbox-src="/asset-pack/habitat/rainforest.webp"');
    expect(html).toContain("Wikimedia");
    expect(html).toContain("Biblos Atlas");
  });

  it("renders internal links, prettifies bare external URLs, and keeps math + code intact", () => {
    const md = [
      "Read [African Lion](/species/african-lion) or visit https://en.wikipedia.org/wiki/Escherichia_coli.",
      "",
      "Doubling formula: $N(t) = N_0 \\cdot 2^{t/g}$ and inline code `$not_math$`.",
    ].join("\n");

    const html = renderNaturalistMarkdown(md);
    expect(html).toContain('data-internal-href="/species/african-lion"');
    expect(html).toContain('data-external-href="https://en.wikipedia.org/wiki/Escherichia_coli"');
    expect(html).toContain("Wikipedia — Escherichia coli");
    expect(html).toContain("katex");
    expect(html).toContain("<code>$not_math$</code>");
  });
});
