import Link from "next/link";
import { Database, Download, FileSpreadsheet } from "lucide-react";
import AdminShell from "@/components/AdminShell";
import GroupPreviewForm from "@/components/GroupPreviewForm";
import {
  GROUP_IDS,
  MATERIAL_VERSION,
  QUESTIONNAIRE_CONTENT,
  QUESTIONNAIRE_VERSION,
} from "@/config/content";
import {
  getOverview,
  getQuestionStats,
  listSamples,
  toAdminFilters,
  type AdminFilters,
} from "@/lib/admin-data";
import { requireAdmin } from "@/lib/admin-guard";
import { allowGroupPreview } from "@/lib/env";

export const instant = false;

type AdminSearchParams = Promise<
  Record<string, string | string[] | undefined>
>;

type Params = Record<string, string | string[] | undefined>;

const MODE_LABELS: Record<string, string> = {
  test: "测试",
  pilot: "预试",
  formal: "正式",
  legacy: "旧版",
};

function firstParam(params: Params, key: string): string | undefined {
  const value = params[key];
  return Array.isArray(value) ? value[0] : value;
}

function resolveFilters(params: Params): {
  filters: AdminFilters;
  versionValue: string;
} {
  const filters = toAdminFilters(params);
  const rawVersion = firstParam(params, "version");
  if (!rawVersion) {
    return {
      filters: { ...filters, material_version: MATERIAL_VERSION },
      versionValue: MATERIAL_VERSION,
    };
  }
  return {
    filters,
    versionValue: rawVersion === "all" ? "all" : filters.material_version ?? MATERIAL_VERSION,
  };
}

function filterQueryString(
  filters: AdminFilters,
  overrides: Partial<AdminFilters> = {}
): string {
  const merged = { ...filters, ...overrides };
  const query = new URLSearchParams();
  if (merged.mode) query.set("mode", merged.mode);
  if (merged.collection_phase) query.set("phase", merged.collection_phase);
  query.set("version", merged.material_version ?? "all");
  if (merged.group_id !== undefined) query.set("group", String(merged.group_id));
  if (merged.remind !== undefined) query.set("remind", String(merged.remind));
  if (merged.scope !== undefined) query.set("scope", merged.scope);
  if (merged.goods !== undefined) query.set("goods", merged.goods);
  const value = query.toString();
  return value ? `?${value}` : "";
}

