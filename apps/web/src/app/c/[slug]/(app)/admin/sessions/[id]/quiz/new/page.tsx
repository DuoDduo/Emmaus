import type { Metadata } from "next";
import { AdminSection } from "@/features/church/components/admin-shell";
import { QuizBuilder } from "@/features/quiz/components/quiz-builder";

export const metadata: Metadata = { title: "New quiz" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <AdminSection title="New quiz" intro="Write the questions now; you run them live in the room.">
      <QuizBuilder sessionId={id} />
    </AdminSection>
  );
}
