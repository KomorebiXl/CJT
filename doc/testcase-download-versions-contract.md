# 测试用例三版本下载契约

日期：2026-12-04。需求分支：`feat/testcase-download-versions`。

## 已确认规则

- 下载覆盖所有入口：指引集中下载、功能性外层、单特性/子特性/子系统、全局任务浮卡。
- 版本单选：常规版 `simple`、详细版 `detail`、模板精简版 `compact`。
- 内容复选：有内容 `content`、空白 `blank`；默认详细版、有内容；至少选一项。
- 有内容沿用原直接下载效果。空白沿用旧打包精简副本的效果，不是空白 Word，也不额外清空问题描述、备注等字段。
- 生成版本仍为 `detail/simple`。`compact` 只参与下载，使用用户提供的精简模板。

## 请求与响应

继续使用 `GET /asset/acceptance/result/aiTestCase/download`，权限不变。

| 字段                           | 约定                                                          |
| ------------------------------ | ------------------------------------------------------------- |
| `subjectId`                    | 必填，使用入口绑定的项目；请求保持 `needSubjectId:false`      |
| `scope`                        | 集中入口传 `allFeatures`，不可混入下方三个过滤字段            |
| `feature/subFeature/subsystem` | 跟随原入口范围；空值不从其他页面补入                          |
| `caseType`                     | `detail/simple/compact`；旧请求省略时仍默认详细版             |
| `exportMode`                   | 省略表示有内容；`blank` 表示只下载空白；`bundle` 表示两份打包 |

| 内容选择     | `exportMode` | 输出                           |
| ------------ | ------------ | ------------------------------ |
| 仅有内容     | 省略         | 有内容 `.docx`                 |
| 仅空白       | `blank`      | 空白 `.docx`                   |
| 有内容、空白 | `bundle`     | 两份 Word 的 `.zip`            |
| 未选择       | 不发请求     | 下载按钮禁用，参数构建层也拒绝 |

示例：`subjectId=<入口项目>&feature=2&caseType=compact&exportMode=bundle`。

前端只提取入口范围白名单，再应用本次版本和内容选择。任务元数据中的旧 `caseType/exportMode` 不得覆盖本次选择。浮卡使用任务项目和范围，不改成当前页面项目和范围。弹窗在页面或范围变化时关闭，每次打开重置为有内容；浮卡可用任务生成版本作为初始版本。

文件名必须反映当前版本与内容状态；只有双选使用 `.zip`，禁止沿用旧任务 `.docx` 后缀覆盖 ZIP。ZIP 内两份文档均为用户所选版本，用“有内容/空白”区分，不再把空白副本叫精简版。

## 空白与模板适配

旧空白副本清空七项：首次测试结果、首次测试时间、回归测试结果、回归测试时间、结论、首次测试人员、回归测试人员。保留用例依据、步骤及其余内容。新精简模板按语义对应列清空；模板无对应字段则不添加列。专用表格需独立适配，不能直接使用仅识别旧“用例ID”表格的清空器。

2026-12-07 调整精简版性能效率的空白规则：汇总表的“详细结果”清空，保留测试项、说明、测试用例等定义信息；删除整个“详细测试结果”章节及其下的用例详情、场景、准备、策略、结果、截图和结论，到后续同级或更高级章节停止。同步重建目录，并在空白副本序列化后清理无引用截图关系及媒体；图片仍被保留正文或页眉页脚引用时保留。仅空白下载和双选 ZIP 的空白条目采用此规则，有内容条目及详细/常规版维持原规则。此项替代历史审查记录中对性能详情、截图的保留约定。

精简版以用户模板为准，复用首轮导出的数据整理与前提条件/步骤补全规则；普通 Excel 每个工作表第一行是单位/项目元数据，第二行才表头，末尾说明行不算用例。可靠性、文档集、性能效率按专用结构映射。复用查询/构建层，不调用会删除并重建首轮结果的生成入口。

