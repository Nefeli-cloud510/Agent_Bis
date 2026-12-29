import {
  GROUP_IDS,
  GROUP_MAP,
  LEGACY_QUESTIONNAIRE_15,
  LEGACY_QUESTIONNAIRE_21,
  MATERIAL_VERSION,
  QUESTIONNAIRE_CONTENT,
  QUESTIONNAIRE_VERSION,
  RAW_EXPORT_QUESTION_IDS,
  type GoodsKey,
  type QuestionnaireQuestion,
  type ScopeKey,
  type StudyMode,
} from "@/config/content";
import { getPool } from "./db";
import { getGroupAssignment } from "./group";
import { computeQuestionStats } from "./stats";

export type AdminFilters = {
  mode?: StudyMode;
  collection_phase?: string;
  material_version?: string;
  group_id?: number;
  remind?: number;
  scope?: ScopeKey;
  goods?: GoodsKey;
};

export type SubmissionDetail = {
  id: string;
  participant_id: string;
  session_id: string;
  mode: StudyMode;
  group_id: number;
  remind: number;
  scope: number;
  goods: number;
  choice: string | null;
  block_order: string | null;
  permission_page_shown: boolean;
  material_version: string;
  questionnaire_version: string;
  collection_phase: "dev" | "pilot" | "formal";
  status: string;
  started_at: string | Date | null;
  submitted_at: string | Date | null;
  duration_s: number | null;
  total_active_ms: number;
  consent_active_ms: number | null;
  history_active_ms: number | null;
  permission_active_ms: number | null;
  task_active_ms: number | null;
  recommendation_active_ms: number | null;
  questionnaire_active_ms: number | null;
  page_visits: Array<Record<string, unknown>>;
  quality_flags: string[];
  [key: string]: unknown;
};

export const RAW_EXPORT_COLUMNS = [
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
  ...RAW_EXPORT_QUESTION_IDS,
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
  "quality_flags",
] as const;

export const RAW_EXPORT_DB_COLUMNS = [
  "participant_id",
  "mode",
  "material_version",
  "questionnaire_version",
  "group_id",
  "remind",
  "scope",
  "goods",
  "choice",
  "block_order",
  ...RAW_EXPORT_QUESTION_IDS,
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
  "quality_flags",
] as const;

export function toAdminFilters(
  searchParams: Record<string, string | string[] | undefined>
): AdminFilters {
  const single = (key: string) => {
    const value = searchParams[key];
    return Array.isArray(value) ? value[0] : value;
  };
  const mode = single("mode");
  const phase = single("phase");
  const version = single("version");
  const group = Number(single("group"));
  const remind = single("remind");
  const scope = single("scope");
  const goods = single("goods");

  return {
    mode:
      mode === "test" ||
      mode === "pilot" ||
      mode === "formal" ||
      mode === "legacy"
        ? mode
        : undefined,
    collection_phase:
      phase === "dev" || phase === "pilot" || phase === "formal"
        ? phase
        : undefined,
    material_version:
      version && version !== "all" ? version : undefined,
    group_id:
      Number.isInteger(group) && group >= 1 && group <= 8 ? group : undefined,
    remind: remind === "0" || remind === "1" ? Number(remind) : undefined,
    scope:
      scope === "recent" || scope === "1"
        ? "recent"
        : scope === "all" || scope === "2"
          ? "all"
          : undefined,
    goods:
      goods === "laptop" || goods === "1"
        ? "laptop"
        : goods === "bag" || goods === "2"
          ? "bag"
          : undefined,
  };
}

export function buildWhereSql(
  filters: AdminFilters
): { where: string; params: unknown[] } {
  const clauses: string[] = [];
  const params: unknown[] = [];
  if (filters.mode) {
    params.push(filters.mode);
    clauses.push(`mode = $${params.length}`);
  }
  if (filters.collection_phase) {
    params.push(filters.collection_phase);
    clauses.push(`collection_phase = $${params.length}`);
  }
  if (filters.material_version) {
    params.push(filters.material_version);
    clauses.push(`material_version = $${params.length}`);
  }
  if (filters.group_id !== undefined) {
    params.push(filters.group_id);
    clauses.push(`group_id = $${params.length}`);
  }
  if (filters.remind !== undefined) {
    params.push(filters.remind);
    clauses.push(`remind = $${params.length}`);
  }
  if (filters.scope !== undefined) {
    params.push(filters.scope === "recent" ? 1 : 2);
    clauses.push(`scope = $${params.length}`);
  }
  if (filters.goods !== undefined) {
    params.push(filters.goods === "laptop" ? 1 : 2);
    clauses.push(`goods = $${params.length}`);
  }
  return {
    where: clauses.length ? `WHERE ${clauses.join(" AND ")}` : "",
    params,
  };
}

