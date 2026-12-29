import { describe, expect, it } from "vitest";
import { ALL_QUESTION_IDS } from "@/config/content";
import {
  computeQualityFlags,
  computeSubmissionFields,
} from "@/lib/quality";

function allAnswers(value: number): Record<string, number> {
  return Object.fromEntries(ALL_QUESTION_IDS.map((id) => [id, value]));
}

describe("submission timings", () => {
  it("stores permission time for current submissions", () => {
    const fields = computeSubmissionFields(
      { consent_active_ms: 1000, permission_active_ms: 500 },
      true
    );
    expect(fields.permission_active_ms).toBe(500);
    expect(fields.total_active_ms).toBe(1500);
  });

  it("stores zero permission time only when the page was shown", () => {
    const shown = computeSubmissionFields(
      { consent_active_ms: 1000, permission_active_ms: undefined },
      true
    );
    expect(shown.permission_active_ms).toBe(0);
    expect(shown.total_active_ms).toBe(1000);

    const hidden = computeSubmissionFields(
      { consent_active_ms: 1000, permission_active_ms: 700 },
      false
    );
    expect(hidden.permission_active_ms).toBeNull();
    expect(hidden.total_active_ms).toBe(1000);
  });
});

describe("quality flags", () => {
  it("flags uniform answers and short activity without dropping data", () => {
    const flags = computeQualityFlags({
      answers: allAnswers(1),
      totalActiveMs: 4000,
      permissionPageShown: true,
      permissionActiveMs: 1000,
      timingsProvided: true,
    });
    expect(flags).toContain("uniform_answers");
    expect(flags).toContain("very_fast_submission");
    expect(flags).not.toContain("activity_data_missing");
    expect(flags).not.toContain("permission_page_below_500ms");
  });

  it("flags permission time below 500ms", () => {
    const flags = computeQualityFlags({
      answers: allAnswers(3),
      totalActiveMs: 20_000,
      permissionPageShown: true,
      permissionActiveMs: 200,
      timingsProvided: true,
    });
    expect(flags).toContain("permission_page_below_500ms");
  });

  it("does not flag null legacy permission time", () => {
    const flags = computeQualityFlags({
      answers: allAnswers(3),
      totalActiveMs: 20_000,
      permissionPageShown: false,
      permissionActiveMs: null,
      timingsProvided: true,
    });
    expect(flags).not.toContain("permission_page_below_500ms");
  });
});
