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

export const QUESTION_BY_ID = new Map(
  STUDY_CONFIG.questionnaire.questions.map((question) => [question.id, question])
);

export const FIRST_BLOCK_IDS = ["q01", "q02", "q03", "q04", "q05"] as const;
export const FIT_BLOCK_IDS = ["q06", "q07", "q08"] as const;
export const RISK_BLOCK_IDS = ["q09", "q10", "q11"] as const;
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
    ...TRAILING_BLOCK_IDS,
  ];
}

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
