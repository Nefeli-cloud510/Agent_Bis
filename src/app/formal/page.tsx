import { redirect } from "next/navigation";
import ConsentExperience from "@/components/ConsentExperience";
import {
  getParticipantSession,
  redirectToCurrentStep,
} from "@/lib/study-guard";

export const instant = false;

export default async function FormalPage() {
  const session = await getParticipantSession();
  if (session && session.current_step !== "consent") {
    redirectToCurrentStep(session);
  }
  if (session && session.mode !== "formal") redirect("/start");
  return <ConsentExperience mode="formal" />;
}
