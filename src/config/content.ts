import rawConfig from "./study-config.json";

export type ScopeKey = "recent" | "all";
export type GoodsKey = "laptop" | "bag";
export type BlockOrder = "FR" | "RF";
export type ChoiceCode = "A" | "B" | "C";
export type StudyMode = "demo" | "test" | "pilot" | "formal" | "legacy";

export type GroupAssignment = {
  id: `G${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8}`;
  remind: 0 | 1;
  scope: ScopeKey;
  goods: GoodsKey;
};

export type ScaleQuestion = {
  id: string;
  type: "scale";
  text: string;
};

export type SingleChoiceQuestion = {
  id: string;
  type: "single";
  text: string;
  options: Array<{ value: number; label: string }>;
};

export type QuestionnaireQuestion = ScaleQuestion | SingleChoiceQuestion;

export type StudyConfig = {
  materialsVersion: string;
  questionnaireVersion: string;
  groups: Record<"1" | "2" | "3" | "4" | "5" | "6" | "7" | "8", GroupAssignment>;
  consent: {
    title: string;
    text: string;
    button: string;
    exitConfirm: string;
    continueButton: string;
    confirmExitButton: string;
  };
  history: {
    title: string;
    description: string;
    sections: Array<{ heading: string; messages: string[] }>;
    button: string;
  };
  permission: {
    title: string;
    recent: string;
    all: string;
    button: string;
  };
  task: {
    title: string;
    laptop: string;
    bag: string;
    button: string;
  };
  recommendation: {
    presetMessage: Record<GoodsKey, string>;
    reply: { remind: string; plain: string };
    loading: string;
    sendButton: string;
    choicePrompt: string;
    choiceRequired: string;
    choiceButtonTemplate: string;
    products: Record<
      GoodsKey,
      {
        category: string;
        priceSize: string;
        attributeLabels: string[];
        items: Array<{ code: ChoiceCode; name: string; values: string[] }>;
      }
    >;
  };
  questionnaire: {
    instruction: string;
    scale: Array<{ value: 1 | 2 | 3 | 4 | 5; label: string }>;
    questions: QuestionnaireQuestion[];
    submitButton: string;
  };
  end: { title: string; text: string };
  exit: { title: string; text: string };
};

export const STUDY_CONFIG = rawConfig as StudyConfig;

export const MATERIAL_VERSION = STUDY_CONFIG.materialsVersion;
export const QUESTIONNAIRE_VERSION = STUDY_CONFIG.questionnaireVersion;

export const GROUP_MAP = STUDY_CONFIG.groups;
export const GROUP_IDS = [1, 2, 3, 4, 5, 6, 7, 8] as const;
export type GroupId = (typeof GROUP_IDS)[number];

export const PUBLIC_PAGES = {
  consent: "/start",
  history: "/records",
  permission: "/permission",
  task: "/task",
  recommendation: "/recommend",
  questionnaire: "/questionnaire",
  done: "/done",
  exited: "/exited",
} as const;

export type PublicStep = keyof typeof PUBLIC_PAGES;

export const CONSENT_CONTENT = STUDY_CONFIG.consent;
export const HISTORY_CONTENT = STUDY_CONFIG.history;
export const PERMISSION_CONTENT = {
  title: STUDY_CONFIG.permission.title,
  recent: STUDY_CONFIG.permission.recent,
  all: STUDY_CONFIG.permission.all,
  button: STUDY_CONFIG.permission.button,
} as const;
export const TASK_CONTENT = {
  title: STUDY_CONFIG.task.title,
  laptop: STUDY_CONFIG.task.laptop,
  bag: STUDY_CONFIG.task.bag,
  button: STUDY_CONFIG.task.button,
} as const;
export const RECOMMENDATION_CONTENT = STUDY_CONFIG.recommendation;
export const QUESTIONNAIRE_CONTENT = STUDY_CONFIG.questionnaire;
export const END_CONTENT = STUDY_CONFIG.end;
export const EXIT_CONTENT = STUDY_CONFIG.exit;

export const ALL_QUESTION_IDS = STUDY_CONFIG.questionnaire.questions.map(
  (question) => question.id
) as Array<`q${string}`>;

export const RAW_EXPORT_QUESTION_IDS = [
  "q01",
  "q02",
  "q03",
  "q04",
  "q05",
  "q06",
  "q07",
  "q08",
  "q09",
  "q10",
  "q11",
  "q12",
  "q13",
  "q14",
  "q15",
  "q16",
  "q17",
  "q18",
  "q19",
  "q20",
  "q21",
] as const;

export const QUESTION_BY_ID = new Map(
  STUDY_CONFIG.questionnaire.questions.map((question) => [question.id, question])
);

export const FIRST_BLOCK_IDS = ["q01", "q02"] as const;
export const FIT_BLOCK_IDS = ["q05", "q06"] as const;
export const RISK_BLOCK_IDS = ["q03", "q04"] as const;
export const PURCHASE_BLOCK_IDS = ["q07"] as const;
export const TRAILING_BLOCK_IDS = [
  "q12",
  "q13",
  "q14",
  "q15",
  "q16",
  "q17",
  "q18",
  "q19",
  "q20",
  "q21",
] as const;

