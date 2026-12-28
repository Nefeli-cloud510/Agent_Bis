import { describe, expect, it } from "vitest";
import { presentedQuestionIds } from "@/config/content";
import { nextStepAfter } from "@/lib/session";
import { stepsForSession } from "@/lib/study-guard";

describe("unified six-step flow for all groups", () => {
  it("shows the permission step in every group's progress", () => {
    expect(stepsForSession().map((step) => step.id)).toEqual([
      "consent",
      "history",
      "permission",
      "task",
      "recommendation",
      "questionnaire",
    ]);
  });

  it("always advances history to permission and permission to task", () => {
    expect(nextStepAfter("history")).toBe("permission");
    expect(nextStepAfter("permission")).toBe("task");
    expect(nextStepAfter("task")).toBe("recommendation");
    expect(nextStepAfter("recommendation")).toBe("questionnaire");
  });

  it("presents the same fixed questions in either randomized block order", () => {
    const fr = presentedQuestionIds("FR");
    const rf = presentedQuestionIds("RF");
    expect([...fr].sort()).toEqual([...rf].sort());
    expect(fr.slice(0, 5)).toEqual(["q01", "q02", "q03", "q04", "q05"]);
    expect(rf.slice(0, 5)).toEqual(["q01", "q02", "q03", "q04", "q05"]);
    expect(fr.slice(5, 11)).toEqual([
      "q06", "q07", "q08", "q09", "q10", "q11",
    ]);
    expect(rf.slice(5, 11)).toEqual([
      "q09", "q10", "q11", "q06", "q07", "q08",
    ]);
    expect(fr.slice(11)).toEqual(rf.slice(11));
  });
});
