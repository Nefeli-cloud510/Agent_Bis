# 测试与验证记录

验证日期：2026-12-28

版本：材料 `flow-v4`、问卷 `flow-21-v1`

环境：Windows / PowerShell；Node.js 24.19.0；pnpm 11.19.0；Next.js 16.5.3；本地嵌入式 PostgreSQL `127.0.0.1:55432/d_demo`；Playwright Chrome；生产构建通过 `next start -p 3102` 运行。Docker Compose 配置文件与迁移已检查，但当前未连接真实云服务器执行公网部署。

## 自动化检查

| 检查 | 命令 / 脚本 | 结果 |
| --- | --- | --- |
| TypeScript | `pnpm typecheck` | 通过，0 错误 |
| ESLint | `pnpm lint` | 通过，0 错误 0 警告 |
| 单元测试 | `pnpm test` | 8 个文件，40 个测试全部通过 |
| Playwright E2E | `pnpm test:e2e` | 19 个测试全部通过（1.8 分钟） |
| 生产构建 | `pnpm build` | 通过，31 个页面/路由生成成功 |
| 生产 UI 走查 | `node scripts/verify-ui.mjs` | 通过；桌面/375px 商品卡、21 题、无研究术语与横向溢出检查通过 |
| 静态演示检查 | `node demo/scripts/verify-demo.mjs` | 215 / 215 通过，浏览器页面错误 0 |
| 八组真实证据 | `node scripts/collect-v4-evidence.mjs` | 通过；8 条测试答卷、3 份 CSV、对比截图与 2 段录屏生成成功 |

## E2E 覆盖结果

`pnpm test:e2e` 的 19 项全部通过，覆盖：

1. 未登录访问后台会跳转登录页，原始/摘要/变量字典导出与固定组预览接口返回 401；
2. 刷新、回退、直接访问后续 URL 不会跳步或重新分组；
3. 知情同意接口以 `idempotencyKey` 幂等，重复请求保持同一会话和指定测试组别；
4. 断网时显示真实失败，恢复网络重试只产生一条答卷；
5. 连续点击提交与超时重试只写入一条完整答卷；
6. 确认退出清空 `sessionStorage`、删除未提交会话且不进入完整答卷导出；
7. `/demo` 可模拟完成，但不写入 `submissions`；
8. 后台默认只统计/导出 `flow-v4`；旧 15 题记录不混入，显式选择旧版本可查看；
9. `/formal` 八个全新匿名编号的组别恰为 G1–G8 各一次；
10. G1–G8 均完成真实流程并写入 `mode=test`，组别、remind、scope、goods、choice、permission 字段和材料版本匹配；
11. 375px 手机端电脑包全流程无横向滚动、商品卡单列、长选项纵排且点击区域达标；
12. 同时抽取 FR 与 RF 答卷，填入 Q06=1/2/3、Q09=5/4/3、Q12=0、Q13=9 后，数据库与 CSV 按固定题号导出完全一致。

## 生产模式八组证据

输出目录：`outputs/flow-v4/`

- 原始答卷：`flow-v4-test-8groups.csv`
- 分组描述统计：`flow-v4-test-group-summary.csv`
- 变量说明表：`flow-v4-variable-dictionary.csv`
- 机器可读证据摘要：`flow-v4-test-evidence.json`
- 权限/推荐对照截图：`screenshots/G1-permission.png`、`G1-recommendation.png`、`G3-permission.png`、`G3-recommendation.png`、`G5-permission.png`、`G5-recommendation.png`、`G7-permission.png`、`G7-recommendation.png`
- 其他截图：电脑包全流程各页面、手机推荐/问卷/结束页、G2 电脑包对照
- 录屏：`videos/desktop-bag-full-flow.webm`、`videos/mobile-full-flow.webm`

本次八条测试记录均为 `mode=test`、`material_version=flow-v4`、`questionnaire_version=flow-21-v1`、`choice=C`、`status=complete`、`permission_page_shown=true`：

| 匿名编号 | 组别 | remind | scope | goods | block_order | permission_active_ms |
| --- | --- | --- | --- | --- | --- | --- |
| T-000124 | G1 | 1 | recent | laptop | FR | 315 |
| T-000125 | G2 | 1 | recent | bag | RF | 403 |
| T-000126 | G3 | 1 | all | laptop | RF | 338 |
| T-000127 | G4 | 1 | all | bag | RF | 403 |
| T-000128 | G5 | 0 | recent | laptop | FR | 335 |
| T-000129 | G6 | 0 | recent | bag | RF | 404 |
| T-000130 | G7 | 0 | all | laptop | RF | 335 |
| T-000131 | G8 | 0 | all | bag | FR | 402 |

