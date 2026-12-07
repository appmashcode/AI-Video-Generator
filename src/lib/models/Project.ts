import "server-only";
import { Schema, type Types } from "mongoose";
import { ASPECT_RATIOS, CAST_ROLES, CHARACTER_STYLES, GENRES, LANGUAGES, PROJECT_STATUSES, values } from "../constants";
import type { EditSettings } from "../editor/types";
import type { SceneSound } from "../sfx/sounds";
import { defineModel } from "./define-model";

// Types are written by hand: Mongoose's InferSchemaType recurses forever on these nested schemas.

export interface DialogueLine {
  speaker: string;
  line: string;
}

/** One scene = one shot = one AI video clip. */
export interface SceneDoc {
  _id: Types.ObjectId;
  durationSec: number;
  visual: string; // what we see (English)
  camera: string; // shot type and movement (English)
  motion: string; // what moves during the clip (English)
  place?: string; // where the shot happens, the same words for every scene in that place (English)
  beat?: string; // what the scene does for the story: hook, setup, build, twist or payoff
  dialogue: DialogueLine[]; // in the project's language
  sounds?: SceneSound[]; // sound effects: ambient ones loop under the scene, spot ones play once at `at` seconds
  keyframeFile?: string | null; // first frame image, stored at storage/projects/<id>/keyframes/<file>
  keyframeCheck?: string | null; // what the AI check found wrong with the keyframe (null = it matches the scene)
  clipFile?: string | null; // uploaded video, storage/projects/<id>/clips/<file>
  clipDuration?: number | null;
  clipHasAudio?: boolean;
  voiceFile?: string | null; // AI voice for this scene's dialogue, storage/projects/<id>/voice/<file>
  voiceDuration?: number | null;
  talkStatus?: "queued" | "running" | "failed" | null; // local talking-clip job for this scene
  talkError?: string | null;
  talkStartedAt?: Date | null;
  animateStatus?: "queued" | "running" | "failed" | null; // local image-to-video job for this scene
  animateError?: string | null;
  animateStartedAt?: Date | null;
  animateProgress?: number | null; // 0..1
  voiceLines?: VoiceLine[]; // when each line is spoken inside voiceFile
  trimStart?: number; // editor: where the clip starts playing (seconds into the clip)
  transition?: "cut" | "fade" | "flash"; // editor: how this scene starts
}

/** Timing of one spoken line inside a scene's voice file (seconds). */
export interface VoiceLine {
  text: string;
  start: number;
  end: number;
}

export interface VoiceSettings {
  mode: "clip" | "tts" | "recording";
  cast: { speaker: string; voice: string }[];
  recordingFile: string | null;
  recordingDuration: number | null;
  transcript?: VoiceLine[]; // timed text of the recording, reused for captions
  transcriptFile?: string | null; // the recording file the transcript belongs to
}

export interface FinishSettings {
  captions: boolean;
  musicFile: string | null;
  musicVolume: number; // 0 to 100
}

export interface RenderState {
  status: "idle" | "running" | "done" | "failed";
  step: string;
  progress: number; // 0 to 100
  file: string | null; // storage/projects/<id>/renders/<file>
  error: string | null;
  startedAt: Date | null;
  finishedAt: Date | null;
}

export interface ScriptDoc {
  title: string;
  logline: string;
  /** Fixed look of every character in the script (saved characters and ones the writer invented), used in every keyframe. */
  characters?: { name: string; look: string }[];
  /** The story's world: main places, time of day, colours and recurring props, so every shot looks like one video. */
  world?: string;
  scenes: SceneDoc[];
  instructions: string;
  generatedAt: Date;
}

export interface ProjectDoc {
  userId: Types.ObjectId;
  title: string;
  idea: string;
  genre: string;
  language: string;
  aspectRatio: string;
  status: string;
  characterIds: Types.ObjectId[]; // saved characters in the cast (kept in step with roles)
  /** The story's cast: who plays which part. A member may be a saved character or a new one AI designs. */
  roles?: { name: string; role: string; about?: string; characterId?: Types.ObjectId | null; voice?: string | null }[];
  style?: string; // art style used when no character sets one (voice-to-video projects)
  source?: "script" | "voice"; // how the project was started
  targetSeconds: number;
  script: ScriptDoc | null;
  voice?: VoiceSettings;
  finish?: FinishSettings;
  render?: RenderState;
  edit?: Partial<EditSettings>;
  createdAt: Date;
  updatedAt: Date;
}

const dialogueSchema = new Schema(
  {
    speaker: { type: String, required: true, trim: true },
    line: { type: String, required: true, trim: true },
  },
  { _id: false },
);

