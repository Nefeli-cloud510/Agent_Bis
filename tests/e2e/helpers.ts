import { createHash } from "node:crypto";
import {
  expect,
  request,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import { Pool } from "pg";
import {
  ALL_QUESTION_IDS,
  GROUP_MAP,
  type GoodsKey,
  type ScopeKey,
  type StudyMode,
} from "@/config/content";

export const DATABASE_URL =
  process.env.E2E_DATABASE_URL ??
  "postgres://postgres:postgres@127.0.0.1:55432/d_demo";
export const BASE_URL =
  process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3100";
export const ADMIN_USERNAME = "admin";
export const ADMIN_PASSWORD = "LocalDevAdmin!2026";

export const pool = new Pool({ connectionString: DATABASE_URL, max: 10 });

export function groupAssignment(groupId: number): {
  remind: 0 | 1;
  scope: ScopeKey;
  goods: GoodsKey;
} {
  const group = GROUP_MAP[String(groupId) as keyof typeof GROUP_MAP];
  if (!group) throw new Error(`无效组别: ${groupId}`);
  return { remind: group.remind, scope: group.scope, goods: group.goods };
}

export async function createPreviewSession(
  page: Page,
  groupId: number
): Promise<string> {
  const api = await request.newContext({ baseURL: BASE_URL });
  try {
    const login = await api.post("/api/admin/login", {
      data: { username: ADMIN_USERNAME, password: ADMIN_PASSWORD },
    });
    if (!login.ok()) throw new Error("管理员登录失败");
    const preview = await api.post("/api/admin/preview", {
      data: { group: groupId },
    });
    if (!preview.ok()) {
      throw new Error(`固定组预览失败: ${await preview.text()}`);
    }
    const participantCookie = (await api.cookies()).find(
      (cookie) => cookie.name === "ds_session"
    );
    if (!participantCookie) throw new Error("预览会话未返回 Cookie");
    await page.context().addCookies([participantCookie]);
  } finally {
    await api.dispose();
  }
  await page.goto("/records");
  await expect(page).toHaveURL(/\/records$/);
  return getSessionId(page.context());
}

export async function getSessionId(context: BrowserContext): Promise<string> {
  const session = await getSessionRow(context);
  return session.id as string;
}

export async function getSessionRow(
  context: BrowserContext
): Promise<Record<string, unknown>> {
  const dsCookie = (await context.cookies()).find(
    (cookie) => cookie.name === "ds_session"
  );
  if (!dsCookie) throw new Error("浏览器上下文中没有 ds_session");
  const hash = createHash("sha256").update(dsCookie.value).digest("hex");
  const result = await pool.query(
    "SELECT * FROM participant_sessions WHERE token_hash = $1",
    [hash]
  );
  const session = result.rows[0] as Record<string, unknown> | undefined;
  if (!session) throw new Error("数据库中没有匹配的参与会话");
  return session;
}

export async function cleanupSessions(sessionIds: string[]): Promise<void> {
  for (const sessionId of sessionIds) {
    await pool.query("DELETE FROM submissions WHERE session_id = $1", [
      sessionId,
    ]);
    await pool.query("DELETE FROM participant_sessions WHERE id = $1", [
      sessionId,
    ]);
  }
}

export async function advanceToPermission(page: Page): Promise<void> {
  await expect(page).toHaveURL(/\/records$/);
  await expect(
    page.getByRole("heading", { name: "模拟聊天记录", exact: true })
  ).toBeVisible();
  await expect(page.getByText("较早的会话", { exact: true })).toBeVisible();
  await expect(page.getByText("最近一次会话", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "下一步", exact: true }).click();
  await expect(page).toHaveURL(/\/permission$/);
  await expect(
    page.getByRole("heading", {
      name: "本账号的聊天记录访问权限",
      exact: true,
    })
  ).toBeVisible();
}

export async function advanceToRecommendation(
  page: Page,
  groupId: number
): Promise<void> {
  const assignment = groupAssignment(groupId);
  await advanceToPermission(page);
  const permissionText =
    assignment.scope === "recent"
      ? "购物智能体仅获准访问最近一次聊天记录。"
      : "购物智能体获准访问全部聊天记录，包括更早的会话。";
  await expect(page.getByText(permissionText, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "下一步", exact: true }).click();

  await expect(page).toHaveURL(/\/task$/);
  await expect(
    page.getByRole("heading", { name: "本次购物任务", exact: true })
  ).toBeVisible();
  const taskText =
    assignment.goods === "laptop"
      ? "请选一台用于上课、写作业和数据分析的笔记本电脑。请综合考虑性能、重量和续航。"
      : "请选择一个能装下 14 英寸笔记本电脑、方便日常携带的电脑包。";
  await expect(page.getByText(taskText, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "进入购物助手", exact: true }).click();
  await expect(page).toHaveURL(/\/recommend$/);
}

export async function sendTaskAndWaitForReply(
  page: Page,
  expectedReply: string
): Promise<void> {
  await expect(page.getByRole("button", { name: "发送需求", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "发送需求", exact: true }).click();
  await expect(page.getByText("正在整理推荐…", { exact: true })).toBeVisible();
  await expect(page.locator(".assistant-reply-text")).toHaveText(expectedReply);
  await expect(page.getByText("请选出您最愿意购买的一款", { exact: true })).toBeVisible();
}

export async function selectProduct(
  page: Page,
  choice: "A" | "B" | "C"
): Promise<void> {
  await page
    .locator("label.selectable-product")
    .filter({ hasText: `款式 ${choice}` })
    .click();
  await expect(
    page.getByRole("button", { name: `已选 ${choice} 款，进入问卷` })
  ).toBeEnabled();
}

export async function advanceToQuestionnaire(
  page: Page,
  groupId: number,
  choice: "A" | "B" | "C" = "B"
): Promise<void> {
  const assignment = groupAssignment(groupId);
  await advanceToRecommendation(page, groupId);
  const reply =
    assignment.remind === 1
      ? "已为您筛选三款商品。本次筛选参考了您在此前聊天中提到的偏好。"
      : "已为您筛选三款商品。您可以在下方查看各款商品的详细信息。";
  await sendTaskAndWaitForReply(page, reply);
  await selectProduct(page, choice);
  await page
    .getByRole("button", { name: `已选 ${choice} 款，进入问卷` })
    .click();
  await expect(page).toHaveURL(/\/questionnaire$/);
  await expect(
    page.getByText(`已答 0 / ${ALL_QUESTION_IDS.length}`, { exact: true })
  ).toBeVisible();
}

export function baseAnswers(overrides: Record<string, number> = {}): Record<string, number> {
  const answers: Record<string, number> = Object.fromEntries(
    ALL_QUESTION_IDS.map((questionId) => [questionId, 3])
  );
  answers.q12 = 1;
  answers.q13 = 1;
  answers.q21 = 3;
  return { ...answers, ...overrides };
}

export async function fillQuestionnaire(
  page: Page,
  answers: Record<string, number> = baseAnswers()
): Promise<void> {
  for (const questionId of ALL_QUESTION_IDS) {
    const value = answers[questionId];
    if (value === undefined) throw new Error(`缺少 ${questionId} 的测试答案`);
    const input = page.locator(
      `input[name="${questionId}"][value="${value}"]`
    );
    await input.evaluate((element) =>
      element.scrollIntoView({ block: "center", behavior: "instant" })
    );
    await input.check();
  }
  await expect(
    page.getByText(
      `已答 ${ALL_QUESTION_IDS.length} / ${ALL_QUESTION_IDS.length}`,
      { exact: true }
    )
  ).toBeVisible();
}

export async function fillAndSubmit(
  page: Page,
  answers: Record<string, number> = baseAnswers()
): Promise<void> {
  await fillQuestionnaire(page, answers);
  await page.getByRole("button", { name: "提交问卷", exact: true }).click();
  await expect(page).toHaveURL(/\/done$/);
  await expect(
    page.getByRole("heading", { name: "感谢您完成本次实验！", exact: true })
  ).toBeVisible();
}

export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth
  );
  expect(overflow).toBeLessThanOrEqual(1);
}

