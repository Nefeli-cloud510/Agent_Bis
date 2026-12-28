# 数据字典与 CSV 字段说明

本文档说明 `flow-v4` / `flow-21-v1` 的数据存储、原始答卷 CSV、分组摘要 CSV 和变量说明表。数据库迁移位于 `db/migrations/`。

## 数据库表

| 表 | 作用 | 是否包含未提交答案或活动日志 |
| --- | --- | --- |
| `material_versions` | 材料版本登记（`flow-v1` 至 `flow-v4`） | 否 |
| `questionnaire_versions` | 问卷版本登记（`flow-15-v1`、`flow-21-v1`） | 否 |
| `participant_sessions` | 匿名参与编号、会话令牌哈希、绑定组别、模式、当前步骤、题组顺序、起始与提交时间 | 否；不存答案、商品选择或停留日志 |
| `group_assignment_slots` | 预试/正式入口的八人平衡组别槽位 | 否 |
| `participant_counters` | 按 `mode` 生成递增匿名编号 | 否 |
| `submissions` | 已确认持久化的完整答卷、过程摘要和版本号 | 仅完整提交 |
| `admin_users` | 管理员账号和 bcrypt 密码哈希 | 否 |

浏览器端暂存使用 `sessionStorage` 的 `ds_*` 键：答案、商品选择、活动时间、页面访问摘要、同意幂等键和推荐交互日志。刷新当前标签页可恢复；确认退出会调用 `/api/exit` 删除未提交会话并清空这些键。

## 原始答卷 CSV

管理员通过 `GET /api/admin/export/raw` 导出。默认只导出当前材料版本 `flow-v4`，可用 `version=all` 或具体版本显式查看历史版本；`mode=test`、`pilot`、`formal` 分开筛选。完整答卷每份一行，未提交或主动退出记录不在 `submissions` 表和导出中。

固定字段顺序：

```text
id, mode, version, questionnaire_version, group, remind, scope, goods,
choice, block_order, q01, q02, q03, q04, q05, q06, q07, q08, q09, q10,
q11, q12, q13, q14, q15, q16, q17, q18, q19, q20, q21, status,
started_at, submitted_at, duration_s, permission_page_shown,
collection_phase, total_active_ms, consent_active_ms, history_active_ms,
permission_active_ms, task_active_ms, recommendation_active_ms,
questionnaire_active_ms, page_visits, quality_flags
```

### 标识、设计与版本

| 字段 | 类型 | 取值 / 含义 | 缺失规则 |
| --- | --- | --- | --- |
| `id` | 文本 | 匿名编号：测试 `T-`、预试 `P-`、正式 `F-`、旧版可能为 `L-` | 提交必有；不含姓名、手机号或设备标识 |
| `mode` | 文本 | `test` / `pilot` / `formal` / `legacy` | 提交必有；用于数据隔离 |
| `version` | 文本 | 材料版本，当前为 `flow-v4` | 提交必有 |
| `questionnaire_version` | 文本 | 问卷版本，当前为 `flow-21-v1` | 提交必有 |
| `group` | 文本 | `G1`–`G8` | 提交必有；来自服务端绑定组别 |
| `remind` | 整数 | `1=有提醒`；`0=无提醒` | 提交必有 |
| `scope` | 文本 | `recent=仅最近一次会话`；`all=全部历史会话` | 提交必有 |
| `goods` | 文本 | `laptop=笔记本电脑`；`bag=电脑包` | 提交必有 |
| `choice` | 文本 | 最后选择的 `A` / `B` / `C` | 新版提交必有；旧版为空 |
| `block_order` | 文本 | `FR=Q06–Q08 在前`；`RF=Q09–Q11 在前` | 新版提交必有；旧版为空 |

组别映射固定如下：G1=`1/recent/laptop`，G2=`1/recent/bag`，G3=`1/all/laptop`，G4=`1/all/bag`，G5=`0/recent/laptop`，G6=`0/recent/bag`，G7=`0/all/laptop`，G8=`0/all/bag`。条件字段由服务端配置写入，不能通过 URL、请求体或问卷答案改变。

### 21 题原始回答

| 字段 | 类型 | 编码 | 缺失规则 |
| --- | --- | --- | --- |
| `q01`–`q05` | 整数 | 1=非常不同意；2=不同意；3=既不同意也不反对；4=同意；5=非常同意 | 新版必答；空值保持为空，不补 0 |
| `q06`–`q08` | 整数 | 同上，契合度题组；题组顺序由 `block_order` 记录 | 新版必答；空值不补 0 |
| `q09`–`q11` | 整数 | 同上，风险题组；题组顺序由 `block_order` 记录 | 新版必答；空值不补 0 |
| `q12` | 整数 | 是=1；否=0；记不清=9 | 0 和 9 都是有效答案，不是缺失值 |
| `q13` | 整数 | 仅最近一次会话=1；全部历史会话=2；记不清=9 | 9 是有效答案，不是缺失值 |
| `q14`–`q20` | 整数 | 1–5 五点评分 | 新版必答；空值不补 0 |
| `q21` | 整数 | 从未=1；不到每月一次=2；每月一至三次=3；每周一至三次=4；每周四次及以上=5 | 新版必答；空值不补 0 |

题目原文、顺序与选项见 [材料对照表](material-mapping.md) 和后台导出的变量说明表。`q12`、`q13`、`q21` 在数据库 `submissions` 中有对应检查约束；服务端提交校验也逐一检查 21 个固定题号。