脚本校验点：八组各一条；Q12=0 被接受；Q13=9 被接受；Q06–Q08=1/2/3 与 Q09–Q11=5/4/3 在 FR/RF 中均按固定题号导出；Q21=5；所有时间带 UTC 时区；`duration_s` 为整数秒；原始 CSV 表头顺序固定且无空值。

## CSV 与跨软件格式检查

对生产服务通过管理员接口实际导出的三份 CSV 再次检查：

- 均以 UTF-8 BOM `EF BB BF` 开头，使用 CRLF；变量说明表 39 行中文内容可正常 UTF-8 解码；
- 原始 CSV 为 8 行数据 + 1 行表头，共 46 列；分组摘要为 8 行、54 列；变量说明表为 39 行、5 列；
- 使用 bundled Python / pandas 以 `utf-8-sig` 读取，Q01–Q21、`duration_s`、`total_active_ms`、`permission_active_ms` 等 24 个数值列均识别为整数数值类型；
- Q12 保持 0、Q13 保持 9，没有把 0/9 当缺失值，也没有把空值补 0；
- 文本单元格已做电子表格公式注入前缀处理，逗号、引号和换行按 CSV 规则转义。

本机未安装 Microsoft Excel、LibreOffice 或 Stata 原生客户端，因此没有把 pandas 读取结果表述为原生 Excel/Stata 实机导入。文件格式、BOM、编码、分隔符和数值列均已按 Excel/Stata 兼容 CSV 标准生成；如课程提交必须有原生软件截图，需在装有 Excel 或 Stata 的机器上打开三份 CSV 补做一次界面验收。

## 数据持久化、鉴权与后台

- 生产服务 `next start` 停止并重新启动后，数据库中 8 条 `flow-v4` 测试答卷仍完整存在；
- 重启后未登录请求 `/api/admin/export/raw` 仍返回 401；管理员登录返回 200，当前版本原始导出为 1 行表头 + 8 行数据；
- 生产环境 `ALLOW_GROUP_PREVIEW=false` 时，已登录管理员请求 `/api/admin/preview` 返回 403；
- 浏览器登录 `/admin` 后，后台显示 `flow-v4 / flow-21-v1`、8 条样本编号 T-000124 至 T-000131 和 Q21 统计；
- 打开样本详情可看到选择 C 款、`block_order`、权限页展示与活动时间摘要。
- 非 UUID 的样本详情路径会在查询数据库前显示 404 页面，不会向 PostgreSQL 传入非法 UUID；对应单元测试已覆盖。

## 当前本地数据库状态与旧版数据

验证结束时本地数据库 `d_demo` 状态：

- `submissions`：8 条 `mode=test`、`flow-v4`、`flow-21-v1`；`pilot=0`、`formal=0`、`legacy=0`。
- `participant_sessions`：8 条已完成的测试会话；另有 19 条 `mode=legacy` 的未提交旧版会话（历史残留，分别为 history/permission/recommendation/questionnaire 步骤）。
- **没有旧版已提交答卷**。这 19 条旧版未提交会话不进入完整答卷导出，也未回填为新版权限页数据；本轮没有删除这些历史会话。

## 媒体与手机端结论

- 已提供电脑包桌面全流程录屏、手机全流程录屏、G1/G3/G5/G7 权限页与推荐页对照截图，以及手机推荐/问卷截图。
- 桌面端三张商品卡对齐；手机 375px 端为单列，长选项纵排，页面无横向滚动。
- 以上录屏和手机截图均来自 Chrome / Playwright 模拟，不等同于真实手机微信内置浏览器验收；**微信内置浏览器实机全流程仍待验收**。

## 尚未完成的外部验收

1. 云服务器、域名、HTTPS 证书与公网持久数据库部署（未提供账号/域名，本报告不声明已上线）；
2. 微信内置浏览器真实手机走查；
3. 21 题版本试填后确定实际预计时长，并升级材料版本更新知情说明；
4. 若要求原生 Excel/Stata 界面打开截图，需在安装了相应软件的机器上补做。
