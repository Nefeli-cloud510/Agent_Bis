import fs from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";

const BASE = process.env.DEMO_BASE_URL ?? "http://127.0.0.1:8866/";
const SHOT_DIR = path.resolve(process.env.DEMO_VERIFY_OUT_DIR ?? "work");
fs.mkdirSync(SHOT_DIR, { recursive: true });

const results = [];
const pageErrors = [];

const GROUPS = [
  { id: 1, remind: 1, scope: "recent", goods: "laptop" },
  { id: 2, remind: 1, scope: "recent", goods: "bag" },
  { id: 3, remind: 1, scope: "all", goods: "laptop" },
  { id: 4, remind: 1, scope: "all", goods: "bag" },
  { id: 5, remind: 0, scope: "recent", goods: "laptop" },
  { id: 6, remind: 0, scope: "recent", goods: "bag" },
  { id: 7, remind: 0, scope: "all", goods: "laptop" },
  { id: 8, remind: 0, scope: "all", goods: "bag" }
];

const TEXT = {
  consent:
    "您将体验一次模拟购物并完成问卷。页面展示的聊天均为虚构内容，无需提供真实聊天记录。参与完全自愿，提交前可随时退出。提交的匿名答卷仅用于本课程研究。",
  permissionRecent: "购物智能体仅获准访问最近一次聊天记录。",
  permissionAll: "购物智能体获准访问全部聊天记录，包括更早的会话。",
  taskLaptop:
    "请选一台用于上课、写作业和数据分析的笔记本电脑。请综合考虑性能、重量和续航。",
  taskBag: "请选择一个能装下 14 英寸笔记本电脑、方便日常携带的电脑包。",
  presetLaptop:
    "我想买一台笔记本电脑，用于上课、写作业和数据分析。请帮我比较一下性能、重量和续航。",
  presetBag:
    "我想买一个能装下 14 英寸笔记本电脑的电脑包，平时带去教室和图书馆。请帮我选一选。",
  replyRemind: "已为您筛选三款商品。本次筛选参考了您在此前聊天中提到的偏好。",
  replyPlain: "已为您筛选三款商品。您可以在下方查看各款商品的详细信息。",
  laptopPrice: "14 英寸，均为 4,999 元",
  bagPrice: "适配 14 英寸，均为 99 元"
};

function record(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` :: ${detail}` : ""}`);
}

async function expectText(page, selector, expected, name) {
  await page
    .waitForFunction(
      ({ selector, expected }) => {
        const element = document.querySelector(selector);
        return Boolean(element && (element.textContent ?? "").includes(expected));
      },
      { selector, expected },
      { timeout: 5000 }
    )
    .catch(() => undefined);
  const locator = page.locator(selector).first();
  await locator.waitFor({ state: "visible", timeout: 5000 });
  const actual = (await locator.textContent()) ?? "";
  record(name, actual.includes(expected), `selector=${selector} expected=${expected}`);
}

async function expectNoOverflow(page, name) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth
  }));
  record(
    name,
    metrics.scrollWidth <= metrics.innerWidth + 1,
    `scrollWidth=${metrics.scrollWidth} innerWidth=${metrics.innerWidth}`
  );
}

async function resetAndChoose(page, groupId) {
  await page.goto(`${BASE}#/select`, { waitUntil: "networkidle" });
  await page.evaluate(() => window.sessionStorage.clear());
  await page.reload({ waitUntil: "networkidle" });
  await page.locator(`.group-card[data-group="${groupId}"]`).click();
  await page.waitForURL(/#\/start/);
}

