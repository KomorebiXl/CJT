# 精简版测试用例后台导出实施记录

日期：2026-12-07。状态：**实施完成待审核**。权威方案为 `doc/testcase-compact-async-export-fix-plan.md`；源会话独立审核，本记录不代替最终验收。

## 本次行为

功能性等入口选择精简版后，短请求受理后台任务，显示真实阶段、批次及复用行数，完成后独立领取 DOCX/ZIP。原先十余分钟 AI 工作不再占用前端100秒下载连接；没有扩大原下载超时解决问题。详细版/常规版继续同步下载，首轮执行记录生成业务不变。

同用户同完整规范化范围的 queued/running 请求复用任务；范围包括项目、scope、特性、子特性、子系统、compact版本及内容模式。不同范围独立排队；1 worker、4等待项，拒绝策略不退回 HTTP 线程。新意图遇到历史ready先展示“下载现成文件/重新生成”，明确重新生成需确认。

后台使用认证请求捕获的用户ID和操作人，通过 report 显式传递到现有补全器，不读取 worker 的 HTTP SecurityContext。只读生成服务不调用 ExecutionRecordExportService.generateToFile，不删除或重建结果、不写计划/结果表、不新增围绕AI的长事务。共享源原有短只读快照事务仍沿用。

共享来源循环以 itemRef 保存 precondition/step，完整行不送补全器；部分已有只填缺失值，已有原文保留。最终合并后统计 incompleteRows，AI失败不会覆盖已有字段，基础设施/运行截止异常穿透AI降级。没有读取 expansionJson 做一对多隐式合并，没有更改提示词、模型配置及AI批次并发。

## 最终接口与生命周期

前缀 `/asset/acceptance/result/aiTestCase/exportTasks`：

| 方法 | 路径               | 语义                                           |
| ---- | ------------------ | ---------------------------------------------- |
| POST | 空路径             | 受理/复用active任务，JSON显式compact和内容模式 |
| GET  | /current           | 按完整规范化范围查当前用户最新任务             |
| GET  | /{taskId}          | 绑定subjectId、owner、taskId查状态             |
| GET  | /{taskId}/download | 绑定subjectId、taskId领取完整成品              |

所有HTTP入口沿用 `acceptance:result:aiTestCase:download` 权限；创建/执行/查询/领取复用项目成员校验。子系统校验属于当前项目，文件名来自服务端。空字符串过滤字段与省略等价。明确未受理错误码为46001；网络响应未知保留待确认状态，不能自动重复POST。

快照含完整范围、状态、phase、completedBatches、reusedRows、pendingRows、incompleteRows、实际文件名/MIME、创建/开始/更新时间、sourceReadAt、sourceFingerprint及expiresAt。pendingRows是已发现需补全的累计行数，不声称是扫描完毕的总量，不显示百分比。sourceFingerprint由本次普通特性实际读取的itemRef/sourceVersion汇总；不代表文档、截图及所有配置的全表强一致版本。

私有目录默认 `${java.io.tmpdir}/ras-testcase-compact-exports`，可用 `testcase-compact.export-directory` 配置，禁止置于公开profile目录。随机32hex taskId派生路径、目录进程锁、part完整写出/关闭/包校验/改名后才ready。输出纯化为writer.produce，HTTP包装复用同一字节生产逻辑；bundle两条目来自一次装配，blank使用独立副本和原executionBlanker/finish清理。

运行截止配置 `testcase-compact.max-runtime-minutes` 默认120分钟，在阶段/批次之间与发布前检查，单批仍用现有模型超时。ready文件就绪起24小时保留，记录额外保留24小时。重启恢复有效ready；queued/running变中断failed，不自动重跑AI。坏properties和孤儿产物仅按已校验32hex文件名及固定后缀清理，不信元数据路径，Windows占用等清理异常下轮重试。领取打开文件后释放任务锁再传输，断连保留成品。

这是单后端实例实现；同目录JVM锁防误用。多实例共享调度、分布式防重及共享产物不在本轮范围，发布前须核实路由/实例拓扑。

## 前端恢复与审核反馈修正

公共hook精简版分流到独立多范围Pinia store；返回 `task-accepted`、`download-triggered`、`not-started`，提交成功不再表示下载完成。全局ScDialog/ScButton面板挂layout，收起/切页不取消后台任务，显示原项目、范围、模式、生成时间和实际进度。新入口左下停靠，680px以下左上停靠，与右下AI浮卡避让；只做静态CSS几何检查，未执行真实浏览器布局验收。

每范围串行两秒轮询，连续五次失败停自动查询，提供恢复按钮；查询错误不等于后台失败。sessionStorage分用户保存taskId/范围/必要显示信息，不保存token/Blob/可信ready。观察实际user.name和token，登出换账号清计时器、取消下载、递增epoch，旧entry在start/query/download均被拒绝，迟到响应不落盘。

自动意图在await前消费，自动与手动领取共用taskId锁；自动文件响应返回后、downloadFile前再次核对入口guard，入口失效改为全局手动领取。领取失败可重下，不重跑AI；恢复ready不自动保存。响应校验完整ZIP中央目录和DOCX/双DOCX模式、扩展名，沿用Content-Disposition命名，不保存JSON/空Blob/错误页。

