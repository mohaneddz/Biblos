import { useEffect, useRef, useState } from "react";
import { Download } from "lucide-react";
import {
  installLocalTrellis,
  TRELLIS_DRAFT_STEPS,
  TRELLIS_FULL_STEPS,
  type InstallStep,
  type LocalTrellis,
  type LocalTrellisChoices,
} from "../../services/models/localModeller";
import { reasonOf, type ModelFailure } from "../../services/models/modelError";
import { MODEL_FAILURES } from "./modelWords";

function installWords(step: InstallStep): string {
  return step.stage === "environment"
    ? "Fetching TRELLIS.2 CUDA runtime"
    : `Fetching Q8 weights, ${Math.floor(step.share * 100)}%`;
}

function InstallTrellis({ onInstalled }: { onInstalled: () => void }) {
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
      await installLocalTrellis((next) => !controller.signal.aborted && setStep(next), controller.signal);
      if (!controller.signal.aborted) onInstalled();
    } catch (error) {
      console.warn("Local TRELLIS.2 install failed", error);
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
          : "Downloads the standalone TRELLIS.2 CUDA engine + Q8 GGUF weights (~10 GB). After that it builds PBR meshes 100% offline."}
        {failure && failure !== "cancelled" && (
          <span role="alert" className="mt-1 block font-medium text-[var(--accent-primary)]">
            {MODEL_FAILURES[failure]}
          </span>
        )}
      </p>
      {step ? (
        <span className="flex items-center gap-3">
          <span role="status" className="text-[0.92rem] font-medium tabular-nums">
            {installWords(step)}
          </span>
          <button type="button" className="ghost-button" onClick={() => running.current?.abort()}>
            Stop
          </button>
        </span>
      ) : (
        <button type="button" className="ghost-button" onClick={() => void install()}>
          <Download className="h-4 w-4" /> Install TRELLIS.2
        </button>
      )}
    </div>
  );
}

export function LocalTrellisPanel({
  trellis,
  choices,
  onChoose,
  onInstalled,
}: {
  trellis: LocalTrellis;
  choices: LocalTrellisChoices;
  onChoose: (choices: LocalTrellisChoices) => void;
  onInstalled: () => void;
}) {
  if (!trellis.graphicsCard) return <p className="text-[0.92rem]">{MODEL_FAILURES.noGraphicsCard}</p>;
  if (!trellis.installed) return <InstallTrellis onInstalled={onInstalled} />;

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
      <div className="flex items-center gap-3">
        <span className="text-[0.9rem] font-semibold">Resolution:</span>
        <div className="inline-flex rounded-md border border-[var(--border-strong)] p-0.5 text-[0.84rem]">
          <button
            type="button"
            onClick={() => onChoose({ ...choices, res: 512 })}
            className={`cursor-pointer rounded px-3 py-1 transition ${
              choices.res === 512
                ? "bg-[var(--accent-primary)] font-medium text-white"
                : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            }`}
          >
            512 · Balanced
          </button>
          <button
            type="button"
            disabled={!trellis.highResReady}
            title={trellis.highResReady ? "1024 cascade (~300K faces, 2K PBR atlas)" : "High-res weights not downloaded"}
            onClick={() => onChoose({ ...choices, res: 1024 })}
            className={`cursor-pointer rounded px-3 py-1 transition disabled:cursor-not-allowed disabled:opacity-40 ${
              choices.res === 1024
                ? "bg-[var(--accent-primary)] font-medium text-white"
                : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            }`}
          >
            1024 · High detail
          </button>
        </div>
      </div>

      <label className="flex cursor-pointer items-center gap-2.5 text-[0.9rem]">
        <input
          type="checkbox"
          checked={choices.steps === TRELLIS_DRAFT_STEPS}
          onChange={(event) =>
            onChoose({
              ...choices,
              steps: event.target.checked ? TRELLIS_DRAFT_STEPS : TRELLIS_FULL_STEPS,
            })
          }
          className="accent-[var(--accent-primary)]"
        />
        Quick draft (8 steps)
      </label>
    </div>
  );
}
