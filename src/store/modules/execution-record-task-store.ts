import { useUserStore } from '@/store/modules/user-store'
import {
  startExecutionRecordTaskAPI,
  getCurrentExecutionRecordTaskAPI,
  getExecutionRecordTaskAPI,
  downloadExecutionRecordTaskAPI
} from '@/api/projectProcess/initialTest-api'
import { downloadFile } from '@/utils/file'
import type { ExecutionRecordExportTask } from '@/types/projectProcess/initialTest'

const errorMessage = (error: unknown, fallback: string) => {
  const value = error as { msg?: unknown; message?: unknown } | null
  const message = value?.msg ?? value?.message
  return typeof message === 'string' && message.trim() ? message : fallback
}

/** 关闭弹窗只结束观察。任务和恢复信息由服务端持有，不信任本地成功快照。 */
export const useExecutionRecordTaskStore = defineStore(
  'executionRecordTask',
  () => {
    const user = useUserStore()
    const subjectId = ref('')
    const task = ref<ExecutionRecordExportTask | null>(null)
    const known = ref(false)
    const checking = ref(false)
    const submitting = ref(false)
    const queryError = ref('')
    const downloadError = ref('')
    const downloadTriggered = ref(false)
    const downloading = ref(false)
    const active = computed(() =>
      ['queued', 'running'].includes(task.value?.status ?? '')
    )
    let epoch = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    let failures = 0
    let observing = false
    let owner = ''
    let autoDownloadId = ''
    let downloadController: AbortController | undefined

    const clearTimer = () => {
      if (timer !== undefined) clearTimeout(timer)
      timer = undefined
    }
    const detach = () => {
      downloadController?.abort()
      downloadController = undefined
      downloading.value = false
      observing = false
      epoch++
      clearTimer()
      checking.value = false
      submitting.value = false
      autoDownloadId = ''
    }
    const current = (ticket: number) =>
      ticket === epoch && observing && owner === user.name

    const prepare = () => {
      detach()
      task.value = null
      known.value = false
      queryError.value = ''
      downloadError.value = ''
    }

    const download = async () => {
      const snapshot = task.value
      const ticket = epoch
      if (
        !observing ||
        owner !== user.name ||
        downloading.value ||
        !snapshot?.downloadReady ||
        snapshot.status !== 'ready'
      )
        return
      downloading.value = true
      const controller = new AbortController()
      downloadController = controller
      downloadError.value = ''
      try {
        const response = await downloadExecutionRecordTaskAPI(
          snapshot.subjectId,
          snapshot.taskId,
          controller.signal
        )
        if (!current(ticket) || snapshot.taskId !== task.value?.taskId) return
        await downloadFile(response, snapshot.fileName)
        if (current(ticket)) downloadTriggered.value = true
      } catch (error) {
        if (current(ticket)) {
          downloadError.value = errorMessage(
            error,
            '下载失败，请重新查询状态后重试'
          )
        }
      } finally {
        if (downloadController === controller) {
          downloadController = undefined
          downloading.value = false
        }
      }
    }

    const accept = (snapshot: ExecutionRecordExportTask | null) => {
      if (snapshot && snapshot.subjectId !== subjectId.value) {
        throw new Error('任务项目不匹配，请重新查询')
      }
      task.value = snapshot
      known.value = true
      queryError.value = ''
      failures = 0
      if (snapshot?.downloadReady && snapshot.taskId === autoDownloadId) {
        autoDownloadId = ''
        void download()
      }
    }

    const poll = async () => {
      const snapshot = task.value
      if (!observing || !snapshot || !active.value) return
      const ticket = epoch
      try {
        const { data } = await getExecutionRecordTaskAPI(
          snapshot.subjectId,
          snapshot.taskId
        )
        if (!current(ticket)) return
        accept(data)
      } catch (error) {
        if (!current(ticket)) return
        failures++
        queryError.value = errorMessage(
          error,
          '状态查询失败，后台任务可能仍在执行，请重新查询'
        )
      }
      if (current(ticket) && active.value && failures < 5) {
        timer = setTimeout(() => void poll(), 2000)
      }
    }

    const observe = async (id: string) => {
      detach()
      observing = true
      owner = user.name
      if (subjectId.value !== id) task.value = null
      subjectId.value = id
      known.value = false
      downloadError.value = ''
      downloadTriggered.value = false
      if (!owner || !id) {
        queryError.value = '项目或用户信息尚未加载，请重新查询'
        return
      }
      const ticket = epoch
      checking.value = true
      try {
        const { data } = await getCurrentExecutionRecordTaskAPI(id)
        if (!current(ticket)) return
        accept(data)
        if (active.value) timer = setTimeout(() => void poll(), 2000)
      } catch (error) {
        if (current(ticket)) {
          queryError.value = errorMessage(
            error,
            '无法确认后台任务状态，请重新查询'
          )
        }
      } finally {
        if (current(ticket)) checking.value = false
      }
    }

    const start = async () => {
      if (
        !observing ||
        !owner ||
        !known.value ||
        active.value ||
        submitting.value ||
        downloading.value
      )
        return
      const ticket = epoch
      submitting.value = true
      queryError.value = ''
      downloadError.value = ''
      downloadTriggered.value = false
      try {
        const { data } = await startExecutionRecordTaskAPI(subjectId.value)
        if (!current(ticket)) return
        autoDownloadId = data.taskId
        accept(data)
        if (active.value) timer = setTimeout(() => void poll(), 2000)
      } catch (error) {
        if (!current(ticket)) return
        // 启动响应丢失不等于未创建；先恢复服务端状态，避免重复付费调用。
        known.value = false
        try {
          const { data } = await getCurrentExecutionRecordTaskAPI(
            subjectId.value
          )
          if (!current(ticket)) return
          accept(data)
          if (active.value) timer = setTimeout(() => void poll(), 2000)
          else
            queryError.value = errorMessage(error, '提交失败，请确认状态后重试')
        } catch {
          if (current(ticket))
            queryError.value =
              '提交结果尚未确认，后台任务可能已启动，请先重新查询'
        }
      } finally {
        if (current(ticket)) submitting.value = false
      }
    }

    watch(
      () => user.name,
      () => {
        detach()
        subjectId.value = ''
        task.value = null
        known.value = false
      }
    )

    return {
      subjectId,
      task,
      known,
      checking,
      submitting,
      active,
      queryError,
      downloadError,
      downloadTriggered,
      downloading,
      observe,
      prepare,
      detach,
      start,
      download
    }
  }
)
