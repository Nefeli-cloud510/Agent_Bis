import { z } from "zod";
import { ALL_QUESTION_IDS } from "@/config/content";

const nonNegativeTiming = z.number().int().min(0).max(86_400_000 * 3);

const timingSchema = z.object({
  consent_active_ms: nonNegativeTiming.optional(),
  history_active_ms: nonNegativeTiming.optional(),
  permission_active_ms: nonNegativeTiming.nullish(),
  task_active_ms: nonNegativeTiming.optional(),
  recommendation_active_ms: nonNegativeTiming.optional(),
  questionnaire_active_ms: nonNegativeTiming.optional(),
});

const pageVisitSchema = z.object({
  page: z.enum([
    "consent",
    "history",
    "permission",
    "task",
    "recommendation",
    "questionnaire",
    "done",
  ]),
  enteredAt: z.string().max(80).optional(),
  leftAt: z.string().max(80).optional(),
  activeMs: nonNegativeTiming.optional(),
});

const scaleAnswer = z.number().int().min(1).max(5);
const q12Answer = z.union([z.literal(0), z.literal(1), z.literal(9)]);
const q13Answer = z.union([z.literal(1), z.literal(2), z.literal(9)]);

function answerSchema(questionId: string) {
  if (questionId === "q12") return q12Answer;
  if (questionId === "q13") return q13Answer;
  return scaleAnswer;
}

export const submitBodySchema = z
  .object({
    answers: z
      .object(
        Object.fromEntries(
          ALL_QUESTION_IDS.map((id) => [id, answerSchema(id)])
        )
      )
      .strict(),
    choice: z.enum(["A", "B", "C"]),
    blockOrder: z.enum(["FR", "RF"]),
    timings: timingSchema.optional(),
    pageVisits: z.array(pageVisitSchema).max(300).optional(),
    idempotencyKey: z.string().min(8).max(80).optional(),
  })
  .strict();

export type SubmitBody = z.infer<typeof submitBodySchema>;

export const loginBodySchema = z.object({
  username: z.string().min(1).max(100),
  password: z.string().min(1).max(200),
});

export const consentBodySchema = z
  .object({
    mode: z.enum(["demo", "test", "pilot", "formal"]).optional(),
    group: z.number().int().min(1).max(8).optional(),
    idempotencyKey: z.string().min(8).max(80).optional(),
  })
  .strict();
