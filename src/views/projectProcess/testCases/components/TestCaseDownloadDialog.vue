<script setup lang="ts">
import { useRoute } from 'vue-router'
import { createDownloadFormItems } from '../testCaseDownload.config'
import { findFormItem } from '@/utils/formItemUtils'
import {
  createTestCaseDownloadOptions,
  getTestCaseDownloadMode,
  isTestCaseDownloadSelectionValid
} from '@/utils/testCaseDownload'
import type {
  TestCaseDownloadFormData,
  TestCaseDownloadOptions,
  TestCaseDownloadScopeOption,
  TestCaseDownloadVersion
} from '@/types/projectProcess/testCases'

const visible = defineModel<boolean>({ required: true })
const props = withDefaults(
  defineProps<{
    title?: string
    disabled?: boolean
    contextKey?: string
    defaultVersion?: TestCaseDownloadVersion
    /** 可选范围单选（如功能性外层的「功能性 / 全部特性」）；确认时随 select 一并抛出 */
    scopes?: TestCaseDownloadScopeOption[]
    defaultScope?: string
  }>(),
  {
    title: '下载测试用例',
    disabled: false,
    contextKey: '',
    defaultVersion: 'detail',
    scopes: () => [],
    defaultScope: ''
  }
)
const emit = defineEmits<{
  select: [options: TestCaseDownloadOptions, scope: string]
}>()
const route = useRoute()
const formData = reactive<TestCaseDownloadFormData>({
  scope: props.defaultScope || props.scopes[0]?.value || '',
  ...createTestCaseDownloadOptions(props.defaultVersion)
})
// 公共表单缓存字段渲染器，范围/版本/内容统一走 ScBaseForm 配置，
// 配置对象创建后保持稳定并原地更新控件状态，禁止重新创建。
const formItems = reactive(
  createDownloadFormItems(props.disabled, props.scopes)
)
watch(
  () => props.disabled,
  disabled => {
    const scopeItem = findFormItem(formItems, 'scope', 'radio')
    const versionItem = findFormItem(formItems, 'caseType', 'radio')
    const contentsItem = findFormItem(formItems, 'contents', 'checkbox')
    for (const item of [scopeItem, versionItem, contentsItem]) {
      if (item?.componentProps) item.componentProps.disabled = disabled
    }
  },
  { flush: 'sync' }
)
const valid = computed(() => isTestCaseDownloadSelectionValid(formData))
const downloadHint = computed(() => {
  if (!valid.value) return '请至少勾选一种下载内容。'
  if (formData.caseType === 'compact')
    return '将提交后台生成，可切换页面；全局用例导出任务显示真实批次和领取入口。'
  return getTestCaseDownloadMode(formData) === 'bundle'
    ? '将下载 ZIP，内含所选版本的有内容、空白两份 Word。'
    : '将下载所选版本的单个 Word 文件。'
})

watch(
  visible,
  value => {
    if (value) {
      Object.assign(formData, {
        scope: props.defaultScope || props.scopes[0]?.value || '',
        ...createTestCaseDownloadOptions(props.defaultVersion)
      })
    }
  },
  { immediate: true, flush: 'sync' }
)
watch(
  () => [route.fullPath, props.contextKey],
  () => {
    visible.value = false
  },
  { flush: 'sync' }
)

const confirm = () => {
  if (!visible.value || props.disabled || !valid.value) return
  const selection: TestCaseDownloadOptions = {
    caseType: formData.caseType,
    contents: [...formData.contents]
  }
  visible.value = false
  emit('select', selection, formData.scope ?? '')
}
</script>

<template>
  <ScDialog v-model="visible" :title="title" dialog-width="560px" auto-height>
    <ScBaseForm
      v-model="formData"
      :form-items="formItems"
      :columns="1"
      label-width="90px"
    />
    <p class="download-hint">
      “空白”保留用例内容，沿用原精简副本的执行信息清空效果。
    </p>
    <p class="download-hint" aria-live="polite">{{ downloadHint }}</p>
    <template #footer>
      <div class="download-footer">
        <ScButton :on-click="() => (visible = false)">取消</ScButton>
        <ScButton
          type="primary"
          :disabled="disabled || !valid"
          :on-click="confirm"
        >
          {{ formData.caseType === 'compact' ? '提交后台生成' : '下载' }}
        </ScButton>
      </div>
    </template>
  </ScDialog>
</template>

<style scoped lang="scss">
.download-hint {
  margin: 8px 0;
  color: var(--el-text-color-secondary);
  font-size: 13px;
  line-height: 1.6;
}
.download-footer {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
}
</style>
