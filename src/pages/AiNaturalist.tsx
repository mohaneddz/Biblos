import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AiNaturalistPanel } from "../components/AiNaturalistPanel";
import { Dialog } from "../components/Dialog";
import { assetUrl } from "../services/assetPackLoader";
import { getSettings } from "../services/cache";

export default function AiNaturalist() {
  const [searchParams] = useSearchParams();
  const species = searchParams.get("species") ?? "";
  const settings = getSettings();
  const [showHelp, setShowHelp] = useState(false);

  if (!settings.aiEnabled) {
    return (
      <div className="flex flex-col items-center px-6 py-20 text-center">
        <img src={assetUrl("engraving/bird")} alt="" className="engraving-ink h-52" />
        <h1 className="section-heading mt-8">The Naturalist is resting</h1>
        <p className="mt-3 max-w-[26rem] text-[var(--ink-secondary)]">It is switched off. You can turn it on again in Settings.</p>
        <Link to="/settings" className="primary-button mt-6">
          Open Settings
        </Link>
      </div>
    );
  }

  return (
    <>
      <AiNaturalistPanel initialPrompt={species ? `Tell me about ${species}` : ""} speciesName={species} onHelp={() => setShowHelp(true)} />
      {showHelp && (
        <Dialog title="How the Naturalist answers" onClose={() => setShowHelp(false)}>
          <div className="grid gap-4 leading-relaxed text-[var(--ink-secondary)]">
            <p>Before it answers, Biblos searches your catalogue, the Tree of Life and the habitats, and hands over whatever matches. Those records are listed under each reply.</p>
            <p>
              Your question and those records are sent to Groq, which runs the model <strong className="font-semibold text-[var(--ink-primary)]">{settings.aiModel}</strong>. Your key goes straight from this computer to Groq.
            </p>
            <p>It can still be wrong. Check anything that matters against the species page.</p>
          </div>
        </Dialog>
      )}
    </>
  );
}
