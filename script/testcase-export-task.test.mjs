import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readdirSync, readFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createPinia, setActivePinia } from 'pinia'
import { reactive, nextTick } from 'vue'

const require = createRequire(import.meta.url)
const local = readdirSync(resolve('node_modules/.pnpm'))
  .filter(n => n.startsWith('esbuild@'))
  .sort()
  .at(-1)
const { build } = require(
  resolve('node_modules/.pnpm', local, 'node_modules/esbuild')
)
const directory = 'logs/testcase-compact-async-20261207'
mkdirSync(directory, { recursive: true })
const output = resolve(directory, 'store-test.mjs')
const apiNames = [
  'startTestCaseExportAPI',
  'currentTestCaseExportAPI',
  'getTestCaseExportAPI',
  'downloadTestCaseExportAPI'
]
await build({
  entryPoints: ['src/store/modules/test-case-export-task-store.ts'],
  outfile: output,
  bundle: true,
  format: 'esm',
  platform: 'node',
  packages: 'external',
  external: ['vue', 'pinia'],
  plugins: [
    {
      name: 'controlled-compact-task',
      setup(builder) {
        builder.onResolve({ filter: /^@\// }, args => {
          if (
            ['@/utils/testCaseExportTask', '@/utils/testCaseDownload'].includes(
              args.path
            )
          )
            return { path: resolve('src', args.path.slice(2) + '.ts') }
          return { path: args.path, namespace: 'controlled' }
        })
        builder.onLoad(
          { filter: /test-case-export-task-store\.ts$/ },
          args => ({
            loader: 'ts',
            contents:
              "import {ref,watch,reactive} from 'vue'; import {defineStore} from 'pinia'; const setTimeout=(...a)=>globalThis.__compactTest.clock.set(...a); const clearTimeout=(...a)=>globalThis.__compactTest.clock.clear(...a);\n" +
              readFileSync(args.path, 'utf8')
          })
        )
        builder.onLoad({ filter: /.*/, namespace: 'controlled' }, args => {
          if (args.path.includes('user-store'))
            return {
              contents:
                'export const useUserStore=()=>globalThis.__compactTest.user;'
            }
          if (args.path.includes('testCaseExport-api'))
            return {
              contents:
                apiNames
                  .map(
                    n =>
                      `export const ${n}=(...a)=>globalThis.__compactTest.${n}(...a);`
                  )
                  .join('\n') +
                ';export const isTestCaseExportRejected=e=>e?.code===46001;'
            }
          if (args.path.includes('utils/file'))
            return {
              contents:
                'export const getFileName=()=>""; export const downloadFile=(...a)=>globalThis.__compactTest.save(...a);'
            }
          if (args.path.includes('utils/storage'))
            return {
              contents:
                'export const sessionStorage={get:k=>globalThis.__compactTest.storage.get(k),set:(k,v)=>globalThis.__compactTest.storage.set(k,v)};'
            }
          throw new Error('Unexpected import: ' + args.path)
        })
      }
    }
  ]
})
const { useTestCaseExportTaskStore } = await import(pathToFileURL(output))
const request = {
  subjectId: 'project',
  feature: '1',
  caseType: 'compact',
  exportMode: 'content'
}
const first = '1'.repeat(32),
  second = '2'.repeat(32)
