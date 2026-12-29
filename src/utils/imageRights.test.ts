import { describe, expect, it } from "vitest";
import { cutoutRight } from "./imageRights";

describe("cutoutRight", () => {
  it.each(["CC BY-NC 4.0", "CC BY 4.0", "CC BY-SA 4.0", "CC BY-NC-SA 4.0", "CC0 1.0", "Public Domain", "cc-by-nc", "cc0", "cc-by-sa-4.0", "pd-usgov"])("allows %s", (license) => {
    expect(cutoutRight(license)).toBe("allowed");
  });

  it.each(["CC BY-NC-ND 4.0", "CC BY-ND 4.0", "cc-by-nc-nd", "cc-by-nd-4.0", "http://creativecommons.org/licenses/by-nc-nd/4.0/"])("refuses %s", (license) => {
    expect(cutoutRight(license)).toBe("noDerivatives");
  });

  it.each([null, undefined, "", "all rights reserved", "Wikimedia Commons / CC BY-SA"])("does not trust %s", (license) => {
    expect(cutoutRight(license)).toBe("unknown");
  });
});
