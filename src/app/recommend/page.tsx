import RecommendationChat from "@/components/RecommendationChat";
import StudyShell from "@/components/StudyShell";
import {
  requireParticipantSession,
  requireStep,
  stepsForSession,
} from "@/lib/study-guard";
import { getGroupAssignment } from "@/lib/group";

export const instant = false;

export default async function RecommendPage() {
  const session = await requireParticipantSession();
  requireStep(session, "recommendation");
  const assignment = getGroupAssignment(session.assignment_group_id);

  return (
    <StudyShell
      steps={stepsForSession()}
      activeStep="recommendation"
      activePage="recommendation"
      mode={session.mode}
    >
      <RecommendationChat
        goods={assignment.goods}
        remind={assignment.remind}
      />
    </StudyShell>
  );
}
