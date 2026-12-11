import { ElMessage } from 'element-plus'
import { isHandledError } from '@/utils/request/handler/errorHandler'
import {
  extractFunctionPointsAPI,
  retryFunctionPointFailuresAPI,
  generateAiTestCaseAPI,
  generateDocSetAPI,
  getAiTestCaseProgressAPI,
  stopAiTestCaseAPI
} from '@/api/projectProcess/testCases-api'
import type {
  TestCaseAiDocSetGenerateParams,
  TestCaseAiGenerateParams,
  TestCaseAiTaskProgress,
  FunctionPointRetryParams
} from '@/types/projectProcess/testCases'
import { localStorage } from '@/utils/storage'
import { useUserStore } from '@/store/modules/user-store'
import { waitForAiTaskStop } from '@/utils/aiTaskExit'
import {
  resolveAiTaskMeta,
  type AiTaskLabelSnapshot,
  type AiTaskMeta
} from './ai-task-meta'

// 任务元信息解析与类型在 ai-task-meta.ts（纯函数，便于契约测试）；旧引用路径继续可用。
export type { AiTaskMeta } from './ai-task-meta'

/** 轮询间隔（毫秒） */
const POLL_INTERVAL = 2000

/** 进度查询连续失败上限（约 10 秒），超过即停止轮询并提示 */
const MAX_POLL_FAILURES = 5

/** 任务卡范围登记：发起/轮询保住真实范围时按 taskId 记一份，恢复兜底避免「项目+长ID」丑标签（2026-11-18 反馈2） */
type TaskLabelEntry = AiTaskLabelSnapshot & {
  subjectId: string
  at: number
}
const TASK_LABEL_KEY = 'aiTaskLabels'
const TASK_LABEL_LIMIT = 30
const readTaskLabels = (): Record<string, TaskLabelEntry> =>
  localStorage.get<Record<string, TaskLabelEntry>>(TASK_LABEL_KEY) ?? {}
const rememberTaskLabel = (meta: AiTaskMeta) => {
  if (!meta.taskId) return
  const labels = readTaskLabels()
  labels[meta.taskId] = {
    subjectId: meta.subjectId,
    scopeLabel: meta.scopeLabel,
    fileName: meta.fileName,
    at: Date.now()
  }
  const recent = Object.entries(labels)
    .sort((a, b) => b[1].at - a[1].at)
    .slice(0, TASK_LABEL_LIMIT)
  localStorage.set(TASK_LABEL_KEY, Object.fromEntries(recent))
}
const readTaskLabel = (
  taskId: string,
  subjectId: string
): TaskLabelEntry | null => {
  const entry = readTaskLabels()[taskId]
  // 同项目才可信：不能把别的项目的任务标签套到当前快照上
  return entry && entry.subjectId === subjectId ? entry : null
}

/** 快照恢复用范围标签：解析函数只收纯数据，读取 localStorage 留在 store。 */
const snapshotLabelOf = (
  data: TestCaseAiTaskProgress,
  subjectId: string
): AiTaskLabelSnapshot | null =>
  data.taskId ? readTaskLabel(data.taskId, subjectId) : null

/** 终态已知晓登记：同用户+项目+taskId 的完成任务，关闭后切页/刷新不再弹出（2026-11-18 反馈2）；
 *  无 taskId 的旧快照不登记，避免把无 ID 任务永久去重 */
const TASK_ACKED_KEY = 'aiTaskAcked'
const TASK_ACKED_LIMIT = 50
const ackedKeyOf = (subjectId: string, taskId?: string) =>
  taskId ? `${useUserStore().username}::${subjectId}::${taskId}` : ''
const isAckedTask = (subjectId: string, taskId?: string) => {
  const key = ackedKeyOf(subjectId, taskId)
  return (
    !!key && !!localStorage.get<Record<string, number>>(TASK_ACKED_KEY)?.[key]
  )
}
const markTaskAcked = (subjectId: string, taskId?: string) => {
  const key = ackedKeyOf(subjectId, taskId)
  if (!key) return
  const acked = localStorage.get<Record<string, number>>(TASK_ACKED_KEY) ?? {}
  acked[key] = Date.now()
  const recent = Object.entries(acked)
    .sort((a, b) => b[1] - a[1])
    .slice(0, TASK_ACKED_LIMIT)
  localStorage.set(TASK_ACKED_KEY, Object.fromEntries(recent))
}

