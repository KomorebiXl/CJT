import type {
  TestCaseDownloadMode,
  TestCaseDownloadVersionParams
} from '@/types/projectProcess/testCases'

export const TEST_CASE_DOWNLOAD_LABELS: Record<TestCaseDownloadMode, string> = {
  detail: '详细版',
  simple: '常规版',
  reduced: '精简版'
}

export const getTestCaseDownloadParams = (
  mode: TestCaseDownloadMode
): TestCaseDownloadVersionParams =>
  mode === 'reduced' ? { exportMode: 'reduced' } : { caseType: mode }
