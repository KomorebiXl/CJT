import assert from 'node:assert/strict'
import test from 'node:test'
import {
  setupHarness,
  loadSrcModule,
  mountComponent,
  resetCaptures,
  resetStubState,
  clearStorage,
  cleanupRenderTmp,
  captures,
  states
} from './testcase-render-harness.mjs'

// 预取/下载用 deferred 门，验证真实异步编排而非只断言参数 helper
const deferred = () => {
  let resolve
  const promise = new Promise(r => {
    resolve = r
  })
  return { promise, resolve: value => resolve(value) }
}

const settle = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve()
  await new Promise(r => setTimeout(r, 0))
}

const blobBody = bytes => ({ data: new Blob([new Uint8Array(bytes)]) })

let vue
let pinia
let PROCESS_PROJECT_ID_KEY
let useTestCaseDownload
let TestCaseDownloadDialog
let AiTaskFloatCard
let ScBaseFormReal
let useAiTaskStore

test.before(async () => {
  const harness = await setupHarness()
  vue = harness.vue
  pinia = harness.pinia
  const constants = await loadSrcModule('constant/globalVariables.ts')
  PROCESS_PROJECT_ID_KEY = constants.PROCESS_PROJECT_ID_KEY
  useTestCaseDownload = (await loadSrcModule('hooks/useTestCaseDownload.ts'))
    .useTestCaseDownload
  TestCaseDownloadDialog = (
    await loadSrcModule(
      'views/projectProcess/testCases/components/TestCaseDownloadDialog.vue'
    )
  ).default
  AiTaskFloatCard = (
    await loadSrcModule('components/AiTaskFloatCard/index.vue')
  ).default
  ScBaseFormReal = (await loadSrcModule('components/ScBaseForm/index.vue'))
    .default
  useAiTaskStore = (await loadSrcModule('store/modules/ai-task-store.ts'))
    .useAiTaskStore
})

test.after(() => {
  cleanupRenderTmp()
})

test.beforeEach(() => {
  resetStubState()
  resetCaptures()
})

// ---- 公共 hook（真实 useTestCaseDownload + mock 请求/落盘链）----

const makeHook = () => {
  const scope = vue.effectScope()
  let hook
  scope.run(() => {
    hook = useTestCaseDownload()
  })
  return { scope, hook }
}

test('hook：下载中防重，第二次确认直接拒绝且只发一次请求', async () => {
  const { hook } = makeHook()
  const gate = deferred()
  let calls = 0
  states().api.submitTestCaseExport = () => {
    calls += 1
    return gate.promise
  }
  const context = {
    scope: { subjectId: 'p1', feature: '2' },
    fileName: '测试用例-CODE.docx'
  }
  const options = { caseType: 'compact', contents: ['content', 'blank'] }
  const first = hook.download(context, options)
  assert.equal((await hook.download(context, options)).kind, 'not-started')
  gate.resolve({ kind: 'task-accepted', taskId: '1'.repeat(32) })
  assert.equal((await first).kind, 'task-accepted')
  assert.equal(calls, 1)
  assert.equal(states().file.downloads.length, 0)
  assert.equal(
    states().messages[0].msg,
    '已提交后台生成，可在用例导出任务中查看进度'
  )
})

test('hook：任务旧参数不污染请求，白名单外字段全部剔除', async () => {
  const { hook } = makeHook()
  let captured
  states().api.downloadAiTestCaseAPI = async params => {
    captured = params
    return blobBody([1])
  }
  const result = await hook.download(
    {
      scope: {
        subjectId: 'task-project',
        feature: '8',
        caseType: 'simple',
        exportMode: 'bundle',
        mode: 'overwrite',
        taskId: 'task-1'
      },
      fileName: '测试用例-常规版-CODE.docx'
    },
    { caseType: 'detail', contents: ['content'] }
  )
  assert.equal(result.kind, 'download-triggered')
  assert.deepEqual(captured, {
    subjectId: 'task-project',
    feature: '8',
    caseType: 'detail'
  })
  assert.equal(states().file.downloads[0].name, '测试用例-CODE-详细版.docx')
})

