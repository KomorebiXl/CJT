import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildTestCaseDownloadParams,
  createTestCaseDownloadOptions,
  getTestCaseDownloadFileName,
  isTestCaseDownloadSelectionValid,
  resolveTestCaseDownloadErrorMessage,
  runTestCaseScopeDownload
} from '../src/utils/testCaseDownload.ts'
import { resolveAiTaskMeta } from '../src/store/modules/ai-task-meta.ts'

const cases = [
  { contents: ['content'], exportMode: undefined, extension: '.docx' },
  { contents: ['blank'], exportMode: 'blank', extension: '-空白.docx' },
  {
    contents: ['content', 'blank'],
    exportMode: 'bundle',
    extension: '-有内容及空白.zip'
  }
]

for (const [caseType, label] of [
  ['simple', '常规版'],
  ['detail', '详细版'],
  ['compact', '精简版']
]) {
  for (const { contents, exportMode, extension } of cases) {
    test(`${label} ${contents.join('+')} 保留范围并生成正确输出`, () => {
      const scope = Object.freeze({
        subjectId: 'task-project',
        feature: '2',
        subFeature: '21',
        subsystem: 'system-a'
      })
      const options = Object.freeze({
        caseType,
        contents: Object.freeze([...contents])
      })
      const expected = { ...scope, caseType }
      if (exportMode) expected.exportMode = exportMode
      assert.deepEqual(buildTestCaseDownloadParams(scope, options), expected)
      assert.equal(
        getTestCaseDownloadFileName('测试用例-项目号.docx', options),
        `测试用例-项目号-${label}${extension}`
      )
    })
  }
}

test('默认详细版、有内容，每次创建独立的复选数组', () => {
  const first = createTestCaseDownloadOptions()
  first.contents.push('blank')
  assert.deepEqual(createTestCaseDownloadOptions(), {
    caseType: 'detail',
    contents: ['content']
  })
  assert.equal(createTestCaseDownloadOptions('simple').caseType, 'simple')
})

test('空选择、非法版本、非法内容和重复内容均拒绝下载', () => {
  for (const options of [
    { caseType: 'detail', contents: [] },
    { caseType: 'unknown', contents: ['content'] },
    { caseType: 'toString', contents: ['content'] },
    { caseType: 'detail', contents: ['unknown'] },
    { caseType: 'detail', contents: ['blank', 'blank'] },
    { caseType: 'detail', contents: null },
    null
  ]) {
    assert.equal(isTestCaseDownloadSelectionValid(options), false)
    assert.throws(
      () => buildTestCaseDownloadParams({ subjectId: 'project-a' }, options),
      /请选择一个用例版本/
    )
  }
})

test('任务旧版本、导出模式和多余字段不污染本次选择', () => {
  const original = Object.freeze({
    subjectId: 'original-task-project',
    feature: '8',
    caseType: 'simple',
    exportMode: 'bundle',
    fileName: '旧文件.docx',
    unexpected: 'ignore'
  })
  assert.deepEqual(
    buildTestCaseDownloadParams(original, {
      caseType: 'compact',
      contents: ['content']
    }),
    {
      subjectId: 'original-task-project',
      feature: '8',
      caseType: 'compact'
    }
  )
})

test('九特性范围不混入单特性过滤字段', () => {
  const options = createTestCaseDownloadOptions('compact')
  assert.deepEqual(
    buildTestCaseDownloadParams(
      { subjectId: 'project-a', scope: 'allFeatures' },
      options
    ),
    { subjectId: 'project-a', scope: 'allFeatures', caseType: 'compact' }
  )
  for (const field of ['feature', 'subFeature', 'subsystem']) {
    assert.throws(
      () =>
        buildTestCaseDownloadParams(
          { subjectId: 'project-a', scope: 'allFeatures', [field]: '1' },
          options
        ),
      /九特性下载不能同时指定/
    )
  }
})

test('拒绝缺失项目和非法范围，不回填全局项目', () => {
  const options = createTestCaseDownloadOptions()
  for (const scope of [
    {},
    { subjectId: '' },
    { subjectId: '  ' },
    { subjectId: 123 },
    { subjectId: 'project-a', scope: 'unknown' },
    { subjectId: 'project-a', feature: 2 },
    { subjectId: 'project-a', subsystem: {} }
  ]) {
    assert.throws(() => buildTestCaseDownloadParams(scope, options))
  }
})

