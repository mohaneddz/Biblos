import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

type DialogProps = {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
};

const FOCUSABLE = "a[href], button:not([disabled]), input:not([disabled]), textarea, [tabindex='0']";

/** Modal sheet. Traps focus while open and hands it back when closed. */
export function Dialog({ title, onClose, children, footer, className = "max-w-md" }: DialogProps) {
  const titleId = useId();
  const sheetRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const sheet = sheetRef.current;
    const first = sheet?.querySelector<HTMLElement>("[autofocus], input, [role=combobox], textarea") ?? sheet?.querySelector<HTMLElement>("footer button, button");
    first?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeRef.current();
      if (event.key !== "Tab" || !sheet) return;
      const stops = [...sheet.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const edge = event.shiftKey ? stops[0] : stops[stops.length - 1];
      if (document.activeElement === edge) {
        event.preventDefault();
        (event.shiftKey ? stops[stops.length - 1] : stops[0])?.focus();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      opener?.focus?.();
    };
  }, []);

  return (
    <div className="animate-fade-in fixed inset-0 z-[200] flex items-center justify-center bg-[#0b110e]/60 p-4" onMouseDown={onClose}>
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onMouseDown={(event) => event.stopPropagation()}
        className={`reveal-in flex max-h-[86vh] w-full flex-col rounded-lg bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-[var(--shadow-panel)] ${className}`}
      >
        <header className="flex items-start justify-between gap-6 px-7 pt-6">
          <h2 id={titleId} className="font-display text-[1.6rem] font-medium leading-tight">
            {title}
          </h2>
          <button type="button" onClick={onClose} aria-label="Close" className="quiet-button -mr-2 -mt-0.5 shrink-0">
            <X className="h-5 w-5" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-7 py-5">{children}</div>
        {footer && <footer className="flex flex-wrap justify-end gap-3 px-7 pb-6">{footer}</footer>}
      </div>
    </div>
  );
}
