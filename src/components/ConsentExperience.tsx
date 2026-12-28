import { CONSENT_CONTENT, type StudyMode } from "@/config/content";
import AdvanceButton from "@/components/AdvanceButton";
import StudyShell from "@/components/StudyShell";
import { stepsForSession } from "@/lib/study-guard";

type ConsentMode = Exclude<StudyMode, "legacy">;

export default function ConsentExperience({
  mode,
  consentGroup,
}: {
  mode: ConsentMode;
  consentGroup?: number;
}) {
  return (
    <StudyShell
      steps={stepsForSession()}
      activeStep="consent"
      activePage="consent"
      mode={mode}
    >
      <section className="agent-panel">
        <h1 className="agent-title">{CONSENT_CONTENT.title}</h1>
        <p className="agent-text">{CONSENT_CONTENT.text}</p>
        <div className="consent-actions">
          <AdvanceButton
            api="/api/consent"
            label={CONSENT_CONTENT.button}
            consentMode={mode}
            consentGroup={consentGroup}
          />
        </div>
      </section>
    </StudyShell>
  );
}