test('hook：空 Blob 报错并提示，不落盘', async () => {
  const { hook } = makeHook()
  states().api.downloadAiTestCaseAPI = async () => ({ data: new Blob([]) })
  assert.deepEqual(
    await hook.download(
      { scope: { subjectId: 'p1', feature: '2' }, fileName: '测试用例.docx' },
      { caseType: 'detail', contents: ['content'] }
    ),
    { kind: 'not-started' }
  )
  assert.equal(
    hook.downloadError.value,
    '服务器未返回有效的用例文档，请稍后重试'
  )
  assert.equal(states().messages.length, 1)
  assert.equal(states().messages[0].type, 'error')
  assert.equal(states().file.downloads.length, 0)
})

test('hook：Blob JSON 业务错误提取 msg；已处理错误不重复提示', async () => {
  const { hook } = makeHook()
  states().api.downloadAiTestCaseAPI = async () => {
    throw {
      response: {
        data: new Blob([JSON.stringify({ msg: '范围不存在' })], {
          type: 'application/json'
        })
      }
    }
  }
  assert.deepEqual(
    await hook.download(
      { scope: { subjectId: 'p1', feature: '2' }, fileName: 'x.docx' },
      { caseType: 'detail', contents: ['content'] }
    ),
    { kind: 'not-started' }
  )
  assert.equal(hook.downloadError.value, '范围不存在')
  assert.equal(states().messages[0].msg, '范围不存在')

  states().handler.handled = true
  await hook.download(
    { scope: { subjectId: 'p1', feature: '2' }, fileName: 'x.docx' },
    { caseType: 'detail', contents: ['content'] }
  )
  assert.equal(states().messages.length, 1, '已处理错误不重复 toast')
  assert.equal(hook.downloadError.value, '范围不存在')
})

test('hook：isCurrent 失真时不回写错误，恢复正常后回写', async () => {
  let current = false
  const { hook } = makeHook()
  states().api.downloadAiTestCaseAPI = async () => {
    throw new Error('网络中断')
  }
  assert.deepEqual(
    await hook.download(
      {
        scope: { subjectId: 'p1', feature: '2' },
        fileName: 'x.docx',
        isCurrent: () => current
      },
      { caseType: 'detail', contents: ['content'] }
    ),
    { kind: 'not-started' }
  )
  assert.equal(hook.downloadError.value, '')
  assert.equal(states().messages.length, 0)
  current = true
  await hook.download(
    {
      scope: { subjectId: 'p1', feature: '2' },
      fileName: 'x.docx',
      isCurrent: () => current
    },
    { caseType: 'detail', contents: ['content'] }
  )
  assert.equal(hook.downloadError.value, '网络中断')
  assert.equal(states().messages.length, 1)
})

test('hook：作用域销毁后旧请求失败不再提示', async () => {
  const { scope, hook } = makeHook()
  const gate = deferred()
  states().api.downloadAiTestCaseAPI = () => gate.promise
  const pending = hook.download(
    { scope: { subjectId: 'p1', feature: '2' }, fileName: 'x.docx' },
    { caseType: 'detail', contents: ['content'] }
  )
  scope.stop()
  gate.resolve({ response: { data: new Blob(['error']) } })
  await pending
  assert.equal(hook.downloadError.value, '')
  assert.equal(states().messages.length, 0)
})

// ---- 真实 TestCaseDownloadDialog renderer ----

const openDialog = async (extraProps = {}, extraComponents = {}) => {
  const props = vue.reactive({
    modelValue: false,
    disabled: false,
    contextKey: 'ctx-0',
    defaultVersion: 'detail',
    scopes: [],
    defaultScope: '',
    onSelect: undefined,
    ...extraProps
  })
  // Host render 逐键读取以建立依赖；父 props 变化需 nextTick 后才传给子组件
  const Host = vue.defineComponent({
    setup: () => () =>
      vue.h(TestCaseDownloadDialog, {
        modelValue: props.modelValue,
        disabled: props.disabled,
        contextKey: props.contextKey,
        defaultVersion: props.defaultVersion,
        scopes: props.scopes,
        defaultScope: props.defaultScope,
        'onUpdate:modelValue': value => {
          props.modelValue = value
        },
        onSelect: props.onSelect
      })
  })
  mountComponent(Host, {}, extraComponents)
  props.modelValue = true
  await vue.nextTick()
  await vue.nextTick()
  return { props }
}

