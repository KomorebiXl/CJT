import type { TestCaseAiTaskProgress } from '@/types/projectProcess/testCases'

/** 停止接口可能先返回 running；仅接受同一项目、同一任务的明确终态。 */
export const waitForAiTaskStop = async (options: {
  subjectId: string
  taskId: string
  stop: () => Promise<TestCaseAiTaskProgress>
  query: () => Promise<TestCaseAiTaskProgress>
  onProgress: (task: TestCaseAiTaskProgress) => void
  isCurrent: () => boolean
  timeoutMs?: number
}) => {
  const deadline = Date.now() + (options.timeoutMs ?? 120000)
  let task = await options.stop()
  while (true) {
    if (
      !options.isCurrent() ||
      task.subjectId !== options.subjectId ||
      task.taskId !== options.taskId ||
      task.status === 'idle'
    ) {
      throw new Error('任务状态无法确认，已保留当前流程，请核对后重试退出')
    }
    options.onProgress(task)
    if (task.cleanupPending && task.status !== 'running') {
      throw new Error(task.message || '本批内容清理尚未完成，请重试作废后退出')
    }
    if (task.status !== 'running' && !task.cleanupPending) return
    if (Date.now() >= deadline) {
      throw new Error('任务仍在停止中，已保留当前流程，请稍后重试退出')
    }
    await new Promise(resolve => window.setTimeout(resolve, 2000))
    task = await options.query()
  }
}
