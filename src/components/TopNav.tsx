import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Moon,
  Search,
  Settings,
  Sun,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { BiblosEmblem } from "./BiblosEmblem";
import { CloseIcon, MaximizeIcon, MinimizeIcon } from "./icons";
import { getBrandMarkUrl } from "../services/assetPackLoader";
import { getStoredTheme, subscribeTheme, toggleTheme, type BiblosTheme } from "../services/themeService";
import { getBookmarkedSpecies } from "../services/cache";

const NAV_ITEMS = [
  { to: "/", label: "Discover", end: true },
  { to: "/species", label: "Species", end: false },
  { to: "/tree", label: "Tree of Life", end: false },
  { to: "/explorer", label: "Explorer", end: false },
  { to: "/ecosystems", label: "Habitats", end: false },
  { to: "/compare", label: "Compare", end: false },
  { to: "/collection", label: "Collection", end: false },
  { to: "/ai", label: "Naturalist", end: false },
] as const;

async function runWindowAction(action: "minimize" | "toggleMaximize" | "close") {
  if (typeof window === "undefined" || !("__TAURI_INTERNALS__" in window)) {
    return;
  }
  try {
    const appWindow = getCurrentWindow();
    await appWindow[action]();
  } catch (error) {
    console.warn(`Titlebar action '${action}' is only available inside Tauri.`, error);
  }
}

function WindowButton({
  id,
  label,
  close,
  onClick,
  children,
}: {
  id: string;
  label: string;
  close?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      id={id}
      type="button"
      aria-label={label}
      onClick={onClick}
      className={[
        "flex h-12 w-10 cursor-pointer items-center justify-center text-[var(--ink-secondary)] transition",
        close ? "hover:bg-[#CB5A42] hover:text-white" : "hover:bg-[var(--bg-surface-muted)] hover:text-[var(--ink-primary)]",
      ].join(" ")}
    >
      {children}
    </button>
  );
}

/** A shoot that grows under the page you are on. */
function NavSprig() {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-x-1.5 bottom-0 flex h-2.5 items-end">
      <span className="nav-stem h-[2px] flex-1 rounded-full bg-[var(--accent-primary)]" />
      <svg viewBox="0 0 16 12" className="-ml-0.5 h-3 w-4 shrink-0 overflow-visible">
        <path className="nav-leaf" d="M0,11 C1,4 6,0 15,0 C15,8 9,12 0,11Z" fill="var(--accent-eucalyptus-deep)" />
      </svg>
    </span>
  );
}

type TopNavProps = {
  onOpenGlobalSearch: () => void;
};

