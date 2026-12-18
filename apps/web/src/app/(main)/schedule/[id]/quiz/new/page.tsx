import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { RequireRole } from "@/features/auth/components/require-role";
import { RequireSignIn } from "@/features/auth/components/require-sign-in";
import { QuizBuilder } from "@/features/quiz/components/quiz-builder";

export const metadata: Metadata = { title: "New quiz" };

interface NewQuizPageProps {
  params: Promise<{ id: string }>;
}

export default async function NewQuizPage({ params }: NewQuizPageProps) {
  const { id } = await params;
  return (
    <PageShell title="New quiz" intro="Write the questions now; you run them live in the room.">
      <RequireSignIn>
        <RequireRole minimum="leader">
          <QuizBuilder sessionId={id} />
        </RequireRole>
      </RequireSignIn>
    </PageShell>
  );
}