test('单特性与九特性的空过滤字段可归一，不改变范围语义', () => {
  assert.deepEqual(
    buildTestCaseDownloadParams(
      { subjectId: 'project-a', feature: '9', subFeature: '', subsystem: null },
      createTestCaseDownloadOptions()
    ),
    { subjectId: 'project-a', feature: '9', caseType: 'detail' }
  )
})

test('勾选顺序不改变双文档 ZIP 输出', () => {
  assert.equal(
    getTestCaseDownloadFileName('项目.ZIP', {
      caseType: 'compact',
      contents: ['blank', 'content']
    }),
    '项目-精简版-有内容及空白.zip'
  )
})

// ---- 第三块（前端接入）契约 ----

test('四种内容组合输出：仅content、仅blank、双选ZIP、全不选拒绝', () => {
  const scope = { subjectId: 'project-a', feature: '2' }
  const contentOnly = { caseType: 'compact', contents: ['content'] }
  assert.deepEqual(buildTestCaseDownloadParams(scope, contentOnly), {
    subjectId: 'project-a',
    feature: '2',
    caseType: 'compact'
  })
  const blankOnly = { caseType: 'detail', contents: ['blank'] }
  assert.deepEqual(buildTestCaseDownloadParams(scope, blankOnly), {
    subjectId: 'project-a',
    feature: '2',
    caseType: 'detail',
    exportMode: 'blank'
  })
  for (const contents of [
    ['content', 'blank'],
    ['blank', 'content']
  ]) {
    assert.deepEqual(
      buildTestCaseDownloadParams(scope, {
        caseType: 'simple',
        contents
      }),
      {
        subjectId: 'project-a',
        feature: '2',
        caseType: 'simple',
        exportMode: 'bundle'
      }
    )
  }
  const none = { caseType: 'detail', contents: [] }
  assert.equal(isTestCaseDownloadSelectionValid(none), false)
  assert.throws(
    () => buildTestCaseDownloadParams(scope, none),
    /请选择一个用例版本/
  )
})

test('旧任务文件名自带版本与导出标记时先消重再追加本次选择', () => {
  // 旧生成任务元信息：常规版/详细版前缀或后缀都要去除
  assert.equal(
    getTestCaseDownloadFileName('测试用例-常规版-CODE.docx', {
      caseType: 'compact',
      contents: ['content']
    }),
    '测试用例-CODE-精简版.docx'
  )
  assert.equal(
    getTestCaseDownloadFileName('测试用例-九特性-详细版-CODE.docx', {
      caseType: 'simple',
      contents: ['blank']
    }),
    '测试用例-九特性-CODE-常规版-空白.docx'
  )
  assert.equal(
    getTestCaseDownloadFileName('测试用例-p1-全部特性-常规版.docx', {
      caseType: 'detail',
      contents: ['content', 'blank']
    }),
    '测试用例-p1-全部特性-详细版-有内容及空白.zip'
  )
  // 旧恢复兜底名（subjectId 拼接 + 版本后缀）同样消重
  assert.equal(
    getTestCaseDownloadFileName('测试用例-p1-功能性-详细版.docx', {
      caseType: 'detail',
      contents: ['blank']
    }),
    '测试用例-p1-功能性-详细版-空白.docx'
  )
  // 无版本标记的名字只追加不改动
  assert.equal(
    getTestCaseDownloadFileName('测试用例-CODE-子系统A.docx', {
      caseType: 'detail',
      contents: ['content']
    }),
    '测试用例-CODE-子系统A-详细版.docx'
  )
})

test('双选 ZIP 强制 .zip，禁止沿用旧任务 .docx 后缀', () => {
  assert.match(
    getTestCaseDownloadFileName('测试用例-常规版-CODE.docx', {
      caseType: 'simple',
      contents: ['content', 'blank']
    }),
    /\.zip$/
  )
  assert.doesNotMatch(
    getTestCaseDownloadFileName('测试用例-CODE.docx', {
      caseType: 'simple',
      contents: ['content', 'blank']
    }),
    /\.docx$/
  )
})

