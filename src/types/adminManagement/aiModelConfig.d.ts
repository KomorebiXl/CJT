export type AiModelConfigSearchParams = {
  modelId: string
}

export type AiModelEnabled = '0' | '1'

export type AiModelConfigData = {
  version: number
  modelId: string
  modelName?: string | null
  baseUrl: string
  temperature: number
  enabled: AiModelEnabled
  configured: boolean
  apiKeyMasked: string
  updateBy?: string
  createTime: string
  updateTime?: string
} & CommonTableData

export type AiModelConfigFormData = {
  version?: number
  modelId: string
  modelName: string
  baseUrl: string
  temperature: number
  apiKey: string
  enabled: AiModelEnabled
}

export type AiModelConfigTestParams = {
  version?: number
  modelId: string
  modelName?: string
  baseUrl: string
  temperature?: number
  apiKey?: string
}
