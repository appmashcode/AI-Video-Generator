"use client";

import { CHARACTER_STYLES } from "@/lib/constants";

/**
 * Art style cards, each showing the same character drawn in that style so the difference is easy to see.
 * Controlled (value + onChange) or uncontrolled (defaultValue). Sends the choice as a radio named `name`.
 */
export function StylePicker({
  name = "style",
  value,
  defaultValue = CHARACTER_STYLES[0].value,
  onChange,
}: {
  name?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
      {CHARACTER_STYLES.map((s) => (
        <label
          key={s.value}
          className="cursor-pointer overflow-hidden rounded-lg border border-white/10 bg-white/5 text-center text-sm text-zinc-300 transition hover:border-white/25 has-[:checked]:border-violet-500/70 has-[:checked]:bg-violet-500/15 has-[:checked]:text-white has-[:checked]:ring-2 has-[:checked]:ring-violet-500/40 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-violet-400"
        >
          <input
            type="radio"
            name={name}
            value={s.value}
            className="sr-only"
            {...(value !== undefined ? { checked: value === s.value, onChange: () => onChange?.(s.value) } : { defaultChecked: defaultValue === s.value })}
          />
          {/* eslint-disable-next-line @next/next/no-img-element -- small static sample */}
          <img src={`/style-samples/${s.value}.jpg`} alt={`${s.label} example`} width={320} height={320} loading="lazy" className="aspect-square w-full object-cover" />
          <span className="block px-2 py-2 leading-tight">{s.label}</span>
        </label>
      ))}
    </div>
  );
}
