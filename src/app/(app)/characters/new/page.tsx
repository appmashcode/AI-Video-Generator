import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { buttonClass, Card, PageHeader } from "@/components/ui";
import { CharacterForm } from "./character-form";

export const metadata: Metadata = { title: "New character" };

type Search = Promise<Record<string, string | string[] | undefined>>;

/** The form, filled in from a cast part when it was opened from a project (?name=...&about=...). */
async function Form({ searchParams }: { searchParams: Search }) {
  const q = await searchParams;
  const text = (v: string | string[] | undefined, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  return <CharacterForm initial={{ name: text(q.name, 40), description: text(q.about, 200) }} />;
}

export default function NewCharacterPage({ searchParams }: { searchParams: Search }) {
  return (
    <>
      <Link href="/characters" className={`${buttonClass.ghost} -ml-3 mb-4`}>
        <ArrowLeft className="size-4" /> All characters
      </Link>
      <PageHeader
        title="New character"
        description="Describe your character in any language, or start from a sample picture. AI writes a detailed description and draws 4 looks for you to choose from."
      />
      <Card className="max-w-5xl">
        <Suspense fallback={<CharacterForm />}>
          <Form searchParams={searchParams} />
        </Suspense>
      </Card>
    </>
  );
}
