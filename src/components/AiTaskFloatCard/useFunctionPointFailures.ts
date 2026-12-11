import { ElMessage } from 'element-plus'
import { getFunctionPointFailuresAPI } from '@/api/projectProcess/testCases-api'
import type {
  FunctionPointFailureQuery,
  FunctionPointRetryParams,
  FunctionPointTaskFailure
} from '@/types/projectProcess/testCases'
import type { AiTaskMeta } from '@/store/modules/ai-task-meta'
import { useAiTaskStore } from '@/store/modules/ai-task-store'
import { useScConfirm } from '@/hooks/useScConfirmDialog.ts'

export const useFunctionPointFailures = (options: {
  subjectId: () => string
  taskId: () => string
  taskMeta: () => AiTaskMeta | null
  onRetryStarted: () => void
}) => {
  const aiTaskStore = useAiTaskStore()
  const { scConfirm } = useScConfirm()
  const error = ref('')
  let revision = 0
  let disposed = false

  const fetchData = async (params: Record<string, unknown>) => {
    const request = ++revision
    const subjectId = options.subjectId()
    const taskId = options.taskId()
    error.value = ''
    try {
      const query: FunctionPointFailureQuery = {
        subjectId,
        taskId,
        pageNum: Number(params.pageNum ?? 1),
        pageSize: Number(params.pageSize ?? 20),
        keyword: String(params.keyword ?? ''),
        view: 'pending'
      }
      const { data } = await getFunctionPointFailuresAPI(query)
      if (
        request !== revision ||
        subjectId !== options.subjectId() ||
        taskId !== options.taskId() ||
        data?.taskId !== taskId
      ) {
        return { rows: [], total: 0 }
      }
      return { rows: data.rows ?? [], total: data.total ?? 0 }
    } catch (failure) {
      if (request === revision) {
        const reason = failure as { msg?: string; message?: string }
        error.value = reason.msg || reason.message || '失败明细加载失败，请重试'
      }
      return { rows: [], total: 0 }
    }
  }

  const retry = async (
    selectionMode: FunctionPointRetryParams['selectionMode'],
    itemRefs?: string[],
    count?: number
  ) => {
    if (disposed || aiTaskStore.isBusy || aiTaskStore.progress?.cleanupPending)
      return
    const subjectId = options.subjectId()
    const sourceTaskId = options.taskId()
    const taskMeta = options.taskMeta()
    if (!subjectId || !sourceTaskId || !taskMeta) return
    if (selectionMode === 'selected' && !itemRefs?.length) {
      ElMessage.warning('请先勾选要重试的失败项')
      return
    }
    let size = count ?? itemRefs?.length ?? 0
    if (selectionMode === 'allPending') {
      try {
        const { data } = await getFunctionPointFailuresAPI({
          subjectId,
          taskId: sourceTaskId,
          pageNum: 1,
          pageSize: 1,
          view: 'pending'
        })
        if (data?.taskId !== sourceTaskId) {
          ElMessage.warning('失败明细已更新，请刷新后重试')
          return
        }
        size = data.total ?? 0
        if (size === 0) {
          ElMessage.info('当前没有待处理失败项')
          return
        }
      } catch (failure) {
        const reason = failure as { msg?: string; message?: string }
        ElMessage.error(
          reason.msg || reason.message || '无法获取待处理失败项数量'
        )
        return
      }
    }
    try {
      await scConfirm({
        title:
          selectionMode === 'allPending'
            ? '重试全部待处理失败项'
            : '重试失败项',
        message: `将重新提取 ${size} 个测试项。提取成功会覆盖这些项当前的功能点清单及人工编辑，并使对应已有用例失效；失败项保留原清单。${selectionMode === 'allPending' ? '本操作包含所有待处理项，不受当前分页和搜索条件影响。' : ''}确认继续？`,
        confirmText: '确认重试'
      })
    } catch {
      return
    }
    if (disposed || aiTaskStore.isBusy || aiTaskStore.progress?.cleanupPending)
      return
    try {
      await aiTaskStore.start(
        {
          subjectId,
          sourceTaskId,
          selectionMode,
          ...(itemRefs ? { itemRefs } : {})
        },
        taskMeta,
        'extractRetry'
      )
      options.onRetryStarted()
    } catch (failure) {
      const reason = failure as { msg?: string; message?: string }
      ElMessage.error(reason.msg || reason.message || '失败项重试任务启动失败')
    }
  }

  const retryOne = (row: FunctionPointTaskFailure) =>
    retry('selected', [row.itemRef], 1)

  onBeforeUnmount(() => {
    disposed = true
    revision += 1
  })

  return { error, fetchData, retry, retryOne }
}
