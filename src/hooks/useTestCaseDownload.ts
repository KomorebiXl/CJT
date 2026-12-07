import { ElMessage } from 'element-plus'
import { downloadAiTestCaseAPI } from '@/api/projectProcess/testCases-api'
import { downloadFile } from '@/utils/file'
import { isHandledError } from '@/utils/request/handler/errorHandler'
import { useTestCaseExportTaskStore } from '@/store/modules/test-case-export-task-store'
import {
  buildTestCaseDownloadParams,
  getTestCaseDownloadFileName,
  resolveTestCaseDownloadErrorMessage
} from '@/utils/testCaseDownload'
import type {
  TestCaseDownloadContext,
  TestCaseDownloadOptions,
  TestCaseDownloadResult
} from '@/types/projectProcess/testCases'

/** 页面与任务浮卡共用；项目及范围只取调用方快照，不读取全局项目。 */
export const useTestCaseDownload = () => {
  const downloading = ref(false)
  const downloadError = ref('')
  const tasks = useTestCaseExportTaskStore()
  let revision = 0

  // 旧版直接请求保留快照；compact 任务只在入口仍有效时自动领取。
  onScopeDispose(() => {
    revision += 1
  })
  const clearDownloadError = () => {
    revision += 1
    downloadError.value = ''
  }

  const download = async (
    context: TestCaseDownloadContext,
    options: TestCaseDownloadOptions
  ): Promise<TestCaseDownloadResult> => {
    if (downloading.value) return { kind: 'not-started' }
    downloading.value = true
    downloadError.value = ''
    const capturedRevision = revision
    try {
      const params = buildTestCaseDownloadParams(context.scope, options)
      const fileName = getTestCaseDownloadFileName(context.fileName, options)
      if (options.caseType === 'compact') {
        const result = await tasks.submit(
          {
            ...params,
            caseType: 'compact',
            exportMode: params.exportMode || 'content'
          },
          context.fileName,
          () =>
            revision === capturedRevision && (context.isCurrent?.() ?? true),
          context.display
        )
        if (result.kind === 'task-accepted')
          ElMessage.success('已提交后台生成，可在用例导出任务中查看进度')
        return result
      }
      const response = await downloadAiTestCaseAPI(params)
      if (!(response.data instanceof Blob) || response.data.size === 0) {
        throw new Error('服务器未返回有效的用例文档，请稍后重试')
      }
      await downloadFile(response, fileName)
      return { kind: 'download-triggered' }
    } catch (error: unknown) {
      const message = await resolveTestCaseDownloadErrorMessage(error)
      // 页面卸载或调用方守卫判定状态已变化（换项目/换范围/换任务）时不再提示。
      if (revision === capturedRevision && (context.isCurrent?.() ?? true)) {
        downloadError.value = message
        if (!isHandledError(error)) ElMessage.error(message)
      }
      return { kind: 'not-started' }
    } finally {
      downloading.value = false
    }
  }

  return { downloading, downloadError, clearDownloadError, download }
}
