# 首轮执行记录表异步导出修复

日期：2026-12-07。范围：首轮测试指引中的生成执行记录表。

## 问题与处理

目标项目2026STS2104860001-000的日志显示：功能性878条、74批补全结束后，在workbook.write(zipOut)回传文件时出现ClientAbortException。前端同步等待上限300秒，失败后仍将模拟进度设成100%。日志证明下载连接中止，尚不能确定首先中止连接的是浏览器还是实际代理。

本次把生成移到后台任务。启动及查询均为短请求，文件完整生成并提交事务后，下载请求才读取现成ZIP。原有模型、提示词及Excel/Word业务内容继续复用。

## 接口契约

以下路径以 /asset/plan 为前缀，沿用asset:plan:batch:export操作权限。

| 方法与路径 | 参数 | 返回 |
| --- | --- | --- |
| POST /executionRecord/tasks | JSON包含subjectId | 新任务或同用户已运行任务快照 |
| GET /executionRecord/tasks/current | subjectId | 当前用户该项目最新任务，无任务时显式data:null |
| GET /executionRecord/tasks/{taskId} | subjectId | 指定任务快照 |
| GET /executionRecord/tasks/{taskId}/download | subjectId | 已就绪ZIP |

快照包含taskId、subjectId、status、phase、completedBatches、fileName、message、createdAt、expiresAt、downloadReady。状态为queued、running、ready、failed、expired。总批次未预扫描，因此展示实际完成批数与阶段，不推算百分比；AI补全结束不等于全项目ZIP就绪。

旧POST /resultBatchExportSoftWare返回明确刷新升级的业务错误，避免旧缓存页面把任务JSON当ZIP下载。发布需要配套更新前后端，并刷新已打开的旧页面。

## 后端实现

- ExecutionRecordExportService：提取原Controller生成循环，保留1～9特性、截图及生成说明。generateToFile跨Spring Bean调用，整体事务包含关闭ZIP、校验文件和完成文件改名；生成及文件失败回滚结果重建，提交失败也不发布下载。
- ExecutionRecordExportReport：携带本次用户ID与阶段/批次回调。原无参数报告及AI接口签名仍可用。
- AiExecutionRecordServiceImpl：每实际完成或降级一批后通知进度。ExecutionRecordExportException使任务存储等基础设施故障穿透模型降级边界。
- ExecutionRecordExportTaskManager：单worker、4项等待队列、拒绝策略不回退HTTP线程；同项目active任务防重，同用户重复提交返回原任务。
- ExecutionRecordExportAccess：启动、执行、查询及下载校验项目；系统管理员或最新批次中delFlag为0的有效成员可访问，读取任务还必须匹配发起用户及项目。
- 下载在任务锁内校验并打开文件，锁外进行网络传输。慢下载不阻塞任务状态及新任务提交，断线保留ready文件。

## 文件生命周期及部署边界

默认私有目录为Java临时目录下的ras-execution-record-exports，可配置execution-record.export-directory。禁止配置到公开的LSMConfig.profile静态资源目录下。路径由服务端随机taskId派生，不接受客户端下载路径。

part文件是未完成ZIP，zip文件是完成产物，properties保存无凭证元信息。成功文件从就绪起保留24小时，定期清理；过期任务记录额外保留24小时。Windows若暂时占用下载文件，删除失败记录日志并在后续清理重试。

本机进程重启后恢复已完成下载；原queued/running任务标记中断，不自动重跑付费AI。硬中断可能发生在数据库提交与状态发布之间，此时提示核对结果后重新生成，不声称该窗口一定回滚。提交成功后若仅元信息保存失败，保留完整ZIP及内存ready，定时重试保存。

**当前实现适用于单后端实例。** 同一任务目录使用JVM间文件锁。多个实例分别使用本地目录时不共享状态，不能直接按随机负载均衡部署；需要单实例路由，或后续引入共享状态和共享文件存储。现有资料不足以确认目标生产拓扑，本次没有更改部署配置。

生成保留原整体事务语义，长AI调用仍可能持有事务。本次解决HTTP连接等待问题，没有重设计源数据快照和短事务提交；后续优化应单独设计生成期间的数据变化校验。

