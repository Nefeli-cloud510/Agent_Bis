# 购物智能体实验平台

本项目实现八组购物智能体实验：参与者完成一次固定内容的模拟购物体验、选择一款商品并填写当前 17 题问卷；正式提交写入 PostgreSQL，研究人员登录后台查看统计、样本详情并导出 CSV。

当前版本：材料 `flow-v5`，问卷 `flow-17-v2`。项目不接入真实大模型、不读取真实聊天、不跳转真实电商、不发生真实付款。

## 核心功能

- 固定八组：`remind`（1/0）、`scope`（recent/all）、`goods`（laptop/bag）均由统一配置 `src/config/study-config.json` 提供。
- 六步研究流程：知情同意 → 模拟聊天记录 → 权限告知 → 购买任务 → 购物助手推荐与商品单选 → 17 题问卷 → 结束页；八组全部经过权限告知页。
- `scope` 只控制权限告知页范围文案；`remind` 只控制推荐回复中的提醒文案。
- 同意后才在服务端创建匿名编号并分组；预试和正式入口每八个新编号覆盖 G1–G8 各一次，下一批重新打乱。
- 当前问卷固定题号为 `q01`–`q07` 与 `q12`–`q21`；原 `q08`–`q11` 只作为旧 `flow-21-v1` 记录字段保留，新提交保持为空。题组顺序只随机一次并保存为 `FR` 或 `RF`：`FR` 为契合度 Q05–Q06 在前，`RF` 为隐私风险 Q03–Q04 在前；Q12=0、Q13=9 均按有效答案处理。
- 未提交答案、商品选择和页面活动日志只暂存在当前标签页 `sessionStorage`；数据库仅保存匿名会话、分组和步骤元数据，不保存未提交草稿。确认退出会删除未提交会话并清空草稿。
- 提交在服务端校验会话、步骤、商品、题组顺序和答案编码；以会话和匿名编号唯一约束实现幂等，连点或断网重试只生成一份答卷。
- 管理后台 `/admin`、全部管理员 API 与 CSV 导出均执行服务端鉴权；支持按模式、阶段、材料版本、组别、remind、scope、goods 筛选。
- CSV 使用 UTF-8 BOM、固定字段顺序、CRLF、标准引号转义，并对以 `= + - @` 等开头的单元格做公式注入防护。
- `demo/` 为 GitHub Pages 静态界面演示版，仅供查看交互，不写入数据库、不含后台与导出。

## 八组映射

| 组别 | remind | scope | goods |
| --- | --- | --- | --- |
| G1 | 1 | recent | laptop |
| G2 | 1 | recent | bag |
| G3 | 1 | all | laptop |
| G4 | 1 | all | bag |
| G5 | 0 | recent | laptop |
| G6 | 0 | recent | bag |
| G7 | 0 | all | laptop |
| G8 | 0 | all | bag |

数据库中的条件编码为 `remind=1/0`、`scope=1/2`、`goods=1/2`；原始 CSV 按需求导出为 `recent/all` 与 `laptop/bag`。完整文案对照见 [材料对照表](docs/material-mapping.md)。

## 入口与数据隔离

| 入口 | 用途 | 分组方式 | 数据写入 |
| --- | --- | --- | --- |
| `/demo` | 演示、教研展示 | 可自由切换 G1–G8 | 仅模拟完成，不写 `submissions` |
| `/test`、`/test?group=N` | 开发联调、测试验证 | 可指定 G1–G8 | 真实写入，`mode=test` |
| `/pilot` | 预试 | 服务端每八人平衡随机分组 | 真实写入，`mode=pilot`、`collection_phase=pilot` |
| `/formal` | 正式实验 | 服务端每八人平衡随机分组 | 真实写入，`mode=formal`、`collection_phase=formal` |
| `/start` | 按 `COLLECTION_PHASE` 分流 | 继承当前阶段 | `dev` 转到测试入口；`pilot/formal` 进入对应正式流程 |
| `/admin` | 研究管理后台 | 管理员登录 | 只读统计与导出，不提供改答或删除答卷入口 |

正式和预试入口不显示切组条、返回选组链接或开发说明。固定组预览接口只在开发模式或管理员显式开启 `ALLOW_GROUP_PREVIEW=true` 时可用，不能从公开 URL 强制正式参与者进入指定组。

## 本地运行

