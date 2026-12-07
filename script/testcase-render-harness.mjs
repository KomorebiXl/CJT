/**
 * 下载契约 renderer 烟测基建（第一块起使用，第三块继续复用并按需扩展）：
 * - 用 @vue/compiler-sfc 把真实 .vue 编译成 ESM，esbuild 剥离 TS；
 * - 重写 '@/x' 与 element-plus / vue-router / 业务请求链为可审查的 stub 文件；
 * - Vue 自定义 renderer（无 DOM）挂载真实组件；Element Plus 底层控件与弹窗外壳用 stub；
 * - 公共 hook / store 依赖经 stub 转发到 globalThis.__testCase*，用例内按场景替换。
 * 仅用于契约测试，不构成浏览器布局验收。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SRC = path.join(REPO, 'src')
export const TMP = path.join(REPO, 'script', '.render-tmp')

const resolvePkg = name => {
  // 强制走本仓库 .pnpm，避免 require 回落到外层工程根的同名依赖
  const scope = name.split('/')
  const dirPrefix = name.startsWith('@') ? `${scope[0]}+${scope[1]}` : scope[0]
  const entries = fs.readdirSync(path.join(REPO, 'node_modules/.pnpm'))
  const hit = entries
    .filter(entry => entry.startsWith(`${dirPrefix}@`))
    .sort()
    .at(-1)
  if (!hit) throw new Error(`pnpm 依赖未找到: ${name}`)
  return require(
    path.join(REPO, 'node_modules/.pnpm', hit, 'node_modules', name)
  )
}

const compilerSfc = resolvePkg('@vue/compiler-sfc')
const esbuild = resolvePkg('esbuild')

// ---- stub 源码（经 globalThis.__testCase* 与用例共享，thread-safe：主线程加载） ----
export const STUB_FILES = {
  'stub-export-store.mjs': `export const useTestCaseExportTaskStore=()=>({submit:async(request,label,guard)=> {
    const state=globalThis.__testCaseApi;
    return state.submitTestCaseExport(request,label,guard);
  }})`,
  'stub-element-plus.mjs': `export const ElMessage = new Proxy({}, {
  get: (_t, type) => msg => {
    const log = (globalThis.__testCase ??= {})
    log.messages ??= []
    log.messages.push({ type, msg: typeof msg === 'string' ? msg : (msg && msg.message) || '' })
  }
})
`,
  'stub-dict.mjs': `// 字典服务 stub：返回空，走组件内直接选项 fallback 分支
export const getDictOptions = async () => []
export const getDictLabel = (_dictType, value) => value
`,
  'stub-vue-router.mjs': `import { reactive } from 'vue'
const state = (globalThis.__testCaseRoute ??= reactive({ fullPath: '/mock-route' }))
export const routeState = state
export const useRoute = () => state
export const useRouter = () => ({ push: async () => {} })
`,
  'stub-api.mjs': `const state = (globalThis.__testCaseApi ??= {})
const fallback = async () => ({ data: { status: 'idle' } })
const forward = key => (...args) => (state[key] ?? fallback)(...args)
state.downloadAiTestCaseAPI ??= async () => { throw new Error('downloadAiTestCaseAPI 未设置') }
export const downloadAiTestCaseAPI = forward('downloadAiTestCaseAPI')
export const getTestCaseFnSystemListAPI = forward('getTestCaseFnSystemListAPI')
export const regenerateAiTestCaseAPI = forward('regenerateAiTestCaseAPI')
export const generateAiTestCaseAPI = forward('generateAiTestCaseAPI')
export const getAiTestCaseProgressAPI = forward('getAiTestCaseProgressAPI')
export const stopAiTestCaseAPI = forward('stopAiTestCaseAPI')
export const generateDocSetAPI = forward('generateDocSetAPI')
export const getDocSetAPI = forward('getDocSetAPI')
export const extractFunctionPointsAPI = forward('extractFunctionPointsAPI')
export const extractFunctionPointsSyncAPI = forward('extractFunctionPointsSyncAPI')
export const getFunctionPointsAPI = forward('getFunctionPointsAPI')
export const saveFunctionPointsAPI = forward('saveFunctionPointsAPI')
export const getFunctionPointFailuresAPI = forward('getFunctionPointFailuresAPI')
`,
  'stub-file.mjs': `const state = (globalThis.__testCaseFile ??= { downloads: [] })
state.downloadFile ??= async (_resp, name) => { state.downloads.push({ name }) }
export const downloadFile = (...a) => state.downloadFile(...a)
export const getFileName = () => ''
`,
  'stub-handler.mjs': `const state = (globalThis.__testCaseHandler ??= { handled: false })
state.isHandledError ??= () => state.handled
export const isHandledError = (...a) => state.isHandledError(...a)
`,
  'stub-storage.mjs': `const make = () => {
  const map = new Map()
  return {
    get: key => (map.has(key) ? map.get(key) : null),
    set: (key, value) => map.set(key, value),
    remove: key => map.delete(key),
    keys: () => [...map.keys()]
  }
}
const state = (globalThis.__testCaseStorage ??= {})
state.sessionStorage ??= make()
state.localStorage ??= make()
export const sessionStorage = state.sessionStorage
export const localStorage = state.localStorage
`,
  'stub-user-store.mjs': `export const useUserStore = () =>
  (globalThis.__testCaseUser ??= { username: 'tester' })
`,
  'stub-permission.mjs': `export const usePermission = () =>
  (globalThis.__testCasePermission ??= { hasPermission: () => true })
`,
  // 业务弹窗（失败明细）在浮卡测试中不参与，stub 为空渲染组件
  'stub-failures-dialog.mjs': `export default { name: 'FunctionPointFailuresDialog', props: ['modelValue'], render: () => null }
`,
  'stub-dict-store.mjs': `export const useDictStore = () => (globalThis.__testCaseDictStore ??= { fetchDictOptions: async () => [] })
`
}

/** stub 到文件名的映射（'@/' 值导入与 element-plus/vue-router） */
const STUB_SPECIFIERS = {
  'element-plus': 'stub-element-plus.mjs',
  'vue-router': 'stub-vue-router.mjs',
  '@/api/projectProcess/testCases-api': 'stub-api.mjs',
  '@/store/modules/test-case-export-task-store': 'stub-export-store.mjs',
  '@/utils/file': 'stub-file.mjs',
  '@/utils/request/handler/errorHandler': 'stub-handler.mjs',
  '@/utils/storage': 'stub-storage.mjs',
  '@/utils/dict': 'stub-dict.mjs',
  '@/utils/dict.ts': 'stub-dict.mjs',
  '@/store/modules/user-store': 'stub-user-store.mjs',
  '@/store/modules/dict-store': 'stub-dict-store.mjs',
  '@/components/ScBaseComponents/ScResourcePage/hooks/usePermission.ts':
    'stub-permission.mjs'
}

