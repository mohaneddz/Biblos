import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, CircleHelp, Copy, ExternalLink, History, Maximize2, Minimize2, Plus, SlidersHorizontal, Trash2, X } from "lucide-react";
import { askNaturalist, getChatSettings, type ChatSettings } from "../services/aiNaturalist";
import { GROQ_CHAT_MODELS, normalizeGroqModel } from "../data/groqModels";
import { getSettings, updateSettings } from "../services/cache";
import { animals } from "../data/animals";
import type { Animal } from "../types/animal";
import { openExternal } from "../services/openExternal";
import { renderNaturalistMarkdown } from "../utils/naturalistMarkdown";
import { toastService } from "../services/toastService";
import {
  type ChatEntry,
  type ChatSession,
  getChatSessions,
  getActiveSession,
  getActiveSessionId,
  setActiveSessionId,
  updateCurrentSessionMessages,
  deleteChatSession,
  clearAllChatSessions,
  formatSessionTime,
} from "../services/chatHistoryService";
import { assetUrl } from "../services/assetPackLoader";
import { lineageShapeOf } from "../utils/lineage";
import { Dialog } from "./Dialog";
import { modelIcon } from "./optionIcons";
import { Select } from "./Select";
import { FloraBand } from "./living/FloraBand";
import { LineageFrame } from "./living/LineageFrame";
import { SpeciesImage } from "./SpeciesImage";

const NATURALIST_GROUND = "#1C2A22";

const TEXT_SIZES = [
  { id: "sm", label: "Small", className: "text-[1rem]" },
  { id: "base", label: "Medium", className: "text-[1.25rem]" },
  { id: "lg", label: "Large", className: "text-[1.55rem]" },
  { id: "xl", label: "Extra large", className: "text-[1.9rem]" },
] as const;

const SOURCES = [
  { key: "useLocal", label: "The bundled species" },
  { key: "useCached", label: "Profiles you have opened" },
  { key: "useWebSearch", label: "Wikipedia, when the catalogue has nothing" },
  { key: "useImages", label: "Photographs, shown in answers" },
] as const;

const promptChips = [
  "Compare the African lion and cheetah as savanna predators.",
  "Which endangered species in Biblos are tied to wetlands or estuaries?",
  "Explain where the giant Pacific octopus sits in the tree of life.",
  "Which biomes in Biblos fit the bottlenose dolphin best?",
  "Show me mountain species and explain how their habitats differ.",
];

type LightboxImage = {
  src: string;
  alt: string;
  caption: string;
  source: string;
};

function parseResponseAndFollowups(text: string): { content: string; followups: string[] } {
  const parts = text.split(/\[FOLLOWUP\]/i);
  const content = parts[0].trim();
  const followups: string[] = [];

  if (parts.length > 1) {
    const lines = parts[1].split("\n");
    for (const line of lines) {
      const match = line.match(/^\d+\.\s*(.+)$/);
      if (match) {
        followups.push(match[1].trim());
      }
    }
  }

  return { content, followups: followups.slice(0, 3) };
}

