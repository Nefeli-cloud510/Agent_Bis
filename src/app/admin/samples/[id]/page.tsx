import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  CircleAlert,
  Route as RouteIcon,
} from "lucide-react";
import AdminShell from "@/components/AdminShell";
import {
  ALL_QUESTION_IDS,
  LEGACY_QUESTIONNAIRE_15,
  LEGACY_QUESTIONNAIRE_21,
  QUESTION_BY_ID,
  QUESTIONNAIRE_VERSION,
  type GoodsKey,
  type ScopeKey,
} from "@/config/content";
import { getSampleById } from "@/lib/admin-data";
import { requireAdmin } from "@/lib/admin-guard";

export const instant = false;

type SampleParams = Promise<{ id: string }>;
type QuestionnaireKind = "current" | "legacy21" | "legacy15";

const PAGE_LABELS: Record<string, string> = {
  consent: "知情同意",
  history: "模拟聊天记录",
  permission: "访问权限",
  task: "购买任务",
  recommendation: "购物助手推荐",
  questionnaire: "问卷",
  done: "结束页",
};

const MODE_LABELS: Record<string, string> = {
  test: "测试（test）",
  pilot: "预试（pilot）",
  formal: "正式（formal）",
  legacy: "旧版（legacy）",
};

export default async function SampleDetailPage({
  params,
}: {
  params: SampleParams;
}) {
  const username = await requireAdmin();
  const { id } = await params;
  const sample = await getSampleById(id);
  if (!sample) notFound();

  const permissionShown = Boolean(sample.permission_page_shown);
  const questionnaireKind: QuestionnaireKind =
    sample.questionnaire_version === QUESTIONNAIRE_VERSION
      ? "current"
      : sample.questionnaire_version === "flow-21-v1"
        ? "legacy21"
        : "legacy15";
  const isCurrentQuestionnaire = questionnaireKind === "current";
  const questionList =
    questionnaireKind === "current"
      ? ALL_QUESTION_IDS.map((questionId) => {
          const question = QUESTION_BY_ID.get(questionId);
          return {
            id: questionId,
            text: question?.text ?? questionId,
          };
        })
      : questionnaireKind === "legacy21"
        ? LEGACY_QUESTIONNAIRE_21.map((question) => ({
            id: question.id,
            text: question.text,
          }))
        : LEGACY_QUESTIONNAIRE_15.map((question) => ({
            id: question.id,
            text: question.text,
          }));
  const blockOrderLabel = formatBlockOrder(
    sample.block_order,
    questionnaireKind
  );
  const scopeLabel: ScopeKey =
    Number(sample.scope) === 1 ? "recent" : "all";
  const goodsLabel: GoodsKey = Number(sample.goods) === 1 ? "laptop" : "bag";

  return (
    <AdminShell username={username}>
      <Link className="btn-ghost back-link" href="/admin">
        <ArrowLeft size={16} aria-hidden />
        返回后台总览
      </Link>

      <section className="admin-card">
        <h1 className="admin-title">样本详情</h1>
        <div className="detail-grid">
          <DetailItem label="匿名编号" value={String(sample.participant_id ?? "")} />
          <DetailItem
            label="数据模式"
            value={MODE_LABELS[String(sample.mode)] ?? String(sample.mode ?? "")}
          />
          <DetailItem label="组别" value={`G${String(sample.group_id)}`} />
          <DetailItem
            label="实验条件"
            value={`remind=${sample.remind}（${Number(sample.remind) === 1 ? "有提醒" : "无提醒"}） · scope=${scopeLabel} · goods=${goodsLabel}`}
          />
          <DetailItem
            label="最后选择"
            value={sample.choice ? `${String(sample.choice)} 款` : "—（旧版记录）"}
          />
          <DetailItem
            label="题组顺序"
            value={blockOrderLabel}
          />
          <DetailItem
            label="访问权限页"
            value={permissionShown ? "已显示" : "未显示（flow-v1 历史记录）"}
          />
          <DetailItem
            label="收集阶段 / 状态"
            value={`${String(sample.collection_phase ?? "")} / ${String(sample.status ?? "")}`}
          />
          <DetailItem
            label="材料 / 问卷版本"
            value={`${String(sample.material_version ?? "")} / ${String(
              sample.questionnaire_version ?? ""
            )}`}
          />
          <DetailItem
            label="开始时间"
            value={formatDateTime(sample.started_at)}
          />
          <DetailItem
            label="提交时间"
            value={formatDateTime(sample.submitted_at)}
          />
          <DetailItem
            label="用时"
            value={
              sample.duration_s !== null && sample.duration_s !== undefined
                ? `${sample.duration_s} 秒`
                : formatMs(sample.total_active_ms)
            }
          />
        </div>
        {!isCurrentQuestionnaire ? (
          <p className="admin-note">
            {questionnaireKind === "legacy21"
              ? "该记录来自旧版 flow-21-v1 / flow-v4 的 21 题问卷。系统保持原始题号与原字段，不回填为当前 17 题问卷。"
              : "该记录来自旧版 15 题问卷。系统保持原始版本与原字段，不把旧题号解释为新版题目，也不补写缺失字段。"}
          </p>
        ) : null}
      </section>

      <section className="admin-card">
        <h2 className="admin-subtitle">
          <CheckCircle2 size={18} aria-hidden />
          {questionList.length} 题原始回答
          {!isCurrentQuestionnaire ? "（旧版）" : ""}
        </h2>
        <div className="table-scroll">
          <table className="data-table question-table">
            <thead>
              <tr>
                <th>固定题号</th>
                <th>题目原文</th>
                <th>原始回答</th>
              </tr>
            </thead>
            <tbody>
              {questionList.map((question) => {
                const value = sample[question.id];
                return (
                  <tr key={question.id}>
                    <td>{question.id.toUpperCase()}</td>
                    <td className="question-text">{question.text}</td>
                    <td>
                      {formatAnswer(
                        question.id,
                        value,
                        questionnaireKind !== "legacy15"
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="admin-card">
        <h2 className="admin-subtitle">
          <CircleAlert size={18} aria-hidden />
          数据质量标记
        </h2>
        {Array.isArray(sample.quality_flags) && sample.quality_flags.length > 0 ? (
          <div className="flag-list">
            {sample.quality_flags.map((flag) => (
              <span key={flag} className="quality-chip">
                {flag}
              </span>
            ))}
          </div>
        ) : (
          <p className="value-muted">无标记，未发现明显异常。标记仅提示，不自动剔除。</p>
        )}
      </section>

      <section className="admin-card">
        <h2 className="admin-subtitle">
          <RouteIcon size={18} aria-hidden />
          实际页面停留摘要
        </h2>
        <div className="detail-grid">
          <DetailItem
            label="知情同意"
            value={formatMs(sample.consent_active_ms)}
          />
          <DetailItem
            label="模拟聊天记录"
            value={formatMs(sample.history_active_ms)}
          />
          <DetailItem
            label="访问权限"
            value={
              permissionShown
                ? formatMs(sample.permission_active_ms)
                : "页面未出现（flow-v1 / null）"
            }
          />
          <DetailItem label="购买任务" value={formatMs(sample.task_active_ms)} />
          <DetailItem
            label="购物助手推荐"
            value={formatMs(sample.recommendation_active_ms)}
          />
          <DetailItem
            label="问卷"
            value={formatMs(sample.questionnaire_active_ms)}
          />
          <DetailItem
            label="总活动时长"
            value={formatMs(sample.total_active_ms)}
          />
        </div>
        <p className="admin-note">
          活动时长只累计页面可见且处于活动状态的时间；隐藏标签页会暂停累计，不等同于认真阅读时长。
        </p>
      </section>

      <section className="admin-card">
        <h2 className="admin-subtitle">页面访问记录</h2>
        {Array.isArray(sample.page_visits) && sample.page_visits.length > 0 ? (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>顺序</th>
                  <th>页面</th>
                  <th>进入时间</th>
                  <th>离开时间</th>
                  <th>活动时长</th>
                </tr>
              </thead>
              <tbody>
                {sample.page_visits.map(
                  (visit: Record<string, unknown>, index: number) => (
                    <tr key={`${String(visit.page)}-${index}`}>
                      <td>{index + 1}</td>
                      <td>
                        {PAGE_LABELS[String(visit.page)] ?? String(visit.page ?? "")}
                      </td>
                      <td>{String(visit.enteredAt ?? "—")}</td>
                      <td>{String(visit.leftAt ?? "—")}</td>
                      <td>{formatMs(visit.activeMs)}</td>
                    </tr>
                  )
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="value-muted">该样本没有保存页面访问记录。</p>
        )}
      </section>
    </AdminShell>
  );
}

function formatAnswer(
  questionId: string,
  value: unknown,
  isNewQuestionnaire: boolean
): string {
  if (value === null || value === undefined || value === "") return "—";
  if (isNewQuestionnaire) {
    const question = QUESTION_BY_ID.get(questionId);
    if (question?.type === "single") {
      const option = question.options.find((item) => item.value === Number(value));
      return option ? `${option.label}（${option.value}）` : String(value);
    }
  }
  return String(value);
}

function formatBlockOrder(
  value: unknown,
  questionnaireKind: QuestionnaireKind
): string {
  if (value !== "FR" && value !== "RF") return "—（旧版记录）";
  if (questionnaireKind === "current") {
    return value === "FR"
      ? "FR（契合度 Q05–Q06 在前）"
      : "RF（隐私风险 Q03–Q04 在前）";
  }
  if (questionnaireKind === "legacy21") {
    return value === "FR"
      ? "FR（契合度 Q06–Q08 在前）"
      : "RF（隐私风险 Q09–Q11 在前）";
  }
  return "—（旧版问卷未记录）";
}

function DetailItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="detail-item">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function formatDateTime(value: string | Date | null): string {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleString("zh-CN", {
        timeZone: "Asia/Shanghai",
        hour12: false,
      });
}

function formatMs(value: unknown): string {
  if (value === null || value === undefined) return "—";
  const ms = Number(value);
  if (!Number.isFinite(ms)) return "—";
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
}