export function parseCsv(text: string): string[][] {
  const source = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (quoted) {
      if (char === '"') {
        if (source[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += char;
      }
      continue;
    }

    if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\r" || char === "\n") {
      if (char === "\r" && source[index + 1] === "\n") index += 1;
      row.push(cell);
      if (row.some((value) => value !== "")) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }
  if (cell !== "" || row.length > 0) {
    row.push(cell);
    if (row.some((value) => value !== "")) rows.push(row);
  }
  return rows;
}

function assertLocalTestDatabase(): void {
  if (!/127\.0\.0\.1:55432\/d_demo(?:$|\?)/.test(DATABASE_URL)) {
    throw new Error("平衡分组重置仅允许在本地 E2E 数据库执行");
  }
}

export async function resetModeAllocation(mode: "pilot" | "formal"): Promise<void> {
  assertLocalTestDatabase();
  await pool.query("DELETE FROM submissions WHERE mode = $1", [mode]);
  await pool.query("DELETE FROM group_assignment_slots WHERE mode = $1", [mode]);
  await pool.query("DELETE FROM participant_sessions WHERE mode = $1", [mode]);
  await pool.query("DELETE FROM participant_counters WHERE mode = $1", [mode]);
}

export async function countModeSubmissions(mode: StudyMode): Promise<number> {
  const result = await pool.query(
    "SELECT count(*)::int AS count FROM submissions WHERE mode = $1",
    [mode]
  );
  return result.rows[0]?.count as number;
}
