import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import {
  getAiModelConfigAPI,
  saveAiModelConfigAPI,
  testAiModelConfigAPI,
  type AiModelConfig
} from '@/api/adminManagement/aiModelConfig-api'

export type ModelConfigAction = 'test' | 'save'

export const useAiModelConfig = () => {
  const config = ref<AiModelConfig>()
  const model = ref('')
  const apiKey = ref('')
  const loading = ref(false)
  const action = ref<ModelConfigAction>()
  const testPassed = ref(false)
  const dirty = computed(
    () =>
      !!config.value &&
      (model.value !== config.value.model || !!apiKey.value.trim())
  )
  const showTransportError = (error: unknown, message: string) => {
    // 业务错误由全局拦截器显示，HTTP 和网络错误在这里给出反馈。
    if (error instanceof Error) ElMessage.error(message)
  }

  const load = async () => {
    if (loading.value) return
    loading.value = true
    testPassed.value = false
    try {
      const { data } = await getAiModelConfigAPI()
      config.value = data
      model.value = data.model
      apiKey.value = ''
    } catch (error) {
      showTransportError(error, '无法加载模型配置，请重试')
    } finally {
      loading.value = false
    }
  }

  watch([model, apiKey], () => {
    testPassed.value = false
  })

  const submit = async (type: ModelConfigAction) => {
    if (!config.value || action.value) return
    if (!config.value.models.includes(model.value)) {
      ElMessage.warning('请选择支持 Responses API 的 DeepSeek 模型')
      return
    }
    const key = apiKey.value.trim()
    if (!key && !config.value.apiKeyMasked) {
      ElMessage.warning('请填写全局 API Key')
      return
    }
    const params = {
      model: model.value,
      version: config.value.version,
      apiKey: key || undefined
    }
    action.value = type
    testPassed.value = false
    try {
      if (type === 'test') {
        await testAiModelConfigAPI(params)
        testPassed.value = true
      } else {
        await saveAiModelConfigAPI(params)
        apiKey.value = ''
        ElMessage.success('已保存，新任务将使用此配置')
        await load()
      }
    } catch (error) {
      showTransportError(error, '请求未完成，请刷新配置确认当前状态')
    } finally {
      action.value = undefined
    }
  }

  load()
  return {
    config,
    model,
    apiKey,
    loading,
    action,
    testPassed,
    dirty,
    load,
    submit
  }
}