export function TopNav({ onOpenGlobalSearch }: TopNavProps) {
  const navigate = useNavigate();
  const [theme, setTheme] = useState<BiblosTheme>(() => getStoredTheme());
  const [bookmarkCount, setBookmarkCount] = useState(() => getBookmarkedSpecies().length);
  const [brandImgFailed, setBrandImgFailed] = useState(false);

  useEffect(() => {
    const unsub = subscribeTheme((next) => {
      setTheme(next);
      setBrandImgFailed(false);
    });
    const handleCache = () => setBookmarkCount(getBookmarkedSpecies().length);
    window.addEventListener("biblos-cache-updated", handleCache);
    return () => {
      unsub();
      window.removeEventListener("biblos-cache-updated", handleCache);
    };
  }, []);

  return (
    <header
      data-tauri-drag-region
      className="z-50 flex h-13 shrink-0 items-center justify-between gap-2 sm:gap-3 border-b border-[var(--border-hairline)] bg-[var(--bg-topbar)]/95 pl-2.5 sm:pl-4 pr-0 text-[var(--ink-primary)] backdrop-blur-md select-none"
    >
      {/* Left: Editorial Branch-Cell Emblem + BIBLOS ZOES Serif Wordmark + History + Nav */}
      <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2 xl:gap-3">
        <Link
          to="/"
          className="flex shrink-0 items-center gap-2 pr-2 sm:pr-2.5 border-r border-[var(--border-hairline)] group"
          title="Biblos Zoes — Discover"
        >
          {brandImgFailed ? (
            <BiblosEmblem className="h-7 w-7 text-[var(--ink-primary)] transition-transform duration-200 group-hover:scale-105" />
          ) : (
            <img
              src={getBrandMarkUrl(theme === "dark" ? "dark" : "light")}
              alt=""
              aria-hidden="true"
              onError={() => setBrandImgFailed(true)}
              className="h-7 w-7 object-contain transition-transform duration-200 group-hover:scale-105"
            />
          )}
          <span className="hidden xl:inline font-display text-[1.02rem] font-semibold tracking-[0.12em] uppercase text-[var(--ink-primary)]">
            Biblos Zoes
          </span>
        </Link>

        {/* Subtle desktop back/forward */}
        <div className="hidden md:flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Go back"
            title="Back"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--ink-muted)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--ink-primary)] transition cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => navigate(1)}
            aria-label="Go forward"
            title="Forward"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--ink-muted)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--ink-primary)] transition cursor-pointer"
          >
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Clean Editorial Navigation Tabs with Understated Bottom Rule */}
        <nav
          aria-label="Primary navigation"
          className="no-scrollbar flex min-w-0 flex-1 items-center gap-0.5 sm:gap-1 xl:gap-1.5 overflow-x-auto"
        >
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                [
                  "relative shrink-0 whitespace-nowrap px-1.5 2xl:px-2.5 py-2 text-[0.8rem] font-medium tracking-[-0.005em] transition",
                  isActive
                    ? "font-bold text-[var(--ink-primary)]"
                    : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]",
                ].join(" ")
              }
            >
              {({ isActive }) => (
                <>
                  {item.label}
                  {isActive && <NavSprig />}
                </>
              )}
            </NavLink>
          ))}
        </nav>
      </div>

      {/* Right: Slim Pill Search (Ctrl+K) + Quick Actions + Native Window Controls */}
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={onOpenGlobalSearch}
          aria-label="Global search (Ctrl+K)"
          title="Search life... (Ctrl+K)"
          className="flex h-8 w-8 xl:w-44 2xl:w-52 items-center justify-center xl:justify-start gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-0 xl:px-3 text-xs text-[var(--ink-muted)] hover:border-[var(--ink-primary)] hover:text-[var(--ink-primary)] transition cursor-pointer"
        >
          <Search className="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]" />
          <span className="hidden xl:inline truncate flex-1 text-left scientific-name text-[0.82rem]">Search life...</span>
          <kbd className="hidden xl:inline-flex items-center rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[0.62rem] font-semibold text-[var(--ink-muted)] shrink-0">
            Ctrl K
          </kbd>
        </button>

        <Link
          to="/collection?tab=bookm"
          aria-label="Saved bookmarks"
          title={`Saved items (${bookmarkCount})`}
          className="relative hidden md:flex h-8 w-8 items-center justify-center rounded-full text-[var(--ink-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--ink-primary)] transition"
        >
          <Bookmark className="h-4 w-4" />
          {bookmarkCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--accent-primary)] px-1 text-[0.58rem] font-bold text-white">
              {bookmarkCount > 99 ? "99+" : bookmarkCount}
            </span>
          )}
        </Link>

        <button
          type="button"
          onClick={() => toggleTheme()}
          aria-label={theme === "light" ? "Switch to Nocturnal Museum dark theme" : "Switch to Living Systems light theme"}
          title={theme === "light" ? "Nocturnal Museum (Dark)" : "Living Systems (Light)"}
          className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--ink-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--ink-primary)] transition cursor-pointer"
        >
          {theme === "light" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4 text-[#C0A574]" />}
        </button>

        <NavLink
          to="/settings"
          aria-label="Settings"
          title="Settings"
          className={({ isActive }) =>
            [
              "flex h-8 w-8 items-center justify-center rounded-full transition",
              isActive
                ? "bg-[var(--bg-surface-muted)] text-[var(--ink-primary)]"
                : "text-[var(--ink-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--ink-primary)]",
            ].join(" ")
          }
        >
          <Settings className="h-4 w-4" />
        </NavLink>

        {/* Native Tauri Window Controls */}
        <div className="ml-1 flex items-center border-l border-[var(--border-hairline)]">
          <WindowButton
            id="titlebar-minimize"
            label="Minimize window"
            onClick={() => void runWindowAction("minimize")}
          >
            <MinimizeIcon className="h-3.5 w-3.5" />
          </WindowButton>
          <WindowButton
            id="titlebar-maximize"
            label="Maximize window"
            onClick={() => void runWindowAction("toggleMaximize")}
          >
            <MaximizeIcon className="h-3.5 w-3.5" />
          </WindowButton>
          <WindowButton
            id="titlebar-close"
            label="Close window"
            close
            onClick={() => void runWindowAction("close")}
          >
            <CloseIcon className="h-3.5 w-3.5" />
          </WindowButton>
        </div>
      </div>
    </header>
  );
}
