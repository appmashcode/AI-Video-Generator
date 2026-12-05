"use client";

import { useEffect, useRef, useState, type ComponentProps } from "react";
import { useFormStatus } from "react-dom";
import { AlertTriangle, Loader2 } from "lucide-react";
import { buttonClass, cn } from "./ui";

/**
 * A button that opens an in-app "are you sure?" dialog and only sends its form when the user confirms.
 * Put it inside the <form> it should submit.
 */
export function ConfirmButton({
  message,
  heading = "Are you sure?",
  confirmLabel = "Delete",
  onClick,
  ...props
}: Omit<ComponentProps<"button">, "type"> & { message: string; heading?: string; confirmLabel?: string }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const { pending } = useFormStatus();

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  // Close once the form has been sent and finished.
  const wasPending = useRef(false);
  useEffect(() => {
    if (wasPending.current && !pending) setOpen(false);
    wasPending.current = pending;
  }, [pending]);

  return (
    <>
      <button
        ref={trigger}
        type="button"
        {...props}
        onClick={(event) => {
          onClick?.(event);
          if (!event.defaultPrevented) setOpen(true);
        }}
      />
      <dialog
        ref={dialog}
        onClose={() => setOpen(false)}
        onClick={(e) => {
          if (e.target === e.currentTarget && !pending) setOpen(false); // click on the backdrop
        }}
        className="m-auto w-[min(92vw,26rem)] rounded-2xl border border-white/10 bg-zinc-900 p-0 text-zinc-100 shadow-2xl shadow-black/60 backdrop:bg-black/60 backdrop:backdrop-blur-sm"
      >
        <div className="flex gap-4 p-6">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-red-500/15">
            <AlertTriangle className="size-5 text-red-400" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-base font-semibold">{heading}</h2>
            <p className="text-sm leading-relaxed text-zinc-400">{message}</p>
          </div>
        </div>
        <div className="flex justify-end gap-2 border-t border-white/5 bg-white/[0.02] px-6 py-4">
          <button type="button" autoFocus disabled={pending} onClick={() => setOpen(false)} className={cn(buttonClass.secondary, "px-4 py-2")}>
            Cancel
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => trigger.current?.form?.requestSubmit()}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-red-500 disabled:opacity-60"
          >
            {pending && <Loader2 className="size-4 animate-spin" />}
            {confirmLabel}
          </button>
        </div>
      </dialog>
    </>
  );
}