/**
 * AI 测试用例生成任务（全局单任务）：
 * 轮询脱离页面生命周期，流程内切换菜单不中断；进度由顶部任务抽屉展示。
 */
export const useAiTaskStore = defineStore(
  'aiTask',
  () => {
    const meta = ref<AiTaskMeta | null>(null)
    const progress = ref<TestCaseAiTaskProgress | null>(null)
    /** 收起抽屉仅影响展示，不清理任务。 */
    const drawerVisible = ref(false)
    const exitPending = ref(false)
    /** 任务结束计数：页面 watch 它刷新列表 */
    const finishSeq = ref(0)
    /** 进度查询连续失败（后端重启/断网），任务可能仍在后台执行 */
    const lostConnection = ref(false)
    const allFeaturesExtracted = ref<Record<string, boolean>>({})
    const syncExtractionState = (
      subjectId: string,
      data: TestCaseAiTaskProgress
    ) => {
      allFeaturesExtracted.value[subjectId] = data.allFeaturesExtracted === true
    }

    let pollTimer: number | undefined
    let pollFailures = 0
    let lifecycle = 0
    const submitting = ref(false)
    const stopping = ref(false)

    const isRunning = computed(() => progress.value?.status === 'running')
    const isBusy = computed(
      () =>
        submitting.value ||
        stopping.value ||
        exitPending.value ||
        isRunning.value
    )

    const percent = computed(() => {
      const total = progress.value?.total ?? 0
      if (!total) return isRunning.value ? 0 : 100
      return Math.min(
        100,
        Math.round(((progress.value?.processed ?? 0) / total) * 100)
      )
    })

    const stopPolling = () => {
      if (pollTimer !== undefined) {
        window.clearTimeout(pollTimer)
        pollTimer = undefined
      }
    }

    const markFinished = () => {
      stopPolling()
      finishSeq.value += 1
    }

    // setTimeout 链式轮询：上一次请求结束后才排下一次，避免慢请求叠加
    const poll = async () => {
      if (!meta.value) return
      const request = lifecycle
      const subjectId = meta.value.subjectId
      try {
        const { data } = await getAiTestCaseProgressAPI(subjectId)
        if (request !== lifecycle || subjectId !== meta.value?.subjectId) return
        syncExtractionState(subjectId, data)
        pollFailures = 0
        lostConnection.value = false
        if (data.status === 'idle') {
          // 后端重启后内存任务丢失：已处理项均已落库，按结束处理
          progress.value = {
            ...(progress.value ?? { status: 'failed' }),
            status: 'failed',
            message:
              '任务记录已丢失（服务可能重启过），已生成的内容不受影响，可重新执行补齐'
          }
          lostConnection.value = true
          markFinished()
          return
        }
        meta.value = resolveAiTaskMeta(
          data,
          subjectId,
          meta.value,
          undefined,
          snapshotLabelOf(data, subjectId)
        )
        rememberTaskLabel(meta.value)
        progress.value = data
        if (data.status === 'running') {
          pollTimer = window.setTimeout(poll, POLL_INTERVAL)
          return
        }
        markFinished()
      } catch {
        if (request !== lifecycle || subjectId !== meta.value?.subjectId) return
        pollFailures += 1
        if (pollFailures >= MAX_POLL_FAILURES) {
          lostConnection.value = true
          stopPolling()
          return
        }
        pollTimer = window.setTimeout(poll, POLL_INTERVAL)
      }
    }

    const startPolling = () => {
      stopPolling()
      pollFailures = 0
      pollTimer = window.setTimeout(poll, POLL_INTERVAL)
    }

    /**
     * 提交任务（kind：generate 用例生成 / extract 功能点提取 / docset 用户文档集步骤生成）；提交失败抛出，由调用方提示
     */
    const start = async (
      params:
        | TestCaseAiGenerateParams
        | TestCaseAiDocSetGenerateParams
        | FunctionPointRetryParams,
      taskMeta: AiTaskMeta,
      kind: 'generate' | 'extract' | 'extractRetry' | 'docset' = 'generate'
    ) => {
      if (submitting.value || stopping.value || exitPending.value)
        throw new Error('任务请求处理中，请稍候')
      if (progress.value?.cleanupPending)
        throw new Error('上次停止清理失败，请先重试作废本批内容')
      if (isRunning.value) {
        throw new Error(
          kind === 'extract' || kind === 'extractRetry'
            ? '已有 AI 任务进行中，请等待完成'
            : '已有 AI 生成任务进行中，请等待完成'
        )
      }
      const request = ++lifecycle
      submitting.value = true
      stopPolling()
      try {
        const { data } =
          kind === 'extractRetry'
            ? await retryFunctionPointFailuresAPI(
                params as FunctionPointRetryParams
              )
            : kind === 'extract'
              ? await extractFunctionPointsAPI(
                  params as TestCaseAiGenerateParams
                )
              : kind === 'docset'
                ? await generateDocSetAPI(
                    params as TestCaseAiDocSetGenerateParams
                  )
                : await generateAiTestCaseAPI(
                    params as TestCaseAiGenerateParams
                  )
        if (request !== lifecycle) return
        syncExtractionState(params.subjectId, data)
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
          taskParams,
          snapshotLabelOf(data, params.subjectId)
        )
        if (kind === 'extractRetry') {
          meta.value.scopeLabel = `${taskMeta.scopeLabel} · 失败项重试`
        }
        rememberTaskLabel(meta.value)
        progress.value = data
        lostConnection.value = false
        ElMessage.success('任务已提交，可在顶部「AI任务」查看进度')
        if (data.status === 'running') {
          startPolling()
        } else {
          markFinished()
        }
      } finally {
        submitting.value = false
      }
    }

    /**
     * 恢复轮询：页面进入或刷新后调用。
     * 传 subjectId 时以后端为准探测该项目是否有进行中的任务（可接上别处发起的任务）。
     * 后端无进行中任务时，清理本会话残留的 running 快照（轮询失联/后端重启遗留），
     * 避免 isRunning 永久卡真导致生成/提取按钮一直禁用。
     */
    const resume = async (subjectId?: string, fallbackMeta?: AiTaskMeta) => {
      if (submitting.value || stopping.value || exitPending.value) return
      const targetId = subjectId ?? meta.value?.subjectId
      if (!targetId) return
      if (
        (pollTimer !== undefined ||
          isRunning.value ||
          progress.value?.cleanupPending) &&
        meta.value?.subjectId !== targetId
      ) {
        // 另一个项目仍在轮询时，只读取目标项目的提取资格，不替换活动任务。
        try {
          const { data } = await getAiTestCaseProgressAPI(targetId)
          syncExtractionState(targetId, data)
        } catch {
          /* 状态未确认前保持第三步禁用 */
        }
        return
      }
      if (pollTimer !== undefined) return
      const request = ++lifecycle
      try {
        const { data } = await getAiTestCaseProgressAPI(targetId)
        if (request !== lifecycle) return
        syncExtractionState(targetId, data)
        if (data.status === 'idle') {
          if (progress.value?.status === 'running') {
            stopPolling()
            progress.value = null
            lostConnection.value = false
          }
          return
        }
        // 终态且已知晓（点过「知道了」/关闭）：不再重建任务与弹卡，防止切页/刷新复活（2026-11-18 反馈2）
        if (
          !data.cleanupPending &&
          data.status !== 'running' &&
          isAckedTask(targetId, data.taskId)
        )
          return
        meta.value = resolveAiTaskMeta(
          data,
          targetId,
          meta.value ?? fallbackMeta,
          undefined,
          snapshotLabelOf(data, targetId)
        )
        progress.value = data
        lostConnection.value = false
        if (data.status === 'running') startPolling()
      } catch {
        // 探测失败不打扰用户
      }
    }

    /** 失联后手动重试 */
    const retry = () => {
      if (submitting.value || stopping.value || exitPending.value) return
      lifecycle += 1
      lostConnection.value = false
      startPolling()
    }

    // 下载由任务抽屉经弹窗选择版本/内容后走 useTestCaseDownload。

    /**
     * 停止进行中的任务（2026-11-13）：剩余项跳过、本批已生成记录作废；
     * 终态由轮询拿到 stopped，页面经 finishSeq 自动恢复按钮
     */
    const stop = async () => {
      if (submitting.value || stopping.value || exitPending.value) return
      if ((!isRunning.value && !progress.value?.cleanupPending) || !meta.value)
        return
      const subjectId = meta.value.subjectId
      const request = ++lifecycle
      stopping.value = true
      stopPolling()
      try {
        const { data } = await stopAiTestCaseAPI({ subjectId })
        if (request !== lifecycle || subjectId !== meta.value?.subjectId) return
        progress.value = data
        ElMessage.success(
          data.status === 'stopped'
            ? '本批内容已作废'
            : '停止请求已发出，等待进行中的项结束后生效'
        )
        if (data.status === 'running') startPolling()
        else markFinished()
      } catch (error) {
        if (!isHandledError(error)) {
          ElMessage.error(
            error instanceof Error ? error.message : '停止请求失败'
          )
        }
        if (request === lifecycle) startPolling()
      } finally {
        stopping.value = false
      }
    }

    /** 退出前锁住新提交和恢复；取消或失败都保留流程与任务。 */
    const prepareExit = async (
      subjectId: string,
      confirmStop: () => Promise<void>
    ) => {
      if (exitPending.value) return false
      if (submitting.value || stopping.value) {
        ElMessage.warning('任务请求正在处理中，请稍后再退出流程')
        return false
      }
      exitPending.value = true
      const request = ++lifecycle
      stopPolling()
      let ready = false
      const current = () => request === lifecycle
      const apply = (data: TestCaseAiTaskProgress) => {
        meta.value = resolveAiTaskMeta(
          data,
          subjectId,
          meta.value ?? undefined,
          undefined,
          snapshotLabelOf(data, subjectId)
        )
        rememberTaskLabel(meta.value)
        syncExtractionState(subjectId, data)
        progress.value = data
        lostConnection.value = false
      }
      try {
        const wasActive =
          meta.value?.subjectId === subjectId &&
          (isRunning.value ||
            !!progress.value?.cleanupPending ||
            lostConnection.value)
        const { data } = await getAiTestCaseProgressAPI(subjectId)
        if (!current()) return false
        if (data.status === 'idle') {
          if (wasActive)
            throw new Error(
              '任务记录已丢失，无法确认本批内容已清理，请核对后再退出'
            )
          ready = true
          return true
        }
        if (data.subjectId !== subjectId || !data.taskId)
          throw new Error('任务归属无法确认，请刷新任务状态后再退出')
        apply(data)
        if (data.status === 'running' || data.cleanupPending) {
          try {
            await confirmStop()
          } catch {
            return false
          }
          await waitForAiTaskStop({
            subjectId,
            taskId: data.taskId,
            stop: async () => (await stopAiTestCaseAPI({ subjectId })).data,
            query: async () => (await getAiTestCaseProgressAPI(subjectId)).data,
            onProgress: apply,
            isCurrent: current
          })
          markFinished()
        }
        ready = true
        return true
      } catch (error) {
        if (!isHandledError(error))
          ElMessage.error(
            error instanceof Error
              ? error.message
              : '无法确认任务已停止，请稍后重试退出'
          )
        return false
      } finally {
        if (!ready) {
          exitPending.value = false
          if (isRunning.value && !lostConnection.value) startPolling()
        }
      }
    }

    /** 只在退出已获准后调用，登记终态防止再次进入时复活旧任务。 */
    const clearForExit = (subjectId: string) => {
      if (!exitPending.value) return
      if (meta.value?.subjectId === subjectId) {
        if (
          progress.value &&
          !lostConnection.value &&
          !isRunning.value &&
          !progress.value.cleanupPending
        )
          markTaskAcked(subjectId, meta.value.taskId)
        lifecycle += 1
        stopPolling()
        meta.value = null
        progress.value = null
        lostConnection.value = false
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
      lostConnection,
      allFeaturesExtracted,
      isRunning,
      isBusy,
      percent,
      start,
      resume,
      retry,
      stop,
      prepareExit,
      clearForExit
    }
  },
  {
    // 仅持久化元信息：刷新后由卡片据此向后端探测并恢复轮询
    persist: { storage: sessionStorage, pick: ['meta'] }
  }
)
