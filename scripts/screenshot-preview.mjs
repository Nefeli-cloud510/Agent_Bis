import fs from "node:fs";
import path from "node:path";
import { chromium, expect, request } from "@playwright/test";

const baseURL = process.env.SCREENSHOT_BASE_URL ?? "http://127.0.0.1:3000";
const outDir = path.resolve(
  process.env.SCREENSHOT_OUT_DIR ?? "outputs/flow-v5/screenshots"
);
const adminUsername = process.env.ADMIN_USERNAME ?? "admin";
const adminPassword = process.env.ADMIN_PASSWORD ?? "LocalDevAdmin!2026";

fs.mkdirSync(outDir, { recursive: true });

async function previewSession(page, groupId) {
  const api = await request.newContext({ baseURL });
  try {
    const login = await api.post("/api/admin/login", {
      data: { username: adminUsername, password: adminPassword },
    });
    if (!login.ok()) throw new Error("管理员登录失败");
    const preview = await api.post("/api/admin/preview", {
      data: { group: groupId },
    });
    if (!preview.ok()) {
      throw new Error(`固定组预览失败: ${await preview.text()}`);
    }
    const cookie = (await api.cookies()).find(
      (item) => item.name === "ds_session"
    );
    if (!cookie) throw new Error("预览会话未返回 Cookie");
    await page.context().addCookies([cookie]);
  } finally {
    await api.dispose();
  }
}

async function leavePreview(page) {
  await page.evaluate(() =>
    fetch("/api/exit", { method: "POST" }).catch(() => undefined)
  );
}

async function reachRecommendation(page, groupId) {
  await previewSession(page, groupId);
  await page.goto(`${baseURL}/records`);
  await page.getByRole("button", { name: "下一步", exact: true }).click();
  await expect(page).toHaveURL(/\/permission$/);
  await page.getByRole("button", { name: "下一步", exact: true }).click();
  await expect(page).toHaveURL(/\/task$/);
  await page.getByRole("button", { name: "进入购物助手", exact: true }).click();
  await expect(page).toHaveURL(/\/recommend$/);
  await page.getByRole("button", { name: "发送需求", exact: true }).click();
  await expect(page.locator(".assistant-reply-text")).toBeVisible();
  await expect(page.locator(".product-card")).toHaveCount(3);
}

async function openQuestionnaire(page) {
  await page.locator("label.selectable-product").filter({ hasText: "款式 C" }).click();
  await page.getByRole("button", { name: "已选 C 款，进入问卷", exact: true }).click();
  await expect(page).toHaveURL(/\/questionnaire$/);
  await expect(page.getByText("已答 0 / 17", { exact: true })).toBeVisible();
}

const browser = await chromium.launch({
  channel: process.env.PLAYWRIGHT_CHANNEL || "chrome",
});

try {
  const desktop = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    locale: "zh-CN",
  });
  let page = await desktop.newPage();
  await reachRecommendation(page, 1);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(350);
  await page.screenshot({
    path: path.join(outDir, "recommend-chat-laptop-desktop.png"),
    fullPage: true,
  });
  await openQuestionnaire(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(350);
  await page.screenshot({
    path: path.join(outDir, "questionnaire-desktop.png"),
    fullPage: true,
  });
  await leavePreview(page);
  await desktop.close();

  const mobile = await browser.newContext({
    viewport: { width: 375, height: 812 },
    locale: "zh-CN",
  });
  page = await mobile.newPage();
  await reachRecommendation(page, 4);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(350);
  await page.screenshot({
    path: path.join(outDir, "recommend-chat-bag-mobile.png"),
    fullPage: true,
  });
  await openQuestionnaire(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(350);
  await page.screenshot({
    path: path.join(outDir, "questionnaire-mobile.png"),
    fullPage: true,
  });
  await leavePreview(page);
  await mobile.close();
} finally {
  await browser.close();
}

console.log(`screenshots saved to ${outDir}`);
