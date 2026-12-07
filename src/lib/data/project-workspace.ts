import "server-only";
import { castNames, type CastRow } from "../cast";
import { isValidObjectId } from "mongoose";
import { getCurrentUser } from "../auth";
import { voiceOf, type CharacterStyle, type VoiceMode } from "../constants";
import { connectDB } from "../db";
import { Character } from "../models/Character";
import { Project } from "../models/Project";
import { renderIssues } from "../render/readiness";
import { STALE_RENDER_MS } from "../render/render";
import { talkingAvailable } from "../ai/talking";
import { STALE_TALK_MS } from "../script/talking-clips";
import { localVideoAvailable } from "../ai/video-local";
import { STALE_ANIMATE_MS } from "../script/animate-clips";
import { characterVoices, looksOf, resolveCast, speakersOf } from "../voice/scene-voices";
import { buildImagePrompt, buildVideoPrompt, charactersInScene, stripFormat, type PromptCharacter } from "../script/prompts";
import { cleanSounds, type SceneSound } from "../sfx/sounds";
import { imageUrl } from "./characters";
import { getMyProject, type ProjectSummary } from "./projects";

export type CastMember = { id: string; name: string; imageUrl: string | null; style: CharacterStyle; voice: string | null };

export type SceneView = {
  id: string;
  number: number;
  durationSec: number;
  visual: string;
  camera: string;
  motion: string;
  place: string; // where the shot happens
  beat: string; // hook, setup, build, twist or payoff (empty for older scripts)
  dialogue: { speaker: string; line: string }[];
  sounds: SceneSound[]; // sound effects (ambient under the scene, spot ones at a moment)
  cast: string[]; // character names that appear in this scene
  imagePrompt: string;
  videoPrompt: string;
  keyframeUrl: string | null;
  /** What the AI check found off in the keyframe (null = it fits the scene, or it was not checked). */
  keyframeCheck: string | null;
  clipUrl: string | null;
  /** Where the clip came from: a talking clip, a local animation or an upload. */
  clipKind: "talk" | "anim" | "upload" | null;
  clipDuration: number | null;
  clipHasAudio: boolean;
  voiceUrl: string | null;
  voiceDuration: number | null;
  talk: { status: "queued" | "running" | "failed" | null; error: string | null; available: boolean };
  animate: { status: "queued" | "running" | "failed" | null; error: string | null; progress: number; available: boolean };
};

export type FinishView = {
  voice: {
    mode: VoiceMode;
    cast: { speaker: string; voice: string }[];
    recordingUrl: string | null;
    recordingDuration: number | null;
    voicedScenes: number;
    scenesWithDialogue: number;
  };
  captions: boolean;
  musicUrl: string | null;
  musicVolume: number;
  render: { status: "idle" | "running" | "done" | "failed"; step: string; progress: number; error: string | null; videoUrl: string | null };
  issues: string[];
};

export type ProjectWorkspace = {
  project: ProjectSummary;
  targetSeconds: number;
  cast: CastMember[]; // saved characters in this project's cast
  roles: CastRow[]; // the whole cast: who plays which part
  library: CastMember[]; // all of the user's characters, for the picker
  script: null | {
    title: string;
    logline: string;
    world: string; // the story's look: main places, light, colours, props
    instructions: string;
    totalSeconds: number;
    keyframesDone: number;
    scenes: SceneView[];
  };
  finish: FinishView | null;
};

type RawCharacter = { _id: unknown; name: string; style?: string | null; dnaPrompt: string; masterFile?: string | null; images?: { file: string }[] | null; voice?: string | null };

function toCast(c: RawCharacter): CastMember {
  const id = String(c._id);
  const file = c.masterFile ?? c.images?.at(-1)?.file ?? null;
  return { id, name: c.name, imageUrl: file ? imageUrl(id, file) : null, style: (c.style ?? "3d-animated") as CharacterStyle, voice: c.voice ?? null };
}