export function AiNaturalistPanel({
  initialPrompt = "",
  speciesName = "",
  onHelp,
}: {
  initialPrompt?: string;
  speciesName?: string;
  onHelp: () => void;
}) {
  const navigate = useNavigate();
  const [appSettings, setAppSettings] = useState(() => getSettings());
  const [prompt, setPrompt] = useState(initialPrompt);
  const [history, setHistory] = useState<ChatEntry[]>(() => {
    const active = getActiveSession();
    return active ? active.messages : [];
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<LightboxImage | null>(null);
  const [chatSessions, setChatSessions] = useState<ChatSession[]>(() => getChatSessions());
  const [historyFilter, setHistoryFilter] = useState("");
  const [chatSettings, setChatSettings] = useState<ChatSettings>(() => {
    const stored = getChatSettings();
    const globalModel = normalizeGroqModel(getSettings().aiModel);
    return { ...stored, model: normalizeGroqModel(stored.model || globalModel) };
  });
  const [activeFollowups, setActiveFollowups] = useState<string[]>(() => {
    const active = getActiveSession();
    if (active && active.messages.length > 0) {
      const lastAssistant = active.messages.filter((m) => m.role === "assistant").pop();
      return lastAssistant?.followups || [];
    }
    return [];
  });
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleHistoryUpdate = () => {
      setChatSessions(getChatSessions());
    };
    const handleCacheUpdate = () => {
      const fresh = getSettings();
      setAppSettings(fresh);
      setChatSettings((prev) => ({ ...prev, model: normalizeGroqModel(fresh.aiModel) }));
    };
    window.addEventListener("biblos-chat-history-updated", handleHistoryUpdate);
    window.addEventListener("biblos-cache-updated", handleCacheUpdate);
    return () => {
      window.removeEventListener("biblos-chat-history-updated", handleHistoryUpdate);
      window.removeEventListener("biblos-cache-updated", handleCacheUpdate);
    };
  }, []);

  useEffect(() => {
    if (!lightboxImage) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setLightboxImage(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxImage]);

  const saveSettings = (updated: Partial<ChatSettings>) => {
    const next = { ...chatSettings, ...updated };
    setChatSettings(next);
    window.localStorage.setItem("biblos.chat-settings", JSON.stringify(next));
    if (updated.model) {
      const normalized = normalizeGroqModel(updated.model);
      setAppSettings(updateSettings({ aiModel: normalized }));
    }
  };

  function handleAnswerClick(event: React.MouseEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement | null;
    if (!target) return;

    const internalLink = target.closest<HTMLAnchorElement>("a[data-internal-href]");
    if (internalLink) {
      event.preventDefault();
      const href = internalLink.getAttribute("data-internal-href");
      if (href) navigate(href);
      return;
    }

    const externalLink = target.closest<HTMLAnchorElement>("a[data-external-href]");
    if (externalLink) {
      event.preventDefault();
      const href = externalLink.getAttribute("data-external-href");
      if (href) void openExternal(href);
      return;
    }

    const lightboxTrigger = target.closest<HTMLButtonElement>("button[data-naturalist-lightbox-src]");
    if (lightboxTrigger) {
      event.preventDefault();
      const src = lightboxTrigger.getAttribute("data-naturalist-lightbox-src") ?? "";
      if (src) {
        setLightboxImage({
          src,
          alt: lightboxTrigger.getAttribute("data-naturalist-lightbox-alt") ?? "",
          caption: lightboxTrigger.getAttribute("data-naturalist-lightbox-caption") ?? "",
          source: lightboxTrigger.getAttribute("data-naturalist-lightbox-source") ?? "",
        });
      }
    }
  }

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [history, busy]);

  const matchedAnimal = useMemo(() => {
    if (!speciesName) return null;
    const cleanName = speciesName.trim().toLowerCase();
    
    // Check local animals first
    const local = animals.find(
      (a) =>
        a.commonName.toLowerCase() === cleanName ||
        a.id.toLowerCase() === cleanName ||
        a.scientificName.toLowerCase() === cleanName
    );
    if (local) return local;

    // Check localStorage cache
    if (typeof window !== "undefined" && typeof window.localStorage !== "undefined") {
      for (let i = 0; i < window.localStorage.length; i++) {
        const key = window.localStorage.key(i);
        if (key && key.startsWith("biblos.species.")) {
          try {
            const cached = JSON.parse(window.localStorage.getItem(key) || "") as Animal;
            if (
              cached &&
              (cached.commonName.toLowerCase() === cleanName ||
                cached.id.toLowerCase() === cleanName ||
                cached.scientificName.toLowerCase() === cleanName)
            ) {
              return cached;
            }
          } catch {
            // ignore
          }
        }
      }
    }
    return null;
  }, [speciesName]);

  const matchedAnimalContext = useMemo(() => {
    if (!matchedAnimal) return "";
    const imagesList = [
      ...(matchedAnimal.heroImage ? [matchedAnimal.heroImage] : []),
      ...matchedAnimal.images,
    ].filter(Boolean);
    return [
      `[SPECIES] Species: ${matchedAnimal.commonName} (${matchedAnimal.scientificName})`,
      `Taxonomy: ${matchedAnimal.classification.kingdom} > ${matchedAnimal.classification.phylum} > ${matchedAnimal.classification.className} > ${matchedAnimal.classification.order} > ${matchedAnimal.classification.family} > ${matchedAnimal.classification.genus} > ${matchedAnimal.classification.species}`,
      `Summary: ${matchedAnimal.shortDescription}`,
      `Detail: ${matchedAnimal.detailedDescription}`,
      `Habitats: ${matchedAnimal.habitat.join(", ")}`,
      `Diet: ${matchedAnimal.diet}`,
      `Activity: ${matchedAnimal.activityPattern}`,
      `Continents: ${matchedAnimal.continents.join(", ")}`,
      `Conservation: ${matchedAnimal.conservationStatus}`,
      `Facts: ${matchedAnimal.coolFacts.join(" ")}`,
      imagesList.length > 0 ? `Images: ${imagesList.join(", ")}` : "",
    ].filter(Boolean).join("\n");
  }, [matchedAnimal]);

  function handleNewChat() {
    setActiveSessionId(null);
    setHistory([]);
    setPrompt("");
    setError("");
    setActiveFollowups([]);
    setShowHistory(false);
    toastService.success("Started a new conversation");
  }

  function handleSelectSession(session: ChatSession) {
    setActiveSessionId(session.id);
    setHistory(session.messages);
    setPrompt("");
    setError("");
    const lastAssistant = session.messages.filter((m) => m.role === "assistant").pop();
    setActiveFollowups(lastAssistant?.followups || []);
    setShowHistory(false);
    toastService.success(`Opened “${session.title}”`);
  }

  function handleDeleteSession(id: string, e: React.MouseEvent) {
    e.stopPropagation();
    deleteChatSession(id);
    if (getActiveSessionId() === id) {
      handleNewChat();
    } else {
      toastService.info("Deleted the conversation");
    }
  }

  function handleClearAllSessions() {
    clearAllChatSessions();
    handleNewChat();
    toastService.info("Deleted all conversations");
  }

  async function submit(nextPrompt: string) {
    const clean = nextPrompt.trim();
    if (!clean || busy) {
      return;
    }

    const previousPrompt = prompt;
    setBusy(true);
    setError("");
    setPrompt("");
    setActiveFollowups([]);

    const userEntry: ChatEntry = { role: "user", content: clean };
    const updatedWithUser = [...history, userEntry];
    setHistory(updatedWithUser);
    updateCurrentSessionMessages(updatedWithUser, speciesName);

    try {
      const freshSettings = getSettings();
      const response = await askNaturalist({
        question: clean,
        history: history.map(({ role, content }) => ({ role, content })),
        apiKey: freshSettings.groqApiKey || appSettings.groqApiKey,
        model: normalizeGroqModel(chatSettings.model || freshSettings.aiModel),
        extraContext: matchedAnimalContext,
      });

      const parsed = parseResponseAndFollowups(response.answer);
      const assistantEntry: ChatEntry = {
        role: "assistant",
        content: parsed.content,
        refs: response.contextHits.map((hit) => ({
          id: hit.id,
          title: hit.title,
          kind: hit.kind,
          excerpt: hit.excerpt,
        })),
        followups: parsed.followups,
      };

      const updatedFull = [...updatedWithUser, assistantEntry];
      setHistory(updatedFull);
      setActiveFollowups(parsed.followups);
      updateCurrentSessionMessages(updatedFull, speciesName);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Unable to reach AI Naturalist.");
      setPrompt(previousPrompt);
      setHistory(history);
      updateCurrentSessionMessages(history, speciesName);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!initialPrompt) {
      return;
    }
    if (history.length > 0) {
      return;
    }
    void submit(initialPrompt);
  }, [history.length, initialPrompt]);

  const textSize = { sm: "text-[0.95rem]", base: "text-[1.08rem]", lg: "text-[1.22rem]", xl: "text-[1.38rem]" }[chatSettings.fontSize];
  const sessions = chatSessions.filter((session) => {
    const term = historyFilter.trim().toLowerCase();
    return !term || session.title.toLowerCase().includes(term) || session.messages.some((message) => message.content.toLowerCase().includes(term));
  });

  const tools = [
    { label: "New conversation", Icon: Plus, run: handleNewChat },
    { label: "Past conversations", Icon: History, run: () => setShowHistory(true) },
    ...(history.length > 0
      ? [
          {
            label: "Copy this conversation",
            Icon: Copy,
            run: () => {
              void navigator.clipboard.writeText(history.map((entry) => `${entry.role === "user" ? "You" : "Naturalist"}:\n${entry.content}`).join("\n\n"));
              toastService.success("Copied the conversation");
            },
          },
        ]
      : []),
    { label: "Conversation settings", Icon: SlidersHorizontal, run: () => setShowSettings(true) },
    { label: "How it works", Icon: CircleHelp, run: onHelp },
    { label: isFullscreen ? "Leave full screen" : "Full screen", Icon: isFullscreen ? Minimize2 : Maximize2, run: () => setIsFullscreen((full) => !full) },
  ];

  return (
    <section className={`flex min-h-0 flex-col ${isFullscreen ? "fixed inset-0 z-[150] bg-[var(--bg-canvas)]" : "h-full"}`}>
      <div className="flex items-center justify-between gap-6 px-6 pt-6 sm:px-10 lg:px-14">
        <h1 className={`font-display font-medium leading-none tracking-[-0.028em] ${history.length === 0 ? "text-[clamp(2.6rem,4.6vw,4.4rem)]" : "text-[1.8rem]"}`}>Naturalist</h1>
        <div className="flex">
          {tools.map(({ label, Icon, run }) => (
            <button key={label} type="button" onClick={run} aria-label={label} title={label} className="quiet-button !h-10 !w-10">
              <Icon className="h-[1.1rem] w-[1.1rem]" />
            </button>
          ))}
        </div>
      </div>

      <div className="relative min-h-0 flex-1 overflow-y-auto">
        <div className={`grid min-h-full gap-x-16 px-6 sm:px-10 lg:px-14 ${matchedAnimal ? "xl:grid-cols-[minmax(0,1fr)_18rem]" : ""}`}>
          {history.length === 0 ? (
            <div className="flex items-center justify-between gap-12 pb-28">
              <div className="max-w-[42rem]">
                <p className="max-w-[31rem] font-display text-[1.3rem] leading-[1.5] text-[var(--ink-secondary)]">
                  Ask about a species, a branch of the tree or a habitat. Answers draw on your own catalogue.
                </p>
                <ul className="mt-7">
                  {promptChips.map((chip) => (
                    <li key={chip} className="border-b border-[var(--border-hairline)]">
                      <button type="button" disabled={busy} onClick={() => void submit(chip)} className="group flex w-full cursor-pointer items-baseline gap-4 py-3 text-left">
                        <ArrowRight className="h-4 w-4 shrink-0 translate-y-0.5 text-[var(--accent-primary)] transition-transform group-hover:translate-x-1" />
                        <span className="font-display text-[1.14rem] group-hover:text-[var(--accent-primary)]">{chip}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
              <img src={assetUrl("engraving/feather_detail")} alt="" aria-hidden="true" className="engraving-ink hidden h-[clamp(18rem,52vh,30rem)] rotate-6 lg:block" />
            </div>
          ) : (
            <div className="mx-auto w-full max-w-[48rem] pb-32 pt-8">
              {history.map((entry, index) =>
                entry.role === "user" ? (
                  <p key={index} className="mb-7 ml-auto w-fit max-w-[36rem] text-right font-display text-[1.45rem] font-medium leading-snug [&:not(:first-child)]:mt-14">
                    {entry.content}
                  </p>
                ) : (
                  <article key={index} className="group/answer relative border-l-2 border-[var(--accent-eucalyptus)] pl-7">
                    <div
                      className={`naturalist-answer font-display leading-[1.72] ${textSize}`}
                      onClick={handleAnswerClick}
                      dangerouslySetInnerHTML={{ __html: renderNaturalistMarkdown(entry.content) }}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(entry.content);
                        toastService.success("Copied the answer");
                      }}
                      aria-label="Copy this answer"
                      title="Copy this answer"
                      className="quiet-button absolute -right-12 top-0 opacity-0 focus-visible:opacity-100 group-hover/answer:opacity-100"
                    >
                      <Copy className="h-4 w-4" />
                    </button>
                    {entry.refs && entry.refs.length > 0 && (
                      <p className="mt-5 flex flex-wrap gap-x-4 gap-y-1 text-[0.86rem] text-[var(--ink-muted)]">
                        Drawn from
                        {entry.refs.map((ref) => {
                          const to = ref.kind === "species" ? `/species/${ref.id}` : ref.kind === "biome" ? `/ecosystems/${ref.id}` : null;
                          return to ? (
                            <Link key={ref.id} to={to} title={ref.excerpt} className="font-semibold text-[var(--ink-secondary)] underline decoration-[var(--border-strong)] underline-offset-4 hover:text-[var(--accent-primary)]">
                              {ref.title}
                            </Link>
                          ) : (
                            <span key={ref.id} title={ref.excerpt} className="font-semibold text-[var(--ink-secondary)]">
                              {ref.title}
                            </span>
                          );
                        })}
                      </p>
                    )}
                  </article>
                ),
              )}
              {busy && (
                <p role="status" className="scientific-name flex items-center gap-3 border-l-2 border-[var(--accent-eucalyptus)] pl-7 text-[1.1rem] text-[var(--ink-muted)]">
                  <span className="spinner-dots" aria-hidden="true">
                    <span />
                    <span />
                    <span />
                  </span>
                  Looking through the catalogue
                </p>
              )}
              {!busy && activeFollowups.length > 0 && (
                <ul className="mt-10">
                  {activeFollowups.map((question) => (
                    <li key={question}>
                      <button type="button" onClick={() => void submit(question)} className="group flex cursor-pointer items-baseline gap-3 py-1.5 text-left text-[1rem] font-medium hover:text-[var(--accent-primary)]">
                        <ArrowRight className="h-4 w-4 shrink-0 translate-y-0.5 text-[var(--accent-primary)]" /> {question}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div ref={chatEndRef} />
            </div>
          )}

          {matchedAnimal && (
            <aside aria-label="Species in focus" className="hidden pt-8 xl:block">
              <Link to={`/species/${matchedAnimal.id}`} className="group sticky top-8 block">
                <LineageFrame shape={lineageShapeOf(matchedAnimal)} className="aspect-[5/4] w-full">
                  <SpeciesImage animal={matchedAnimal} className="h-full w-full" fitClassName="h-full w-full object-cover" />
                </LineageFrame>
                <span className="mt-4 block font-display text-[1.5rem] font-medium leading-tight">
                  <span className="specimen-name group-hover:text-[var(--accent-primary)]">{matchedAnimal.commonName}</span>
                </span>
                <span className="scientific-name block text-[0.98rem] text-[var(--ink-muted)]">{matchedAnimal.scientificName}</span>
                <span className="mt-3 line-clamp-5 text-[0.92rem] leading-relaxed text-[var(--ink-secondary)]">{matchedAnimal.shortDescription}</span>
              </Link>
            </aside>
          )}
        </div>
      </div>

      <div className="relative z-10 shrink-0">
        <div className="pointer-events-none absolute inset-x-0 bottom-full h-24">
          <FloraBand kind="reeds" seed={71} ground={NATURALIST_GROUND} haze="#7E9C80" rise={64} low={0.5} soil={8} />
        </div>
        <form
          className="relative px-6 pb-5 pt-3 text-[#F2F0E6] sm:px-10 lg:px-14"
          style={{ backgroundColor: NATURALIST_GROUND }}
          onSubmit={(event) => {
            event.preventDefault();
            void submit(prompt);
          }}
        >
          {error && (
            <p role="alert" className="mb-3 text-[0.92rem] text-[#F0A58F]">
              {error}
            </p>
          )}
          <div className="flex items-end gap-5">
            <textarea
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void submit(prompt);
                }
              }}
              disabled={busy}
              rows={1}
              aria-label="Your question"
              placeholder={busy ? "Reading" : "Ask the Naturalist"}
              className="min-w-0 flex-1 resize-none border-b border-[#F2F0E6]/35 bg-transparent pb-2 pt-1 font-display text-[1.2rem] text-white placeholder:text-[#F2F0E6]/60 focus:border-[#F2F0E6]"
            />
            <button type="submit" disabled={busy || !prompt.trim()} className="primary-button">
              Ask <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </form>
      </div>

      {showSettings && (
        <Dialog title="Conversation settings" onClose={() => setShowSettings(false)}>
          <div className="grid gap-6">
            <label className="grid gap-1.5">
              <span className="font-semibold">Model</span>
              <Select
                aria-label="Model"
                value={normalizeGroqModel(chatSettings.model)}
                options={GROQ_CHAT_MODELS.map((model) => ({ value: model.id, label: model.shortLabel, icon: modelIcon }))}
                onChange={(model) => saveSettings({ model })}
              />
            </label>
            <fieldset>
              <legend className="font-semibold">Text size</legend>
              <div className="mt-2 flex items-baseline gap-6 font-display">
                {TEXT_SIZES.map(({ id, label, className }) => (
                  <button key={id} type="button" aria-label={label} aria-pressed={chatSettings.fontSize === id} onClick={() => saveSettings({ fontSize: id })} className={`cursor-pointer border-b-2 px-1 leading-none ${className} ${chatSettings.fontSize === id ? "border-[var(--accent-primary)]" : "border-transparent opacity-55 hover:opacity-100"}`}>
                    Aa
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset className="grid gap-3">
              <legend className="mb-2 font-semibold">What it may read</legend>
              {SOURCES.map(({ key, label }) => (
                <label key={key} className="flex cursor-pointer items-center justify-between gap-5">
                  {label}
                  <input type="checkbox" role="switch" checked={chatSettings[key]} onChange={(event) => saveSettings({ [key]: event.target.checked })} className="leaf-switch" />
                </label>
              ))}
            </fieldset>
          </div>
        </Dialog>
      )}

      {showHistory && (
        <Dialog
          title="Past conversations"
          onClose={() => setShowHistory(false)}
          className="max-w-xl"
          footer={
            <>
              {chatSessions.length > 0 && (
                <button type="button" onClick={handleClearAllSessions} className="ghost-button mr-auto">
                  Delete all
                </button>
              )}
              <button type="button" onClick={handleNewChat} className="primary-button">
                New conversation
              </button>
            </>
          }
        >
          {chatSessions.length > 2 && (
            <input value={historyFilter} onChange={(event) => setHistoryFilter(event.target.value)} aria-label="Search past conversations" placeholder="Search past conversations" className="line-input mb-3" />
          )}
          {sessions.length === 0 ? (
            <p className="py-6 text-[var(--ink-secondary)]">{chatSessions.length === 0 ? "Conversations are saved on this computer as you go. You have none yet." : "Nothing matches that."}</p>
          ) : (
            <ul>
              {sessions.map((session) => (
                <li key={session.id} className="group flex items-center gap-3 border-b border-[var(--border-hairline)]">
                  <button type="button" onClick={() => handleSelectSession(session)} aria-current={getActiveSessionId() === session.id} className="min-w-0 flex-1 cursor-pointer py-3 text-left">
                    <span className={`block truncate font-display text-[1.1rem] font-medium group-hover:text-[var(--accent-primary)] ${getActiveSessionId() === session.id ? "text-[var(--accent-primary)]" : ""}`}>{session.title || "Untitled"}</span>
                    <span className="text-[0.84rem] text-[var(--ink-muted)]">
                      {formatSessionTime(session.updatedAt)}, {session.messages.length} {session.messages.length === 1 ? "message" : "messages"}
                    </span>
                  </button>
                  <button type="button" onClick={(event) => handleDeleteSession(session.id, event)} aria-label={`Delete ${session.title}`} title="Delete" className="quiet-button">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Dialog>
      )}
      {lightboxImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightboxImage.caption || lightboxImage.alt || "Image preview"}
          className="fixed inset-0 z-[200] flex items-center justify-center bg-black/80 p-6 backdrop-blur-sm"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="relative flex max-h-[90vh] max-w-[min(92vw,68rem)] flex-col overflow-hidden rounded-2xl border border-white/15 bg-[var(--bg-surface)] shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              aria-label="Close image preview"
              className="absolute right-3 top-3 z-10 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-black/60 text-white transition hover:bg-black/80"
            >
              <X className="h-4 w-4" />
            </button>
            <img
              src={lightboxImage.src}
              alt={lightboxImage.alt}
              referrerPolicy="no-referrer"
              className="max-h-[76vh] w-auto max-w-full object-contain bg-black/20"
            />
            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border-hairline)] px-5 py-3 text-[0.9rem]">
              <div className="min-w-0">
                {(lightboxImage.caption || lightboxImage.alt) && (
                  <p className="truncate font-display text-[1rem] text-[var(--ink-primary)]">
                    {lightboxImage.caption || lightboxImage.alt}
                  </p>
                )}
                {lightboxImage.source && (
                  <p className="text-[0.8rem] text-[var(--ink-muted)]">{lightboxImage.source}</p>
                )}
              </div>
              {lightboxImage.src.startsWith("http") && (
                <button
                  type="button"
                  onClick={() => void openExternal(lightboxImage.src)}
                  className="ghost-button !py-1.5 !text-[0.84rem]"
                >
                  Open original <ExternalLink className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
