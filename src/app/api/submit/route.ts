import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  ALL_QUESTION_IDS,
  MATERIAL_VERSION,
  PUBLIC_PAGES,
  QUESTIONNAIRE_VERSION,
} from "@/config/content";
import { getPool } from "@/lib/db";
import { getGroupAssignment, groupToDbCodes } from "@/lib/group";
import { computeQualityFlags, computeSubmissionFields } from "@/lib/quality";
import {
  SESSION_COOKIE,
  findSessionByToken,
} from "@/lib/session";
import { currentStep, pageForStep } from "@/lib/study-guard";
import { submitBodySchema } from "@/lib/validation";

const QUESTION_COLUMNS = ALL_QUESTION_IDS;

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { code?: string }).code === "23505"
  );
}

export async function POST(request: Request) {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  const session = token ? await findSessionByToken(token) : null;
  if (!session) {
    return NextResponse.json(
      { ok: false, error: "会话已失效，请回到实验开始页。" },
      { status: 401 }
    );
  }

  if (session.current_step === "done" || session.submitted_at) {
    return NextResponse.json({ ok: true, nextUrl: PUBLIC_PAGES.done });
  }
  if (session.mode === "demo") {
    return NextResponse.json(
      { ok: false, error: "演示模式使用模拟提交，不写入研究数据库。" },
      { status: 400 }
    );
  }
  if (session.mode === "legacy" || !session.block_order || !session.participant_id) {
    return NextResponse.json(
      {
        ok: false,
        error: "当前会话来自旧版材料，请重新进入新版实验。",
        currentUrl: PUBLIC_PAGES.consent,
      },
      { status: 409 }
    );
  }
  if (session.current_step !== "questionnaire") {
    return NextResponse.json(
      {
        ok: false,
        error: "请按实验流程先完成前面步骤。",
        currentUrl: pageForStep(currentStep(session)),
      },
      { status: 409 }
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(await request.text());
  } catch {
    return NextResponse.json(
      { ok: false, error: "提交内容不是有效的 JSON。" },
      { status: 400 }
    );
  }

  const validation = submitBodySchema.safeParse(parsed);
  if (!validation.success) {
    return NextResponse.json(
      {
        ok: false,
        error: `请检查 ${ALL_QUESTION_IDS.length} 道题和所选商品，确认所有答案均有效后重试。`,
      },
      { status: 400 }
    );
  }
  const body = validation.data;
  if (body.blockOrder !== session.block_order) {
    return NextResponse.json(
      {
        ok: false,
        error: "作答顺序与会话不一致，请刷新问卷后重试。",
        currentUrl: PUBLIC_PAGES.questionnaire,
      },
      { status: 409 }
    );
  }

  const assignment = getGroupAssignment(session.assignment_group_id);
  const codes = groupToDbCodes(session.assignment_group_id);
  if (
    session.remind !== codes.remind ||
    session.scope !== codes.scope ||
    session.goods !== codes.goods
  ) {
    return NextResponse.json(
      { ok: false, error: "服务端分组配置不一致，已阻止提交。" },
      { status: 500 }
    );
  }
  if (assignment.remind !== session.remind) {
    return NextResponse.json(
      { ok: false, error: "服务端分组配置不一致，已阻止提交。" },
      { status: 500 }
    );
  }

  const permissionPageShown = true;
  const submissionTimings = computeSubmissionFields(
    body.timings,
    permissionPageShown
  );
  const qualityFlags = computeQualityFlags({
    answers: body.answers,
    totalActiveMs: submissionTimings.total_active_ms,
    permissionPageShown,
    permissionActiveMs: submissionTimings.permission_active_ms,
    timingsProvided: body.timings !== undefined,
  });
  const durationSeconds = Math.round(submissionTimings.total_active_ms / 1000);

  const insertColumns = [
    "participant_id",
    "session_id",
    "group_id",
    "remind",
    "scope",
    "goods",
    "permission_page_shown",
    "material_version",
    "questionnaire_version",
    "collection_phase",
    "mode",
    "choice",
    "block_order",
    "status",
    "started_at",
    "total_active_ms",
    "duration_s",
    "consent_active_ms",
    "history_active_ms",
    "permission_active_ms",
    "task_active_ms",
    "recommendation_active_ms",
    "questionnaire_active_ms",
    "page_visits",
    "quality_flags",
    ...QUESTION_COLUMNS,
  ];
  const params: unknown[] = [
    session.participant_id,
    session.id,
    session.assignment_group_id,
    session.remind,
    session.scope,
    session.goods,
    permissionPageShown,
    MATERIAL_VERSION,
    QUESTIONNAIRE_VERSION,
    session.collection_phase,
    session.mode,
    body.choice,
    session.block_order,
    "complete",
    session.started_at ?? new Date(),
    submissionTimings.total_active_ms,
    durationSeconds,
    submissionTimings.consent_active_ms,
    submissionTimings.history_active_ms,
    submissionTimings.permission_active_ms,
    submissionTimings.task_active_ms,
    submissionTimings.recommendation_active_ms,
    submissionTimings.questionnaire_active_ms,
    JSON.stringify(body.pageVisits ?? []),
    JSON.stringify(qualityFlags),
    ...QUESTION_COLUMNS.map((column) => body.answers[column]),
  ];

  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const existing = await client.query(
      "SELECT id FROM submissions WHERE session_id = $1 OR participant_id = $2 LIMIT 1",
      [session.id, session.participant_id]
    );
    if (existing.rowCount && existing.rowCount > 0) {
      await client.query(
        `UPDATE participant_sessions
         SET current_step = 'done',
             submitted_at = COALESCE(submitted_at, now()),
             updated_at = now()
         WHERE id = $1`,
        [session.id]
      );
      await client.query("COMMIT");
      return NextResponse.json({ ok: true, nextUrl: PUBLIC_PAGES.done });
    }

    const placeholders = insertColumns.map((_, index) => `$${index + 1}`);
    const inserted = await client.query(
      `INSERT INTO submissions (${insertColumns.join(", ")})
       VALUES (${placeholders.join(", ")})
       RETURNING id`,
      params
    );

    await client.query(
      `UPDATE participant_sessions
       SET current_step = 'done', submitted_at = now(), updated_at = now()
       WHERE id = $1`,
      [session.id]
    );
    await client.query("COMMIT");
    return NextResponse.json({
      ok: true,
      nextUrl: PUBLIC_PAGES.done,
      submissionId: inserted.rows[0].id,
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    if (isUniqueViolation(error)) {
      await getPool().query(
        `UPDATE participant_sessions
         SET current_step = 'done',
             submitted_at = COALESCE(submitted_at, now()),
             updated_at = now()
         WHERE id = $1`,
        [session.id]
      );
      return NextResponse.json({ ok: true, nextUrl: PUBLIC_PAGES.done });
    }
    throw error;
  } finally {
    client.release();
  }
}
