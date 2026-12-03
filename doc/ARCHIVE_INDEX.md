# 文档与验证产物归档索引

## 2026-12-03：测试工作区残留清理

新增归档目录：`D:/project-doc-archive/rebuild_project/2026-12-03/testcase-verification-cleanup`。以下迁出已完成 SHA-256 校验；本批归档与下文 2026-12-02 批次独立。

| 原仓库及路径 | 处理 |
| --- | --- |
| 前端 `script/test-testcase-source-frontend.mjs` | 新增的单次前端验证脚本，迁出并移除其暂存项 |
| 前端 `script/verify-testcase-basis.ps1` | 新增的依据回归入口，迁出并移除其暂存项 |
| 前端 `script/verify-testcase-source-fallback.ps1` | 新增的来源回退回归入口，迁出并移除其暂存项 |
| 后端 `ras-assessment/src/test/java/com/zjsc/ras/assessment/util/TestCaseBasisRegression.java` | 新增的单次依据回归类，迁出并移除其暂存项 |
| 后端 `ras-assessment/src/test/java/com/zjsc/ras/assessment/util/TestCaseSourceRegression.java` | 新增的单次来源回退回归类，迁出并移除其暂存项 |
| 前端 `logs/testcase-basis/` | 39 个验证产物迁出 |
| 前端 `logs/testcase-source-fallback-impl/` | 177 个暂存源码、补丁、验证日志及产物迁出 |
| 前端 `logs/testcase-source-fallback-review/` | 59 个独立审核基线、日志及产物迁出 |
| 前端 `logs/testcase-source-migration-20261202/` | 19 个迁移备份、日志和临时执行文件迁出 |

本批共 301 个原文件、38044488 字节：5 个测试源文件、294 个验证/迁移文件及2个暂存区核对快照。按原仓库名分别保存在归档的 `rebuild_project/` 和 `risk_assessment_system/` 下；`manifest.json`、`SHA256SUMS.txt` 和 `README.txt` 提供校验与恢复说明。**迁移备份含业务数据，限本地私有保存，不能公开附送或加入 Git。**

生产构建、业务源码和数据库升级 SQL 保留；原有已提交测试不在本批清理范围。仅撤销上述5个新增测试文件的暂存，其余暂存项经逐条核对保持一致。没有提交、推送、连接数据库或启停服务。

以下历史文档中的测试命令与 `logs/...` 位置保留当时记录，不再是当前仓库直接可运行的入口。需要复现时先核对清单，再按原仓库相对路径恢复必要文件；不要把归档内旧业务源码覆盖回当前工作区。

---

归档批次：2026-12-02。

归档根目录：`D:/project-doc-archive/rebuild_project/2026-12-02`。

源项目：`D:/project/rebuild_project`。

历史方案、实施记录、导出物和验证证据保留追溯价值，迁出表示不再作为日常开发入口，不代表其中所有待验证事项已经关闭。归档文件保留原文和原相对目录层级。

## 一、本批迁移清单

| 原项目路径 | 归档后的相对路径 | 归档依据 |
| --- | --- | --- |
| `doc/ai-execution-record-fill-plan.md` | `doc/ai-execution-record-fill-plan.md` | 文件已明确标注历史追溯，当前实现由仍保留的执行记录补全修复文档接续。 |
| `doc/testcase-central-download-implementation.md` | `doc/testcase-central-download-implementation.md` | 2026-11-16 集中下载实施记录，配套独立验收记录一并保留在归档中。 |
| `doc/testcase-central-download-acceptance.md` | `doc/testcase-central-download-acceptance.md` | 历史独立验收及当时联调边界，与对应实施记录成组归档。 |
| `.codex/ai-test-case-issues-20261027.md` | `.codex/ai-test-case-issues-20261027.md` | 2026-10-27 问题分析及当时修复状态，由后续模块说明和修复方案接续。 |
| `.codex/ai-testcase-implementation-summary.md` | `.codex/ai-testcase-implementation-summary.md` | 2026-10-27 首期实施总结，保留历史事实。 |
| `.codex/ai-testcase-two-stage-feasibility.md` | `.codex/ai-testcase-two-stage-feasibility.md` | 文件已标注一期调研背景，后续方案已覆盖其旧流程。 |
| `.codex/ai-testcase-two-stage-plan.md` | `.codex/ai-testcase-two-stage-plan.md` | 2026-10-29 一期方案，后续 2026-11-18 方案已变更人工确认门槛等口径。 |
| `.codex/ai-testcase-20261110-feedback-review.md` | `.codex/ai-testcase-20261110-feedback-review.md` | 2026-11-13 历史评审，仍可通过本索引追溯修复台账的设计依据。 |
| `.codex/tmp-exec/` 下 13 个文件 | `.codex/tmp-exec/` 下对应路径 | 2026-10-27 临时 ZIP、Excel 和 Word 导出物，未发现项目运行或构建引用。 |
| `logs/execution-record-fill/` 下 43 个文件 | `logs/execution-record-fill/` 下对应路径 | 执行记录补全的初始回归日志、测试类、模板及导出样例。 |
| `logs/execution-record-fill-independent-review/` 下 44 个文件 | `logs/execution-record-fill-independent-review/` 下对应路径 | 独立审核及字段类型探针的验证产物。 |
| `logs/execution-record-fill-postfix-independent-review/` 下 51 个文件 | `logs/execution-record-fill-postfix-independent-review/` 下对应路径 | 补修后的独立复核产物。 |
| `logs/execution-record-fill-type-validation/` 下 73 个文件 | `logs/execution-record-fill-type-validation/` 下对应路径 | 字段类型回归、负对照、编译日志及生成文件。 |

