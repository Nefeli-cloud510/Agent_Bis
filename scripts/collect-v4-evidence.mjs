import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { chromium, expect, request } from "@playwright/test";
import pg from "pg";

const BASE = process.env.EVIDENCE_BASE_URL ?? "http://127.0.0.1:3101";
const DATABASE_URL =
  process.env.DATABASE_URL ??
  "postgres://postgres:postgres@127.0.0.1:55432/d_demo";
const ADMIN_USERNAME = process.env.ADMIN_USERNAME ?? "admin";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? "LocalDevAdmin!2026";
const OUT_DIR = path.resolve(process.env.EVIDENCE_OUT_DIR ?? "outputs/flow-v4");
const SKIP_MEDIA = process.env.EVIDENCE_SKIP_MEDIA === "1";

const config = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), "src/config/study-config.json"), "utf8")
);
const GROUP_IDS = [1, 2, 3, 4, 5, 6, 7, 8];
const QUESTION_IDS = config.questionnaire.questions.map((question) => question.id);
const EXPECTED_RAW_HEADERS = [
  "id",
  "mode",
  "version",
  "questionnaire_version",
  "group",
  "remind",
  "scope",
  "goods",
  "choice",
  "block_order",
  ...QUESTION_IDS,
  "status",
  "started_at",
  "submitted_at",
  "duration_s",
  "permission_page_shown",
  "collection_phase",
  "total_active_ms",
  "consent_active_ms",
  "history_active_ms",
  "permission_active_ms",
  "task_active_ms",
  "recommendation_active_ms",
  "questionnaire_active_ms",
  "page_visits",
  "quality_flags"
];

const TEST_ANSWERS = {
  q01: 4,
  q02: 4,
  q03: 4,
  q04: 4,
  q05: 4,
  q06: 1,
  q07: 2,
  q08: 3,
  q09: 5,
  q10: 4,
  q11: 3,
  q12: 0,
  q13: 9,
  q14: 4,
  q15: 4,
  q16: 2,
  q17: 4,
  q18: 4,
  q19: 4,
  q20: 2,
  q21: 5
};

const pool = new pg.Pool({ connectionString: DATABASE_URL, max: 8 });

function groupAssignment(groupId) {
  return config.groups[String(groupId)];
}

function permissionText(groupId) {
  return groupAssignment(groupId).scope === "recent"
    ? config.permission.recent
    : config.permission.all;
}

function taskText(groupId) {
  return groupAssignment(groupId).goods === "laptop"
    ? config.task.laptop
    : config.task.bag;
}

function presetText(groupId) {
  return config.recommendation.presetMessage[groupAssignment(groupId).goods];
}

function replyText(groupId) {
  return groupAssignment(groupId).remind === 1
    ? config.recommendation.reply.remind
    : config.recommendation.reply.plain;
}

