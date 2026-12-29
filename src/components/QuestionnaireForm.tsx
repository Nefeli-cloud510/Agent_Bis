"use client";

import { useEffect, useState } from "react";
import { Check, LoaderCircle } from "lucide-react";
import {
  ALL_QUESTION_IDS,
  QUESTION_BY_ID,
  QUESTIONNAIRE_CONTENT,
  presentedQuestionIds,
  type BlockOrder,
  type StudyMode,
} from "@/config/content";
import {
  buildStudyPayload,
  clearStudyStorage,
  flushActivityNow,
  readAnswers,
  readChoice,
  saveAnswers,
} from "@/lib/study-events";

function hasAnswer(answers: Record<string, string>, questionId: string): boolean {
  return Object.prototype.hasOwnProperty.call(answers, questionId) &&
    answers[questionId] !== "";
}

export default function QuestionnaireForm({
  mode,
  blockOrder,
}: {
  mode: StudyMode;
  blockOrder: BlockOrder;
}) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [hydrated, setHydrated] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [invalidQuestion, setInvalidQuestion] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setAnswers(readAnswers());
      setHydrated(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const presentedIds = presentedQuestionIds(blockOrder);
  const questions = presentedIds
    .map((id) => QUESTION_BY_ID.get(id))
    .filter((question): question is NonNullable<typeof question> => Boolean(question));
  const answeredCount = presentedIds.filter((id) => hasAnswer(answers, id)).length;

  const handleChange = (questionId: string, value: string) => {
    setAnswers((previous) => {
      const next = { ...previous, [questionId]: value };
      saveAnswers(next);
      return next;
    });
    if (invalidQuestion === questionId) setInvalidQuestion(null);
    if (error) setError(null);
  };

  const submit = async () => {
    if (pending) return;
    const missingIndex = presentedIds.findIndex((id) => !hasAnswer(answers, id));
    if (missingIndex >= 0) {
      const missing = presentedIds[missingIndex];
      setInvalidQuestion(missing);
      setError(`请完成第 ${missingIndex + 1} 题后再提交。`);
      const target = document.querySelector<HTMLElement>(
        `[data-question="${missing}"]`
      );
      target?.scrollIntoView({ behavior: "smooth", block: "center" });
      target?.focus();
      return;
    }
    const choice = readChoice();
    if (!choice) {
      setError("请返回购物助手选择一款商品后再提交。");
      return;
    }

    setPending(true);
    setError(null);
    setInvalidQuestion(null);
    flushActivityNow();
    const payload = buildStudyPayload();
    const numericAnswers = Object.fromEntries(
      ALL_QUESTION_IDS.map((questionId) => [
        questionId,
        Number(answers[questionId]),
      ])
    );

    try {
      if (mode === "demo") {
        const response = await fetch("/api/demo/submit", { method: "POST" });
        const data = (await response.json()) as {
          ok?: boolean;
          nextUrl?: string;
          error?: string;
        };
        if (!response.ok || !data.ok) {
          setError(data.error ?? "演示提交没有成功，请重试。");
          return;
        }
        clearStudyStorage();
        window.location.assign(data.nextUrl ?? "/done");
        return;
      }

      const response = await fetch("/api/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          answers: numericAnswers,
          choice,
          blockOrder,
          timings: payload.timings,
          pageVisits: payload.pageVisits,
        }),
      });
      const data = (await response.json()) as {
        ok?: boolean;
        nextUrl?: string;
        error?: string;
        currentUrl?: string;
      };
      if (!response.ok || !data.ok) {
        if (data.currentUrl) {
          window.location.assign(data.currentUrl);
          return;
        }
        setError(data.error ?? "提交没有成功，请重试。");
        return;
      }
      clearStudyStorage();
      window.location.assign(data.nextUrl ?? "/done");
    } catch {
      setError("提交未成功，请检查网络后重试；当前答案仍然保留。");
    } finally {
      setPending(false);
    }
  };

  if (!hydrated) {
    return (
      <div className="questionnaire-loading" role="status" aria-live="polite">
        <LoaderCircle size={18} className="animate-spin" aria-hidden />
        <span>正在恢复问卷内容…</span>
      </div>
    );
  }

  return (
    <div>
      <details className="questionnaire-guide" open>
        <summary>评分说明</summary>
        <p className="agent-text">{QUESTIONNAIRE_CONTENT.instruction}</p>
      </details>

      <div className="questionnaire-status">
        <span>已答 {answeredCount} / {ALL_QUESTION_IDS.length}</span>
        <span>请完成全部题目后提交</span>
      </div>

      <div className="questionnaire-list">
        {questions.map((question, index) => {
          const displayNumber = index + 1;
          const hasError = invalidQuestion === question.id;
          return (
            <fieldset
              key={question.id}
              className={`question-fieldset ${hasError ? "has-error" : ""}`}
              data-question={question.id}
              tabIndex={-1}
            >
              <legend className="question-legend">
                <span className="question-order-number">{displayNumber}.</span>
                <span>{question.text}</span>
              </legend>

              {question.type === "scale" ? (
                <>
                  <div className="scale-endpoints" aria-hidden>
                    <span>1 {QUESTIONNAIRE_CONTENT.scale[0].label}</span>
                    <span>5 {QUESTIONNAIRE_CONTENT.scale[4].label}</span>
                  </div>
                  <div className="scale-row" role="radiogroup">
                    {QUESTIONNAIRE_CONTENT.scale.map((option) => (
                      <label
                        key={option.value}
                        className="scale-option"
                        htmlFor={`${question.id}-${option.value}`}
                        title={`${option.value} ${option.label}`}
                      >
                        <input
                          id={`${question.id}-${option.value}`}
                          type="radio"
                          name={question.id}
                          value={option.value}
                          checked={answers[question.id] === String(option.value)}
                          onChange={() =>
                            handleChange(question.id, String(option.value))
                          }
                          aria-label={`${option.value} ${option.label}`}
                        />
                        <span>{option.value}</span>
                      </label>
                    ))}
                  </div>
                </>
              ) : (
                <div className="choice-list" role="radiogroup">
                  {question.options.map((option) => (
                    <label
                      key={option.value}
                      className="choice-option"
                      htmlFor={`${question.id}-${option.value}`}
                    >
                      <input
                        id={`${question.id}-${option.value}`}
                        type="radio"
                        name={question.id}
                        value={option.value}
                        checked={answers[question.id] === String(option.value)}
                        onChange={() =>
                          handleChange(question.id, String(option.value))
                        }
                      />
                      <span className="choice-dot" aria-hidden />
                      <span>{option.label}</span>
                    </label>
                  ))}
                </div>
              )}
              {hasError ? (
                <p className="question-error">此题尚未作答。</p>
              ) : null}
            </fieldset>
          );
        })}
      </div>

      {error ? <p className="form-error">{error}</p> : null}
      <div className="questionnaire-submit-row">
        <button
          type="button"
          className="btn-primary"
          onClick={submit}
          disabled={pending}
          aria-busy={pending}
        >
          {pending ? (
            <LoaderCircle size={18} className="animate-spin" aria-hidden />
          ) : (
            <Check size={18} aria-hidden />
          )}
          <span>{QUESTIONNAIRE_CONTENT.submitButton}</span>
        </button>
      </div>
    </div>
  );
}