const STUB_SFC_SPECIFIERS = {
  // 浮卡里的失败明细弹窗替换为空渲染组件
  'FunctionPointFailuresDialog.vue': 'stub-failures-dialog.mjs'
}

// ---- 转换与加载 ----
const loaded = new Map() // absPath -> module namespace

const existsAmong = base => {
  for (const candidate of [
    base,
    `${base}.ts`,
    `${base}.vue`,
    path.join(base, 'index.ts'),
    path.join(base, 'index.vue')
  ]) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile())
      return candidate
  }
  return null
}

const stripTypes = (code, filename) =>
  esbuild.transformSync(code, { loader: 'ts', format: 'esm' }).code

const rewriteImports = (code, importerAbs, importerTmp) => {
  const replace = specifier => {
    if (specifier.startsWith('stub:'))
      return pathToFileURL(
        path.join(
          TMP,
          'stubs',
          specifier.slice(5).replace(/\.mjs$/, '') + '.mjs'
        )
      ).href
    if (STUB_SPECIFIERS[specifier]) {
      return pathToFileURL(path.join(TMP, 'stubs', STUB_SPECIFIERS[specifier]))
        .href
    }
    if (
      specifier === 'vue' ||
      specifier === 'pinia' ||
      specifier.startsWith('node:') ||
      specifier === '@element-plus/icons-vue' ||
      specifier.startsWith('@vue/')
    ) {
      return specifier
    }
    if (specifier.startsWith('@/')) {
      const base = path.join(SRC, specifier.slice(2))
      const hit = existsAmong(base)
      if (!hit) throw new Error(`无法解析 ${specifier}（来自 ${importerAbs}）`)
      return pathToFileURL(loadPath(hit)).href
    }
    if (specifier.startsWith('.')) {
      const abs = path.resolve(path.dirname(importerAbs), specifier)
      if (STUB_SFC_SPECIFIERS[path.basename(abs)]) {
        return pathToFileURL(
          path.join(TMP, 'stubs', STUB_SFC_SPECIFIERS[path.basename(abs)])
        ).href
      }
      const hit = abs.endsWith('.vue') ? abs : existsAmong(abs)
      if (!hit) throw new Error(`无法解析 ${specifier}（来自 ${importerAbs}）`)
      return pathToFileURL(loadPath(hit)).href
    }
    return specifier
  }
  return code.replace(
    /(from\s*|import\s*\(\s*|import\s+)('|")([^'"]+)('|")/g,
    (match, head, quote, spec) => `${head}${quote}${replace(spec)}${quote}`
  )
}

const tempPathOf = abs => {
  // 保留原扩展名再追加 .mjs：同目录 index.ts / index.vue 不再互相覆盖
  const rel = path.relative(REPO, abs).replace(/\\/g, '/')
  return path.join(TMP, `${rel}.mjs`)
}

const writeTemp = (abs, code) => {
  const tmp = tempPathOf(abs)
  fs.mkdirSync(path.dirname(tmp), { recursive: true })
  fs.writeFileSync(tmp, code)
  return tmp
}

const loadPath = abs => {
  // 返回 temp 文件路径（首次触发转换/编译；has 判断防循环引用重复编译）
  if (loaded.has(abs)) return tempPathOf(abs)
  loaded.set(abs, true)
  const code = abs.endsWith('.vue')
    ? compileVue(abs)
    : stripTypes(fs.readFileSync(abs, 'utf8'), abs)
  writeTemp(abs, rewriteImports(code, abs))
  return tempPathOf(abs)
}

const compileVue = abs => {
  const source = fs.readFileSync(abs, 'utf8')
  const { descriptor, errors } = compilerSfc.parse(source, {
    filename: abs
  })
  if (errors.length)
    throw new Error(`${abs} SFC 解析失败: ${errors[0].message}`)
  const id = String(
    Math.abs([...abs].reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) | 0, 7))
  )
  const { content } = compilerSfc.compileScript(descriptor, {
    id,
    inlineTemplate: true,
    fs: {
      fileExists: target => fs.existsSync(target),
      readFile: target => fs.readFileSync(target, 'utf8')
    }
  })
  return stripTypes(content, abs)
}

