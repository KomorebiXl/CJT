# 精简版异步导出父会话审核记录

日期：2026-12-07。

审核对象：依据 `doc/testcase-compact-async-export-fix-plan.md` 实施的精简版测试用例后台导出修复。实施材料见 `doc/testcase-compact-async-export-implementation.md`。

## 审核结论

本轮范围内的源码审查、独立定向编译和离线回归通过。该结论不代表已发布，也不代表已执行目标项目的真实 AI、真实数据库或浏览器保存验收。

本轮已实现 compact 后台任务、完整文件独立领取、来源已有前提/步骤复用与缺项补全，以及前端多范围状态、刷新恢复和重试。原执行记录业务及详细/常规版保持既有行为；性能表宽度继续暂缓。

## 独立审核过程

父会话先保存 19 个相关文件的基线与哈希，敏感配置仅存哈希；实施中不并行修改业务源码。独立只读检查结合有证据的子代理复核，关键结论由父会话再次读取实际代码确认。

曾退回并已修正：

- 自动领取在文件响应返回后再次检查原入口，避免切页/换项目后弹旧文件。
- 重新生成确认前后与 store 公开操作校验条目归属，避免换账号后旧确认触发新任务。
- 提交响应丢失恢复 running/ready 时保留有效意图，正确承认已就绪文件。
- 新提交待确认期间按范围 current 恢复，避免误查旧 T1 而遗漏 T2；提交意图在 POST 前持久化，覆盖刷新窗口。
- 明确未受理的 46001 错误与受理结果未知分开，队列拒绝后旧文件仍能领取、可主动重试。
- 缺项统计依据最终字段合并结果，不沿用 AI 原始两项成功率误报。
- 损坏元数据及孤儿文件纳入安全清理与失败重试，仅处理服务端形状的任务 ID 和固定后缀。
- 新任务入口避让原 AI 浮卡，不通过提高层级互相遮挡。
- 无增量类型检查暴露的 scope 宽窄类型不一致，修复为运行时校验后明确构造合法范围，未用断言跳过检查。

## 父会话独立验证

所有以下命令均实际执行，最终 exit=0。故障注入日志含预期 ERROR，不代表测试失败。

| 验证 | 结果 |
| --- | --- |
| 当前后端源码定向编译 | 12 个生产源码及 5 个回归源码在新隔离 classes 中编译通过 |
| CompactTestCaseDownloadRegression | 3531 项断言通过 |
| CompactTestCaseExportTaskRegression | 63 项本类断言通过 |
| ExecutionRecordFillRegression | 2495 项断言通过 |
| ExecutionRecordFieldTypeRegression | 1092 项断言通过 |
| ExecutionRecordAsyncRegression | 147 项断言通过 |
| LegacyScopeDownloadModeRegression | 另行编译该回归并运行，3332 项断言通过 |
| 前端四组契约/渲染/store/API 回归 | 79 项测试通过 |
| 父会话另写的受控异步边界回归 | 7 项测试通过 |
| vue-tsc 无增量检查 | `-p tsconfig.app.json --noEmit --incremental false` 通过 |

父会话独立的后端验证共 10660 项计数断言；不将共享 fixture 的额外检查混入新增任务的 63 项本类计数。

独立 7 项边界回归实际加载真实 Pinia store，API、文件保存及时间由受控替身提供；另真实加载明确拒绝判别函数和范围/快照工具。覆盖下载等待期间入口失效、旧条目换账号、丢 POST 后直接恢复 ready、T2 不确定恢复、catch 后刷新、POST 仍挂起时刷新、明确拒绝后领取旧文件并重新提交。

独立日志与脚本在 `logs/testcase-compact-async-parent-review/`：

- `verify-current-source.ps1`、`backend-independent.log`、`verification/*Regression.log`。
- `frontend-audit.test.mjs`、`frontend-audit.log`、`frontend-all.log`、`typecheck.log`。
- `verified-source-before.json`、`verified-source-after.json`：独立编译/回归期间 20 个相关 Java 源码哈希一致。
- `baseline-comparison.json`、`check_baseline.py`：保护的配置和执行记录既有业务文件保持原样。

前端生产构建、定向 ESLint/Prettier、Vue 行数检查，以及代表性 DOCX 渲染的实施方证据见实施记录及 `logs/testcase-compact-async-20261207/`。这些渲染不冒充本轮 Word/WPS 或真实浏览器布局验收。

## 交付与环境边界

- 代码仍在共享 `liaoyq` 工作目录；未替用户提交、推送、部署、启动或重启服务。既有暂存状态不擅自重置。
- 发布必须配套更新前后端并刷新页面。新的 compact 请求应先提交/查询 `exportTasks`，文件 ready 后按 taskId 领取；仅重启旧后端产物或使用旧缓存页面不能验收新流程。
- 当前为单后端实例的任务元数据和私有文件实现，多实例需另行明确共享存储与路由。服务重启恢复有效成品，进行中任务明确中断，不声称自动续跑付费 AI。
- 未调用真实模型、修改真实项目结果或执行会重建首轮结果的生成接口。目标项目长耗时、真实模型内容与最终浏览器保存仍需在获准环境验收。
- 本机旧性能有内容样本的 Word 15 兼容性属于已确认基线；本轮未修改模板/表宽或宣布该问题已解决。
