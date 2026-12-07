# Toonsmith Studio

AI character short videos (Shorts / Reels) banane ka tool. Script, characters, scenes, voice, captions aur editing ek hi jagah.

## Chalane ka tareeqa

```bash
pnpm install
pnpm dev
```

Phir browser mein http://localhost:3000 kholo.

Keys aur settings `.env.local` mein hain (`.env.example` dekho). Ye file kabhi GitHub pe push nahi karni.

**Settings** page pe saari services ka live status dikhta hai: MongoDB, Gemini, Groq aur FFmpeg.

## Tech

- **Next.js 16** (App Router, Cache Components, `proxy.ts`), React 19, Tailwind 4
- **MongoDB** (Mongoose)
- Login: email + password (bcrypt), session ek signed cookie mein (jose)
- AI: Gemini (text + TTS voices, Edge TTS backup), Cloudflare Workers AI Flux 1 (character looks) and Flux 2 Klein (keyframes with reference images), Groq Whisper (captions from recordings)
- Video: FFmpeg (segments per scene, concat, ASS karaoke captions, music mix), background render with `after()`
- Images: provider chain in `src/lib/ai/image.ts`: Cloudflare first (looks: Flux 1 Schnell 4 steps ~58 neurons, keyframes: Flux 2 Klein 4B ~110 neurons), then Gemini images if `GEMINI_IMAGES=on` (needs billing)
- AI accounts: several key sets (Gemini, Groq, Cloudflare) in `.env.local`, switched in Settings; per-account daily usage is tracked (Cloudflare estimate, Groq's real limits, Gemini request counts) and shown in Settings and the sidebar
- Cloudflare free tier: 10,000 neurons/day (~90 keyframes or ~170 looks), resets 00:00 UTC (5 AM PKT). Today's estimate is shown in Settings
- Credits: 1 credit per image; failed images are refunded

## Folder structure

```
src/
├─ proxy.ts                 # login check (protected pages)
├─ app/
│  ├─ page.tsx              # landing page
│  ├─ (auth)/               # login, signup, actions
│  ├─ (app)/                # sidebar wala andar ka app
│  │  ├─ dashboard/
│  │  ├─ projects/          # list, new, [id] (cast, script, scenes + prompts), [id]/edit (editor)
│  │  ├─ characters/        # library, new, [id] (looks + DNA)
│  │  ├─ voice-to-video/    # upload voice → ready project
│  │  └─ settings/          # account + system status
│  └─ api/                 # logout, character images, keyframes, uploads, media (range), render status
├─ components/              # UI pieces
└─ lib/
   ├─ env.ts, db.ts, session.ts, auth.ts
   ├─ models/               # User, Project (+ script/scenes), Character
   ├─ data/                 # database reads (har query user ke hisaab se)
   ├─ ai/                   # AI providers: text, image, character DNA, script writer
   ├─ script/               # prompts.ts (scene -> prompts), keyframes.ts
   ├─ voice/                # AI voice per scene (har line alag, timing ke saath)
   ├─ voice-to-video/       # plan.ts: transcript → timed scenes, AI visuals
   ├─ editor/               # types.ts + timeline.ts: shared by the editor preview and the render
   ├─ render/               # render.ts (FFmpeg pipeline), captions.ts (ASS), readiness.ts
   └─ media/                # ffmpeg/ffprobe helpers, image resize
```

## Roadmap

| Step | Feature | Status |
|---|---|---|
| 1 | Skeleton: login, projects, settings | ✅ |
| 2 | Character Studio v1: describe, 4 looks, pick main look, DNA prompt | ✅ |
| 3 | Cast picker, AI script, scenes with image/video prompts, scene editing | ✅ |
| 3b | Keyframes: first frame per scene with the character's main look as reference (Flux 2), download | ✅ |
| 4 | Clip upload, 3 voice modes (clip / AI voice / recording), karaoke captions, music, 1080p render | ✅ |
| 5 | Voice → Video: upload voice → Whisper (word timing) → scenes on sentences → AI visuals → keyframes → render | ✅ |
| 6 | Character sheet (4 views), 6 expressions used in keyframes, edit with text (DNA updates), fixed voice per character | ✅ |
| 7 | Editor v1: timeline, preview, reorder, trim, transitions, captions editor + styles, text overlays, audio mixer, undo/redo, auto-save, export | ✅ |
