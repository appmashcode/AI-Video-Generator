import type { LucideIcon } from "lucide-react";
import { Badge, Card, PageHeader } from "@/components/ui";

export function ComingSoon({
  title,
  description,
  icon: Icon,
  step,
  features,
}: {
  title: string;
  description: string;
  icon: LucideIcon;
  step: number;
  features: string[];
}) {
  return (
    <>
      <PageHeader title={title} description={description} action={<Badge tone="amber">Coming in step {step}</Badge>} />
      <Card className="flex flex-col items-center py-14 text-center">
        <span className="mb-4 grid size-14 place-items-center rounded-2xl bg-violet-500/10">
          <Icon className="size-7 text-violet-400" />
        </span>
        <p className="font-medium text-white">This section is coming soon</p>
        <ul className="mt-6 grid max-w-xl gap-2 text-left text-sm text-zinc-400 sm:grid-cols-2">
          {features.map((f) => (
            <li key={f} className="flex gap-2">
              <span className="text-violet-400">•</span>
              {f}
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
