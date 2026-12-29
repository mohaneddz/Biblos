import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";

type PageHeaderProps = {
  title: string;
  eyebrow?: string;
  description: React.ReactNode;
  storageKey: string;
  actions?: React.ReactNode;
};

export function PageHeader({ title, eyebrow = "ENCYCLOPEDIA", description, storageKey, actions }: PageHeaderProps) {
  const [isCollapsed, setIsCollapsed] = useState(() => {
    if (typeof window !== "undefined") {
      return window.localStorage.getItem(`biblos.header-collapsed.${storageKey}`) === "true";
    }
    return false;
  });

  const toggle = () => {
    setIsCollapsed((prev) => {
      const next = !prev;
      window.localStorage.setItem(`biblos.header-collapsed.${storageKey}`, String(next));
      return next;
    });
  };

  return (
    <section className="border-b border-[var(--border-hairline)] pb-4 pt-1 shrink-0">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div className="flex flex-col gap-1 min-w-0">
          <span className="eyebrow-label">{eyebrow}</span>
          <div className="flex flex-col gap-2 lg:flex-row lg:items-baseline lg:gap-6">
            <h1 className="page-title select-none tracking-[-0.03em]">{title}</h1>
            {!isCollapsed && (
              <div className="max-w-2xl border-l-0 lg:border-l lg:border-[var(--border-hairline)] lg:pl-5 text-sm leading-relaxed text-[var(--ink-secondary)]">
                {description}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-start md:self-end">
          {actions}
          <button
            type="button"
            onClick={toggle}
            className="flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] transition cursor-pointer shrink-0"
            title={isCollapsed ? "Show summary" : "Compact header"}
            aria-label={isCollapsed ? "Show summary" : "Compact header"}
          >
            {isCollapsed ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </section>
  );
}
