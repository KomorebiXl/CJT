import type {
  AxiosRequestConfig,
  AxiosResponse,
  InternalAxiosRequestConfig
} from 'axios'

/** 拦截器钩子 */
export interface SCRequestInterceptors<T = AxiosResponse> {
  requestInterceptor?: (
    config: InternalAxiosRequestConfig
  ) => InternalAxiosRequestConfig
  requestInterceptorCatch?: (err: any) => any
  responseInterceptor?: (res: T) => T
  responseInterceptorCatch?: (error: any) => any
}

/* 实例化配置 基于AxiosRequestConfig基础上进行扩展 */
export interface SCRequestConfig<T = AxiosResponse> extends AxiosRequestConfig {
  interceptors?: SCRequestInterceptors<T>
  /** 是否自动注入 subjectId（项目流程作用域内请求默认注入，个别接口可设 false 跳过） */
  needSubjectId?: boolean
  /** 请求含密钥时，仅记录错误摘要。 */
  sensitiveBody?: boolean
  /** 为 true 时拦截器不弹错误提示（handled 为 false），由调用方自行处理 */
  silentError?: boolean
}

/** 业务错误：拦截器对 code != 200 的响应 reject 的对象 */
export interface BusinessError {
  code: number
  msg: string
  /** 拦截器是否已经提示过用户 */
  handled: boolean
}

/* 错误码响应中间层类型 */
export type BusinessErrorHandler = (message: string) => void
