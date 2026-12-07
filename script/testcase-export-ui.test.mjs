import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { effectScope, reactive, nextTick } from 'vue'
const require = createRequire(import.meta.url)
const version = readdirSync(resolve('node_modules/.pnpm')).find(n =>
  n.startsWith('esbuild@')
)
const { build } = require(
  resolve('node_modules/.pnpm', version, 'node_modules/esbuild')
)
const out = resolve('logs/testcase-export-ui-20261207/display-test.mjs')
await build({
  entryPoints: ['src/components/TestCaseExportTasks/useTaskDisplay.ts'],
  outfile: out,
  bundle: true,
  platform: 'node',
  format: 'esm',
  packages: 'external',
  plugins: [
    {
      name: 'controlled-display',
      setup(b) {
        b.onResolve({ filter: /^@\// }, a => {
          if (a.path === '@/utils/testCaseExportTask')
            return { path: resolve('src/utils/testCaseExportTask.ts') }
          return { path: a.path, namespace: 'stub' }
        })
        b.onLoad({ filter: /useTaskDisplay.ts$/ }, a => ({
          loader: 'ts',
          contents:
            "import {reactive,watch,onScopeDispose} from 'vue';" +
            readFileSync(a.path, 'utf8')
        }))
        b.onLoad({ filter: /.*/, namespace: 'stub' }, a => {
          if (a.path.includes('user-store'))
            return {
              contents:
                'export const useUserStore=()=>globalThis.__display.user'
            }
          if (a.path.includes('projectManagement-api'))
            return {
              contents:
                'export const getProjectManagementDetailAPI=(...a)=>globalThis.__display.fetch(...a)'
            }
          if (a.path.includes('utils/dict'))
            return {
              contents:
                'export const getDictOptionsMap=async()=>({});export const getDictLabel=(type,value)=>globalThis.__display.dict[type+value]||value'
            }
          throw Error(a.path)
        })
      }
    }
  ]
})
const { useTaskDisplay } = await import(pathToFileURL(out))
const helpersOut = resolve('logs/testcase-export-ui-20261207/helpers-test.mjs')
await build({
  entryPoints: [
    'src/components/TestCaseExportTasks/taskDisplay.ts',
    'src/utils/testCaseExportTask.ts'
  ],
  outdir: resolve('logs/testcase-export-ui-20261207/helpers'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  outExtension: { '.js': '.mjs' }
})
const formatter = await import(
  pathToFileURL(
    resolve(
      'logs/testcase-export-ui-20261207/helpers/components/TestCaseExportTasks/taskDisplay.mjs'
    )
  )
)
const clean = await import(
  pathToFileURL(
    resolve(
      'logs/testcase-export-ui-20261207/helpers/utils/testCaseExportTask.mjs'
    )
  )
)
const flush = async () => {
  for (let i = 0; i < 15; i++) await Promise.resolve()
  await nextTick()
}
const deferred = () => {
  let resolve, reject
  const promise = new Promise((a, b) => {
    resolve = a
    reject = b
  })
  return { promise, resolve, reject }
}
const entry = (id, display) => ({
  request: {
    subjectId: id,
    caseType: 'compact',
    exportMode: 'content',
    feature: '1'
  },
  display,
  task: { status: 'running' },
  key: id
})
const harness = (rows, fetch) => {
  const calls = []
  globalThis.__display = {
    user: reactive({ name: 'a', token: 'token-a' }),
    dict: {},
    fetch: (...a) => {
      calls.push(a)
      return fetch(...a)
    }
  }
  const entries = reactive(rows),
    scope = effectScope()
  let ui
  scope.run(() => (ui = useTaskDisplay(() => entries)))
  return {
    ui,
    entries,
    calls,
    user: globalThis.__display.user,
    close: () => scope.stop()
  }
}
test('verified display snapshot has priority and never parses label or filename', async () => {
  const h = harness(
    [
      entry('p', {
        projectName: '项目A',
        projectCode: 'A-001',
        scopeLabel: '功能性 · 资金管理'
      })
    ],
    () => {
      throw Error('must not fetch')
    }
  )
  assert.deepEqual(h.ui.display(h.entries[0]), {
    projectName: '项目A',
    projectCode: 'A-001',
    scopeLabel: '功能性 · 资金管理'
  })
  assert.equal(h.calls.length, 0)
  h.close()
})
test('historical lookup explicitly binds task ID, validates reply ID, caches same project', async () => {
  const h = harness([entry('old'), entry('old')], async () => ({
    data: { id: 'old', name: '历史项目', code: 'H-001' }
  }))
  await flush()
  assert.equal(h.calls.length, 1)
  assert.deepEqual(h.calls[0], [
    'old',
    { needSubjectId: false, silentError: true }
  ])
  assert.equal(h.ui.display(h.entries[1]).projectName, '历史项目')
  h.close()
  const wrong = harness([entry('old')], async () => ({
    data: { id: 'current', name: '错误项目', code: 'wrong' }
  }))
  await flush()
  assert.equal(
    wrong.ui.display(wrong.entries[0]).projectName,
    '项目名称暂不可用'
  )
  wrong.close()
})
test('slow lookup discarded after account switch, row removal or scope disposal', async () => {
  for (const action of ['identity', 'remove', 'dispose']) {
    const gate = deferred(),
      h = harness([entry('old')], () => gate.promise),
      original = h.entries[0]
    if (action === 'identity') {
      h.user.name = 'b'
      h.user.token = 'token-b'
    }
    if (action === 'remove') h.entries.splice(0)
    if (action === 'dispose') h.close()
    gate.resolve({ data: { id: 'old', name: '旧账号项目', code: 'old' } })
    await flush()
    assert.equal(h.ui.display(original).projectName, '项目名称暂不可用')
    h.close()
  }
})
test('failed enrichment never changes task state or blocks UI fallback', async () => {
  const h = harness([entry('old')], async () => {
    throw Error('403')
  })
  await flush()
  assert.equal(h.entries[0].task.status, 'running')
  assert.equal(h.ui.display(h.entries[0]).projectCode, '项目编号暂不可用')
  h.close()
})
test('scope labels distinguish defaults, nine features and fixed functional subfeature; zero is zero', () => {
  const r = entry('p').request
  assert.equal(
    formatter.exportScopeLabel({ ...r, scope: 'allFeatures' }),
    '九特性集中下载'
  )
  assert.equal(
    formatter.exportScopeLabel({ ...r, feature: undefined }),
    '普通特性及文档集（不含性能）'
  )
  assert.equal(
    formatter.exportScopeLabel({ ...r, subFeature: '1' }),
    '功能性 · 全部子系统'
  )
  assert.equal(
    formatter.exportScopeLabel(
      { ...r, feature: '2', subFeature: '10' },
      (t, v) => (v === '10' ? '保密性' : v)
    ),
    '信息安全性 · 保密性'
  )
  assert.equal(formatter.exportCount(0), '0')
  assert.equal(formatter.exportCount(undefined), '—')
  assert.equal(formatter.exportCount(1695), '1,695')
})
test('display metadata sanitation does not alter request key or accept owner/path fields', () => {
  assert.deepEqual(
    clean.cleanTestCaseExportDisplay({
      projectName: ' A ',
      projectCode: 1,
      scopeLabel: '范围',
      owner: 'x',
      path: 'secret'
    }),
    { projectName: 'A', scopeLabel: '范围' }
  )
  const r = entry('p').request
  assert.equal(
    clean.testCaseExportScopeKey(r),
    clean.testCaseExportScopeKey({ ...r, display: { projectName: 'other' } })
  )
})

test('download orchestration captures validated project and scope display before asynchronous changes', async () => {
  const out = resolve('logs/testcase-export-ui-20261207/flow-test.mjs')
  await build({
    entryPoints: ['src/utils/testCaseDownload.ts'],
    outfile: out,
    bundle: true,
    platform: 'node',
    format: 'esm'
  })
  const { runTestCaseScopeDownload } = await import(pathToFileURL(out))
  let context,
    label = '功能性 · 资金管理',
    id = 'p',
    busy = false
  await runTestCaseScopeDownload({
    isBusy: () => busy,
    setBusy: v => (busy = v),
    getProjectId: () => id,
    getScopeFields: () => ({ feature: '1', subsystem: 's' }),
    getScopeLabel: () => label,
    fetchProject: async () => ({ id: 'p', name: '项目A', code: 'A-001' }),
    isDisposed: () => false,
    buildFileName: () => 'ignored-name',
    runDownload: async c => {
      context = c
      return { kind: 'task-accepted', taskId: '1'.repeat(32) }
    },
    reportProjectError: () => {
      throw Error('unexpected')
    }
  })
  label = '另一个范围'
  id = 'other'
  assert.deepEqual(context.display, {
    projectName: '项目A',
    projectCode: 'A-001',
    scopeLabel: '功能性 · 资金管理'
  })
  assert.equal(context.isCurrent(), false)
  assert.equal(busy, false)
})
