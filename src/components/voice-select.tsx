"use client";

import { useState } from "react";
import { cn, inputClass, selectStyle } from "@/components/ui";
import { VOICES } from "@/lib/constants";
import { VoicePreviewButton } from "./voice-preview-button";

/** Voice dropdown with a Play button for the voice that is picked. */
export function VoiceSelect({
  name,
  defaultValue,
  allowAutomatic = false,
  language = "roman-urdu",
  className,
}: {
  name: string;
  defaultValue: string;
  allowAutomatic?: boolean;
  language?: string;
  className?: string;
}) {
  const [voice, setVoice] = useState(defaultValue);
  return (
    <div className={cn("flex min-w-0 flex-1 items-center gap-2", className)}>
      <select style={selectStyle} name={name} value={voice} onChange={(e) => setVoice(e.target.value)} className={inputClass}>
        {allowAutomatic && <option value="">Automatic</option>}
        {VOICES.map((v) => (
          <option key={v.value} value={v.value}>
            {v.label}
          </option>
        ))}
      </select>
      <VoicePreviewButton key={`${voice}-${language}`} voice={voice} language={language} />
    </div>
  );
}
