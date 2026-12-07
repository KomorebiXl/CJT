import type {
  TestCaseAiDownloadParams,
  TestCaseDownloadContext,
  TestCaseDownloadOptions,
  TestCaseDownloadScope,
  TestCaseDownloadVersion,
  TestCaseDownloadResult
} from '@/types/projectProcess/testCases'

export const testCaseDownloadVersionLabels: Record<
  TestCaseDownloadVersion,
  string
> = {
  simple: '常规版',
  detail: '详细版',
  compact: '精简版'
}

export const createTestCaseDownloadOptions = (
  caseType: TestCaseDownloadVersion = 'detail'
): TestCaseDownloadOptions => ({ caseType, contents: ['content'] })

export const isTestCaseDownloadSelectionValid = (
  options: TestCaseDownloadOptions
) =>
  !!options &&
  Object.hasOwn(testCaseDownloadVersionLabels, options.caseType) &&
  Array.isArray(options.contents) &&
  options.contents.length > 0 &&
  options.contents.length <= 2 &&
  new Set(options.contents).size === options.contents.length &&
  options.contents.every(value => value === 'content' || value === 'blank')

export const getTestCaseDownloadMode = (
  options: TestCaseDownloadOptions
): TestCaseAiDownloadParams['exportMode'] => {
  if (!isTestCaseDownloadSelectionValid(options)) {
    throw new Error('请选择一个用例版本，并至少勾选一种内容')
  }
  if (options.contents.length === 2) return 'bundle'
  return options.contents[0] === 'blank' ? 'blank' : undefined
}

/** 仅复制范围字段，旧任务中的版本、导出模式和其他参数不会覆盖本次选择。 */
export const buildTestCaseDownloadParams = (
  scope: TestCaseDownloadScope,
  options: TestCaseDownloadOptions
): TestCaseAiDownloadParams => {
  const exportMode = getTestCaseDownloadMode(options)
  if (typeof scope.subjectId !== 'string' || !scope.subjectId.trim()) {
    throw new Error('未获取到下载项目，请重新进入项目后下载')
  }
  if (scope.scope !== undefined && scope.scope !== 'allFeatures') {
    throw new Error('不支持的测试用例下载范围')
  }
  for (const key of ['feature', 'subFeature', 'subsystem'] as const) {
    if (scope[key] != null && typeof scope[key] !== 'string') {
      throw new Error('测试用例下载范围无效，请重新选择')
    }
  }
  const feature = scope.feature?.trim()
  const subFeature = scope.subFeature?.trim()
  const subsystem = scope.subsystem?.trim()
  if (scope.scope === 'allFeatures' && (feature || subFeature || subsystem)) {
    throw new Error('九特性下载不能同时指定特性、子特性或子系统')
  }
  return {
    subjectId: scope.subjectId.trim(),
    ...(scope.scope ? { scope: scope.scope } : {}),
    ...(feature ? { feature } : {}),
    ...(subFeature ? { subFeature } : {}),
    ...(subsystem ? { subsystem } : {}),
    caseType: options.caseType,
    ...(exportMode ? { exportMode } : {})
  }
}

export const getTestCaseDownloadFileName = (
  baseName: string,
  options: TestCaseDownloadOptions
) => {
  const mode = getTestCaseDownloadMode(options)
  // 旧任务文件名自带版本标记（常规版/详细版/精简版）时先消重，再追加本次选择。
  const name = baseName
    .replace(/\.(docx|zip)$/i, '')
    .replace(/-?(?:常规版|详细版|精简版)/g, '')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
  const version = testCaseDownloadVersionLabels[options.caseType]
  const suffix =
    mode === 'blank' ? '-空白' : mode === 'bundle' ? '-有内容及空白' : ''
  return `${name}-${version}${suffix}.${mode === 'bundle' ? 'zip' : 'docx'}`
}

/** 入口项目详情快照（详情接口失败时为 null） */
export type TestCaseProjectSnapshot = {
  id: number | string
  code: string
  name?: string
} | null

/**
 * 「确认 → 预取项目 → 下载」三入口共用编排（纯函数，便于契约测试验证异步编排）：
 * - busy 从确认保持到同步下载或异步受理完成，重复确认直接拒绝；
 * - 预取后项目/范围/卸载状态已变化时静默放弃，不提示旧错误；
 *   compact 受理后继续后台生成，入口守卫决定是否自动领取；旧版保留同步快照；
 * - 预取成功才构建下载上下文，文件名主体与失败提示由入口注入。
 */
export const runTestCaseScopeDownload = async (flow: {
  /** 忙态读取（重复确认拒绝） */
  isBusy: () => boolean
  /** 忙态置位/释放 */
  setBusy: (value: boolean) => void
  /** 当前项目标识（每次读取实时值，用于变化判定） */
  getProjectId: () => string | null | undefined
  /** 范围字段（确认时读取一次；allFeatures 或单特性过滤字段） */
  getScopeFields: () => Omit<TestCaseDownloadScope, 'subjectId'>
  getScopeLabel?: () => string
  /** 项目详情预取（入口注入，测试以 deferred mock 替换） */
  fetchProject: () => Promise<TestCaseProjectSnapshot>
  /** 入口是否已卸载/作废 */
  isDisposed: () => boolean
  /** 预取校验通过后构建文件名主体 */
  buildFileName: (detail: { id: number | string; code: string }) => string
  /** 公共 hook 下载（含错误提示与文件落盘） */
  runDownload: (
    context: TestCaseDownloadContext
  ) => Promise<TestCaseDownloadResult>
  /** 预取失败（无项目/详情不符）且状态未变化时的提示 */
  reportProjectError: () => void
}): Promise<TestCaseDownloadResult> => {
  if (flow.isBusy()) return { kind: 'not-started' }
  flow.setBusy(true)
  const subjectId = flow.getProjectId()
  const scopeFields = flow.getScopeFields()
  const scopeLabel = flow.getScopeLabel?.()
  try {
    const detail = await flow.fetchProject()
    const changed = () =>
      flow.isDisposed() ||
      flow.getProjectId() !== subjectId ||
      JSON.stringify(flow.getScopeFields()) !== JSON.stringify(scopeFields)
    // 预取期间已切换项目/范围或入口卸载：静默放弃，保持快照不提示旧错误
    if (changed()) return { kind: 'not-started' }
    if (!subjectId || !detail || String(detail.id) !== subjectId) {
      flow.reportProjectError()
      return { kind: 'not-started' }
    }
    return await flow.runDownload({
      scope: { subjectId, ...scopeFields },
      fileName: flow.buildFileName(detail),
      display: {
        projectName: detail.name,
        projectCode: detail.code,
        scopeLabel
      },
      isCurrent: () => !changed()
    })
  } finally {
    flow.setBusy(false)
  }
}

type DownloadFailure = {
  msg?: string
  message?: string
  response?: { data?: unknown }
} | null

/** 统一解析下载失败提示：业务 msg 优先，其次 message；Blob JSON 错误体提取 msg。 */
export const resolveTestCaseDownloadErrorMessage = async (
  error: unknown,
  fallback = '用例文档下载失败，请稍后重试'
): Promise<string> => {
  const failure = error as DownloadFailure
  let message = failure?.msg || failure?.message || fallback
  const data = failure?.response?.data
  if (data instanceof Blob) {
    try {
      const body: unknown = JSON.parse(await data.text())
      if (body && typeof body === 'object' && 'msg' in body) {
        const msg = (body as { msg?: unknown }).msg
        if (typeof msg === 'string' && msg) message = msg
      }
    } catch {
      // 非 JSON 错误响应保留原提示。
    }
  }
  return message
}
