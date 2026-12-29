import { useEffect, useRef, useState } from "react";
import { Download } from "lucide-react";
import { DETAIL_LEVELS, DRAFT_STEPS, FULL_STEPS, installLocalModeller, splatFileBytes, type InstallStep, type LocalChoices, type LocalModeller } from "../../services/models/localModeller";
import { reasonOf, type ModelFailure } from "../../services/models/modelError";
import { MODEL_FAILURES, sizeWords } from "./modelWords";

const DETAIL_WORDS = ["Sketch", "Light", "Fair", "Fine", "Very fine", "Finest"];

function installWords(step: InstallStep): string {
  return step.stage === "environment" ? "Installing PyTorch" : `Fetching the model, ${Math.floor(step.share * 100)}%`;
}

function Install({ onInstalled }: { onInstalled: () => void }) {
  const [step, setStep] = useState<InstallStep | null>(null);
  const [failure, setFailure] = useState<ModelFailure | null>(null);
  const running = useRef<AbortController | null>(null);

  useEffect(() => () => running.current?.abort(), []);

  const install = async () => {
    const controller = new AbortController();
    running.current = controller;
    setFailure(null);
    setStep({ stage: "environment" });
    try {
      await installLocalModeller((next) => !controller.signal.aborted && setStep(next), controller.signal);
      if (!controller.signal.aborted) onInstalled();
    } catch (error) {
      console.warn("Local modeller install failed", error);
      setFailure(reasonOf(error));
    } finally {
      setStep(null);
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
      <p className="max-w-[30rem] text-[0.92rem] leading-relaxed">
        {step
          ? "You can stop at any time. The next try carries on from here. Closing this window stops it too."
          : "Needs a one-time download of about 7 GB, and 8 GB of disk space. After that it works without a connection."}
        {failure && failure !== "cancelled" && <span role="alert" className="mt-1 block font-medium text-[var(--accent-primary)]">{MODEL_FAILURES[failure]}</span>}
      </p>
      {step ? (
        <span className="flex items-center gap-3">
          <span role="status" className="text-[0.92rem] font-medium tabular-nums">{installWords(step)}</span>
          <button type="button" className="ghost-button" onClick={() => running.current?.abort()}>
            Stop
          </button>
        </span>
      ) : (
        <button type="button" className="ghost-button" onClick={() => void install()}>
          <Download className="h-4 w-4" /> Install
        </button>
      )}
    </div>
  );
}

/** Everything the local method asks for: its installation first, then how much detail to build. */
export function LocalModellerPanel({ modeller, choices, onChoose, onInstalled }: { modeller: LocalModeller; choices: LocalChoices; onChoose: (choices: LocalChoices) => void; onInstalled: () => void }) {
  if (!modeller.graphicsCard) return <p className="text-[0.92rem]">{MODEL_FAILURES.noGraphicsCard}</p>;
  if (!modeller.installed && !modeller.installerFound) {
    return (
      <p className="text-[0.92rem] leading-relaxed">
        The installer needs uv. Run <code className="select-all rounded bg-[var(--bg-surface-muted)] px-1.5 py-0.5">winget install astral-sh.uv</code> in a terminal, then start Biblos again.
      </p>
    );
  }
  if (!modeller.installed) return <Install onInstalled={onInstalled} />;

  const level = Math.max(0, DETAIL_LEVELS.indexOf(choices.splats));
  return (
    <div className="grid gap-x-10 gap-y-5 sm:grid-cols-[1fr_auto]">
      <label className="block">
        <span className="flex items-baseline justify-between gap-4">
          <span className="font-semibold">Detail: {DETAIL_WORDS[level]}</span>
          <span className="text-[0.84rem] tabular-nums text-[var(--ink-muted)]">
            {choices.splats.toLocaleString()} splats, {sizeWords(splatFileBytes(choices.splats))}
          </span>
        </span>
        <input
          type="range"
          min={0}
          max={DETAIL_LEVELS.length - 1}
          value={level}
          aria-valuetext={`${DETAIL_WORDS[level]}, ${choices.splats.toLocaleString()} splats`}
          onChange={(event) => onChoose({ ...choices, splats: DETAIL_LEVELS[Number(event.target.value)] })}
          className="mt-2 w-full cursor-pointer accent-[var(--accent-primary)]"
        />
      </label>
      <label className="flex cursor-pointer items-center gap-2.5 self-center text-[0.92rem]">
        <input type="checkbox" checked={choices.steps === DRAFT_STEPS} onChange={(event) => onChoose({ ...choices, steps: event.target.checked ? DRAFT_STEPS : FULL_STEPS })} className="accent-[var(--accent-primary)]" />
        Quick draft
      </label>
    </div>
  );
}
