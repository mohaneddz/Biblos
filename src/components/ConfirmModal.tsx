import { useEffect, useState } from "react";
import { confirmService, type ConfirmOptions } from "../services/confirmService";

export function ConfirmModal() {
  const [request, setRequest] = useState<ConfirmOptions | null>(null);

  useEffect(() => confirmService.subscribe(setRequest), []);

  useEffect(() => {
    if (!request) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        request.onCancel?.();
        confirmService.hide();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [request]);

  if (!request) return null;

  const handleConfirm = () => {
    request.onConfirm();
    confirmService.hide();
  };

  const handleCancel = () => {
    request.onCancel?.();
    confirmService.hide();
  };

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/55 backdrop-blur-sm p-4 animate-fade-in"
      onClick={handleCancel}
    >
      <div
        className="w-full max-w-sm overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-primary)] p-6 shadow-2xl animate-zoom-in"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-lg font-extrabold text-[var(--ink-primary)]">{request.title}</h2>
        <p className="mt-2.5 text-sm leading-6 text-[var(--ink-secondary)]">{request.message}</p>
        <div className="mt-6 flex justify-end gap-2.5">
          <button
            type="button"
            className="ghost-button !rounded-lg !min-h-8 !px-3.5 text-xs"
            onClick={handleCancel}
          >
            {request.cancelText || "Cancel"}
          </button>
          <button
            type="button"
            className="primary-button !rounded-lg !min-h-8 !px-4 text-xs"
            onClick={handleConfirm}
          >
            {request.confirmText || "Confirm"}
          </button>
        </div>
      </div>
    </div>
  );
}
