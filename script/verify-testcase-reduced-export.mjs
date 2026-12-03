import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import vm from 'node:vm'
import ts from 'typescript'
import * as vue from 'vue'
import { compileScript, compileTemplate, parse } from 'vue/compiler-sfc'

const require = createRequire(import.meta.url)
const root = new URL('../', import.meta.url)
const read = path => readFileSync(new URL(path, root), 'utf8')
const evaluate = (source, dependencies = {}) => {
  const exports = {}
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true }
  }).outputText
  vm.runInNewContext(code, {
    exports,
    require: name => dependencies[name] ?? require(name),
    watch: vue.watch
  })
  return exports
}

const config = evaluate(
  read('src/views/projectProcess/testCases/testCaseDownload.config.ts')
)
for (const mode of ['detail', 'simple', 'reduced']) {
  const params = config.getTestCaseDownloadParams(mode)
  assert.equal(
    JSON.stringify(params),
    JSON.stringify(
      mode === 'reduced' ? { exportMode: 'reduced' } : { caseType: mode }
    )
  )
}

let response = { headers: {} }
let sent
const api = evaluate(read('src/api/projectProcess/testCases-api.ts'), {
  '@/utils/request': {
    download: async request => {
      sent = request
      return response
    }
  },
  '@/utils/pageRequest.ts': { createListAPI: () => () => {} }
})
await assert.rejects(
  api.downloadAiTestCaseAPI({ subjectId: 'project', exportMode: 'reduced' }),
  /未确认精简版/
)
response = { headers: { 'x-test-case-export-mode': 'reduced' } }
assert.equal(
  await api.downloadAiTestCaseAPI({
    subjectId: 'project',
    exportMode: 'reduced'
  }),
  response
)
assert.equal(sent.params.caseType, undefined)
response = { headers: {} }
assert.equal(
  await api.downloadAiTestCaseAPI({ subjectId: 'project', caseType: 'simple' }),
  response
)

const filename =
  'src/views/projectProcess/testCases/components/TestCaseVersionDialog.vue'
const { descriptor } = parse(read(filename))
const script = compileScript(descriptor, { id: 'reduced-export-test' })
const component = evaluate(script.content, {
  'vue-router': { useRoute: () => vue.reactive({ fullPath: '/test' }) }
}).default
const template = compileTemplate({
  source: descriptor.template.content,
  filename,
  id: 'reduced-export-test',
  compilerOptions: { bindingMetadata: script.bindings }
})
assert.deepEqual(template.errors, [])
component.render = evaluate(template.code).render
const renderer = vue.createRenderer({
  createElement: tag => ({ tag, children: [], props: {} }),
  createText: text => ({ text }),
  createComment: text => ({ text }),
  setText: (node, text) => {
    node.text = text
  },
  setElementText: (node, text) => {
    node.text = text
    node.children = []
  },
  parentNode: node => node.parent,
  nextSibling: () => null,
  patchProp: (node, key, _previous, value) => {
    node.props[key] = value
  },
  insert: (node, parent) => {
    node.parent = parent
    parent.children.push(node)
  },
  remove: node => {
    node.parent.children = node.parent.children.filter(item => item !== node)
  }
})
const collectButtons = node => [
  ...(node.tag === 'button' ? [node] : []),
  ...(node.children ?? []).flatMap(collectButtons)
]
const text = node =>
  (node.text ?? '') + (node.children ?? []).map(text).join('')
for (const action of ['generate', 'download']) {
  const events = []
  const host = { children: [] }
  const app = renderer.createApp(component, {
    title: '选择版本',
    action,
    modelValue: true,
    onSelect: mode => events.push(['select', mode]),
    onDownload: mode => events.push(['download', mode]),
    'onUpdate:modelValue': value => events.push(['visible', value])
  })
  app.component('ScDialog', {
    setup:
      (_props, { slots }) =>
      () =>
        vue.h('section', slots.default())
  })
  app.mount(host)
  const buttons = collectButtons(host)
  assert.equal(buttons.length, action === 'generate' ? 2 : 3)
  if (action === 'download') {
    const reduced = buttons.find(button =>
      text(button).includes('精简版测试用例')
    )
    reduced.props.onClick()
    assert.deepEqual(events, [
      ['visible', false],
      ['download', 'reduced']
    ])
  } else {
    buttons[1].props.onClick()
    assert.deepEqual(events, [
      ['visible', false],
      ['select', 'simple']
    ])
  }
  app.unmount()
}
console.log(
  'Reduced export frontend checks passed: version mapping, server confirmation, download/generation dialog events'
)
