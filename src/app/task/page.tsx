import { TASK_CONTENT } from "@/config/content";
import AdvanceButton from "@/components/AdvanceButton";
import StudyShell from "@/components/StudyShell";
import {
  requireParticipantSession,
  requireStep,
  stepsForSession,
} from "@/lib/study-guard";
import { getGroupAssignment } from "@/lib/group";

export const instant = false;

export default async function TaskPage() {
  const session = await requireParticipantSession();
  requireStep(session, "task");
  const assignment = getGroupAssignment(session.assignment_group_id);
  const text = TASK_CONTENT[assignment.goods];

  return (
    <StudyShell
      steps={stepsForSession()}
      activeStep="task"
      activePage="task"
      mode={session.mode}
    >
      <section className="agent-panel">
        <h1 className="agent-title">{TASK_CONTENT.title}</h1>
        <p className="agent-text">{text}</p>
        <div className="consent-actions">
          <AdvanceButton
            api="/api/advance"
            label={TASK_CONTENT.button}
            fromStep="task"
          />
        </div>
      </section>
    </StudyShell>
  );
}
