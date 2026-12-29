import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";

export type SelectOption = {
  value: string;
  label: string;
  icon?: ReactNode;
  /** Options that share a group are listed together under this heading. */
  group?: string;
};

type SelectProps = {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  "aria-label": string;
  /** "underlined" sits on paper, "ground" on the dark strips. */
  variant?: "underlined" | "ground";
  className?: string;
};

const MAX_LIST_HEIGHT = 320;
const GAP = 6;
const EDGE = 8;
const TYPEAHEAD_MS = 600;

/** A dropdown in the app's own dress. Focus stays on the button while the list is open. */
export function Select({ value, options, onChange, variant = "underlined", className = "", "aria-label": label }: SelectProps) {
  const listId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: "", at: 0 });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [place, setPlace] = useState<CSSProperties>({ visibility: "hidden" });

  const selectedIndex = Math.max(0, options.findIndex((option) => option.value === value));
  const selected = options[selectedIndex];
  const optionId = (index: number) => `${listId}option${index}`;

  const show = (index = selectedIndex) => {
    setActive(index);
    setOpen(true);
  };

  const close = () => {
    setOpen(false);
    setPlace({ visibility: "hidden" });
  };

  const choose = (index: number) => {
    close();
    const next = options[index];
    if (next && next.value !== value) onChange(next.value);
  };

  useLayoutEffect(() => {
    if (!open) return;
    const position = () => {
      const button = buttonRef.current;
      const list = listRef.current;
      if (!button || !list) return;
      const anchor = button.getBoundingClientRect();
      const below = window.innerHeight - anchor.bottom - GAP - EDGE;
      const above = anchor.top - GAP - EDGE;
      const wanted = Math.min(MAX_LIST_HEIGHT, list.scrollHeight + 2);
      const flip = below < wanted && above > below;
      const width = Math.max(anchor.width, list.offsetWidth);
      setPlace({
        left: Math.max(EDGE, Math.min(anchor.left, window.innerWidth - width - EDGE)),
        minWidth: anchor.width,
        maxHeight: Math.min(MAX_LIST_HEIGHT, flip ? above : below),
        ...(flip ? { bottom: window.innerHeight - anchor.top + GAP } : { top: anchor.bottom + GAP }),
      });
    };
    position();
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    return () => {
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
    };
  }, [open, options.length]);

  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!buttonRef.current?.contains(target) && !listRef.current?.contains(target)) close();
    };
    document.addEventListener("pointerdown", dismiss, true);
    return () => document.removeEventListener("pointerdown", dismiss, true);
  }, [open]);

  const placed = place.visibility !== "hidden";
  useEffect(() => {
    if (open && placed) document.getElementById(optionId(active))?.scrollIntoView({ block: "nearest" });
  }, [open, placed, active]);

  /** The next option whose label starts with what was just typed. */
  const search = (key: string) => {
    const now = Date.now();
    typed.current = { text: (now - typed.current.at > TYPEAHEAD_MS ? "" : typed.current.text) + key.toLowerCase(), at: now };
    const { text } = typed.current;
    const from = (open ? active : selectedIndex) + (text.length === 1 ? 1 : 0);
    const found = options
      .map((_, offset) => (from + offset) % options.length)
      .find((index) => options[index].label.toLowerCase().startsWith(text));
    if (found === undefined) return;
    if (open) setActive(found);
    else onChange(options[found].value);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const { key } = event;
    const printable = key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey;
    const midSearch = Date.now() - typed.current.at < TYPEAHEAD_MS;

    if (printable && (key !== " " || midSearch)) {
      event.preventDefault();
      search(key);
      return;
    }
    if (!open) {
      if (key === "ArrowDown" || key === "ArrowUp" || key === "Enter" || key === " ") {
        event.preventDefault();
        show();
      }
      return;
    }
    if (key === "Tab") {
      close();
      return;
    }

    const last = options.length - 1;
    const moves: Record<string, number> = { ArrowDown: Math.min(last, active + 1), ArrowUp: Math.max(0, active - 1), Home: 0, End: last };
    if (key in moves) setActive(moves[key]);
    else if (key === "Enter" || key === " ") choose(active);
    else if (key === "Escape") close();
    else return;
    event.preventDefault();
    // A dialog around the select must not close along with the list.
    event.nativeEvent.stopPropagation();
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? optionId(active) : undefined}
        onClick={() => {
          // WebKit does not focus a button on click, and the keys need it.
          buttonRef.current?.focus();
          if (open) close();
          else show();
        }}
        onBlur={close}
        onKeyDown={handleKeyDown}
        className={`select-trigger ${variant}-select ${open ? "is-open" : ""} ${className}`}
      >
        {selected?.icon && <span className="select-icon">{selected.icon}</span>}
        <span className="min-w-0 flex-1 truncate">{selected?.label}</span>
        <ChevronDown aria-hidden="true" className="select-chevron h-4 w-4 shrink-0" />
      </button>

      {open &&
        createPortal(
          <div
            ref={listRef}
            id={listId}
            role="listbox"
            aria-label={label}
            className="select-list"
            style={place}
            // Pressing inside the list, its scrollbar included, must not take focus off the button.
            onMouseDown={(event) => event.preventDefault()}
          >
            {options.map((option, index) => (
              <div key={option.value} role="presentation">
                {option.group && option.group !== options[index - 1]?.group && <p className="select-group">{option.group}</p>}
                <div
                  id={optionId(index)}
                  role="option"
                  aria-selected={index === selectedIndex}
                  className={`select-option ${index === active ? "is-active" : ""}`}
                  onMouseMove={() => setActive(index)}
                  onClick={(event) => {
                    // The select may sit inside a label, which would pass this click back to the button.
                    event.preventDefault();
                    choose(index);
                  }}
                >
                  {option.icon && <span className="select-icon">{option.icon}</span>}
                  <span className="flex-1 whitespace-nowrap">{option.label}</span>
                  <Check aria-hidden="true" className={`h-3.5 w-3.5 shrink-0 ${index === selectedIndex ? "" : "invisible"}`} />
                </div>
              </div>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
