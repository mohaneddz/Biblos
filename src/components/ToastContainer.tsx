import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { toastService, type Toast } from "../services/toastService";

const TOAST_LEAF: Record<Toast["type"], string> = { error: "#E0694F", success: "#8FC078", warning: "#D9B45B", info: "#A5B8A2" };

export function ToastContainer() {
  const [toasts, setToasts] = useState<Toast[]>([]);

  useEffect(() => {
    return toastService.subscribe((updatedToasts) => {
      setToasts(updatedToasts);
    });
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div role="status" className="pointer-events-none fixed bottom-6 right-6 z-[9999] flex w-full max-w-sm flex-col gap-2.5">
      {toasts.map((toast) => (
        <div key={toast.id} className="animate-toast-in pointer-events-auto flex items-center gap-3.5 rounded-lg bg-[#16211b] py-3 pl-4 pr-2 text-[#F2F0E6] shadow-[0_14px_34px_rgba(8,14,11,0.36)]">
          <span aria-hidden="true" className="h-3.5 w-3.5 shrink-0 [border-radius:0_70%_0_70%]" style={{ backgroundColor: TOAST_LEAF[toast.type] }} />
          <p className="flex-1 text-[0.92rem] leading-snug">{toast.message}</p>
          <button type="button" onClick={() => toastService.dismiss(toast.id)} aria-label="Dismiss" className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full opacity-60 hover:opacity-100">
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