### 状态、时间与过程摘要

| 字段 | 类型 | 定义 |
| --- | --- | --- |
| `status` | 文本 | 完整提交为 `complete` |
| `started_at` | ISO 8601 时间 | 同意后创建参与会话的时间；数据库为 `TIMESTAMPTZ`，导出为 UTC `Z` 时间 |
| `submitted_at` | ISO 8601 时间 | 服务端事务确认写入的时间；导出带时区 |
| `duration_s` | 整数秒 | `round(total_active_ms / 1000)`；旧版若没有 `duration_s` 则按 `total_active_ms` 换算 |
| `permission_page_shown` | 布尔 | `flow-v4` 八组均为 `true`；旧版保持原值，不回填 |
| `collection_phase` | 文本 | `dev` / `pilot` / `formal`；新数据优先用 `mode` 区分，字段保留兼容 |
| `total_active_ms` | 整数毫秒 | 六个实际步骤 `*_active_ms` 之和；页面可见且窗口获得焦点时累计，隐藏或失焦暂停 |
| `consent_active_ms` | 整数毫秒 | 知情同意页活动时间 |
| `history_active_ms` | 整数毫秒 | 模拟聊天记录页活动时间 |
| `permission_active_ms` | 整数毫秒或空 | 权限告知页活动时间；`flow-v4` 八组均记录。旧 `flow-v1` 无提醒组未展示权限页时为 `null`，不与“展示但停留为零”混淆 |
| `task_active_ms` | 整数毫秒 | 购买任务页活动时间 |
| `recommendation_active_ms` | 整数毫秒 | 购物助手对话与推荐页活动时间 |
| `questionnaire_active_ms` | 整数毫秒 | 21 题问卷页活动时间 |
| `page_visits` | JSON 数组文本 | 实际访问页面、进入/离开时间和该次访问活动时间；最多保留 300 条 |
| `quality_flags` | JSON 数组文本 | 服务端生成的质量提示，只提示，不自动剔除或修改 |

活动时间的定义是“页面可见且窗口处于聚焦状态时累计”；它不等同于认真阅读，也不能单独证明参与者理解了材料。后台页面的时间显示使用 `Asia/Shanghai` 时区；CSV 中保留带时区的 ISO 时间，便于跨系统无损读取。

### 质量提示标签

| 标签 | 触发条件 |
| --- | --- |
| `activity_data_missing` | 提交请求未提供活动时间对象 |
| `very_fast_submission` | `total_active_ms < 15000` |
| `extreme_total_duration` | `total_active_ms > 4 小时` |
| `permission_page_below_500ms` | 权限页已展示且 `permission_active_ms < 500` |
| `uniform_answers` | 21 个答案数值全部相同 |

标签只作提醒，不自动判错、剔除样本或改变统计分母。尤其是 `uniform_answers` 不代表无效答案，`permission_page_below_500ms` 也不代表参与者没有看到权限页。

## 分组摘要 CSV

`GET /api/admin/export/group-summary` 导出八组描述统计。无论当前是否有提交，都明确输出八组行，并显示真实的 `n=0`，不使用示例数据。

固定基础列为 `group, remind, scope, goods, n`；有筛选时附加 `mode`、`version`。随后：

- 对 18 道评分题（Q01–Q11、Q14–Q20）逐题输出 `qXX_mean` 与 `qXX_sd`；标准差使用 PostgreSQL `stddev_samp`，少于 2 个有效值时保持空值。
- 对 Q12 输出 `q12_1_n, q12_0_n, q12_9_n`；对 Q13 输出 `q13_1_n, q13_2_n, q13_9_n`；对 Q21 输出 `q21_1_n` 至 `q21_5_n`。
- 不自动把题目合成为总分，也不把分组差异解释为因果结论。

## 变量说明表 CSV

`GET /api/admin/export/variable-dictionary` 固定列为 `field, type, encoding, missing, note`。其中 `note` 写入固定题号对应原文、组别映射和当前版本说明，`encoding` 写入 0/9 等有效编码，防止将缺失值误补为零。

## CSV 格式与跨软件读取

- 所有导出使用 UTF-8 BOM（字节 `EF BB BF`）与 CRLF 行结束符，中文、逗号、引号和换行由 RFC 4180 风格引号转义。
- 数值题、时长、组别编码等保持原始数值或固定文本，空值保留空单元格，不补 0。
- 若单元格以 `=`、`+`、`-`、`@`、制表符或回车开头，导出器会前置单引号，防止电子表格公式注入。
- Excel 可直接识别 UTF-8 BOM 中文与数值列。Stata 14+ 可用 `import delimited "...csv", encoding("utf-8") varnames(1) case(preserve)` 读取；`id`、`mode`、`version` 等文本列和 `q01`–`q21` 数值列类型清楚，空值保持 Stata 缺失值。
- 原始 CSV 中的 `page_visits` 和 `quality_flags` 是 JSON 数组文本；Stata 导入后可保留为字符串列，后续需要时再解析。

## 旧版兼容

旧 `flow-v1` / `flow-v3` 的 15 题答卷不会被改写为 `flow-v4`。旧记录没有 `q16`–`q21`、`choice` 或 `block_order` 时导出为空；旧 `permission_page_shown=false` 与 `permission_active_ms=null` 保持原样。后台默认只统计和导出当前版本，必须显式选择旧版本或 `version=all` 才能查看。
