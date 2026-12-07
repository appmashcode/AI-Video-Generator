"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ImageOff } from "lucide-react";
import type { EditorData } from "@/lib/data/editor";
import { toCards, type Segment } from "@/lib/editor/timeline";
import {
  CAPTION_MARGIN,
  OVERLAY_MARGIN,
  SIZE_FACTOR,
  TRANSITION_SEC,
  VOICE_DELAY,
  type CaptionStyle,
  type OverlayStyle,
  type ScreenPosition,
  type TimedLine,
} from "@/lib/editor/types";
import { soundOf } from "@/lib/sfx/sounds";
import type { EditorState } from "./editor-state";

const YELLOW = "#FFE100";
const RATIO = { "9:16": 9 / 16, "16:9": 16 / 9, "1:1": 1 } as const;
/** Re-seek a media element only when it drifts this far from the clock (seeking too often stutters). */
const DRIFT = 0.3;

/** Keeps a media element in step with the editor clock. */
function sync(el: HTMLMediaElement | null | undefined, opts: { active: boolean; at: number; playing: boolean; volume: number }) {
  if (!el) return;
  const volume = Math.max(0, Math.min(1, opts.volume));
  if (!opts.active || volume === 0) {
    if (!el.paused) el.pause();
    return;
  }
  el.volume = volume;
  if (Math.abs(el.currentTime - opts.at) > DRIFT || el.paused !== !opts.playing) {
    if (Number.isFinite(opts.at) && opts.at >= 0) el.currentTime = opts.at;
  }
  if (opts.playing && el.paused) el.play().catch(() => {});
  if (!opts.playing && !el.paused) el.pause();
}

function textStyle(kind: CaptionStyle | OverlayStyle, font: number): CSSProperties {
  const base: CSSProperties = { fontFamily: "Arial, Helvetica, sans-serif", fontSize: font, lineHeight: 1.15, textAlign: "center" };
  if (kind === "box") {
    return { ...base, fontWeight: 700, color: "white", background: "rgba(0,0,0,0.6)", padding: `${font * 0.15}px ${font * 0.3}px`, borderRadius: font * 0.12 };
  }
  if (kind === "minimal") {
    return { ...base, fontWeight: 400, color: "white", WebkitTextStroke: `${Math.max(1, font / 18)}px black`, paintOrder: "stroke fill" };
  }
  return {
    ...base,
    fontWeight: 800,
    color: kind === "yellow" ? YELLOW : "white",
    WebkitTextStroke: `${font / 6}px black`,
    paintOrder: "stroke fill",
    textShadow: "0 2px 4px rgba(0,0,0,0.5)",
  };
}

function placement(position: ScreenPosition, margin: number, height: number, width: number): CSSProperties {
  const side = (60 / 1080) * Math.min(width, height);
  const common: CSSProperties = { position: "absolute", left: side, right: side, display: "flex", justifyContent: "center", pointerEvents: "none" };
  if (position === "middle") return { ...common, top: 0, bottom: 0, alignItems: "center" };
  return position === "top" ? { ...common, top: margin * height } : { ...common, bottom: margin * height };
}