const primaryButtons = () => captures.buttons.filter(b => b.type === 'primary')

test('弹窗：范围项配置进 ScBaseForm，配置稳定且 disabled 原地更新', async () => {
  const { props } = await openDialog({
    scopes: [
      { label: '功能性（全部子系统）', value: 'functionality' },
      { label: '全部特性（九特性）', value: 'all' }
    ]
  })
  assert.equal(captures.forms.length, 1)
  const form = captures.forms[0]
  const items = form.formItems
  assert.equal(items[0].prop, 'scope')
  assert.deepEqual(
    items[0].componentProps.radioOptions.map(option => option.value),
    ['functionality', 'all']
  )
  assert.equal(items[1].prop, 'caseType')
  assert.equal(items[2].prop, 'contents')
  assert.equal(form.modelValue.scope, 'functionality')
  // 父 props 变化需 nextTick 让 Host 重新传给子组件，子内 sync watch 原地更新配置
  props.disabled = true
  await vue.nextTick()
  for (const item of items) {
    assert.equal(item.componentProps.disabled, true)
  }
  props.disabled = false
  await vue.nextTick()
  for (const item of items) {
    assert.equal(item.componentProps.disabled, false)
  }
})

test('弹窗：无 scopes 时配置只有版本与内容两项', async () => {
  await openDialog()
  assert.deepEqual(
    captures.forms[0].formItems.map(item => item.prop),
    ['caseType', 'contents']
  )
})

test('弹窗：空选择禁用下载且不 emit；合法选择 emit 范围与拷贝内容', async () => {
  const selections = []
  const { props } = await openDialog({
    scopes: [
      { label: '功能性（全部子系统）', value: 'functionality' },
      { label: '全部特性（九特性）', value: 'all' }
    ],
    defaultScope: 'all',
    onSelect: (options, scope) => selections.push({ options, scope })
  })
  const form = captures.forms[0]
  form.modelValue.contents = []
  await vue.nextTick()
  const downloadButton = primaryButtons().at(-1)
  assert.equal(downloadButton.disabled, true)
  downloadButton.onClick()
  assert.equal(selections.length, 0)

  form.modelValue.caseType = 'compact'
  form.modelValue.contents = ['content', 'blank']
  await vue.nextTick()
  assert.equal(downloadButton.disabled, false)
  downloadButton.onClick()
  assert.equal(selections.length, 1)
  assert.deepEqual(selections[0].options, {
    caseType: 'compact',
    contents: ['content', 'blank']
  })
  assert.equal(selections[0].scope, 'all')
  assert.equal(props.modelValue, false, '确认成功后关窗')
  form.modelValue.contents.push('blank')
  assert.deepEqual(selections[0].options.contents, ['content', 'blank'])
})

test('弹窗：重开重置为默认版本与有内容，范围回到默认', async () => {
  const { props } = await openDialog({
    scopes: [
      { label: '功能性（全部子系统）', value: 'functionality' },
      { label: '全部特性（九特性）', value: 'all' }
    ]
  })
  const form = captures.forms[0]
  form.modelValue.caseType = 'simple'
  form.modelValue.contents = ['blank']
  form.modelValue.scope = 'all'
  props.modelValue = false
  await vue.nextTick()
  props.modelValue = true
  await vue.nextTick()
  assert.deepEqual(
    {
      caseType: form.modelValue.caseType,
      contents: [...form.modelValue.contents],
      scope: form.modelValue.scope
    },
    { caseType: 'detail', contents: ['content'], scope: 'functionality' }
  )
})

