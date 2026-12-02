# 请求层错误处理修复实施记录

日期：2026-12-02。

依据：`AGENTS.md`、`doc/request-error-handling-fix-plan.md` 及实施期间用户逐步确认的补充要求。

实施分支：`request-error-handling`。分支基于 `main` 的 `727f56e48dddbf2c53c6814f7517c4135d59afab`，未合并到 `main`。

状态：第 1～3 步、4.1 和 4.2 已经用户验收；4.3 按确认明细完成并单独提交、推送为 `957fe19`；第 5、6 步及本文档已完成，待最终验收。以下静态检查和行为检查不替代浏览器实际交互验收。

## 一、改动文件清单

| 文件 | 改动说明 | 最终行数 |
| --- | --- | --- |
| `src/utils/request/type.ts` | 新增 `BusinessError` 和 `silentError`，保持原有配置字段及拦截器类型。 | 37 |
| `src/utils/request/handler/errorHandler.ts` | 业务错误返回是否已提示，补充未知码提示、静默处理和 `isHandledError`，保留并弃用旧判断工具，导出共用重新登录弹窗。 | 68 |
| `src/utils/request/interceptors.ts` | 业务错误携带 `handled`，补全 HTTP 错误提示、静默与取消处理，并按 MIME 和数字失败码判断 JSON Blob。 | 127 |
| `src/utils/safeRequest.ts` | 仅在 `showError && !isHandledError(err)` 时提示，原签名和元组返回值不变。 | 22 |
| `src/utils/routerInterceptor.ts` | 初始化失败提示由业务码白名单判断改为 `isHandledError(error)`。 | 152 |
| `src/views/projectProcess/testCases/useAllTestCasesWorkflow.ts` | 全项目提取、生成失败时按错误标记跳过重复提示。 | 173 |
| `src/views/projectProcess/testCases/useTestCaseGeneration.ts` | 普通特性生成失败时按错误标记跳过重复提示。 | 233 |
| `src/store/modules/ai-task-store.ts` | 只在下载和停止任务两个 catch 的提示外增加判断，保留恢复轮询和清理状态。 | 507 |
| `src/views/system/dict/dictData.vue` | 字典上下文加载失败时仅给消息增加判断，`loadFailed` 照常赋值。 | 285 |
| `src/views/projectProcess/testCases/useAllTestCasesDownload.ts` | 全项目下载失败时仅给弹出消息增加判断，保留 `downloadError` 赋值及错误正文解析。 | 78 |
| `src/views/projectProcess/testCases/components/TestCaseSplitView.vue` | 在范围提取、文档集生成和下载的三个 catch 中仅给消息增加判断。 | 599 |
| `src/views/projectProcess/testCases/testCasesFunctionality/index.vue` | 在提取和下载两个 catch 中仅给消息增加判断。 | 316 |
| `src/views/projectProcess/reportManagement/components/GenerateReportDialog.vue` | 生成报告失败时仅给消息增加判断，保留停止进度及阶段重置。 | 354 |
| `src/utils/jsencrypt.ts` | 仅将 `generateRandomKey` 的不支持 crypto 分支改为抛出指定错误。 | 78 |
| `doc/request-error-handling-fix-implementation.md` | 记录实施范围、审计取舍、检查结果和经确认的方案调整。 | 201 |

说明：`ai-task-store.ts` 和 `TestCaseSplitView.vue` 原本分别为 502、592 行，用户明确要求本次不拆分，只加判断，因此保留既有超长结构；其余改动源码均不超过 400 行。

## 二、实现要点与兼容性

- 普通业务成功仍返回 `res.data`；正常下载仍返回完整 `AxiosResponse`，未修改 `SCRequest` 类或 `download` 方法。
- 业务失败 reject `{ code, msg, handled }`；静默业务失败 `handled === false`。
- HTTP 错误仍 reject 原 `AxiosError` 对象，保留 `response` 等字段，仅追加 `handled`；静默请求设置为 `false`。
- `axios.isCancel(error)` 位于 HTTP 错误处理函数第一条语句，取消请求不记录该错误日志、不提示、不设置 `handled`。
- HTTP 401 与业务 401 共用现有重新登录弹窗和同时只显示一个弹窗的逻辑；其他 HTTP 提示使用 `ElMessage.error({ message, grouping: true })`。
- 非取消请求的 `sensitiveBody` 日志分支保持原样，敏感请求只记录错误摘要。
- HTTP 错误体是 JSON Blob 时优先读取非空字符串 `msg`；读取、解析失败或消息不合法时回退到超时、网络或 HTTP 状态提示。
- 成功响应中的 Blob 只有 MIME 包含 `application/json` 才读取；只有解析到 `typeof code === 'number' && code != 200` 才走业务错误处理，其余返回原 `res`。
- 已登记业务码的普通提示使用 `message || BUSINESS_CODE[code]`，空字符串也会回退。
- 不支持 crypto 时抛出 `当前浏览器不支持 crypto.getRandomValues，无法生成安全密钥`，不再返回伪密钥字符串。

