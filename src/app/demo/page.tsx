import { Bot } from "lucide-react";
import DemoGroupSelector from "@/components/DemoGroupSelector";

export const instant = false;

export default function DemoPage() {
  return (
    <main className="entry-shell">
      <section className="agent-panel">
        <div className="entry-brand">
          <span className="brand-mark" aria-hidden>
            <Bot size={18} />
          </span>
          <span>购物体验研究 · 界面演示</span>
        </div>
        <h1 className="agent-title">选择演示组别</h1>
        <p className="agent-text">
          本入口仅用于展示八组页面与交互。问卷提交不会写入数据库，也不包含管理后台导出。
        </p>
        <DemoGroupSelector />
      </section>
    </main>
  );
}