首批：8 份 Markdown 文档、13 个临时导出文件，共 21 个文件、183785 字节。

追加：四组 `logs/` 验证产物，共 211 个文件、1482229 字节。

累计：232 个原文件、1666014 字节。项目内原 `logs/` 目录已迁出，原目录层级在归档根目录下保留。

归档目录另有 `manifest.json`、`SHA256SUMS.txt` 和 `README.md`，分别记录逐文件元数据、校验值及恢复说明；`.metadata-history/before-logs/` 保留追加 logs 前的三份元数据。首批临时目录中原有的 4 个零字节文件也原样保留，不将其视为有效导出结果。

## 二、项目内继续保留的文档

| 文件 | 保留原因 |
| --- | --- |
| `COMPONENTS_GUIDE.md` | `AGENTS.md` 指定的组件开发必读规范。 |
| `CRUD_GUIDE.md` | `AGENTS.md` 指定的 CRUD 开发必读规范。 |
| `frontend-testcases-module-guide.md` | 当前测试用例模块的维护说明。 |
| `testcase-generation-hook.md` | 当前共用生成流程及边界说明。 |
| `request-error-handling-fix-plan.md` | 本次请求错误处理工作的确认方案，保留供最终验收。 |
| `request-error-handling-fix-implementation.md` | 本次请求错误处理实施及审计记录，保留供最终验收。 |
| `ai-function-point-edit-generate-fix-plan.md` | 文件仍记有第二轮待验收事项，不仅凭日期认定失效。 |
| `ai-testcase-feedback-fix-log.md` | 文件仍记有未关闭风险；只更新归档资料的位置说明，保留原问题和状态。 |
| `ai-testcase-requirement-basis-plan.md` | 文件仍记有部署及端到端验证待办。 |
| `execution-record-feature-fill-fix-plan.md` | 仍有真实环境及实际文件验收边界。 |
| `execution-record-feature-fill-fix-implementation.md` | 与方案、独立审核记录成组保留，供后续环境验收使用。 |
| `execution-record-feature-fill-fix-review.md` | 保留最终独立审核结论及尚未核验的运行环境边界。 |

`.codex/config.toml` 为项目配置，本次不迁移、不修改。

## 三、查找与恢复

1. 将表中的归档相对路径拼接到本批归档根目录，即可找到原文件。
2. 恢复前按 `manifest.json` 中的 `sha256` 核对目标文件。
3. 将所需文件复制回源项目中的同一相对路径；如原位置已有新文件，先比较内容，勿直接覆盖。
4. 归档文档内部的历史路径保留原文；若相对引用指向项目内保留文件，应回到源项目的对应路径读取。例如执行记录补全的最新实施记录仍在源项目 `doc/execution-record-feature-fill-fix-implementation.md`，历史修复台账仍在 `doc/ai-testcase-feedback-fix-log.md`。
5. 读取旧实施记录中的 `logs/...` 证据时，以本批归档根目录为基准拼接路径；历史命令保留当时的输出位置，不代表该位置目前仍存在。

`script/verify-execution-record-fill.ps1` 未修改。直接按默认参数运行仍会在项目内重新生成 `logs/`；后续重跑可通过 `-OutputDirectory` 指定新的输出目录，避免覆盖本批归档证据。

本次只整理文档、临时导出物和验证产物，不修改业务源码，也不自动提交或推送本批归档改动。
