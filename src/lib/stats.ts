import {
  QUESTIONNAIRE_CONTENT,
  type QuestionnaireQuestion,
} from "@/config/content";

export type QuestionStat = {
  questionId: string;
  text: string;
  type: QuestionnaireQuestion["type"];
  options: Array<{ value: number; label: string }>;
  total: number;
  valid: number;
  missing: number;
  counts: Record<number, number>;
  mean: number | null;
  stddev: number | null;
  distributionText: string;
};

function allowedCounts(question: QuestionnaireQuestion): Record<number, number> {
  if (question.type === "scale") {
    return { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  }
  return Object.fromEntries(
    question.options.map((option) => [option.value, 0])
  ) as Record<number, number>;
}

function formatDistribution(
  question: QuestionnaireQuestion,
  counts: Record<number, number>
): string {
  if (question.type === "scale") {
    return [1, 2, 3, 4, 5]
      .map((value) => `${value}：${counts[value] ?? 0}`)
      .join("；");
  }
  return question.options
    .map((option) => `${option.label}(${option.value})：${counts[option.value] ?? 0}`)
    .join("；");
}

export function computeQuestionStats(
  rows: Array<Record<string, unknown>>,
  questions: QuestionnaireQuestion[] = QUESTIONNAIRE_CONTENT.questions
): QuestionStat[] {
  return questions.map((question) => {
    const values: number[] = [];
    const counts = allowedCounts(question);
    for (const row of rows) {
      const value = row[question.id];
      if (
        typeof value === "number" &&
        Object.prototype.hasOwnProperty.call(counts, value)
      ) {
        values.push(value);
        counts[value] += 1;
      }
    }
    const total = rows.length;
    const valid = values.length;
    const missing = total - valid;
    const scaleValues =
      question.type === "scale"
        ? values.filter((value) => value >= 1 && value <= 5)
        : [];
    const mean =
      question.type === "scale" && scaleValues.length > 0
        ? scaleValues.reduce((sum, value) => sum + value, 0) / scaleValues.length
        : null;
    const variance =
      question.type === "scale" && mean !== null
        ? scaleValues.reduce((sum, value) => sum + (value - mean) ** 2, 0) /
          Math.max(scaleValues.length - 1, 1)
        : null;

    return {
      questionId: question.id,
      text: question.text,
      type: question.type,
      options: question.type === "single" ? question.options : [],
      total,
      valid,
      missing,
      counts,
      mean: mean == null ? null : Number(mean.toFixed(3)),
      stddev: variance == null ? null : Number(Math.sqrt(variance).toFixed(3)),
      distributionText: formatDistribution(question, counts),
    };
  });
}
