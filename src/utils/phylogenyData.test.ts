import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

type Row = { n: string; s: number; p?: string; a?: number[] };

const read = (name: string) => JSON.parse(readFileSync(`public/phylogeny/${name}`, "utf-8"));
const manifest = read("manifest.json") as { root: string; owners: unknown[] };
const nodes: Record<string, Row> = Object.assign({}, ...manifest.owners.map((_, chunk) => read(`${chunk}.json`)));

const byName = new Map<string, string>();
for (const [id, row] of Object.entries(nodes)) {
  const held = byName.get(row.n);
  if (!held || nodes[held].s < row.s) byName.set(row.n, id);
}

function ancestors(name: string) {
  const names: string[] = [];
  for (let id = byName.get(name); id; id = nodes[id].p) names.push(nodes[id].n);
  return names;
}

describe("generated phylogeny", () => {
  it.each([
    ["Passer domesticus", ["Aves", "Theropoda", "Dinosauria", "Archosauria"], ["Mammalia"]],
    ["Tyrannosaurus rex", ["Coelurosauria", "Theropoda", "Dinosauria"], ["Aves", "Paraves"]],
    ["Velociraptor mongoliensis", ["Paraves", "Dinosauria"], ["Aves"]],
    ["Triceratops horridus", ["Ornithischia", "Dinosauria"], ["Theropoda"]],
    ["Crocodylus niloticus", ["Sauria"], ["Dinosauria", "Aves"]],
    ["Panthera leo", ["Felidae", "Carnivora", "Mammalia"], ["Primates"]],
    ["Mammuthus primigenius", ["Elephantidae", "Proboscidea"], ["Primates"]],
    ["Otodus megalodon", ["Chondrichthyes", "Lamniformes"], ["Tetrapoda"]],
    ["Physeter macrocephalus", ["Cetacea", "Artiodactyla"], ["Carnivora"]],
  ])("places %s", (species, inside, outside) => {
    const path = ancestors(species);
    expect(path.at(-1)).toBe("Life");
    for (const clade of inside) expect(path).toContain(clade);
    for (const clade of outside) expect(path).not.toContain(clade);
  });

  it("links every child back to its parent", () => {
    for (const [id, row] of Object.entries(nodes)) if (row.p) expect(nodes[row.p], id).toBeDefined();
  });

  it("never dates a clade older than one that contains it", () => {
    for (const [id, row] of Object.entries(nodes)) {
      if (!row.a) continue;
      for (let up = row.p; up; up = nodes[up].p) {
        const older = nodes[up].a?.[0];
        if (older !== undefined) expect(row.a[0], id).toBeLessThanOrEqual(older);
      }
    }
  });
});
