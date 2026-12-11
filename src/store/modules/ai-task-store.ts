import { ElMessage } from 'element-plus'
import { isHandledError } from '@/utils/request/handler/errorHandler'
import {
  extractFunctionPointsAPI,
  retryFunctionPointFailuresAPI,
  generateAiTestCaseAPI,
  generateDocSetAPI,
  stopAiTestCaseAPI
} from '@/api/projectProcess/testCases-api'
import type {
  TestCaseAiDocSetGenerateParams,
  TestCaseAiGenerateParams,
  TestCaseAiTaskProgress,
  FunctionPointRetryParams
} from '@/types/projectProcess/testCases'
import { resolveAiTaskMeta, type AiTaskMeta } from './ai-task-meta'

export type { AiTaskMeta } from './ai-task-meta'

/** 只保留本会话提交/停止响应；不查询进度，不在刷新后恢复任务。 */
export const useAiTaskStore = defineStore('aiTask', () => {
  const meta = ref<AiTaskMeta | null>(null)
  const progress = ref<TestCaseAiTaskProgress | null>(null)
  const drawerVisible = ref(false)
  const exitPending = ref(false)
  const finishSeq = ref(0)
  const submitting = ref(false)
  const stopping = ref(false)
  // running 仅为上次响应的快照，不能据此认定后台现在仍在运行。
  const statusUnconfirmed = computed(() => progress.value?.status === 'running')
  const isBusy = computed(
    () => submitting.value || stopping.value || exitPending.value
  )

  const applySnapshot = (data: TestCaseAiTaskProgress) => {
    progress.value = data
    if (data.status !== 'running' && data.status !== 'idle') {
      finishSeq.value += 1
    }
  }

  const start = async (
    params:
      | TestCaseAiGenerateParams
      | TestCaseAiDocSetGenerateParams
      | FunctionPointRetryParams,
    taskMeta: AiTaskMeta,
    kind: 'generate' | 'extract' | 'extractRetry' | 'docset' = 'generate'
  ) => {
    if (isBusy.value) throw new Error('任务请求处理中，请稍候')
    if (progress.value?.cleanupPending)
      throw new Error('上次停止清理失败，请先重试作废本批内容')
    submitting.value = true
    try {
      const { data } =
        kind === 'extractRetry'
          ? await retryFunctionPointFailuresAPI(
              params as FunctionPointRetryParams
            )
          : kind === 'extract'
            ? await extractFunctionPointsAPI(params as TestCaseAiGenerateParams)
            : kind === 'docset'
              ? await generateDocSetAPI(
                  params as TestCaseAiDocSetGenerateParams
                )
              : await generateAiTestCaseAPI(params as TestCaseAiGenerateParams)
      if (data.status === 'failed') {
        throw new Error(data.message || '任务启动失败')
      }
      const taskParams: TestCaseAiGenerateParams = {
        subjectId: params.subjectId,
        ...(data.scope === 'allFeatures'
          ? { scope: 'allFeatures' as const }
          : data.feature
            ? { feature: data.feature }
            : {}),
        ...(data.subFeature ? { subFeature: data.subFeature } : {}),
        ...(data.subsystem ? { subsystem: data.subsystem } : {}),
        ...(data.caseType ? { caseType: data.caseType } : {})
      }
      meta.value = resolveAiTaskMeta(
        data,
        params.subjectId,
        taskMeta,
        taskParams
      )
      if (kind === 'extractRetry') {
        meta.value.scopeLabel = `${taskMeta.scopeLabel} · 失败项重试`
      }
      applySnapshot(data)
      ElMessage.success(
        data.status === 'running'
          ? '任务已提交，完成情况请刷新对应列表查看'
          : '任务已处理，可刷新对应列表查看结果'
      )
    } finally {
      submitting.value = false
    }
  }

  /** 手动停止仍由服务端执行；running 响应不代表已经停止或清理完成。 */
  const stop = async () => {
    if (isBusy.value || !meta.value) return
    const subjectId = meta.value.subjectId
    stopping.value = true
    try {
      const { data } = await stopAiTestCaseAPI({ subjectId })
      applySnapshot(data)
      if (data.cleanupPending) {
        ElMessage.warning(data.message || '本批内容尚未清理完成，请重试作废')
      } else {
        ElMessage.success(
          data.status === 'running'
            ? '停止请求已发出，后台将继续完成停止及清理，请到列表核对结果'
            : data.status === 'stopped'
              ? '本批内容已作废'
              : data.status === 'idle'
                ? '当前没有可停止的任务'
                : '任务状态已更新，请到列表核对结果'
        )
      }
    } catch (error) {
      if (!isHandledError(error)) {
        ElMessage.error(error instanceof Error ? error.message : '停止请求失败')
      }
    } finally {
      stopping.value = false
    }
  }

  /** 退出只等待当前浏览器的在途操作，不探测或停止后台任务。 */
  const prepareExit = () => {
    if (exitPending.value) return false
    if (submitting.value || stopping.value) {
      ElMessage.warning('任务请求正在处理中，请稍后再退出流程')
      return false
    }
    exitPending.value = true
    return true
  }

  const clearForExit = (subjectId: string) => {
    if (!exitPending.value) return
    if (meta.value?.subjectId === subjectId) {
      meta.value = null
      progress.value = null
    }
    drawerVisible.value = false
    exitPending.value = false
  }

  return {
    meta,
    progress,
    drawerVisible,
    exitPending,
    finishSeq,
    statusUnconfirmed,
    isBusy,
    start,
    stop,
    prepareExit,
    clearForExit
  }
})