test('任务旧参数（mode/taskId/旧版本/旧导出模式）全部不进入本次请求', () => {
  const taskLike = Object.freeze({
    subjectId: 'task-project',
    feature: '8',
    caseType: 'simple',
    exportMode: 'bundle',
    mode: 'overwrite',
    taskId: 'task-1',
    scopeLabel: '旧范围 · 常规版',
    fileName: '旧文件.docx'
  })
  assert.deepEqual(
    buildTestCaseDownloadParams(taskLike, {
      caseType: 'compact',
      contents: ['blank']
    }),
    {
      subjectId: 'task-project',
      feature: '8',
      caseType: 'compact',
      exportMode: 'blank'
    }
  )
  // 仅 content 时省略 exportMode，不残留任务的 bundle
  assert.deepEqual(
    buildTestCaseDownloadParams(taskLike, {
      caseType: 'detail',
      contents: ['content']
    }),
    {
      subjectId: 'task-project',
      feature: '8',
      caseType: 'detail'
    }
  )
})

// ---- 任务快照解析（ai-task-meta 纯模块）----

test('可信生成任务快照：下载范围白名单 + 生成版本仅 detail/simple', () => {
  const meta = resolveAiTaskMeta(
    {
      status: 'success',
      taskType: 'generate',
      subjectId: 'p1',
      taskId: 't1',
      scope: 'allFeatures',
      caseType: 'simple',
      total: 3
    },
    'p1'
  )
  assert.deepEqual(meta.downloadParams, {
    subjectId: 'p1',
    scope: 'allFeatures',
    caseType: 'simple'
  })
  assert.equal(meta.scopeLabel, '全部特性 · 常规版')
  assert.match(meta.fileName, /常规版/)
})

test('单特性快照组合子特性/子系统范围与详细版文案', () => {
  const meta = resolveAiTaskMeta(
    {
      status: 'running',
      taskType: 'generate',
      subjectId: 'p1',
      taskId: 't2',
      feature: '1',
      subFeature: '1',
      subsystem: 's9',
      caseType: 'detail'
    },
    'p1'
  )
  assert.deepEqual(meta.downloadParams, {
    subjectId: 'p1',
    feature: '1',
    subFeature: '1',
    subsystem: 's9',
    caseType: 'detail'
  })
  assert.equal(meta.scopeLabel, '功能性 · 子特性1 · 子系统s9 · 详细版')
})

test('提取任务不提供下载参数，范围文案不拼版本', () => {
  const meta = resolveAiTaskMeta(
    {
      status: 'running',
      taskType: 'extract',
      subjectId: 'p1',
      taskId: 't3',
      feature: '2'
    },
    'p1'
  )
  assert.equal(meta.downloadParams, null)
  assert.equal(meta.scopeLabel, '信息安全性')
  assert.equal(meta.fileName, '功能点提取-信息安全性.docx')
})

test('下载专用版本 compact 不能借任务快照回填；快照不可信退提交参数', () => {
  const submitted = {
    subjectId: 'p1',
    feature: '3',
    caseType: 'detail',
    mode: 'overwrite'
  }
  const meta = resolveAiTaskMeta(
    {
      status: 'running',
      taskType: 'generate',
      subjectId: 'p1',
      taskId: 't4',
      feature: '3',
      caseType: 'compact'
    },
    'p1',
    undefined,
    submitted
  )
  // 提交参数原样兜底，多余字段由下载参数白名单剔除；范围文案按提交参数拼版本
  assert.equal(meta.downloadParams, submitted)
  assert.equal(meta.scopeLabel, '兼容性 · 详细版')
})

test('项目不符且无提交参数的快照不可信，不提供下载参数', () => {
  const meta = resolveAiTaskMeta(
    {
      status: 'running',
      taskType: 'generate',
      subjectId: 'other-project',
      taskId: 't5',
      feature: '2',
      caseType: 'detail'
    },
    'p1'
  )
  assert.equal(meta.downloadParams, null)
  // 既有兜底：无范围可用时按空特性拼出占位文案（不猜测真实范围）
  assert.equal(meta.scopeLabel, '特性 · 详细版')
  // 完全无范围信息（提取任务且快照无特性）时退占位文案，不猜测真实范围
  const empty = resolveAiTaskMeta(
    {
      status: 'running',
      taskType: 'extract',
      subjectId: 'p1',
      taskId: 't5b'
    },
    'p1'
  )
  assert.equal(empty.downloadParams, null)
  assert.equal(empty.scopeLabel, '特性')
})

