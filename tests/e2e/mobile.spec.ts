import { expect, test } from "@playwright/test";
import {
  advanceToPermission,
  baseAnswers,
  cleanupSessions,
  createPreviewSession,
  expectNoHorizontalOverflow,
  fillAndSubmit,
  sendTaskAndWaitForReply,
  selectProduct,
} from "./helpers";

test.describe("375px 手机端完整流程", () => {
  test("电脑包组全流程无横向滚动、卡片单列且长选项完整可点", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 375, height: 812 },
    });
    const page = await context.newPage();
    const sessionIds: string[] = [];

    try {
      const sessionId = await createPreviewSession(page, 4);
      sessionIds.push(sessionId);
      await expectNoHorizontalOverflow(page);

      await advanceToPermission(page);
      await expect(
        page.getByText("购物智能体获准访问全部聊天记录，包括更早的会话。", {
          exact: true,
        })
      ).toBeVisible();
      await expectNoHorizontalOverflow(page);
      await page.getByRole("button", { name: "下一步", exact: true }).click();

      await expect(page).toHaveURL(/\/task$/);
      await expect(
        page.getByText("请选择一个能装下 14 英寸笔记本电脑、方便日常携带的电脑包。", {
          exact: true,
        })
      ).toBeVisible();
      await expectNoHorizontalOverflow(page);
      await page.getByRole("button", { name: "进入购物助手", exact: true }).click();
      await expectNoHorizontalOverflow(page);

      await sendTaskAndWaitForReply(
        page,
        "已为您筛选三款商品。本次筛选参考了您在此前聊天中提到的偏好。"
      );
      await expectNoHorizontalOverflow(page);

      await expect
        .poll(async () => {
          const box = await page.locator(".assistant-reply-text").boundingBox();
          return box ? Math.round(box.y) : -999;
        })
        .toBeGreaterThanOrEqual(50);
      const replyBox = await page.locator(".assistant-reply-text").boundingBox();
      expect(replyBox?.y).toBeLessThan(500);
      await expect(page.locator(".assistant-reply-text")).toContainText(
        "本次筛选参考了您在此前聊天中提到的偏好"
      );

      await expect(page.locator(".product-card")).toHaveCount(3);
      const cards = await page.locator(".product-card").evaluateAll((nodes) =>
        nodes.map((node) => {
          const rect = node.getBoundingClientRect();
          return { left: rect.left, right: rect.right, width: rect.width, height: rect.height };
        })
      );
      expect(new Set(cards.map((card) => Math.round(card.left))).size).toBe(1);
      for (const card of cards) {
        expect(card.left).toBeGreaterThanOrEqual(0);
        expect(card.right).toBeLessThanOrEqual(375);
        expect(card.width).toBeGreaterThan(270);
        expect(card.height).toBeGreaterThan(140);
      }
      const firstCard = page.locator(".product-card").first();
      await expect(firstCard.getByText("款式 A", { exact: true })).toBeVisible();
      await expect(firstCard.getByText("320 克", { exact: true })).toBeVisible();
      await expect(firstCard.getByText("防泼水", { exact: true })).toBeVisible();
      await expect(firstCard.getByText("普通", { exact: true })).toBeVisible();
      await expectNoHorizontalOverflow(page);

      await selectProduct(page, "C");
      await page.getByRole("button", { name: "已选 C 款，进入问卷" }).click();
      await expect(page).toHaveURL(/\/questionnaire$/);
      await expectNoHorizontalOverflow(page);

      const q13 = page.locator('fieldset[data-question="q13"]');
      await q13.scrollIntoViewIfNeeded();
      const choiceOptions = q13.locator(".choice-option");
      await expect(choiceOptions).toHaveCount(3);
      const optionMetrics = await choiceOptions.evaluateAll((nodes) =>
        nodes.map((node) => {
          const rect = node.getBoundingClientRect();
          return {
            top: rect.top,
            width: rect.width,
            height: rect.height,
            text: node.textContent ?? "",
          };
        })
      );
      expect(optionMetrics.map((item) => item.text.trim())).toEqual([
        "仅最近一次会话",
        "全部历史会话",
        "记不清",
      ]);
      expect(optionMetrics[1].top).toBeGreaterThan(optionMetrics[0].top);
      expect(optionMetrics[2].top).toBeGreaterThan(optionMetrics[1].top);
      for (const option of optionMetrics) {
        expect(option.width).toBeLessThanOrEqual(343);
        expect(option.height).toBeGreaterThanOrEqual(44);
      }

      const scaleMetrics = await page
        .locator(".scale-option")
        .first()
        .evaluate((node) => {
          const rect = node.getBoundingClientRect();
          return { width: rect.width, height: rect.height };
        });
      expect(scaleMetrics.height).toBeGreaterThanOrEqual(44);
      expect(scaleMetrics.width).toBeGreaterThanOrEqual(40);
      await expect(page.getByText("1 非常不同意", { exact: true }).first()).toBeVisible();
      await expect(page.getByText("5 非常同意", { exact: true }).first()).toBeVisible();
      await expectNoHorizontalOverflow(page);

      await fillAndSubmit(
        page,
        baseAnswers({ q12: 1, q13: 2, q21: 4 })
      );
      await expectNoHorizontalOverflow(page);
    } finally {
      await cleanupSessions(sessionIds);
      await context.close();
    }
  });
});
