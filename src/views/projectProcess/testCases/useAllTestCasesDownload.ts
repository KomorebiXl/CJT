import { ElMessage } from 'element-plus'
import { useTestCaseDownload } from '@/hooks/useTestCaseDownload'
import { runTestCaseScopeDownload } from '@/utils/testCaseDownload'
import { PROCESS_PROJECT_ID_KEY } from '@/constant/globalVariables'
import { sessionStorage } from '@/utils/storage'
import { getProcessProjectDetail } from '@/utils/processProject'
import type { TestCaseDownloadOptions } from '@/types/projectProcess/testCases'

const currentProjectId = () =>
  sessionStorage.get<string>(PROCESS_PROJECT_ID_KEY)

/**
 * 两个「全部」入口（指引页第三步、功能性外层「全部特性」选项）共用：
 * 范围固定 allFeatures；busy 锁覆盖确认到下载结束；
 * 点击即绑定项目，预取与下载期间不重读全局项目（切换时静默放弃并保留快照）。
 */
export const useAllTestCasesDownload = () => {
  const route = useRoute()
  const { downloadError, clearDownloadError, download } = useTestCaseDownload()
  const downloadingAll = ref(false)
  let disposed = false
  onScopeDispose(() => {
    disposed = true
  })
  watch(
    () => route.query.projectId,
    () => {
      clearDownloadError()
    }
  )

  const handleDownloadAllTestCases = (options: TestCaseDownloadOptions) => {
    const subjectId = currentProjectId()
    return runTestCaseScopeDownload({
      isBusy: () => downloadingAll.value,
      setBusy: value => {
        downloadingAll.value = value
      },
      getProjectId: () => currentProjectId(),
      getScopeFields: () => ({ scope: 'allFeatures' as const }),
      fetchProject: () =>
        subjectId ? getProcessProjectDetail() : Promise.resolve(null),
      isDisposed: () => disposed,
      buildFileName: detail => `测试用例-九特性-${detail.code}.docx`,
      runDownload: context => download(context, options),
      reportProjectError: () => {
        const message = '未获取到点击时的项目信息，请重新进入项目后下载'
        downloadError.value = message
        ElMessage.error(message)
      }
    })
  }
  return { downloadingAll, downloadError, handleDownloadAllTestCases }
}
