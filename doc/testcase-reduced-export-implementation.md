# 测试用例精简版下载

## 行为与范围

下载版本弹窗增加“精简版测试用例”。生成和重新生成仍只有详细版、常规版。
功能性外层、子系统详情、普通特性 2–7、用例指引页统一接入。
精简下载保持入口原有范围；指引页为九特性合并，功能性外层为功能性全子系统。
功能性外层原有“下载全部测试用例（九特性详细版）”保持不变。
用户文档集、性能效率的独立直接下载，以及 AI 浮卡直接下载，保持原行为。

精简版逐测试项选择持久化记录中最近一次成功生成的版本。详细版仍按功能点拆分，常规版仍合并功能点；合并下载允许两种版本按测试项共存，不新增 AI 生成或落库版本。

只清空导出 Word 中以下字段值：

| 字段         | 来源属性                            |
| ------------ | ----------------------------------- |
| 首次测试结果 | `firstResult`                       |
| 首次测试时间 | `firstTestTime`                     |
| 回归测试结果 | `regressionResult`                  |
| 回归测试时间 | `regressionTestTime`                |
| 首次测试人员 | `firstTester`                       |
| 回归测试人员 | `regressionTester`                  |
| 结论         | Word 中按首次及回归结果计算的结论列 |

普通用例、用户文档集和性能效率的专用表格全部处理。性能表格首次结果的 `resultDetail` 优先值、结果中的问题说明、默认 `--` 等也随对应单元格一起清空。
字段标签、单元格、表格结构、备注、步骤、预期结果和其他内容保持原样；结论列和原六项一并留空，原始 VO、数据库记录不修改。

## 接口契约

沿用 `GET /asset/acceptance/result/aiTestCase/download`：

- 原版继续传 `caseType=detail` 或 `caseType=simple`，不传新参数。
- 精简版传 `exportMode=reduced`，不传 `caseType`；两者同时传入时拒绝请求。
- 九特性精简版再传 `scope=allFeatures`，仍禁止与单特性、子特性、子系统过滤混用。
- 成功精简导出带 `X-Test-Case-Export-Mode: reduced`，并暴露该响应头供跨域前端读取。
- 前端保存精简文件前检查确认头。旧服务忽略新参数或代理丢失确认头时明确报错，不把原版当作精简版下载。
- 前后端文件名均标记“精简版”。

## 最近成功版本的判定

后端读取对应逻辑测试项的详细版、常规版记录，复用来源适配和项目归属检查。
只把 `status=1` 视为成功，失败与降级记录不改变成功版本选择。
比较成功记录的 `updateTime`，历史记录缺失该值时使用 `createTime`。两版时间相同或不足以比较时提示重新生成，不固定选某一版。
选定最新成功记录后，再复用 `usableRecord` 校验当前素材和功能点指纹。最新版本已过期、内容无效或记录在校验期间变化时拒绝导出，不切换到旧版本。
缺少成功生成记录的普通测试项明确报错；不通过前端任务状态、最近点击或浏览器存储推断版本。
用户文档集、性能效率仍沿用已有专用生成/规则数据契约。

## 代码位置

前端：

- `src/types/projectProcess/testCases.d.ts`：下载模式和互斥的请求参数类型。
- `src/views/projectProcess/testCases/testCaseDownload.config.ts`：统一下载参数映射与文件名标签。
- `src/views/projectProcess/testCases/components/TestCaseVersionDialog.vue`：生成继续发 `select`，下载单独发 `download`，避免类型和行为串入生成流程。
- 功能性页面、`useTestCaseSplitView`、`useAllTestCasesDownload` 及对应模板：接入新模式，保持范围与 loading 逻辑。
- `src/api/projectProcess/testCases-api.ts`：下载结果确认检查。

后端位于 `D:/project/risk_assessment_system`，下列路径相对该目录：

- `ras-assessment/src/main/java/com/zjsc/ras/assessment/controller/AiTestCaseController.java`：模式校验、范围参数、版本读取、文件命名与响应确认。
- `ras-assessment/src/main/java/com/zjsc/ras/assessment/util/AiTestCaseExportPolicy.java`：最近成功版本选择及内容有效性检查。
- `ras-assessment/src/main/java/com/zjsc/ras/assessment/util/AiTestCaseWordBuilder.java`：在新生成的 Word 中清空七项值（原六项及结论）；遍历实际正文 XML，避免模板裁剪后的 POI 缓存含已分离表格。
- `ras-assessment/src/test/java/com/zjsc/ras/assessment/util/AiTestCaseReducedExportRegression.java`：独立 Java 回归夹具，不启动 Spring、不连接数据库、不调用 AI。

## 验证

在前端根目录运行：

```powershell
node script/verify-testcase-reduced-export.mjs
./script/verify-testcase-reduced-export.ps1
pnpm build
```

Java 验证脚本使用现有后端模块编译产物及部署依赖，不修改业务数据。可通过 `-BackendRoot`、`-Jdk` 指定本机目录。
夹具输出位于被 Git 忽略的 `logs/testcase-reduced-export/`。

已通过前端参数映射、服务确认检查、真实 SFC 编译后的生成/下载选项及事件验证。
前端 `pnpm build`、改动文件 ESLint / Prettier 检查，以及后端七模块 Maven `compile` 已通过。Maven 验证使用临时配置匹配本机已有的依赖缓存，未修改项目构建配置。
Java 回归覆盖详细/常规版本选择、失败/降级记录、时间缺失/并列、无成功记录、无效最新内容、过期最新记录拒绝、混合版本合并和非法参数。
8 份普通/集中、详细/常规 Word 样例共 299 条断言，核对七项为空、原版结论有值、非目标单元格及格式不变、正文段落不变、原始数据不变及重复处理幂等。

尚未使用真实项目数据库进行浏览器下载联调；上线需同步部署前后端。后端已有开发配置不属于本次改动。