/** Everything the project page needs, scoped to the signed-in user. */
export async function getProjectWorkspace(id: string): Promise<ProjectWorkspace | null> {
  if (!isValidObjectId(id)) return null;
  const project = await getMyProject(id);
  if (!project) return null;

  const user = await getCurrentUser();
  await connectDB();
  const [doc, characters] = await Promise.all([
    Project.findOne({ _id: id, userId: user.id }, { characterIds: 1, roles: 1, targetSeconds: 1, script: 1, voice: 1, finish: 1, render: 1, style: 1 }).lean(),
    Character.find({ userId: user.id }, { name: 1, style: 1, dnaPrompt: 1, masterFile: 1, images: 1, voice: 1 }).sort({ updatedAt: -1 }).lean(),
  ]);
  if (!doc) return null;

  const media = (kind: string, file: string) => `/api/projects/${id}/media/${kind}/${file}`;
  const talking = talkingAvailable();
  const animating = localVideoAvailable();
  const byId = new Map(characters.map((c) => [String(c._id), c]));
  // Keep the order the user picked; skip characters that were deleted since.
  const picked = (doc.characterIds ?? []).map((cid) => byId.get(String(cid))).filter((c): c is (typeof characters)[number] => !!c);
  const playing = castNames(doc.roles);
  const promptCast: PromptCharacter[] = picked.map((c) => ({ name: playing.get(String(c._id)) ?? c.name, dnaPrompt: c.dnaPrompt, style: (c.style ?? "3d-animated") as CharacterStyle }));

  const script = doc.script
    ? {
        title: doc.script.title,
        logline: doc.script.logline ?? "",
        world: doc.script.world ?? "",
        instructions: doc.script.instructions ?? "",
        totalSeconds: Math.round((doc.script.scenes ?? []).reduce((sum, s) => sum + (s.durationSec ?? 5), 0)),
        keyframesDone: (doc.script.scenes ?? []).filter((s) => s.keyframeFile).length,
        scenes: (doc.script.scenes ?? []).map((s, i) => {
          const scene = {
            durationSec: s.durationSec ?? 5,
            visual: stripFormat(s.visual),
            camera: s.camera ?? "",
            motion: s.motion ?? "",
            place: s.place ?? "",
            dialogue: (s.dialogue ?? []).map((d) => ({ speaker: d.speaker, line: d.line })),
          };
          return {
            id: String(s._id),
            number: i + 1,
            beat: s.beat ?? "",
            ...scene,
            sounds: cleanSounds(s.sounds, s.durationSec ?? 5),
            cast: charactersInScene(scene, promptCast).map((c) => c.name),
            imagePrompt: buildImagePrompt(scene, promptCast, project.aspectRatio, doc.style, doc.script?.characters ?? [], doc.script?.world ?? ""),
            videoPrompt: buildVideoPrompt(scene, project.language),
            keyframeUrl: s.keyframeFile ? `/api/projects/${id}/keyframes/${s.keyframeFile}` : null,
            keyframeCheck: s.keyframeFile ? (s.keyframeCheck ?? null) : null,
            clipUrl: s.clipFile ? media("clips", s.clipFile) : null,
            clipKind: clipKindOf(s.clipFile),
            clipDuration: s.clipDuration ?? null,
            clipHasAudio: !!s.clipHasAudio,
            voiceUrl: s.voiceFile ? media("voice", s.voiceFile) : null,
            voiceDuration: s.voiceDuration ?? null,
            talk: {
              status: s.talkStatus && s.talkStatus !== "failed" && s.talkStartedAt && Date.now() - new Date(s.talkStartedAt).getTime() > STALE_TALK_MS ? null : (s.talkStatus ?? null),
              error: s.talkError ?? null,
              available: talking,
            },
            animate: {
              status:
                s.animateStatus && s.animateStatus !== "failed" && s.animateStartedAt && Date.now() - new Date(s.animateStartedAt).getTime() > STALE_ANIMATE_MS
                  ? null
                  : (s.animateStatus ?? null),
              error: s.animateError ?? null,
              progress: s.animateProgress ?? 0,
              available: animating,
            },
          };
        }),
      }
    : null;

  const scenes = doc.script?.scenes ?? [];
  const r = doc.render;
  const stale = r?.status === "running" && r.startedAt && Date.now() - new Date(r.startedAt).getTime() > STALE_RENDER_MS;
  const finish: FinishView | null = doc.script
    ? {
        voice: {
          mode: (doc.voice?.mode ?? "tts") as VoiceMode,
          cast: resolveCast(speakersOf(scenes), doc.voice?.cast ?? [], await characterVoices(user.id, doc.characterIds ?? [], doc.roles), looksOf(doc.script, doc.roles ?? [])),
          recordingUrl: doc.voice?.recordingFile ? media("recording", doc.voice.recordingFile) : null,
          recordingDuration: doc.voice?.recordingDuration ?? null,
          voicedScenes: scenes.filter((s) => s.voiceFile).length,
          scenesWithDialogue: scenes.filter((s) => (s.dialogue ?? []).length).length,
        },
        captions: doc.finish?.captions !== false,
        musicUrl: doc.finish?.musicFile ? media("music", doc.finish.musicFile) : null,
        musicVolume: doc.finish?.musicVolume ?? 15,
        render: {
          status: stale ? "failed" : (r?.status ?? "idle"),
          step: r?.step ?? "",
          progress: r?.progress ?? 0,
          error: stale ? "The render stopped (the server may have restarted). Please render again." : (r?.error ?? null),
          videoUrl: r?.file ? media("renders", r.file) : null,
        },
        issues: renderIssues(scenes, doc.voice).map((i) => (i.sceneNumber ? `Scene ${i.sceneNumber} ${i.message}` : i.message)),
      }
    : null;

  return {
    project,
    finish,
    targetSeconds: doc.targetSeconds ?? 30,
    cast: picked.map(toCast),
    // Projects from before roles existed: their saved characters, the first one as the hero.
    roles: doc.roles?.length
      ? doc.roles.map((r) => ({
          name: r.name,
          role: (r.role ?? "side") as CastRow["role"],
          about: r.about ?? "",
          characterId: r.characterId && byId.has(String(r.characterId)) ? String(r.characterId) : null,
          voice: voiceOf(r.voice) ? r.voice! : null,
        }))
      : picked.map((c, i) => ({ name: c.name, role: i ? "side" : "hero", about: "", characterId: String(c._id), voice: voiceOf(c.voice) ? c.voice! : null })),
    library: characters.map(toCast),
    script,
  };
}

function clipKindOf(file: string | null | undefined): SceneView["clipKind"] {
  if (!file) return null;
  if (file.startsWith("talk-")) return "talk";
  if (file.startsWith("anim-")) return "anim";
  return "upload";
}
