import type { ComponentProps, CSSProperties, ReactNode } from "react";
import { BRAND } from "@/lib/brand";

export function cn(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(" ");
}

export const buttonClass = {
  primary:
    "inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-sea-600 to-teal-600 px-4 py-2.5 text-sm font-medium text-white shadow-lg shadow-sea-900/30 transition hover:from-sea-500 hover:to-teal-500 disabled:cursor-not-allowed disabled:opacity-60",
  secondary:
    "inline-flex items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-sm font-medium text-zinc-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-60",
  ghost:
    "inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm text-zinc-400 transition hover:bg-white/5 hover:text-zinc-100",
  danger:
    "inline-flex items-center justify-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300 transition hover:bg-red-500/20 disabled:opacity-60",
};

export const inputClass =
  "w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 outline-none transition focus:border-sea-500/60 focus:ring-2 focus:ring-sea-500/20";

export function Card({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("rounded-2xl border border-white/10 bg-white/[0.03] p-5", className)} {...props} />;
}

export function Badge({ children, tone = "default" }: { children: ReactNode; tone?: "default" | "accent" | "green" | "amber" }) {
  const tones = {
    default: "border-white/10 bg-white/5 text-zinc-300",
    accent: "border-sea-500/30 bg-sea-500/10 text-sea-300",
    green: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
    amber: "border-amber-500/30 bg-amber-500/10 text-amber-300",
  };
  return (
    <span className={cn("inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium", tones[tone])}>
      {children}
    </span>
  );
}

export function Label({ children, htmlFor }: { children: ReactNode; htmlFor: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium text-zinc-300">
      {children}
    </label>
  );
}

export function FieldError({ messages }: { messages?: string[] }) {
  if (!messages?.length) return null;
  return <p className="mt-1.5 text-xs text-red-400">{messages[0]}</p>;
}

export function PageHeader({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-white">{title}</h1>
        {description && <p className="mt-1 text-sm text-zinc-400">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-lg bg-white/5", className)} />;
}

/** The studio's mark: a speech bubble with a play button (talking cartoon videos). Same drawing as app/icon.svg. */
export function LogoMark({ className }: { className?: string }) {
  // The tile is a CSS gradient (not SVG defs), so two marks on one page never fight over gradient ids.
  return (
    <span
      aria-hidden
      className={cn(
        "relative grid size-9 shrink-0 place-items-center overflow-hidden rounded-[27%] bg-gradient-to-br from-sea-500 via-teal-600 to-cyan-700 shadow-lg shadow-teal-950/50 ring-1 ring-inset ring-white/15",
        className,
      )}
    >
      <svg viewBox="0 0 64 64" className="size-full">
        <path
          d="M22 13h20a10 10 0 0 1 10 10v11a10 10 0 0 1-10 10H30.5l-8.6 7.1c-1.3 1.1-3.3.2-3.3-1.5v-6.1A10 10 0 0 1 12 34V23a10 10 0 0 1 10-10z"
          fill="#fff"
        />
        <path d="M28.5 22.3c0-1.5 1.6-2.4 2.9-1.6l9.6 6.2c1.2.8 1.2 2.5 0 3.3l-9.6 6.2c-1.3.8-2.9-.1-2.9-1.6z" fill="#0d9488" />
      </svg>
    </span>
  );
}

/** Mark and name. The name comes from BRAND, so a rename happens in one place. */
export function Logo({ className }: { className?: string }) {
  const [first, ...rest] = BRAND.name.split(" ");
  return (
    <span className={cn("flex items-center gap-2.5 text-white", className)}>
      <LogoMark />
      <span className="text-[18px] font-bold leading-none tracking-tight">
        {first}
        {rest.length > 0 && <span className="font-medium text-sea-300"> {rest.join(" ")}</span>}
      </span>
    </span>
  );
}

/** Dropdown look: own chevron set in from the edge, with room so text never runs under it. */
export const selectStyle: CSSProperties = {
  appearance: "none",
  WebkitAppearance: "none",
  backgroundImage:
    "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23a1a1aa' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")",
  backgroundRepeat: "no-repeat",
  backgroundPosition: "right 0.85rem center",
  backgroundSize: "1rem",
  paddingRight: "2.5rem",
};
