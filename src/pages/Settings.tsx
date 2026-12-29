import { useEffect, useState, type ReactNode } from "react";
import { invoke } from "@tauri-apps/api/core";
import { clearSpeciesCache, clearLookupSpeciesCache, clearLibraryData, factoryReset, getBookmarkedSpecies, getFavorites, getRecentlyViewedIds, getSettings, updateSettings, getHiddenSpecies, clearHiddenSpecies } from "../services/cache";
import { applyTheme, getStoredTheme, subscribeTheme, type BiblosTheme } from "../services/themeService";
import {
  DEFAULT_GROQ_MODEL,
  GROQ_CHAT_MODELS,
  getGroqModelInfo,
  isChatCompletionModelId,
  normalizeGroqModel,
} from "../data/groqModels";
import type { AppSettings } from "../types/animal";
import { ServiceKey } from "../components/models/ServiceKey";
import { confirmService } from "../services/confirmService";
import { toastService } from "../services/toastService";
import { FloraBand } from "../components/living/FloraBand";
import { modelIcon } from "../components/optionIcons";
import { Select } from "../components/Select";
import { listOut } from "../utils/measures";

type KeyTestState = {
  status: "idle" | "testing" | "ok" | "error";
  message: string;
};

const THEMES: { id: BiblosTheme; name: string; sky: string; sun: string; ground: string; haze: string; sunClass: string }[] = [
  { id: "light", name: "Daylight", sky: "linear-gradient(#F3E3BE, #EFEBDD)", sun: "#E7A24B", ground: "#3D5A41", haze: "#A3BA9B", sunClass: "right-[22%] top-7 h-14 w-14" },
  { id: "dark", name: "Nightfall", sky: "linear-gradient(#0B1420, #14251F)", sun: "#E9E4CF", ground: "#070D0A", haze: "#294236", sunClass: "left-[20%] top-6 h-11 w-11" },
];