export async function getOverview(filters: AdminFilters) {
  const { where, params } = buildWhereSql(filters);
  const totalResult = await getPool().query(
    `SELECT count(*)::int AS total, max(submitted_at) AS last_submitted_at
     FROM submissions ${where}`,
    params
  );
  const groupResult = await getPool().query(
    `SELECT group_id, count(*)::int AS count
     FROM submissions ${where}
     GROUP BY group_id
     ORDER BY group_id`,
    params
  );
  const [phaseResult, versionResult, modeResult] = await Promise.all([
    getPool().query(
      "SELECT DISTINCT collection_phase FROM submissions ORDER BY collection_phase"
    ),
    getPool().query(
      "SELECT DISTINCT material_version FROM submissions ORDER BY material_version"
    ),
    getPool().query("SELECT DISTINCT mode FROM submissions ORDER BY mode"),
  ]);
  const groupCounts = new Map<number, number>(
    groupResult.rows.map((row) => [row.group_id as number, row.count as number])
  );
  const groups = GROUP_IDS.map((groupId) => ({
    group_id: groupId,
    assignment: GROUP_MAP[String(groupId) as keyof typeof GROUP_MAP],
    count: groupCounts.get(groupId) ?? 0,
  }));
  return {
    total: (totalResult.rows[0]?.total as number) ?? 0,
    lastSubmittedAt: (totalResult.rows[0]?.last_submitted_at as
      | string
      | Date
      | null) ?? null,
    groups,
    phases: phaseResult.rows.map((row) => row.collection_phase as string),
    versions: versionResult.rows.map((row) => row.material_version as string),
    modes: modeResult.rows.map((row) => row.mode as string),
  };
}

function questionsForFilters(filters: AdminFilters): QuestionnaireQuestion[] {
  if (filters.material_version === "flow-v4") {
    return LEGACY_QUESTIONNAIRE_21;
  }
  if (
    filters.material_version === "flow-v1" ||
    filters.material_version === "flow-v3"
  ) {
    return LEGACY_QUESTIONNAIRE_15.map((question) => ({
      id: question.id,
      type: "scale",
      text: question.text,
    }));
  }
  return QUESTIONNAIRE_CONTENT.questions;
}

export async function getQuestionStats(filters: AdminFilters) {
  const { where, params } = buildWhereSql(filters);
  const questions = questionsForFilters(filters);
  const questionIds = questions.map((question) => question.id);
  const result = await getPool().query(
    `SELECT ${questionIds.join(", ")}
     FROM submissions ${where}`,
    params
  );
  return computeQuestionStats(
    result.rows as Array<Record<string, unknown>>,
    questions
  );
}

export async function listSamples(filters: AdminFilters, limit = 100) {
  const { where, params } = buildWhereSql(filters);
  const result = await getPool().query(
    `SELECT id, participant_id, mode, group_id, collection_phase,
            material_version, questionnaire_version, choice, block_order,
            submitted_at, total_active_ms, duration_s, quality_flags
     FROM submissions ${where}
     ORDER BY submitted_at DESC
     LIMIT $${params.length + 1}`,
    [...params, limit]
  );
  return result.rows.map((row) => ({
    ...row,
    quality_flags: parseJsonArray<string>(row.quality_flags),
  }));
}

export async function getSampleById(
  id: string
): Promise<SubmissionDetail | null> {
  if (!isSubmissionUuid(id)) return null;
  const result = await getPool().query(
    `SELECT * FROM submissions WHERE id = $1`,
    [id]
  );
  const row = result.rows[0] as Record<string, unknown> | undefined;
  if (!row) return null;
  return {
    ...row,
    page_visits: parseJsonArray<Record<string, unknown>>(row.page_visits),
    quality_flags: parseJsonArray<string>(row.quality_flags),
  } as SubmissionDetail;
}

export function isSubmissionUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value
  );
}

export function toRawExportRow(
  row: Record<string, unknown>
): Record<string, string | number | boolean | null> {
  const assignment = getGroupAssignment(Number(row.group_id));
  const durationSeconds =
    typeof row.duration_s === "number"
      ? row.duration_s
      : typeof row.total_active_ms === "number"
        ? Math.round(row.total_active_ms / 1000)
        : null;
  const output: Record<string, string | number | boolean | null> = {
    id: asNullableString(row.participant_id),
    mode: asNullableString(row.mode),
    version: asNullableString(row.material_version),
    questionnaire_version: asNullableString(row.questionnaire_version),
    group: assignment.id,
    remind: assignment.remind,
    scope: assignment.scope,
    goods: assignment.goods,
    choice: asNullableString(row.choice),
    block_order: asNullableString(row.block_order),
    status: asNullableString(row.status) ?? "complete",
    started_at: formatTimestamp(row.started_at),
    submitted_at: formatTimestamp(row.submitted_at),
    duration_s: durationSeconds,
    permission_page_shown: Boolean(row.permission_page_shown),
    collection_phase: asNullableString(row.collection_phase),
    total_active_ms: toNullableNumber(row.total_active_ms),
    consent_active_ms: toNullableNumber(row.consent_active_ms),
    history_active_ms: toNullableNumber(row.history_active_ms),
    permission_active_ms: toNullableNumber(row.permission_active_ms),
    task_active_ms: toNullableNumber(row.task_active_ms),
    recommendation_active_ms: toNullableNumber(row.recommendation_active_ms),
    questionnaire_active_ms: toNullableNumber(row.questionnaire_active_ms),
    page_visits: JSON.stringify(row.page_visits ?? []),
    quality_flags: JSON.stringify(row.quality_flags ?? []),
  };
  for (const questionId of RAW_EXPORT_QUESTION_IDS) {
    output[questionId] = toNullableNumber(row[questionId]);
  }
  return output;
}