提交意图在POST前持久化submissionPending及previousTaskId；即使服务端受理但POST还挂起就刷新，也用current恢复新任务。响应丢失恢复running/ready保留本次自动意图；T2待确认期间不退查旧T1编号。明确46001拒绝恢复旧任务可领和手动再提交，并保留真实错误文本。以上覆盖源会话两轮P1/P2反馈；未修改父审核脚本。

## 增量文件清单与基线保护

前端根 `D:/project/rebuild_project`：

- 新增 `src/api/projectProcess/testCaseExport-api.ts`：四任务接口、明确拒绝码识别。
- 新增 `src/store/modules/test-case-export-task-store.ts`：多范围状态/恢复/轮询/身份/领取控制。
- 新增 `src/utils/testCaseExportTask.ts`：规范化范围、快照核验、产物包格式校验。
- 新增 `src/components/TestCaseExportTasks/index.vue`：全局面板与任务操作。
- 修改 `src/hooks/useTestCaseDownload.ts`、`src/utils/testCaseDownload.ts`、`src/types/projectProcess/testCases.d.ts`：统一分流与明确返回类型。
- 修改 `src/layout/index.vue`、`src/components.d.ts`：挂载与自动生成组件声明。
- 修改 `src/views/projectProcess/testCases/components/TestCaseDownloadDialog.vue`：后台生成提示和提交文案。
- 新增 `script/testcase-export-task.test.mjs`、`script/verify-testcase-compact-async.ps1`；修改既有contract/render测试及 `script/testcase-render-harness.mjs` 适配新语义，原旧版断言保留。
- 更新 `doc/testcase-download-versions-contract.md`（原有未提交内容逐字节保留后追加）；新增本实施记录。方案文档为输入交接，非本次实施新增成果。

后端根 `D:/project/risk_assessment_system`，以下相对 `ras-assessment/src/main/java/com/zjsc/ras/assessment`：

- 新增 `domain/dto/TestCaseExportRequest.java`、`CompactTestCaseExportReport.java`：范围契约、来源指纹和合并缺项报告。
- 新增 `task/CompactTestCaseExportTask.java`、`CompactTestCaseExportTaskManager.java`：持久化快照及有界任务/文件生命周期。
- 新增 `controller/CompactTestCaseExportTaskController.java`：认证四端点。
- 新增 `service/impl/CompactTestCaseExportService.java`：只读装配与完整产物发布。
- 修改 `service/impl/AiTestCaseCompactAssembler.java`：兼容原collect重载、按itemRef保留字段、只补缺项与进度报告。
- 修改 `service/IAssetAcceptancePlanService.java`、`service/impl/AssetAcceptancePlanServiceImpl.java`：新增report补全重载，原签名委托保持首轮行为。
- 修改 `util/AiTestCaseDownloadWriter.java`：纯产物produce及HTTP共同输出。
- 新增测试 `ras-assessment/src/test/java/com/zjsc/ras/assessment/util/CompactTestCaseExportTaskRegression.java`。

本任务开始时已有application-dev.yml、AiTestCaseController、Assembler、CompactWordBuilder、Writer、CompactDownloadRegression及前端契约文档改动。原状态/哈希/源码快照在 `logs/testcase-compact-async-20261207/baseline/`；敏感配置只记哈希。`baseline-preservation.json`核对配置、Controller、WordBuilder、旧回归与本任务开始完全相同；Assembler/Writer在原副本上叠加本次增量。两仓库分支保持liaoyq；未切分支、重置、提交、推送、部署或启动/重启服务。共享目录中已有部分新增后端文件被外部暂存，本实施未调用git add，不调整他人暂存状态。

## 实际验证命令与证据

证据根 `D:/project/rebuild_project/logs/testcase-compact-async-20261207/`。所有最终验证exit均为0；失败注入会在日志出现预期ERROR/堆栈，不能只按日志含ERROR判失败。最终runner在编译失败时立即终止，不运行旧class冒充成功。

