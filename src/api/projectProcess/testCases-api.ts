import request from '@/utils/request'
import { createListAPI } from '@/utils/pageRequest.ts'
import type {
  FunctionPointFailurePage,
  FunctionPointFailureQuery,
  AiFunctionPoint,
  FunctionPointSourceSnapshot,
  TestCaseSourceTarget,
  AiFunctionPointReviewParams,
  TestCaseAiDocSetGenerateParams,
  TestCaseAiDocSetRecord,
  TestCaseAiDownloadParams,
  TestCaseAiGenerateParams,
  TestCaseAiRegenerateItem,
  TestCaseAiRegenerateParams,
  TestCaseAiTaskProgress,
  TestCaseFnItemListResponse,
  TestCaseFnItemSearchParams,
  TestCaseFnSystemData,
  TestCaseFnSystemSearchParams
} from '@/types/projectProcess/testCases'

/** 测试用例-系统名称树（与新建系统名称共用 /ras/subsystem 资源） */
const testCaseSubsystemBaseUrl = '/ras/subsystem'

/** 测试用例-测试项基地址 */
const testCaseResultBaseUrl = '/asset/acceptance/result'

// 后端每项最多3次调用，连接/读取各180s，加1s/2s退避；同步批量逐项处理。
// 20分钟/项包含上述1083s上界与本地处理余量，仅覆盖这两个长任务接口。
const aiSyncTimeout = (count: number) =>
  Math.max(1, Math.min(count, 10)) * 20 * 60 * 1000

/** 测试用例功能性-系统名称列表 */
export const getTestCaseFnSystemListAPI = createListAPI<
  TestCaseFnSystemSearchParams,
  TestCaseFnSystemData
>(`${testCaseSubsystemBaseUrl}/list`)

/** 测试用例-测试项列表（功能性传 subFeature+subsystem；六个特性仅 feature，整体特性平铺数据） */
export const getTestCaseFnItemListAPI = (
  params: ListQuery<
    TestCaseFnItemSearchParams & {
      feature: string
      subFeature?: string
      subsystem?: string
      dataType: string
    }
  >
) =>
  request.get<TestCaseFnItemListResponse>({
    url: `${testCaseResultBaseUrl}/list`,
    params
  })

/** 测试用例-AI 扩写重新生成（单项/小批量 ≤10，同步接口） */
export const regenerateAiTestCaseAPI = (data: TestCaseAiRegenerateParams) =>
  request.post<DataResponse<TestCaseAiRegenerateItem[]>>({
    url: `${testCaseResultBaseUrl}/aiTestCase/regenerate`,
    timeout: aiSyncTimeout((data.resultIds ?? data.itemRefs).length),
    data
  })

/** 测试用例-AI 批量生成任务（mode 指定增量/覆盖，caseType 指定详细/常规版，范围由调用方显式传入） */
export const generateAiTestCaseAPI = (data: TestCaseAiGenerateParams) =>
  request.post<DataResponse<TestCaseAiTaskProgress>>({
    needSubjectId: false,
    url: `${testCaseResultBaseUrl}/aiTestCase/generate`,
    data
  })

/** 测试用例-AI 任务进度查询 */
export const getAiTestCaseProgressAPI = (subjectId: string) =>
  request.get<DataResponse<TestCaseAiTaskProgress>>({
    needSubjectId: false,
    url: `${testCaseResultBaseUrl}/aiTestCase/progress`,
    params: { subjectId }
  })

/** 功能点提取失败项，必须绑定项目和本次任务，最多每页 100 条。 */
export const getFunctionPointFailuresAPI = (
  params: FunctionPointFailureQuery
) =>
  request.get<DataResponse<FunctionPointFailurePage>>({
    needSubjectId: false,
    url: `${testCaseResultBaseUrl}/aiTestCase/failures`,
    params
  })

/** 测试用例-AI 任务停止（剩余项跳过、本批已生成记录作废；再次生成=全新一轮） */
export const stopAiTestCaseAPI = (data: TestCaseAiDocSetGenerateParams) =>
  request.post<DataResponse<TestCaseAiTaskProgress>>({
    needSubjectId: false,
    url: `${testCaseResultBaseUrl}/aiTestCase/stop`,
    data
  })