export async function getGroupSummaryRows(filters: AdminFilters) {
  const { where, params } = buildWhereSql(filters);
  const questions = questionsForFilters(filters);
  const aggregates: string[] = [];
  for (const question of questions) {
    if (question.type === "scale") {
      aggregates.push(
        `avg(${question.id}) AS ${question.id}_mean`,
        `stddev_samp(${question.id}) AS ${question.id}_sd`
      );
    } else {
      for (const option of question.options) {
        aggregates.push(
          `count(*) FILTER (WHERE ${question.id} = ${option.value})::int AS ${question.id}_${option.value}_n`
        );
      }
    }
  }
  const result = await getPool().query(
    `SELECT group_id, count(*)::int AS n, ${aggregates.join(", ")}
     FROM submissions ${where}
     GROUP BY group_id
     ORDER BY group_id`,
    params
  );
  const byGroup = new Map<number, (typeof result.rows)[number]>(
    result.rows.map((row) => [row.group_id as number, row])
  );
  return GROUP_IDS.map((groupId) => {
    const row = byGroup.get(groupId) ?? {};
    const assignment = GROUP_MAP[String(groupId) as keyof typeof GROUP_MAP];
    const output: Record<string, string | number | null> = {
      group: assignment.id,
      remind: assignment.remind,
      scope: assignment.scope,
      goods: assignment.goods,
      n: (row.n as number | undefined) ?? 0,
    };
    if (filters.mode) output.mode = filters.mode;
    if (filters.material_version) output.version = filters.material_version;
    for (const question of questions) {
      if (question.type === "scale") {
        output[`${question.id}_mean`] = roundNullable(row[`${question.id}_mean`]);
        output[`${question.id}_sd`] = roundNullable(row[`${question.id}_sd`]);
      } else {
        for (const option of question.options) {
          output[`${question.id}_${option.value}_n`] =
            (row[`${question.id}_${option.value}_n`] as number | undefined) ?? 0;
        }
      }
    }
    return output;
  });
}