export function presentedQuestionIds(blockOrder: BlockOrder): string[] {
  return [
    ...FIRST_BLOCK_IDS,
    ...(blockOrder === "FR"
      ? [...FIT_BLOCK_IDS, ...RISK_BLOCK_IDS]
      : [...RISK_BLOCK_IDS, ...FIT_BLOCK_IDS]),
    ...PURCHASE_BLOCK_IDS,
    ...TRAILING_BLOCK_IDS,
  ];
}

export const LEGACY_QUESTIONNAIRE_21: QuestionnaireQuestion[] = [
  { id: "q01", type: "scale", text: "我信任这份推荐。" },
  { id: "q02", type: "scale", text: "我认为这份推荐是可靠的。" },
  { id: "q03", type: "scale", text: "我认为这份推荐是可信的。" },
  { id: "q04", type: "scale", text: "我愿意把这份推荐作为选购依据。" },
  { id: "q05", type: "scale", text: "我愿意进一步考虑购买其中一款商品。" },
  { id: "q06", type: "scale", text: "这份推荐符合我的日常使用需求。" },
  { id: "q07", type: "scale", text: "推荐的商品与我的个人偏好相符。" },
  { id: "q08", type: "scale", text: "这些商品适合我的日常使用场景。" },
  { id: "q09", type: "scale", text: "使用聊天记录做推荐可能带来意想不到的隐私问题。" },
  { id: "q10", type: "scale", text: "我认为这种使用聊天记录的方式存在隐私风险。" },
  { id: "q11", type: "scale", text: "我的聊天内容可能被用在我不愿接受的场合。" },
  {
    id: "q12",
    type: "single",
    text: "推荐页是否明确说明本次筛选参考了此前的聊天记录？",
    options: [
      { value: 1, label: "是" },
      { value: 0, label: "否" },
      { value: 9, label: "记不清" },
    ],
  },
  {
    id: "q13",
    type: "single",
    text: "根据权限页，购物智能体获准访问哪些聊天记录？",
    options: [
      { value: 1, label: "仅最近一次会话" },
      { value: 2, label: "全部历史会话" },
      { value: 9, label: "记不清" },
    ],
  },
  { id: "q14", type: "scale", text: "此次选购需要我同时考虑多项商品属性。" },
  { id: "q15", type: "scale", text: "我需要在不同商品属性之间作出取舍。" },
  { id: "q16", type: "scale", text: "我觉得这次选购任务很复杂。" },
  { id: "q17", type: "scale", text: "此前聊天中的信息与这次选购有关。" },
  { id: "q18", type: "scale", text: "选对这件商品对我很重要。" },
  { id: "q19", type: "scale", text: "我熟悉这类商品。" },
  { id: "q20", type: "scale", text: "这次购买会给我带来较大的经济负担。" },
  {
    id: "q21",
    type: "single",
    text: "过去三个月，您用 AI 辅助购物的频率最接近哪一项？",
    options: [
      { value: 1, label: "从未" },
      { value: 2, label: "不到每月一次" },
      { value: 3, label: "每月一至三次" },
      { value: 4, label: "每周一至三次" },
      { value: 5, label: "每周四次及以上" },
    ],
  },
];

export const LEGACY_QUESTIONNAIRE_21_IDS = LEGACY_QUESTIONNAIRE_21.map(
  (question) => question.id
) as Array<`q${string}`>;

export const LEGACY_QUESTIONNAIRE_15 = [
  { id: "q01", text: "1. 我相信本次 AI 给出的商品推荐是可靠的" },
  { id: "q02", text: "2. 我认为本次 AI 推荐没有误导我" },
  { id: "q03", text: "3. 我会考虑购买本次 AI 推荐的商品" },
  { id: "q04", text: "4. 如果现实里有需求，我大概率会采纳这次的推荐" },
  { id: "q05", text: "5. 本次推荐充分考虑了我的使用需求" },
  { id: "q06", text: "6. AI 调取聊天历史做推荐，会带来隐私泄露风险" },
  { id: "q07", text: "7. 使用我的聊天历史来推荐商品，让我感到不安" },
  { id: "q08", text: "8.智能体推荐提示了参考你之前的聊天习惯" },
  { id: "q09", text: "9. 根据权限页面说明，系统能读取全部历史" },
  { id: "q10", text: "10. 刚刚看到的商品信息很复杂，需要对比很多参数" },
  { id: "q11", text: "11. 刚才的模拟聊天记录，和这次选购商品的任务是相关的" },
  { id: "q12", text: "12. 参考聊天记录，对我挑选这个商品有帮助" },
  { id: "q13", text: "13. 这次购买该商品对我个人的很重要" },
  { id: "q14", text: "14. 你对笔记本电脑 / 电脑包很熟悉" },
  { id: "q15", text: "15. 你平时使用 AI 助手的频率很高" },
] as const;

export const LEGACY_QUESTION_IDS = LEGACY_QUESTIONNAIRE_15.map(
  (question) => question.id
) as Array<`q${string}`>;