test('弹窗：路由与 contextKey 变化同步关闭', async () => {
  const route = states().route
  const { props } = await openDialog({ contextKey: 'ctx-1' })
  // routeState 为子组件 watch 直接注入的响应式对象，变更即同步关闭
  route.fullPath = '/other-page'
  assert.equal(props.modelValue, false)
  props.modelValue = true
  await vue.nextTick()
  await vue.nextTick()
  // contextKey 经父组件重传，需 nextTick 后才被子组件 watch 到
  props.contextKey = 'ctx-2'
  await vue.nextTick()
  assert.equal(props.modelValue, false)
})

// ---- 真实 ScBaseForm + ScRadio + ScCheckbox 组合（仅 stub Element Plus 底层控件与 ScDialog）----

test('真实表单链路：禁用更新、直接复选选项、空选拦截与重开重置', async () => {
  const selections = []
  const { props } = await openDialog(
    {
      contextKey: 'real-form',
      onSelect: (options, scope) => selections.push({ options, scope })
    },
    { ScBaseForm: ScBaseFormReal }
  )

  // 真实表单项渲染：两项（版本 radio + 内容 checkbox）
  assert.deepEqual(
    captures.elFormItems.map(item => item.prop),
    ['caseType', 'contents']
  )
  // 字典为空时直接复选/单选选项兜底
  assert.deepEqual(
    captures.radios.map(radio => radio.value),
    ['simple', 'detail', 'compact']
  )
  assert.deepEqual(
    captures.checks.map(check => check.value),
    ['content', 'blank']
  )

  // 选择精简版 + 追加空白 → 合法
  captures.radios.find(radio => radio.value === 'compact').select()
  captures.checks.find(check => check.value === 'blank').toggle()
  await vue.nextTick()
  const downloadButton = primaryButtons().at(-1)
  assert.equal(downloadButton.disabled, false)
  downloadButton.onClick()
  assert.deepEqual(selections[0].options, {
    caseType: 'compact',
    contents: ['content', 'blank']
  })

  // 重开：真实表单值重置为默认（详细版、仅内容）
  props.modelValue = false
  await vue.nextTick()
  props.modelValue = true
  await vue.nextTick()
  assert.equal(captures.radioGroups.at(-1).modelValue, 'detail')
  assert.deepEqual(captures.checkGroups.at(-1).modelValue, ['content'])

  // 三项控件随 disabled 原地更新（配置对象不重建）；父 props 需 nextTick 传入。
  // captures 含重开前的旧实例，断言只看当前挂载的最后一组
  props.disabled = true
  await vue.nextTick()
  assert.equal(captures.radioGroups.at(-1).disabled, true)
  assert.equal(captures.checkGroups.at(-1).disabled, true)
  const currentRadios = captures.radios.slice(-3)
  const currentChecks = captures.checks.slice(-2)
  for (const radio of currentRadios) assert.equal(radio.disabled, true)
  for (const check of currentChecks) assert.equal(check.disabled, true)
  // 禁用下点选无效
  currentRadios.find(radio => radio.value === 'simple').select()
  currentChecks.find(check => check.value === 'blank').toggle()
  assert.equal(captures.radioGroups.at(-1).modelValue, 'detail')
  assert.deepEqual(captures.checkGroups.at(-1).modelValue, ['content'])
  props.disabled = false
  await vue.nextTick()

  // 空选拦截：逐个取消后下载禁用且不 emit（用当前挂载实例）
  currentChecks.find(check => check.value === 'content').toggle()
  await vue.nextTick()
  assert.equal(primaryButtons().at(-1).disabled, true)
  primaryButtons().at(-1).onClick()
  assert.equal(selections.length, 1, '空选择不触发下载')
})

// ---- 浮卡（真实 AiTaskFloatCard + 真实弹窗 + 真实 store）----

const cardTaskMeta = () => ({
  subjectId: 'project-A',
  taskId: 'task-A',
  scopeLabel: '项目A · 信息安全性 · 常规版',
  downloadParams: {
    subjectId: 'project-A',
    feature: '2',
    caseType: 'simple'
  },
  fileName: '测试用例-常规版-CODE.docx'
})