test('恢复兜底优先发起时登记的范围标签', () => {
  const meta = resolveAiTaskMeta(
    {
      status: 'running',
      taskType: 'generate',
      subjectId: 'p1',
      taskId: 't6',
      feature: '2',
      caseType: 'detail'
    },
    'p1',
    undefined,
    undefined,
    { scopeLabel: '发起时范围 · 常规版', fileName: '测试用例-发起时文件.docx' }
  )
  // 快照可信时下载范围照常给出，登记标签只接管展示文案
  assert.deepEqual(meta.downloadParams, {
    subjectId: 'p1',
    feature: '2',
    caseType: 'detail'
  })
  assert.equal(meta.scopeLabel, '发起时范围 · 常规版')
  assert.equal(meta.fileName, '测试用例-发起时文件.docx')
})

test('同任务显示信息优先于快照重算，不被当前页面覆盖', () => {
  const displayMeta = {
    subjectId: 'p1',
    taskId: 't7',
    scopeLabel: '原提交范围 · 详细版',
    downloadParams: { subjectId: 'p1', feature: '3', caseType: 'detail' },
    fileName: '测试用例-原文件.docx'
  }
  const meta = resolveAiTaskMeta(
    {
      status: 'success',
      taskType: 'generate',
      subjectId: 'p1',
      taskId: 't7',
      feature: '3',
      caseType: 'detail'
    },
    'p1',
    displayMeta
  )
  assert.equal(meta.scopeLabel, '原提交范围 · 详细版')
  assert.equal(meta.fileName, '测试用例-原文件.docx')
})

test('任务下载范围直接交给参数构建层时旧版本/模式不污染', () => {
  // 浮卡场景：meta.downloadParams 直接作为范围快照，本次选择 compact+双选
  const scope = resolveAiTaskMeta(
    {
      status: 'success',
      taskType: 'generate',
      subjectId: 'p1',
      taskId: 't8',
      scope: 'allFeatures',
      caseType: 'simple'
    },
    'p1'
  ).downloadParams
  assert.deepEqual(
    buildTestCaseDownloadParams(scope, {
      caseType: 'compact',
      contents: ['content', 'blank']
    }),
    {
      subjectId: 'p1',
      scope: 'allFeatures',
      caseType: 'compact',
      exportMode: 'bundle'
    }
  )
})

// ---- 下载失败提示解析 ----

test('Blob JSON 错误体提取业务 msg，非 JSON 保留原提示', async () => {
  const blobError = {
    message: 'Request failed',
    response: {
      data: new Blob([JSON.stringify({ msg: '范围不存在' })], {
        type: 'application/json'
      })
    }
  }
  assert.equal(
    await resolveTestCaseDownloadErrorMessage(blobError),
    '范围不存在'
  )
  const brokenBlob = {
    response: { data: new Blob(['<html>502</html>']) }
  }
  assert.equal(
    await resolveTestCaseDownloadErrorMessage(brokenBlob),
    '用例文档下载失败，请稍后重试'
  )
  assert.equal(
    await resolveTestCaseDownloadErrorMessage(
      new Error('网络中断'),
      '默认提示'
    ),
    '网络中断'
  )
  assert.equal(
    await resolveTestCaseDownloadErrorMessage({ msg: '业务失败' }, '默认提示'),
    '业务失败'
  )
  assert.equal(
    await resolveTestCaseDownloadErrorMessage(undefined, '默认提示'),
    '默认提示'
  )
})

// ---- 三入口共用「确认 → 预取项目 → 下载」编排（deferred mock 验证真实异步编排）----

const deferred = () => {
  let resolve
  const promise = new Promise(r => {
    resolve = r
  })
  return { promise, resolve: value => resolve(value) }
}

const makeFlow = overrides => {
  const state = {
    busy: false,
    reported: 0,
    downloads: [],
    busyDuringDownload: []
  }
  const flow = {
    isBusy: () => state.busy,
    setBusy: value => {
      state.busy = value
    },
    getProjectId: () => 'p1',
    getScopeFields: () => ({ feature: '2' }),
    fetchProject: async () => ({ id: 'p1', code: 'CODE-A' }),
    isDisposed: () => false,
    buildFileName: detail => `测试用例-${detail.code}-范围.docx`,
    runDownload: async context => {
      state.downloads.push(context)
      state.busyDuringDownload.push(state.busy)
      return { kind: 'download-triggered' }
    },
    reportProjectError: () => {
      state.reported += 1
    },
    ...overrides
  }
  return { state, flow }
}

