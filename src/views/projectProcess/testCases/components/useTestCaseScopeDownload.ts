import { ElMessage } from 'element-plus'
import { useTestCaseDownload } from '@/hooks/useTestCaseDownload'
import { runTestCaseScopeDownload } from '@/utils/testCaseDownload'
import { getProcessProjectDetail } from '@/utils/processProject'
import { PROCESS_PROJECT_ID_KEY } from '@/constant/globalVariables'
import { sessionStorage } from '@/utils/storage'
import type { AiTaskMeta } from '@/store/modules/ai-task-store'
import type { TestCaseDownloadOptions } from '@/types/projectProcess/testCases'

/** 特性/子系统页的下载范围字段（版本与内容选择归下载弹窗） */
type TestCaseScopeParams = {
  feature: string
  subFeature?: string
  subsystem?: string
}

/**
 * TestCaseSplitView 下载编排（普通特性/子特性/子系统与文档集、性能入口共用）：
 * busy 锁覆盖确认到下载结束（预取期间同样拒绝重复确认）；
 * 范围只在确认时快照，预取与下载期间不重读全局状态。
 */
export const useTestCaseScopeDownload = (options: {
  scopeParams: () => TestCaseScopeParams
  scopeName: () => string
  displayScopeName?: () => string
}) => {
  const dialogVisible = ref(false)
  const downloading = ref(false)
  const { clearDownloadError, download } = useTestCaseDownload()
  let disposed = false
  onScopeDispose(() => {
    disposed = true
  })

  /** 右下角任务卡片元信息（scopeName 传空 = 来源不明恢复，范围按本页特性维度） */
  const makeTaskMeta = (
    project: { id: number | string; code: string; name: string },
    scope?: string
  ): AiTaskMeta => ({
    subjectId: String(project.id),
    scopeLabel: `${project.name} · ${scope ?? '全部子系统'}`,
    downloadParams: {
      subjectId: String(project.id),
      ...options.scopeParams()
    },
    fileName: scope
      ? `测试用例-${project.code}-${scope}.docx`
      : `测试用例-${project.code}.docx`
  })

  const openDownload = () => {
    clearDownloadError()
    dialogVisible.value = true
  }

  /** 弹窗确认后下载：先快照范围再预取项目，异步期间项目/范围变化则静默放弃。 */
  const confirmDownload = (selection: TestCaseDownloadOptions) =>
    runTestCaseScopeDownload({
      isBusy: () => downloading.value,
      setBusy: value => {
        downloading.value = value
      },
      getProjectId: () => sessionStorage.get<string>(PROCESS_PROJECT_ID_KEY),
      getScopeFields: () => ({ ...options.scopeParams() }),
      getScopeLabel: () => options.displayScopeName?.() ?? options.scopeName(),
      fetchProject: () => getProcessProjectDetail(),
      isDisposed: () => disposed,
      buildFileName: detail =>
        `测试用例-${detail.code}-${options.scopeName()}.docx`,
      runDownload: context => download(context, selection),
      reportProjectError: () => ElMessage.error('未获取到点击时的项目信息')
    })

  return {
    dialogVisible,
    downloading,
    makeTaskMeta,
    openDownload,
    confirmDownload
  }
}
