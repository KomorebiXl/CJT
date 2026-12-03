import type {
  TestCaseAiDownloadParams,
  TestCaseDownloadSelection
} from '@/types/projectProcess/testCases'

export const TEST_CASE_DOWNLOAD_LABELS = {
  detail: '详细版',
  simple: '常规版'
}

export const getTestCaseDownloadParams = (
  selection: TestCaseDownloadSelection
): Pick<TestCaseAiDownloadParams, 'caseType' | 'exportMode'> => ({
  caseType: selection.caseType,
  ...(selection.format === 'bundle' ? { exportMode: 'bundle' as const } : {})
})

export const getTestCaseDownloadFiles = (
  selection: TestCaseDownloadSelection,
  scopeLabel: string,
  projectCode?: string
) => {
  const scope = selection.scope === 'allFeatures' ? '九特性' : scopeLabel
  const base = [
    '测试用例',
    scope,
    TEST_CASE_DOWNLOAD_LABELS[selection.caseType],
    projectCode
  ]
    .filter(Boolean)
    .join('-')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_')
  const original = `${base}.docx`
  const reduced = `${base}-精简版.docx`
  const archive = `${base}（含精简版）.zip`
  return {
    original,
    reduced,
    archive,
    download: selection.format === 'bundle' ? archive : original
  }
}
