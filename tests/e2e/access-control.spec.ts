import { createHash, randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { ALL_QUESTION_IDS } from "@/config/content";
import {
  ADMIN_PASSWORD,
  ADMIN_USERNAME,
  advanceToPermission,
  advanceToQuestionnaire,
  baseAnswers,
  cleanupSessions,
  createPreviewSession,
  fillAndSubmit,
  fillQuestionnaire,
  getSessionId,
  getSessionRow,
  parseCsv,
  pool,
} from "./helpers";

test.describe("流程控制、数据安全与入口隔离", () => {
  test.describe.configure({ mode: "serial" });
  const sessionIds: string[] = [];

  test.afterEach(async () => {
    await cleanupSessions(sessionIds.splice(0));
  });

  test("未登录不能查看后台、导出或变量说明表", async ({ request }) => {
    const redirectResponse = await request.get("/admin", { maxRedirects: 0 });
    expect([301, 302, 303, 307, 308]).toContain(redirectResponse.status());
    expect(redirectResponse.headers().location).toContain("/admin/login");

    const loginPage = await request.get("/admin/login");
    expect(loginPage.status()).toBe(200);
    expect(await loginPage.text()).toContain("管理后台登录");

    for (const path of [
      "/api/admin/export/raw",
      "/api/admin/export/group-summary",
      "/api/admin/export/variable-dictionary",
    ]) {
      const response = await request.get(path);
      expect(response.status(), path).toBe(401);
    }
    const preview = await request.post("/api/admin/preview", {
      data: { group: 1 },
    });
    expect(preview.status()).toBe(401);
  });

  test("刷新、回退与直接访问 URL 不会跳过步骤或改变组别", async ({ page }) => {
    const sessionId = await createPreviewSession(page, 5);
    sessionIds.push(sessionId);
    const initial = await getSessionRow(page.context());

    await page.reload();
    await expect(page).toHaveURL(/\/records$/);
    await page.goto("/permission");
    await expect(page).toHaveURL(/\/records$/);
    await page.goto("/questionnaire");
    await expect(page).toHaveURL(/\/records$/);
    await page.goto("/recommend");
    await expect(page).toHaveURL(/\/records$/);

    await advanceToPermission(page);
    await page.reload();
    await expect(page).toHaveURL(/\/permission$/);
    await page.goto("/questionnaire");
    await expect(page).toHaveURL(/\/permission$/);
    await page.goto("/task");
    await expect(page).toHaveURL(/\/permission$/);

    await page.getByRole("button", { name: "下一步", exact: true }).click();
    await expect(page).toHaveURL(/\/task$/);
    await page.goto("/recommend");
    await expect(page).toHaveURL(/\/task$/);
    await page.goto("/questionnaire");
    await expect(page).toHaveURL(/\/task$/);

    const after = await getSessionRow(page.context());
    expect(after.id).toBe(initial.id);
    expect(after.participant_id).toBe(initial.participant_id);
    expect(after.assignment_group_id).toBe(5);
    expect(after.block_order).toBe(initial.block_order);

    await page.getByRole("button", { name: "进入购物助手", exact: true }).click();
    await expect(page).toHaveURL(/\/recommend$/);
    await page.goto("/questionnaire");
    await expect(page).toHaveURL(/\/recommend$/);
  });

  test("知情同意接口按 idempotencyKey 幂等且不改变指定组别", async ({ page }) => {
    await page.goto("/test?group=5");
    await expect(
      page.getByRole("heading", { name: "实验知情同意书", exact: true })
    ).toBeVisible();
    await page
      .getByRole("button", { name: "我已阅读并同意，开始实验", exact: true })
      .click();
    await expect(page).toHaveURL(/\/records$/);

    const consentKey = await page.evaluate(() =>
      sessionStorage.getItem("ds_consent_key_v1")
    );
    expect(consentKey).toBeTruthy();
    const retry = await page.evaluate(async (idempotencyKey) => {
      const response = await fetch("/api/consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "test", group: 5, idempotencyKey }),
      });
      return { status: response.status, body: await response.json() };
    }, consentKey as string);
    expect(retry.status).toBe(200);
    expect(retry.body.ok).toBe(true);

    const sessionId = await getSessionId(page.context());
    sessionIds.push(sessionId);
    const rows = await pool.query(
      `SELECT id, mode, assignment_group_id, idempotency_key
       FROM participant_sessions WHERE idempotency_key = $1`,
      [consentKey]
    );
    expect(rows.rowCount).toBe(1);
    expect(rows.rows[0]).toMatchObject({
      id: sessionId,
      mode: "test",
      assignment_group_id: 5,
      idempotency_key: consentKey,
    });
    await page.reload();
    await expect(page).toHaveURL(/\/records$/);
  });

  test("断网提示真实失败，恢复网络重试只生成一份答卷", async ({ page }) => {
    const sessionId = await createPreviewSession(page, 1);
    sessionIds.push(sessionId);
    await advanceToQuestionnaire(page, 1, "B");
    await fillQuestionnaire(page);

    await page.context().setOffline(true);
    await page.getByRole("button", { name: "提交问卷", exact: true }).click();
    await expect(
      page.getByText("提交未成功，请检查网络后重试；当前答案仍然保留。", {
        exact: true,
      })
    ).toBeVisible();
    await expect(page).toHaveURL(/\/questionnaire$/);
    await expect(
      page.getByText(
        `已答 ${ALL_QUESTION_IDS.length} / ${ALL_QUESTION_IDS.length}`,
        { exact: true }
      )
    ).toBeVisible();

    await page.context().setOffline(false);
    await page.getByRole("button", { name: "提交问卷", exact: true }).click();
    await expect(page).toHaveURL(/\/done$/);
    const count = await pool.query(
      "SELECT count(*)::int AS count FROM submissions WHERE session_id = $1",
      [sessionId]
    );
    expect(count.rows[0].count).toBe(1);
  });

  test("连续点击和超时重试只写入一条完整答卷", async ({ page }) => {
    const sessionId = await createPreviewSession(page, 1);
    sessionIds.push(sessionId);
    await advanceToQuestionnaire(page, 1, "B");
    const session = await getSessionRow(page.context());
    const payload = {
      answers: baseAnswers({ q12: 0, q13: 9 }),
      choice: "B",
      blockOrder: session.block_order,
      timings: {
        consent_active_ms: 1200,
        history_active_ms: 1200,
        permission_active_ms: 1200,
        task_active_ms: 1200,
        recommendation_active_ms: 1200,
        questionnaire_active_ms: 1200,
      },
      pageVisits: [],
    };
    const statuses = await page.evaluate(async (body) => {
      const send = () =>
        fetch("/api/submit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
      const [first, second] = await Promise.all([send(), send()]);
      const retry = await send();
      return [first.status, second.status, retry.status];
    }, payload);
    expect(statuses).toEqual([200, 200, 200]);
    const count = await pool.query(
      "SELECT count(*)::int AS count FROM submissions WHERE session_id = $1",
      [sessionId]
    );
    expect(count.rows[0].count).toBe(1);
  });

  test("确认退出清除草稿和会话，不进入完整答卷导出", async ({
    page,
    request: apiRequest,
  }) => {
    const sessionId = await createPreviewSession(page, 6);
    sessionIds.push(sessionId);
    const session = await getSessionRow(page.context());
    const participantId = String(session.participant_id);
    await advanceToQuestionnaire(page, 6, "A");
    await fillQuestionnaire(page);

    await page.getByRole("button", { name: "退出实验", exact: true }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByText("退出后将清除本次未提交的作答", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "继续作答", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page).toHaveURL(/\/questionnaire$/);

    await page.getByRole("button", { name: "退出实验", exact: true }).click();
    await page.getByRole("button", { name: "确认退出", exact: true }).click();
    await expect(page).toHaveURL(/\/exited$/);
    const storedKeys = await page.evaluate(() =>
      Object.keys(sessionStorage).filter((key) => key.startsWith("ds_"))
    );
    expect(storedKeys).toEqual([]);

    const sessionRows = await pool.query(
      "SELECT id FROM participant_sessions WHERE id = $1",
      [sessionId]
    );
    expect(sessionRows.rowCount).toBe(0);
    const submissions = await pool.query(
      "SELECT id FROM submissions WHERE participant_id = $1",
      [participantId]
    );
    expect(submissions.rowCount).toBe(0);

    const login = await apiRequest.post("/api/admin/login", {
      data: { username: ADMIN_USERNAME, password: ADMIN_PASSWORD },
    });
    expect(login.status()).toBe(200);
    const raw = await apiRequest.get("/api/admin/export/raw?version=all");
    expect(raw.status()).toBe(200);
    expect(await raw.text()).not.toContain(participantId);
  });

  test("演示入口可模拟提交但不写入 submissions", async ({ page }) => {
    await page.goto("/demo");
    await expect(
      page.getByRole("heading", { name: "选择演示组别", exact: true })
    ).toBeVisible();
    await page.locator("button.group-choice").filter({ hasText: "G2" }).click();
    await expect(page).toHaveURL(/\/start$/);
    await expect(page.getByText("演示模式", { exact: true })).toBeVisible();
    await page
      .getByRole("button", { name: "我已阅读并同意，开始实验", exact: true })
      .click();
    await expect(page).toHaveURL(/\/records$/);
    await advanceToQuestionnaire(page, 2, "A");
    await fillAndSubmit(page);

    const session = await getSessionRow(page.context());
    sessionIds.push(String(session.id));
    expect(session.mode).toBe("demo");
    const submissions = await pool.query(
      "SELECT id FROM submissions WHERE session_id = $1",
      [session.id]
    );
    expect(submissions.rowCount).toBe(0);
  });

  test("后台默认只导出当前版本，旧 15 题记录不混入且可显式查看", async ({
    request,
  }) => {
    const tokenHash = createHash("sha256")
      .update(`legacy-e2e-${randomUUID()}`)
      .digest("hex");
    const participantId = `L-E2E-${Date.now()}`;
    const sessionResult = await pool.query(
      `INSERT INTO participant_sessions
         (token_hash, assignment_group_id, remind, scope, goods, collection_phase,
          current_step, mode, participant_id, started_at, submitted_at)
       VALUES ($1, 1, 1, 1, 1, 'dev', 'done', 'legacy', $2, now(), now())
       RETURNING id`,
      [tokenHash, participantId]
    );
    const legacySessionId = String(sessionResult.rows[0].id);
    sessionIds.push(legacySessionId);

    await pool.query(
      `INSERT INTO submissions
         (participant_id, session_id, group_id, remind, scope, goods,
          permission_page_shown, material_version, questionnaire_version,
          collection_phase, mode, status, started_at, total_active_ms,
          permission_active_ms, quality_flags,
          q01, q02, q03, q04, q05, q06, q07, q08, q09, q10, q11, q12, q13, q14, q15)
       VALUES
         ($1, $2, 1, 1, 1, 1, true, 'flow-v3', 'flow-15-v1', 'dev', 'legacy',
          'complete', now(), 20000, 1000, '[]'::jsonb,
          3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3)`,
      [participantId, legacySessionId]
    );

    const login = await request.post("/api/admin/login", {
      data: { username: ADMIN_USERNAME, password: ADMIN_PASSWORD },
    });
    expect(login.status()).toBe(200);

    const adminPage = await request.get("/admin");
    expect(adminPage.status()).toBe(200);
    const adminHtml = await adminPage.text();
    expect(adminHtml).toContain("flow-v5");
    expect(adminHtml).toContain("17 题逐题统计（Q01–Q07、Q12–Q21）");
    expect(adminHtml).not.toContain(participantId);

    const currentRaw = await request.get("/api/admin/export/raw");
    expect(currentRaw.status()).toBe(200);
    expect(await currentRaw.text()).not.toContain(participantId);

    const allRaw = await request.get("/api/admin/export/raw?version=all");
    expect(allRaw.status()).toBe(200);
    expect(await allRaw.text()).toContain(participantId);

    const oldRaw = await request.get(
      "/api/admin/export/raw?version=flow-v3&mode=legacy"
    );
    expect(oldRaw.status()).toBe(200);
    expect(await oldRaw.text()).toContain(participantId);

    const summary = await request.get("/api/admin/export/group-summary");
    expect(summary.status()).toBe(200);
    const summaryBytes = await summary.body();
    expect([summaryBytes[0], summaryBytes[1], summaryBytes[2]]).toEqual([
      0xef, 0xbb, 0xbf,
    ]);
    const summaryRows = parseCsv(await summary.text());
    expect(summaryRows[0]).toContain("q21_1_n");
    expect(summaryRows[0]).toContain("q16_mean");

    const dictionary = await request.get("/api/admin/export/variable-dictionary");
    expect(dictionary.status()).toBe(200);
    const dictionaryText = await dictionary.text();
    expect(dictionaryText).toContain("flow-17-v2");
    expect(dictionaryText).toContain("q21");
    expect(dictionaryText).toContain("G5：remind=0，scope=recent，goods=laptop");
  });
});