// Prompts are built from these fields when read, so they always use the characters' current DNA.
const sceneSchema = new Schema({
  durationSec: { type: Number, default: 5, min: 1, max: 10 },
  visual: { type: String, required: true, trim: true },
  camera: { type: String, default: "", trim: true },
  motion: { type: String, default: "", trim: true },
  place: { type: String, default: "", trim: true },
  beat: { type: String, default: "" },
  dialogue: { type: [dialogueSchema], default: [] },
  sounds: {
    type: [new Schema({ sound: { type: String, required: true }, at: { type: Number, default: 0, min: 0 } }, { _id: false })],
    default: [],
  },
  keyframeFile: { type: String, default: null },
  keyframeCheck: { type: String, default: null },
  clipFile: { type: String, default: null },
  clipDuration: { type: Number, default: null },
  clipHasAudio: { type: Boolean, default: false },
  voiceFile: { type: String, default: null },
  voiceDuration: { type: Number, default: null },
  talkStatus: { type: String, enum: ["queued", "running", "failed", null], default: null },
  talkError: { type: String, default: null },
  talkStartedAt: { type: Date, default: null },
  animateStatus: { type: String, enum: ["queued", "running", "failed", null], default: null },
  animateError: { type: String, default: null },
  animateStartedAt: { type: Date, default: null },
  animateProgress: { type: Number, default: null },
  voiceLines: {
    type: [new Schema({ text: String, start: Number, end: Number }, { _id: false })],
    default: [],
  },
  trimStart: { type: Number, default: 0, min: 0 },
  transition: { type: String, enum: ["cut", "fade", "flash"], default: "cut" },
});

const timedLineSchema = new Schema({ text: String, start: Number, end: Number }, { _id: false });

const editSchema = new Schema(
  {
    captionStyle: { type: String, enum: ["tiktok", "box", "minimal"], default: "tiktok" },
    captionPosition: { type: String, enum: ["top", "middle", "bottom"], default: "bottom" },
    captionSize: { type: String, enum: ["S", "M", "L"], default: "M" },
    captionItems: { type: [timedLineSchema], default: undefined }, // unset = automatic captions
    texts: {
      type: [
        new Schema(
          {
            id: String,
            text: String,
            start: Number,
            end: Number,
            position: { type: String, enum: ["top", "middle", "bottom"] },
            style: { type: String, enum: ["bold", "box", "yellow"] },
            size: { type: String, enum: ["S", "M", "L"] },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    voiceVolume: { type: Number, default: 100, min: 0, max: 200 },
    clipVolume: { type: Number, default: 100, min: 0, max: 200 },
    sfxVolume: { type: Number, default: 100, min: 0, max: 200 },
    musicStart: { type: Number, default: 0, min: 0 },
    musicFadeIn: { type: Boolean, default: false },
    musicFadeOut: { type: Boolean, default: true },
  },
  { _id: false },
);

const voiceSchema = new Schema(
  {
    mode: { type: String, enum: ["clip", "tts", "recording"], default: "tts" },
    cast: { type: [new Schema({ speaker: String, voice: String }, { _id: false })], default: [] },
    recordingFile: { type: String, default: null },
    recordingDuration: { type: Number, default: null },
    transcript: {
      type: [new Schema({ text: String, start: Number, end: Number }, { _id: false })],
      default: [],
    },
    transcriptFile: { type: String, default: null },
  },
  { _id: false },
);

const finishSchema = new Schema(
  {
    captions: { type: Boolean, default: true },
    musicFile: { type: String, default: null },
    musicVolume: { type: Number, default: 15, min: 0, max: 100 },
  },
  { _id: false },
);

const renderSchema = new Schema(
  {
    status: { type: String, enum: ["idle", "running", "done", "failed"], default: "idle" },
    step: { type: String, default: "" },
    progress: { type: Number, default: 0 },
    file: { type: String, default: null },
    error: { type: String, default: null },
    startedAt: { type: Date, default: null },
    finishedAt: { type: Date, default: null },
  },
  { _id: false },
);

const scriptSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    logline: { type: String, default: "", trim: true },
    characters: { type: [new Schema({ name: String, look: String }, { _id: false })], default: [] },
    world: { type: String, default: "", trim: true },
    scenes: { type: [sceneSchema], default: [] },
    instructions: { type: String, default: "" },
    generatedAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const projectSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    title: { type: String, required: true, trim: true },
    idea: { type: String, default: "", trim: true },
    genre: { type: String, enum: values(GENRES), default: "funny" },
    language: { type: String, enum: values(LANGUAGES), default: "roman-urdu" },
    aspectRatio: { type: String, enum: values(ASPECT_RATIOS), default: "9:16" },
    status: { type: String, enum: PROJECT_STATUSES, default: "draft" },
    characterIds: { type: [{ type: Schema.Types.ObjectId, ref: "Character" }], default: [] },
    roles: {
      type: [
        new Schema(
          {
            name: { type: String, required: true, trim: true, maxlength: 40 },
            role: { type: String, enum: values(CAST_ROLES), default: "side" },
            about: { type: String, default: "", trim: true, maxlength: 200 },
            characterId: { type: Schema.Types.ObjectId, ref: "Character", default: null },
            voice: { type: String, default: null }, // the part's AI voice (one of VOICES)
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    style: { type: String, enum: values(CHARACTER_STYLES), default: "3d-animated" },
    source: { type: String, enum: ["script", "voice"], default: "script" },
    targetSeconds: { type: Number, default: 30 },
    script: { type: scriptSchema, default: null },
    voice: { type: voiceSchema, default: () => ({}) },
    finish: { type: finishSchema, default: () => ({}) },
    render: { type: renderSchema, default: () => ({}) },
    edit: { type: editSchema, default: () => ({}) },
  },
  { timestamps: true },
);

export const Project = defineModel<ProjectDoc>("Project", projectSchema);