| 实际命令                                                                                                                                                                     | 结果                                                               | 日志                                                 |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ---------------------------------------------------- |
| `./script/verify-testcase-compact-async.ps1`                                                                                                                                 | JDK8 javac当前12个生产源码+6回归类，独立classes优先；6组全部exit=0 | backend-all.log、verification/compile.log            |
| CompactTestCaseDownloadRegression                                                                                                                                            | 3531断言                                                           | verification/CompactTestCaseDownloadRegression.log   |
| CompactTestCaseExportTaskRegression                                                                                                                                          | 63个本类断言，另有共享fixture断言                                  | verification/CompactTestCaseExportTaskRegression.log |
| ExecutionRecordFillRegression                                                                                                                                                | 2495断言，含3025项/275批受控规模                                   | verification/ExecutionRecordFillRegression.log       |
| ExecutionRecordFieldTypeRegression                                                                                                                                           | 1092断言、86种异常格式                                             | verification/ExecutionRecordFieldTypeRegression.log  |
| ExecutionRecordAsyncRegression                                                                                                                                               | 147断言                                                            | verification/ExecutionRecordAsyncRegression.log      |
| LegacyScopeDownloadModeRegression                                                                                                                                            | 3332断言                                                           | verification/LegacyScopeDownloadModeRegression.log   |
| `node --test script/testcase-download-contract.test.mjs script/testcase-download-render.test.mjs script/testcase-export-task.test.mjs script/execution-record-task.test.mjs` | 79测试，79通过                                                     | frontend-all.log                                     |
| `pnpm exec vue-tsc -p tsconfig.app.json --noEmit --incremental false`                                                                                                        | exit=0                                                             | typecheck.log                                        |
| `pnpm exec vite build`                                                                                                                                                       | exit=0                                                             | build.log                                            |
| `pnpm exec eslint` 加本次9个TS/Vue路径                                                                                                                                       | exit=0，已有ESLintIgnoreWarning                                    | eslint.log                                           |
| `pnpm exec prettier --check` 加本次13个TS/Vue/mjs路径                                                                                                                        | exit=0                                                             | prettier-check.log                                   |
| 两仓库 `git diff --check`                                                                                                                                                    | exit=0                                                             | frontend-diff-check.log、backend-diff-check.log      |
| 读取本次Vue行数                                                                                                                                                              | 新面板155、layout41、下载弹窗143，均≤400                           | vue-lines.log                                        |

后端runner完整编译路径及classpath在脚本中，使用已安装JDK8和target/test-classpath.txt依赖；产物classes目录每次新增，前置于旧target/classes。最终目录由backend-all.log末行记录。

新增任务回归实际覆盖：受控阻塞生成先受理返回、126实际回调、1510复用统计、规范化防重/模式隔离/队列溢出无幽灵记录、显式后台身份、owner/项目/撤销权限、领取断连重下及慢领取不锁状态、TTL、ready重启恢复、active中断、坏properties及同ID残片/孤儿成品和part清理、清理失败再试、写失败/进度元数据失败/运行截止/真实文档发布改名失败、真实content/blank/bundle成品解析及bundle单次装配、重复业务编号按itemRef隔离、仅缺一项且AI仅返回缺项、AI空返回后最终缺项对照、原字段原样保留、业务写次数0。受理与规模为离线可控测试，未声称采样真实模型十分钟耗时。

前端新增14测试覆盖超过100秒/五分钟、自动落盘前入口失效、旧entry账号切换、丢POST恢复running/ready、T1→T2不确定恢复、POST仍pending刷新、46001明确拒绝后手动重试、多范围/防重/串行查询、领取互斥/失败重下、token清空与迟到文件、空身份/篡改持久化、五次查询失败恢复、真实API文件校验及服务端空串范围规范化。原contract/render含三页面编排与AI浮卡收口，旧版同步行为继续回归。

## 文档与视觉核验

遵照documents技能，使用workspace bundled Python运行其render_docx.py。代表样本为 `verification/out/05-信息安全性-子特性20-精简版.docx` 与 `04c-性能效率-精简版-空白.docx`；分别渲染至 `render/security/`、`render/performance-blank/`，各7页，逐页查看PNG。普通14列表完整显示；空白性能详细结果为空、整段详情和截图不出现，后续章节/共享图片结构由原3531项断言保证。目录TOC页码在LibreOffice下的既有缓存限制、表头/窄列换行保持原模板边界，未借机改表宽。

两次渲染exit=0且PDF/全部PNG存在；工具的subprocess reader出现gbk解码线程警告，记录在render-security.log、render-performance-blank.log，未把该警告当作未生成文件。没有执行本轮Word15/WPS打开验证；旧性能有内容Word15打开异常是方案已证实基线，本轮不据此声称新引入，也不声称视觉全版本通过。

## 与方案的调整及待环境验收

任务API单独放相邻 `testCaseExport-api.ts`，避免把生命周期逻辑混入原API大文件；增加compact专属report统计最终合并值，保留首轮report原语义。未修改原Controller/WordBuilder/旧回归；复用项目访问校验类，不复用首轮生成service。上述为文件职责的小幅调整，无范围缩减。

尚未执行真实项目/付费AI/真实数据库/实际浏览器保存、HTTP安全过滤器集成、多实例或进程硬断电验证；重启用真实磁盘元数据重新初始化manager验证。完整Maven reactor未重编，本轮定向编译全部实际新增/改动生产源码，依赖采用本机已安装classes/jars。DOCX/ZIP生产仍在内存序列化后落私有文件，超大文档的峰值内存沿用现有writer边界。

发布须配套更新前后端、刷新旧页面，并核实请求使用新exportTasks接口；保留旧compact同步端点兼容边界。获准环境验收可选择目标项目功能性精简版content，确认POST短受理、全局真实进度、切页/刷新恢复、ready独立领取、断连手动重下无第二次AI，再核对既有前提/步骤和blank性能清理。单实例目录必须私有、可写且容量足够；未部署、不重启、不改真实配置。父会话审核前状态保持“实施完成待审核”。
