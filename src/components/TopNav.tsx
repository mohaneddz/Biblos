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
        "flex h-12 w-10 cursor-pointer items-center justify-center text-[#E6E3D6]/75 transition",
        close ? "hover:bg-[#CB5A42] hover:text-white" : "hover:bg-white/10 hover:text-white",
      ].join(" ")}
    >
      {children}
    </button>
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
    const unsub = subscribeTheme(setTheme);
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
      className="z-50 flex h-13 shrink-0 items-center justify-between gap-2 border-b border-white/10 bg-[var(--bg-topbar)] pl-3 pr-0 text-[#F2F0E6] select-none"
    >
      {/* Left: Brand Emblem + Back/Forward + Single Primary Nav */}
      <div className="flex min-w-0 flex-1 items-center gap-2 lg:gap-3">
        <Link
          to="/"
          className="flex shrink-0 items-center gap-2 pr-2.5 border-r border-white/12 group"
          title="Biblos Zoes — Discover"
        >
          {brandImgFailed ? (
            <BiblosEmblem className="h-7 w-7 text-[#F2F0E6] transition-transform duration-200 group-hover:scale-105" />
          ) : (
            <img
              src={getBrandMarkUrl("dark")}
              alt=""
              aria-hidden="true"
              onError={() => setBrandImgFailed(true)}
              className="h-7 w-7 object-contain transition-transform duration-200 group-hover:scale-105"
            />
          )}
          <div className="flex flex-col leading-none">
            <span className="text-[0.95rem] font-extrabold tracking-[-0.02em] text-[#F2F0E6]">
              Biblos Zoes
            </span>
            <span className="hidden xl:block mt-0.5 text-[0.55rem] font-semibold uppercase tracking-[0.2em] text-[#A5B8A2]">
              {theme === "dark" ? "Nocturnal Museum" : "Living Systems"}
            </span>
          </div>
        </Link>

        {/* Desktop history back/forward */}
        <div className="hidden sm:flex items-center gap-0.5 pr-1">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Go back"
            title="Back (Alt+Left)"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[#B9C2BA] hover:bg-white/10 hover:text-white transition cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => navigate(1)}
            aria-label="Go forward"
            title="Forward (Alt+Right)"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[#B9C2BA] hover:bg-white/10 hover:text-white transition cursor-pointer"
          >
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Primary Desktop Navigation */}
        <nav
          aria-label="Primary navigation"
          className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto"
        >
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                [
                  "relative shrink-0 whitespace-nowrap rounded-md px-2 py-1.5 text-[0.78rem] font-semibold tracking-[-0.01em] transition xl:px-2.5 xl:text-[0.8rem]",
                  isActive
                    ? "bg-[#CB5A42] text-white shadow-sm"
                    : "text-[#D7D8CE] hover:bg-white/8 hover:text-white",
                ].join(" ")
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
      </div>

      {/* Right: Persistent Global Search (Ctrl+K) + Quick Actions + Native Window Controls */}
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={onOpenGlobalSearch}
          aria-label="Global search (Ctrl+K)"
          className="flex h-8 items-center gap-2 rounded-md border border-white/14 bg-white/[0.06] px-2.5 text-xs text-[#C7CBC2] hover:border-white/28 hover:bg-white/[0.11] hover:text-white transition cursor-pointer w-32 md:w-44 xl:w-60"
        >
          <Search className="h-3.5 w-3.5 shrink-0 text-[#A5B8A2]" />
          <span className="truncate flex-1 text-left">Search...</span>
          <kbd className="hidden sm:inline-flex items-center rounded border border-white/16 bg-black/25 px-1.5 py-0.5 text-[0.65rem] font-semibold text-[#B9C2BA] shrink-0">
            Ctrl K
          </kbd>
        </button>

        <Link
          to="/collection?tab=bookm"
          aria-label="Saved bookmarks"
          title={`Bookmarks (${bookmarkCount})`}
          className="relative hidden md:flex h-8 w-8 items-center justify-center rounded-md text-[#C7CBC2] hover:bg-white/10 hover:text-white transition"
        >
          <Bookmark className="h-4 w-4" />
          {bookmarkCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#CB5A42] px-1 text-[0.6rem] font-bold text-white">
              {bookmarkCount > 99 ? "99+" : bookmarkCount}
            </span>
          )}
        </Link>

        <button
          type="button"
          onClick={() => toggleTheme()}
          aria-label={theme === "light" ? "Switch to Nocturnal Museum dark theme" : "Switch to Living Systems light theme"}
          title={theme === "light" ? "Nocturnal Museum (Dark)" : "Living Systems (Light)"}
          className="flex h-8 w-8 items-center justify-center rounded-md text-[#C7CBC2] hover:bg-white/10 hover:text-white transition cursor-pointer"
        >
          {theme === "light" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4 text-[#C0A574]" />}
        </button>

        <NavLink
          to="/settings"
          aria-label="Settings"
          title="Settings"
          className={({ isActive }) =>
            [
              "flex h-8 w-8 items-center justify-center rounded-md transition",
              isActive
                ? "bg-white/16 text-white"
                : "text-[#C7CBC2] hover:bg-white/10 hover:text-white",
            ].join(" ")
          }
        >
          <Settings className="h-4 w-4" />
        </NavLink>

        {/* Native Tauri Window Controls */}
        <div className="ml-1 flex items-center border-l border-white/10">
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
