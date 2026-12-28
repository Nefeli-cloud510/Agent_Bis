import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Bot, FlaskConical } from "lucide-react";
import ConsentExperience from "@/components/ConsentExperience";
import { GROUP_IDS, GROUP_MAP } from "@/config/content";
import {
  getParticipantSession,
  redirectToCurrentStep,
} from "@/lib/study-guard";

export const instant = false;

type TestSearchParams = Promise<Record<string, string | string[] | undefined>>;

function assignmentLabel(groupId: (typeof GROUP_IDS)[number]): string {
  const group = GROUP_MAP[String(groupId) as keyof typeof GROUP_MAP];
  return [
    group.remind === 1 ? "有提醒" : "无提醒",
    group.scope === "recent" ? "仅最近一次会话" : "全部会话",
    group.goods === "laptop" ? "笔记本电脑" : "电脑包",
  ].join(" · ");
}

export default async function TestPage({
  searchParams,
}: {
  searchParams: TestSearchParams;
}) {
  const params = await searchParams;
  const rawGroup = Array.isArray(params.group) ? params.group[0] : params.group;
  const group = Number(rawGroup);
  const existingSession = await getParticipantSession();
  if (existingSession && existingSession.current_step !== "consent") {
    redirectToCurrentStep(existingSession);
  }
  if (Number.isInteger(group) && group >= 1 && group <= 8) {
    if (
      existingSession &&
      (existingSession.mode !== "test" ||
        existingSession.assignment_group_id !== group)
    ) {
      redirect("/start");
    }
    return <ConsentExperience mode="test" consentGroup={group} />;
  }
  if (existingSession) redirect("/start");

  return (
    <main className="entry-shell">
      <section className="agent-panel">
        <div className="entry-brand">
          <span className="brand-mark" aria-hidden>
            <Bot size={18} />
          </span>
          <span>购物体验研究 · 测试入口</span>
        </div>
        <h1 className="agent-title">选择测试组别</h1>
        <p className="agent-text">
          测试入口允许指定 G1–G8，提交会真实写入数据库并标记为测试数据，与预试、正式数据分开统计和导出。
        </p>
        <div className="entry-grid">
          {GROUP_IDS.map((groupId) => (
            <Link
              key={groupId}
              href={`/test?group=${groupId}`}
              className="group-choice"
            >
              <span className="group-choice-code">G{groupId}</span>
              <span className="group-choice-copy">{assignmentLabel(groupId)}</span>
              <ArrowRight size={17} aria-hidden />
            </Link>
          ))}
        </div>
        <p className="entry-note">
          <FlaskConical size={14} aria-hidden />
          测试记录使用 mode=test；预试和正式入口均由服务端每八人平衡分组。
        </p>
      </section>
    </main>
  );
}
