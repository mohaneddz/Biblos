import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { moveFrame, resizeFrame, type CropFrame, type CropHandle } from "../../utils/cropFrame";

const HANDLES: (CropHandle & { cursor: string })[] = [
  { horizontal: -1, vertical: -1, cursor: "nwse-resize" },
  { horizontal: 0, vertical: -1, cursor: "ns-resize" },
  { horizontal: 1, vertical: -1, cursor: "nesw-resize" },
  { horizontal: 1, vertical: 0, cursor: "ew-resize" },
  { horizontal: 1, vertical: 1, cursor: "nwse-resize" },
  { horizontal: 0, vertical: 1, cursor: "ns-resize" },
  { horizontal: -1, vertical: 1, cursor: "nesw-resize" },
  { horizontal: -1, vertical: 0, cursor: "ew-resize" },
];

const NUDGE = 0.02;
const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-NUDGE, 0],
  ArrowRight: [NUDGE, 0],
  ArrowUp: [0, -NUDGE],
  ArrowDown: [0, NUDGE],
};

const share = (value: number) => `${value * 100}%`;

/** A photo with a frame over it. Fits flush to its stage's width or height depending on aspect ratio. */
export function PhotoCrop({ url, frame, onChange }: { url: string; frame: CropFrame; onChange: (frame: CropFrame) => void }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const photoRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; frame: CropFrame; handle: CropHandle | null } | null>(null);
  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

  useLayoutEffect(() => {
    const node = containerRef.current;
    if (!node) return;
    const measure = () => {
      const rect = node.getBoundingClientRect();
      setStageSize({ w: rect.width, h: rect.height });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const fitted =
    stageSize.w > 0 && stageSize.h > 0 && naturalSize.w > 0 && naturalSize.h > 0
      ? (() => {
          const scale = Math.min(stageSize.w / naturalSize.w, stageSize.h / naturalSize.h);
          return { width: Math.round(naturalSize.w * scale), height: Math.round(naturalSize.h * scale) };
        })()
      : null;

  const start = (handle: CropHandle | null) => (event: PointerEvent<HTMLElement>) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, y: event.clientY, frame, handle };
  };

  const follow = (event: PointerEvent<HTMLElement>) => {
    const box = photoRef.current?.getBoundingClientRect();
    if (!drag.current || !box) return;
    event.stopPropagation();
    const dx = (event.clientX - drag.current.x) / box.width;
    const dy = (event.clientY - drag.current.y) / box.height;
    const { frame: from, handle } = drag.current;
    onChange(handle ? resizeFrame(from, handle, dx, dy) : moveFrame(from, dx, dy));
  };

  const release = () => {
    drag.current = null;
  };

  const nudge = (event: KeyboardEvent) => {
    const step = ARROWS[event.key];
    if (!step) return;
    event.preventDefault();
    onChange(event.shiftKey ? resizeFrame(frame, { horizontal: 1, vertical: 1 }, ...step) : moveFrame(frame, ...step));
  };

  const place = { left: share(frame.x), top: share(frame.y), width: share(frame.width), height: share(frame.height) };

  return (
    <div ref={containerRef} className="flex h-full w-full items-center justify-center">
      <div
        ref={photoRef}
        className="relative max-h-full max-w-full touch-none select-none"
        style={fitted ? { width: fitted.width, height: fitted.height } : undefined}
      >
        <img
          src={url}
          alt=""
          draggable={false}
          onLoad={(event) => setNaturalSize({ w: event.currentTarget.naturalWidth, h: event.currentTarget.naturalHeight })}
          className={fitted ? "block h-full w-full object-contain" : "block max-h-full max-w-full object-contain"}
        />
        <div aria-hidden="true" className="absolute inset-0 overflow-hidden">
          <div className="absolute shadow-[0_0_0_100vmax_rgba(11,17,14,0.62)]" style={place} />
        </div>
        <div
          role="group"
          tabIndex={0}
          aria-label="Crop frame. Arrow keys move it, Shift with arrow keys resizes it."
          onPointerDown={start(null)}
          onPointerMove={follow}
          onPointerUp={release}
          onPointerCancel={release}
          onKeyDown={nudge}
          className="absolute cursor-move border-2 border-white shadow-[0_0_0_1px_rgba(11,17,14,0.55)] outline-none focus-visible:border-[var(--accent-primary)]"
          style={place}
        >
          {HANDLES.map((handle) => (
            <span
              key={`${handle.horizontal}${handle.vertical}`}
              aria-hidden="true"
              onPointerDown={start(handle)}
              onPointerMove={follow}
              onPointerUp={release}
              onPointerCancel={release}
              className="absolute flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center"
              style={{ left: share((handle.horizontal + 1) / 2), top: share((handle.vertical + 1) / 2), cursor: handle.cursor }}
            >
              <span className="h-3 w-3 rounded-full border border-[#0b110e]/50 bg-white" />
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
