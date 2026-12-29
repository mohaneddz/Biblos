import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Moon, Sun } from "lucide-react";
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
import { confirmService } from "../services/confirmService";
import { toastService } from "../services/toastService";
import { ApiStatusIndicator } from "../components/ApiStatusIndicator";
import { BrainSparkIcon, DatabaseIcon, GlobeGridIcon, KeyIcon, SettingsIcon, TuneIcon } from "../components/icons";
import { PageHeader } from "../components/PageHeader";

type KeyTestState = {
  status: "idle" | "testing" | "ok" | "error";
  message: string;
};

export default function Settings() {
  const [settings, setSettings] = useState<AppSettings>(() => getSettings());
  const [theme, setTheme] = useState<BiblosTheme>(() => getStoredTheme());
  const [cacheMessage, setCacheMessage] = useState("Cached species records and local enrichments are ready for reuse.");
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
        const msg = `Connected! Key is valid (${liveIds.length} active chat models discovered).`;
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
        setGroqTest({ status: "ok", message: "Connected! .env GROQ_API_KEY is valid." });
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
      setYoutubeTest({ status: "ok", message: "Connected! YouTube Data API v3 key is valid." });
      toastService.success("YouTube API key works!");
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setYoutubeTest({ status: "error", message: `Connection failed: ${msg}` });
      toastService.error("YouTube API key test failed");
    }
  }

  const favorites = getFavorites().length;
  const bookmarks = getBookmarkedSpecies().length;
  const recents = getRecentlyViewedIds().length;
  const hiddenCount = getHiddenSpecies().length;

  return (
    <div className="page-frame">
      <PageHeader
        title="Settings"
        description="Settings now manages data mode, Groq-backed AI access, media source behavior, and the local cache footprint instead of acting as a placeholder panel."
        storageKey="settings"
      />

      <section className="grid gap-4 xl:grid-cols-[minmax(0,1.05fr)_minmax(22rem,0.95fr)]">
        <div className="grid gap-4">
          <section className="page-card rounded-2xl p-5">
            <span className="eyebrow-label">Appearance</span>
            <h2 className="mt-1 text-base font-extrabold text-[var(--ink-primary)]">Editorial Theme</h2>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => applyTheme("light")}
                className={`flex items-center gap-3 rounded-xl border p-3.5 text-left transition cursor-pointer ${
                  theme === "light"
                    ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)]"
                    : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]"
                }`}
              >
                <Sun className="h-4 w-4 text-[var(--accent-primary)] shrink-0" />
                <div>
                  <p className="text-xs font-bold text-[var(--ink-primary)]">Living Systems</p>
                  <p className="text-[0.7rem] text-[var(--ink-muted)]">Warm paper &amp; botanical ink</p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => applyTheme("dark")}
                className={`flex items-center gap-3 rounded-xl border p-3.5 text-left transition cursor-pointer ${
                  theme === "dark"
                    ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)]"
                    : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]"
                }`}
              >
                <Moon className="h-4 w-4 text-[var(--accent-brass)] shrink-0" />
                <div>
                  <p className="text-xs font-bold text-[var(--ink-primary)]">Nocturnal Museum</p>
                  <p className="text-[0.7rem] text-[var(--ink-muted)]">Dark forest &amp; antique brass</p>
                </div>
              </button>
            </div>
          </section>

          <section className="page-card rounded-2xl p-5">
            <div className="flex items-center gap-3 text-app-accent">
              <DatabaseIcon className="h-5 w-5" />
              <span className="text-xs uppercase tracking-[0.22em]">Data Mode</span>
            </div>
            <div className="mt-4 grid gap-3">
              {[
                ["mock", "Directory only", "Use the baked-in local species directory and cached enrichments."],
                ["cached", "Cached first", "Prefer local cached profiles when available and refresh only when asked."],
                ["live", "Live refresh", "Allow manual species hydration and remote biodiversity lookups on demand."],
              ].map(([value, label, description]) => (
                <label key={value} className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-3.5 text-[var(--ink-primary)] cursor-pointer hover:border-[var(--border-strong)] transition">
                  <input
                    type="radio"
                    name="dataMode"
                    value={value}
                    checked={settings.dataMode === value}
                    onChange={() => apply({ dataMode: value as AppSettings["dataMode"] })}
                    className="mr-3"
                  />
                  <span className="font-medium">{label}</span>
                  <p className="mt-2 text-sm leading-6 text-app-muted">{description}</p>
                </label>
              ))}
            </div>
          </section>

          <section className="page-card rounded-[1.6rem] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 text-app-accent">
                <BrainSparkIcon className="h-5 w-5" />
                <span className="text-xs uppercase tracking-[0.22em]">AI Naturalist & API Keys</span>
              </div>
              <ApiStatusIndicator />
            </div>
            <div className="mt-4 grid gap-4">
              <label className="flex items-center justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-3.5">
                <span className="text-app-text">Enable AI Naturalist</span>
                <input type="checkbox" checked={settings.aiEnabled} onChange={(event) => apply({ aiEnabled: event.target.checked })} />
              </label>

              <label className="grid gap-2 text-sm text-app-muted">
                <span>Groq model</span>
                <select
                  value={normalizeGroqModel(settings.aiModel)}
                  onChange={(event) => apply({ aiModel: event.target.value })}
                  className="appearance-none rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-4 py-2.5 text-[var(--ink-primary)] cursor-pointer"
                >
                  <optgroup label="Curated Active Groq Models">
                    {GROQ_CHAT_MODELS.map((model) => (
                      <option key={model.id} value={model.id}>
                        {model.label}
                      </option>
                    ))}
                  </optgroup>
                  {liveGroqModels.filter((id) => !GROQ_CHAT_MODELS.some((m) => m.id === id)).length > 0 && (
                    <optgroup label="Live Account Models (from Groq API)">
                      {liveGroqModels
                        .filter((id) => !GROQ_CHAT_MODELS.some((m) => m.id === id))
                        .map((id) => (
                          <option key={id} value={id}>
                            {id}
                          </option>
                        ))}
                    </optgroup>
                  )}
                </select>
                {(() => {
                  const info = getGroqModelInfo(settings.aiModel);
                  return info ? (
                    <span className="text-xs leading-5 text-app-soft">
                      {info.notes} ({info.contextWindow} context · {info.maxOutput} max output
                      {info.supportsReasoning ? " · reasoning-aware" : ""})
                    </span>
                  ) : (
                    <span className="text-xs leading-5 text-app-soft">
                      Custom Groq model ID selected. Click &ldquo;Test Key&rdquo; to refresh live models from your Groq account.
                    </span>
                  );
                })()}
              </label>

              <div className="grid gap-2 text-sm text-app-muted">
                <span className="inline-flex items-center gap-2">
                  <KeyIcon className="h-4 w-4 text-app-accent" />
                  Optional Groq API key override
                </span>
                <div className="flex gap-2">
                  <input
                    type="password"
                    value={settings.groqApiKey}
                    onChange={(event) => {
                      apply({ groqApiKey: event.target.value });
                      setGroqTest({ status: "idle", message: "" });
                    }}
                    placeholder="Uses .env GROQ_API_KEY when left blank"
                    className="min-w-0 flex-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-4 py-2.5 text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]"
                  />
                  <button
                    type="button"
                    onClick={() => void testGroqKey()}
                    disabled={groqTest.status === "testing"}
                    className="ghost-button shrink-0 rounded-[1rem] px-4 py-2.5 text-xs font-medium cursor-pointer disabled:opacity-50"
                  >
                    {groqTest.status === "testing" ? "Testing..." : "Test Key"}
                  </button>
                </div>
                {groqTest.status !== "idle" && (
                  <p
                    className={`text-xs font-medium ${
                      groqTest.status === "ok"
                        ? "text-app-success"
                        : groqTest.status === "error"
                          ? "text-red-400"
                          : "text-app-accent"
                    }`}
                  >
                    {groqTest.message}
                  </p>
                )}
                <span className="text-xs leading-6 text-app-soft">Stored locally in browser storage for this app profile if you choose to override the environment key.</span>
              </div>

              <div className="grid gap-2 text-sm text-app-muted">
                <span className="inline-flex items-center gap-2">
                  <KeyIcon className="h-4 w-4 text-app-accent" />
                  YouTube Data API key
                </span>
                <div className="flex gap-2">
                  <input
                    type="password"
                    value={settings.youtubeApiKey ?? ""}
                    onChange={(event) => {
                      apply({ youtubeApiKey: event.target.value });
                      setYoutubeTest({ status: "idle", message: "" });
                    }}
                    placeholder="Required for species video search"
                    className="min-w-0 flex-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-4 py-2.5 text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]"
                  />
                  <button
                    type="button"
                    onClick={() => void testYoutubeKey()}
                    disabled={youtubeTest.status === "testing"}
                    className="ghost-button shrink-0 rounded-[1rem] px-4 py-2.5 text-xs font-medium cursor-pointer disabled:opacity-50"
                  >
                    {youtubeTest.status === "testing" ? "Testing..." : "Test Key"}
                  </button>
                </div>
                {youtubeTest.status !== "idle" && (
                  <p
                    className={`text-xs font-medium ${
                      youtubeTest.status === "ok"
                        ? "text-app-success"
                        : youtubeTest.status === "error"
                          ? "text-red-400"
                          : "text-app-accent"
                    }`}
                  >
                    {youtubeTest.message}
                  </p>
                )}
                <span className="text-xs leading-6 text-app-soft">Free tier: 10,000 units/day (~100 video searches). Get a key from Google Cloud Console → APIs & Services → YouTube Data API v3.</span>
              </div>
            </div>
          </section>
        </div>

        <div className="grid gap-4">
          <section className="page-card rounded-[1.6rem] p-5">
            <div className="flex items-center gap-3 text-app-accent">
              <GlobeGridIcon className="h-5 w-5" />
              <span className="text-xs uppercase tracking-[0.22em]">Media + Source Mode</span>
            </div>
            <div className="mt-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4">
              <p className="text-sm leading-7 text-app-muted">Biome cards now resolve real imagery from Wikipedia page summaries. This keeps the ecosystem library image-backed without shipping bundled placeholder SVG scenes.</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <span className="tag-chip">{settings.ecosystemMediaSource}</span>
                <span className="tag-chip">{settings.theme}</span>
                <span className="tag-chip">{settings.storageLocation}</span>
              </div>
            </div>
          </section>

          <section className="page-card rounded-[1.6rem] p-5">
            <div className="flex items-center gap-3 text-app-accent">
              <TuneIcon className="h-5 w-5" />
              <span className="text-xs uppercase tracking-[0.22em]">Logs & Notifications</span>
            </div>
            <div className="mt-4 grid gap-3">
              <label className="flex items-center justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-3.5 cursor-pointer hover:border-[var(--border-strong)] transition">
                <div className="flex flex-col gap-1 pr-4">
                  <span className="text-app-text font-medium">Enable Error Toasts</span>
                  <span className="text-xs text-app-muted">Show error notifications in the bottom-right corner</span>
                </div>
                <input
                  type="checkbox"
                  checked={settings.enableErrorToasts !== false}
                  onChange={(event) => apply({ enableErrorToasts: event.target.checked })}
                />
              </label>

              <label className="flex items-center justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-3.5 cursor-pointer hover:border-[var(--border-strong)] transition">
                <div className="flex flex-col gap-1 pr-4">
                  <span className="text-app-text font-medium">Enable Console Logging</span>
                  <span className="text-xs text-app-muted">Print error messages to the browser developer tools console</span>
                </div>
                <input
                  type="checkbox"
                  checked={settings.enableErrorConsoleLogs !== false}
                  onChange={(event) => apply({ enableErrorConsoleLogs: event.target.checked })}
                />
              </label>
            </div>
          </section>

          <section className="page-card rounded-[1.6rem] p-5">
            <div className="flex items-center gap-3 text-app-accent">
              <TuneIcon className="h-5 w-5" />
              <span className="text-xs uppercase tracking-[0.22em]">Local Footprint</span>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-4">
              <div className="stat-tile">
                <span className="stat-label">Favorites</span>
                <strong>{favorites}</strong>
              </div>
              <div className="stat-tile">
                <span className="stat-label">Bookmarks</span>
                <strong>{bookmarks}</strong>
              </div>
              <div className="stat-tile">
                <span className="stat-label">Recent Views</span>
                <strong>{recents}</strong>
              </div>
              <div className="stat-tile">
                <span className="stat-label">Hidden</span>
                <strong>{hiddenCount}</strong>
              </div>
            </div>
          </section>

          <section className="page-card rounded-[1.6rem] p-5">
            <div className="flex items-center gap-3 text-app-accent">
              <SettingsIcon className="h-5 w-5" />
              <span className="text-xs uppercase tracking-[0.22em]">Cache Control</span>
            </div>
            <p className="mt-4 text-sm leading-7 text-app-muted">{cacheMessage}</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <button
                type="button"
                className="ghost-button text-sm cursor-pointer"
                onClick={() => {
                  clearSpeciesCache();
                  setCacheMessage("All cached species records cleared from local storage.");
                }}
              >
                Clear all species cache
              </button>
              <button
                type="button"
                className="ghost-button text-sm cursor-pointer"
                onClick={() => {
                  clearLookupSpeciesCache();
                  setCacheMessage("All looked-up species cache cleared. Local static species are retained.");
                }}
              >
                Clear looked-up species only
              </button>
              <button
                type="button"
                className="ghost-button text-sm cursor-pointer"
                onClick={() => {
                  clearLibraryData();
                  setCacheMessage("Favorites, bookmarks, and recent views cleared.");
                }}
              >
                Clear library data
              </button>
              <button
                type="button"
                className="ghost-button text-sm cursor-pointer"
                onClick={() => {
                  clearHiddenSpecies();
                  setCacheMessage("All hidden species filters have been reset.");
                }}
              >
                Reset hidden species
              </button>
              <button
                type="button"
                className="ghost-button text-sm border-red-500/20 hover:border-red-500/40 hover:text-red-400 text-red-500/70 cursor-pointer"
                onClick={() => {
                  confirmService.show({
                    title: "Factory Reset",
                    message: "Are you sure you want to perform a factory reset? This will wipe all settings, library lists, and cached species.",
                    confirmText: "Reset Everything",
                    onConfirm: () => {
                      factoryReset();
                      setSettings(getSettings());
                      setCacheMessage("Application reset complete. All storage cleared.");
                    },
                  });
                }}
              >
                Reset application (Wipe all)
              </button>
            </div>
          </section>
        </div>
      </section>
    </div>
  );
}
