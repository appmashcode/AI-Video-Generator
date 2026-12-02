import type { SceneDoc, VoiceSettings } from "../models/Project";

export type ReadinessIssue = { sceneNumber?: number; message: string };

/** What still blocks a render. Empty means the video can be rendered. */
export function renderIssues(scenes: SceneDoc[], voice: VoiceSettings | undefined): ReadinessIssue[] {
  const issues: ReadinessIssue[] = [];
  if (!scenes.length) issues.push({ message: "The script has no scenes." });
  scenes.forEach((s, i) => {
    if (!s.clipFile && !s.keyframeFile) issues.push({ sceneNumber: i + 1, message: "needs a clip or a keyframe" });
  });
  const mode = voice?.mode ?? "tts";
  if (mode === "tts") {
    scenes.forEach((s, i) => {
      if ((s.dialogue ?? []).length && !s.voiceFile) issues.push({ sceneNumber: i + 1, message: "has dialogue but no AI voice yet" });
    });
  }
  if (mode === "recording" && !voice?.recordingFile) issues.push({ message: "Upload your voice recording first." });
  return issues;
}
