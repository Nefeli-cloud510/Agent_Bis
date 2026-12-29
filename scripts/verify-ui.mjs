import { chromium, expect, request } from "@playwright/test";

const baseURL = process.env.VERIFY_BASE_URL ?? "http://127.0.0.1:3000";
const adminUsername = process.env.ADMIN_USERNAME ?? "admin";
const adminPassword = process.env.ADMIN_PASSWORD ?? "LocalDevAdmin!2026";
const forbidden = [
  "控制变量",
  "操纵变量",
  "操纵检查",
  "因变量",
  "中介变量",
  "实验组",
  "对照组",
];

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

async function assertNoResearchTerms(page, label) {
  const text = await page.locator("body").innerText();
  for (const term of forbidden) {
    if (text.includes(term)) {
      throw new Error(`${label} 页面出现了研究术语: ${term}`);
    }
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
  await assertNoResearchTerms(page, "历史记录");
  await page.getByRole("button", { name: "下一步", exact: true }).click();
  await expect(page).toHaveURL(/\/permission$/);
  await assertNoResearchTerms(page, "权限告知");
  await page.getByRole("button", { name: "下一步", exact: true }).click();
  await expect(page).toHaveURL(/\/task$/);
  await assertNoResearchTerms(page, "购买任务");
  await page.getByRole("button", { name: "进入购物助手", exact: true }).click();
  await expect(page).toHaveURL(/\/recommend$/);
  await page.getByRole("button", { name: "发送需求", exact: true }).click();
  await expect(page.locator(".assistant-reply-text")).toBeVisible();
  await expect(page.locator(".product-card")).toHaveCount(3);
  await assertNoResearchTerms(page, "推荐对话");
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
  await page.goto(`${baseURL}/test?group=1`);
  await assertNoResearchTerms(page, "知情同意");
  await reachRecommendation(page, 1);

  const desktopCards = await page.locator(".product-card").evaluateAll((nodes) =>
    nodes.map((node) => {
      const rect = node.getBoundingClientRect();
      return { left: Math.round(rect.left), top: Math.round(rect.top) };
    })
  );
  if (new Set(desktopCards.map((card) => card.left)).size !== 3) {
    throw new Error("桌面端三张商品卡未并排");
  }
  if (
    desktopCards[0].top !== desktopCards[1].top ||
    desktopCards[0].top !== desktopCards[2].top
  ) {
    throw new Error("桌面端三张商品卡不在同一行");
  }
  await page.locator("label.selectable-product").filter({ hasText: "款式 C" }).click();
  await page.getByRole("button", { name: "已选 C 款，进入问卷", exact: true }).click();
  await expect(page).toHaveURL(/\/questionnaire$/);
  await expect(page.locator("[data-question]")).toHaveCount(17);
  await expect(page.getByText("已答 0 / 17", { exact: true })).toBeVisible();
  await assertNoResearchTerms(page, "问卷");
  await leavePreview(page);
  await desktop.close();

  const mobile = await browser.newContext({
    viewport: { width: 375, height: 812 },
    locale: "zh-CN",
  });
  page = await mobile.newPage();
  await reachRecommendation(page, 4);
  const mobileCards = await page.locator(".product-card").evaluateAll((nodes) =>
    nodes.map((node) => {
      const rect = node.getBoundingClientRect();
      return { left: Math.round(rect.left), right: Math.round(rect.right) };
    })
  );
  if (new Set(mobileCards.map((card) => card.left)).size !== 1) {
    throw new Error("手机端商品卡未单列");
  }
  if (mobileCards.some((card) => card.left < 0 || card.right > 375)) {
    throw new Error("手机端商品卡超出视口");
  }
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth
  );
  if (overflow > 1) {
    throw new Error(`手机端推荐页横向溢出 ${overflow}px`);
  }
  await page.locator("label.selectable-product").filter({ hasText: "款式 C" }).click();
  await page.getByRole("button", { name: "已选 C 款，进入问卷", exact: true }).click();
  await expect(page).toHaveURL(/\/questionnaire$/);
  await expect(page.locator("[data-question]")).toHaveCount(17);
  await assertNoResearchTerms(page, "手机问卷");
  const mobileOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth
  );
  if (mobileOverflow > 1) {
    throw new Error(`手机端问卷横向溢出 ${mobileOverflow}px`);
  }
  await leavePreview(page);
  await mobile.close();
} finally {
  await browser.close();
}

console.log("ui verification passed");
