import { useState, type FormEvent } from "react";
import { ArrowUpRight } from "lucide-react";
import { getSettings, updateSettings } from "../../services/cache";
import { openExternal } from "../../services/openExternal";
import { reasonOf } from "../../services/models/modelError";
import { checkHuggingFaceToken } from "../../services/models/modelMaker";
import { checkSketchfabToken } from "../../services/models/sketchfab";
import { checkTripoKey } from "../../services/models/tripo";

type Service = {
  setting: "sketchfabToken" | "huggingFaceToken" | "tripoApiKey";
  label: string;
  why: string;
  page: string;
  check: (key: string) => Promise<string>;
};

export const MODEL_SERVICES = {
  sketchfab: {
    setting: "sketchfabToken",
    label: "Sketchfab API token",
    why: "Searching and viewing need no account. Sketchfab asks for a free one to download.",
    page: "https://sketchfab.com/settings/password",
    check: checkSketchfabToken,
  },
  huggingFace: {
    setting: "huggingFaceToken",
    label: "Hugging Face token",
    why: "Free accounts get five minutes of model building a day instead of two. A read token is enough.",
    page: "https://huggingface.co/settings/tokens",
    check: checkHuggingFaceToken,
  },
  tripo: {
    setting: "tripoApiKey",
    label: "Tripo API key",
    why: "Each model costs about 40 credits from your Tripo account.",
    page: "https://developers.tripo3d.com",
    check: checkTripoKey,
  },
} satisfies Record<string, Service>;

type Check = { status: "idle" | "checking" | "good" | "bad"; message: string };

export function ServiceKey({ service, onReady }: { service: keyof typeof MODEL_SERVICES; onReady?: () => void }) {
  const { setting, label, why, page, check }: Service = MODEL_SERVICES[service];
  const [value, setValue] = useState(() => getSettings()[setting] ?? "");
  const [state, setState] = useState<Check>({ status: "idle", message: "" });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const key = value.trim();
    if (!key) {
      updateSettings({ [setting]: "" });
      setState({ status: "idle", message: "Removed." });
      return;
    }
    setState({ status: "checking", message: "Checking" });
    try {
      const account = await check(key);
      updateSettings({ [setting]: key });
      setState({ status: "good", message: `Connected: ${account}.` });
      onReady?.();
    } catch (error) {
      const refused = reasonOf(error) === "badToken";
      const desktopOnly = reasonOf(error) === "desktopOnly";
      setState({ status: "bad", message: refused ? "The key was refused." : desktopOnly ? "This key can only be checked in the desktop app." : "Could not reach the service." });
    }
  };

  return (
    <form onSubmit={(event) => void submit(event)}>
      <label className="block">
        <span className="font-semibold">{label}</span>
        <span className="mt-1 flex items-end gap-4">
          <input type="password" autoComplete="off" value={value} onChange={(event) => setValue(event.target.value)} className="line-input" />
          <button type="submit" disabled={state.status === "checking"} className="ghost-button shrink-0">
            {state.status === "checking" ? "Checking" : "Connect"}
          </button>
        </span>
      </label>
      <p role="status" className={`mt-2 text-[0.88rem] ${state.status === "bad" ? "font-medium text-[var(--accent-primary)]" : state.status === "good" ? "font-medium text-[var(--accent-eucalyptus-deep)]" : "text-[var(--ink-muted)]"}`}>
        {state.message || why}{" "}
        <button type="button" onClick={() => void openExternal(page)} className="inline-flex cursor-pointer items-center gap-1 underline underline-offset-4">
          Get a key <ArrowUpRight className="h-3 w-3" />
        </button>
      </p>
    </form>
  );
}