export function variableDictionaryRows() {
  const rows: Array<Record<string, string | number>> = [
    {
      field: "id",
      type: "文本",
      encoding: "匿名参与编号，如 T-000001 / P-000001 / F-000001",
      missing: "新提交必有",
      note: "服务端生成，不包含真实身份信息",
    },
    {
      field: "mode",
      type: "文本",
      encoding: "demo / test / pilot / formal；旧数据为 legacy",
      missing: "新提交必有",
      note: "测试、预试、正式数据分别筛选和导出；demo 不写入答卷",
    },
    {
      field: "version",
      type: "文本版本号",
      encoding: `材料版本；当前为 ${MATERIAL_VERSION}`,
      missing: "提交必有",
      note: `问卷版本另见 questionnaire_version；当前为 ${QUESTIONNAIRE_VERSION}`,
    },
    {
      field: "questionnaire_version",
      type: "文本版本号",
      encoding: `${QUESTIONNAIRE_VERSION}；旧版 21 题为 flow-21-v1；旧版 15 题为 flow-15-v1`,
      missing: "提交必有",
      note: "不同问卷版本按原始固定题号解释，不跨版本改写或混算",
    },
    {
      field: "group",
      type: "文本",
      encoding: "G1–G8",
      missing: "提交必有",
      note: groupMappingText(),
    },
    {
      field: "remind",
      type: "整数",
      encoding: "1=有提醒；0=无提醒",
      missing: "提交必有",
      note: "由服务端绑定的分组配置写入，不能由问卷答案反推",
    },
    {
      field: "scope",
      type: "文本",
      encoding: "recent=仅最近一次会话；all=全部历史会话",
      missing: "提交必有",
      note: "由分组配置写入",
    },
    {
      field: "goods",
      type: "文本",
      encoding: "laptop=笔记本电脑；bag=电脑包",
      missing: "提交必有",
      note: "由分组配置写入",
    },
    {
      field: "choice",
      type: "文本",
      encoding: "A / B / C",
      missing: "新提交必有；旧数据为空",
      note: "参与者最后选择的商品款式",
    },
    {
      field: "block_order",
      type: "文本",
      encoding: "flow-v5：FR=契合度 Q05–Q06 在前，RF=隐私风险 Q03–Q04 在前；旧 flow-v4：FR=Q06–Q08 在前，RF=Q09–Q11 在前",
      missing: "新提交必有；旧数据为空",
      note: "每个会话随机一次并保存，刷新不改变；旧版仍按旧题组解释",
    },
    {
      field: "status",
      type: "文本",
      encoding: "complete",
      missing: "提交必有",
      note: "完整答卷导出；退出与未提交会话不进入 submissions",
    },
    {
      field: "started_at",
      type: "时间戳",
      encoding: "ISO 8601，含时区",
      missing: "旧版记录为空",
      note: "知情同意后创建会话的时间",
    },
    {
      field: "submitted_at",
      type: "时间戳",
      encoding: "ISO 8601，含时区",
      missing: "提交必有",
      note: "服务端确认写入时间",
    },
    {
      field: "duration_s",
      type: "整数秒",
      encoding: "total_active_ms / 1000 四舍五入",
      missing: "新版提交必有；旧版导出时按 total_active_ms 换算",
      note: "活动时长，不等同于认真阅读时长",
    },
    {
      field: "permission_page_shown",
      type: "布尔",
      encoding: "true=展示权限告知页；false=未展示",
      missing: "提交必有",
      note: "flow-v4 起八组均展示权限页并记录 true；旧版记录保持原值，不回填",
    },
    {
      field: "collection_phase",
      type: "文本",
      encoding: "dev / pilot / formal",
      missing: "提交必有",
      note: "历史兼容字段；新数据优先按 mode 区分",
    },
    {
      field: "*_active_ms / total_active_ms",
      type: "整数毫秒",
      encoding: "页面可见且窗口聚焦时累计；隐藏标签页暂停",
      missing: "旧版 flow-v1 的无提醒组 permission_active_ms 为 NULL",
      note: "仅作质量提示，不自动剔除或修改",
    },
    {
      field: "page_visits / quality_flags",
      type: "JSON 数组",
      encoding: "实际页面访问摘要 / 质量提示标签",
      missing: "可为空数组",
      note: "只提示，不自动剔除",
    },
    ...questionDictionaryRows(),
  ];
  return rows;
}

function questionDictionaryRows(): Array<Record<string, string | number>> {
  const currentQuestions = new Map(
    QUESTIONNAIRE_CONTENT.questions.map((question) => [question.id, question])
  );
  const legacyQuestions = new Map(
    LEGACY_QUESTIONNAIRE_21.map((question) => [question.id, question])
  );

  return RAW_EXPORT_QUESTION_IDS.flatMap((questionId) => {
    const current = currentQuestions.get(questionId);
    const legacy = legacyQuestions.get(questionId);
    const question = current ?? legacy;
    if (!question) return [];
    const type =
      question.type === "scale" ? "整数 1–5" : "整数（文字单选编码）";
    const encoding =
      question.type === "scale"
        ? "1=非常不同意；2=不同意；3=既不同意也不反对；4=同意；5=非常同意"
        : question.options
            .map((option) => `${option.label}=${option.value}`)
            .join("；");
    const missing = current && legacy
      ? "当前版本与旧 flow-21-v1 正式提交必答；空值保持为空，不补 0"
      : current
        ? "当前版本正式提交必答；空值保持为空，不补 0"
        : "仅 flow-21-v1 / flow-v4 旧版记录必答；当前版本保持为空，不补 0";
    const note =
      current && legacy
        ? current.text === legacy.text
          ? `${current.text}（新旧版本题干相同）`
          : `${current.text}（当前 flow-v5；旧 flow-21-v1 为：${legacy.text}）`
        : current
          ? current.text
          : `${legacy?.text ?? question.text}（旧版 flow-21-v1 题目）`;
    return [
      {
        field: question.id,
        type,
        encoding,
        missing,
        note,
      },
    ];
  });
}

function groupMappingText(): string {
  return GROUP_IDS.map((groupId) => {
    const group = GROUP_MAP[String(groupId) as keyof typeof GROUP_MAP];
    return `${group.id}：remind=${group.remind}，scope=${group.scope}，goods=${group.goods}`;
  }).join("；");
}

function parseJsonArray<T>(value: unknown): T[] {
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as T[];
    } catch {
      return [];
    }
  }
  return Array.isArray(value) ? (value as T[]) : [];
}

function roundNullable(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Number(value.toFixed(3));
}

function toNullableNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value !== "" && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return null;
}

function asNullableString(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  return String(value);
}

function formatTimestamp(value: unknown): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