function Section({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <section className="grid gap-x-16 gap-y-5 border-t border-[var(--border-hairline)] py-11 first:border-t-0 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <div>
        <h2 className="font-display text-[1.55rem] font-medium leading-tight">{title}</h2>
        <p className="mt-2 text-[0.92rem] leading-relaxed text-[var(--ink-muted)]">{note}</p>
      </div>
      <div>{children}</div>
    </section>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (next: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-6">
      <span className="font-semibold">{label}</span>
      <input type="checkbox" role="switch" checked={checked} onChange={(event) => onChange(event.target.checked)} className="leaf-switch" />
    </label>
  );
}

type KeyFieldProps = {
  label: string;
  value: string;
  placeholder: string;
  hint: string;
  test: KeyTestState;
  onChange: (value: string) => void;
  onTest: () => void;
};

function KeyField({ label, value, placeholder, hint, test, onChange, onTest }: KeyFieldProps) {
  return (
    <div>
      <label className="block">
        <span className="font-semibold">{label}</span>
        <span className="mt-1 flex items-end gap-4">
          <input type="password" value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className="line-input" />
          <button type="button" onClick={onTest} disabled={test.status === "testing"} className="ghost-button shrink-0">
            {test.status === "testing" ? "Testing" : "Test key"}
          </button>
        </span>
      </label>
      <p role="status" className={`mt-2 text-[0.88rem] ${test.status === "error" ? "font-medium text-[var(--accent-primary)]" : test.status === "ok" ? "font-medium text-[var(--accent-eucalyptus-deep)]" : "text-[var(--ink-muted)]"}`}>
        {test.message || hint}
      </p>
    </div>
  );
}

export default function Settings() {
  const [settings, setSettings] = useState<AppSettings>(() => getSettings());
  const [theme, setTheme] = useState<BiblosTheme>(() => getStoredTheme());
  const [groqTest, setGroqTest] = useState<KeyTestState>({ status: "idle", message: "" });
  const [liveGroqModels, setLiveGroqModels] = useState<string[]>([]);
  const [youtubeTest, setYoutubeTest] = useState<KeyTestState>({ status: "idle", message: "" });
  const [, setVersion] = useState(0);

  useEffect(() => {
    const unsub = subscribeTheme(setTheme);
    const handler = () => setVersion((v) => v + 1);
    window.addEventListener("biblos-cache-updated", handler);
    return () => {
      unsub();
      window.removeEventListener("biblos-cache-updated", handler);
    };
  }, []);

  function apply(partial: Partial<AppSettings>) {
    setSettings(updateSettings(partial));
  }

  async function testGroqKey() {
    setGroqTest({ status: "testing", message: "Testing Groq API connection..." });
    const trimmedKey = settings.groqApiKey.trim();

    try {
      if (trimmedKey) {
        const res = await fetch("https://api.groq.com/openai/v1/models", {
          headers: {
            Authorization: `Bearer ${trimmedKey}`,
            Accept: "application/json",
          },
        });
        if (!res.ok) {
          const body = await res.text().catch(() => "");
          const msg = `Groq rejected key (HTTP ${res.status})${body ? `: ${body.slice(0, 120)}` : ""}`;
          setGroqTest({ status: "error", message: msg });
          toastService.error("Groq API key test failed");
          return;
        }
        const data = (await res.json()) as { data?: Array<{ id?: string }> };
        const liveIds = Array.isArray(data.data)
          ? data.data
              .map((m) => (typeof m?.id === "string" ? m.id : ""))
              .filter(isChatCompletionModelId)
              .sort()
          : [];
        setLiveGroqModels(liveIds);
        const msg = `The key works. ${liveIds.length} chat models are available.`;
        setGroqTest({ status: "ok", message: msg });
        toastService.success("Groq API key works!");
        return;
      }

      if (typeof window !== "undefined" && "__TAURI_INTERNALS__" in window) {
        const hasEnv = await invoke<boolean>("has_groq_env_key");
        if (!hasEnv) {
          setGroqTest({ status: "error", message: "No Groq API key entered and no .env GROQ_API_KEY found." });
          return;
        }
        await invoke<string>("ask_ai_naturalist", {
          question: "Reply with OK",
          history: [],
          context: "",
          groqApiKey: null,
          model: normalizeGroqModel(settings.aiModel) || DEFAULT_GROQ_MODEL,
        });
        setGroqTest({ status: "ok", message: "The key in .env works." });
        toastService.success("Groq .env key works!");
        return;
      }

      setGroqTest({ status: "error", message: "Enter a Groq API key first to test it." });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setGroqTest({ status: "error", message: `Connection failed: ${msg}` });
      toastService.error("Groq API key test failed");
    }
  }

  async function testYoutubeKey() {
    const trimmedKey = (settings.youtubeApiKey ?? "").trim();
    if (!trimmedKey) {
      setYoutubeTest({ status: "error", message: "Enter a YouTube Data API v3 key first to test it." });
      return;
    }

    setYoutubeTest({ status: "testing", message: "Testing YouTube Data API v3 key..." });
    try {
      const url = `https://www.googleapis.com/youtube/v3/search?part=id&q=wildlife&type=video&maxResults=1&key=${encodeURIComponent(trimmedKey)}`;
      const res = await fetch(url, { headers: { Accept: "application/json" } });
      const data = (await res.json().catch(() => ({}))) as {
        items?: unknown[];
        error?: { message?: string };
      };
      if (!res.ok) {
        const reason = data?.error?.message || `HTTP ${res.status}`;
        setYoutubeTest({ status: "error", message: `YouTube rejected key: ${reason}` });
        toastService.error("YouTube API key test failed");
        return;
      }
      setYoutubeTest({ status: "ok", message: "The key works." });
      toastService.success("YouTube API key works!");
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setYoutubeTest({ status: "error", message: `Connection failed: ${msg}` });
      toastService.error("YouTube API key test failed");
    }
  }

  const kept = [
    [getFavorites().length, "favorites"],
    [getBookmarkedSpecies().length, "bookmarks"],
    [getRecentlyViewedIds().length, "recently viewed"],
    [getHiddenSpecies().length, "hidden"],
  ] as const;
  const extraModels = liveGroqModels.filter((id) => !GROQ_CHAT_MODELS.some((model) => model.id === id));
  const modelInfo = getGroqModelInfo(settings.aiModel);

  const cleanUps: [string, string, () => void][] = [
    ["Forget looked-up species", "Species fetched online are removed. The bundled catalogue stays.", clearLookupSpeciesCache],
    ["Forget all cached profiles", "Every saved profile is removed and fetched again when needed.", clearSpeciesCache],
    ["Empty your collection", "Favorites, bookmarks and history are removed.", clearLibraryData],
    ["Bring back hidden species", "Everything you hid returns to the catalogue.", clearHiddenSpecies],
  ];

  return (
    <div>
      <header className="relative overflow-clip px-6 pb-20 pt-8 sm:px-10 lg:px-14">
        <div className="absolute inset-0">
          <FloraBand kind="grass" seed={23} ground="var(--settings-ground)" haze="#9DAF92" rise={72} low={0.45} soil={10} />
        </div>
        <h1 className="relative font-display text-[clamp(2.6rem,4.6vw,4.4rem)] font-medium leading-[0.96] tracking-[-0.028em]">Settings</h1>
      </header>

      <div className="grid max-w-[80rem] px-6 pb-24 pt-4 sm:px-10 lg:px-14">
        <Section title="Light" note="Read by day or by night.">
          <div className="grid gap-6 sm:grid-cols-2">
            {THEMES.map(({ id, name, sky, sun, ground, haze, sunClass }) => (
              <button key={id} type="button" aria-pressed={theme === id} onClick={() => applyTheme(id)} className="group cursor-pointer text-left">
                <span className={`theme-scene relative block h-44 overflow-hidden ${theme === id ? "is-chosen" : ""}`} style={{ background: sky }}>
                  <span className={`absolute rounded-full ${sunClass}`} style={{ background: sun }} />
                  <FloraBand kind="ferns" seed={id === "light" ? 12 : 19} ground={ground} haze={haze} rise={138} low={0.55} />
                </span>
                <span className={`mt-3 block font-display text-[1.2rem] font-medium group-hover:text-[var(--accent-primary)] ${theme === id ? "text-[var(--accent-primary)]" : ""}`}>{name}</span>
              </button>
            ))}
          </div>
        </Section>

        <Section title="Where records come from" note="How far Biblos goes to fill in a species.">
          <div role="radiogroup" className="grid gap-4">
            {(
              [
                ["mock", "This computer only", "Uses the catalogue on this computer and profiles you have already opened."],
                ["cached", "Saved profiles first", "Goes online only when you ask to refresh a record."],
                ["live", "Look online when needed", "Fetches from GBIF, iNaturalist and Wikipedia as you browse."],
              ] as const
            ).map(([value, label, detail]) => (
              <label key={value} className="flex cursor-pointer gap-4">
                <input type="radio" name="dataMode" value={value} checked={settings.dataMode === value} onChange={() => apply({ dataMode: value })} className="mt-1.5 h-4 w-4 accent-[var(--accent-primary)]" />
                <span>
                  <span className="block font-semibold">{label}</span>
                  <span className="text-[0.92rem] text-[var(--ink-secondary)]">{detail}</span>
                </span>
              </label>
            ))}
          </div>
        </Section>

        <Section title="The Naturalist" note="An assistant that answers from your catalogue. It runs on Groq.">
          <div className="grid gap-7">
            <Toggle label="Use the Naturalist" checked={settings.aiEnabled} onChange={(aiEnabled) => apply({ aiEnabled })} />
            <label className="grid gap-1.5">
              <span className="font-semibold">Model</span>
              <Select
                aria-label="Model"
                value={normalizeGroqModel(settings.aiModel)}
                options={[
                  ...GROQ_CHAT_MODELS.map((model) => ({ value: model.id, label: model.label, icon: modelIcon, group: "Recommended" })),
                  ...extraModels.map((id) => ({ value: id, label: id, icon: modelIcon, group: "Others on your account" })),
                ]}
                onChange={(aiModel) => apply({ aiModel })}
                className="max-w-lg"
              />
              <span className="text-[0.88rem] text-[var(--ink-muted)]">{modelInfo ? modelInfo.notes : "Not in the recommended list. Test your key to check it is available."}</span>
            </label>
            <KeyField
              label="Groq API key"
              value={settings.groqApiKey}
              placeholder="Leave empty to use GROQ_API_KEY from .env"
              hint="Kept on this computer."
              test={groqTest}
              onChange={(groqApiKey) => {
                apply({ groqApiKey });
                setGroqTest({ status: "idle", message: "" });
              }}
              onTest={() => void testGroqKey()}
            />
          </div>
        </Section>

        <Section title="Film" note="Documentaries on species pages come from YouTube.">
          <KeyField
            label="YouTube Data API key"
            value={settings.youtubeApiKey ?? ""}
            placeholder="Needed to play videos inside Biblos"
            hint="The free tier covers about 100 searches a day. Create a key in the Google Cloud Console."
            test={youtubeTest}
            onChange={(youtubeApiKey) => {
              apply({ youtubeApiKey });
              setYoutubeTest({ status: "idle", message: "" });
            }}
            onTest={() => void testYoutubeKey()}
          />
        </Section>

        <Section title="3D models" note="Scans from open collections, and models built from photos.">
          <div className="grid gap-9">
            <ServiceKey service="sketchfab" />
            <ServiceKey service="huggingFace" />
            <ServiceKey service="tripo" />
          </div>
        </Section>

        <Section title="When something breaks" note="Helpful if you are reporting a problem.">
          <div className="grid gap-5">
            <Toggle label="Show errors on screen" checked={settings.enableErrorToasts !== false} onChange={(enableErrorToasts) => apply({ enableErrorToasts })} />
            <Toggle label="Write errors to the developer console" checked={settings.enableErrorConsoleLogs !== false} onChange={(enableErrorConsoleLogs) => apply({ enableErrorConsoleLogs })} />
          </div>
        </Section>

        <Section title="Clearing up" note={`You have ${listOut(kept.map(([count, label]) => `${count} ${label}`), "and")}.`}>
          <ul className="grid gap-5">
            {cleanUps.map(([label, detail, run]) => (
              <li key={label} className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2">
                <span>
                  <span className="block font-semibold">{label}</span>
                  <span className="text-[0.92rem] text-[var(--ink-secondary)]">{detail}</span>
                </span>
                <button
                  type="button"
                  className="ghost-button"
                  onClick={() =>
                    confirmService.show({
                      title: `${label}?`,
                      message: detail,
                      confirmText: "Yes, do it",
                      onConfirm: () => {
                        run();
                        toastService.success("Done");
                      },
                    })
                  }
                >
                  {label.split(" ")[0]}
                </button>
              </li>
            ))}
            <li className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2 pt-4">
              <span>
                <span className="block font-semibold text-[var(--accent-primary)]">Start over</span>
                <span className="text-[0.92rem] text-[var(--ink-secondary)]">Wipes settings, keys, folders, notes and saved species. This cannot be undone.</span>
              </span>
              <button
                type="button"
                className="ghost-button !border-[var(--accent-primary)] !text-[var(--accent-primary)]"
                onClick={() =>
                  confirmService.show({
                    title: "Start over?",
                    message: "All settings, keys, folders, notes and saved species will be erased. This cannot be undone.",
                    confirmText: "Erase everything",
                    onConfirm: () => {
                      factoryReset();
                      setSettings(getSettings());
                      toastService.success("Biblos is back to how it came");
                    },
                  })
                }
              >
                Start over
              </button>
            </li>
          </ul>
        </Section>
      </div>
    </div>
  );
}
