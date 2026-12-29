"""Turn the cached source data into the chunked Tree of Life under public/phylogeny.

Run scripts/fetch_phylogeny.py first. Placement, in order of authority:
1. Open Tree of Life synthetic tree for living and recently extinct species.
2. Paleobiology Database lineages for prehistoric species.
3. The catalogue's own classification for anything neither source can place.
Nothing is placed by hand.
"""
import json
import re
import shutil
import statistics
from pathlib import Path

from fetch_phylogeny import CACHE, ROOT, catalogue, pick_match

OUTPUT = ROOT / "public" / "phylogeny"
CHUNK_LIMIT = 250
HOLOCENE_START = 0.0117

KINGDOM_NODES = {"Animalia": "Metazoa", "Plantae": "Chloroplastida", "Fungi": "Fungi", "Bacteria": "Bacteria", "Archaea": "Archaea"}
PBDB_RANKS = {
    2: "subspecies", 3: "species", 4: "subgenus", 5: "genus", 6: "subtribe", 7: "tribe", 8: "subfamily", 9: "family",
    10: "superfamily", 11: "infraorder", 12: "suborder", 13: "order", 14: "superorder", 15: "infraclass",
    16: "subclass", 17: "class", 18: "superclass", 19: "subphylum", 20: "phylum", 23: "kingdom",
}


class Node:
    __slots__ = ("id", "name", "rank", "children", "parent", "row", "source", "fossil", "age", "species", "extinct", "best", "chunk")

    def __init__(self, node_id, name=None, rank="clade", source="opentree"):
        self.id = node_id
        self.name = name
        self.rank = rank
        self.source = source
        self.children = []
        self.parent = None
        self.row = self.fossil = self.age = self.best = self.chunk = None
        self.species = 0
        self.extinct = False

    def add(self, child):
        child.parent = self
        self.children.append(child)
        return child

    def detach(self):
        self.parent.children.remove(self)
        self.parent = None


def walk(root):
    stack = [root]
    while stack:
        node = stack.pop()
        yield node
        stack.extend(node.children)


def parse_newick(newick, info):
    def make(label):
        record = info.get(label) or {}
        rank = record.get("rank")
        name = record.get("name")
        if name and re.match(r"h\d{4}-", name):
            name = None
        return Node(label, name, "clade" if rank in (None, "no rank", "no rank - terminal") else rank)

    stack = [[]]
    closed = None
    for token in re.findall(r"[(),;]|[^(),;]+", newick):
        if token == "(":
            stack.append([])
        elif token in ",;)":
            closed = None
            if token == ")":
                closed = stack.pop()
        else:
            node = make(token)
            for child in closed or []:
                node.add(child)
            closed = None
            stack[-1].append(node)
    (root,) = stack[0]
    return root


def find_below(start, name, index):
    """The shallowest node of this name inside `start`, so homonyms elsewhere in the tree are ignored."""
    best = None
    for node in index.get(name, []):
        depth, step = 0, node
        while step and step is not start:
            step, depth = step.parent, depth + 1
        if step is start and (best is None or depth < best[0]):
            best = (depth, node)
    return best[1] if best else None


def register(index, node):
    if node.name:
        index.setdefault(node.name, []).append(node)


def pbdb_chain(seed, records):
    """Records from the taxon itself up to the root."""
    chain, seen, oid = [], set(), seed
    while oid in records and oid not in seen:
        seen.add(oid)
        chain.append(records[oid])
        oid = records[oid].get("par")
    return chain


def fossil_range(record):
    if record.get("fea") is None:
        return None
    return [round(float(record["fea"]), 4), round(float(record.get("lla") or 0), 4)]


def members_of(top, clade, ancestors, known):
    """The branches under `top` that PBDB puts inside `clade`, each as tight as the evidence allows.

    Only the highest PBDB-known node on each path is consulted, and nodes PBDB ranks above
    the clade are looked through. A branch is narrowed to the common ancestor of its
    supporting nodes, so relatives PBDB says nothing about are not swept in with them.
    """
    verdicts = {}
    for node in reversed(list(walk(top))):
        if node.name in known and node.name not in ancestors:
            verdicts[node] = (clade in known[node.name], not clade in known[node.name])
        else:
            below = [verdicts[child] for child in node.children]
            verdicts[node] = (any(v[0] for v in below), any(v[1] for v in below))
    found, stack = [], list(top.children)
    while stack:
        node = stack.pop()
        inside, outside = verdicts[node]
        if inside and not outside:
            while node.name not in known:
                supported = [child for child in node.children if verdicts[child][0]]
                if len(supported) != 1:
                    break
                node = supported[0]
            found.append(node)
        elif inside:
            stack.extend(node.children)
    return found


def lineage_of(node, top):
    path = [node]
    while path[-1] is not top:
        path.append(path[-1].parent)
    return path[::-1]