/** 加载 src 下任意 .ts / .vue（自动转换 + 重写依赖），返回模块命名空间 */
export const loadSrcModule = async relOrAbs => {
  const abs = path.isAbsolute(relOrAbs) ? relOrAbs : path.join(SRC, relOrAbs)
  const hit =
    abs.endsWith('.ts') || abs.endsWith('.vue') ? abs : existsAmong(abs)
  if (!hit) throw new Error(`模块不存在: ${relOrAbs}`)
  const tmp = loadPath(hit)
  return import(pathToFileURL(tmp).href)
}

// ---- 无 DOM renderer 与组件 stub ----
let vueMod, piniaMod

export const setupHarness = async () => {
  fs.rmSync(TMP, { recursive: true, force: true })
  fs.mkdirSync(path.join(TMP, 'stubs'), { recursive: true })
  for (const [name, source] of Object.entries(STUB_FILES)) {
    fs.writeFileSync(path.join(TMP, 'stubs', name), source)
  }
  vueMod = await import('vue')
  piniaMod = await import('pinia')
  const globals = vueMod
  for (const key of [
    'ref',
    'shallowRef',
    'reactive',
    'computed',
    'watch',
    'watchEffect',
    'toRef',
    'toRefs',
    'unref',
    'isRef',
    'toRaw',
    'markRaw',
    'nextTick',
    'h',
    'provide',
    'inject',
    'useSlots',
    'useAttrs',
    'useTemplateRef',
    'onMounted',
    'onBeforeUnmount',
    'onUnmounted',
    'onScopeDispose',
    'effectScope',
    'defineComponent'
  ]) {
    if (!(key in globalThis) && globals[key] !== undefined) {
      globalThis[key] = globals[key]
    }
  }
  globalThis.__testCase ??= {}
  globalThis.__testCase.messages ??= []
  if (!globalThis.defineStore) globalThis.defineStore = piniaMod.defineStore
  // store 的 persist 选项引用浏览器全局 storage；Node 下补最小 shim
  const storageShim = () => {
    const map = new Map()
    return {
      getItem: key => (map.has(key) ? map.get(key) : null),
      setItem: (key, value) => map.set(key, value),
      removeItem: key => map.delete(key),
      clear: () => map.clear(),
      key: index => [...map.keys()][index] ?? null
    }
  }
  if (!globalThis.sessionStorage) globalThis.sessionStorage = storageShim()
  if (!globalThis.localStorage) globalThis.localStorage = storageShim()
  if (!globalThis.window) {
    globalThis.window = { setTimeout, clearTimeout, setInterval, clearInterval }
  }
  return { vue: vueMod, pinia: piniaMod }
}