## 分块进度

第一块提供下载专用类型、统一选择组件、参数构建、文件命名和公共下载 hook，并修复公共复选框不显示直接传入选项的问题。现有业务入口尚未切换，现有生成和下载逻辑不变。

第一块交付时，原服务端只接受 `detail/simple` 及省略或 `bundle` 模式。第二块已在后端独立需求分支实现 `compact/blank`，本地审查情况见下文；未部署，不代表当前运行环境已支持。第三块（2026-12-04）已完成全部前端下载入口接入（见下文「第三块前端接入记录」），但后端第二块未部署，尚未进行真实项目联调。

## 第一块验证

- `node --experimental-strip-types --test script/testcase-download-contract.test.mjs`：16 项通过，覆盖九种版本/内容组合、默认值、无效选择、旧任务参数剔除、范围互斥及文件后缀。
- `vue-tsc -p tsconfig.app.json --noEmit --incremental false`、改动文件 ESLint 和 Prettier 检查通过。
- 使用 Vue 自定义 renderer 挂载真实下载弹窗、`ScBaseForm`、`ScRadio`、`ScCheckbox`，验证禁用状态更新、复选项与字典优先级、空选择、重开重置、选择快照及路由/范围变化关闭。Element Plus 底层控件与弹窗外壳使用 stub；不构成浏览器布局验收。
- 公共下载 hook 以 mock 请求验证参数快照、防重、ZIP 文件名、空文件、Blob JSON 错误、已处理错误不重复提示及旧范围错误隔离。未调用真实业务接口，也未生成实际 Word/ZIP。

## 第三块前端接入记录（2026-12-04）

全部 `downloadAiTestCaseAPI` 调用统一到 `TestCaseDownloadDialog` + `useTestCaseDownload`：

| 入口                                 | 文件                                                                 | 范围来源                                                                                                                                                                                     |
| ------------------------------------ | -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 指引页集中下载                       | `testCaseGuidelines/index.vue` + `useAllTestCasesDownload.ts`        | 固定 `scope=allFeatures`，项目点击时校验                                                                                                                                                     |
| 功能性外层                           | `testCasesFunctionality/index.vue`                                   | 弹窗内 ScBaseForm 范围单选：功能性（feature=1/subFeature=1）或全部特性（allFeatures），两个范围共用 `downloadBusy` 防重                                                                      |
| 普通特性/子特性/子系统、文档集、性能 | `TestCaseSplitView.vue` + `useTestCaseScopeDownload.ts`              | 页面范围参数快照；文档集、性能入口不再绕过版本选择弹窗                                                                                                                                       |
| 全局任务浮卡                         | `AiTaskFloatCard/index.vue` + `ai-task-store.ts` / `ai-task-meta.ts` | 项目/范围只取任务元数据（不被当前页面覆盖），可重选下载版本（初始=任务生成版本 detail/simple），选择不回写任务元数据；任务唯一键含范围字段，同项目同任务但范围被改写时关闭旧弹窗并隔离旧错误 |

关键实现与约束：

- `TestCaseVersionDialog.vue` 收敛为纯生成弹窗（只提供 detail/simple），下载职责全部移交新弹窗。
- 下载弹窗的可选「下载范围」配置进 `ScBaseForm`（`testCaseDownload.config.ts` 分段工厂），配置对象创建后保持稳定，disabled 由 `findFormItem` 原地更新三项（范围/版本/内容），不重建配置。
- `runTestCaseScopeDownload`（`utils/testCaseDownload.ts` 纯函数）统一三入口编排：busy 锁从确认保持到下载结束（预取期间重复确认直接拒绝）；预取后项目/范围/卸载状态变化则静默放弃（保持快照：已发出的旧请求仍可完成文件下载，仅错误提示被 `isCurrent` 隔离）；详情失败且状态未变化才提示。
- 文件名 helper 追加本次版本/内容标记，旧任务名自带 `常规版/详细版/精简版` 先消重；双选强制 `.zip`，禁用旧任务 `.docx` 后缀。
- 任务快照解析抽为纯模块 `ai-task-meta.ts`：生成版本仍只有 detail/simple，compact 不能借快照回填；`remembered` 登记标签由调用方按 taskId+项目读取后传入。
- store 不再直发下载请求（`download` 动作移除，下载由浮卡弹窗 + 公共 hook 承担）。