/** 测试用例-用户文档集核查步骤生成任务（整特性一次 AI 调用，异步） */
export const generateDocSetAPI = (data: TestCaseAiDocSetGenerateParams) =>
  request.post<DataResponse<TestCaseAiTaskProgress>>({
    needSubjectId: false,
    url: `${testCaseResultBaseUrl}/aiTestCase/generateDocSet`,
    data
  })

/** 测试用例-用户文档集核查步骤查询（整特性一份；无记录返回 null） */
export const getDocSetAPI = (subjectId: string) =>
  request.get<DataResponse<TestCaseAiDocSetRecord | null>>({
    needSubjectId: false,
    url: `${testCaseResultBaseUrl}/aiTestCase/docSet`,
    params: { subjectId }
  })

/** 打包模式由服务端从同一份原版文档派生精简版，确认后才允许保存 ZIP。 */
export const downloadAiTestCaseAPI = async (
  params: TestCaseAiDownloadParams
) => {
  const response = await request.download({
    needSubjectId: false,
    url: `${testCaseResultBaseUrl}/aiTestCase/download`,
    params,
    method: 'GET'
  })
  if (
    params.exportMode === 'bundle' &&
    (response.headers['x-test-case-export-mode'] !== 'bundle' ||
      !String(response.headers['content-type']).includes('application/zip') ||
      !(response.data instanceof Blob) ||
      response.data.size === 0)
  ) {
    throw new Error('当前服务未返回有效的原版及精简版压缩包，请更新服务后重试')
  }
  return response
}

// ---- 两段式：功能点提取与评审 ----

/** 功能点-AI 批量提取任务（异步；默认跳过未变化项，mode=overwrite 强制重提） */
export const extractFunctionPointsAPI = (data: TestCaseAiGenerateParams) =>
  request.post<DataResponse<TestCaseAiTaskProgress>>({
    needSubjectId: false,
    url: `${testCaseResultBaseUrl}/aiTestCase/extractFunctionPoints`,
    data
  })

/** 功能点-AI 单项/小批量提取（同步，≤10；详情页单项提取用） */
export const extractFunctionPointsSyncAPI = (
  data: TestCaseAiRegenerateParams
) =>
  request.post<DataResponse<TestCaseAiRegenerateItem[]>>({
    url: `${testCaseResultBaseUrl}/aiTestCase/functionPoints/extractSync`,
    timeout: aiSyncTimeout((data.resultIds ?? data.itemRefs).length),
    data
  })

/** 功能点-清单查询（功能点在前、剔除区在后） */
export const getFunctionPointsAPI = (resultId: string) =>
  request.get<DataResponse<AiFunctionPoint[]>>({
    url: `${testCaseResultBaseUrl}/aiTestCase/functionPoints`,
    params: { resultId }
  })

/** 功能点-评审保存（按测试项全量置换） */
export const saveFunctionPointsAPI = (data: AiFunctionPointReviewParams) =>
  request.put<DataResponse<AiFunctionPoint[]>>({
    url: `${testCaseResultBaseUrl}/aiTestCase/functionPoints`,
    data
  })

/** Ordinary features use the server-selected PLAN/RESULT source; 8/9 keep their existing list. */
export const getTestCaseSourceItemsAPI = (params: {
  subjectId: string
  feature: string
  subFeature?: string
  subsystem?: string
}) =>
  request.get<TestCaseFnItemListResponse>({
    url: `${testCaseResultBaseUrl}/aiTestCase/items`,
    needSubjectId: false,
    params
  })

export const getFunctionPointSourceAPI = (target: TestCaseSourceTarget) =>
  request.get<DataResponse<FunctionPointSourceSnapshot>>({
    url: `${testCaseResultBaseUrl}/aiTestCase/functionPoints`,
    params: { ...target, withSource: true }
  })

export const saveFunctionPointSourceAPI = (
  data: TestCaseSourceTarget & {
    expectedSourceVersion?: string
    expectedIds: string[]
    items: AiFunctionPoint[]
  }
) =>
  request.put<DataResponse<FunctionPointSourceSnapshot>>({
    url: `${testCaseResultBaseUrl}/aiTestCase/functionPoints`,
    data: { ...data, withSource: true }
  })
