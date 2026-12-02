import "server-only";
import { toCards } from "../editor/timeline";
import {
  CAPTION_MARGIN,
  OVERLAY_MARGIN,
  SIZE_FACTOR,
  type CaptionStyle,
  type OverlayStyle,
  type ScreenPosition,
  type TextOverlay,
  type TextSize,
  type TimedLine,
} from "../editor/types";

function assTime(seconds: number) {
  const cs = Math.max(0, Math.round(seconds * 100));
  const h = Math.floor(cs / 360000);
  const m = Math.floor((cs % 360000) / 6000);
  const s = Math.floor((cs % 6000) / 100);
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs % 100).padStart(2, "0")}`;
}

const escapeAss = (text: string) => text.replace(/\\/g, "＼").replace(/[{}]/g, "").replace(/\n/g, " ");

// ASS colours are &HAABBGGRR.
const WHITE = "&H00FFFFFF";
const YELLOW = "&H0000E1FF";
const BLACK = "&H00000000";
const BOX = "&H64000000";

/** Numpad-style alignment: 8 = top centre, 5 = middle, 2 = bottom centre. */
const ALIGN: Record<ScreenPosition, number> = { top: 8, middle: 5, bottom: 2 };

type StyleSpec = { primary: string; secondary: string; bold: boolean; outline: number; shadow: number; box: boolean };

const CAPTION_LOOK: Record<CaptionStyle, (font: number) => StyleSpec> = {
  // Karaoke: words start white (secondary) and turn yellow (primary) as they are spoken.
  tiktok: (f) => ({ primary: YELLOW, secondary: WHITE, bold: true, outline: Math.round(f / 12), shadow: 2, box: false }),
  box: (f) => ({ primary: WHITE, secondary: WHITE, bold: true, outline: Math.round(f / 6), shadow: 0, box: true }),
  minimal: (f) => ({ primary: WHITE, secondary: WHITE, bold: false, outline: Math.max(2, Math.round(f / 25)), shadow: 1, box: false }),
};

const OVERLAY_LOOK: Record<OverlayStyle, (font: number) => StyleSpec> = {
  bold: (f) => ({ primary: WHITE, secondary: WHITE, bold: true, outline: Math.round(f / 10), shadow: 2, box: false }),
  yellow: (f) => ({ primary: YELLOW, secondary: YELLOW, bold: true, outline: Math.round(f / 10), shadow: 2, box: false }),
  box: (f) => ({ primary: WHITE, secondary: WHITE, bold: true, outline: Math.round(f / 6), shadow: 0, box: true }),
};

function styleLine(name: string, font: number, look: StyleSpec, position: ScreenPosition, marginV: number) {
  // BorderStyle 3 = opaque box drawn in the outline colour.
  const outlineColour = look.box ? BOX : BLACK;
  return `Style: ${name},Arial,${font},${look.primary},${look.secondary},${outlineColour},${BOX},${look.bold ? -1 : 0},0,0,0,100,100,0,0,${look.box ? 3 : 1},${look.outline},${look.shadow},${ALIGN[position]},60,60,${marginV},1`;
}

export type CaptionOptions = {
  lines: TimedLine[];
  overlays: TextOverlay[];
  style: CaptionStyle;
  position: ScreenPosition;
  size: TextSize;
};

/** ASS subtitles for FFmpeg to burn in: captions plus any text overlays. */
export function toAss({ lines, overlays, style, position, size }: CaptionOptions, width: number, height: number) {
  const short = Math.min(width, height);
  const fontFor = (s: TextSize) => Math.round(short * SIZE_FACTOR[s]);
  const captionFont = fontFor(size);

  const styles = [styleLine("Caption", captionFont, CAPTION_LOOK[style](captionFont), position, Math.round(height * CAPTION_MARGIN[position]))];
  overlays.forEach((o, i) => {
    const f = fontFor(o.size);
    styles.push(styleLine(`Text${i}`, f, OVERLAY_LOOK[o.style](f), o.position, Math.round(height * OVERLAY_MARGIN[o.position])));
  });

  const karaoke = style === "tiktok";
  const captionEvents = toCards(lines).map((card) => {
    const text = card.words
      .map((w) => (karaoke ? `{\\k${Math.max(1, Math.round((w.end - w.start) * 100))}}` : "") + escapeAss(w.text))
      .join(" ");
    return `Dialogue: 1,${assTime(card.start)},${assTime(card.end + 0.05)},Caption,,0,0,0,,${text}`;
  });
  // Overlays sit on a higher layer than captions.
  const overlayEvents = overlays.flatMap((o, i) =>
    o.text.trim() && o.end > o.start ? [`Dialogue: 2,${assTime(o.start)},${assTime(o.end)},Text${i},,0,0,0,,${escapeAss(o.text.trim())}`] : [],
  );

  return `[Script Info]
ScriptType: v4.00+
PlayResX: ${width}
PlayResY: ${height}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
${styles.join("\n")}

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${[...captionEvents, ...overlayEvents].join("\n")}
`;
}
