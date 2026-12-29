import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { HelpCircle, X } from "lucide-react";
import { AiNaturalistPanel } from "../components/AiNaturalistPanel";
import { assetUrl } from "../services/assetPackLoader";
import { getSettings } from "../services/cache";

export default function AiNaturalist() {
  const [searchParams] = useSearchParams();
  const species = searchParams.get("species") ?? "";
  const settings = getSettings();
  const [showHelp, setShowHelp] = useState(false);

  return (
    <div className="page-frame h-full min-h-0 flex flex-col gap-4 overflow-hidden">
      {/* Compact Nocturnal Microcosm Header (per slots.json ai_naturalist.header) */}
      <section className="relative overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[#101814] px-6 py-4 text-[#F2F0E6] shrink-0">
        <img
          src={assetUrl("hero/microcosm")}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-right opacity-55"
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "linear-gradient(90deg, #101814 0%, rgba(16,24,20,0.92) 45%, rgba(16,24,20,0.25) 100%)",
          }}
        />
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-[0.65rem] font-bold uppercase tracking-[0.2em] text-[#A5B8A2]">
              Local Naturalist Companion
            </span>
            <h1 className="mt-0.5 text-2xl sm:text-3xl font-extrabold tracking-[-0.025em] text-[#F2F0E6]">
              AI Naturalist
            </h1>
            <p className="mt-1 max-w-xl text-xs leading-relaxed text-[#E6E3D6]/80">
              Ask biological, taxonomic, or ecological questions grounded in your local Biblos Zoes species index.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowHelp(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-black/35 px-3 py-1.5 text-xs font-semibold text-[#F2F0E6] backdrop-blur-sm hover:bg-white/12 transition cursor-pointer"
          >
            <HelpCircle className="h-3.5 w-3.5" /> How it works
          </button>
        </div>
      </section>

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
                  Before answering, Biblos searches your local species catalog, taxonomy tree, and biome records and attaches matched entries as grounding context.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
