import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { buttonClass, Card, PageHeader } from "@/components/ui";
import { CharacterForm } from "./character-form";

export const metadata: Metadata = { title: "New character" };

export default function NewCharacterPage() {
  return (
    <>
      <Link href="/characters" className={`${buttonClass.ghost} -ml-3 mb-4`}>
        <ArrowLeft className="size-4" /> All characters
      </Link>
      <PageHeader
        title="New character"
        description="Describe your character in any language, or start from a sample picture. AI writes a detailed description and draws 4 looks for you to choose from."
      />
      <Card className="max-w-3xl">
        <CharacterForm />
      </Card>
    </>
  );
}
