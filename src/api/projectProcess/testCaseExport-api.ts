import request from '@/utils/request'
import { validateTestCaseExportBlob } from '@/utils/testCaseExportTask'
import type {
  TestCaseExportRequest,
  TestCaseExportTask
} from '@/types/projectProcess/testCases'

const url = '/asset/acceptance/result/aiTestCase/exportTasks'
const shortRequest = { needSubjectId: false, timeout: 15000, silentError: true }

/** Server contract: 46001 means no task was admitted; network failures remain uncertain. */
export const isTestCaseExportRejected = (error: unknown) =>
  !!error &&
  typeof error === 'object' &&
  'code' in error &&
  error.code === 46001

export const startTestCaseExportAPI = (data: TestCaseExportRequest) =>
  request.post<DataResponse<TestCaseExportTask>>({ ...shortRequest, url, data })

export const currentTestCaseExportAPI = (params: TestCaseExportRequest) =>
  request.get<DataResponse<TestCaseExportTask | null>>({
    ...shortRequest,
    url: `${url}/current`,
    params
  })

export const getTestCaseExportAPI = (subjectId: string, taskId: string) =>
  request.get<DataResponse<TestCaseExportTask>>({
    ...shortRequest,
    url: `${url}/${encodeURIComponent(taskId)}`,
    params: { subjectId }
  })

export const downloadTestCaseExportAPI = async (
  subjectId: string,
  taskId: string,
  mode: TestCaseExportRequest['exportMode'],
  signal?: AbortSignal
) => {
  const response = await request.download({
    ...shortRequest,
    url: `${url}/${encodeURIComponent(taskId)}/download`,
    params: { subjectId },
    signal,
    timeout: 300000
  })
  await validateTestCaseExportBlob(response.data, mode)
  return response
}
