# 请求层错误处理修复方案

> 实施方：Codex　|　验收方：紫涵
> 实施前先读 `AGENTS.md`。本文档就是本次任务的方案，实施时按文中步骤逐步执行，每完成一步说明改动，再继续下一步。

## 一、背景与问题

请求层（`src/utils/request/`）目前有三个问题：

| # | 问题 | 位置 | 后果 |
| --- | --- | --- | --- |
| P1 | HTTP 层错误（非 2xx、超时、断网）只 `console.error`，不提示用户 | `interceptors.ts` → `globalResponseInterceptorCatch` | 接口挂了，页面没有任何反应 |
| P2 | HTTP 状态码 401 不触发重新登录（只处理了业务码 401） | 同上 | 后端直接返回 401 时，用户卡在页面上 |
| P3 | 未登记在 `BUSINESS_CODE` 的业务码只打 `console.warn`，不提示用户 | `handler/errorHandler.ts` → `handleBusinessError` | 后端返回的 `msg` 用户看不到 |
| P4 | 所有 Blob 响应都先 `.text()` + `JSON.parse` | `interceptors.ts` → `globalResponseInterceptor` | 下载大文件时把整个文件读成字符串，内存和耗时都浪费 |
| P5 | 错误提示重复：拦截器弹过一次，`safeRequest` 又弹一次"提交失败！" | `safeRequest.ts` | 同一个错误弹两条，且第二条信息更笼统 |

另有一个小问题：

| # | 问题 | 位置 |
| --- | --- | --- |
| P6 | 浏览器不支持 `crypto` 时，`generateRandomKey` 返回字符串 `'API no supported'` 当作密钥 | `src/utils/jsencrypt.ts` |

## 二、范围

**本次要改的文件：**

- `src/utils/request/type.ts`
- `src/utils/request/interceptors.ts`
- `src/utils/request/handler/errorHandler.ts`
- `src/utils/safeRequest.ts`
- `src/utils/jsencrypt.ts`（**只改 `generateRandomKey`**）
- `src/utils/routerInterceptor.ts`
- `src/views/projectProcess/testCases/useAllTestCasesWorkflow.ts`
- `src/views/projectProcess/testCases/useTestCaseGeneration.ts`
- 第 4 步审计中确认需要改的 catch 块

**禁止改动：**

- `src/constant/encryptionKey.ts` 以及 `jsencrypt.ts` 中除 `generateRandomKey` 以外的任何代码。后端仍在使用这对密钥，一个字符都不要动。
- `src/utils/request/index.ts` 的 `SCRequest` 类结构与 `download` 方法。
- 业务成功（`code == 200`）时的返回值：仍然返回 `res.data`，下载仍然返回完整 `AxiosResponse`。现有调用方不需要因此修改。

## 三、核心设计：错误"已处理"标记

问题的根源是调用方不知道拦截器有没有提示过用户，所以要么都不弹，要么重复弹。解决办法：**拦截器提示过用户的错误，统一打上 `handled: true` 标记**，调用方看到这个标记就不再提示。

### 3.1 类型（`type.ts`）

```ts
/** 业务错误：拦截器对 code != 200 的响应 reject 的对象（保持原有 code / msg 字段不变） */
export interface BusinessError {
  code: number
  msg: string
  /** 拦截器是否已经提示过用户 */
  handled: boolean
}

export interface SCRequestConfig<T = AxiosResponse> extends AxiosRequestConfig {
  // ……原有字段保留
  /** 为 true 时拦截器不弹任何错误提示（handled 为 false），由调用方自行处理 */
  silentError?: boolean
}
```

HTTP 错误**继续 reject 原 `AxiosError` 对象**（有调用方可能读 `error.response`），只在对象上追加 `handled` 属性，不要换成别的结构。

### 3.2 判断工具（`errorHandler.ts`）

```ts
/** 错误是否已由请求层提示过用户 */
export const isHandledError = (error: unknown): boolean =>
  typeof error === 'object' &&
  error !== null &&
  (error as { handled?: unknown }).handled === true
```

`hasBusinessErrorHandler` 保留导出，加 `@deprecated` 注释，指向 `isHandledError`。

## 四、实施步骤

### 第 1 步：业务错误（P3）

修改 `handleBusinessError`：

- 已登记的 code：行为不变（401 弹重新登录，其余弹 `message ?? BUSINESS_CODE[code]`）。
- 未登记的 code：保留 `console.warn`，**同时** `ElMessage.error(message || '操作失败')`。
- 增加 `silent` 参数：为 `true` 时什么都不弹，直接返回。
- 返回值改为 `boolean`，表示本次是否提示了用户。

`globalResponseInterceptor` 中业务失败的 reject 对象改为 `{ code, msg, handled }`，其中 `handled` 取上面的返回值。`silentError` 从 `res.config` 上读取。

### 第 2 步：HTTP 错误（P1、P2）

重写 `globalResponseInterceptorCatch`，按以下顺序判断：

