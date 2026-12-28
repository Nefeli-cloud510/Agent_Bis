"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, FlaskConical, LoaderCircle } from "lucide-react";
import { GROUP_IDS, GROUP_MAP } from "@/config/content";
import { clearStudyStorage } from "@/lib/study-events";

function assignmentLabel(groupId: (typeof GROUP_IDS)[number]): string {
  const group = GROUP_MAP[String(groupId) as keyof typeof GROUP_MAP];
  return [
    group.remind === 1 ? "有提醒" : "无提醒",
    group.scope === "recent" ? "仅最近一次会话" : "全部会话",
    group.goods === "laptop" ? "笔记本电脑" : "电脑包",
  ].join(" · ");
}

export default function DemoGroupSelector() {
  const router = useRouter();
  const [pendingGroup, setPendingGroup] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const choose = async (groupId: number) => {
    if (pendingGroup !== null) return;
    setPendingGroup(groupId);
    setError(null);
    try {
      const response = await fetch("/api/demo/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ group: groupId }),
      });
      const data = (await response.json()) as {
        ok?: boolean;
        nextUrl?: string;
        error?: string;
      };
      if (!response.ok || !data.ok) {
        setError(data.error ?? "演示会话创建失败，请重试。");
        return;
      }
      clearStudyStorage();
      router.push(data.nextUrl ?? "/start");
    } catch {
      setError("演示请求未送达，请检查网络后重试。");
    } finally {
      setPendingGroup(null);
    }
  };

  return (
    <div>
      <div className="entry-grid">
        {GROUP_IDS.map((groupId) => {
          const pending = pendingGroup === groupId;
          return (
            <button
              key={groupId}
              type="button"
              className="group-choice"
              onClick={() => choose(groupId)}
              disabled={pendingGroup !== null}
              aria-busy={pending}
            >
              <span className="group-choice-code">G{groupId}</span>
              <span className="group-choice-copy">{assignmentLabel(groupId)}</span>
              {pending ? (
                <LoaderCircle size={17} className="animate-spin" aria-hidden />
              ) : (
                <ArrowRight size={17} aria-hidden />
              )}
            </button>
          );
        })}
      </div>
      <p className="entry-note">
        <FlaskConical size={14} aria-hidden />
        演示模式可自由切换组别，问卷提交为模拟结果，不写入研究数据库。
      </p>
      {error ? <p className="form-error">{error}</p> : null}
    </div>
  );
}