## 三、第 4 步审计清单与实施结果

### 3.1 审计范围和计数

对 `src/views`、`src/hooks`、`src/store`、`src/components` 搜索 `ElMessage.error`、`ScMessage.error`，再用 TypeScript AST 核对 catch / Promise.catch 归属及间接调用。

共核对 61 个含消息标识符的文件，定位 30 处显式错误消息调用，其中 16 处直接位于 catch 中；另外发现模型配置两个 catch 共用提示函数，以及一处 `safeRequest` 元组后的错误分支。`src/hooks` 中未发现指定两种消息调用位于 catch 的情况。

用户确认消息称“9 处”，但逐项明细实际列出 10 个提示点。按明细实施，共 6 个文件、10 个提示点；未扩大到其他审计候选。

### 3.2 已完成的 4.1、4.2

| 文件及最终位置 | 结果 |
| --- | --- |
| `src/utils/safeRequest.ts:17` | 仅在允许显示且错误未处理时提示；保留自定义文案及返回元组。 |
| `src/utils/routerInterceptor.ts:81` | 以 `isHandledError(error)` 判断初始化失败提示。 |
| `src/views/projectProcess/testCases/useAllTestCasesWorkflow.ts:141` | 跳过已处理错误的提示，消息调用位于 142 行。 |
| `src/views/projectProcess/testCases/useTestCaseGeneration.ts:208` | 跳过已处理错误的提示，消息调用位于 209 行。 |

上述四文件已作为 `a9b9f90` 提交并推送；两个生成 composable 在 4.3 未再次修改。

### 3.3 用户确认并已修改的 4.3 明细

“原 catch／提示”使用审计提交 `a9b9f90` 的行号；“当前提示”使用本次实施后的行号。所有位置统一使用 `if (!isHandledError(error))` 包住原有提示；无参数 catch 增加 `error` 参数。

| 文件 | 原 catch／提示 | 当前提示 | 对应请求与保留行为 |
| --- | --- | --- | --- |
| `src/store/modules/ai-task-store.ts` | 425／426 | 428 | `downloadAiTestCaseAPI`、`downloadFile`；保留 downloading 清理。 |
| 同上 | 455／456 | 460 | `stopAiTestCaseAPI`；保留失败后恢复轮询及 stopping 清理。 |
| `src/views/system/dict/dictData.vue` | 243／245 | 247 | `getDictTypeDetailAPI`、`getDictTypeOptionsAPI`；`loadFailed` 始终赋值。 |
| `src/views/projectProcess/testCases/useAllTestCasesDownload.ts` | 49／68 | 70 | `downloadAiTestCaseAPI` 及本地校验、下载；`downloadError` 照常赋值，保留项目一致性检查。 |
| `src/views/projectProcess/testCases/components/TestCaseSplitView.vue` | 188／189 | 191 | `aiTaskStore.start(..., 'extract')` → `extractFunctionPointsAPI`；保留 pending 清理及本地状态错误反馈。 |
| 同上 | 214／215 | 219 | `aiTaskStore.start(..., 'docset')` → `generateDocSetAPI`；保留本地状态错误反馈。 |
| 同上 | 268／269 | 275 | `downloadAiTestCaseAPI`、`downloadFile`；保留 downloading 清理。 |
| `src/views/projectProcess/testCases/testCasesFunctionality/index.vue` | 118／119 | 121 | `aiTaskStore.start(..., 'extract')` → `extractFunctionPointsAPI`；保留 pending 清理。 |
| 同上 | 146／147 | 151 | `downloadAiTestCaseAPI`、`downloadFile`；保留 downloading 清理。 |
| `src/views/projectProcess/reportManagement/components/GenerateReportDialog.vue` | 136／138 | 140 | `generateSubjectReportAPI`；`stopProgress()` 和 stage 重置始终执行。 |

