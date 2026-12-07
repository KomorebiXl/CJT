import type {
  TestCaseExportEntry,
  TestCaseExportRequest
} from '@/types/projectProcess/testCases'

const features = [
  '功能性',
  '信息安全性',
  '兼容性',
  '可靠性',
  '易用性',
  '可移植性',
  '维护性',
  '用户文档集',
  '性能效率'
]
export const exportStatusLabels = {
  queued: '等待生成',
  running: '后台生成中',
  ready: '文件已就绪',
  failed: '生成失败',
  expired: '文件已过期'
}
export const exportModeLabels = {
  content: '有内容',
  blank: '空白',
  bundle: '有内容及空白'
}
export const exportTime = (value?: number) =>
  value && Number.isFinite(value)
    ? new Date(value).toLocaleString('zh-CN', { hour12: false })
    : '—'
export const exportCount = (value?: number) =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? value.toLocaleString('zh-CN')
    : '—'
export const exportScopeLabel = (
  request: TestCaseExportRequest,
  label?: (type: string, value: string) => string
) => {
  if (request.scope === 'allFeatures') return '九特性集中下载'
  const feature = request.feature || ''
  const fallback =
    features[Number(feature) - 1] ||
    (feature ? `特性 ${feature}` : '普通特性及文档集（不含性能）')
  const dict = feature && label?.('parent_property', feature)
  const name = dict && dict !== feature && dict !== '--' ? dict : fallback
  if (request.subsystem) return `${name} · 指定子系统（名称暂不可用）`
  if (feature === '1') return `${name} · 全部子系统`
  if (request.subFeature) {
    const sub = label?.('sub_property', request.subFeature)
    return `${name} · ${sub && sub !== request.subFeature && sub !== '--' ? sub : '指定子特性（名称暂不可用）'}`
  }
  return name
}
export const exportEntryStatus = (entry: TestCaseExportEntry) =>
  entry.submissionPending
    ? '正在确认提交'
    : entry.task
      ? exportStatusLabels[entry.task.status]
      : '等待状态核实'
