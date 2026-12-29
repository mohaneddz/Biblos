import { useEffect, useState } from "react";
import { confirmService, type ConfirmOptions } from "../services/confirmService";
import { Dialog } from "./Dialog";

export function ConfirmModal() {
  const [request, setRequest] = useState<ConfirmOptions | null>(null);

  useEffect(() => confirmService.subscribe(setRequest), []);

  if (!request) return null;

  const cancel = () => {
    request.onCancel?.();
    confirmService.hide();
  };

  return (
    <Dialog
      title={request.title}
      onClose={cancel}
      className="max-w-sm"
      footer={
        <>
          <button type="button" className="ghost-button" onClick={cancel}>
            {request.cancelText || "Cancel"}
          </button>
          <button
            type="button"
            className="primary-button"
            onClick={() => {
              request.onConfirm();
              confirmService.hide();
            }}
          >
            {request.confirmText || "Confirm"}
          </button>
        </>
      }
    >
      <p className="leading-relaxed text-[var(--ink-secondary)]">{request.message}</p>
    </Dialog>
  );
}