第三块验证（本机未部署第二块后端，以下为 mock/纯函数验证）：

- `node --experimental-strip-types --test script/testcase-download-contract.test.mjs`：36 项通过。新增：四种内容组合、旧任务文件名版本消重、ZIP 强制后缀、任务旧参数（mode/taskId/旧版本/旧导出模式）白名单剔除、任务快照解析（可信/提取/compact 回填拒绝/提交参数兜底/登记标签/显示优先）、失败提示解析，以及 `runTestCaseScopeDownload` 编排回归（预取并发拒绝、换项目/换范围/卸载静默放弃、详情失败提示一次、下载上下文快照 + `isCurrent` 实时隔离、锁保持与 finally 释放）。
- `node --experimental-strip-types --test script/testcase-download-render.test.mjs`：15 项通过（Vue 自定义 renderer + mock 链，Element Plus 底层控件与 ScDialog 用 stub）。覆盖：真实公共 hook（防重、参数快照、ZIP 命名、空 Blob、Blob JSON 错误、已处理错误不重复、`isCurrent` 与作用域销毁隔离）；真实弹窗（ScBaseForm 稳定 reactive 配置原地更新、范围项进表单配置、空选拦截、emit 范围、重开重置、路由/contextKey 关闭）；真实 `ScBaseForm`+`ScRadio`+`ScCheckbox` 组合（直接选项 fallback、三项 disabled 原地更新、禁用点选无效、空选拦截、重开重置）；真实浮卡 + 真实弹窗 + 真实 store（页面项目 B 任务 A 只发任务 A 范围且不变更任务元数据、同任务范围变化关旧弹窗、下载中范围变化旧请求按快照完成且不提示旧错误）。未调用真实业务接口，不构成浏览器布局验收。
- `vue-tsc -p tsconfig.app.json --noEmit --incremental false`：通过（exit 0）。改动文件 ESLint、Prettier 检查通过；全部新增/修改 `.vue` ≤400 行（TestCaseSplitView 拆分出 `useTestCaseScopeDownload.ts`、`useTestCaseFlatButtons.ts`、`DocSetStepCard.vue`）。
- 局限：公共 hook 的 reactive 层依赖 renderer mock；浮卡持久化（sessionStorage persist 插件）在测试中未启用；未做真实后端联调。

## 第二块后端审查记录

2026-12-04，GLM 实现，协调者复核。后端工作区为 `risk_assessment_system/testcase-download-backend`，分支 `liaoyiqi/testcase-download-backend`；全部任务文件仍为未提交改动，未 push、未合并、未部署。

- 已实现三版下载路由、只读精简版数据装配、classpath 模板、三种 Word/ZIP 输出模式；生成版本仍只有 `detail/simple`。
- 已复核并补修：默认 `content` 模式二次校验、方案软删除过滤、禁用项排除、同名分组覆盖、执行字段本来全空时的空白导出，以及空白副本额外删除性能详情/截图的问题。
- 动态表格数据行添加原生分页约束。实际复核最终文档集样本第 7、8 个渲染页：第二条核查记录完整移到下一页，没有尾句独占页。原模板已有的大行距、字体、列宽和章节风格保留。
- `cycle.sh` 已改为逐步保存真实状态、失败即停止；负向检查分别得到编译 `exit=1` 后不运行回归、回归 `exit=1` 后不运行后续旧范围测试，未以外层显示管道成功掩盖失败。