const nodeOps = {
  createElement: tag => ({ tag, children: [], props: {}, parentNode: null }),
  createText: text => ({
    tag: '#text',
    text,
    children: [],
    props: {},
    parentNode: null
  }),
  createComment: text => ({
    tag: '#comment',
    text,
    children: [],
    props: {},
    parentNode: null
  }),
  setText: (node, text) => {
    node.text = text
  },
  setElementText: (node, text) => {
    node.text = text
    node.children = []
  },
  insert: (child, parent, anchor) => {
    if (child.parentNode) nodeOps.remove(child)
    child.parentNode = parent
    const index = anchor ? parent.children.indexOf(anchor) : -1
    if (index < 0) parent.children.push(child)
    else parent.children.splice(index, 0, child)
  },
  remove: child => {
    const parent = child.parentNode
    if (!parent) return
    const index = parent.children.indexOf(child)
    if (index >= 0) parent.children.splice(index, 1)
    child.parentNode = null
  },
  parentNode: node => node.parentNode,
  nextSibling: node => {
    const parent = node.parentNode
    if (!parent) return null
    const index = parent.children.indexOf(node)
    return index >= 0 ? (parent.children[index + 1] ?? null) : null
  },
  querySelector: () => null,
  patchProp: (el, key, _prev, next) => {
    el.props[key] = next
  }
}

export const createTestRenderer = () => vueMod.createRenderer(nodeOps)

/** 用例内登记的组件 stub 收集器 */
export const captures = {
  buttons: [],
  dialogs: [],
  forms: [],
  icons: [],
  progress: [],
  elForms: [],
  elFormItems: [],
  radioGroups: [],
  radios: [],
  checkGroups: [],
  checks: []
}

export const resetCaptures = () => {
  for (const key of Object.keys(captures)) captures[key] = []
}

export const makeStubs = () => {
  const ScButton = vueMod.defineComponent({
    name: 'ScButton',
    props: ['onClick', 'type', 'size', 'disabled', 'text', 'plain', 'title'],
    setup(props) {
      captures.buttons.push(props)
      return () => null
    }
  })
  const ScDialog = vueMod.defineComponent({
    name: 'ScDialog',
    props: ['modelValue', 'title'],
    emits: ['update:modelValue'],
    setup(props, { slots }) {
      captures.dialogs.push(props)
      return () =>
        props.modelValue ? [slots.default?.(), slots.footer?.()] : null
    }
  })
  const ScBaseForm = vueMod.defineComponent({
    name: 'ScBaseForm',
    props: ['modelValue', 'formItems', 'columns', 'labelWidth'],
    setup(props) {
      captures.forms.push(props)
      return () => null
    }
  })
  const ElIcon = vueMod.defineComponent({
    name: 'ElIcon',
    props: ['class'],
    setup(props) {
      captures.icons.push(props)
      return () => null
    }
  })
  const ElProgress = vueMod.defineComponent({
    name: 'ElProgress',
    props: ['percentage', 'status', 'strokeWidth', 'indeterminate'],
    setup(props) {
      captures.progress.push(props)
      return () => null
    }
  })
  const ElTag = vueMod.defineComponent({
    name: 'ElTag',
    props: ['type', 'size'],
    setup() {
      return () => null
    }
  })
  // ---- Element Plus 底层控件 stub（真实表单链路用；事件经 provide 回传组）----
  const ElForm = vueMod.defineComponent({
    name: 'ElForm',
    props: ['model', 'rules', 'labelWidth', 'inline'],
    setup(props, { slots }) {
      captures.elForms.push(props)
      return () => slots.default?.()
    }
  })
  const ElFormItem = vueMod.defineComponent({
    name: 'ElFormItem',
    props: ['label', 'prop'],
    setup(props, { slots }) {
      captures.elFormItems.push({ label: props.label, prop: props.prop })
      return () => slots.default?.()
    }
  })
  const ElRadioGroup = vueMod.defineComponent({
    name: 'ElRadioGroup',
    props: ['modelValue', 'disabled', 'size'],
    emits: ['update:modelValue', 'change'],
    setup(props, { slots, emit }) {
      vueMod.provide('elRadioGroupChange', value => {
        emit('update:modelValue', value)
        emit('change', value)
      })
      // 与真实 el-radio 语义一致：组 disabled 注入到每一项
      vueMod.provide('elGroupDisabled', () => props.disabled)
      captures.radioGroups.push(props)
      return () => slots.default?.()
    }
  })
  const ElRadio = vueMod.defineComponent({
    name: 'ElRadio',
    props: ['value', 'disabled', 'border', 'label'],
    setup(props) {
      const change = vueMod.inject('elRadioGroupChange', null)
      const groupDisabled = vueMod.inject('elGroupDisabled', null)
      captures.radios.push({
        get value() {
          return props.value
        },
        get disabled() {
          return props.disabled || (groupDisabled?.() ?? false)
        },
        select: () => {
          if (!(props.disabled || (groupDisabled?.() ?? false)) && change) {
            change(props.value)
          }
        }
      })
      return () => null
    }
  })
  const ElCheckboxGroup = vueMod.defineComponent({
    name: 'ElCheckboxGroup',
    props: ['modelValue', 'disabled'],
    emits: ['update:modelValue', 'change'],
    setup(props, { slots, emit }) {
      vueMod.provide('elCheckboxGroupToggle', value => {
        const current = [...(props.modelValue ?? [])]
        const index = current.indexOf(value)
        if (index >= 0) current.splice(index, 1)
        else current.push(value)
        emit('update:modelValue', current)
        emit('change', current)
      })
      vueMod.provide('elGroupDisabled', () => props.disabled)
      captures.checkGroups.push(props)
      return () => slots.default?.()
    }
  })
  const ElCheckbox = vueMod.defineComponent({
    name: 'ElCheckbox',
    props: ['value', 'disabled', 'label'],
    setup(props) {
      const toggle = vueMod.inject('elCheckboxGroupToggle', null)
      const groupDisabled = vueMod.inject('elGroupDisabled', null)
      captures.checks.push({
        get value() {
          return props.value
        },
        get disabled() {
          return props.disabled || (groupDisabled?.() ?? false)
        },
        toggle: () => {
          if (!(props.disabled || (groupDisabled?.() ?? false)) && toggle) {
            toggle(props.value)
          }
        }
      })
      return () => null
    }
  })
  return {
    ScButton,
    ScDialog,
    ScBaseForm,
    ElIcon,
    ElProgress,
    ElTag,
    ElForm,
    ElFormItem,
    ElRadioGroup,
    ElRadio,
    ElCheckboxGroup,
    ElCheckbox
  }
}

