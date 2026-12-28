import { redirect } from "next/navigation";
import QuestionnaireForm from "@/components/QuestionnaireForm";
import StudyShell from "@/components/StudyShell";
import { deleteSession } from "@/lib/session";
import {
  requireParticipantSession,
  requireStep,
  stepsForSession,
} from "@/lib/study-guard";

export const instant = false;

export default async function QuestionnairePage() {
  const session = await requireParticipantSession();
  requireStep(session, "questionnaire");
  if (session.mode === "legacy" || !session.block_order) {
    await deleteSession(session.id);
    redirect("/start");
  }

  return (
    <StudyShell
      steps={stepsForSession()}
      activeStep="questionnaire"
      activePage="questionnaire"
      narrow
      mode={session.mode}
    >
      <section className="agent-panel">
        <QuestionnaireForm
          mode={session.mode}
          blockOrder={session.block_order}
        />
      </section>
    </StudyShell>
  );
}
