import type { Metadata } from "next";
import { Suspense } from "react";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { Card, PageHeader } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth";
import { checkCloudflare, checkDatabase, checkFfmpeg, checkGemini, checkGroq, type CheckResult } from "@/lib/system-checks";
import { AiAccounts } from "./ai-accounts";

export const metadata: Metadata = { title: "Settings" };

const CHECKS = [
  { name: "Database (MongoDB)", use: "Users, projects, characters", run: checkDatabase },
  { name: "Gemini AI", use: "Scripts, prompts, AI voices (key check only, uses no quota)", run: checkGemini },
  { name: "Cloudflare Flux", use: "Character and scene images", run: checkCloudflare },
  { name: "Groq Whisper", use: "Auto captions from voice", run: checkGroq },
  { name: "FFmpeg", use: "Joining clips, audio, final render", run: checkFfmpeg },
];

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" description="Your account and system status." />

      <h2 className="mb-4 text-sm font-medium uppercase tracking-wide text-zinc-500">Account</h2>
      <Suspense fallback={<Card className="mb-10 h-24 animate-pulse" />}>
        <Account />
      </Suspense>

      <h2 id="ai-accounts" className="mb-4 scroll-mt-6 text-sm font-medium uppercase tracking-wide text-zinc-500">AI accounts</h2>
      <div className="mb-10">
        <Suspense fallback={<Card className="h-48 animate-pulse" />}>
          <AiAccounts />
        </Suspense>
      </div>

      <h2 className="mb-4 text-sm font-medium uppercase tracking-wide text-zinc-500">System status (account in use)</h2>
      <div className="space-y-3">
        {CHECKS.map((check) => (
          <Card key={check.name} className="flex items-start gap-4">
            <Suspense fallback={<StatusRow name={check.name} use={check.use} />}>
              <Check name={check.name} use={check.use} run={check.run} />
            </Suspense>
          </Card>
        ))}
      </div>
    </>
  );
}

async function Account() {
  const user = await getCurrentUser();
  return (
    <Card className="mb-10 grid gap-4 sm:grid-cols-3">
      <Field label="Name" value={user.name} />
      <Field label="Email" value={user.email} />
      <Field label="Credits" value={String(user.credits)} />
    </Card>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="mt-0.5 truncate text-zinc-100">{value}</p>
    </div>
  );
}

async function Check({ name, use, run }: { name: string; use: string; run: () => Promise<CheckResult> }) {
  await getCurrentUser(); // status details are for signed-in users only
  return <StatusRow name={name} use={use} result={await run()} />;
}

function StatusRow({ name, use, result }: { name: string; use: string; result?: CheckResult }) {
  return (
    <>
      {!result ? (
        <Loader2 className="mt-0.5 size-5 shrink-0 animate-spin text-zinc-500" />
      ) : result.ok ? (
        <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-400" />
      ) : (
        <XCircle className="mt-0.5 size-5 shrink-0 text-red-400" />
      )}
      <div className="min-w-0 flex-1">
        <p className="font-medium text-white">{name}</p>
        <p className="text-sm text-zinc-500">{use}</p>
        {result && (
          <p className={`mt-1 break-words font-mono text-xs ${result.ok ? "text-emerald-300/80" : "text-red-300"}`}>
            {result.detail}
          </p>
        )}
      </div>
      {result && <span className="text-xs text-zinc-500">{result.ms} ms</span>}
    </>
  );
}