最终验证目录：后端工作区下 `_build/compact-work/out/cycle-final-20261204-180512`。

| 步骤                                        | 核实结果                                                         |
| ------------------------------------------- | ---------------------------------------------------------------- |
| Maven 离线 `test-compile`（评估模块及依赖） | `exit=0`                                                         |
| `CompactTestCaseDownloadRegression`         | `ALL PASS checks=3069`，`java exit=0`                            |
| `LegacyScopeDownloadModeRegression`         | `ALL PASS checks=3332`，`java exit=0`                            |
| 完整验证脚本                                | `CYCLE PASSED`                                                   |
| 源码与类文件对应                            | 本任务 8 个业务类/接口和 2 个回归类，类文件时间均不早于源码      |
| 模板副本                                    | 与用户桌面源模板 SHA-256 相同                                    |
| 渲染输入与最终产物对应                      | 20 份渲染输入 Word 均与最终目录的直接文件或 ZIP 内条目逐字节匹配 |

最终渲染目录为 `_build/compact-work/out/render-final-20261204-180649`。已生成普通/专表、内容/空白、范围变化及旧版本样本；协调者对重点整改页和代表性页面进行了视觉复核，不把早期图目录当作本次最终证据。

边界：以上使用离线数据与模型替身，没有操作真实数据库或调用真实 AI，仍需前端接入后的真实项目联调。目录保留原生 TOC/PAGEREF 及更新标记；LibreOffice 渲染缓存的目录页码显示有限制，尚未完成 Microsoft Word 中更新域后的专项核验。此记录不代表全部前端入口已接入或生产环境已验收。

## 2026-12-07 精简版后台导出任务

精简版下载统一经公共 useTestCaseDownload 提交独立后台任务；详细版、常规版保持原同步 Blob 下载。

任务地址前缀 `/asset/acceptance/result/aiTestCase/exportTasks`：POST 创建或复用同用户同规范化范围的 active 任务，GET `/current` 按完整范围恢复，GET `/{taskId}` 查询，GET `/{taskId}/download` 仅领取成品。创建明确传 `caseType=compact`、`exportMode=content/blank/bundle`；空范围字段与省略等价。受理前明确拒绝码为 `46001`，表示没有新任务受理；网络响应丢失不能当未受理，也不能自动再次 POST。

返回语义区分 `task-accepted`、`download-triggered`、`not-started`。前者仅表示后台受理，文件 ready 或触发浏览器下载均不表示用户已保存。全局任务面板保存多范围任务，显示项目、范围、模式、时间、阶段及实际批次；不估算百分比。提交意图在 POST 前写入分用户 sessionStorage，刷新后查服务端；本地不保存 token、Blob 或可信 ready 状态。领取失败保留 ready，可手动重下，不再次 AI。

只读装配按 itemRef 保留共享 RESULT 已有前提和步骤：完整行不补全，部分行仅使用 AI 补缺字段，AI 降级保留已有值。最终仍缺项以 incompleteRows 说明。bundle 的两份文档来自一次装配，空白性能详情区、详细结果和截图清理继续保留。

任务目录默认 `${java.io.tmpdir}/ras-testcase-compact-exports`，可配置 `testcase-compact.export-directory`，禁止位于公开 profile 下；单实例目录锁、1 worker/4 等待队列、批次之间及发布前运行截止检查（默认120分钟）、ready 后保留24小时。重启恢复有效 ready；active 标中断失败，不自动重跑。坏元数据/孤儿产物按服务端32hex文件名和固定后缀清理，失败下轮重试。

发布需前后端配套更新并刷新旧页面。旧 compact 同步端点保留兼容，缓存旧页面仍同步等待；不代表新入口验收。真实项目AI耗时、最终浏览器保存及多实例拓扑尚需获准环境验收。实施与验证见 `doc/testcase-compact-async-export-implementation.md`。