const snapshot = (status = 'running', id = first, scope = request) => ({
  ...scope,
  taskId: id,
  status,
  phase: status,
  fileName: 'fixture.docx',
  downloadReady: status === 'ready',
  completedBatches: 0,
  createdAt: 1,
  updatedAt: 2,
  expiresAt: 9999999999999
})
const flush = async () => {
  for (let i = 0; i < 30; i++) await Promise.resolve()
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
const setup = (storage = new Map(), overrides = {}) => {
  setActivePinia(createPinia())
  const timers = new Map()
  let sequence = 0,
    now = 0
  const clock = {
    set: (fn, delay) => {
      const id = ++sequence
      timers.set(id, { fn, at: now + delay })
      return id
    },
    clear: id => timers.delete(id),
    get size() {
      return timers.size
    },
    get now() {
      return now
    },
    async advance(ms) {
      const end = now + ms
      for (;;) {
        const next = [...timers]
          .filter(([, v]) => v.at <= end)
          .sort((a, b) => a[1].at - b[1].at)[0]
        if (!next) break
        now = next[1].at
        timers.delete(next[0])
        next[1].fn()
        await flush()
      }
      now = end
      await flush()
    }
  }
  const calls = { post: 0, current: 0, poll: 0, download: 0, save: 0 }
  const env = {
    user: reactive({ name: 'owner-a', token: 'token-a' }),
    storage,
    clock,
    calls,
    startTestCaseExportAPI: async () => {
      calls.post++
      return { data: snapshot() }
    },
    currentTestCaseExportAPI: async () => {
      calls.current++
      return { data: null }
    },
    getTestCaseExportAPI: async () => {
      calls.poll++
      return { data: snapshot() }
    },
    downloadTestCaseExportAPI: async () => {
      calls.download++
      return { data: new Blob(['fixture']), headers: {} }
    },
    save: async () => {
      calls.save++
    }
  }
  globalThis.__compactTest = env
  Object.assign(env, overrides)
  const store = useTestCaseExportTaskStore()
  return {
    env,
    calls,
    clock,
    store,
    close: () => {
      env.user.token = ''
      store.$dispose()
    }
  }
}

test('long task passes 100 seconds and five minutes with real batches, one automatic delivery', async () => {
  const h = setup()
  h.env.getTestCaseExportAPI = async () => ({
    data: {
      ...snapshot(h.clock.now >= 360000 ? 'ready' : 'running'),
      completedBatches: Math.floor(h.clock.now / 2000)
    }
  })
  assert.equal(
    (await h.store.submit(request, 'project', () => true)).kind,
    'task-accepted'
  )
  await h.clock.advance(300000)
  assert.equal(h.store.entries[0].task.status, 'running')
  assert.equal(h.calls.save, 0)
  assert.equal(h.store.entries[0].task.completedBatches, 150)
  await h.clock.advance(60000)
  assert.equal(h.calls.save, 1)
  await h.clock.advance(10000)
  assert.equal(h.calls.save, 1)
  h.close()
})

test('automatic file response after origin changes is discarded; manual delivery still works', async () => {
  const h = setup(),
    file = deferred()
  let current = true
  h.env.startTestCaseExportAPI = async () => ({ data: snapshot('ready') })
  h.env.downloadTestCaseExportAPI = () => file.promise
  await h.store.submit(request, 'project', () => current)
  current = false
  file.resolve({ data: new Blob(['fixture']), headers: {} })
  await flush()
  assert.equal(h.calls.save, 0)
  await h.store.download(h.store.entries[0])
  assert.equal(h.calls.save, 1)
  h.close()
})

test('old confirmation entry after identity switch cannot query, submit or receive a file', async () => {
  const h = setup()
  h.env.currentTestCaseExportAPI = async () => ({ data: snapshot('ready') })
  await h.store.submit(request, 'project', () => true)
  const old = h.store.entries[0]
  h.env.user.name = 'owner-b'
  h.env.user.token = 'token-b'
  await flush()
  await h.store.start(old)
  await h.store.query(old)
  await h.store.download(old)
  assert.equal(h.calls.post, 0)
  assert.equal(h.calls.download, 0)
  assert.equal(h.store.entries.length, 0)
  h.close()
})

test('lost POST restores running or ready with original automatic intent and never repeats POST', async () => {
  for (const state of ['running', 'ready']) {
    const h = setup()
    h.env.startTestCaseExportAPI = async () => {
      h.calls.post++
      throw Error('lost')
    }
    h.env.currentTestCaseExportAPI = async () => ({
      data: ++h.calls.current === 1 ? null : snapshot(state)
    })
    assert.equal(
      (await h.store.submit(request, 'project', () => true)).kind,
      'task-accepted'
    )
    h.env.getTestCaseExportAPI = async () => ({ data: snapshot('ready') })
    await h.clock.advance(2000)
    await flush()
    assert.equal(h.calls.post, 1)
    assert.equal(h.calls.save, 1)
    assert.equal(h.store.entries[0].queryError, '')
    h.close()
  }
})

test('uncertain regeneration persists current lookup and recovers T2 rather than old T1', async () => {
  const h = setup()
  h.env.currentTestCaseExportAPI = async () => ({ data: snapshot('ready') })
  await h.store.submit(request, 'project', () => true)
  const entry = h.store.entries[0]
  h.env.startTestCaseExportAPI = async () => {
    h.calls.post++
    throw Error('lost')
  }
  h.env.currentTestCaseExportAPI = async () => {
    throw Error('offline')
  }
  await h.store.start(entry, () => true)
  assert.equal(entry.submissionPending, true)
  const saved = [...h.env.storage.values()][0][0]
  assert.equal(saved.taskId, undefined)
  assert.equal(saved.submissionPending, true)
  h.env.currentTestCaseExportAPI = async () => ({
    data: snapshot('running', second)
  })
  await h.store.query(entry)
  assert.equal(entry.task.taskId, second)
  assert.equal(entry.submissionPending, false)
  assert.equal(h.calls.poll, 0)
  h.env.getTestCaseExportAPI = async () => ({ data: snapshot('ready', second) })
  await h.clock.advance(2000)
  assert.equal(h.calls.save, 1)
  assert.equal(h.calls.post, 1)
  h.close()
})

test('refresh while POST is pending restores current T2, never stale ready T1', async () => {
  const h = setup(),
    post = deferred()
  h.env.currentTestCaseExportAPI = async () => ({ data: snapshot('ready') })
  await h.store.submit(request, 'project', () => true)
  h.env.startTestCaseExportAPI = () => post.promise
  const pending = h.store.start(h.store.entries[0])
  assert.equal([...h.env.storage.values()][0][0].submissionPending, true)
  const storage = h.env.storage
  h.close()
  const fresh = setup(storage, {
    currentTestCaseExportAPI: async () => ({
      data: snapshot('running', second)
    })
  })
  await flush()
  assert.equal(fresh.store.entries[0].task.taskId, second)
  assert.equal(fresh.calls.save, 0)
  post.resolve({ data: snapshot('running', second) })
  await pending
  assert.equal(fresh.calls.post, 0)
  fresh.close()
})

test('explicit queue rejection keeps T1 downloadable and permits an explicit retry', async () => {
  const h = setup()
  h.env.currentTestCaseExportAPI = async () => ({ data: snapshot('ready') })
  await h.store.submit(request, 'project', () => true)
  const entry = h.store.entries[0]
  h.env.startTestCaseExportAPI = async () => {
    h.calls.post++
    throw { code: 46001, msg: 'queue capacity reached' }
  }
  await h.store.start(entry)
  assert.equal(entry.submissionPending, false)
  assert.equal(entry.task.taskId, first)
  assert.equal(entry.queryError, 'queue capacity reached')
  await h.store.download(entry)
  assert.equal(h.calls.save, 1)
  h.env.startTestCaseExportAPI = async () => {
    h.calls.post++
    return { data: snapshot('running', second) }
  }
  await h.store.start(entry)
  assert.equal(entry.task.taskId, second)
  assert.equal(h.calls.post, 2)
  h.close()
})

test('different ranges coexist; same range double submit starts once and serial polls do not overlap', async () => {
  const h = setup(),
    gate = deferred()
  h.env.startTestCaseExportAPI = async r => {
    h.calls.post++
    return { data: snapshot('running', r.feature === '1' ? first : second, r) }
  }
  await Promise.all([
    h.store.submit(request, 'one', () => true),
    h.store.submit(request, 'one', () => true)
  ])
  await h.store.submit({ ...request, feature: '2' }, 'two', () => true)
  assert.equal(h.calls.post, 2)
  assert.equal(h.store.entries.length, 2)
  let pending = 0,
    max = 0
  h.env.getTestCaseExportAPI = async () => {
    pending++
    max = Math.max(max, pending)
    await gate.promise
    pending--
    return { data: snapshot() }
  }
  const entry = h.store.entries[0],
    a = h.store.query(entry),
    b = h.store.query(entry)
  gate.resolve()
  await Promise.all([a, b])
  assert.equal(max, 1)
  h.close()
})

test('download mutex consumes automatic intent before await; failed delivery retries without AI', async () => {
  const h = setup(),
    gate = deferred()
  h.env.startTestCaseExportAPI = async () => ({ data: snapshot('ready') })
  h.env.downloadTestCaseExportAPI = async () => {
    h.calls.download++
    await gate.promise
    throw Error('disconnect')
  }
  await h.store.submit(request, 'project', () => true)
  await h.store.download(h.store.entries[0])
  assert.equal(h.calls.download, 1)
  gate.resolve()
  await flush()
  assert.equal(h.store.entries[0].task.status, 'ready')
  assert.ok(h.store.entries[0].downloadError)
  h.env.downloadTestCaseExportAPI = async () => {
    h.calls.download++
    return { headers: {} }
  }
  await h.store.download(h.store.entries[0])
  assert.equal(h.calls.save, 1)
  assert.equal(h.calls.post, 0)
  h.close()
})

test('token clear with unchanged name aborts in-flight file and rejects late response', async () => {
  const h = setup(),
    gate = deferred()
  let signal
  h.env.startTestCaseExportAPI = async () => ({ data: snapshot('ready') })
  h.env.downloadTestCaseExportAPI = async (a, b, c, s) => {
    signal = s
    return gate.promise
  }
  await h.store.submit(request, 'project', () => true)
  h.env.user.token = ''
  assert.equal(signal.aborted, true)
  gate.resolve({ headers: {} })
  await flush()
  assert.equal(h.calls.save, 0)
  assert.equal(h.store.entries.length, 0)
  assert.equal(h.clock.size, 0)
  h.close()
})

test('empty identity cannot submit or restore, forged ready storage is never trusted', async () => {
  const h = setup()
  h.env.user.token = ''
  await assert.rejects(() => h.store.submit(request, 'project', () => true))
  assert.equal(h.calls.post, 0)
  h.env.storage.set('test-case-exports:owner-a', [
    {
      request,
      label: 'saved',
      taskId: first,
      status: 'ready',
      owner: 'other',
      path: 'evil'
    }
  ])
  h.env.currentTestCaseExportAPI = async () => ({ data: null })
  h.env.getTestCaseExportAPI = async () => ({ data: snapshot('ready') })
  h.env.user.token = 'new'
  await flush()
  assert.equal(h.store.entries.length, 1)
  assert.equal(h.calls.save, 0)
  assert.equal(h.store.entries[0].task.status, 'ready')
  h.close()
})

test('query failures stop after five and preserve running; explicit recovery resumes', async () => {
  const h = setup()
  await h.store.submit(request, 'project', () => true)
  h.env.getTestCaseExportAPI = async () => {
    h.calls.poll++
    throw Error('offline')
  }
  await h.clock.advance(30000)
  assert.equal(h.calls.poll, 5)
  assert.equal(h.clock.size, 0)
  assert.equal(h.store.entries[0].task.status, 'running')
  h.env.getTestCaseExportAPI = async () => ({ data: snapshot('ready') })
  await h.store.query(h.store.entries[0])
  await flush()
  assert.equal(h.calls.save, 1)
  h.close()
})

// Bundle the real API separately; its request seam remains controlled.
const apiOutput = resolve(directory, 'api-test.mjs')
await build({
  entryPoints: ['src/api/projectProcess/testCaseExport-api.ts'],
  outfile: apiOutput,
  bundle: true,
  format: 'esm',
  platform: 'node',
  plugins: [
    {
      name: 'request-seam',
      setup(b) {
        b.onResolve({ filter: /^@\// }, a =>
          a.path === '@/utils/request'
            ? { path: a.path, namespace: 'request' }
            : { path: resolve('src', a.path.slice(2) + '.ts') }
        )
        b.onLoad({ filter: /.*/, namespace: 'request' }, () => ({
          contents:
            'export default new Proxy({}, {get:(_,key)=>(args)=>globalThis.__compactRequest(key,args)})'
        }))
      }
    }
  ]
})
const api = await import(pathToFileURL(apiOutput))
const fakeZip = names => {
  const records = names.map(name => {
    const text = new TextEncoder().encode(name),
      bytes = new Uint8Array(46 + text.length),
      v = new DataView(bytes.buffer)
    v.setUint32(0, 0x02014b50, true)
    v.setUint16(28, text.length, true)
    bytes.set(text, 46)
    return bytes
  })
  const size = records.reduce((n, r) => n + r.length, 0),
    end = new Uint8Array(22),
    v = new DataView(end.buffer)
  v.setUint32(0, 0x06054b50, true)
  v.setUint16(10, names.length, true)
  v.setUint32(12, size, true)
  return new Blob([...records, end])
}
test('real API binds scope/id with short requests, validates DOCX/ZIP and rejects JSON/empty/wrong mode', async () => {
  const calls = []
  let body = fakeZip(['[Content_Types].xml', 'word/document.xml'])
  globalThis.__compactRequest = async (method, args) => {
    calls.push({ method, args })
    return method === 'download' ? { data: body, headers: {} } : { data: null }
  }
  await api.startTestCaseExportAPI(request)
  await api.currentTestCaseExportAPI(request)
  await api.getTestCaseExportAPI('project', 'id/unsafe')
  assert.equal(calls[0].args.timeout, 15000)
  assert.equal(calls[0].args.needSubjectId, false)
  assert.deepEqual(calls[1].args.params, request)
  assert.ok(calls[2].args.url.endsWith('id%2Funsafe'))
  await api.downloadTestCaseExportAPI('project', first, 'content')
  assert.deepEqual(calls.at(-1).args.params, { subjectId: 'project' })
  for (const bad of [
    new Blob(),
    new Blob(['{"status":"ready"}']),
    new Blob(['<html>error</html>']),
    fakeZip(['one.docx', 'two.docx'])
  ]) {
    body = bad
    await assert.rejects(() =>
      api.downloadTestCaseExportAPI('project', first, 'content')
    )
  }
  body = fakeZip(['one.docx', 'two.docx'])
  await api.downloadTestCaseExportAPI('project', first, 'bundle')
  body = fakeZip(['word/document.xml', '[Content_Types].xml'])
  await assert.rejects(() =>
    api.downloadTestCaseExportAPI('project', first, 'bundle')
  )
})

test('server empty-string scope fields normalize to the same request identity', async () => {
  const h = setup()
  h.env.startTestCaseExportAPI = async () => ({
    data: { ...snapshot(), scope: '', subFeature: '', subsystem: '' }
  })
  assert.equal(
    (await h.store.submit(request, 'project', () => true)).kind,
    'task-accepted'
  )
  assert.equal(h.store.entries[0].task.taskId, first)
  h.close()
})

test('display snapshots persist separately and never enter task requests or scope identity', async () => {
  const h = setup()
  let submitted
  h.env.startTestCaseExportAPI = async request => {
    submitted = request
    return { data: snapshot() }
  }
  const display = {
    projectName: 'Project A',
    projectCode: 'A-001',
    scopeLabel: '功能性 · 资金管理',
    path: 'forged',
    owner: 'forged'
  }
  await h.store.submit(request, 'unparsed-filename', () => true, display)
  assert.deepEqual(submitted, request)
  assert.deepEqual(h.store.entries[0].display, {
    projectName: 'Project A',
    projectCode: 'A-001',
    scopeLabel: '功能性 · 资金管理'
  })
  const saved = [...h.env.storage.values()][0][0]
  assert.deepEqual(saved.display, h.store.entries[0].display)
  h.close()
  const restored = setup(h.env.storage, {
    getTestCaseExportAPI: async () => ({ data: snapshot('ready') })
  })
  await flush()
  assert.equal(restored.store.entries[0].display.projectName, 'Project A')
  assert.equal(restored.calls.save, 0)
  restored.close()
})