要求 Node.js 22+、pnpm 11。项目自带嵌入式 PostgreSQL 启动脚本，默认数据库地址为 `127.0.0.1:55432/d_demo`。

```powershell
pnpm install --frozen-lockfile
pnpm db:start
$env:DATABASE_URL = "postgres://postgres:postgres@127.0.0.1:55432/d_demo"
$env:ADMIN_USERNAME = "admin"
$env:ADMIN_PASSWORD = "LocalDevAdmin!2026"
pnpm db:migrate
pnpm dev
```

访问 `http://localhost:3000/start`。开发模式默认 `COLLECTION_PHASE=dev`，也可直接访问：

- 演示入口：`http://localhost:3000/demo`
- 指定组测试：`http://localhost:3000/test`
- 预试入口：`http://localhost:3000/pilot`
- 正式入口：`http://localhost:3000/formal`
- 管理后台：`http://localhost:3000/admin`

本地管理员账号只用于开发验证；生产环境必须通过环境变量设置独立强密码和 `APP_SECRET`。

## 环境变量

| 变量 | 说明 |
| --- | --- |
| `DATABASE_URL` | PostgreSQL 连接串；生产必填 |
| `APP_SECRET` | 管理员 JWT 签名密钥；生产必填，建议使用 `openssl rand -hex 32` 生成 |
| `ADMIN_USERNAME` / `ADMIN_PASSWORD` | 迁移时写入或更新 `admin_users`；生产不要使用公开默认值 |
| `COLLECTION_PHASE` | `dev` / `pilot` / `formal`；控制 `/start` 分流，生产默认 `formal` |
| `ALLOW_GROUP_PREVIEW` | 生产保持 `false`；仅管理员预览需要时显式设为 `true` |
| `PUBLIC_SITE_URL` | 公开站点地址，用于部署配置记录 |
| `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` / `APP_PORT` | Docker Compose 使用 |

完整模板见 [.env.example](.env.example)。不要把真实 `.env`、数据库密码或管理员令牌提交到 Git。

## Docker Compose 部署

项目优先提供带持久数据库卷的 Docker Compose 配置。PostgreSQL 数据保存在命名卷 `study_pgdata`，应用容器启动前自动执行 `node scripts/migrate.mjs`。

```bash
cp .env.example .env
# 编辑 .env：填写 POSTGRES_PASSWORD、APP_SECRET、ADMIN_PASSWORD 和域名
docker compose up -d --build
```

默认映射 `APP_PORT=3000`。域名、HTTPS、反向代理、备份和恢复见 [部署与备份说明](docs/deployment-and-backup.md)。

## 测试与验证

```powershell
pnpm typecheck
pnpm lint
pnpm test
$env:PLAYWRIGHT_CHANNEL = "chrome"
pnpm test:e2e
pnpm build
```

静态演示版自检：

```powershell
# 先在仓库根目录用静态服务器托管 demo/ 到 http://127.0.0.1:8866/
node demo/scripts/verify-demo.mjs
```

当前测试结果、媒体证据和未验收项见 [验证记录](docs/verification.md)。`outputs/flow-v4/` 下的八组导出和录屏是上一版 `flow-21-v1` 的历史证据，保持原版本；当前 `flow-17-v2` 的独立验证记录见同一文档。

## 交付文档

- [材料对照表与版本规则](docs/material-mapping.md)
- [数据字典与 CSV 字段说明](docs/data-dictionary.md)
- [内部研究说明与统计解释边界](docs/research-notes.md)
- [部署、域名、HTTPS、备份与恢复](docs/deployment-and-backup.md)
- [冲突、缺失文件与待确认事项清单](docs/conflicts-and-typos.md)
- [测试与验证记录](docs/verification.md)
- [GitHub Pages 静态演示版说明](demo/README.md)

## 当前边界

- 分组、问卷和后台已经接入真实 PostgreSQL；未提供云服务器、域名和 HTTPS 证书时，只完成本地或 Compose 可运行版本，不宣称已上线公网。
- 微信内置浏览器尚未实机走查；桌面和手机端录屏均为 Chrome / Playwright 模拟，不等同于微信实机验收。
- 知情说明未虚构预计时长；应在 17 题版本试填完成后据实更新。
- 旧 15 题与旧 21 题答卷保持原版本和原题号，不回填为当前 17 题字段；后台默认只显示 `flow-v5`，切换版本后才可查看旧版。
