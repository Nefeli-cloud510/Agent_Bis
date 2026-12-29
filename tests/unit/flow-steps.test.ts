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
    expect(fr.slice(0, 2)).toEqual(["q01", "q02"]);
    expect(rf.slice(0, 2)).toEqual(["q01", "q02"]);
    expect(fr.slice(2, 6)).toEqual(["q05", "q06", "q03", "q04"]);
    expect(rf.slice(2, 6)).toEqual(["q03", "q04", "q05", "q06"]);
    expect(fr[6]).toBe("q07");
    expect(rf[6]).toBe("q07");
    expect(fr.slice(7)).toEqual(rf.slice(7));
  });
});
