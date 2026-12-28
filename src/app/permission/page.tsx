import { PERMISSION_CONTENT } from "@/config/content";
import AdvanceButton from "@/components/AdvanceButton";
import StudyShell from "@/components/StudyShell";
import {
  requireParticipantSession,
  requireStep,
  stepsForSession,
} from "@/lib/study-guard";
import { getGroupAssignment } from "@/lib/group";

export const instant = false;

export default async function PermissionPage() {
  const session = await requireParticipantSession();
  requireStep(session, "permission");
  const assignment = getGroupAssignment(session.assignment_group_id);
  const text = PERMISSION_CONTENT[assignment.scope];

  return (
    <StudyShell
      steps={stepsForSession()}
      activeStep="permission"
      activePage="permission"
      mode={session.mode}
    >
      <section className="agent-panel permission-panel">
        <h1 className="agent-title">{PERMISSION_CONTENT.title}</h1>
        <p className="agent-text">{text}</p>
        <div className="consent-actions">
          <AdvanceButton
            api="/api/advance"
            label={PERMISSION_CONTENT.button}
            fromStep="permission"
          />
        </div>
      </section>
    </StudyShell>
  );
}
