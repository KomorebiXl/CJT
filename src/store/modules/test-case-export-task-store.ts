import { useUserStore } from '@/store/modules/user-store'
import {
  startTestCaseExportAPI,
  currentTestCaseExportAPI,
  getTestCaseExportAPI,
  downloadTestCaseExportAPI,
  isTestCaseExportRejected
} from '@/api/projectProcess/testCaseExport-api'
import { downloadFile, getFileName } from '@/utils/file'
import { sessionStorage } from '@/utils/storage'
import {
  normalizeTestCaseExportRequest,
  testCaseExportScopeKey,
  verifyTestCaseExportSnapshot,
  cleanTestCaseExportDisplay
} from '@/utils/testCaseExportTask'
import { resolveTestCaseDownloadErrorMessage } from '@/utils/testCaseDownload'
import type {
  TestCaseExportEntry,
  TestCaseExportRequest,
  TestCaseExportTask,
  TestCaseDownloadResult,
  TestCaseExportDisplay
} from '@/types/projectProcess/testCases'

export const useTestCaseExportTaskStore = defineStore(
  'testCaseExportTasks',
  () => {
    const user = useUserStore()
    const entries = ref<TestCaseExportEntry[]>([])
    const visible = ref(false)
    const identity = () =>
      user.name && user.token ? `${user.name}:${user.token}` : ''
    let owner = ''
    let epoch = 0
    const timers = new Map<string, ReturnType<typeof setTimeout>>()
    const querying = new Set<string>()
    const failures = new Map<string, number>()
    const controllers = new Map<string, AbortController>()
    const auto = new Map<string, () => boolean>()
    const pendingAuto = new Map<string, () => boolean>()
    const storageKey = () =>
      `test-case-exports:${encodeURIComponent(user.name)}`
    const valid = (ticket: number) =>
      ticket === epoch && !!owner && owner === identity()
    const owns = (entry: TestCaseExportEntry) => entries.value.includes(entry)
    const active = (entry: TestCaseExportEntry) =>
      ['queued', 'running'].includes(entry.task?.status ?? '')
    const stopTimer = (key: string) => {
      clearTimeout(timers.get(key))
      timers.delete(key)
    }
    const persist = () => {
      if (!owner || owner !== identity()) return
      sessionStorage.set(
        storageKey(),
        entries.value.map(entry => ({
          request: entry.request,
          label: entry.label,
          display: cleanTestCaseExportDisplay(entry.display),
          taskId: entry.submissionPending ? undefined : entry.task?.taskId,
          submissionPending: entry.submissionPending,
          previousTaskId: entry.previousTaskId
        }))
      )
    }
    const register = (
      input: TestCaseExportRequest,
      label: string,
      display?: TestCaseExportDisplay
    ) => {
      if (!owner || owner !== identity())
        throw new Error('用户信息尚未加载，请登录后重试')
      const request = normalizeTestCaseExportRequest(input)
      const key = testCaseExportScopeKey(request)
      let entry = entries.value.find(item => item.key === key)
      if (!entry) {
        entry = reactive<TestCaseExportEntry>({
          key,
          request,
          label,
          task: null,
          known: false,
          checking: false,
          submitting: false,
          downloading: false,
          queryError: '',
          downloadError: '',
          downloadTriggered: false,
          submissionPending: false
        })
        entries.value.push(entry)
      }
      entry.display = {
        ...entry.display,
        ...cleanTestCaseExportDisplay(display)
      }
      return entry
    }
    const download = async (
      entry: TestCaseExportEntry,
      isCurrent?: () => boolean
    ) => {
      const task = entry.task
      const ticket = epoch
      if (
        !valid(ticket) ||
        !owns(entry) ||
        entry.submissionPending ||
        !task?.downloadReady ||
        task.status !== 'ready' ||
        controllers.has(task.taskId) ||
        (isCurrent && !isCurrent())
      )
        return
      auto.delete(task.taskId)
      const controller = new AbortController()
      controllers.set(task.taskId, controller)
      entry.downloading = true
      entry.downloadError = ''
      try {
        const response = await downloadTestCaseExportAPI(
          task.subjectId,
          task.taskId,
          task.exportMode,
          controller.signal
        )
        if (
          !valid(ticket) ||
          !owns(entry) ||
          controller.signal.aborted ||
          entry.task?.taskId !== task.taskId ||
          (isCurrent && !isCurrent())
        )
          return
        const extension = task.exportMode === 'bundle' ? '.zip' : '.docx'
        const name =
          getFileName(response.headers?.['content-disposition']) ||
          task.fileName
        if (!name.toLowerCase().endsWith(extension))
          throw new Error('文件扩展名与所选模式不符')
        await downloadFile(response, name)
        if (valid(ticket)) entry.downloadTriggered = true
      } catch (error) {
        const message = await resolveTestCaseDownloadErrorMessage(error)
        if (valid(ticket)) entry.downloadError = message
      } finally {
        if (controllers.get(task.taskId) === controller) {
          controllers.delete(task.taskId)
          entry.downloading = false
        }
      }
    }
    const accept = (
      entry: TestCaseExportEntry,
      task: TestCaseExportTask | null,
      taskId?: string
    ) => {
      if (task) verifyTestCaseExportSnapshot(task, entry.request, taskId)
      entry.task = task
      entry.submissionPending = false
      entry.known = true
      entry.queryError = ''
      failures.delete(entry.key)
      persist()
      if (
        task?.status === 'ready' &&
        task.downloadReady &&
        auto.has(task.taskId)
      ) {
        const isCurrent = auto.get(task.taskId)!
        auto.delete(task.taskId)
        if (isCurrent()) void download(entry, isCurrent)
      }
    }
    const schedule = (entry: TestCaseExportEntry) => {
      stopTimer(entry.key)
      if (active(entry) && (failures.get(entry.key) || 0) < 5)
        timers.set(
          entry.key,
          setTimeout(() => void query(entry), 2000)
        )
    }
    const query = async (
      entry: TestCaseExportEntry,
      taskId: string | null | undefined = entry.submissionPending
        ? null
        : entry.task?.taskId,
      recoverIntent?: () => boolean
    ) => {
      const ticket = epoch
      if (!valid(ticket) || !owns(entry) || querying.has(entry.key)) return
      stopTimer(entry.key)
      querying.add(entry.key)
      entry.checking = true
      try {
        const { data } = taskId
          ? await getTestCaseExportAPI(entry.request.subjectId, taskId)
          : await currentTestCaseExportAPI(entry.request)
        if (!valid(ticket)) return
        if (
          entry.submissionPending &&
          (!data || data.taskId === entry.previousTaskId)
        )
          throw new Error('新提交仍待确认，请恢复查询当前范围任务')
        const intent = recoverIntent || pendingAuto.get(entry.key)
        if (data && intent) {
          verifyTestCaseExportSnapshot(data, entry.request, taskId || undefined)
          auto.set(data.taskId, intent)
        }
        accept(entry, data, taskId || undefined)
        pendingAuto.delete(entry.key)
      } catch (error) {
        const message = await resolveTestCaseDownloadErrorMessage(
          error,
          '状态暂不可确认，后台任务可能仍在生成，请恢复查询'
        )
        if (!valid(ticket)) return
        failures.set(entry.key, (failures.get(entry.key) || 0) + 1)
        entry.queryError = message
      } finally {
        if (valid(ticket)) {
          querying.delete(entry.key)
          entry.checking = false
          schedule(entry)
        }
      }
    }
    const start = async (
      entry: TestCaseExportEntry,
      isCurrent: () => boolean = () => false
    ): Promise<TestCaseDownloadResult> => {
      const ticket = epoch
      if (
        !valid(ticket) ||
        !owns(entry) ||
        !entry.known ||
        entry.submissionPending ||
        entry.submitting ||
        entry.checking ||
        entry.downloading
      )
        return { kind: 'not-started' }
      if (active(entry)) {
        auto.set(entry.task!.taskId, isCurrent)
        return { kind: 'task-accepted', taskId: entry.task!.taskId }
      }
      entry.submitting = true
      entry.previousTaskId = entry.task?.taskId
      entry.submissionPending = true
      persist()
      entry.downloadTriggered = false
      entry.downloadError = ''
      stopTimer(entry.key)
      try {
        const { data } = await startTestCaseExportAPI(entry.request)
        if (!valid(ticket)) return { kind: 'not-started' }
        verifyTestCaseExportSnapshot(data, entry.request)
        auto.set(data.taskId, isCurrent)
        accept(entry, data)
        schedule(entry)
        return { kind: 'task-accepted', taskId: data.taskId }
      } catch (error) {
        // Never repeat POST after a lost response. Only current can establish what was accepted.
        if (!valid(ticket)) return { kind: 'not-started' }
        if (isTestCaseExportRejected(error)) {
          const message = await resolveTestCaseDownloadErrorMessage(
            error,
            '任务未受理，请稍后重试'
          )
          if (!valid(ticket) || !owns(entry)) return { kind: 'not-started' }
          entry.submissionPending = false
          entry.known = true
          entry.queryError = message
          pendingAuto.delete(entry.key)
          persist()
          return { kind: 'not-started' }
        }
        entry.known = false
        entry.submissionPending = true
        pendingAuto.set(entry.key, isCurrent)
        persist()
        await query(entry, null, isCurrent)
        if (
          valid(ticket) &&
          entry.known &&
          entry.task &&
          ['queued', 'running', 'ready'].includes(entry.task.status)
        )
          return { kind: 'task-accepted', taskId: entry.task.taskId }
        if (valid(ticket))
          entry.queryError =
            '提交结果尚未确认，请先恢复查询；不会自动重新调用 AI'
        return { kind: 'not-started' }
      } finally {
        if (valid(ticket)) entry.submitting = false
      }
    }
    const submit = async (
      request: TestCaseExportRequest,
      label: string,
      isCurrent: () => boolean,
      display?: TestCaseExportDisplay
    ): Promise<TestCaseDownloadResult> => {
      const ticket = epoch
      const entry = register(request, label, display)
      visible.value = true
      if (entry.submitting || entry.checking) return { kind: 'not-started' }
      // Always verify an existing task before offering old files or accepting another intent.
      await query(entry)
      if (!valid(ticket) || !isCurrent() || !entry.known || entry.queryError)
        return { kind: 'not-started' }
      if (entry.task?.status === 'ready') return { kind: 'not-started' }
      return start(entry, isCurrent)
    }
    const reset = () => {
      epoch++
      timers.forEach(clearTimeout)
      timers.clear()
      controllers.forEach(controller => controller.abort())
      controllers.clear()
      querying.clear()
      failures.clear()
      auto.clear()
      pendingAuto.clear()
      entries.value = []
      visible.value = false
      owner = identity()
    }
    const restore = async () => {
      if (!owner) return
      const raw: unknown = sessionStorage.get(storageKey())
      if (!Array.isArray(raw)) return
      for (const item of raw.slice(0, 30)) {
        try {
          if (
            !item ||
            typeof item !== 'object' ||
            typeof item.label !== 'string'
          )
            continue
          const entry = register(item.request, item.label, item.display)
          entry.submissionPending = item.submissionPending === true
          entry.previousTaskId =
            typeof item.previousTaskId === 'string'
              ? item.previousTaskId
              : undefined
          const id =
            typeof item.taskId === 'string' &&
            /^[a-f0-9]{32}$/.test(item.taskId)
              ? item.taskId
              : undefined
          void query(entry, entry.submissionPending ? null : id)
        } catch {
          /* Ignore corrupt UI hints; server authority is always queried. */
        }
      }
    }
    watch(
      () => [user.name, user.token],
      () => {
        reset()
        void restore()
      },
      { immediate: true, flush: 'sync' }
    )
    return { entries, visible, submit, start, query, download, restore }
  }
)