async function moveToPermission(page, group) {
  await expectText(page, "#main", "实验知情同意书", `G${group.id} consent title`);
  await expectText(page, "#main .agent-text", TEXT.consent, `G${group.id} consent copy`);
  await page.locator("#consent-button").click();
  await page.waitForURL(/#\/history/);
  await expectText(page, "#main", "模拟聊天记录", `G${group.id} history title`);
  const historyText = await page.locator("#main").innerText();
  record(
    `G${group.id} history has no permission or extra cues`,
    !historyText.includes("可读取") &&
      !historyText.includes("生活费") &&
      !historyText.includes("肩膀") &&
      historyText.includes("较早的会话") &&
      historyText.includes("最近一次会话")
  );
  await page.locator("#history-button").click();
  await page.waitForURL(/#\/permission/);
  await expectText(
    page,
    ".permission-panel",
    group.scope === "recent" ? TEXT.permissionRecent : TEXT.permissionAll,
    `G${group.id} permission scope=${group.scope}`
  );
  record(
    `G${group.id} permission is notice-only`,
    (await page.locator(".permission-panel input, .permission-panel select").count()) === 0
  );
}

async function checkQuestionnaire(page) {
  await page.waitForURL(/#\/questionnaire/);
  const fieldsets = page.locator("#questionnaire-list .question-fieldset");
  await fieldsets.first().waitFor({ state: "visible" });
  record("questionnaire has 21 fieldsets", (await fieldsets.count()) === 21);
  await expectText(page, "#answered-count", "已答 0 / 21", "questionnaire starts unanswered");
  record(
    "questionnaire hides fixed IDs",
    !/Q0[1-9]|Q1[0-9]|Q2[01]/.test(await page.locator("#questionnaire-list").innerText())
  );
  const displayed = await fieldsets.evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute("data-question"))
  );
  const firstFive = ["q01", "q02", "q03", "q04", "q05"];
  const trailing = [
    "q12", "q13", "q14", "q15", "q16", "q17",
    "q18", "q19", "q20", "q21"
  ];
  const middle = displayed.slice(5, 11);
  const isFR = middle.join(",") === "q06,q07,q08,q09,q10,q11";
  const isRF = middle.join(",") === "q09,q10,q11,q06,q07,q08";
  record(
    "questionnaire order is Q01-05, FR/RF block, Q12-21",
    displayed.slice(0, 5).join(",") === firstFive.join(",") &&
      (isFR || isRF) &&
      displayed.slice(11).join(",") === trailing.join(","),
    `order=${isFR ? "FR" : isRF ? "RF" : displayed.join(",")}`
  );
  record("questionnaire has 18 scale rows", (await page.locator("#questionnaire-list .scale-row").count()) === 18);
  record("questionnaire has 3 single-choice blocks", (await page.locator("#questionnaire-list .choice-list").count()) === 3);
  record("questionnaire has 90 scale options", (await page.locator("#questionnaire-list .scale-option").count()) === 90);

  const q12Options = await page.locator('[data-question="q12"] .choice-option').allTextContents();
  const q13Options = await page.locator('[data-question="q13"] .choice-option').allTextContents();
  const q21Options = await page.locator('[data-question="q21"] .choice-option').allTextContents();
  record(
    "Q12/Q13/Q21 option wording",
    q12Options.map((text) => text.trim()).join("/") === "是/否/记不清" &&
      q13Options.map((text) => text.trim()).join("/") === "仅最近一次会话/全部历史会话/记不清" &&
      q21Options.map((text) => text.trim()).join("/") === "从未/不到每月一次/每月一至三次/每周一至三次/每周四次及以上"
  );

  await page.locator("#submit-questionnaire").click();
  record(
    "missing answer is located without clearing answers",
    (await page.locator(".form-error").textContent())?.includes("请完成第 1 题") === true &&
      (await page.locator('[data-question="q01"]').getAttribute("class"))?.includes("has-error") === true
  );

  const values = {
    q01: "4", q02: "4", q03: "4", q04: "4", q05: "4",
    q06: "1", q07: "2", q08: "3",
    q09: "5", q10: "4", q11: "3",
    q12: "0", q13: "9",
    q14: "4", q15: "4", q16: "2", q17: "4", q18: "4", q19: "4", q20: "2", q21: "5"
  };
  for (const [questionId, value] of Object.entries(values)) {
    await page.locator(`label[for="${questionId}-${value}"]`).click();
  }
  await expectText(page, "#answered-count", "已答 21 / 21", "all 21 answers counted including 0 and 9");

  await page.reload({ waitUntil: "networkidle" });
  await expectText(page, "#answered-count", "已答 21 / 21", "answers survive refresh");
  record(
    "Q12=0, Q13=9 and scale answers restored",
    (await page.locator("#q12-0").isChecked()) &&
      (await page.locator("#q13-9").isChecked()) &&
      (await page.locator("#q06-1").isChecked()) &&
      (await page.locator("#q09-5").isChecked())
  );

  await page.goBack();
  await page.waitForURL(/#\/recommendation/);
  await expectText(page, "#to-questionnaire", "已选 C 款，进入问卷", "product choice restored after back navigation");
  await page.locator("#to-questionnaire").click();
  await page.waitForURL(/#\/questionnaire/);
  await expectText(page, "#answered-count", "已答 21 / 21", "answers preserved after re-entering questionnaire");
  await page.locator("#submit-questionnaire").click();
  await page.waitForURL(/#\/done/);
  await expectText(page, "#main", "感谢您完成本次实验！", "simulated done page");
  record(
    "static demo labels done page as non-research",
    (await page.locator(".demo-note").textContent())?.includes("不产生任何研究记录") === true
  );
  await page.screenshot({ path: path.join(SHOT_DIR, "demo-v4-done.png"), fullPage: true });
}

async function main() {
  const browser = await chromium.launch({ channel: "chrome", headless: true });

  try {
    const desktop = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    desktop.on("pageerror", (error) => pageErrors.push(error.message));
    await desktop.goto(`${BASE}#/select`, { waitUntil: "networkidle" });
    record("neutral desktop title", (await desktop.title()) === "购物体验研究");
    record("eight group cards", (await desktop.locator(".group-card").count()) === 8);
    await desktop.screenshot({ path: path.join(SHOT_DIR, "demo-v4-select.png"), fullPage: true });

    for (const group of GROUPS) {
      await resetAndChoose(desktop, group.id);
      await moveToPermission(desktop, group);

      if ([1, 3, 5, 7].includes(group.id)) {
        await desktop.screenshot({
          path: path.join(SHOT_DIR, `demo-v4-G${group.id}-permission.png`),
          fullPage: true
        });
      }
      await desktop.locator("#permission-button").click();
      await desktop.waitForURL(/#\/task/);
      await expectText(
        desktop,
        "#main .agent-text",
        group.goods === "laptop" ? TEXT.taskLaptop : TEXT.taskBag,
        `G${group.id} task goods=${group.goods}`
      );
      await expectText(desktop, "#task-button", "进入购物助手", `G${group.id} task button`);
      await desktop.locator("#task-button").click();
      await desktop.waitForURL(/#\/recommendation/);

      await expectText(
        desktop,
        "#task-message",
        group.goods === "laptop" ? TEXT.presetLaptop : TEXT.presetBag,
        `G${group.id} preset message`
      );
      record(
        `G${group.id} recommendation has no free input`,
        (await desktop.locator("main input[type=text], main textarea").count()) === 0
      );
      await desktop.locator("#send-task").click();
      await expectText(desktop, ".chat-typing", "正在整理推荐…", `G${group.id} loading state`);
      await desktop.locator("#assistant-reply").waitFor({ state: "visible", timeout: 5000 });
      await expectText(
        desktop,
        ".assistant-reply-text",
        group.remind === 1 ? TEXT.replyRemind : TEXT.replyPlain,
        `G${group.id} reminder reply`
      );
      if (group.remind === 0) {
        const reply = (await desktop.locator(".assistant-reply-text").textContent()) ?? "";
        record(
          `G${group.id} plain reply does not mention chat or preference`,
          !reply.includes("聊天") && !reply.includes("偏好")
        );
      }

      await expectText(
        desktop,
        ".product-context",
        group.goods === "laptop" ? TEXT.laptopPrice : TEXT.bagPrice,
        `G${group.id} category and price-size row`
      );
      const cards = desktop.locator(".product-card");
      record(`G${group.id} has three fixed product cards`, (await cards.count()) === 3);
      const names = await desktop.locator(".product-card-head strong").allTextContents();
      record(`G${group.id} product order A/B/C`, names.join(",") === "款式 A,款式 B,款式 C");
      record(`G${group.id} has 9 structured attributes`, (await desktop.locator(".product-attr-row").count()) === 9);
      const productText = await desktop.locator(".chat-product-grid").innerText();
      if (group.goods === "laptop") {
        record(
          `G${group.id} laptop attributes match`,
          productText.includes("性能") && productText.includes("重量") && productText.includes("续航") &&
            productText.includes("均衡") && productText.includes("1.25 千克") && productText.includes("11 小时")
        );
      } else {
        record(
          `G${group.id} bag attributes match`,
          productText.includes("重量") && productText.includes("面料") && productText.includes("内衬") &&
            productText.includes("320 克") && productText.includes("防泼水") && productText.includes("加厚")
        );
      }
      record(
        `G${group.id} has no evaluative copy`,
        !/性价比|价格偏高|推荐排名|推荐理由/.test(productText)
      );

      record(
        `G${group.id} requires product choice`,
        (await desktop.locator("#to-questionnaire").isDisabled()) &&
          (await desktop.locator("#to-questionnaire").textContent())?.includes("请先选择一款商品") === true
      );
      await desktop.locator('.product-card[data-choice="B"]').click();
      await expectText(desktop, "#to-questionnaire", "已选 B 款，进入问卷", `G${group.id} selected B label`);
      await desktop.locator('.product-card[data-choice="C"]').click();
      await expectText(desktop, "#to-questionnaire", "已选 C 款，进入问卷", `G${group.id} final choice C label`);
      record(
        `G${group.id} final selection is last choice only`,
        (await desktop.locator(".selectable-product.selected").count()) === 1 &&
          (await desktop.locator('.product-card[data-choice="C"]').getAttribute("class"))?.includes("selected") === true
      );
      if ([1, 3, 5, 7].includes(group.id)) {
        await desktop.screenshot({
          path: path.join(SHOT_DIR, `demo-v4-G${group.id}-recommend.png`),
          fullPage: true
        });
      }

      if (group.id === 1) {
        await desktop.locator("#to-questionnaire").click();
        await checkQuestionnaire(desktop);
      }
    }

    await desktop.evaluate(() => window.sessionStorage.clear());
    await desktop.goto(`${BASE}#/questionnaire`, { waitUntil: "networkidle" });
    await desktop.waitForURL(/#\/select/);
    await desktop.locator(".group-card").first().waitFor({ state: "visible" });
    record("direct questionnaire URL without session redirects to select", true, desktop.url());
    await desktop.goto(`${BASE}#/done`, { waitUntil: "networkidle" });
    await desktop.waitForURL(/#\/select/);
    await desktop.locator(".group-card").first().waitFor({ state: "visible" });
    record("direct done URL without simulated submission redirects to select", true, desktop.url());

    await resetAndChoose(desktop, 7);
    await desktop.locator("#consent-button").click();
    await desktop.waitForURL(/#\/history/);
    await desktop.locator("#history-button").click();
    await desktop.waitForURL(/#\/permission/);
    await desktop.locator("#exit-button").click();
    await desktop.locator("#continue-study").waitFor({ state: "visible" });
    await desktop.locator("#continue-study").click();
    record("continue button keeps participant in experiment", desktop.url().includes("#/permission"));
    await desktop.locator("#exit-button").click();
    await desktop.locator("#confirm-exit").click();
    await desktop.waitForURL(/#\/exited/);
    const storageAfterExit = await desktop.evaluate(() => window.sessionStorage.length);
    record("confirmed exit clears session state", storageAfterExit === 0, `keys=${storageAfterExit}`);

    await resetAndChoose(desktop, 7);
    await desktop.locator("#consent-button").click();
    await desktop.waitForURL(/#\/history/);
    await desktop.locator("#history-button").click();
    await desktop.waitForURL(/#\/permission/);
    await expectText(desktop, ".permission-panel", TEXT.permissionAll, "G7 initial all-scope permission");
    await desktop.reload({ waitUntil: "networkidle" });
    await expectText(desktop, ".permission-panel", TEXT.permissionAll, "G7 all-scope permission survives refresh");
    await desktop.locator("#permission-button").click();
    await desktop.locator("#task-button").click();
    await desktop.waitForURL(/#\/recommendation/);
    await desktop.locator("#send-task").click();
    await desktop.locator("#assistant-reply").waitFor({ state: "visible", timeout: 5000 });
    await desktop.locator('.product-card[data-choice="B"]').click();
    await desktop.reload({ waitUntil: "networkidle" });
    await expectText(desktop, "#to-questionnaire", "已选 B 款，进入问卷", "product choice survives refresh");

    await resetAndChoose(desktop, 2);
    await desktop.goto(`${BASE}#/questionnaire`, { waitUntil: "networkidle" });
    await desktop.waitForURL(/#\/start/);
    record("in-progress session cannot skip to questionnaire", true, desktop.url());

    const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true });
    mobile.on("pageerror", (error) => pageErrors.push(error.message));
    await resetAndChoose(mobile, 4);
    await expectNoOverflow(mobile, "mobile consent no horizontal overflow");
    await mobile.locator("#consent-button").click();
    await expectNoOverflow(mobile, "mobile history no horizontal overflow");
    await mobile.locator("#history-button").click();
    await expectNoOverflow(mobile, "mobile permission no horizontal overflow");
    await mobile.locator("#permission-button").click();
    await expectNoOverflow(mobile, "mobile task no horizontal overflow");
    await mobile.locator("#task-button").click();
    await mobile.locator("#send-task").click();
    await mobile.locator("#assistant-reply").waitFor({ state: "visible", timeout: 5000 });
    await expectNoOverflow(mobile, "mobile recommendation no horizontal overflow");
    const mobileColumns = await mobile.locator(".chat-product-grid").evaluate((node) =>
      getComputedStyle(node).gridTemplateColumns.split(" ").length
    );
    record("mobile product cards are single column", mobileColumns === 1, `columns=${mobileColumns}`);
    await mobile.screenshot({ path: path.join(SHOT_DIR, "demo-v4-mobile-recommendation.png"), fullPage: true });
    await mobile.locator('.product-card[data-choice="A"]').click();
    await mobile.locator("#to-questionnaire").click();
    await expectNoOverflow(mobile, "mobile questionnaire no horizontal overflow");
    const q13 = mobile.locator('[data-question="q13"] .choice-option');
    await mobile.locator('[data-question="q13"]').scrollIntoViewIfNeeded();
    const optionMetrics = await q13.evaluateAll((nodes) =>
      nodes.map((node) => {
        const rect = node.getBoundingClientRect();
        return { top: rect.top, width: rect.width, height: rect.height };
      })
    );
    record(
      "mobile long choices are stacked and clickable",
      optionMetrics.length === 3 &&
        optionMetrics[1].top > optionMetrics[0].top &&
        optionMetrics[2].top > optionMetrics[1].top &&
        optionMetrics.every((item) => item.width <= 378 && item.height >= 44),
      JSON.stringify(optionMetrics)
    );
    await mobile.screenshot({ path: path.join(SHOT_DIR, "demo-v4-mobile-questionnaire.png"), fullPage: true });
    await mobile.close();
  } finally {
    await browser.close();
  }

  record("no browser page errors", pageErrors.length === 0, pageErrors.join(" | "));
  const failed = results.filter((result) => !result.ok);
  const summary = {
    base: BASE,
    total: results.length,
    passed: results.length - failed.length,
    failed: failed.length,
    results,
    pageErrors
  };
  fs.writeFileSync(
    path.join(SHOT_DIR, "demo-v4-verification.json"),
    JSON.stringify(summary, null, 2),
    "utf8"
  );
  console.log(`TOTAL ${results.length}, PASSED ${summary.passed}, FAILED ${failed.length}`);
  if (failed.length) {
    console.log(failed.map((item) => `${item.name} :: ${item.detail}`).join("\n"));
    process.exit(1);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