def enclosing(top, members):
    """Where a clade holding `members` hangs, and which branches move into it.

    Members move on their own, leaving behind any relative that only shared a node with them.
    """
    if not members:
        return top, []
    paths = {member: lineage_of(member, top) for member in members}
    outermost = [m for m in paths if not any(other is not m and other in paths[m] for other in paths)]
    parents = [paths[m][:-1] for m in outermost]
    depth = 0
    while all(len(path) > depth + 1 for path in parents) and len({path[depth + 1] for path in parents}) == 1:
        depth += 1
    return parents[0][depth], outermost


def graft_fossil(chain, root, index, known):
    """Walk a PBDB lineage down the tree, adding the clades it is missing.

    A new clade is placed where the living branches that PBDB puts inside it already hang,
    and takes them in, which is what keeps birds inside Theropoda rather than beside it.
    """
    names = [record["nam"] for record in reversed(chain)]
    if "Animalia" not in names:
        return None
    current = find_below(root, "Metazoa", index)
    lineage = list(reversed(chain))[names.index("Animalia") + 1 :]
    for position, record in enumerate(lineage):
        name = record["nam"]
        found = current if current.name == name else find_below(current, name, index)
        if found:
            current = found
            continue
        leaf = position == len(lineage) - 1
        members = [] if leaf else members_of(current, name, set(names[: names.index(name)]), known)
        # A later step of the lineage already in the tree must end up inside this clade.
        later = (find_below(current, step["nam"], index) for step in lineage[position + 1 : -1])
        anchor = next((node for node in later if node), None)
        parent, moved = enclosing(current, members + ([anchor] if anchor else []))
        rank = PBDB_RANKS.get(record.get("rnk"), "clade")
        clade = Node(f"pbdb{record['oid'].split(':')[-1]}", name, rank, "pbdb")
        clade.fossil = fossil_range(record)
        for branch in moved:
            branch.detach()
            clade.add(branch)
        current = parent.add(clade)
        register(index, current)
    return current


def graft_catalogue(row, root, index):
    """Place by the catalogue's Linnaean ranks, adding a genus node where one is missing."""
    current = find_below(root, KINGDOM_NODES.get(row["kingdom"], row["kingdom"]), index) or find_below(root, "Eukaryota", index) or root
    for key, rank in (("phylum", "phylum"), ("class_name", "class"), ("order_name", "order"), ("family", "family"), ("genus", "genus")):
        name = row[key]
        if not name or current.name == name:
            continue
        found = find_below(current, name, index)
        if not found and rank in ("family", "genus"):
            found = current.add(Node(f"cat{rank}{name}{row['id']}", name, rank, "catalogue"))
            register(index, found)
        current = found or current
    return current


def build_tree(species):
    load = lambda name: json.loads((CACHE / f"{name}.json").read_text(encoding="utf-8"))
    matches, induced, info, pbdb = load("matches"), load("induced"), load("node_info"), load("pbdb")
    records, seeds = pbdb["records"], pbdb["seeds"]

    root = parse_newick(induced["newick"], info)
    by_id = {node.id: node for node in walk(root)}
    index = {}
    for node in walk(root):
        register(index, node)

    fossils, pending = [], []
    for row in species:
        seed = seeds.get(row["canonical_name"]) if row["is_extinct"] else None
        record = records.get(seed)
        prehistoric = record and (row["geological_era"] or float(record.get("lla") or 0) > HOLOCENE_START)
        taxon = pick_match(row, matches.get(row["canonical_name"], []))
        node = by_id.get(f"ott{taxon['ott_id']}") if taxon else None
        if prehistoric:
            if node:
                if node.children:
                    node = None
                else:
                    index[node.name].remove(node)
                    node.detach()
                    by_id.pop(node.id)
            fossils.append((row, pbdb_chain(seed, records)))
        elif node and not node.row:
            node.row = row
        else:
            pending.append(row)

    known = {}
    for name, seed in seeds.items():
        known[name] = {record["nam"] for record in pbdb_chain(seed, records)}
    for row, chain in fossils:
        node = graft_fossil(chain, root, index, known)
        if node and not node.row and not node.children:
            node.row, node.rank = row, "species"
            node.fossil = fossil_range(chain[0])
        else:
            pending.append(row)

    for row in pending:
        parent = graft_catalogue(row, root, index)
        leaf = parent.add(Node(f"sp{row['id']}", row["canonical_name"], "species", "catalogue"))
        leaf.row = row
        register(index, leaf)
    return root


def tidy(root):
    """Drop dead ends and unnamed nodes that no longer fork."""
    for node in reversed(list(walk(root))):
        parent = node.parent
        if not parent or node.row:
            continue
        if not node.children:
            node.detach()
        elif not node.name and len(node.children) == 1:
            child = node.children[0]
            child.detach()
            node.detach()
            parent.add(child)