export const mountComponent = (component, props = {}, extraComponents = {}) => {
  const renderer = createTestRenderer()
  const app = renderer.createApp(component, props)
  const stubs = makeStubs()
  app.component('ScButton', stubs.ScButton)
  app.component('ScDialog', stubs.ScDialog)
  app.component('ScBaseForm', stubs.ScBaseForm)
  app.component('el-icon', stubs.ElIcon)
  app.component('el-progress', stubs.ElProgress)
  app.component('el-tag', stubs.ElTag)
  app.component('el-form', stubs.ElForm)
  app.component('el-form-item', stubs.ElFormItem)
  app.component('el-radio-group', stubs.ElRadioGroup)
  app.component('el-radio', stubs.ElRadio)
  app.component('el-checkbox-group', stubs.ElCheckboxGroup)
  app.component('el-checkbox', stubs.ElCheckbox)
  for (const [name, extra] of Object.entries(extraComponents)) {
    app.component(name, extra)
  }
  const container = nodeOps.createElement('root')
  const vm = app.mount(container)
  return { app, vm, container, stubs }
}

/** 测试结束清理临时编译产物 */
export const cleanupRenderTmp = () => {
  fs.rmSync(TMP, { recursive: true, force: true })
}

/** 清空内存 storage 内容（保留对象引用） */
export const clearStorage = () => {
  const storage = globalThis.__testCaseStorage
  if (!storage) return
  for (const store of [storage.sessionStorage, storage.localStorage]) {
    for (const key of store.keys()) store.remove(key)
  }
}

/** 用例间复位全部 stub 状态 */
export const resetStubState = () => {
  const state = globalThis.__testCase
  if (state) state.messages = []
  const file = globalThis.__testCaseFile
  if (file) file.downloads = []
  const api = globalThis.__testCaseApi
  if (api) {
    api.submitTestCaseExport = async () => ({
      kind: 'task-accepted',
      taskId: '1'.repeat(32)
    })
    api.downloadAiTestCaseAPI = async () => {
      throw new Error('downloadAiTestCaseAPI 未设置')
    }
    api.getAiTestCaseProgressAPI = async () => ({ data: { status: 'idle' } })
  }
  const handler = globalThis.__testCaseHandler
  if (handler) handler.handled = false
  clearStorage()
  const route = globalThis.__testCaseRoute
  if (route) route.fullPath = '/mock-route'
}

export const states = () => ({
  messages: globalThis.__testCase?.messages ?? [],
  file: globalThis.__testCaseFile,
  api: globalThis.__testCaseApi,
  handler: globalThis.__testCaseHandler,
  storage: globalThis.__testCaseStorage,
  route: globalThis.__testCaseRoute
})