以上 catch 也可能捕获本地异常；本地错误没有 `handled: true`，原有提示仍会执行，未提前返回整个 catch。

### 3.4 未修改的审计项及原因

下表位置均为审计时 `a9b9f90` 的行号。同文件新增 import 或判断产生的后续行号迁移，不表示这些语句被修改。

| 文件及审计位置 | 结论与原因 |
| --- | --- |
| `src/views/projectProcess/testCases/components/FunctionPointPanel.vue:164/166` | 保存请求错误可能与拦截器重复提示，但用户明确排除本次修改；保留原状态及消息。 |
| `src/components/FileReferenceInput/index.vue:175/176、275/276、301/302` | 用户明确不改；三处均为本地剪贴板复制、粘贴失败，不是请求错误。 |
| `src/views/adminManagement/aiModelConfig/composables/useAiModelConfig.ts:26、38/39、77/78` | 两个 catch 通过 `showTransportError` 提示加载、测试或保存配置错误；未列入最终确认明细，保持原样，HTTP/网络失败仍有重复提示可能。 |
| `src/views/projectProcess/components/GenerateTestLogDialog.vue:96/98` | `safeRequest(generateTestLogAPI(...), { showError: false })` 后另行提示，不在字面 catch 内且未列入确认明细；保持原样，仍有重复提示可能。 |
| `src/components/ScBaseComponents/ScResourcePage/hooks/useExport.ts:15、48、52` | 缺少导出 URL 或成功响应内容校验失败的本地分支；catch 仅关闭 loading，没有额外错误消息。 |
| `src/views/projectProcess/testCases/components/CaseDetailPanel.vue:169` | 请求成功后按单项生成结果状态提示失败，拦截器不会替它提示。 |
| `src/views/userInfo/components/userAvatar.vue:71` | 图片类型的本地校验。 |
| `src/components/ScUploadDragger/index.vue:47` | 文件扩展名的本地校验。 |
| `src/views/projectProcess/planGuidelines/components/BatchImportDialog.vue:180` | 重复文件类型的本地校验。 |
| `src/views/systemTools/codeGeneration/edit.vue:39` | 缺少代码生成表 ID 的本地参数检查。 |
| `src/views/system/dict/dictData.vue:221` | 缺少字典类型参数的本地检查，原语句保留，现为 222 行。 |
| `src/views/projectProcess/testCases/testCasesFunctionality/index.vue:110` | 项目切换后的本地一致性检查，原语句保留，现为 111 行。 |
| `src/views/projectProcess/testCases/components/TestCaseSplitView.vue:134、180` | 项目不存在或提取范围变化的本地提示，原语句保留，现为 135、181 行。 |
| `src/hooks/useDeleteAction.ts:67` 及页面内单独捕获 `scConfirm` 的块 | 用户取消操作时中止流程，没有请求重复错误消息，均不改。 |
| `src/utils/processProject.ts:27` | 用户明确不改；该工具吞掉项目详情请求错误并返回 null，后续本地错误没有原 handled 标记，单独增加提示判断无法消除这条链路所有重复提示。 |

因此，本次只声明已确认范围内完成去重，不声明所有页面所有失败路径均无重复提示。

## 四、第 6 步自检命令与输出

运行目录：`D:/project/rebuild_project`。以下为第 5 步修改完成后执行的最终源码自检；随后只新增本文档，没有再改源码。

### 4.1 类型检查

```text
> pnpm exec vue-tsc -b --noEmit
退出码：0
标准输出／错误输出：空，无类型错误。
```

### 4.2 ESLint

```text
> pnpm exec eslint .
退出码：0

ESLintIgnoreWarning: The ".eslintignore" file is no longer supported.
Switch to using the "ignores" property in "eslint.config.js".

src/auto-import.d.ts
  1:1  warning  Unused eslint-disable directive (no problems were reported)

src/components/ScBaseComponents/ScResourcePage/hooks/useExport.ts
  55:14  warning  'e' is defined but never used  @typescript-eslint/no-unused-vars

src/components/ScBaseComponents/ScTable/index.vue
   44:11  warning  'style' is assigned a value but never used        @typescript-eslint/no-unused-vars
   44:25  warning  '_class' is assigned a value but never used       @typescript-eslint/no-unused-vars
  110:7   warning  'collapseAll' is assigned a value but never used  @typescript-eslint/no-unused-vars

src/utils/request/index.ts
  80:29  warning  '_m' is assigned a value but never used  @typescript-eslint/no-unused-vars

src/utils/storage.ts
  66:14  warning  'error' is defined but never used  @typescript-eslint/no-unused-vars

src/views/login/index.vue
  55:15  warning  '_' is assigned a value but never used  @typescript-eslint/no-unused-vars

src/views/projectProcess/planGuidelines/components/BatchImportDialog.vue
  116:15  warning  '_' is defined but never used  @typescript-eslint/no-unused-vars

src/views/projectProcess/testPlanReview/functionality/index.vue
  91:17  warning  '_' is assigned a value but never used  @typescript-eslint/no-unused-vars

10 problems (0 errors, 10 warnings)
0 errors and 1 warning potentially fixable with the --fix option.
```

