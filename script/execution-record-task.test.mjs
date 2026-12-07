import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readdirSync } from 'node:fs'
import { mkdir, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'

const require = createRequire(import.meta.url)
const esbuildDirectory = readdirSync(resolve('node_modules/.pnpm'))
  .filter(name => name.startsWith('esbuild@'))
  .sort()
  .at(-1)
assert.ok(esbuildDirectory, 'use the locally installed esbuild runtime')
const { build } = require(
  resolve('node_modules/.pnpm', esbuildDirectory, 'node_modules/esbuild')
)

const output = resolve('logs/execution-record-async/frontend-store-test.mjs')
await mkdir(resolve('logs/execution-record-async'), { recursive: true })
await build({
  entryPoints: ['src/store/modules/execution-record-task-store.ts'],
  outfile: output,
  bundle: true,
  format: 'esm',
  platform: 'node',
  packages: 'external',
  external: ['vue', 'pinia'],
  plugins: [
    {
      name: 'execution-record-controlled-dependencies',
      setup(builder) {
        builder.onResolve({ filter: /^@/ }, args => ({
          path: args.path,
          namespace: 'stub'
        }))
        builder.onLoad(
          { filter: /execution-record-task-store[.]ts$/ },
          async args => ({
            loader: 'ts',
            contents:
              "import {ref,computed,watch} from 'vue'; import {defineStore} from 'pinia'; const setTimeout=(...args)=>globalThis.__executionRecordTest.clock.set(...args); const clearTimeout=(...args)=>globalThis.__executionRecordTest.clock.clear(...args);" +
              (await readFile(args.path, 'utf8'))
          })
        )
        builder.onLoad({ filter: /.*/, namespace: 'stub' }, args => {
          if (args.path.includes('user-store'))
            return {
              contents:
                "import {defineStore} from 'pinia'; export const useUserStore=defineStore('execution-test-user',{state:()=>({name:'tester'})});"
            }
          if (args.path.includes('initialTest-api'))
            return {
              contents: [
                'startExecutionRecordTaskAPI',
                'getCurrentExecutionRecordTaskAPI',
                'getExecutionRecordTaskAPI',
                'downloadExecutionRecordTaskAPI'
              ]
                .map(
                  name =>
                    'export const ' +
                    name +
                    '=(...args)=>globalThis.__executionRecordTest.' +
                    name +
                    '(...args);'
                )
                .join(';')
            }
          if (args.path.includes('utils/file'))
            return {
              contents:
                'export const downloadFile=(...args)=>globalThis.__executionRecordTest.save(...args);'
            }
          throw new Error('Unexpected dependency: ' + args.path)
        })
      }
    }
  ]
})
const { useExecutionRecordTaskStore } = await import(pathToFileURL(output))
const apiOutput = resolve('logs/execution-record-async/frontend-api-test.mjs')
await build({
  entryPoints: ['src/api/projectProcess/initialTest-api.ts'],
  outfile: apiOutput,
  bundle: true,
  format: 'esm',
  platform: 'node',
  plugins: [
    {
      name: 'execution-record-controlled-request',
      setup(builder) {
        builder.onResolve({ filter: /^@/ }, args => {
          assert.equal(args.path, '@/utils/request')
          return { path: 'request', namespace: 'stub' }
        })
        builder.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
          contents:
            'const invoke=config=>globalThis.__executionRecordRequest(config); export default {get:invoke,post:invoke,download:invoke,put:invoke,delete:invoke};'
        }))
      }
    }
  ]
})
const taskAPI = await import(pathToFileURL(apiOutput))
const flush = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve()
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
const snapshot = (status = 'running', subjectId = 'p', taskId = 't') => ({
  taskId,
  subjectId,
  status,
  phase: status,
  completedBatches: 0,
  message: '',
  fileName: '执行记录.zip',
  createdAt: 0,
  expiresAt: 86400000,
  downloadReady: status === 'ready'
})
const harness = () => {
  const pinia = createPinia()
  setActivePinia(pinia)
  let sequence = 0,
    now = 0
  const scheduled = new Map()
  const clock = {
    get now() {
      return now
    },
    set(fn, delay) {
      const id = ++sequence
      scheduled.set(id, { fn, at: now + delay })
      return id
    },
    clear(id) {
      scheduled.delete(id)
    },
    get size() {
      return scheduled.size
    },
    async advance(ms) {
      const end = now + ms
      for (;;) {
        const next = [...scheduled.entries()]
          .filter(([, t]) => t.at <= end)
          .sort((a, b) => a[1].at - b[1].at)[0]
        if (!next) break
        now = next[1].at
        scheduled.delete(next[0])
        next[1].fn()
        await flush()
      }
      now = end
      await flush()
    }
  }
  const calls = { start: 0, current: 0, poll: 0, download: 0, save: 0 }
  const env = {
    clock,
    calls,
    startExecutionRecordTaskAPI: async () => {
      calls.start++
      return { data: snapshot() }
    },
    getCurrentExecutionRecordTaskAPI: async () => {
      calls.current++
      return { data: null }
    },
    getExecutionRecordTaskAPI: async () => {
      calls.poll++
      return { data: snapshot() }
    },
    downloadExecutionRecordTaskAPI: async () => {
      calls.download++
      return {}
    },
    save: async () => {
      calls.save++
    }
  }
  globalThis.__executionRecordTest = env
  const store = useExecutionRecordTaskStore()
  return { ...env, env, store, user: pinia._s.get('execution-test-user') }
}

