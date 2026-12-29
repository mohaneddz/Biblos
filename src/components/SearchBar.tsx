import { Search, X } from "lucide-react";

type SearchBarProps = {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  onLookup?: () => void;
  lookupLabel?: string;
  lookupDisabled?: boolean;
  busy?: boolean;
  statusLabel?: string;
};

export function SearchBar({
  value,
  onChange,
  placeholder = "Search species, scientific name, family...",
  onLookup,
  lookupLabel = "Lookup Online",
  lookupDisabled,
  busy = false,
  statusLabel,
}: SearchBarProps) {
  return (
    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
      <label className="relative flex min-w-0 flex-1 items-center gap-2.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2 focus-within:border-[var(--accent-primary)] transition">
        <Search className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" />
        <input
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          spellCheck={false}
          autoComplete="off"
          onKeyDown={(event) => {
            if (event.key === "Enter" && onLookup && !lookupDisabled) {
              onLookup();
            }
          }}
          className="min-w-0 flex-1 bg-transparent text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] outline-none"
        />
        {value && (
          <button
            type="button"
            onClick={() => onChange("")}
            aria-label="Clear search"
            className="rounded p-0.5 text-[var(--ink-muted)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--ink-primary)] transition cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </label>

      {onLookup ? (
        <button
          type="button"
          className="primary-button shrink-0 !rounded-lg !min-h-[2.45rem] !px-4 text-xs"
          onClick={onLookup}
          disabled={lookupDisabled}
        >
          {busy ? (
            <span className="inline-flex items-center gap-2">
              <span className="spinner-dots" aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
              <span>{lookupLabel}</span>
            </span>
          ) : (
            <>
              <Search className="h-3.5 w-3.5" />
              <span>{lookupLabel}</span>
            </>
          )}
        </button>
      ) : null}

      {statusLabel ? (
        <span className="text-xs text-[var(--ink-muted)] lg:hidden">{statusLabel}</span>
      ) : null}
    </div>
  );
}