function currentVersionExportQuery(filters: AdminFilters, mode: "test" | "pilot" | "formal") {
  return filterQueryString(filters, {
    mode,
    collection_phase: undefined,
    material_version: MATERIAL_VERSION,
  });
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

export default async function AdminPage({
  searchParams,
}: {
  searchParams: AdminSearchParams;
}) {
  const username = await requireAdmin();
  const params = await searchParams;
  const { filters, versionValue } = resolveFilters(params);
  const query = filterQueryString(filters);
  const [overview, questionStats, samples] = await Promise.all([
    getOverview(filters),
    getQuestionStats(filters),
    listSamples(filters, 80),
  ]);
  const versions = Array.from(
    new Set([MATERIAL_VERSION, ...overview.versions])
  ).sort();
  const modes = Array.from(new Set(["test", "pilot", "formal", "legacy", ...overview.modes]));
  const previewEnabled = allowGroupPreview();

  return (
    <AdminShell username={username}>
      <div className="admin-page-head">
        <div>
          <h1 className="admin-title">研究数据后台</h1>
          <p className="admin-intro">
            所有数据来自服务器数据库；质量标记仅供提示，不会自动剔除或修改样本。
          </p>
          <p className="admin-note">
            当前材料版本为 {MATERIAL_VERSION}，问卷版本为 {QUESTIONNAIRE_VERSION}。后台默认只统计当前版本；旧版 15 题与旧版 21 题记录保留原版本和原字段，不会回填为新版 17 题字段。需要查看历史数据时请显式切换版本。
          </p>
        </div>
        <div className="admin-export-actions">
          <a
            className="btn-ghost admin-export-link"
            href={`/api/admin/export/raw${query}`}
          >
            <FileSpreadsheet size={16} aria-hidden />
            按当前筛选导出原始 CSV
          </a>
          <a
            className="btn-ghost admin-export-link"
            href={`/api/admin/export/group-summary${query}`}
          >
            <Database size={16} aria-hidden />
            按当前筛选导出描述统计
          </a>
          <a
            className="btn-ghost admin-export-link"
            href="/api/admin/export/variable-dictionary"
          >
            <Download size={16} aria-hidden />
            变量说明表 CSV
          </a>
        </div>
      </div>

      <section className="admin-card">
        <h2 className="admin-subtitle">当前版本独立导出</h2>
        <div className="admin-export-actions">
          {(["test", "pilot", "formal"] as const).map((mode) => {
            const exportQuery = currentVersionExportQuery(filters, mode);
            return (
              <a
                key={mode}
                className="btn-ghost admin-export-link"
                href={`/api/admin/export/raw${exportQuery}`}
              >
                <FileSpreadsheet size={16} aria-hidden />
                导出{MODE_LABELS[mode]}原始数据（{MATERIAL_VERSION}）
              </a>
            );
          })}
        </div>
        <p className="admin-note">
          测试、预试、正式入口分别写入 mode=test / pilot / formal。上述导出固定当前材料版本，只忽略页面中的阶段筛选，保留组别、提醒、权限和商品筛选。
        </p>
      </section>

      <section className="admin-card">
        <h2 className="admin-subtitle">总体情况</h2>
        <div className="stat-grid">
          <div className="stat-box">
            <div className="stat-value">{overview.total}</div>
            <div className="stat-label">当前筛选下已提交样本数</div>
          </div>
          <div className="stat-box">
            <div className="stat-value stat-value-small">
              {formatDateTime(overview.lastSubmittedAt)}
            </div>
            <div className="stat-label">最后提交时间</div>
          </div>
          {overview.groups.map((group) => (
            <div className="stat-box" key={group.group_id}>
              <div className="stat-value">{group.count}</div>
              <div className="stat-label">
                {group.assignment.id} · remind={group.assignment.remind} /
                scope={group.assignment.scope} / goods={group.assignment.goods}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="admin-card">
        <h2 className="admin-subtitle">筛选</h2>
        <form className="admin-filter" method="get">
          <label>
            数据模式
            <select name="mode" defaultValue={filters.mode ?? ""}>
              <option value="">全部模式</option>
              {modes.map((mode) => (
                <option key={mode} value={mode}>
                  {MODE_LABELS[mode] ?? mode}（{mode}）
                </option>
              ))}
            </select>
          </label>
          <label>
            材料版本
            <select name="version" defaultValue={versionValue}>
              <option value={MATERIAL_VERSION}>{MATERIAL_VERSION}（当前）</option>
              {versions
                .filter((version) => version !== MATERIAL_VERSION)
                .map((version) => (
                  <option key={version} value={version}>
                    {version}
                  </option>
                ))}
              <option value="all">全部版本（不混合解释）</option>
            </select>
          </label>
          <label>
            收集阶段
            <select name="phase" defaultValue={filters.collection_phase ?? ""}>
              <option value="">全部</option>
              <option value="dev">dev（开发测试）</option>
              <option value="pilot">pilot（预试）</option>
              <option value="formal">formal（正式）</option>
            </select>
          </label>
          <label>
            组别
            <select name="group" defaultValue={filters.group_id ?? ""}>
              <option value="">全部</option>
              {GROUP_IDS.map((groupId) => (
                <option key={groupId} value={groupId}>
                  G{groupId}
                </option>
              ))}
            </select>
          </label>
          <label>
            提醒（remind）
            <select name="remind" defaultValue={filters.remind ?? ""}>
              <option value="">全部</option>
              <option value="1">1（有提醒）</option>
              <option value="0">0（无提醒）</option>
            </select>
          </label>
          <label>
            权限（scope）
            <select name="scope" defaultValue={filters.scope ?? ""}>
              <option value="">全部</option>
              <option value="recent">recent（仅最近一次会话）</option>
              <option value="all">all（全部历史会话）</option>
            </select>
          </label>
          <label>
            商品（goods）
            <select name="goods" defaultValue={filters.goods ?? ""}>
              <option value="">全部</option>
              <option value="laptop">laptop（笔记本电脑）</option>
              <option value="bag">bag（电脑包）</option>
            </select>
          </label>
          <button type="submit" className="btn-primary">
            应用筛选
          </button>
          <Link className="btn-ghost" href="/admin">
            恢复当前版本
          </Link>
          <Link className="btn-ghost" href="/admin?version=all">
            查看全部版本
          </Link>
        </form>
        <p className="admin-note">
          默认视图为 {MATERIAL_VERSION}。如选择“全部版本”，不同版本的 15 题、21 题与当前 17 题字段会同时出现在导出中；空值表示该版本没有该字段，不补 0，也不应直接混合比较。
        </p>
      </section>

      {previewEnabled ? (
        <section className="admin-card">
          <h2 className="admin-subtitle">固定组预览</h2>
          <GroupPreviewForm />
        </section>
      ) : null}

      <section className="admin-card">
        <h2 className="admin-subtitle">17 题逐题统计（Q01–Q07、Q12–Q21）</h2>
        {overview.total === 0 ? (
          <div className="empty-state">当前筛选条件下暂无已提交样本。</div>
        ) : (
          <div className="table-scroll">
            <table className="data-table question-table">
              <thead>
                <tr>
                  <th>题号</th>
                  <th>题目原文</th>
                  <th>题型</th>
                  <th>有效</th>
                  <th>缺失</th>
                  <th>回答分布</th>
                  <th>均值</th>
                  <th>标准差</th>
                </tr>
              </thead>
              <tbody>
                {questionStats.map((stat) => (
                  <tr key={stat.questionId}>
                    <td>{stat.questionId.toUpperCase()}</td>
                    <td className="question-text">{stat.text}</td>
                    <td>{stat.type === "scale" ? "五点评分" : "文字单选"}</td>
                    <td>{stat.valid}</td>
                    <td>{stat.missing}</td>
                    <td className="distribution-cell">{stat.distributionText}</td>
                    <td>{stat.mean ?? "—"}</td>
                    <td>{stat.stddev ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="admin-card">
        <h2 className="admin-subtitle">已提交样本</h2>
        {samples.length === 0 ? (
          <div className="empty-state">
            当前筛选条件下没有已提交样本，后台不显示示例数据。
          </div>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>匿名编号</th>
                  <th>模式</th>
                  <th>组别</th>
                  <th>材料 / 问卷版本</th>
                  <th>选择</th>
                  <th>题序</th>
                  <th>提交时间</th>
                  <th>活动时长</th>
                  <th>质量标记</th>
                  <th>详情</th>
                </tr>
              </thead>
              <tbody>
                {samples.map((sample) => (
                  <tr key={sample.id}>
                    <td>{String(sample.participant_id ?? "")}</td>
                    <td>{MODE_LABELS[String(sample.mode)] ?? String(sample.mode)}</td>
                    <td>G{String(sample.group_id)}</td>
                    <td>
                      {String(sample.material_version)} /{" "}
                      {String(sample.questionnaire_version)}
                    </td>
                    <td>{sample.choice ? `${String(sample.choice)} 款` : "—"}</td>
                    <td>{sample.block_order ? String(sample.block_order) : "—"}</td>
                    <td>{formatDateTime(sample.submitted_at as string)}</td>
                    <td>{formatMs(sample.total_active_ms)}</td>
                    <td>
                      <SampleFlags flags={sample.quality_flags} />
                    </td>
                    <td>
                      <Link href={`/admin/samples/${sample.id}`}>查看详情</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="admin-card">
        <h2 className="admin-subtitle">当前版本问卷题目原文</h2>
        <div className="table-scroll">
          <table className="data-table question-table">
            <thead>
              <tr>
                <th>固定题号</th>
                <th>题目原文</th>
                <th>题型与编码</th>
              </tr>
            </thead>
            <tbody>
              {QUESTIONNAIRE_CONTENT.questions.map((question) => (
                <tr key={question.id}>
                  <td>{question.id.toUpperCase()}</td>
                  <td className="question-text">{question.text}</td>
                  <td className="distribution-cell">
                    {question.type === "scale"
                      ? "1–5 五点评分"
                      : question.options
                          .map((option) => `${option.label}=${option.value}`)
                          .join("；")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </AdminShell>
  );
}

function formatMs(value: unknown): string {
  const ms = Number(value ?? 0);
  if (!Number.isFinite(ms)) return "—";
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
}

function SampleFlags({ flags }: { flags: string[] }) {
  if (flags.length === 0) return <span className="value-muted">无</span>;
  return (
    <span className="flag-list">
      {flags.map((flag) => (
        <span key={flag} className="quality-chip">
          {flag}
        </span>
      ))}
    </span>
  );
}