test('generation exceeding five minutes stays observable and downloads only after ready', async () => {
  const h = harness()
  h.env.getExecutionRecordTaskAPI = async () => {
    h.calls.poll++
    return {
      data: {
        ...snapshot(h.clock.now >= 360000 ? 'ready' : 'running'),
        completedBatches: Math.floor(h.clock.now / 5000)
      }
    }
  }
  await h.store.observe('p')
  await h.store.start()
  assert.equal(h.calls.start, 1)
  assert.equal(h.store.active, true)
  await h.clock.advance(300000)
  assert.equal(h.store.active, true)
  assert.equal(h.calls.download, 0)
  await h.clock.advance(60000)
  assert.equal(h.store.task.status, 'ready')
  assert.equal(h.calls.download, 1)
  assert.equal(h.calls.save, 1)
})

test('closing while a poll is in flight prevents stale updates and polling restart', async () => {
  const h = harness(),
    pending = deferred()
  h.env.getCurrentExecutionRecordTaskAPI = async () => ({ data: snapshot() })
  h.env.getExecutionRecordTaskAPI = () => pending.promise
  await h.store.observe('p')
  await h.clock.advance(2000)
  h.store.detach()
  pending.resolve({ data: snapshot('ready') })
  await flush()
  assert.equal(h.store.task.status, 'running')
  assert.equal(h.clock.size, 0)
  assert.equal(h.calls.save, 0)
})

test('reopening restores ready task without repeating generation or automatic download', async () => {
  const h = harness()
  h.env.getCurrentExecutionRecordTaskAPI = async () => ({
    data: snapshot('ready')
  })
  await h.store.observe('p')
  h.store.detach()
  await h.store.observe('p')
  assert.equal(h.store.task.downloadReady, true)
  assert.equal(h.calls.start, 0)
  assert.equal(h.calls.download, 0)
  await h.store.download()
  assert.equal(h.calls.save, 1)
})

test('lost submission response recovers running task without starting again', async () => {
  const h = harness()
  await h.store.observe('p')
  h.env.startExecutionRecordTaskAPI = async () => {
    h.calls.start++
    throw new Error('response lost')
  }
  h.env.getCurrentExecutionRecordTaskAPI = async () => ({ data: snapshot() })
  await h.store.start()
  await h.store.start()
  assert.equal(h.calls.start, 1)
  assert.equal(h.store.active, true)
  assert.equal(h.store.known, true)
})

test('unconfirmed submission blocks retries until a successful status query', async () => {
  const h = harness()
  await h.store.observe('p')
  h.env.startExecutionRecordTaskAPI = async () => {
    h.calls.start++
    throw new Error('offline')
  }
  h.env.getCurrentExecutionRecordTaskAPI = async () => {
    throw new Error('offline')
  }
  await h.store.start()
  await h.store.start()
  assert.equal(h.calls.start, 1)
  assert.equal(h.store.known, false)
  assert.ok(h.store.queryError)
})

test('download failure keeps ready result and retry does not generate new data', async () => {
  const h = harness()
  h.env.getCurrentExecutionRecordTaskAPI = async () => ({
    data: snapshot('ready')
  })
  await h.store.observe('p')
  h.env.downloadExecutionRecordTaskAPI = async () => {
    throw new Error('connection interrupted')
  }
  await h.store.download()
  assert.equal(h.store.task.status, 'ready')
  assert.ok(h.store.downloadError)
  h.env.downloadExecutionRecordTaskAPI = async () => {
    h.calls.download++
    return {}
  }
  await h.store.download()
  assert.equal(h.calls.save, 1)
  assert.equal(h.calls.start, 0)
  assert.equal(h.store.downloading, false)
})

