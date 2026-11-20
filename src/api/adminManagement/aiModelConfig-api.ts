import request from '@/utils/request'

export interface AiModelConfig {
  model: string
  models: string[]
  baseUrl: string
  configured: boolean
  apiKeyMasked: string
  version: number
  updateBy?: string
  updateTime?: string
}

export interface AiModelConfigRequest {
  model: string
  apiKey?: string
  version: number
}

const url = '/system/aiModelConfig'

// 保存时后端会先用候选配置发起一次 Responses 请求。
const timeout = 70_000
const options = { timeout, sensitiveBody: true, needSubjectId: false }

export const getAiModelConfigAPI = () =>
  request.get<DataResponse<AiModelConfig>>({ url, needSubjectId: false })

export const testAiModelConfigAPI = (data: AiModelConfigRequest) =>
  request.post<BaseResponse>({
    url: `${url}/test`,
    data,
    ...options
  })

export const saveAiModelConfigAPI = (data: AiModelConfigRequest) =>
  request.put<BaseResponse>({ url, data, ...options })
