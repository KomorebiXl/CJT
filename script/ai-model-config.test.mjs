import assert from 'node:assert/strict'
import { readFile, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import test from 'node:test'
import { readdirSync, existsSync } from 'node:fs'
import { createRequire } from 'node:module'

const root = resolve(import.meta.dirname, '..')
const require = createRequire(import.meta.url)
const localPackage = name => {
  const prefix = name.replace('/', '+') + '@'
  const directory = readdirSync(resolve(root, 'node_modules/.pnpm'))
    .filter(x => x.startsWith(prefix))
    .sort()
    .at(-1)
  assert.ok(directory, `local dependency: ${name}`)
  return require(
    resolve(root, 'node_modules/.pnpm', directory, 'node_modules', name)
  )
}
const { build } = localPackage('esbuild')
const { parse, compileScript } = localPackage('@vue/compiler-sfc')
const output = resolve(root, 'logs/ai-model-config/frontend-harness.mjs')
const requests = []
const harness = {
  requests,
  template: { refresh: async () => {}, validate: async () => true },
  response: () => ({})
}
globalThis.__aiModelHarness = harness
await mkdir(resolve(root, 'logs/ai-model-config'), { recursive: true })
await build({
  stdin: {
    contents: `export { default as modelPage } from './src/views/adminManagement/aiModelConfig/index.vue'`,
    resolveDir: root
  },
  outfile: output,
  bundle: true,
  platform: 'node',
  format: 'esm',
  packages: 'external',
  plugins: [
    {
      name: 'ai-model-offline',
      setup(builder) {
        builder.onResolve({ filter: /^@\// }, args => {
          let path = resolve(root, 'src', args.path.slice(2))
          if (existsSync(path + '.ts')) path += '.ts'
          else if (existsSync(path + '/index.ts')) path += '/index.ts'
          return { path }
        })
        builder.onLoad({ filter: /utils[\\/]request[\\/]index.ts$/ }, () => ({
          contents: `
        const h = globalThis.__aiModelHarness
        const send = method => async config => { h.requests.push(JSON.parse(JSON.stringify({ method, ...config }))); return h.response({method, ...config}) }
        export default { get: send('get'), post: send('post'), put: send('put'), delete: send('delete') }
      `,
          loader: 'ts'
        }))
        builder.onLoad({ filter: /utils[\\/]ElUtils[\\/]index.ts$/ }, () => ({
          contents: `export const ScMessage = {success(){}, warning(){}}`,
          loader: 'ts'
        }))
        builder.onResolve({ filter: /^element-plus$/ }, () => ({
          path: 'element-plus',
          namespace: 'offline'
        }))
        builder.onLoad({ filter: /.*/, namespace: 'offline' }, () => ({
          contents: `export const ElMessage = {success(){}, error(message){globalThis.__aiModelHarness.error=message}, warning(message){globalThis.__aiModelHarness.warning=message}}`
        }))
        builder.onLoad({ filter: /hooks[\\/]useDeleteAction.ts$/ }, () => ({
          contents: `
        export const useDeleteAction = (deleteFn, options) => ({ handleDelete: row => deleteFn([options.getId(row)], [row]) })
      `,
          loader: 'ts'
        }))
        builder.onLoad({ filter: /hooks[\\/]useScConfirmDialog.ts$/ }, () => ({
          contents: `export const useScConfirm = () => ({ scConfirm: async () => {} })`,
          loader: 'ts'
        }))
        builder.onLoad(
          {
            filter:
              /(hooks[\\/]useDialogForm|aiModelConfig[\\/]useAiModelForm).ts$/
          },
          async args => ({
            contents:
              `import {ref, reactive, computed, watch} from 'vue'\n` +
              (await readFile(args.path, 'utf8')),
            loader: 'ts'
          })
        )
        builder.onLoad({ filter: /\.vue$/ }, async args => {
          const { descriptor } = parse(await readFile(args.path, 'utf8'), {
            filename: args.path
          })
          const script = compileScript(descriptor, {
            id: 'ai-model-test',
            genDefaultAs: '__component'
          })
          return {
            contents: `import {ref,reactive,computed,watch} from 'vue'\nconst useTemplateRef = () => ref(globalThis.__aiModelHarness.template)\n${script.content}\nexport default __component`,
            loader: 'ts',
            resolveDir: resolve(args.path, '..')
          }
        })
      }
    }
  ]
})
const { modelPage } = await import(pathToFileURL(output))
const setup = component => component.setup({}, { expose() {} })

test('模型页面使用0.9默认值，新增/编辑使用字符串启用状态，删除走正确主键', async () => {
  const page = setup(modelPage)
  assert.equal(page.formData.temperature, 0.9)
  assert.equal(page.formData.enabled, '0')
  assert.equal(
    page.pageDialogConfig.value.formItems.find(x => x.prop === 'modelId')
      .rules[0].required,
    true
  )
  assert.equal(
    page.pageDialogConfig.value.formItems.find(x => x.prop === 'modelName')
      .rules,
    undefined
  )
  assert.equal(page.pageConfig.tableConfig.showPagination, false)
  assert.equal(page.pageConfig.treeConfig.rowKey, 'version')
  assert.equal(page.pageConfig.tableConfig.customActionButtons.length, 0)
  assert.equal(
    page.pageDialogConfig.value.formItems.find(x => x.prop === 'enabled').type,
    'switch'
  )
  const statusSwitch = page.pageDialogConfig.value.formItems.find(
    x => x.prop === 'enabled'
  ).componentProps
  assert.equal(statusSwitch.activeValue, '1')
  assert.equal(statusSwitch.inactiveValue, '0')
  assert.equal(page.tableColumns.find(x => x.prop === 'enabled').label, '状态')
  const pageSource = await readFile(
    resolve(root, 'src/views/adminManagement/aiModelConfig/index.vue'),
    'utf8'
  )
  assert.equal(pageSource.includes('model-tip'), false)
  assert.match(pageSource, /row\.enabled === '1' \? '启用' : '未启用'/)
  requests.length = 0
  harness.response = () => ({ code: 200 })
  await page.open()
  Object.assign(page.formData, {
    modelId: 'custom-id',
    modelName: '',
    baseUrl: 'https://example.test/v1',
    apiKey: 'sk-created-key'
  })
  await page.handleConfirm(page.formData)
  assert.equal(requests.at(-1).method, 'post')
  assert.equal(requests.at(-1).url, '/system/aiModelConfig')
  assert.equal(requests.at(-1).data.temperature, 0.9)
  assert.equal(requests.at(-1).data.apiKey, 'sk-created-key')
  assert.equal(requests.at(-1).data.enabled, '0')
  assert.equal(requests.at(-1).sensitiveBody, true)
  assert.equal(page.formData.apiKey, '')
  assert.equal('enabled' in requests.at(-1).data, true)
  const row = {
    version: 7,
    modelId: 'id7',
    modelName: '',
    baseUrl: 'https://example.test/v1',
    temperature: 0.4,
    enabled: '1',
    configured: true,
    apiKeyMasked: 'sk-****1234'
  }
  harness.response = () => ({ data: row })
  await page.open(row)
  assert.equal(page.formData.enabled, '1')
  page.formData.enabled = '0'
  await page.handleConfirm(page.formData)
  assert.equal(requests.at(-1).method, 'put')
  assert.equal(requests.at(-1).data.version, 7)
  assert.equal(requests.at(-1).data.enabled, '0')
  assert.equal('handleTest' in page, false)
  await page.handleDelete(row)
  assert.equal(requests.at(-1).url, '/system/aiModelConfig/7')
  assert.equal(requests.at(-1).method, 'delete')
  assert.equal(
    page.pageConfig.tableConfig.defaultButtonsConfig.delete.disabled(row),
    true
  )
  assert.equal(
    page.pageConfig.tableConfig.defaultButtonsConfig.delete.disabled({
      ...row,
      enabled: '0'
    }),
    false,
    '字符串0不能被当作真值阻断未启用模型删除'
  )
  await page.open()
  harness.response = () => ({ code: 200 })
  Object.assign(page.formData, {
    modelId: 'enabled-new',
    baseUrl: 'https://example.test/v1',
    apiKey: 'sk-enabled-new-key',
    enabled: '1'
  })
  await page.handleConfirm(page.formData)
  assert.equal(requests.at(-1).method, 'post')
  assert.equal(requests.at(-1).data.enabled, '1')
})

test('连通性测试始终提交当前表单，仅在同一地址下复用已保存Key', async () => {
  requests.length = 0
  const row = {
    version: 42,
    modelId: 'saved',
    modelName: '',
    baseUrl: 'https://own.test/v1',
    temperature: 0.9,
    configured: true,
    apiKeyMasked: 'sk-****1234',
    enabled: '1'
  }
  harness.response = () => ({ data: row })
  const page = setup(modelPage)
  await page.open(row)
  assert.equal(page.formData.apiKey, '')
  page.formData.modelId = 'edited-model-id'
  page.formData.temperature = 0.4
  await page.handleDialogTest()
  assert.equal(requests.at(-1).url, '/system/aiModelConfig/test')
  assert.equal(requests.at(-1).data.version, 42)
  assert.equal(requests.at(-1).data.modelId, 'edited-model-id')
  assert.equal(requests.at(-1).data.temperature, 0.4)
  assert.equal(requests.at(-1).data.baseUrl, 'https://own.test/v1')
  assert.equal(requests.at(-1).data.apiKey, '')

  let requestCount = requests.length
  page.formData.baseUrl = 'https://new.test/v1'
  await page.handleDialogTest()
  assert.equal(requests.length, requestCount, 'new address requires a new key')
  assert.match(harness.error, /地址已变更/)

  page.formData.baseUrl = '://192.168.1.190:8000/v1'
  await page.handleDialogTest()
  assert.equal(
    requests.length,
    requestCount,
    'invalid URL is blocked before request'
  )
  assert.match(harness.error, /HTTP\/HTTPS/)

  page.formData.baseUrl = 'https://new.test/v1'
  page.formData.apiKey = 'sk-new-key'
  await page.handleDialogTest()
  assert.equal(requests.at(-1).url, '/system/aiModelConfig/test')
  assert.equal(requests.at(-1).data.apiKey, 'sk-new-key')
  assert.equal(requests.at(-1).data.baseUrl, 'https://new.test/v1')
  assert.equal(requests.at(-1).data.version, 42)
  assert.equal(requests.at(-1).sensitiveBody, true)

  page.formData.modelId = 'unsaved-new-model-id'
  page.formData.temperature = 0.2
  await page.handleDialogTest()
  assert.equal(requests.at(-1).data.modelId, 'unsaved-new-model-id')
  assert.equal(requests.at(-1).data.temperature, 0.2)

  await page.open()
  const count = requests.length
  await page.handleDialogTest()
  assert.equal(requests.length, count)
  assert.match(harness.warning, /填写 API Key/)
  assert.equal(
    page.pageDialogConfig.value.formItems
      .find(x => x.prop === 'apiKey')
      .rules()[0].required,
    true
  )
  assert.equal(page.pageConfig.operateConfig.defaultButtonsConfig, undefined)
  assert.equal(
    requests.some(x => x.url.includes('aiUserConfig')),
    false
  )
})

test('个人信息中已移除AI服务页签和组件', async () => {
  const profile = await readFile(
    resolve(root, 'src/views/userInfo/index.vue'),
    'utf8'
  )
  assert.equal(profile.includes('AiConfig'), false)
  assert.equal(profile.includes("activeTab === 'ai'"), false)
  assert.equal(
    existsSync(resolve(root, 'src/views/userInfo/components/aiConfig.vue')),
    false
  )
})
