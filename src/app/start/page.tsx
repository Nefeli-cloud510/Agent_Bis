import { redirect } from "next/navigation";
import ConsentExperience from "@/components/ConsentExperience";
import { getCollectionPhase } from "@/lib/env";
import { deleteSession } from "@/lib/session";
import {
  getParticipantSession,
  redirectToCurrentStep,
} from "@/lib/study-guard";

export const instant = false;

export default async function StartPage() {
  let session = await getParticipantSession();
  if (session?.mode === "legacy") {
    await deleteSession(session.id);
    session = null;
  }
  if (session && session.mode !== "legacy") {
    if (session.current_step !== "consent") {
      redirectToCurrentStep(session);
    }
    const mode = session.mode;
    return (
      <ConsentExperience
        mode={mode}
        consentGroup={
          mode === "demo" || mode === "test"
            ? session.assignment_group_id
            : undefined
        }
      />
    );
  }

  const phase = getCollectionPhase();
  if (phase === "dev") redirect("/test");
  return (
    <ConsentExperience
      mode={phase === "pilot" ? "pilot" : "formal"}
    />
  );
}
