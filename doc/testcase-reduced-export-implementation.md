# 测试用例原版及精简版打包下载

## 行为与范围

下载弹窗改为同屏选择：下载范围 → 用例版本 → 下载方式 → 统一下载按钮。
生成和重新生成仍只有详细版、常规版，不包含下载方式。

| 入口                     | 可用下载范围                                         |
| ------------------------ | ---------------------------------------------------- |
| 功能性外层               | 当前范围（功能性全部子系统）或全部测试用例（九特性） |
| 子系统详情及普通特性 2–7 | 固定当前子系统或特性                                 |
| 用例指引页               | 固定全部测试用例（九特性）                           |

原先功能性外层独立的“下载全部测试用例（九特性详细版）”选项收进下载范围，不再与版本并列。
用户文档集、性能效率的独立直接下载，以及 AI 浮卡直接下载，保持原行为。

用户显式选择详细版或常规版，默认仅下载该版本 Word；也可选择下载该版本及其精简版的 ZIP。压缩包恰好包含两份同范围、同版本文档，不单独提供精简版入口，不再根据最近生成时间选版。
切换范围、版本时保留下载方式；重新打开弹窗恢复当前入口范围、详细版、单份 Word 默认值。
打包时显示压缩包及两份文件的清单，文件名标记范围、版本和精简版；七项清空说明可展开查看。
下载期间禁止重复请求，失败时保留弹窗供重试，成功才关闭；取消、路由切换或范围变化后，旧请求不会关闭新弹窗。项目变化、离开页面后再返回、组件卸载时，过期响应不会保存到本机。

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

- 单份原版继续传 `caseType=detail` 或 `caseType=simple`，不传 `exportMode`，返回 DOCX。保留旧直接调用方不传版本时使用详细版的契约。
- 打包下载传所选 `caseType` 和 `exportMode=bundle`，返回 `application/zip`。打包必须显式指定详细版或常规版。
- 九特性集中下载传 `scope=allFeatures`，禁止与单特性、子特性、子系统过滤混用。
- 成功打包带 `X-Test-Case-Export-Mode: bundle`，并暴露该响应头供跨域前端读取。
- 前端保存 ZIP 前检查确认头、响应 MIME 及非空 Blob。旧服务忽略新参数、代理丢失确认头或错误返回 DOCX 时明确报错。
- 旧 `exportMode=reduced` 和未知模式、未知版本明确拒绝，不再支持单独精简下载。

## 同一份文档派生与完整返回

后端沿用所选版本的 `currentRecords`、`usableRecord` 及既有下载闸门。所选范围没有该版本的可用记录或素材过期时提示，不查询另一版本补齐。
普通下载的已有部分记录/原文兜底策略保留，两种下载方式使用相同的原版内容。
用户文档集、性能效率仍沿用已有专用生成/规则数据契约。

后端只组装一次原版并序列化为字节，再读取这些字节创建独立副本，对副本执行七项清空。两份文档之间不重新查询项目、用例、支持文件或文档集，不重新生成 AI 内容。
原版字节、精简版字节和完整 ZIP 全部准备成功后才设置成功响应头并写出。精简处理或打包失败时不返回缺文件 ZIP，也不回退成单份 Word。
ZIP 及中间文档在请求内存中生成，峰值内存高于单份 Word；超大项目需要按真实文档规模验收。网络中断仍可能导致浏览器收到传输失败，不能承诺网络层绝不出现不完整下载。

## 代码位置

前端：

- `src/types/projectProcess/testCases.d.ts`：下载范围、版本、格式及异步处理函数类型。
- `src/views/projectProcess/testCases/testCaseDownload.config.ts`：统一请求参数和原版、精简版、ZIP 文件名。
- `src/views/projectProcess/testCases/components/TestCaseVersionDialog.vue`：保留生成选项，下载交给独立私有组件，路由/外部范围变化关闭弹窗。
- `src/views/projectProcess/testCases/components/TestCaseDownloadDialog.vue`：复用 ScDialog、ScBaseForm、ScRadio 和 ScButton；同屏表单、文件清单、七项说明及异步提交。仅成功关闭弹窗，按钮通过 Promise 自动 loading。
- 功能性页面、`useTestCaseSplitView`、`useAllTestCasesDownload` 及对应模板：绑定各入口合法范围，透传明确选择，屏蔽旧项目或旧页面的异步响应。
- `src/api/projectProcess/testCases-api.ts`：下载结果确认检查。

后端位于 `D:/project/risk_assessment_system`，下列路径相对该目录：

- `ras-assessment/src/main/java/com/zjsc/ras/assessment/controller/AiTestCaseController.java`：模式校验、范围参数、版本读取、文件命名与响应确认。
- `ras-assessment/src/main/java/com/zjsc/ras/assessment/util/AiTestCaseDownloadWriter.java`：原版序列化、从原版字节派生精简版、生成完整 ZIP 后写响应。原来的 `AiTestCaseExportPolicy.java` 已移除。
- `ras-assessment/src/main/java/com/zjsc/ras/assessment/util/AiTestCaseWordBuilder.java`：在新生成的 Word 中清空七项值（原六项及结论）；遍历实际正文 XML，避免模板裁剪后的 POI 缓存含已分离表格。

## 验证记录

本次验证已完成。按清理要求，专用验证脚本、后端测试夹具、Word/ZIP 样例、截图、日志和隔离浏览器缓存已删除；保留以下验收记录。

前端构建命令仍可在项目根目录运行：

```powershell
pnpm build
```

前端回归覆盖参数及文件名映射、ZIP 确认检查、默认值、保持各维度选择、固定范围边界、重复请求、失败重试、路由/范围/弹窗会话切换保护和生成隔离。
下载 Hook 回归覆盖项目变化、离开后回到同一路由、卸载、空文件响应、失败 loading 清理，以及两版两种方式的显式参数传递。
真实 Vue 公共组件在隔离浏览器中进行了 760/360 像素布局及交互检查，未连接业务接口。
前端 `pnpm build`、改动文件 ESLint / Prettier 检查，以及后端七模块 Maven `compile` 已通过。Maven 验证使用临时配置匹配本机已有的依赖缓存，未修改项目构建配置。
Java 回归覆盖显式版本、禁止自动切版、过期记录拒绝、非法参数，以及两范围×两版本的单份 Word 和 ZIP。
共 588 条断言，生成 4 个 ZIP 和 12 份独立 Word 样例；每个 ZIP 解压后恰好两份可解析 Word，原版与单独下载内容一致，精简版七项为空，非目标单元格及格式、正文段落、原始数据不变。还覆盖重复清空幂等及精简失败时不写成功响应。

尚未使用真实项目数据库进行浏览器下载联调；上线需同步部署前后端。后端已有开发配置不属于本次改动。
