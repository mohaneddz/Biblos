export type BiblosTheme = "light" | "dark";

const THEME_STORAGE_KEY = "biblos.theme";
const THEME_EVENT = "biblos-theme-changed";

export function getStoredTheme(): BiblosTheme {
  if (typeof window === "undefined") {
    return "light";
  }
  const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
  if (saved === "light" || saved === "dark") {
    return saved;
  }
  return "light";
}

export function applyTheme(theme: BiblosTheme): void {
  if (typeof document !== "undefined") {
    document.documentElement.setAttribute("data-theme", theme);
    document.documentElement.style.colorScheme = theme;
  }
  if (typeof window !== "undefined") {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    window.dispatchEvent(new CustomEvent<BiblosTheme>(THEME_EVENT, { detail: theme }));
  }
}

export function toggleTheme(): BiblosTheme {
  const next: BiblosTheme = getStoredTheme() === "light" ? "dark" : "light";
  applyTheme(next);
  return next;
}

export function subscribeTheme(listener: (theme: BiblosTheme) => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }
  const handler = (event: Event) => {
    const custom = event as CustomEvent<BiblosTheme>;
    listener(custom.detail ?? getStoredTheme());
  };
  window.addEventListener(THEME_EVENT, handler);
  return () => window.removeEventListener(THEME_EVENT, handler);
}