const mountCard = async () => {
  pinia.setActivePinia(pinia.createPinia())
  const store = useAiTaskStore()
  clearStorage()
  states().storage.sessionStorage.set(PROCESS_PROJECT_ID_KEY, 'project-B')
  store.meta = cardTaskMeta()
  store.progress = { status: 'success', total: 3, processed: 3, success: 3 }
  store.cardVisible = true
  mountComponent(AiTaskFloatCard)
  await vue.nextTick()
  await vue.nextTick()
  return { store }
}

const openCardDownload = async () => {
  captures.buttons[0].onClick()
  await vue.nextTick()
  await vue.nextTick()
  return captures.forms[0]
}

test('浮卡：页面项目B任务A，重选精简版双选只发任务A范围且不改任务元数据', async () => {
  const gate = deferred()
  let calls = 0
  let captured
  states().api.submitTestCaseExport = params => {
    calls += 1
    captured = params
    return gate.promise
  }
  const before = JSON.parse(JSON.stringify(cardTaskMeta()))
  const { store } = await mountCard()
  const cardDownload = captures.buttons[0]
  assert.equal(typeof cardDownload.onClick, 'function', '下载按钮可用')
  const form = await openCardDownload()
  form.modelValue.caseType = 'compact'
  form.modelValue.contents = ['content', 'blank']
  await vue.nextTick()
  const dialogDownload = primaryButtons().at(-1)
  dialogDownload.onClick()
  // 确认后弹窗关闭，重复点击 confirm 不再发请求
  dialogDownload.onClick()
  gate.resolve({ kind: 'task-accepted', taskId: '1'.repeat(32) })
  await settle()
  assert.equal(calls, 1)
  assert.deepEqual(captured, {
    subjectId: 'project-A',
    feature: '2',
    caseType: 'compact',
    exportMode: 'bundle'
  })
  assert.equal(states().file.downloads.length, 0)
  assert.deepEqual(store.meta, before, '任务元数据不被下载选择污染')
})

test('浮卡：同项目同任务但范围变化时关闭旧下载弹窗', async () => {
  const { store } = await mountCard()
  await openCardDownload()
  const dialogProps = captures.dialogs.at(-1)
  assert.equal(dialogProps.modelValue, true)
  store.meta = {
    ...store.meta,
    downloadParams: { ...store.meta.downloadParams, feature: '3' }
  }
  await vue.nextTick()
  assert.equal(dialogProps.modelValue, false, '范围变化关闭旧弹窗')
})

test('浮卡：旧版下载中范围变化，旧请求仍按快照完成文件且不提示旧错误', async () => {
  const gate = deferred()
  states().api.downloadAiTestCaseAPI = () => gate.promise
  const { store } = await mountCard()
  const form = await openCardDownload()
  form.modelValue.caseType = 'detail'
  form.modelValue.contents = ['content']
  await vue.nextTick()
  primaryButtons().at(-1).onClick()
  store.meta = {
    ...store.meta,
    downloadParams: { ...store.meta.downloadParams, feature: '3' }
  }
  gate.resolve(blobBody([1, 2, 3]))
  await settle()
  // 文件按确认时快照命名完成下载（切换不中断旧请求）
  assert.equal(states().file.downloads[0].name, '测试用例-CODE-详细版.docx')
  assert.equal(states().messages.length, 0)

  // 失败响应：范围已变化，不回写旧错误、不重复提示
  const gate2 = deferred()
  states().api.downloadAiTestCaseAPI = () => gate2.promise
  const form2 = await openCardDownload()
  form2.modelValue.caseType = 'simple'
  await vue.nextTick()
  primaryButtons().at(-1).onClick()
  store.meta = {
    ...store.meta,
    downloadParams: { ...store.meta.downloadParams, feature: '4' }
  }
  gate2.resolve({
    response: { data: new Blob([JSON.stringify({ msg: '旧范围已失效' })]) }
  })
  await settle()
  assert.equal(states().messages.length, 0)
})
