import { CheckCircle2, ImageIcon, KeyRound, MessageSquareText, Mic, Sparkles, XCircle } from "lucide-react";
import { Badge, Card, cn } from "@/components/ui";
import { getAiAccounts, type AiAccountView } from "@/lib/data/ai-accounts";
import { geminiImagesForced, geminiImagesOn } from "@/lib/image-backup";
import { ImageBackupToggle } from "./image-backup-toggle";
import { SwitchAccountButton } from "./switch-account-button";

function Meter({ percent, danger }: { percent: number; danger?: boolean }) {
  const tone = danger || percent >= 90 ? "bg-red-500" : percent >= 70 ? "bg-amber-400" : "bg-emerald-400";
  return (
    <div className="h-2 overflow-hidden rounded-full bg-white/10">
      <div className={cn("h-full rounded-full transition-all", tone)} style={{ width: `${Math.max(2, percent)}%` }} />
    </div>
  );
}

function KeyChip({ name, tail }: { name: string; tail: string | null }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs", tail ? "border-white/10 text-zinc-300" : "border-red-500/30 text-red-300")}>
      {tail ? <CheckCircle2 className="size-3 text-emerald-400" /> : <XCircle className="size-3" />}
      {name} {tail ?? "missing"}
    </span>
  );
}

const time = (iso: string | null) => (iso ? new Date(iso).toISOString().slice(11, 16) + " UTC" : "");

function AccountCard({ a, canManage, resetHours }: { a: AiAccountView; canManage: boolean; resetHours: number }) {
  return (
    <Card className={cn("space-y-4", a.active && "border-violet-500/50 ring-1 ring-violet-500/30")}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <KeyRound className="size-4 text-violet-400" />
          <p className="font-medium text-white">{a.label}</p>
          {a.active && <Badge tone="violet">In use</Badge>}
        </div>
        {!a.active && canManage && <SwitchAccountButton keyset={a.id} />}
      </div>

      <div className="flex flex-wrap gap-2">
        <KeyChip name="Gemini" tail={a.keys.gemini} />
        <KeyChip name="Groq" tail={a.keys.groq} />
        <KeyChip name="Cloudflare" tail={a.keys.cloudflare} />
      </div>

      <div className="rounded-lg border border-white/10 bg-black/20 p-3">
        <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">Videos you can still make today with this account</p>
        {a.images.exhausted ? (
          <p className="mt-1 text-sm text-red-300">0 with new AI images (limit used up, resets in about {resetHours}h). Videos from your own uploaded clips are still unlimited.</p>
        ) : (
          <div className="mt-2 grid grid-cols-3 gap-2 text-center">
            {([["15 sec", a.images.videos.s15, 3], ["30 sec", a.images.videos.s30, 6], ["60 sec", a.images.videos.s60, 12]] as const).map(([len, n, scenes]) => (
              <div key={len} className="rounded-md bg-white/5 p-2">
                <p className="text-xl font-semibold text-white">~{n}</p>
                <p className="text-xs text-zinc-400">{len} videos</p>
                <p className="text-[10px] text-zinc-500">{scenes} AI images each</p>
              </div>
            ))}
          </div>
        )}
        <p className="mt-2 text-[11px] text-zinc-500">
          Only AI images are limited. Scripts, captions, rendering, editing and videos from uploaded clips have no daily cap here
          (Gemini and Groq have their own free limits, shown below).
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="space-y-2">
          <p className="flex items-center gap-1.5 text-xs font-medium text-zinc-400">
            <ImageIcon className="size-3.5" /> Images (Cloudflare, today)
          </p>
          <Meter percent={a.images.percent} danger={a.images.exhausted} />
          {a.images.exhausted ? (
            <p className="text-xs text-red-300">Used up. Resets in about {resetHours}h (5 AM Pakistan time).</p>
          ) : (
            <p className="text-xs text-zinc-400">
              ~{a.images.used.toLocaleString()} of {a.images.limit.toLocaleString()} free neurons ({a.images.percent}%) · {a.images.count} images made.
              About <span className="text-zinc-200">{a.images.keyframesLeft} keyframes</span> or {a.images.looksLeft} looks left.
            </p>
          )}
        </div>

        <div className="space-y-2">
          <p className="flex items-center gap-1.5 text-xs font-medium text-zinc-400">
            <Mic className="size-3.5" /> Captions (Groq Whisper)
          </p>
          {a.groq.hourAudioLimit ? (
            <>
              <Meter percent={Math.round(((a.groq.hourAudioLimit - (a.groq.hourAudioLeft ?? 0)) / a.groq.hourAudioLimit) * 100)} />
              <p className="text-xs text-zinc-400">
                {a.groq.hourAudioLeft?.toLocaleString()} of {a.groq.hourAudioLimit.toLocaleString()} audio seconds left this hour
                {a.groq.dayRequestsLimit ? ` · ${a.groq.dayRequestsLeft?.toLocaleString()} of ${a.groq.dayRequestsLimit.toLocaleString()} requests left today` : ""}
                {" "}(as of the last request).
              </p>
            </>
          ) : (
            <p className="text-xs text-zinc-500">No transcriptions yet today. Groq&apos;s limits show here after the first one.</p>
          )}
          {a.groq.requestsToday > 0 && (
            <p className="text-xs text-zinc-500">
              Today: {a.groq.requestsToday} recordings, {a.groq.secondsToday}s of audio.
            </p>
          )}
          {a.groq.limitedAt && <p className="text-xs text-amber-300">Hit Groq&apos;s limit at {time(a.groq.limitedAt)}.</p>}
        </div>

        <div className="space-y-2">
          <p className="flex items-center gap-1.5 text-xs font-medium text-zinc-400">
            <MessageSquareText className="size-3.5" /> Scripts and voices (Gemini, today)
          </p>
          <ul className="space-y-0.5 text-xs text-zinc-400">
            <li>
              <span className="text-zinc-200">{a.gemini.text}</span> text requests (scripts, prompts, captions clean-up)
            </li>
            <li>
              <span className="text-zinc-200">{a.gemini.tts}</span> AI voice lines
            </li>
            {a.gemini.image > 0 && (
              <li>
                <span className="text-zinc-200">{a.gemini.image}</span> backup images
              </li>
            )}
          </ul>
          {a.gemini.limitedAt ? (
            <p className="text-xs text-amber-300">Hit Google&apos;s free limit at {time(a.gemini.limitedAt)}. Switch account or wait.</p>
          ) : (
            <p className="text-xs text-zinc-500">Google does not report what is left; its free limits are listed in AI Studio.</p>
          )}
        </div>
      </div>
    </Card>
  );
}

