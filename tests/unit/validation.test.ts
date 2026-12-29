import { describe, expect, it } from "vitest";
import { ALL_QUESTION_IDS } from "@/config/content";
import { submitBodySchema } from "@/lib/validation";

function validAnswers(): Record<string, number> {
  const answers: Record<string, number> = Object.fromEntries(
    ALL_QUESTION_IDS.map((questionId) => [questionId, 3])
  );
  answers.q12 = 1;
  answers.q13 = 1;
  return answers;
}

function validBody(overrides: Record<string, unknown> = {}) {
  return {
    answers: validAnswers(),
    choice: "B",
    blockOrder: "FR",
    timings: {
      consent_active_ms: 3000,
      history_active_ms: 2000,
      permission_active_ms: 2000,
      task_active_ms: 1000,
      recommendation_active_ms: 2000,
      questionnaire_active_ms: 4000,
    },
    pageVisits: [{ page: "permission", activeMs: 2000 }],
    ...overrides,
  };
}

describe("submit body validation", () => {
  it("accepts a complete 17-question payload", () => {
    expect(submitBodySchema.safeParse(validBody()).success).toBe(true);
  });

  it("accepts Q12=0 and Q12/Q13=9 as real answers", () => {
    const body = validBody();
    body.answers.q12 = 0;
    body.answers.q13 = 9;
    expect(submitBodySchema.safeParse(body).success).toBe(true);
    body.answers.q12 = 9;
    body.answers.q13 = 2;
    expect(submitBodySchema.safeParse(body).success).toBe(true);
  });

  it("rejects invalid fixed-question encodings", () => {
    const q12 = validBody();
    q12.answers.q12 = 2;
    expect(submitBodySchema.safeParse(q12).success).toBe(false);

    const q13 = validBody();
    q13.answers.q13 = 0;
    expect(submitBodySchema.safeParse(q13).success).toBe(false);

    const scale = validBody();
    scale.answers.q01 = 6;
    expect(submitBodySchema.safeParse(scale).success).toBe(false);

    const q21 = validBody();
    q21.answers.q21 = 0;
    expect(submitBodySchema.safeParse(q21).success).toBe(false);
  });

  it("rejects missing or extra answer keys and missing product choice", () => {
    const missing = validBody();
    const missingAnswers = { ...missing.answers };
    Reflect.deleteProperty(missingAnswers, "q21");
    expect(
      submitBodySchema.safeParse({ ...missing, answers: missingAnswers }).success
    ).toBe(false);

    const extra = validBody();
    expect(
      submitBodySchema.safeParse({
        ...extra,
        answers: { ...extra.answers, q99: 3 },
      }).success
    ).toBe(false);

    expect(
      submitBodySchema.safeParse({
        ...extra,
        answers: { ...extra.answers, q08: 3 },
      }).success
    ).toBe(false);

    const noChoice = { ...validBody() };
    Reflect.deleteProperty(noChoice, "choice");
    expect(submitBodySchema.safeParse(noChoice).success).toBe(false);
  });

  it("accepts only FR/RF block orders and non-negative integer timings", () => {
    expect(submitBodySchema.safeParse(validBody({ blockOrder: "RF" })).success).toBe(
      true
    );
    expect(submitBodySchema.safeParse(validBody({ blockOrder: "XX" })).success).toBe(
      false
    );
    expect(
      submitBodySchema.safeParse(
        validBody({ timings: { consent_active_ms: 1.5 } })
      ).success
    ).toBe(false);
    expect(
      submitBodySchema.safeParse(
        validBody({ timings: { consent_active_ms: -1 } })
      ).success
    ).toBe(false);
  });
});