以上日志省略机器路径前缀、进程号和帮助链接，保留诊断位置及内容。10 条规则 warning 和 `.eslintignore` 工具提示在第 1 步修改前即存在，本次没有增加，也未顺手修复无关文件。

### 4.3 分步行为检查和范围检查

使用临时 Node 脚本加载、转译真实 TypeScript 源码执行；消息组件为桩，AxiosError 和 Blob 使用真实运行时对象；未新增测试文件或修改依赖。

| 检查阶段 | 实际结果 | 覆盖内容 |
| --- | --- | --- |
| 第 2 步 | `All 25 behavior checks passed.` | HTTP 状态、断网、两类超时、取消、静默、并发 401、JSON Blob 消息回退、原错误对象与敏感日志。 |
| 第 3 步 | `All 29 behavior checks passed.` | 非 JSON Blob 不读取；成功、缺失或非数字 code、无效 JSON 返回原响应；数字失败码、静默、业务 401；取消请求在日志之前退出。 |
| 4.1、4.2 | `All 11 safeRequest behavior checks passed.` | 已处理错误不再提示；未处理错误保留兜底；自定义文案、showError 及元组、原错误引用保持不变。 |
| 4.3 | `All 30 catch behavior scenarios passed across exactly 10 approved sites.` | 直接执行这 10 处源码 catch/finally；每处覆盖已处理、未处理、本地错误，检查消息次数及原状态处理。 |
| 第 5 步 | `All 6 crypto/scope checks passed.` | 不支持 crypto 抛出指定错误；支持时 0/16/32 字节输出保持十六进制及长度；对称密钥返回结构不变；整个 jsencrypt.ts 与基线仅一条语句不同。 |

保护范围检查：

```text
> git diff main --exit-code -- src/constant/encryptionKey.ts src/utils/request/index.ts
退出码：0；无输出。

> git diff main --exit-code -- src/utils/processProject.ts src/views/projectProcess/testCases/components/FunctionPointPanel.vue src/components/FileReferenceInput/index.vue src/views/adminManagement/aiModelConfig/composables/useAiModelConfig.ts src/views/projectProcess/components/GenerateTestLogDialog.vue
退出码：0；无输出。

> git diff -- src/utils/jsencrypt.ts
仅 generateRandomKey 的 else 分支从返回 'API no supported' 改为抛出指定 Error。

> git diff --check
退出码：0；无空白错误。
```

未跳过提交信息校验或推送钩子；每次推送均执行仓库既有 `pnpm exec vue-tsc -b`。未进行浏览器 UI、真实后端故障或目标部署环境验收。

## 五、与原方案不一致的地方及原因

1. 已登记业务码的消息兜底从原方案的 `??` 改为 `||`：用户验收第 1 步后明确要求空字符串也回退。
2. JSON Blob 增加数字业务码校验：用户明确要求只将数字类型的非 200 code 当作错误，缺少 code 或其他类型均返回原响应。
3. 取消判断移至日志之前，静默判断改用 `error?.config?.silentError`：按第 2 步验收后的补充要求实施。
4. 4.3 仅落实最终确认明细中的 10 个提示点：未修改 FunctionPointPanel、模型配置、测试日志额外分支、剪贴板操作和 processProject；用户确认消息中的“9 处”按明确列出的 10 项执行。
5. 行数标准 A16 的例外：用户明确要求已有超长文件本次不拆分，只增加判断。ai-task-store.ts 最终 507 行、TestCaseSplitView.vue 最终 599 行；未将这两项表述为符合 400 行标准。

除上述用户确认的补充和范围调整外，无其他偏离。
