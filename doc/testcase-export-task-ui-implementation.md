# 用例导出任务面板 UI 实施记录

日期：2026-12-07。状态：**实施完成待审核**。依据 `doc/testcase-export-task-ui-plan.md` 和用户认可的预览实施，源会话负责独立审核。本轮仅前端展示优化。

## 最终效果与交互

面板继续使用真实 ScDialog、ScButton、ScLinkText。项目名称为主标题，编号为次级信息，中文范围、版本与内容模式单独标记；排队/生成/就绪/失败/过期使用明确状态文字和主题色。真实 phase 单独突出，运行中显示已完成批次、累计已发现需补全项、已复用定义三项统计，0显示0，缺失值为“—”，不计算百分比。桌面三列、360px窄屏逐行，数值和单位保持同一行。

任务列表限高滚动，面板头尾保持可操作，底部“收起后后台继续生成，文件就绪后保留24小时”及收起按钮不改变任务状态。任务详情可展开，UUID只在详情出现。就绪突出下载Word/ZIP并保留重新生成；失败突出重试生成，过期保留重新生成；查询错误显示恢复查询。真实错误、未完整补全警告、下载失败重试与已触发浏览器下载提示均保留。

父审反馈的“T1 ready → T2提交待确认”组合已修正：待确认期间隐藏T1成品、成功消息、统计、时间及旧下载提示，详情中的旧ID明确称为“上次任务编号”；不删除store里的T1，不改变原恢复和互斥规则。重新生成继续走原ScConfirm，确认前后均检查entry归属；真实Vue浏览器测试另验证确认期间移除旧条目后不会启动任务。

## 展示数据来源与隔离

新增可选display快照（projectName、projectCode、scopeLabel），与request/服务端task完全分开。`runTestCaseScopeDownload`在详情id匹配点击项目之后捕获名称/编号，范围中文在点击时捕获；子系统页直接使用当时featureName与子系统名称。display不进入任务key、POST参数、授权、快照核验或ready判断。

store只增加display登记和字符串筛选后的持久化/恢复，原异步状态机没有重写。旧sessionStorage只有label/ID时照常恢复；不从label或文件名拆名称和编号。AI浮卡及缺display旧调用方继续兼容，不读取当前scope-store来填历史项目。

面板的可选补查使用现成项目详情API，显式传任务subjectId，并传 `needSubjectId:false`、`silentError:true`；响应核对data.id。按当前账号epoch和subjectId合并缓存/在途请求，回写前核对账号与entry仍属当前列表，销毁后迟到响应无效。名称补查失败、无权限或错误ID只显示“项目名称/编号暂不可用”，不阻塞提交、恢复、轮询或领取，不改变任务状态。子系统缺中文快照时如实显示“指定子系统（名称暂不可用）”；特性/子特性复用parent_property/sub_property字典，字典失败使用中文特性后备和明确缺名提示。

没有写入演示项目、129批/1695项或示例时间，没有引入window.openai、Tweak、Lucide或DOM模拟状态到生产。示例数据仅位于logs中的隔离测试夹具。

## 本轮增量文件

所有路径相对 `D:/project/rebuild_project`；当前共享分支保持liaoyq。上一轮已有未提交改动完整保留，不能将Git相对HEAD的整体diff当成本轮增量。