export function Preview({
  data,
  state,
  segments,
  captionLines,
  time,
  playing,
}: {
  data: EditorData;
  state: EditorState;
  segments: Segment[];
  captionLines: TimedLine[];
  time: number;
  playing: boolean;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const videos = useRef(new Map<string, HTMLVideoElement>());
  const voices = useRef(new Map<string, HTMLAudioElement>());
  const sfx = useRef(new Map<string, HTMLAudioElement>());
  const soundsById = useMemo(() => new Map(data.scenes.map((s) => [s.id, s.sounds])), [data.scenes]);
  const recording = useRef<HTMLAudioElement>(null);
  const music = useRef<HTMLAudioElement>(null);

  const sceneById = useMemo(() => new Map(state.scenes.map((s) => [s.id, s])), [state.scenes]);
  // The last segment stays on screen while a recording finishes (the render holds its last frame).
  const activeIndex = Math.max(0, segments.findIndex((s) => time >= s.start && time < s.start + s.duration));
  const lastIndex = segments.length - 1;
  const current = time >= (segments[lastIndex]?.start ?? 0) + (segments[lastIndex]?.duration ?? 0) ? lastIndex : activeIndex;

  const { edit } = state;
  const mode = data.mode;

  // Keep every media element in step with the clock.
  useEffect(() => {
    segments.forEach((seg, i) => {
      const scene = sceneById.get(seg.sceneId);
      if (!scene) return;
      const active = i === current && time < seg.start + seg.duration;
      const at = scene.trimStart + (time - seg.start);
      const holding = scene.clipDuration !== null && at >= scene.clipDuration - 0.05;
      const clipVol = scene.clipHasAudio && mode !== "recording" ? (edit.clipVolume / 100) * (mode === "clip" ? 1 : 0.25) : 0;
      const video = videos.current.get(scene.id);
      if (video) {
        // Show the right frame even when muted or paused.
        if (active && Math.abs(video.currentTime - Math.min(at, (scene.clipDuration ?? at) - 0.05)) > DRIFT) {
          video.currentTime = Math.max(0, Math.min(at, (scene.clipDuration ?? at) - 0.05));
        }
        video.muted = clipVol === 0;
        if (clipVol > 0) video.volume = Math.min(1, clipVol);
        if (active && playing && !holding) video.play().catch(() => {});
        else if (!video.paused) video.pause();
      }
      if (mode === "tts") {
        const v = voices.current.get(scene.id);
        const vt = time - seg.start - VOICE_DELAY;
        sync(v, { active: scene.voiceDuration !== null && vt >= 0 && vt < scene.voiceDuration, at: vt, playing, volume: edit.voiceVolume / 100 });
      }
      // Sound effects, at the same volumes as the render: ambient ones loop under the scene, spot ones play once.
      const speech = mode === "recording" || (mode === "tts" ? scene.voiceDuration !== null : scene.dialogue.length > 0);
      for (const s of soundsById.get(scene.id) ?? []) {
        const el = sfx.current.get(`${scene.id}:${s.sound}`);
        if (!el) continue;
        const t = time - seg.start;
        const length = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : null;
        const ambient = soundOf(s.sound)?.kind === "ambient";
        const volume = (edit.sfxVolume / 100) * (ambient ? (speech ? 0.3 : 0.5) : 0.6);
        if (ambient) sync(el, { active, at: length ? t % length : t, playing, volume });
        else sync(el, { active: active && t >= s.at && t < s.at + (length ?? 6), at: t - s.at, playing, volume });
      }
    });
    if (mode === "recording") {
      sync(recording.current, { active: !!data.recordingDuration && time < data.recordingDuration, at: time, playing, volume: edit.voiceVolume / 100 });
    }
    const m = music.current;
    if (m && data.musicUrl) {
      const total = segments.reduce((n, s) => n + s.duration, 0);
      const end = Math.max(total, (data.recordingDuration ?? 0) + 0.3);
      let gain = state.musicVolume / 100;
      if (edit.musicFadeIn) gain *= Math.min(1, (time - edit.musicStart) / 1.5);
      if (edit.musicFadeOut) gain *= Math.min(1, Math.max(0, (end - time) / 1.5));
      const duration = Number.isFinite(m.duration) && m.duration > 0 ? m.duration : null;
      const at = duration ? (time - edit.musicStart) % duration : time - edit.musicStart;
      sync(m, { active: time >= edit.musicStart, at, playing, volume: gain });
    }
  });

  // Captions and text overlays.
  const cards = useMemo(() => toCards(captionLines), [captionLines]);
  const card = state.captionsEnabled ? cards.find((c) => time >= c.start && time < c.end + 0.05) : undefined;
  const overlays = edit.texts.filter((t) => t.text.trim() && time >= t.start && time < t.end);
  const short = Math.min(size.width, size.height);

  // Dip to black or white around cuts that have a transition.
  let dip: { color: string; opacity: number } | null = null;
  for (let i = 1; i < segments.length; i++) {
    const t = sceneById.get(segments[i].sceneId)?.transition;
    if (!t || t === "cut") continue;
    const distance = Math.abs(time - segments[i].start);
    if (distance < TRANSITION_SEC) dip = { color: t === "flash" ? "white" : "black", opacity: 1 - distance / TRANSITION_SEC };
  }

  const ratio = RATIO[data.aspectRatio];
  return (
    <div className="flex justify-center rounded-2xl border border-white/10 bg-black/40 p-3">
      <div
        ref={frame}
        className="relative overflow-hidden rounded-lg bg-black"
        style={ratio < 1 ? { height: "min(62vh, 720px)", aspectRatio: `${ratio}` } : { width: "100%", aspectRatio: `${ratio}` }}
      >
        {segments.map((seg, i) => {
          const scene = sceneById.get(seg.sceneId);
          if (!scene) return null;
          const visible = i === current;
          const progress = Math.max(0, Math.min(1, (time - seg.start) / seg.duration));
          return (
            <div key={scene.id} className="absolute inset-0" style={{ opacity: visible ? 1 : 0 }}>
              {scene.clipUrl ? (
                <video
                  ref={(el) => {
                    if (el) videos.current.set(scene.id, el);
                    else videos.current.delete(scene.id);
                  }}
                  src={scene.clipUrl}
                  playsInline
                  preload="auto"
                  muted
                  className="size-full object-cover"
                />
              ) : scene.keyframeUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={scene.keyframeUrl}
                  alt=""
                  className="size-full object-cover"
                  style={{ transform: `scale(${1 + 0.12 * (visible ? progress : 0)})`, transformOrigin: "center" }}
                />
              ) : (
                <div className="flex size-full flex-col items-center justify-center gap-2 text-xs text-zinc-500">
                  <ImageOff className="size-6" /> Scene {scene.number} has no clip or keyframe
                </div>
              )}
              {mode === "tts" && scene.voiceUrl && (
                <audio
                  ref={(el) => {
                    if (el) voices.current.set(scene.id, el);
                    else voices.current.delete(scene.id);
                  }}
                  src={scene.voiceUrl}
                  preload="auto"
                />
              )}
              {(soundsById.get(scene.id) ?? []).map((s) => (
                <audio
                  key={s.sound}
                  ref={(el) => {
                    const key = `${scene.id}:${s.sound}`;
                    if (el) sfx.current.set(key, el);
                    else sfx.current.delete(key);
                  }}
                  src={`/api/sfx/${s.sound}`}
                  preload="auto"
                />
              ))}
            </div>
          );
        })}

        {dip && <div className="pointer-events-none absolute inset-0" style={{ background: dip.color, opacity: dip.opacity }} />}

        {card && short > 0 && (
          <div style={placement(edit.captionPosition, CAPTION_MARGIN[edit.captionPosition], size.height, size.width)}>
            <span style={textStyle(edit.captionStyle, short * SIZE_FACTOR[edit.captionSize])}>
              {card.words.map((w, i) => (
                <span key={i} style={edit.captionStyle === "tiktok" && time >= w.start ? { color: YELLOW } : undefined}>
                  {w.text}
                  {i < card.words.length - 1 ? " " : ""}
                </span>
              ))}
            </span>
          </div>
        )}

        {short > 0 &&
          overlays.map((o) => (
            <div key={o.id} style={placement(o.position, OVERLAY_MARGIN[o.position], size.height, size.width)}>
              <span style={textStyle(o.style, short * SIZE_FACTOR[o.size])}>{o.text}</span>
            </div>
          ))}

        {mode === "recording" && data.recordingUrl && <audio ref={recording} src={data.recordingUrl} preload="auto" />}
        {data.musicUrl && <audio ref={music} src={data.musicUrl} preload="auto" loop />}
      </div>
    </div>
  );
}
