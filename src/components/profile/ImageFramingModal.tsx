import { useRef, useState } from "react";
import {
  Check,
  FlipHorizontal2,
  FlipVertical2,
  Move,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  DEFAULT_IMAGE_FRAMING,
  getImageFraming,
  isDefaultFraming,
  setImageFraming,
  type SpeciesImageFraming,
} from "../../services/speciesMedia";
import { toastService } from "../../services/toastService";
import type { Animal } from "../../types/animal";
import { displayNameOf, lineageOf } from "../../utils/lineage";
import { Dialog } from "../Dialog";
import { LineageFrame } from "../living/LineageFrame";

type ImageFramingModalProps = {
  animal: Animal;
  imageUrl: string;
  onClose: () => void;
};

export function ImageFramingModal({ animal, imageUrl, onClose }: ImageFramingModalProps) {
  const name = displayNameOf(animal);
  const lineage = lineageOf(animal);
  const [framing, setFraming] = useState<SpeciesImageFraming>(
    () => getImageFraming(animal.id, imageUrl) ?? { ...DEFAULT_IMAGE_FRAMING },
  );
  const [dragging, setDragging] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: framing.x,
      originY: framing.y,
    };
    setDragging(true);
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const stage = stageRef.current;
    if (!drag || !stage || drag.pointerId !== e.pointerId) return;

    const rect = stage.getBoundingClientRect();
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    // Account for flip direction so dragging right always moves the visible picture right
    const signX = framing.flipX ? -1 : 1;
    const signY = framing.flipY ? -1 : 1;
    const speed = 135 / Math.max(1, framing.zoom * 0.85);
    const nextX = Math.max(0, Math.min(100, drag.originX - (dx / Math.max(1, rect.width)) * speed * signX));
    const nextY = Math.max(0, Math.min(100, drag.originY - (dy / Math.max(1, rect.height)) * speed * signY));

    setFraming((prev) => ({
      ...prev,
      x: Math.round(nextX * 10) / 10,
      y: Math.round(nextY * 10) / 10,
    }));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragRef.current = null;
    setDragging(false);
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.12 : -0.12;
    setFraming((prev) => ({
      ...prev,
      zoom: Math.round(Math.max(1, Math.min(3.5, prev.zoom + delta)) * 100) / 100,
    }));
  };

  function handleSave() {
    setImageFraming(animal.id, imageUrl, framing);
    toastService.success(isDefaultFraming(framing) ? "Reset photo framing" : "Saved photo framing");
    onClose();
  }

  const flipTransform =
    framing.flipX || framing.flipY
      ? `scale(${framing.flipX ? -1 : 1}, ${framing.flipY ? -1 : 1})`
      : undefined;

  return (
    <Dialog
      title={`Frame ${name}`}
      onClose={onClose}
      className="max-w-2xl"
      footer={
        <>
          <button
            type="button"
            onClick={() => setFraming({ ...DEFAULT_IMAGE_FRAMING })}
            disabled={isDefaultFraming(framing)}
            className="ghost-button mr-auto text-xs disabled:opacity-40"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </button>
          <button type="button" onClick={onClose} className="ghost-button text-xs">
            Cancel
          </button>
          <button type="button" onClick={handleSave} className="primary-button text-xs">
            <Check className="h-3.5 w-3.5" /> Save framing
          </button>
        </>
      }
    >
      <div className="grid gap-5">
        <p className="text-[0.86rem] leading-relaxed text-[var(--ink-secondary)]">
          Drag directly on the photograph to choose which part sits in the main frame, scroll or slide to zoom in, and flip if desired.
        </p>

        {/* Live Interactive LineageFrame Preview */}
        <div
          ref={stageRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onWheel={handleWheel}
          className={`relative select-none touch-none ${dragging ? "cursor-grabbing" : "cursor-grab"}`}
        >
          <LineageFrame shape={lineage.shape} className="h-[clamp(15rem,42vh,22rem)] w-full">
            <div className="relative h-full w-full overflow-hidden bg-[var(--bg-surface-muted)]">
              <div className="h-full w-full" style={{ transform: flipTransform }}>
                <img
                  src={imageUrl}
                  alt={name}
                  draggable={false}
                  style={{
                    objectPosition: `${framing.x}% ${framing.y}%`,
                    transformOrigin: `${framing.x}% ${framing.y}%`,
                    transform: framing.zoom > 1 ? `scale(${framing.zoom})` : undefined,
                  }}
                  className="h-full w-full object-cover"
                />
              </div>

              {/* Subtle rule-of-thirds guide visible while dragging */}
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-0 transition-opacity duration-200 ${
                  dragging ? "opacity-100" : "opacity-0"
                }`}
              >
                <div className="absolute inset-y-0 left-1/3 w-px bg-white/35" />
                <div className="absolute inset-y-0 left-2/3 w-px bg-white/35" />
                <div className="absolute inset-x-0 top-1/3 h-px bg-white/35" />
                <div className="absolute inset-x-0 top-2/3 h-px bg-white/35" />
              </div>
            </div>
          </LineageFrame>

          <span className="pointer-events-none absolute bottom-4 left-6 z-20 inline-flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-[0.7rem] font-medium text-white/90 backdrop-blur-sm">
            <Move className="h-3 w-3" />
            Drag to pan · Scroll to zoom
          </span>
        </div>

        {/* Zoom + Flip Controls */}
        <div className="grid gap-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Zoom out"
              onClick={() =>
                setFraming((prev) => ({
                  ...prev,
                  zoom: Math.round(Math.max(1, prev.zoom - 0.15) * 100) / 100,
                }))
              }
              className="quiet-button !h-8 !w-8 shrink-0"
            >
              <ZoomOut className="h-4 w-4" />
            </button>

            <input
              type="range"
              min={1}
              max={3.5}
              step={0.05}
              aria-label="Zoom level"
              value={framing.zoom}
              onChange={(e) =>
                setFraming((prev) => ({ ...prev, zoom: Number(e.target.value) }))
              }
              className="h-1.5 flex-1 cursor-pointer accent-[var(--accent-primary)]"
            />

            <button
              type="button"
              aria-label="Zoom in"
              onClick={() =>
                setFraming((prev) => ({
                  ...prev,
                  zoom: Math.round(Math.min(3.5, prev.zoom + 0.15) * 100) / 100,
                }))
              }
              className="quiet-button !h-8 !w-8 shrink-0"
            >
              <ZoomIn className="h-4 w-4" />
            </button>

            <span className="w-12 text-right text-xs font-semibold tabular-nums text-[var(--ink-secondary)]">
              {framing.zoom.toFixed(2)}×
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                aria-pressed={framing.flipX}
                onClick={() => setFraming((prev) => ({ ...prev, flipX: !prev.flipX }))}
                className={`ghost-button !min-h-8 !px-3 text-xs ${
                  framing.flipX ? "!border-[var(--accent-primary)] !bg-[var(--accent-primary-soft)] !text-[var(--accent-primary)]" : ""
                }`}
              >
                <FlipHorizontal2 className="h-3.5 w-3.5" /> Flip horizontal
              </button>
              <button
                type="button"
                aria-pressed={framing.flipY}
                onClick={() => setFraming((prev) => ({ ...prev, flipY: !prev.flipY }))}
                className={`ghost-button !min-h-8 !px-3 text-xs ${
                  framing.flipY ? "!border-[var(--accent-primary)] !bg-[var(--accent-primary-soft)] !text-[var(--accent-primary)]" : ""
                }`}
              >
                <FlipVertical2 className="h-3.5 w-3.5" /> Flip vertical
              </button>
            </div>

            <span className="text-[0.72rem] tabular-nums text-[var(--ink-muted)]">
              Focus {Math.round(framing.x)}%, {Math.round(framing.y)}%
            </span>
          </div>
        </div>
      </div>
    </Dialog>
  );
}
