// Editor settings shared by the browser editor (preview) and the FFmpeg render, so both agree.
// No server-only imports here.

export type Transition = "cut" | "fade" | "flash";
export type CaptionStyle = "tiktok" | "box" | "minimal";
export type ScreenPosition = "top" | "middle" | "bottom";
export type TextSize = "S" | "M" | "L";
export type OverlayStyle = "bold" | "box" | "yellow";

export type TimedLine = { text: string; start: number; end: number };

export type TextOverlay = {
  id: string;
  text: string;
  start: number;
  end: number;
  position: ScreenPosition;
  style: OverlayStyle;
  size: TextSize;
};

export type EditSettings = {
  captionStyle: CaptionStyle;
  captionPosition: ScreenPosition;
  captionSize: TextSize;
  /** null = captions are made automatically from the voice; a list = the creator edited them. */
  captionItems: TimedLine[] | null;
  texts: TextOverlay[];
  voiceVolume: number; // 0 to 200 (%), AI voice or recording
  clipVolume: number; // 0 to 200 (%), sound inside uploaded clips
  sfxVolume: number; // 0 to 200 (%), the scenes' sound effects
  musicStart: number; // seconds into the video when music starts
  musicFadeIn: boolean;
  musicFadeOut: boolean;
};

export const DEFAULT_EDIT: EditSettings = {
  captionStyle: "tiktok",
  captionPosition: "bottom",
  captionSize: "M",
  captionItems: null,
  texts: [],
  voiceVolume: 100,
  clipVolume: 100,
  sfxVolume: 100,
  musicStart: 0,
  musicFadeIn: false,
  musicFadeOut: true,
};

/** The AI voice starts this long after its scene starts (seconds). */
export const VOICE_DELAY = 0.2;
/** Length of a fade or flash on each side of a cut (seconds). */
export const TRANSITION_SEC = 0.3;
/** Scene length limits (seconds). */
export const MIN_SCENE_SEC = 1;
export const MAX_SCENE_SEC = 10;

/** Font size as a share of the frame's shorter side. */
export const SIZE_FACTOR: Record<TextSize, number> = { S: 0.055, M: 0.075, L: 0.095 };

export const TRANSITIONS: { value: Transition; label: string }[] = [
  { value: "cut", label: "Cut" },
  { value: "fade", label: "Fade (black)" },
  { value: "flash", label: "Flash (white)" },
];
export const CAPTION_STYLES: { value: CaptionStyle; label: string; help: string }[] = [
  { value: "tiktok", label: "TikTok", help: "Bold white, words turn yellow as they are spoken" },
  { value: "box", label: "Box", help: "White text on a dark box" },
  { value: "minimal", label: "Minimal", help: "Simple white text with a thin outline" },
];
export const OVERLAY_STYLES: { value: OverlayStyle; label: string }[] = [
  { value: "bold", label: "Bold white" },
  { value: "yellow", label: "Bold yellow" },
  { value: "box", label: "Dark box" },
];
export const POSITIONS: { value: ScreenPosition; label: string }[] = [
  { value: "top", label: "Top" },
  { value: "middle", label: "Middle" },
  { value: "bottom", label: "Bottom" },
];
export const SIZES: { value: TextSize; label: string }[] = [
  { value: "S", label: "Small" },
  { value: "M", label: "Medium" },
  { value: "L", label: "Large" },
];

/** Distance from the top or bottom edge for each position, as a share of frame height. */
export const CAPTION_MARGIN: Record<ScreenPosition, number> = { top: 0.12, middle: 0, bottom: 0.2 };
export const OVERLAY_MARGIN: Record<ScreenPosition, number> = { top: 0.08, middle: 0, bottom: 0.08 };
