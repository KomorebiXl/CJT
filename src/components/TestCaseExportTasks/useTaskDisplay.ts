import { useUserStore } from '@/store/modules/user-store'
import { getProjectManagementDetailAPI } from '@/api/projectManagement-api'
import { getDictLabel, getDictOptionsMap } from '@/utils/dict'
import { cleanTestCaseExportDisplay } from '@/utils/testCaseExportTask'
import { exportScopeLabel } from './taskDisplay'
import type {
  TestCaseExportEntry,
  TestCaseExportDisplay
} from '@/types/projectProcess/testCases'

/** Optional enrichment uses the task project, and never delays a task operation. */
export const useTaskDisplay = (entries: () => TestCaseExportEntry[]) => {
  const user = useUserStore()
  const projects = reactive<Record<string, TestCaseExportDisplay>>({})
  const pending = new Map<string, Promise<void>>()
  const attempted = new Set<string>()
  let epoch = 0
  let disposed = false
  const identity = () =>
    user.name && user.token ? `${user.name}:${user.token}` : ''
  const load = (entry: TestCaseExportEntry) => {
    const id = entry.request.subjectId
    if (
      !identity() ||
      attempted.has(id) ||
      pending.has(id) ||
      (entry.display?.projectName && entry.display?.projectCode)
    )
      return
    const ticket = epoch,
      owner = identity()
    attempted.add(id)
    const promise = getProjectManagementDetailAPI(id, {
      needSubjectId: false,
      silentError: true
    })
      .then(({ data }) => {
        if (
          disposed ||
          epoch !== ticket ||
          owner !== identity() ||
          !entries().includes(entry) ||
          !data ||
          String(data.id) !== id
        )
          return
        projects[id] = cleanTestCaseExportDisplay({
          projectName: data.name,
          projectCode: data.code
        })
      })
      .catch(() => {
        /* Display-only failure; preserve status and actions. */
      })
      .finally(() => {
        if (epoch === ticket) pending.delete(id)
      })
    pending.set(id, promise)
  }
  watch(
    () => [user.name, user.token],
    () => {
      epoch++
      Object.keys(projects).forEach(key => delete projects[key])
      attempted.clear()
      pending.clear()
    },
    { flush: 'sync' }
  )
  watch(
    () =>
      entries().map(entry => [
        entry,
        entry.display?.projectName,
        entry.display?.projectCode
      ]),
    () => entries().forEach(load),
    { immediate: true }
  )
  void getDictOptionsMap(['parent_property', 'sub_property']).catch(() => {})
  onScopeDispose(() => {
    disposed = true
    epoch++
    pending.clear()
  })
  const display = (entry: TestCaseExportEntry) => ({
    projectName:
      entry.display?.projectName ||
      projects[entry.request.subjectId]?.projectName ||
      '项目名称暂不可用',
    projectCode:
      entry.display?.projectCode ||
      projects[entry.request.subjectId]?.projectCode ||
      '项目编号暂不可用',
    scopeLabel:
      entry.display?.scopeLabel || exportScopeLabel(entry.request, getDictLabel)
  })
  return { display }
}