| 情况 | 判断方式 | 处理 |
| --- | --- | --- |
| 请求被取消 | `axios.isCancel(error)` | 不提示，直接 reject，`handled` 不设 |
| `silentError: true` | `error.config?.silentError` | 不提示，`handled = false` |
| HTTP 401 | `status === 401` | 调用 `errorHandler.ts` 中现有的重新登录弹窗逻辑（需把 `showReloginConfirm` 导出或封装一个函数），`handled = true` |
| 错误响应体是 JSON 格式的 Blob | `error.response?.data instanceof Blob` 且 `type` 含 `application/json` | 解析出 `msg`，优先用它提示，`handled = true` |
| 超时 | `error.code === 'ECONNABORTED'` 或 `'ETIMEDOUT'` | 提示"请求超时，请稍后重试"，`handled = true` |
| 无响应（断网、跨域、服务没起） | `!error.response` | 提示"网络异常，请检查网络连接"，`handled = true` |
| 其余状态码 | — | 提示 `HTTP_ERROR_CODE[status] ?? \`请求失败(${status})\``，`handled = true` |

要求：

- 同一时间多个请求同时失败时，同样的提示只弹一条。用 `ElMessage` 的 `grouping: true` 实现即可，不要自己写去重逻辑。
- `sensitiveBody` 相关的日志逻辑保持不变。
- 提示统一走 `ElMessage.error`，与 `handleBusinessError` 保持一致。

### 第 3 步：Blob 响应（P4）

`globalResponseInterceptor` 的 Blob 分支：

- 只有 `res.data.type` 包含 `application/json` 时才执行 `.text()` + `JSON.parse`。
- 解析后 `code == 200`：说明不是错误，直接 `return res`。
- 解析后 `code != 200`：走第 1 步的业务错误流程，reject `{ code, msg, handled }`。
- 解析失败：`return res`。
- 其他类型的 Blob（文件流）：直接 `return res`，不读取内容。

### 第 4 步：调用方去重（P5）

1. **`safeRequest.ts`**：`showError` 为 `true` 时，只有在 `!isHandledError(err)` 的情况下才弹 `message ?? '提交失败！'`。函数签名和返回值不变。
2. **三处 `hasBusinessErrorHandler` 调用**（`routerInterceptor.ts`、`useAllTestCasesWorkflow.ts`、`useTestCaseGeneration.ts`）：把条件 `failure.code === undefined || !hasBusinessErrorHandler(failure.code)` 改为 `!isHandledError(error)`。
3. **审计**：在 `src/views`、`src/hooks`、`src/store`、`src/components` 中搜索 `catch` 块里调用 `ElMessage.error` / `ScMessage.error` 的地方。
   - **先输出清单，不要直接改**：文件、行号、catch 的是哪个请求、建议怎么改。
   - 只有 catch 的是请求错误、并且会和拦截器重复提示的，才加 `if (!isHandledError(error))` 判断。
   - 表单校验失败、用户取消 `scConfirm`、本地逻辑错误等，不要动。
   - 清单确认后再修改。

### 第 5 步：`generateRandomKey`（P6）

`else` 分支改为 `throw new Error('当前浏览器不支持 crypto.getRandomValues，无法生成安全密钥')`。该函数其他部分以及文件中其他函数一律不动。

### 第 6 步：自检

```bash
pnpm exec vue-tsc -b --noEmit
pnpm exec eslint .
```

两项都必须 0 error，并且不新增 warning。

## 五、交付物

完成后在 `doc/` 下新建 `request-error-handling-fix-implementation.md`，内容包括：

1. 改动文件清单，每个文件一句话说明改了什么。
2. 第 4 步的审计清单：哪些改了，哪些没改，没改的原因。
3. 自检命令的输出结果。
4. 与本方案不一致的地方及原因。没有就写"无"。

## 六、验收标准（紫涵逐条检查）

| # | 场景 | 期望 |
| --- | --- | --- |
| A1 | 接口返回 HTTP 500 | 弹一条"服务器内部错误"，不再弹"提交失败！" |
| A2 | 断网或后端没启动 | 弹一条"网络异常，请检查网络连接" |
| A3 | 请求超时 | 弹一条"请求超时，请稍后重试" |
| A4 | HTTP 401 | 弹重新登录确认框，多个请求同时 401 时只弹一个 |
| A5 | 业务码 401 | 行为与修改前一致 |
| A6 | 未登记的业务码（如 `{ code: 601, msg: 'xxx' }`） | 弹出后端返回的 `xxx` |
| A7 | 业务失败 + 外面包了 `safeRequest` | 只弹一条，内容是后端返回的 msg |
| A8 | `silentError: true` 的请求失败 | 不弹提示，调用方 catch 拿到 `handled === false` |
| A9 | 请求被取消 | 不弹提示 |
| A10 | 正常下载文件 | 文件正常下载，拦截器不读取文件内容 |
| A11 | 下载接口返回 JSON 错误（HTTP 200 或 500） | 弹出后端返回的 msg |
| A12 | 业务成功 | 返回值结构与修改前完全一致 |
| A13 | `encryptionKey.ts` | `git diff` 中无任何改动 |
| A14 | `jsencrypt.ts` | 只有 `generateRandomKey` 有改动 |
| A15 | 类型检查与 lint | `vue-tsc` 0 error，`eslint` 0 error，warning 不增加 |
| A16 | 文件行数 | 改动过的文件都不超过 400 行 |