def date_tree(root):
    """Median published age per clade, keeping the best studied where two cannot both be true."""
    ages = json.loads((CACHE / "node_ages.json").read_text(encoding="utf-8"))["node_ages"]
    candidates = []
    for node in walk(root):
        sources = ages.get(node.id)
        if sources and node.children:
            values = [source["age"] for source in sources]
            studies = len({source["source_id"].split("@")[0] for source in sources})
            candidates.append((node, [round(statistics.median(values), 2), round(min(values), 2), round(max(values), 2), studies]))
    candidates.sort(key=lambda entry: (-entry[1][3], -entry[0].species, entry[0].id))

    oldest_below, dropped = {}, 0
    for node, age in candidates:
        ancestors = []
        step = node.parent
        while step:
            ancestors.append(step)
            step = step.parent
        if age[0] < oldest_below.get(node, 0) or any(a.age and a.age[0] < age[0] for a in ancestors):
            dropped += 1
            continue
        node.age = age
        for ancestor in ancestors:
            oldest_below[ancestor] = max(oldest_below.get(ancestor, 0), age[0])
    return dropped


def summarise(root):
    for node in reversed(list(walk(root))):
        if node.row and not node.children:
            node.name = node.row["canonical_name"]
        if node.row:
            node.species = 1
            node.extinct = bool(node.row["is_extinct"])
            node.best = node.row if node.row["image_url"] else None
        if node.children:
            node.species += sum(child.species for child in node.children)
            node.extinct = all(child.extinct for child in node.children) and (not node.row or node.extinct)
            pictured = [child.best for child in node.children if child.best]
            own = [node.best] if node.best else []
            node.best = max(own + pictured, key=lambda row: row["popularity_score"] or 0, default=None)
            node.children.sort(key=lambda child: (-child.species, child.name or "~", child.id))


def label_of(node):
    """A readable stand-in for a clade nobody has named: its two largest named members."""
    if node.name:
        return node.name
    names = []
    for child in node.children:
        step = child
        while not step.name and step.children:
            step = step.children[0]
        if step.name:
            names.append(step.name)
        if len(names) == 2:
            break
    return " and ".join(names) + (" line" if len(names) == 1 else " clade")


def assign_chunks(root):
    """Group descendants into files of about CHUNK_LIMIT records each."""
    owners = [None]
    pending = {}
    cuts = set()
    for node in reversed(list(walk(root))):
        total = len(node.children) + sum(pending[child] for child in node.children)
        for child in sorted(node.children, key=lambda child: -pending[child]):
            if total <= CHUNK_LIMIT or pending[child] == 0:
                break
            total -= pending[child]
            cuts.add(child)
        pending[node] = total

    root.chunk = 0
    stack = [(root, 0)]
    while stack:
        node, chunk = stack.pop()
        for child in node.children:
            child.chunk = chunk
            below = chunk
            if child in cuts:
                below = len(owners)
                owners.append([child.id, chunk])
            stack.append((child, below))
    return owners


def record_of(node, owner_chunk):
    record = {"n": label_of(node), "r": node.rank, "s": node.species}
    if node.parent:
        record["p"] = node.parent.id
    if not node.name:
        record["u"] = 1
    if node.children:
        record["k"] = [child.id for child in node.children]
    if node.id in owner_chunk:
        record["c"] = owner_chunk[node.id]
    if node.age:
        record["a"] = node.age
    if node.fossil:
        record["f"] = node.fossil
    if node.extinct:
        record["x"] = 1
    if node.source != "opentree":
        record["o"] = node.source
    if node.row:
        record["sp"] = node.row["id"]
        if node.row["common_name"]:
            record["cn"] = node.row["common_name"]
    if node.best:
        record["img"] = node.best["image_url"]
    return record


def write(root, owners):
    owner_chunk = {owner[0]: chunk for chunk, owner in enumerate(owners) if owner}
    chunks = [{} for _ in owners]
    index = []
    chunks[0][root.id] = record_of(root, owner_chunk)
    for node in walk(root):
        if node.parent:
            chunks[node.chunk][node.id] = record_of(node, owner_chunk)
        if node.name:
            common = node.row["common_name"] if node.row else None
            index.append([node.id, node.name, node.rank, node.chunk, common or ""])
    index.sort(key=lambda entry: (entry[2] == "species", entry[1]))

    shutil.rmtree(OUTPUT, ignore_errors=True)
    OUTPUT.mkdir(parents=True)
    dump = lambda name, value: (OUTPUT / name).write_text(json.dumps(value, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    for number, chunk in enumerate(chunks):
        dump(f"{number}.json", chunk)
    dump("index.json", index)
    dump("manifest.json", {"root": root.id, "owners": owners})


def main():
    species = catalogue()
    root = build_tree(species)
    tidy(root)
    root.name, root.rank = "Life", "root"
    summarise(root)
    dropped = date_tree(root)
    owners = assign_chunks(root)
    write(root, owners)

    nodes = list(walk(root))
    placed = sum(1 for node in nodes if node.row)
    size = sum(path.stat().st_size for path in OUTPUT.iterdir()) / 1e6
    print(f"{placed} of {len(species)} species, {len(nodes)} nodes, {sum(1 for n in nodes if n.age)} dated"
          f" ({dropped} conflicting ages removed), {len(owners)} chunks, {size:.1f} MB")


if __name__ == "__main__":
    main()
