import axios, {
  type AxiosResponse,
  type InternalAxiosRequestConfig
} from 'axios'
import { ElMessage } from 'element-plus'
import { HTTP_ERROR_CODE } from '@/constant/errorCode.ts'
import {
  handleBusinessError,
  showReloginConfirm
} from './handler/errorHandler'
import type { BusinessError, SCRequestConfig } from './type'
import { getToken } from '../auth'
import { PROCESS_PROJECT_ID_KEY } from '@/constant/globalVariables'
import { sessionStorage } from '@/utils/storage'

/**
 * 将 subjectId 注入请求：GET 合并进 params，POST/PUT/DELETE 合并进 data（含 FormData）
 * 仅当处于项目流程作用域（PROCESS_PROJECT_ID_KEY 存在）时注入，常规页面不携带
 */
const injectSubjectId = (config: InternalAxiosRequestConfig) => {
  const subjectId = sessionStorage.get<string>(PROCESS_PROJECT_ID_KEY)
  if (!subjectId) return config
  const method = (config.method ?? 'get').toLowerCase()
  if (method === 'get') {
    config.params = { ...(config.params || {}), subjectId }
  } else if (config.data instanceof FormData) {
    if (!config.data.has('subjectId')) {
      config.data.append('subjectId', subjectId)
    }
  } else if (config.data && typeof config.data === 'object') {
    config.data = { ...config.data, subjectId }
  } else if (config.data === undefined || config.data === null) {
    config.data = { subjectId }
  }
  return config
}

/** 全局请求拦截：统一注入 token */
export const globalRequestInterceptor = (
  config: InternalAxiosRequestConfig
) => {
  const token = getToken()
  if (token && config.headers) {
    config.headers['Authorization'] = `Bearer ${token}`
  }
  // 项目流程作用域内自动携带 subjectId；单次请求可通过 needSubjectId: false 跳过
  if (
    (config as unknown as { needSubjectId?: boolean }).needSubjectId !== false
  ) {
    injectSubjectId(config)
  }
  return config
}

/** 全局请求错误拦截 */
export const globalRequestInterceptorCatch = (error: unknown) => {
  console.error('[Request Error]', error)
  return Promise.reject(error)
}

/** 全局响应拦截：统一解构 data 层 */
export const globalResponseInterceptor = async (
  res: AxiosResponse<BaseResponse | Blob>
): Promise<any> => {
  const { silentError } = res.config as SCRequestConfig
  if (res.data instanceof Blob) {
    if (!res.data.type.includes('application/json')) return res
    // 仅将带有数字类型失败码的 JSON 响应视为业务错误
    try {
      const text = await res.data.text()
      const { code, msg } = JSON.parse(text) as BaseResponse
      if (typeof code !== 'number' || code == 200) return res
      const handled = handleBusinessError(code, msg, silentError)
      return Promise.reject({ code, msg, handled } satisfies BusinessError)
    } catch {
      return res
    }
  }
  const { code, msg } = res.data as BaseResponse
  if (code == 200) return res.data
  const handled = handleBusinessError(code, msg, silentError)
  return Promise.reject({ code, msg, handled } satisfies BusinessError)
}

/** 全局响应错误拦截：统一 HTTP 错误提示 */
export const globalResponseInterceptorCatch = async (error: any) => {
  if (axios.isCancel(error)) return Promise.reject(error)
  const status = error?.response?.status
  const msg = HTTP_ERROR_CODE[status] ?? `未知错误(${status ?? '网络错误'})`
  if (error?.config?.sensitiveBody) {
    console.error('错误的响应', msg)
  } else {
    console.error('错误的响应', msg, error)
  }
  if (error?.config?.silentError) {
    error.handled = false
    return Promise.reject(error)
  }
  if (status === 401) {
    showReloginConfirm()
    error.handled = true
    return Promise.reject(error)
  }

  let message: string | undefined
  const data = error.response?.data
  if (data instanceof Blob && data.type.includes('application/json')) {
    try {
      const json = JSON.parse(await data.text()) as { msg?: unknown } | null
      if (typeof json?.msg === 'string' && json.msg) message = json.msg
    } catch {
      // JSON 错误响应无法读取或解析时，回退到通用错误提示
    }
  }
  if (!message) {
    if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
      message = '请求超时，请稍后重试'
    } else if (!error.response) {
      message = '网络异常，请检查网络连接'
    } else {
      message = HTTP_ERROR_CODE[status] ?? `请求失败(${status})`
    }
  }
  ElMessage.error({ message, grouping: true })
  error.handled = true
  return Promise.reject(error)
}
