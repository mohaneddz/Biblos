import { describe, expect, it } from "vitest";
import { withPngText } from "./pngText";

const PIXEL = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0));

describe("withPngText", () => {
  it("adds readable chunks and keeps the rest of the file", () => {
    const out = withPngText(PIXEL, { Author: "José Müller" });
    const view = new DataView(out.buffer);
    const names: string[] = [];
    let text = "";
    for (let at = 8; at < out.length; at += view.getUint32(at) + 12) {
      const name = new TextDecoder().decode(out.subarray(at + 4, at + 8));
      names.push(name);
      if (name === "iTXt") text = new TextDecoder().decode(out.subarray(at + 8, at + 8 + view.getUint32(at)));
    }
    expect(names).toEqual(["IHDR", "iTXt", "IDAT", "IEND"]);
    expect(text).toBe("Author\0\0\0\0\0José Müller");
    expect(out.length).toBe(PIXEL.length + 12 + new TextEncoder().encode(text).length);
  });
});
