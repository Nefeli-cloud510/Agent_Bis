# 静态界面演示版（GitHub Pages）

本目录是独立的纯静态演示页面，仅用于向老师展示界面与八组流程差异。**它不连接 PostgreSQL，提交不会写入研究数据，也不包含管理后台或 CSV 导出。**

## 可体验内容

- 入口可切换 G1–G8；每组按统一顺序经过：知情同意 → 模拟聊天记录 → 权限告知 → 购买任务 → 购物助手对话 → 商品单选 → 21 题问卷 → 结束页。
- `scope` 只控制权限页的最近/全部范围文案，`remind` 只控制推荐回复中的历史偏好提醒；八组都展示权限页。
- 推荐页先显示只读第一人称请求卡，点击“发送需求”后统一显示“正在整理推荐…”并停留在助手回复开头；不开放自由输入。
- A/B/C 三款商品按附件属性表展示，点卡片单选、可改选，未选不能进入问卷；最终显示“已选 B 款，进入问卷”等对应文字。
- 21 题问卷用固定题号保存模拟答案，前台只显示作答顺序；Q06–Q08 与 Q09–Q11 以 `FR` / `RF` 随机顺序展示且刷新保持；Q12/Q13/Q21 为文字单选，0 与 9 是有效答案。
- 答案、商品选择、题组顺序与当前步骤仅在浏览器 `sessionStorage` 中暂存；确认退出会清空。完成页只是模拟完成，不会形成研究样本。

## 在 GitHub Pages 发布

仓库包含 `.github/workflows/pages-demo.yml`。推送到 `main` 且改动涉及 `demo/**` 或工作流时自动部署：

1. 进入 GitHub 仓库 Settings → Pages。
2. 将 Source 设为 **GitHub Actions**。
3. 推送代码或在 Actions 页面手动运行 `Deploy static interface demo`。
4. 页面地址通常为 `https://<用户名>.github.io/Agent_Bis/`。本仓库为 `Nefeli-cloud510/Agent_Bis` 时即 `https://nefeli-cloud510.github.io/Agent_Bis/`，以 Actions 实际输出为准。

本地预览可用任意静态服务器托管 `demo/`，例如：

```powershell
python -m http.server 8866 -d demo
```

然后访问 `http://127.0.0.1:8866/`。

## 验证静态演示

先从仓库根目录把 `demo/` 托管在 `http://127.0.0.1:8866/`，再运行：

```powershell
$env:PLAYWRIGHT_CHANNEL = "chrome"
node demo/scripts/verify-demo.mjs
```

最近记录见 [静态版验证记录](docs/verification.md)；验证 JSON 和手机截图输出到 `work/`。脚本覆盖八组全部页面分支、G1/G3/G5/G7 对照、统一次序、不能直跳、刷新恢复、退出清理、FR/RF 固定题号一致性、0/9 有效值、手机端无横向滚动和长选项点击区域。

## 与正式版的区别

| 功能 | 正式版（服务器 + PostgreSQL） | GitHub Pages 静态版 |
| --- | --- | --- |
| 入口分组 | `/pilot`、`/formal` 服务端八人平衡随机分配 | 研究者手动选择 G1–G8 |
| 会话和步骤 | 服务端会话凭证、数据库步骤校验 | 浏览器会话内模拟 |
| 问卷提交 | 真实写入并为匿名编号幂等保存 | 仅模拟完成，不落库 |
| 管理后台与导出 | 可用，受服务端鉴权保护 | 不提供 |
| 活动时间与质量标记 | 随提交写入数据库 | 不提供 |

正式版代码、数据库、随机分组和后台不受 `demo/` 影响。