test('automatic and manual downloads share a guard', async () => {
  const h = harness(),
    pending = deferred()
  h.env.startExecutionRecordTaskAPI = async () => ({ data: snapshot('ready') })
  h.env.downloadExecutionRecordTaskAPI = () => {
    h.calls.download++
    return pending.promise
  }
  await h.store.observe('p')
  await h.store.start()
  await h.store.download()
  assert.equal(h.calls.download, 1)
  assert.equal(h.store.downloading, true)
  pending.resolve({})
  await flush()
  assert.equal(h.calls.save, 1)
  assert.equal(h.store.downloading, false)
})

test('closing cancels only the download request and an old completion cannot unlock a newer download', async () => {
  const h = harness(),
    first = deferred(),
    second = deferred()
  let signal,
    attempt = 0
  h.env.getCurrentExecutionRecordTaskAPI = async () => ({
    data: snapshot('ready')
  })
  h.env.downloadExecutionRecordTaskAPI = (_project, _task, requestSignal) => {
    signal = requestSignal
    return ++attempt === 1 ? first.promise : second.promise
  }
  await h.store.observe('p')
  const previous = h.store.download()
  h.store.detach()
  assert.equal(signal.aborted, true)
  await h.store.observe('p')
  const next = h.store.download()
  first.resolve({})
  await previous
  assert.equal(h.store.downloading, true)
  assert.equal(h.calls.save, 0)
  second.resolve({})
  await next
  assert.equal(h.store.downloading, false)
  assert.equal(h.calls.save, 1)
  assert.equal(h.calls.start, 0)
})

test('project change isolates late task responses', async () => {
  const h = harness(),
    pending = deferred()
  h.env.getCurrentExecutionRecordTaskAPI = id =>
    id === 'p'
      ? pending.promise
      : Promise.resolve({ data: snapshot('running', 'other', 'other-task') })
  const original = h.store.observe('p')
  await h.store.observe('other')
  pending.resolve({ data: snapshot('ready') })
  await original
  assert.equal(h.store.subjectId, 'other')
  assert.equal(h.store.task.taskId, 'other-task')
})

test('account switch clears task and blocks a late response from prior owner', async () => {
  const h = harness(),
    pending = deferred()
  h.env.getCurrentExecutionRecordTaskAPI = () => pending.promise
  const opening = h.store.observe('p')
  h.user.name = 'another'
  await nextTick()
  pending.resolve({ data: snapshot('ready') })
  await opening
  assert.equal(h.store.task, null)
  assert.equal(h.store.known, false)
  assert.equal(h.calls.save, 0)
})

test('five failed polls stop observation without claiming the task failed', async () => {
  const h = harness()
  h.env.getCurrentExecutionRecordTaskAPI = async () => ({ data: snapshot() })
  h.env.getExecutionRecordTaskAPI = async () => {
    h.calls.poll++
    throw new Error('offline')
  }
  await h.store.observe('p')
  await h.clock.advance(20000)
  assert.equal(h.calls.poll, 5)
  assert.equal(h.store.task.status, 'running')
  assert.equal(h.clock.size, 0)
  assert.ok(h.store.queryError)
})

test('empty user identity cannot start or restore a task', async () => {
  const h = harness()
  h.user.name = ''
  await nextTick()
  await h.store.observe('p')
  await h.store.start()
  assert.equal(h.calls.current, 0)
  assert.equal(h.calls.start, 0)
  assert.equal(h.store.known, false)
})

test('download API rejects HTML, JSON, empty and non-Blob results', async () => {
  for (const data of [
    new Blob(['<html>504</html>']),
    new Blob(['{"code":200,"msg":"not a file"}']),
    new Blob(),
    {}
  ]) {
    globalThis.__executionRecordRequest = async () => ({ data })
    await assert.rejects(
      taskAPI.downloadExecutionRecordTaskAPI('p', 't'),
      /ZIP/
    )
  }
})

test('task APIs bind explicit project and download only an identified ready artifact', async () => {
  const requests = []
  const blob = new Blob([new Uint8Array([80, 75, 3, 4, 1])])
  globalThis.__executionRecordRequest = async config => {
    requests.push(config)
    return { data: blob }
  }
  await taskAPI.startExecutionRecordTaskAPI('original-project')
  await taskAPI.getCurrentExecutionRecordTaskAPI('original-project')
  await taskAPI.getExecutionRecordTaskAPI('original-project', 'task/id')
  assert.equal(
    (
      await taskAPI.downloadExecutionRecordTaskAPI(
        'original-project',
        'task/id'
      )
    ).data,
    blob
  )
  for (const config of requests) assert.equal(config.needSubjectId, false)
  assert.equal(requests[0].data.subjectId, 'original-project')
  assert.equal(requests[3].params.subjectId, 'original-project')
  assert.ok(requests[3].url.includes('task%2Fid/download'))
})