| 文件                                                                        | 本轮职责                                                     |
| --------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `src/components/TestCaseExportTasks/index.vue`                              | 卡片列表、汇总、固定头尾、收起及原确认操作组合               |
| 新增 `src/components/TestCaseExportTasks/components/ExportTaskItem.vue`     | 私有任务卡、统计、按状态操作、错误及详情                     |
| 新增 `src/components/TestCaseExportTasks/components/exportTaskItem.css`     | 卡片布局与窄屏适配，避免Vue超过400行                         |
| 新增 `src/components/TestCaseExportTasks/taskDisplay.ts`                    | 中文范围、状态、真实数值/时间格式化                          |
| 新增 `src/components/TestCaseExportTasks/useTaskDisplay.ts`                 | 显式项目非阻塞补查、缓存和身份隔离                           |
| `src/types/projectProcess/testCases.d.ts`                                   | display可选类型；原返回union和任务身份不变                   |
| `src/utils/testCaseExportTask.ts`                                           | display字符串白名单清洗                                      |
| `src/utils/testCaseDownload.ts`                                             | 已验证项目及点击范围展示快照                                 |
| `src/hooks/useTestCaseDownload.ts`                                          | display传给任务store；旧版下载路径不变                       |
| `src/store/modules/test-case-export-task-store.ts`                          | display登记/持久化/兼容恢复；状态机原逻辑不变                |
| `src/views/projectProcess/testCases/components/useTestCaseScopeDownload.ts` | 捕获现有中文范围                                             |
| `src/views/projectProcess/testCases/components/TestCaseSplitView.vue`       | 提供特性及子系统中文展示                                     |
| `src/api/projectManagement-api.ts`                                          | 详情API增加兼容可选请求选项，补查关闭全局项目注入和错误toast |
| `src/components.d.ts`                                                       | 自动生成私有卡片组件声明                                     |
| `script/testcase-export-task.test.mjs`                                      | 新增display持久化与请求身份隔离回归                          |
| 新增 `script/testcase-export-ui.test.mjs`                                   | 展示formatter、慢补查、旧任务降级、快照隔离回归              |
| 本文档                                                                      | 最终实现、验证证据及限制                                     |

本轮没有修改公共ScDialog/ScButton/ScLinkText、后端、AI浮卡或导出任务API。`logs/testcase-export-ui-20261207/baseline/`保留本轮开始副本与哈希；`incremental-manifest.json`和`incremental-diffs/`区分上一轮改动与本轮叠加。父会话基线比较15个保护文件全相同，本轮自存23个保护文件亦全相同，证据为 `parent-protection-results.json`、`protected-results.json`。未调用真实AI/数据库、未提交/推送/部署/重启，未新建生产演示路由。

## 实际验证命令与结果

证据目录：`D:/project/rebuild_project/logs/testcase-export-ui-20261207/`。

| 命令/检查                                                                                                                                                                                                                                                                         | exit与结果                                                | 日志                              |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | --------------------------------- |
| `node --test script/testcase-download-contract.test.mjs script/testcase-download-render.test.mjs script/testcase-export-task.test.mjs script/execution-record-task.test.mjs script/testcase-export-ui.test.mjs logs/testcase-compact-async-parent-review/frontend-audit.test.mjs` | exit=0，94/94通过：原79、新store1、新UI7、父独立7         | all-tests.log                     |
| `pnpm exec vue-tsc -p tsconfig.app.json --noEmit --incremental false`                                                                                                                                                                                                             | exit=0                                                    | typecheck.log                     |
| `pnpm exec vite build`                                                                                                                                                                                                                                                            | exit=0                                                    | build.log                         |
| `pnpm exec eslint` 加本轮12个TS/Vue路径                                                                                                                                                                                                                                           | exit=0，现有ESLintIgnoreWarning                           | eslint.log                        |
| `pnpm exec prettier --check` 加本轮组件目录、相关TS/Vue及两测试文件                                                                                                                                                                                                               | exit=0                                                    | prettier.log                      |
| `git diff --check`                                                                                                                                                                                                                                                                | exit=0                                                    | diff-check.log                    |
| Vue行数                                                                                                                                                                                                                                                                           | index146、ExportTaskItem215、TestCaseSplitView400，均≤400 | vue-lines.log                     |
| `node logs/testcase-export-ui-20261207/capture.mjs`                                                                                                                                                                                                                               | exit=0，真实浏览器40断言，0 pageerror                     | browser.log、browser-results.json |
| `python logs/testcase-export-ui-20261207/manifest.py`                                                                                                                                                                                                                             | exit=0，父保护文件15个变化0                               | parent-protection-results.json    |

定向ESLint文件为上述12个生产TS/Vue（组件index、ExportTaskItem、taskDisplay、useTaskDisplay、项目API、类型、两utils、hook、store、scopeDownload、SplitView），未对旧全仓无关规则进行整改。父7条脚本未修改。

新增数据回归覆盖：优先快照、不解析文件名、按任务项目补查、错误ID拒绝、同项目并发合并、慢响应换账号/移除条目/销毁隔离、补查失败保留running、默认范围不混九特性、功能性subFeature1不重复展示、字典中文与缺值后备、0/缺失数值、display白名单、display不影响任务key/POST、旧记录恢复、点击后项目/范围变更不污染快照。

