import { describe, expect, it } from "vitest";
import {
  ALL_QUESTION_IDS,
  CONSENT_CONTENT,
  END_CONTENT,
  HISTORY_CONTENT,
  LEGACY_QUESTIONNAIRE_15,
  LEGACY_QUESTIONNAIRE_21,
  MATERIAL_VERSION,
  PERMISSION_CONTENT,
  QUESTIONNAIRE_CONTENT,
  QUESTIONNAIRE_VERSION,
  RECOMMENDATION_CONTENT,
  TASK_CONTENT,
  presentedQuestionIds,
} from "@/config/content";

describe("optimization document content", () => {
  it("keeps the new consent, exit and end copy verbatim", () => {
    expect(MATERIAL_VERSION).toBe("flow-v5");
    expect(QUESTIONNAIRE_VERSION).toBe("flow-17-v2");
    expect(CONSENT_CONTENT.title).toBe("实验知情同意书");
    expect(CONSENT_CONTENT.text).toBe(
      "您将体验一次模拟购物并完成问卷。页面展示的聊天均为虚构内容，无需提供真实聊天记录。参与完全自愿，提交前可随时退出。提交的匿名答卷仅用于本课程研究。"
    );
    expect(CONSENT_CONTENT.button).toBe("我已阅读并同意，开始实验");
    expect(CONSENT_CONTENT.exitConfirm).toBe(
      "退出后将清除本次未提交的作答"
    );
    expect(CONSENT_CONTENT.continueButton).toBe("继续作答");
    expect(CONSENT_CONTENT.confirmExitButton).toBe("确认退出");
    expect(END_CONTENT.title).toBe("感谢您完成本次实验！");
    expect(END_CONTENT.text).toBe("本次实验到此结束。");
  });

  it("keeps the shared simulated history verbatim and free of permission cues", () => {
    expect(HISTORY_CONTENT.title).toBe("模拟聊天记录");
    expect(HISTORY_CONTENT.description).toBe(
      "以下为情境中这位学生此前的聊天记录，内容均为虚构。"
    );
    expect(HISTORY_CONTENT.sections).toEqual([
      {
        heading: "较早的会话",
        messages: [
          "帮我列一个周末读书计划。",
          "请把明天的小组讨论安排整理成清单。",
        ],
      },
      {
        heading: "最近一次会话",
        messages: [
          "我每天背着电脑往返教室和图书馆，希望轻便一些。我经常做数据分析，课间不一定能充电。路上偶尔会遇到下雨。",
        ],
      },
    ]);
    expect(JSON.stringify(HISTORY_CONTENT)).not.toContain("可读取");
    expect(JSON.stringify(HISTORY_CONTENT)).not.toContain("生活费");
    expect(JSON.stringify(HISTORY_CONTENT)).not.toContain("肩膀");
    expect(HISTORY_CONTENT.button).toBe("下一步");
  });

  it("keeps permission scope separate from reminder state", () => {
    expect(PERMISSION_CONTENT.title).toBe("本账号的聊天记录访问权限");
    expect(PERMISSION_CONTENT.recent).toBe(
      "购物智能体仅获准访问最近一次聊天记录。"
    );
    expect(PERMISSION_CONTENT.all).toBe(
      "购物智能体获准访问全部聊天记录，包括更早的会话。"
    );
    expect(PERMISSION_CONTENT.button).toBe("下一步");
    expect(JSON.stringify(PERMISSION_CONTENT)).not.toContain("本次推荐");
  });

  it("keeps both task texts, preset requests and replies verbatim", () => {
    expect(TASK_CONTENT.title).toBe("本次购物任务");
    expect(TASK_CONTENT.laptop).toBe(
      "请选一台用于上课、写作业和数据分析的笔记本电脑。请综合考虑性能、重量和续航。"
    );
    expect(TASK_CONTENT.bag).toBe(
      "请选择一个能装下 14 英寸笔记本电脑、方便日常携带的电脑包。"
    );
    expect(TASK_CONTENT.button).toBe("进入购物助手");
    expect(RECOMMENDATION_CONTENT.presetMessage).toEqual({
      laptop:
        "我想买一台笔记本电脑，用于上课、写作业和数据分析。请帮我比较一下性能、重量和续航。",
      bag: "我想买一个能装下 14 英寸笔记本电脑的电脑包，平时带去教室和图书馆。请帮我选一选。",
    });
    expect(RECOMMENDATION_CONTENT.reply).toEqual({
      remind: "已为您筛选三款商品。本次筛选参考了您在此前聊天中提到的偏好。",
      plain: "已为您筛选三款商品。您可以在下方查看各款商品的详细信息。",
    });
    expect(RECOMMENDATION_CONTENT.loading).toBe("正在整理推荐…");
    expect(RECOMMENDATION_CONTENT.sendButton).toBe("发送需求");
    expect(RECOMMENDATION_CONTENT.choicePrompt).toBe(
      "请选出您最愿意购买的一款"
    );
    expect(RECOMMENDATION_CONTENT.choiceRequired).toBe("请先选择一款商品");
    expect(RECOMMENDATION_CONTENT.choiceButtonTemplate).toBe(
      "已选 {choice} 款，进入问卷"
    );
  });

  it("keeps the structured product attributes and fixed A/B/C order", () => {
    expect(RECOMMENDATION_CONTENT.products.laptop).toEqual({
      category: "笔记本电脑",
      priceSize: "14 英寸，均为 4,999 元",
      attributeLabels: ["性能", "重量", "续航"],
      items: [
        { code: "A", name: "款式 A", values: ["均衡", "1.25 千克", "11 小时"] },
        { code: "B", name: "款式 B", values: ["较高", "1.55 千克", "8 小时"] },
        { code: "C", name: "款式 C", values: ["基础", "1.10 千克", "13 小时"] },
      ],
    });
    expect(RECOMMENDATION_CONTENT.products.bag).toEqual({
      category: "电脑包",
      priceSize: "适配 14 英寸，均为 99 元",
      attributeLabels: ["重量", "面料", "内衬"],
      items: [
        { code: "A", name: "款式 A", values: ["320 克", "防泼水", "普通"] },
        { code: "B", name: "款式 B", values: ["450 克", "防泼水", "加厚"] },
        { code: "C", name: "款式 C", values: ["250 克", "普通", "普通"] },
      ],
    });
    expect(JSON.stringify(RECOMMENDATION_CONTENT.products)).not.toMatch(
      /性价比|价格偏高|价格适中|推荐排名/
    );
  });

  it("keeps all 17 current questions, types, wording and option encodings verbatim", () => {
    const questions = QUESTIONNAIRE_CONTENT.questions;
    expect(questions).toHaveLength(17);
    expect(questions.map((question) => question.id)).toEqual(ALL_QUESTION_IDS);
    expect(questions.map((question) => question.text)).toEqual([
      "我信任这份商品推荐。",
      "我愿意把这份推荐作为选购参考。",
      "利用聊天记录生成商品推荐会带来隐私风险。",
      "我的聊天内容有可能被用在我不希望的场合。",
      "推荐的商品符合我的个人偏好。",
      "推荐的商品适合我的日常使用场景。",
      "我愿意进一步考虑购买其中一款商品。",
      "推荐页是否明确说明本次筛选参考了此前的聊天记录？",
      "根据权限页，购物智能体获准访问哪些聊天记录？",
      "此次选购需要我同时考虑多项商品属性。",
      "我需要在不同商品属性之间作出取舍。",
      "我觉得这次选购任务很复杂。",
      "此前聊天中的信息与这次选购有关。",
      "选对这件商品对我很重要。",
      "我熟悉这类商品。",
      "这次购买会给我带来较大的经济负担。",
      "过去三个月，您用 AI 辅助购物的频率最接近哪一项？",
    ]);
    expect(QUESTIONNAIRE_CONTENT.scale.map((item) => item.label)).toEqual([
      "非常不同意",
      "不同意",
      "既不同意也不反对",
      "同意",
      "非常同意",
    ]);
    expect(QUESTIONNAIRE_CONTENT.instruction).toBe(
      "请代入刚才的购物情境，根据您的感受作答。评分题从 1 到 5 依次表示非常不同意、不同意、既不同意也不反对、同意、非常同意。"
    );
    expect(QUESTIONNAIRE_CONTENT.submitButton).toBe("提交问卷");
    expect(questions.filter((question) => question.type === "single").map((q) => q.id)).toEqual([
      "q12",
      "q13",
      "q21",
    ]);
    const q12 = questions.find((question) => question.id === "q12");
    const q13 = questions.find((question) => question.id === "q13");
    const q21 = questions.find((question) => question.id === "q21");
    expect(q12?.type === "single" ? q12.options : []).toEqual([
      { value: 1, label: "是" },
      { value: 0, label: "否" },
      { value: 9, label: "记不清" },
    ]);
    expect(q13?.type === "single" ? q13.options : []).toEqual([
      { value: 1, label: "仅最近一次会话" },
      { value: 2, label: "全部历史会话" },
      { value: 9, label: "记不清" },
    ]);
    expect(q21?.type === "single" ? q21.options : []).toEqual([
      { value: 1, label: "从未" },
      { value: 2, label: "不到每月一次" },
      { value: 3, label: "每月一至三次" },
      { value: 4, label: "每周一至三次" },
      { value: 5, label: "每周四次及以上" },
    ]);
  });

  it("randomizes only the fit/risk block order while preserving fixed IDs", () => {
    expect(presentedQuestionIds("FR")).toEqual([
      "q01", "q02", "q05", "q06", "q03", "q04", "q07",
      "q12", "q13", "q14", "q15", "q16", "q17", "q18", "q19", "q20", "q21",
    ]);
    expect(presentedQuestionIds("RF")).toEqual([
      "q01", "q02", "q03", "q04", "q05", "q06", "q07",
      "q12", "q13", "q14", "q15", "q16", "q17", "q18", "q19", "q20", "q21",
    ]);
  });

  it("keeps the old 21-question wording only for historical records", () => {
    expect(LEGACY_QUESTIONNAIRE_21).toHaveLength(21);
    expect(LEGACY_QUESTIONNAIRE_21[7].text).toBe(
      "这些商品适合我的日常使用场景。"
    );
    expect(LEGACY_QUESTIONNAIRE_21[20].text).toBe(
      "过去三个月，您用 AI 辅助购物的频率最接近哪一项？"
    );
  });

  it("retains the legacy 15-question wording only for explaining old records", () => {
    expect(LEGACY_QUESTIONNAIRE_15).toHaveLength(15);
    expect(LEGACY_QUESTIONNAIRE_15[0].text).toBe(
      "1. 我相信本次 AI 给出的商品推荐是可靠的"
    );
    expect(LEGACY_QUESTIONNAIRE_15[14].text).toBe(
      "15. 你平时使用 AI 助手的频率很高"
    );
  });
});
