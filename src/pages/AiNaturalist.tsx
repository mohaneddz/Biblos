import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { HelpCircle, X } from "lucide-react";
import { AiNaturalistPanel } from "../components/AiNaturalistPanel";
import { PageHeader } from "../components/PageHeader";
import { getSettings } from "../services/cache";

export default function AiNaturalist() {
  const [searchParams] = useSearchParams();
  const species = searchParams.get("species") ?? "";
  const settings = getSettings();
  const [showHelp, setShowHelp] = useState(false);

  return (
    <div className="page-frame h-full min-h-0 flex flex-col gap-4 overflow-hidden">
      <PageHeader
        eyebrow="LOCAL NATURALIST COMPANION"
        title="AI Naturalist"
        description="Ask biological, taxonomic, or ecological questions grounded in your local Biblos Zoes species index. Model suggestions are distinguished from verified catalog records."
        storageKey="ai-naturalist"
        actions={
          <button
            type="button"
            onClick={() => setShowHelp(true)}
            className="ghost-button !rounded-lg !min-h-8 !px-3 text-xs"
          >
            <HelpCircle className="h-3.5 w-3.5" /> How it works
          </button>
        }
      />

      {settings.aiEnabled ? (
        <div className="flex-1 min-h-0 flex flex-col">
          <AiNaturalistPanel
            initialPrompt={species ? `Tell me about ${species}` : ""}
            speciesName={species}
          />
        </div>
      ) : (
        <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
          <div className="warning-banner">
            AI Naturalist is currently disabled in Settings. Re-enable local AI features in Settings to use this workspace.
          </div>
        </section>
      )}

      {showHelp && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-fade-in"
          onClick={() => setShowHelp(false)}
        >
          <div
            className="w-full max-w-lg overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 text-[var(--ink-primary)] shadow-2xl animate-zoom-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-3">
              <h2 className="text-lg font-extrabold">How AI Naturalist Works</h2>
              <button
                type="button"
                onClick={() => setShowHelp(false)}
                className="text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-xs leading-6 text-[var(--ink-secondary)]">
              <div>
                <span className="eyebrow-label block mb-1">Active Model</span>
                <p className="font-bold text-[var(--ink-primary)]">{settings.aiModel}</p>
                <p className="mt-0.5">
                  Requests execute locally via Tauri so your Groq API key stays on your machine.
                </p>
              </div>
              <div>
                <span className="eyebrow-label block mb-1">Local Grounded Retrieval</span>
                <p>
                  Before answering, Biblos searches your local species catalog, taxonomy tree, and biome records and attaches the matched entries as grounding context.
                </p>
              </div>
              <div>
                <span className="eyebrow-label block mb-1">Example Questions</span>
                <ul className="list-disc pl-4 space-y-1">
                  <li>Compare adaptations between Snow Leopard and African Lion.</li>
                  <li>Which prehistoric marine reptiles lived during the Jurassic?</li>
                  <li>Explain how octopus chromatophores work and cite local records.</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
