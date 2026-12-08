import { ElMessage } from 'element-plus'
import type { ScBaseFormInstance } from '@/components/ScBaseForm/types/scBaseForm'
import type {
  AiModelConfigData,
  AiModelConfigFormData
} from '@/types/adminManagement/aiModelConfig'
import {
  createAiModelConfigAPI,
  updateAiModelConfigAPI,
  getAiModelConfigDetailAPI,
  testAiModelConfigAPI
} from '@/api/adminManagement/aiModelConfig-api'
import { defineFormItems } from '@/utils/form'
import { useDialogForm } from '@/hooks/useDialogForm'

const isValidBaseUrl = (value: string) => {
  const baseUrl = value.trim()
  if (!baseUrl || baseUrl.length > 255) return false

  try {
    const parsed = new URL(baseUrl)
    return (
      ['http:', 'https:'].includes(parsed.protocol) &&
      Boolean(parsed.hostname) &&
      !parsed.username &&
      !parsed.password &&
      !parsed.search &&
      !parsed.hash
    )
  } catch {
    return false
  }
}

export const useAiModelForm = (
  refresh: () => void | Promise<void>,
  dialogFormRef: { readonly value: ScBaseFormInstance | null }
) => {
  const saved = ref<AiModelConfigData>()
  const defaultFormData: AiModelConfigFormData = {
    modelId: '',
    modelName: '',
    baseUrl: 'https://api.deepseek.com',
    temperature: 0.9,
    apiKey: '',
    enabled: '0'
  }
  const formItems = defineFormItems<AiModelConfigFormData>([
    {
      label: '模型 ID',
      prop: 'modelId',
      type: 'input',
      rules: [
        {
          required: true,
          whitespace: true,
          message: '模型 ID 不能为空',
          trigger: 'blur'
        }
      ]
    },
    { label: '模型名称', prop: 'modelName', type: 'input' },
    {
      label: '请求基础地址',
      prop: 'baseUrl',
      type: 'input',
      rules: [
        {
          required: true,
          whitespace: true,
          message: '请求基础地址不能为空',
          trigger: 'blur'
        },
        {
          validator: (_rule, value: string, callback) => {
            if (isValidBaseUrl(value ?? '')) {
              callback()
              return
            }
            callback(
              new Error(
                '请求基础地址需为有效 HTTP/HTTPS 地址，且不能包含账号、查询参数或片段'
              )
            )
          },
          trigger: ['blur', 'change']
        }
      ],
      colSpan: 2
    },
    {
      label: 'Temperature',
      prop: 'temperature',
      type: 'inputNumber',
      componentProps: { min: 0, max: 2, step: 0.1, precision: 2 },
      rules: [
        { required: true, message: 'Temperature 不能为空', trigger: 'change' }
      ]
    },
    {
      label: '是否启用',
      prop: 'enabled',
      type: 'switch',
      componentProps: {
        activeText: '启用',
        inactiveText: '未启用',
        activeValue: '1',
        inactiveValue: '0'
      }
    },
    {
      label: 'API Key',
      prop: 'apiKey',
      customSlot: 'apiKey',
      colSpan: 2,
      rules: () => [
        {
          required: !saved.value?.configured,
          whitespace: true,
          message: '请填写 API Key',
          trigger: 'blur'
        },
        {
          min: 8,
          max: 256,
          message: 'API Key 长度应为8至256字符',
          trigger: 'blur'
        }
      ]
    }
  ])
  const {
    visible,
    formData,
    confirmLoading,
    open,
    handleConfirm,
    dialogTitle
  } = useDialogForm<AiModelConfigFormData, 'version', number>({
    defaultFormData,
    title: '我的 AI 模型',
    idKey: 'version',
    fetchDetail: async id => {
      const response = await getAiModelConfigDetailAPI(id)
      saved.value = response.data
      return response
    },
    beforeOpen: (data, row) => {
      if (!row) saved.value = undefined
      data.apiKey = ''
    },
    onCreate: data => createAiModelConfigAPI(data),
    onUpdate: data => updateAiModelConfigAPI(data),
    onSuccess: () => {
      formData.apiKey = ''
      void refresh()
    }
  })
  const pageDialogConfig = computed<DialogFormConfig>(() => ({
    formItems,
    title: dialogTitle.value,
    columns: 2
  }))
  const handleDialogTest = async () => {
    const apiKey = formData.apiKey.trim()
    if (!isValidBaseUrl(formData.baseUrl)) {
      ElMessage.error(
        '请求基础地址需为有效 HTTP/HTTPS 地址，且不能包含账号、查询参数或片段'
      )
      return
    }
    if (!apiKey && !saved.value?.configured) {
      ElMessage.warning('请先填写 API Key')
      return
    }
    if (
      !apiKey &&
      saved.value &&
      normalizeBaseUrl(formData.baseUrl) !==
        normalizeBaseUrl(saved.value.baseUrl)
    ) {
      ElMessage.error('请求地址已变更，请填写该地址的新 API Key')
      return
    }
    if (!(await dialogFormRef.value?.validate().catch(() => false))) return
    await testAiModelConfigAPI({
      ...formData,
      version: saved.value?.version,
      apiKey
    })
    ElMessage.success('当前填写的模型配置测试通过')
  }
  watch(visible, showing => {
    if (!showing) {
      formData.apiKey = ''
      saved.value = undefined
    }
  })
  return {
    saved,
    visible,
    formData,
    confirmLoading,
    open,
    handleConfirm,
    pageDialogConfig,
    handleDialogTest
  }
}

const normalizeBaseUrl = (value: string) => {
  const parsed = new URL(value.trim())
  return parsed.href.replace(/\/$/, '').toLowerCase()
}
