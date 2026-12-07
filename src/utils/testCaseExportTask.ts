import { buildTestCaseDownloadParams } from './testCaseDownload'
import type {
  TestCaseExportRequest,
  TestCaseExportTask
} from '@/types/projectProcess/testCases'

export const cleanTestCaseExportDisplay = (value: unknown) => {
  const result: import('@/types/projectProcess/testCases').TestCaseExportDisplay =
    {}
  if (!value || typeof value !== 'object') return result
  for (const key of ['projectName', 'projectCode', 'scopeLabel'] as const) {
    if (key in value) {
      const text = (value as Record<string, unknown>)[key]
      if (typeof text === 'string' && text.trim())
        result[key] = text.trim().slice(0, 1000)
    }
  }
  return result
}

export const normalizeTestCaseExportRequest = (
  input: TestCaseExportRequest
): TestCaseExportRequest => {
  if (input.caseType !== 'compact') throw new Error('请选择精简版')
  const contents =
    input.exportMode === 'bundle'
      ? (['content', 'blank'] as const)
      : ([input.exportMode || 'content'] as const)
  // Server snapshots use empty strings for omitted filters.
  const scope =
    typeof input.scope === 'string' ? input.scope.trim() : input.scope
  if (scope && scope !== 'allFeatures') throw new Error('不支持的下载范围')
  const params = buildTestCaseDownloadParams(
    { ...input, scope: scope === 'allFeatures' ? 'allFeatures' : undefined },
    {
      caseType: 'compact',
      contents: [...contents]
    }
  )
  return {
    subjectId: params.subjectId,
    ...(params.scope ? { scope: params.scope } : {}),
    ...(params.feature ? { feature: params.feature } : {}),
    ...(params.subFeature ? { subFeature: params.subFeature } : {}),
    ...(params.subsystem ? { subsystem: params.subsystem } : {}),
    caseType: 'compact',
    exportMode: params.exportMode || 'content'
  }
}

export const testCaseExportScopeKey = (input: TestCaseExportRequest) =>
  JSON.stringify(normalizeTestCaseExportRequest(input))

export const verifyTestCaseExportSnapshot = (
  task: TestCaseExportTask,
  request: TestCaseExportRequest,
  taskId?: string
) => {
  if (
    !task ||
    !/^[a-f0-9]{32}$/.test(task.taskId) ||
    (taskId && task.taskId !== taskId) ||
    testCaseExportScopeKey(task) !== testCaseExportScopeKey(request) ||
    !['queued', 'running', 'ready', 'failed', 'expired'].includes(task.status)
  )
    throw new Error('导出任务范围或编号不匹配，请重新查询')
}

/** Inspect ZIP central entries, rather than accepting a PK-prefixed error or the wrong artifact. */
export const validateTestCaseExportBlob = async (
  blob: unknown,
  mode: TestCaseExportRequest['exportMode']
) => {
  if (!(blob instanceof Blob) || blob.size < 22)
    throw new Error('服务器未返回有效的用例文档')
  const bytes = new Uint8Array(await blob.arrayBuffer())
  const view = new DataView(bytes.buffer)
  let end = bytes.length - 22
  const minimum = Math.max(0, end - 65535)
  while (end >= minimum && view.getUint32(end, true) !== 0x06054b50) end--
  if (end < minimum) throw new Error('文件不是完整的 DOCX/ZIP')
  const count = view.getUint16(end + 10, true)
  let position = view.getUint32(end + 16, true)
  const names: string[] = []
  for (let i = 0; i < count; i++) {
    if (position + 46 > end || view.getUint32(position, true) !== 0x02014b50)
      throw new Error('文件目录不完整')
    const length = view.getUint16(position + 28, true)
    const next =
      position +
      46 +
      length +
      view.getUint16(position + 30, true) +
      view.getUint16(position + 32, true)
    if (next > end) throw new Error('文件目录不完整')
    names.push(
      new TextDecoder().decode(
        bytes.slice(position + 46, position + 46 + length)
      )
    )
    position = next
  }
  const valid =
    mode === 'bundle'
      ? names.length === 2 && names.every(name => name.endsWith('.docx'))
      : names.includes('word/document.xml') &&
        names.includes('[Content_Types].xml')
  if (!valid) throw new Error('文档格式与所选内容模式不符，请重新查询后下载')
}
