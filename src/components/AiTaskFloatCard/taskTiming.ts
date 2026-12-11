import type { TestCaseAiTaskProgress } from '@/types/projectProcess/testCases'

const parseTaskTime = (value: string | number | null | undefined) => {
  if (value == null || value === '') return null
  const normalized = typeof value === 'string' ? value.trim() : value
  if (normalized === '') return null
  const timestamp =
    typeof normalized === 'number' || /^\d+$/.test(normalized)
      ? Number(normalized)
      : Date.parse(normalized.replace(' ', 'T'))
  return Number.isFinite(timestamp) &&
    !Number.isNaN(new Date(timestamp).getTime())
    ? timestamp
    : null
}

/** 结束后使用服务端时间差，避免刷新或重新打开抽屉改变耗时。 */
export const formatTaskTiming = (
  task: Pick<TestCaseAiTaskProgress, 'status' | 'startTime' | 'endTime'>
) => {
  const start = parseTaskTime(task.startTime)
  if (start === null) return ''

  if (task.status === 'running') {
    const formatted = new Intl.DateTimeFormat('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23'
    }).format(start)
    return `开始于 ${formatted}`
  }

  const end = parseTaskTime(task.endTime)
  if (task.status === 'idle' || end === null || end < start) return ''
  const seconds = Math.floor((end - start) / 1000)
  if (seconds === 0) return '耗时不足 1 秒'
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const remainder = seconds % 60
  const parts = [
    hours ? `${hours} 小时` : '',
    minutes ? `${minutes} 分` : '',
    remainder ? `${remainder} 秒` : ''
  ].filter(Boolean)
  return `耗时 ${parts.join(' ')}`
}
