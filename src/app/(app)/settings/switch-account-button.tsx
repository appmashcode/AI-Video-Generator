"use client";

import { useTransition } from "react";
import { Loader2 } from "lucide-react";
import { buttonClass } from "@/components/ui";
import { switchKeySet } from "./actions";

/** Switches the active AI account; the action revalidates, so every page and the sidebar update. */
export function SwitchAccountButton({ keyset }: { keyset: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      className={buttonClass.secondary}
      onClick={() =>
        start(async () => {
          const form = new FormData();
          form.set("keyset", keyset);
          await switchKeySet(form);
        })
      }
    >
      {pending && <Loader2 className="size-4 animate-spin" />}
      {pending ? "Switching..." : "Use this account"}
    </button>
  );
}
