import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, X } from "lucide-react";
import { BRANCH_FACTS } from "../../data/branchFacts";
import { findNodePath, treeOfLife, type TreeNode } from "../../data/treeOfLife";
import { previewAnimalFromHit, searchSpeciesLocal } from "../../services/speciesStore";
import type { LocalSearchFilters, SpeciesSearchHit } from "../../types/speciesStore";
import { countAllDescendants } from "../../utils/treeLayout";
import { SpeciesImage } from "../SpeciesImage";

const THREATENED = ["Vulnerable", "Endangered", "Critically Endangered"];

type BranchRecord = { species: number; threatened: number; extinct: number; notable: SpeciesSearchHit[] };

const records = new Map<string, Promise<BranchRecord>>();

async function readBranch(filters: LocalSearchFilters): Promise<BranchRecord> {
  const ask = (extra: Partial<LocalSearchFilters>, limit: number) => searchSpeciesLocal("", limit, 0, { ...filters, ...extra });
  const [all, extinct, ...threatened] = await Promise.all([
    ask({}, 3),
    ask({ extinctOnly: true }, 1),
    ...THREATENED.map((conservationStatus) => ask({ conservationStatus }, 1)),
  ]);
  return {
    species: all.total_count ?? all.hits.length,
    extinct: extinct.total_count ?? extinct.hits.length,
    threatened: threatened.reduce((sum, response) => sum + (response.total_count ?? response.hits.length), 0),
    notable: all.hits,
  };
}

/** Counts from the catalogue, for branches that map onto indexed species. */
function useBranchRecord(node: TreeNode) {
  const [result, setResult] = useState<{ id: string; record: BranchRecord } | null>(null);

  useEffect(() => {
    if (node.id !== "life" && !node.scope) return;
    let current = true;
    const pending = records.get(node.id) ?? readBranch({ realm: "All", ...node.scope });
    records.set(node.id, pending);
    pending.then(
      (record) => current && setResult({ id: node.id, record }),
      () => records.delete(node.id),
    );
    return () => {
      current = false;
    };
  }, [node]);

  return result?.id === node.id ? result.record : null;
}

export function FieldNotes({ node, onClose }: { node: TreeNode; onClose: () => void }) {
  const record = useBranchRecord(node);
  const [factIndex, setFactIndex] = useState(0);
  const facts = BRANCH_FACTS[node.id] ?? [];
  const branches = countAllDescendants(node);
  const steps = (findNodePath(treeOfLife, node.id)?.length ?? 1) - 1;

  const stats: [string, number][] = record?.species
    ? [
        ["species on record", record.species],
        ["threatened", record.threatened],
        ["extinct", record.extinct],
      ]
    : [];
  stats.push(branches > 0 ? ["branches inside", branches] : ["steps from the root", steps]);

  return (
    <aside aria-label={`Field notes on ${node.label}`} className="reveal-in rounded-2xl bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-panel)] ring-1 ring-[var(--border-strong)]">
      <header className="flex items-start justify-between gap-3">
        <h2 className="font-display text-[1.25rem] font-medium leading-tight">Field notes on {node.label}</h2>
        <button type="button" onClick={onClose} aria-label="Close field notes" className="quiet-button -mr-2 -mt-1 shrink-0">
          <X className="h-4 w-4" />
        </button>
      </header>

      {facts.length > 0 && (
        <>
          <p aria-live="polite" className="mt-3 min-h-[4.9rem] font-display text-[1.08rem] leading-relaxed text-pretty">
            {facts[factIndex % facts.length]}
          </p>
          {facts.length > 1 && (
            <button type="button" onClick={() => setFactIndex((index) => index + 1)} className="text-link text-[0.86rem]">
              Another fact <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </>
      )}

      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-[var(--border-strong)] pt-4">
        {stats.map(([label, value]) => (
          <div key={label} className="flex flex-col-reverse">
            <dt className="text-[0.78rem] text-[var(--ink-muted)]">{label}</dt>
            <dd className="font-display text-[1.6rem] font-medium leading-none tabular-nums">{value.toLocaleString()}</dd>
          </div>
        ))}
      </dl>

      {record && record.notable.length > 0 && (
        <div className="mt-4 border-t border-[var(--border-strong)] pt-4">
          <h3 className="text-[0.82rem] text-[var(--ink-muted)]">Best known in this branch</h3>
          <ul className="mt-2 grid grid-cols-3 gap-3">
            {record.notable.map((hit) => {
              const animal = previewAnimalFromHit(hit);
              return (
                <li key={hit.id}>
                  <Link to={`/species/${hit.id}`} state={{ preview: animal }} className="group block">
                    <span className="block aspect-square overflow-hidden rounded-xl bg-[var(--bg-surface-muted)]">
                      <SpeciesImage animal={animal} className="h-full w-full" />
                    </span>
                    <span className="mt-1.5 line-clamp-2 text-[0.78rem] leading-snug group-hover:text-[var(--accent-primary)]">{animal.commonName}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </aside>
  );
}
