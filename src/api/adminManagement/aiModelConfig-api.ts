import request from '@/utils/request'
import type {
  AiModelConfigData,
  AiModelConfigFormData,
  AiModelConfigSearchParams,
  AiModelConfigTestParams
} from '@/types/adminManagement/aiModelConfig'

const baseUrl = '/system/aiModelConfig'

export const getAiModelConfigDataAPI = (
  params: ListQuery<AiModelConfigSearchParams> | unknown
) =>
  request.get<ListResponse<AiModelConfigData>>({
    url: `${baseUrl}/list`,
    params,
    needSubjectId: false
  })

export const getAiModelConfigDetailAPI = (id: string | number) =>
  request.get<DataResponse<AiModelConfigData>>({
    url: `${baseUrl}/${id}`,
    needSubjectId: false
  })

export const createAiModelConfigAPI = (data: AiModelConfigFormData) =>
  request.post<BaseResponse>({
    url: baseUrl,
    data,
    sensitiveBody: true,
    needSubjectId: false
  })

export const updateAiModelConfigAPI = (data: AiModelConfigFormData) =>
  request.put<BaseResponse>({
    url: baseUrl,
    data,
    sensitiveBody: true,
    needSubjectId: false
  })

export const deleteAiModelConfigAPI = (id: string | number) =>
  request.delete<BaseResponse>({
    url: `${baseUrl}/${id}`,
    needSubjectId: false
  })

export const enableAiModelConfigAPI = (id: string | number) =>
  request.post<BaseResponse>({
    url: `${baseUrl}/${id}/enable`,
    needSubjectId: false
  })

export const testSavedAiModelConfigAPI = (id: string | number) =>
  request.post<BaseResponse>({
    url: `${baseUrl}/${id}/test`,
    timeout: 190_000,
    needSubjectId: false
  })

export const testAiModelConfigAPI = (data: AiModelConfigTestParams) =>
  request.post<BaseResponse>({
    url: `${baseUrl}/test`,
    data,
    timeout: 190_000,
    sensitiveBody: true,
    needSubjectId: false
  })