const scopeOptions = () => ({
  caseType: 'compact',
  contents: ['content', 'blank']
})

test('编排：预取期间重复确认被拒绝，busy 从确认保持到下载结束', async () => {
  const gate = deferred()
  const { state, flow } = makeFlow({
    fetchProject: () => gate.promise
  })
  const first = runTestCaseScopeDownload(flow)
  const second = await runTestCaseScopeDownload(flow)
  assert.equal(second.kind, 'not-started', '重复确认直接拒绝')
  gate.resolve({ id: 'p1', code: 'CODE-A' })
  assert.equal((await first).kind, 'download-triggered')
  assert.equal(state.downloads.length, 1, '只下载一次')
  assert.equal(state.busyDuringDownload[0], true, '下载阶段仍在锁内')
  assert.equal(state.busy, false, '结束后释放锁')
})

test('编排：预取后换项目静默放弃，null 结果不提示旧错误', async () => {
  let currentProject = 'p1'
  const gate = deferred()
  const { state, flow } = makeFlow({
    getProjectId: () => currentProject,
    fetchProject: () => gate.promise
  })
  const pending = runTestCaseScopeDownload(flow)
  currentProject = 'p2'
  gate.resolve(null)
  assert.equal((await pending).kind, 'not-started')
  assert.equal(state.reported, 0, '不提示旧错误')
  assert.equal(state.downloads.length, 0)
  assert.equal(state.busy, false, '放弃后释放锁')
})

test('编排：预取后换范围静默放弃', async () => {
  let fields = { feature: '2' }
  const gate = deferred()
  const { state, flow } = makeFlow({
    getScopeFields: () => fields,
    fetchProject: () => gate.promise
  })
  const pending = runTestCaseScopeDownload(flow)
  fields = { feature: '3' }
  gate.resolve({ id: 'p1', code: 'CODE-A' })
  assert.equal((await pending).kind, 'not-started')
  assert.equal(state.reported, 0)
  assert.equal(state.downloads.length, 0)
})

test('编排：预取后入口卸载静默放弃', async () => {
  let disposed = false
  const gate = deferred()
  const { state, flow } = makeFlow({
    isDisposed: () => disposed,
    fetchProject: () => gate.promise
  })
  const pending = runTestCaseScopeDownload(flow)
  disposed = true
  gate.resolve({ id: 'p1', code: 'CODE-A' })
  assert.equal((await pending).kind, 'not-started')
  assert.equal(state.reported, 0)
  assert.equal(state.downloads.length, 0)
})

test('编排：详情失败/项目不符时提示一次且不下载', async () => {
  const { state, flow } = makeFlow({ fetchProject: async () => null })
  assert.equal((await runTestCaseScopeDownload(flow)).kind, 'not-started')
  assert.equal(state.reported, 1)
  assert.equal(state.downloads.length, 0)

  const mismatch = makeFlow({
    fetchProject: async () => ({ id: 'other', code: 'X' })
  })
  assert.equal(
    (await runTestCaseScopeDownload(mismatch.flow)).kind,
    'not-started'
  )
  assert.equal(mismatch.state.reported, 1)
  assert.equal(mismatch.state.downloads.length, 0)
})

test('编排：成功时下载上下文用确认时快照，isCurrent 跟踪实时变化', async () => {
  let currentProject = 'p1'
  const { state, flow } = makeFlow({
    getProjectId: () => currentProject
  })
  assert.equal(
    (await runTestCaseScopeDownload(flow)).kind,
    'download-triggered'
  )
  const context = state.downloads[0]
  assert.deepEqual(context.scope, {
    subjectId: 'p1',
    feature: '2'
  })
  assert.equal(context.fileName, '测试用例-CODE-A-范围.docx')
  assert.equal(context.isCurrent(), true)
  currentProject = 'p9'
  assert.equal(context.isCurrent(), false, '下载期间项目变化时旧错误被隔离')
  // 快照语义：旧请求已发出的仍可完成文件下载（runDownload 已被调用，不中断）
  assert.equal(state.downloads.length, 1)
})

test('编排：runDownload 异常仍释放锁（防御路径）', async () => {
  const { state, flow } = makeFlow({
    runDownload: async () => {
      throw new Error('hook 内部意外错误')
    }
  })
  await assert.rejects(() => runTestCaseScopeDownload(flow))
  assert.equal(state.busy, false, 'finally 释放锁')
})
