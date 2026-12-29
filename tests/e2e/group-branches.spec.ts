import { test, expect } from "@playwright/test";
import { ALL_QUESTION_IDS } from "@/config/content";
import {
  baseAnswers,
  cleanupSessions,
  createPreviewSession,
  fillAndSubmit,
  groupAssignment,
  pool,
  sendTaskAndWaitForReply,
  selectProduct,
} from "./helpers";

const PERMISSION_RECENT = "购物智能体仅获准访问最近一次聊天记录。";
const PERMISSION_ALL = "购物智能体获准访问全部聊天记录，包括更早的会话。";
const REPLY_REMIND = "已为您筛选三款商品。本次筛选参考了您在此前聊天中提到的偏好。";
const REPLY_PLAIN = "已为您筛选三款商品。您可以在下方查看各款商品的详细信息。";

test.describe("八组页面分支、材料与真实提交", () => {
  test.describe.configure({ mode: "serial" });
  const sessionIds: string[] = [];

  test.afterEach(async () => {
    await cleanupSessions(sessionIds.splice(0));
  });

  for (let groupId = 1; groupId <= 8; groupId += 1) {
    test(`G${groupId} 完整流程与导出字段匹配`, async ({ page }) => {
      const assignment = groupAssignment(groupId);
      const sessionId = await createPreviewSession(page, groupId);
      sessionIds.push(sessionId);

      await expect(page).toHaveURL(/\/records$/);
      await expect(
        page.getByRole("heading", { name: "模拟聊天记录", exact: true })
      ).toBeVisible();
      const historyText = await page.locator(".study-main:visible").innerText();
      expect(historyText).toContain("帮我列一个周末读书计划。");
      expect(historyText).toContain("我每天背着电脑往返教室和图书馆，希望轻便一些。");
      expect(historyText).not.toContain("可读取");
      expect(historyText).not.toContain("生活费");
      expect(historyText).not.toContain("肩膀");
      await page.getByRole("button", { name: "下一步", exact: true }).click();

      await expect(page).toHaveURL(/\/permission$/);
      await expect(
        page.getByRole("heading", {
          name: "本账号的聊天记录访问权限",
          exact: true,
        })
      ).toBeVisible();
      await expect(
        page.getByText(
          assignment.scope === "recent" ? PERMISSION_RECENT : PERMISSION_ALL,
          { exact: true }
        )
      ).toBeVisible();
      await expect(page.getByText(/本次推荐|上方/)).toHaveCount(0);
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
      await expect(
        page.getByRole("button", { name: "进入购物助手", exact: true })
      ).toBeVisible();
      await page.getByRole("button", { name: "进入购物助手", exact: true }).click();

      await expect(page).toHaveURL(/\/recommend$/);
      const preset =
        assignment.goods === "laptop"
          ? "我想买一台笔记本电脑，用于上课、写作业和数据分析。请帮我比较一下性能、重量和续航。"
          : "我想买一个能装下 14 英寸笔记本电脑的电脑包，平时带去教室和图书馆。请帮我选一选。";
      await expect(page.getByText(preset, { exact: true })).toBeVisible();
      await expect(page.locator('input[type="text"], textarea')).toHaveCount(0);

      const expectedReply = assignment.remind === 1 ? REPLY_REMIND : REPLY_PLAIN;
      await sendTaskAndWaitForReply(page, expectedReply);
      await expect(page.locator(".assistant-reply-text")).toHaveText(expectedReply);
      if (assignment.remind === 0) {
        await expect(page.locator(".assistant-reply-text")).not.toContainText("聊天");
        await expect(page.locator(".assistant-reply-text")).not.toContainText("偏好");
      }

      await expect(page.locator(".product-card")).toHaveCount(3);
      await expect(page.locator(".product-card-head strong")).toHaveText([
        "款式 A",
        "款式 B",
        "款式 C",
      ]);
      await expect(
        page.getByRole("button", { name: "请先选择一款商品", exact: true })
      ).toBeDisabled();
      if (assignment.goods === "laptop") {
        await expect(page.getByText("14 英寸，均为 4,999 元", { exact: true })).toBeVisible();
        await expect(page.locator(".product-attr-row")).toHaveCount(9);
        const productText = await page.locator(".chat-product-grid").innerText();
        expect(productText).toContain("性能");
        expect(productText).toContain("1.25 千克");
        expect(productText).toContain("13 小时");
        expect(productText).not.toMatch(/性价比|价格偏高|推荐排名/);
      } else {
        await expect(page.getByText("适配 14 英寸，均为 99 元", { exact: true })).toBeVisible();
        await expect(page.locator(".product-attr-row")).toHaveCount(9);
        const productText = await page.locator(".chat-product-grid").innerText();
        expect(productText).toContain("面料");
        expect(productText).toContain("320 克");
        expect(productText).toContain("加厚");
        expect(productText).not.toMatch(/性价比|价格偏高|推荐排名/);
      }

      await selectProduct(page, "B");
      await expect(page.getByRole("button", { name: "已选 B 款，进入问卷" })).toBeEnabled();
      await selectProduct(page, "C");
      await page.getByRole("button", { name: "已选 C 款，进入问卷" }).click();

      await expect(page).toHaveURL(/\/questionnaire$/);
      await expect(
        page.getByText(`已答 0 / ${ALL_QUESTION_IDS.length}`, { exact: true })
      ).toBeVisible();
      const questionnaireText = await page.locator(".study-main:visible").innerText();
      expect(questionnaireText).not.toContain("较早的会话");
      expect(questionnaireText).not.toContain("本账号的聊天记录访问权限");
      expect(questionnaireText).not.toContain("款式 A");

      const answers = baseAnswers({
        q12: assignment.remind === 1 ? 1 : 0,
        q13: assignment.scope === "recent" ? 1 : 2,
        q21: 5,
      });
      await fillAndSubmit(page, answers);

      const result = await pool.query(
        `SELECT mode, group_id, remind, scope, goods, choice, block_order,
                permission_page_shown, material_version, questionnaire_version,
                status, started_at, submitted_at, duration_s, total_active_ms,
                permission_active_ms, q01, q08, q12, q13, q21
         FROM submissions WHERE session_id = $1`,
        [sessionId]
      );
      expect(result.rowCount).toBe(1);
      expect(result.rows[0]).toMatchObject({
        mode: "test",
        group_id: groupId,
        remind: assignment.remind,
        scope: assignment.scope === "recent" ? 1 : 2,
        goods: assignment.goods === "laptop" ? 1 : 2,
        choice: "C",
        permission_page_shown: true,
        material_version: "flow-v5",
        questionnaire_version: "flow-17-v2",
        status: "complete",
        q01: 3,
        q08: null,
        q12: assignment.remind === 1 ? 1 : 0,
        q13: assignment.scope === "recent" ? 1 : 2,
        q21: 5,
      });
      expect(result.rows[0].block_order).toMatch(/^(FR|RF)$/);
      expect(result.rows[0].started_at).not.toBeNull();
      expect(result.rows[0].submitted_at).not.toBeNull();
      expect(Number(result.rows[0].duration_s)).toBeGreaterThanOrEqual(0);
      expect(Number(result.rows[0].total_active_ms)).toBeGreaterThanOrEqual(0);
      expect(Number(result.rows[0].permission_active_ms)).toBeGreaterThanOrEqual(0);
    });
  }
});
