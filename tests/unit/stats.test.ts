import { describe, expect, it } from "vitest";
import { computeQuestionStats } from "@/lib/stats";

describe("17-question statistics", () => {
  it("counts scale valid, missing and 1..5 distribution with mean/sd", () => {
    const stats = computeQuestionStats([
      { q01: 2 },
      { q01: 4 },
      { q01: 4 },
      { q01: null },
      { q01: 8 },
    ]);
    const q01 = stats.find((stat) => stat.questionId === "q01");
    expect(q01?.type).toBe("scale");
    expect(q01?.valid).toBe(3);
    expect(q01?.missing).toBe(2);
    expect(q01?.counts).toEqual({ 1: 0, 2: 1, 3: 0, 4: 2, 5: 0 });
    expect(q01?.mean).toBeCloseTo(3.333, 2);
    expect(q01?.stddev).toBeCloseTo(1.155, 2);
  });

  it("treats 0 and 9 as valid single-choice codes when allowed", () => {
    const stats = computeQuestionStats([
      { q12: 0, q13: 9 },
      { q12: 9, q13: 1 },
      { q12: 1, q13: 2 },
      { q12: 2, q13: 3 },
    ]);
    const q12 = stats.find((stat) => stat.questionId === "q12");
    const q13 = stats.find((stat) => stat.questionId === "q13");
    expect(q12?.type).toBe("single");
    expect(q12?.valid).toBe(3);
    expect(q12?.missing).toBe(1);
    expect(q12?.counts).toEqual({ 1: 1, 0: 1, 9: 1 });
    expect(q12?.mean).toBeNull();
    expect(q12?.stddev).toBeNull();
    expect(q13?.valid).toBe(3);
    expect(q13?.missing).toBe(1);
    expect(q13?.counts).toEqual({ 1: 1, 2: 1, 9: 1 });
    expect(q12?.distributionText).toContain("否(0)：1");
  });

  it("reports all 17 current statements in fixed order", () => {
    const stats = computeQuestionStats([{ q01: 3 }]);
    expect(stats).toHaveLength(17);
    expect(stats[0].questionId).toBe("q01");
    expect(stats[7].questionId).toBe("q12");
    expect(stats[16].questionId).toBe("q21");
  });
});