export async function AiAccounts() {
  const { canManage, resetHours, accounts } = await getAiAccounts();
  const backup = await geminiImagesOn();
  const active = accounts.find((a) => a.active);
  return (
    <div className="space-y-3">
      {accounts.map((a) => (
        <AccountCard key={a.id} a={a} canManage={canManage} resetHours={resetHours} />
      ))}
      <Card className="flex items-start gap-4">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-violet-500/15 text-violet-300">
          <Sparkles className="size-4" />
        </span>
        <div className="min-w-0 flex-1 space-y-1">
          <p className="font-medium text-white">Gemini image backup</p>
          <p className="text-sm text-zinc-400">
            When Cloudflare&apos;s free images run out, draw character looks and keyframes with Gemini (Nano Banana) using the Gemini key of the
            account in use.
          </p>
          <p className="text-xs text-zinc-500">
            Google may only allow image output with billing on for the key (then it charges a few cents per image). Without it, Google refuses
            and the app says so; nothing is charged.
            {active && active.gemini.image > 0 && ` Gemini drew ${active.gemini.image} image${active.gemini.image === 1 ? "" : "s"} today.`}
          </p>
          {backup && active?.gemini.imageRefusedAt ? (
            <p className="text-xs text-amber-300">
              Google refused images for this Gemini key at {time(active.gemini.imageRefusedAt)}: its free tier has no image quota. Turn on
              billing for the key in Google AI Studio, or switch to an account whose key has it.
            </p>
          ) : (
            backup && active?.images.exhausted && <p className="text-xs text-emerald-300">Cloudflare is used up, so new images come from Gemini now.</p>
          )}
        </div>
        <ImageBackupToggle on={backup} locked={geminiImagesForced()} canManage={canManage} />
      </Card>
      <p className="text-xs text-zinc-500">
        The app uses the account marked &quot;In use&quot; for everything. Usage counts reset at 00:00 UTC (5 AM Pakistan time).
        {!canManage && " Only admins can switch accounts."} Add or change accounts in .env.local (KEYSET_NAME_LABEL plus the keys ending in _NAME).
      </p>
    </div>
  );
}
