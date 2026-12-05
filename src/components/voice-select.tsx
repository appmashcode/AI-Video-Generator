"use client";

import { useState } from "react";
import { cn, inputClass, selectStyle } from "@/components/ui";
import { VOICES } from "@/lib/constants";
import { VoicePreviewButton } from "./voice-preview-button";

/** The voice list for a <select>: character voices (they act the line out) first, then plain ones. */
export function VoiceOptions() {
  return (
    <>
      <optgroup label="Character voices (acted)">
        {VOICES.filter((v) => v.group === "character").map((v) => (
          <option key={v.value} value={v.value}>
            {v.label}
          </option>
        ))}
      </optgroup>
      <optgroup label="Plain voices">
        {VOICES.filter((v) => v.group === "plain").map((v) => (
          <option key={v.value} value={v.value}>
            {v.label}
          </option>
        ))}
      </optgroup>
    </>
  );
}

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
        <VoiceOptions />
      </select>
      <VoicePreviewButton key={`${voice}-${language}`} voice={voice} language={language} />
    </div>
  );
}