## 前端实现

- initialTest-api.ts：显式绑定subjectId/taskId，关闭全局项目覆盖；查询15秒超时，文件下载独立超时；验证非空ZIP签名，拒绝错误页和JSON。
- execution-record-task-store.ts：独立Pinia状态、串行轮询、生命周期隔离、任务恢复、启动响应丢失后的状态核实、下载互斥。用户标识使用已实际回填的user store name，服务端授权仍依据认证用户ID。
- GenerateExecutionRecordDialog.vue：复用ScDialog/ScButton，去掉假进度和失败自动关闭，提供查询、下载及确认后重新生成。首次生成就绪自动下载，重开只恢复状态。
- 关闭弹窗停止观察并中止在途下载请求，不取消后台生成；迟到响应不重启轮询或污染其他项目/用户。下载异常保留任务，过期通过重新查询取得真实状态。

## 验证与证据

前端命令：

    node --test script/execution-record-task.test.mjs
    pnpm exec vue-tsc -b
    pnpm exec vite build

对改动的TS、Vue执行定向ESLint。真实Pinia store及API使用请求替身覆盖：虚拟时间跨5分钟、关闭在途查询、刷新恢复、启动响应丢失、防重、下载失败重试、下载互斥、关闭下载与迟到响应、项目/账户切换、失联、空用户、ZIP签名及参数绑定。虚拟时间验证不等于真实AI耗时采样。

后端命令：

    ./script/verify-execution-record-async.ps1

离线编译并运行原全特性ZIP、字段类型及新增ExecutionRecordAsyncRegression。新增回归使用真实manager、磁盘ZIP、Spring事务代理与内存事务替身，覆盖异步提交、防重、队列、权限、慢下载、断连重下、TTL、重启恢复及写入/提交失败；另以真实全特性生成代码验证无SecurityContext时的用户归属、进度回调及基础设施异常传播。

证据位于logs/execution-record-async/。测试没有真实模型调用、真实数据库操作、业务接口调用或服务重启。未执行目标项目会清空重建结果的真实生成。发布后仍需用该项目验收真实耗时、模型内容和浏览器下载。

最终验证结果：

| 项目 | 结果 |
| --- | --- |
| 后端离线编译 | 7个模块BUILD SUCCESS |
| 原导出内容回归 | ALL PASS，2495项断言 |
| 字段类型回归 | ALL PASS，1092项断言，86种异常格式 |
| 新异步回归 | ASYNC ALL PASS，147项断言 |
| 前端真实store/API回归 | 14项测试全部通过 |
| vue-tsc及Vite生产构建 | 通过 |
| 改动文件ESLint及两仓库diff空白检查 | 通过；仅现有ESLintIgnoreWarning及换行提示 |

实现交付阶段未提交、推送或部署，未启动/重启业务服务。多实例部署、真实AI耗时与浏览器保存交互属于发布后的环境验收项。

## 2026-12-07 后端分支整合

用户完成功能测试后授权收拢后端Codex分支。后端liaoyq新增本地提交3184608，精确提交本次14个异步导出文件；原application-dev.yml、AiTestCaseCompactAssembler.java和CompactTestCaseDownloadRegression.java三项本地改动按文件哈希核对，保留原样且未纳入提交。

随后以普通三方合并将codex/ai-model-responses整合到liaoyq，合并提交为6be3a33，双亲为3184608与4f803e5。application.yml、DeepSeekProperties.java、AiTestCaseServiceImpl.java三处冲突保留已包含模型功能及后续改进的liaoyq实现。核对合并后的完整Git代码树与3184608完全一致。

codex/testcase-download-availability-server原本已是liaoyq祖先，合并返回Already up to date。最终两个Codex分支尖端均通过祖先包含检查。旧工作树和分支引用保留，模型工作树仍有未跟踪的.tmp文件，本轮未删除。未推送、未部署。随后前端修复切至liaoyq，7个修改或新增文件已与切换前逐字节核对，14项前端测试及类型检查再次通过；按用户要求，将前端源码、验证脚本及本记录整理为独立本地提交。

本轮恢复补丁、文件哈希和合并验收结果保存在logs/branch-consolidation-20261207/，不进入版本控制。