## 真实Vue视觉核验

核实bundled Playwright包和Chromium路径存在：`C:/Users/Administrator/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe`。隔离Vite服务只在本地127.0.0.1:5187加载logs夹具，挂载**真实TestCaseExportTasks、ExportTaskItem、ScDialog、ScButton、ScLinkText和Element Plus**。Pinia任务及项目API/字典为受控替身，不请求真实后台，不使用认可HTML冒充实现截图。启动脚本 `serve-fixture.mjs`、受控输入 `fixture/`、浏览器检查 `capture.mjs` 均在本轮logs。

最终截图（相对证据目录）：

- 桌面1000×1000：`desktop-running.png`、`desktop-ready.png`、`desktop-failed.png`、`desktop-queued.png`、`desktop-expired.png`。
- 多任务滚动和固定尾部：`desktop-multiple.png`、`desktop-multiple-bottom.png`。
- 待确认T1/T2：`desktop-pending.png`，夹具先预置非空旧成功message、5项未补全及旧downloadTriggered/downloadError，再断言旧成品/消息/时间/未补全和下载反馈全部隐藏，展开详情明确上次任务编号。
- 技术详情及警告：`desktop-details.png`、`desktop-warnings.png`。
- 旧记录补查：`desktop-history.png`。
- 360×900窄屏：`mobile-running.png`、`mobile-ready.png`、`mobile-zip.png`、`mobile-failed.png`、`mobile-multiple.png`、`mobile-multiple-bottom.png`。

已查看代表性桌面运行/ready/失败/多任务、窄屏运行/ready/多任务底部及pending截图。真实布局曾发现ready长文件名撑宽卡片，已增加minmax网格和min-width约束并重新截图；ScLinkText省略显示并可tooltip查看。浏览器断言验证360px无页面或卡片横向溢出、统计逐行和单位不拆、footer在视口内、多任务正文滚动、详情展开、收起重开不启动任务、按状态按钮、ready手动领取、原确认取消及确认期间旧entry移除后不启动任务、旧任务补查、pending旧结果隐藏和旧ID标记、未完整补全/重试提示。

入口沿用左下停靠，680px以下左上，与右下AI卡的原几何避让保持；未在真实全站导航和真实AI浮卡同时工作的生产会话中做端到端视觉验收，此项保持静态几何核对。

## 方案调整与未验收边界

仅增加一个可选项目详情API请求选项及独立display helper，不另建展示平台或改状态机。卡片CSS独立文件保证Vue≤400行。没有新增搜索、筛选、批量操作、取消或暂停功能。项目主色使用现有Element主题变量，继承真实公共弹窗标题外观，未复制参考的演示脚本。

本轮未运行真实后台、真实AI/数据库、实际文件保存、生产权限链和全站浏览器端到端；这些沿用上一轮环境验收边界。浏览器截图是受控任务数据，不能作为目标项目真实129批/1695项运行证据。窄屏长卡片需在限高正文内滚动查看下方操作，这是认可方案的滚动行为。没有为UI重编后端或重复后端业务回归。后端单实例与既有Word15兼容边界未改变。最终状态保持“实施完成待审核”，由父会话审查并统一交付。

## 2026-12-07 全局入口移至顶部工具栏

用户确认左下角入口位置不自然后，按已确认方案将入口放到顶部右侧、全屏按钮之前。新增 TestCaseExportTaskEntry.vue 复用原任务store与ScButton；显示“精简版用例导出”及数量、运行中提示，窄屏显示图标和数量，空任务隐藏。Header挂载该轻量入口；原TestCaseExportTasks仅保留全局弹窗，删除左下/窄屏左上固定定位。任务状态机、面板、恢复及下载行为不变，首轮执行记录表导出仍独立。

本次验证：无增量vue-tsc、Vite构建、三个Vue定向ESLint/Prettier、git diff --check均exit=0；五组前端回归87/87通过。Header371行、面板128行、新入口63行，均不超过400。日志及本次开始副本位于logs/testcase-export-entry-relocation-20261207/。本次未执行真实全站浏览器布局截图；位置经模板挂载与CSS静态检查，删除固定定位，实际位于header-right全屏操作前。未改后端、未提交或部署。