function parseCsv(text) {
  const source = text.replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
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

async function getSessionByContext(context) {
  const cookie = (await context.cookies()).find((item) => item.name === "ds_session");
  if (!cookie) throw new Error("未找到参与会话 Cookie");
  const tokenHash = createHash("sha256").update(cookie.value).digest("hex");
  const result = await pool.query(
    "SELECT * FROM participant_sessions WHERE token_hash = $1",
    [tokenHash]
  );
  const session = result.rows[0];
  if (!session) throw new Error("数据库中未找到参与会话");
  return session;
}

async function cleanupSessions(sessionIds) {
  for (const sessionId of sessionIds) {
    await pool.query("DELETE FROM submissions WHERE session_id = $1", [sessionId]);
    await pool.query("DELETE FROM participant_sessions WHERE id = $1", [sessionId]);
  }
}

async function acceptConsent(page, groupId) {
  await page.goto(`${BASE}/test?group=${groupId}`, { waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("heading", { name: "实验知情同意书", exact: true })
  ).toBeVisible();
  await page
    .getByRole("button", { name: "我已阅读并同意，开始实验", exact: true })
    .click();
  await expect(page).toHaveURL(/\/records$/);
  await expect(
    page.getByRole("heading", { name: "模拟聊天记录", exact: true })
  ).toBeVisible();
}

async function moveFromRecordsToRecommendation(page, groupId, options = {}) {
  const pause = options.pause ?? 0;
  const assignment = groupAssignment(groupId);
  await page.getByRole("button", { name: "下一步", exact: true }).click();
  await expect(page).toHaveURL(/\/permission$/);
  await expect(
    page.getByRole("heading", { name: "本账号的聊天记录访问权限", exact: true })
  ).toBeVisible();
  await expect(page.getByText(permissionText(groupId), { exact: true })).toBeVisible();
  if (pause) await page.waitForTimeout(pause);
  if (options.onPermission) await options.onPermission(page);
  await page.getByRole("button", { name: "下一步", exact: true }).click();

  await expect(page).toHaveURL(/\/task$/);
  await expect(page.getByText(taskText(groupId), { exact: true })).toBeVisible();
  if (pause) await page.waitForTimeout(pause);
  await page.getByRole("button", { name: "进入购物助手", exact: true }).click();
  await expect(page).toHaveURL(/\/recommend$/);
  await expect(page.getByText(presetText(groupId), { exact: true })).toBeVisible();
  if (pause) await page.waitForTimeout(pause);

  await page.getByRole("button", { name: "发送需求", exact: true }).click();
  await expect(page.getByText("正在整理推荐…", { exact: true })).toBeVisible();
  const expectedReply = replyText(groupId);
  await expect(page.locator(".assistant-reply-text")).toHaveText(expectedReply);
  if (assignment.remind === 0) {
    await expect(page.locator(".assistant-reply-text")).not.toContainText("聊天");
    await expect(page.locator(".assistant-reply-text")).not.toContainText("偏好");
  }
  await expect(page.locator(".product-card")).toHaveCount(3);
  if (pause) await page.waitForTimeout(pause + 600);
}

async function chooseProductsAndOpenQuestionnaire(page, options = {}) {
  const pause = options.pause ?? 0;
  const selectProduct = async (choice) => {
    await page
      .locator("label.selectable-product")
      .filter({ hasText: `款式 ${choice}` })
      .click();
    await expect(
      page.getByRole("button", { name: `已选 ${choice} 款，进入问卷`, exact: true })
    ).toBeEnabled();
  };
  await expect(
    page.getByRole("button", { name: "请先选择一款商品", exact: true })
  ).toBeDisabled();
  await selectProduct("B");
  if (pause) await page.waitForTimeout(pause);
  await selectProduct("C");
  if (pause) await page.waitForTimeout(pause);
  await page
    .getByRole("button", { name: "已选 C 款，进入问卷", exact: true })
    .click();
  await expect(page).toHaveURL(/\/questionnaire$/);
  await expect(page.getByText("已答 0 / 21", { exact: true })).toBeVisible();
  await page.waitForTimeout(550);
}

async function fillAndSubmitQuestionnaire(page, options = {}) {
  const pause = options.pause ?? 0;
  for (const [questionId, value] of Object.entries(TEST_ANSWERS)) {
    const input = page.locator(`input[name="${questionId}"][value="${value}"]`);
    const label = page.locator(`label[for="${questionId}-${value}"]`);
    let selected = false;
    for (let attempt = 0; attempt < 5 && !selected; attempt += 1) {
      await label
        .evaluate((element) =>
          element.scrollIntoView({ block: "center", inline: "nearest" })
        )
        .catch(() => undefined);
      await page.waitForTimeout(80);
      await label.click({ timeout: 1500 }).catch(() => undefined);
      await page.waitForTimeout(80);
      selected = await input.isChecked().catch(() => false);
      if (!selected) await page.waitForTimeout(180);
    }
    if (!selected) {
      throw new Error(`无法选中 ${questionId}=${value}，可能页面尚未完成交互准备`);
    }
    if (pause) await page.waitForTimeout(pause);
  }
  await expect(page.getByText("已答 21 / 21", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "提交问卷", exact: true }).click();
  await expect(page).toHaveURL(/\/done$/);
  await expect(
    page.getByRole("heading", { name: "感谢您完成本次实验！", exact: true })
  ).toBeVisible();
}

async function prepareEightConsentedSessions(browser) {
  for (let attempt = 1; attempt <= 8; attempt += 1) {
    const items = [];
    try {
      for (const groupId of GROUP_IDS) {
        const context = await browser.newContext({
          viewport: { width: 1280, height: 900 },
          locale: "zh-CN",
          timezoneId: "Asia/Shanghai"
        });
        const page = await context.newPage();
        await acceptConsent(page, groupId);
        const session = await getSessionByContext(context);
        items.push({ groupId, context, page, session });
      }
      const orders = new Set(items.map((item) => item.session.block_order));
      if (orders.has("FR") && orders.has("RF")) {
        return { items, attempt };
      }
      await cleanupSessions(items.map((item) => item.session.id));
      for (const item of items) await item.context.close();
      console.log(`attempt ${attempt}: block orders were ${[...orders].join("/")}, retrying`);
    } catch (error) {
      await cleanupSessions(items.map((item) => item.session.id));
      for (const item of items) await item.context.close();
      throw error;
    }
  }
  throw new Error("未能为八组测试会话得到同时包含 FR 与 RF 的题序");
}

async function captureFlowVideo(browser, options) {
  const videoDir = path.join(OUT_DIR, ".raw-videos");
  const screenshotDir = path.join(OUT_DIR, "screenshots");
  fs.mkdirSync(videoDir, { recursive: true });
  fs.mkdirSync(screenshotDir, { recursive: true });
  const context = await browser.newContext({
    viewport: options.viewport,
    isMobile: Boolean(options.isMobile),
    hasTouch: Boolean(options.isMobile),
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    recordVideo: {
      dir: videoDir,
      size: options.viewport
    }
  });
  const page = await context.newPage();
  const video = page.video();
  let sessionId = null;
  try {
    await acceptConsent(page, options.groupId);
    await page.waitForTimeout(450);
    sessionId = (await getSessionByContext(context)).id;

    await moveFromRecordsToRecommendation(page, options.groupId, {
      pause: 450,
      onPermission: async (currentPage) => {
        if (options.label === "desktop-bag-full-flow") {
          await currentPage.screenshot({
            path: path.join(screenshotDir, "desktop-bag-permission.png"),
            fullPage: true
          });
        }
      }
    });
    await page.screenshot({
      path: path.join(screenshotDir, `${options.label}-recommendation.png`),
      fullPage: options.label === "desktop-bag-full-flow"
    });

    await chooseProductsAndOpenQuestionnaire(page, { pause: 500 });
    await page.waitForTimeout(350);
    if (options.label === "desktop-bag-full-flow") {
      await page.screenshot({
        path: path.join(screenshotDir, "desktop-bag-questionnaire.png"),
        fullPage: true
      });
    } else {
      await page.screenshot({
        path: path.join(screenshotDir, "mobile-bag-questionnaire.png"),
        fullPage: false
      });
    }
    await fillAndSubmitQuestionnaire(page, { pause: 85 });
    await page.waitForTimeout(800);
    await page.screenshot({
      path: path.join(screenshotDir, `${options.label}-done.png`),
      fullPage: false
    });
  } finally {
    await context.close();
    if (video) {
      const originalPath = await video.path();
      const targetPath = path.join(OUT_DIR, "videos", `${options.label}.webm`);
      fs.mkdirSync(path.dirname(targetPath), { recursive: true });
      fs.copyFileSync(originalPath, targetPath);
      try {
        fs.unlinkSync(originalPath);
      } catch {
        /* ignore video cleanup */
      }
    }
    if (sessionId) await cleanupSessions([sessionId]);
  }
}

async function captureMedia(browser) {
  console.log("capturing desktop bag and mobile full-flow videos...");
  await captureFlowVideo(browser, {
    label: "desktop-bag-full-flow",
    groupId: 2,
    viewport: { width: 1280, height: 900 }
  });
  await captureFlowVideo(browser, {
    label: "mobile-full-flow",
    groupId: 4,
    viewport: { width: 390, height: 844 },
    isMobile: true
  });
}

async function generateEightGroupExport(browser) {
  const existing = await pool.query(
    `SELECT count(*)::int AS count
     FROM submissions
     WHERE mode = 'test' AND material_version = $1`,
    [config.materialsVersion]
  );
  const existingCount = existing.rows[0]?.count ?? 0;
  if (existingCount > 0) {
    throw new Error(
      `数据库中已有 ${existingCount} 条 ${config.materialsVersion} 测试答卷；为避免混入旧测试数据，本次导出中止。请先在测试数据范围内清理后重试。`
    );
  }

  const screenshotDir = path.join(OUT_DIR, "screenshots");
  fs.mkdirSync(screenshotDir, { recursive: true });
  const prepared = await prepareEightConsentedSessions(browser);
  const items = prepared.items;
  const sessionIds = items.map((item) => item.session.id);

  try {
    for (const item of items) {
      const { groupId, page, context, session } = item;
      await expect(page).toHaveURL(/\/records$/);
      const comparison = [1, 3, 5, 7].includes(groupId);
      await moveFromRecordsToRecommendation(page, groupId, {
        pause: 160,
        onPermission: async (currentPage) => {
          if (comparison) {
            await currentPage.screenshot({
              path: path.join(screenshotDir, `G${groupId}-permission.png`),
              fullPage: true
            });
          }
        }
      });
      if (comparison) {
        await page.screenshot({
          path: path.join(screenshotDir, `G${groupId}-recommendation.png`),
          fullPage: true
        });
      }
      if (groupId === 2) {
        await page.screenshot({
          path: path.join(screenshotDir, "G2-bag-recommendation.png"),
          fullPage: true
        });
      }
      await chooseProductsAndOpenQuestionnaire(page);
      await fillAndSubmitQuestionnaire(page);
      const rowResult = await pool.query(
        "SELECT * FROM submissions WHERE session_id = $1",
        [session.id]
      );
      if (rowResult.rowCount !== 1) {
        throw new Error(`G${groupId} 提交后未找到唯一数据库记录`);
      }
      await context.close();
      console.log(
        `submitted G${groupId} ${rowResult.rows[0].participant_id} order=${rowResult.rows[0].block_order}`
      );
    }
  } catch (error) {
    for (const item of items) {
      try {
        await item.context.close();
      } catch {
        /* ignore */
      }
    }
    await cleanupSessions(sessionIds);
    throw error;
  }

  const dbRows = await pool.query(
    `SELECT participant_id, session_id, mode, group_id, remind, scope, goods,
            choice, block_order, permission_page_shown, material_version,
            questionnaire_version, collection_phase, status, started_at,
            submitted_at, duration_s, permission_active_ms, ${QUESTION_IDS.join(", ")}
     FROM submissions
     WHERE session_id = ANY($1::uuid[])
     ORDER BY participant_id`,
    [sessionIds]
  );
  if (dbRows.rowCount !== 8) {
    throw new Error(`预期 8 条数据库记录，实际 ${dbRows.rowCount}`);
  }
  const allOrders = new Set(dbRows.rows.map((row) => row.block_order));
  if (!allOrders.has("FR") || !allOrders.has("RF")) {
    throw new Error(`八组测试答卷未同时覆盖 FR/RF：${[...allOrders].join(",")}`);
  }
  for (const row of dbRows.rows) {
    const assignment = groupAssignment(row.group_id);
    for (const [key, expected] of Object.entries({
      mode: "test",
      remind: assignment.remind,
      scope: assignment.scope === "recent" ? 1 : 2,
      goods: assignment.goods === "laptop" ? 1 : 2,
      choice: "C",
      permission_page_shown: true,
      material_version: config.materialsVersion,
      questionnaire_version: config.questionnaireVersion,
      collection_phase: "dev",
      status: "complete"
    })) {
      if (row[key] !== expected) {
        throw new Error(
          `G${row.group_id} 字段 ${key} 不符：${String(row[key])} !== ${String(expected)}`
        );
      }
    }
    if (row.permission_active_ms === null || row.permission_active_ms < 0) {
      throw new Error(`G${row.group_id} permission_active_ms 无效`);
    }
    for (const [questionId, expected] of Object.entries(TEST_ANSWERS)) {
      if (row[questionId] !== expected) {
        throw new Error(
          `G${row.group_id} ${questionId} 不符：${row[questionId]} !== ${expected}`
        );
      }
    }
  }

  const api = await request.newContext({ baseURL: BASE });
  try {
    const anonymous = await request.newContext({ baseURL: BASE });
    try {
      const denied = await anonymous.get("/api/admin/export/raw?mode=test&version=flow-v4");
      if (denied.status() !== 401) {
        throw new Error(`未登录导出应返回 401，实际 ${denied.status()}`);
      }
    } finally {
      await anonymous.dispose();
    }

    const login = await api.post("/api/admin/login", {
      data: { username: ADMIN_USERNAME, password: ADMIN_PASSWORD }
    });
    if (login.status() !== 200) {
      throw new Error(`管理员登录失败：${login.status()} ${await login.text()}`);
    }

    const rawResponse = await api.get(
      `/api/admin/export/raw?mode=test&version=${encodeURIComponent(config.materialsVersion)}`
    );
    if (rawResponse.status() !== 200) {
      throw new Error(`原始数据导出失败：${rawResponse.status()}`);
    }
    const rawBytes = await rawResponse.body();
    if (rawBytes[0] !== 0xef || rawBytes[1] !== 0xbb || rawBytes[2] !== 0xbf) {
      throw new Error("原始数据 CSV 缺少 UTF-8 BOM");
    }
    const rawCsvPath = path.join(OUT_DIR, "flow-v4-test-8groups.csv");
    fs.writeFileSync(rawCsvPath, rawBytes);

    const summaryResponse = await api.get(
      `/api/admin/export/group-summary?mode=test&version=${encodeURIComponent(config.materialsVersion)}`
    );
    if (summaryResponse.status() !== 200) {
      throw new Error(`分组描述统计导出失败：${summaryResponse.status()}`);
    }
    const summaryBytes = await summaryResponse.body();
    const summaryCsvPath = path.join(OUT_DIR, "flow-v4-test-group-summary.csv");
    fs.writeFileSync(summaryCsvPath, summaryBytes);

    const dictionaryResponse = await api.get("/api/admin/export/variable-dictionary");
    if (dictionaryResponse.status() !== 200) {
      throw new Error(`变量说明表导出失败：${dictionaryResponse.status()}`);
    }
    const dictionaryBytes = await dictionaryResponse.body();
    const dictionaryCsvPath = path.join(OUT_DIR, "flow-v4-variable-dictionary.csv");
    fs.writeFileSync(dictionaryCsvPath, dictionaryBytes);

    const parsed = parseCsv(rawBytes.toString("utf8"));
    if (parsed.length !== 9) {
      throw new Error(`CSV 应为 1 行表头 + 8 行数据，实际 ${parsed.length} 行`);
    }
    if (JSON.stringify(parsed[0]) !== JSON.stringify(EXPECTED_RAW_HEADERS)) {
      throw new Error(`CSV 表头顺序不符：${parsed[0].join(",")}`);
    }
    const csvRows = parsed.slice(1).map((cells) =>
      Object.fromEntries(parsed[0].map((name, index) => [name, cells[index] ?? ""]))
    );
    const csvGroups = csvRows.map((row) => row.group).sort();
    if (csvGroups.join(",") !== "G1,G2,G3,G4,G5,G6,G7,G8") {
      throw new Error(`CSV 组别不完整：${csvGroups.join(",")}`);
    }
    if (!csvRows.some((row) => row.block_order === "FR") || !csvRows.some((row) => row.block_order === "RF")) {
      throw new Error("CSV 未同时包含 FR 与 RF");
    }
    for (const row of csvRows) {
      const assignment = groupAssignment(Number(row.group.slice(1)));
      if (
        row.mode !== "test" ||
        row.version !== config.materialsVersion ||
        row.questionnaire_version !== config.questionnaireVersion ||
        row.remind !== String(assignment.remind) ||
        row.scope !== assignment.scope ||
        row.goods !== assignment.goods ||
        row.choice !== "C" ||
        row.status !== "complete" ||
        row.permission_page_shown !== "true"
      ) {
        throw new Error(`CSV 行条件不符：${JSON.stringify(row)}`);
      }
      if (
        row.q06 !== "1" || row.q07 !== "2" || row.q08 !== "3" ||
        row.q09 !== "5" || row.q10 !== "4" || row.q11 !== "3" ||
        row.q12 !== "0" || row.q13 !== "9" || row.q21 !== "5"
      ) {
        throw new Error(`CSV 固定题号答案不符：${row.id}`);
      }
      if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(row.submitted_at)) {
        throw new Error(`CSV 提交时间缺少时区：${row.submitted_at}`);
      }
      if (!/^\d+$/.test(row.duration_s)) {
        throw new Error(`CSV duration_s 不是整数秒：${row.duration_s}`);
      }
      const questionValues = QUESTION_IDS.map((questionId) => row[questionId]);
      if (questionValues.some((value) => value === "")) {
        throw new Error(`CSV 完整答卷存在空值：${row.id}`);
      }
    }

    const evidence = {
      generatedAt: new Date().toISOString(),
      baseUrl: BASE,
      materialsVersion: config.materialsVersion,
      questionnaireVersion: config.questionnaireVersion,
      records: 8,
      groups: csvGroups,
      blockOrders: Object.fromEntries(
        csvRows.map((row) => [row.id, { group: row.group, block_order: row.block_order }])
      ),
      frRfFixedIdCheck: {
        q06: 1,
        q07: 2,
        q08: 3,
        q09: 5,
        q10: 4,
        q11: 3,
        q12: 0,
        q13: 9,
        q21: 5,
        result: "FR 与 RF 均按固定题号导出一致结果"
      },
      rawCsv: rawCsvPath,
      groupSummaryCsv: summaryCsvPath,
      variableDictionaryCsv: dictionaryCsvPath,
      csvByteOrderMark: "EF BB BF",
      csvHeaderColumns: parsed[0],
      dbRows: dbRows.rows.map((row) => ({
        participant_id: row.participant_id,
        group_id: row.group_id,
        remind: row.remind,
        scope: row.scope,
        goods: row.goods,
        choice: row.choice,
        block_order: row.block_order,
        material_version: row.material_version,
        questionnaire_version: row.questionnaire_version,
        status: row.status,
        started_at: row.started_at,
        submitted_at: row.submitted_at,
        duration_s: row.duration_s,
        permission_page_shown: row.permission_page_shown,
        permission_active_ms: row.permission_active_ms
      })),
      attempt: prepared.attempt
    };
    const evidencePath = path.join(OUT_DIR, "flow-v4-test-evidence.json");
    fs.writeFileSync(evidencePath, JSON.stringify(evidence, null, 2), "utf8");
    console.log(`wrote ${rawCsvPath}`);
    console.log(`wrote ${summaryCsvPath}`);
    console.log(`wrote ${dictionaryCsvPath}`);
    console.log(`wrote ${evidencePath}`);
    return evidence;
  } finally {
    await api.dispose();
  }
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    if (!SKIP_MEDIA) await captureMedia(browser);
    const evidence = await generateEightGroupExport(browser);
    console.log(
      JSON.stringify(
        {
          ok: true,
          records: evidence.records,
          groups: evidence.groups,
          outputDir: OUT_DIR
        },
        null,
        2
      )
    );
  } finally {
    await browser.close();
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error.stack || error.message || error);
  process.exit(1);
});
