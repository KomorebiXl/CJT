<script setup lang="ts">
import type {
  TestCaseDownloadHandler,
  TestCaseDownloadSelection
} from '@/types/projectProcess/testCases'
import { defineFormItems } from '@/utils/form'
import {
  getTestCaseDownloadFiles,
  TEST_CASE_DOWNLOAD_LABELS
} from '../testCaseDownload.config'

const visible = defineModel<boolean>({ required: true })
const props = withDefaults(
  defineProps<{
    title: string
    disabled?: boolean
    allowAll?: boolean
    fixedScope?: 'current' | 'allFeatures'
    scopeLabel?: string
    fileScopeLabel?: string
    downloadHandler?: TestCaseDownloadHandler
  }>(),
  {
    disabled: false,
    allowAll: false,
    fixedScope: 'current',
    scopeLabel: '当前范围'
  }
)
const selection = reactive<TestCaseDownloadSelection>({
  scope: props.fixedScope,
  caseType: 'detail',
  format: 'word'
})
let session = 0
let inFlight: Promise<void> | null = null
watch(
  () => visible.value,
  open => {
    session++
    if (open) {
      Object.assign(selection, {
        scope: props.fixedScope,
        caseType: 'detail',
        format: 'word'
      })
    }
  },
  { flush: 'sync' }
)
const versionLabel = computed(
  () => TEST_CASE_DOWNLOAD_LABELS[selection.caseType]
)
const files = computed(() =>
  getTestCaseDownloadFiles(selection, props.fileScopeLabel || props.scopeLabel)
)
const formItems = computed(() =>
  defineFormItems<TestCaseDownloadSelection>([
    { prop: 'scope', label: '下载范围', customSlot: 'scope' },
    {
      prop: 'caseType',
      label: '用例版本',
      type: 'radio',
      componentProps: {
        border: true,
        disabled: props.disabled,
        radioOptions: [
          { label: '详细版测试用例', value: 'detail' },
          { label: '常规版测试用例', value: 'simple' }
        ]
      }
    },
    { prop: 'format', label: '下载方式', customSlot: 'format' }
  ])
)
const scopeOptions = computed(() => [
  { label: `当前范围\n${props.scopeLabel}`, value: 'current' },
  { label: '全部测试用例\n九特性', value: 'allFeatures' }
])
const formatOptions = computed(() => [
  {
    label: `仅下载${versionLabel.value}（DOCX）\n保留测试结果、时间、人员和结论。`,
    value: 'word'
  },
  {
    label: `下载${versionLabel.value}及其精简版（ZIP）\n同一版本、同一范围，原版与精简版一起打包。`,
    value: 'bundle'
  }
])
const handleDownload = () => {
  if (inFlight) return inFlight
  if (props.disabled || !visible.value || !props.downloadHandler) return
  const currentSession = session
  const snapshot = {
    ...selection,
    scope: props.allowAll ? selection.scope : props.fixedScope
  }
  inFlight = (async () => {
    try {
      const success = await props.downloadHandler!(snapshot)
      if (success && currentSession === session) visible.value = false
    } finally {
      inFlight = null
    }
  })()
  return inFlight
}
</script>

<template>
  <ScDialog
    v-model="visible"
    :title="title"
    dialog-width="min(560px, calc(100vw - 32px))"
    :close-on-click-modal="!disabled"
    :close-on-press-escape="!disabled"
    :show-close="!disabled"
    auto-height
  >
    <div class="download-options">
      <ScBaseForm
        v-model="selection"
        :form-items="formItems"
        :columns="1"
        label-position="top"
        label-width="auto"
      >
        <template #custom-scope>
          <ScRadio
            v-if="allowAll"
            v-model="selection.scope"
            class="scope-options"
            :radio-options="scopeOptions"
            :disabled="disabled"
            border
          />
          <span v-else>{{
            fixedScope === 'allFeatures' ? '全部测试用例（九特性）' : scopeLabel
          }}</span>
        </template>
        <template #custom-format>
          <ScRadio
            v-model="selection.format"
            class="format-options"
            :radio-options="formatOptions"
            :disabled="disabled"
            border
          />
        </template>
      </ScBaseForm>
      <div class="download-files" aria-live="polite">
        <div>
          {{
            selection.format === 'bundle'
              ? '压缩包内含 2 份 Word 文档（文件名示例）'
              : '将下载 1 份 Word 文档（文件名示例）'
          }}
        </div>
        <ul v-if="selection.format === 'bundle'">
          <li>{{ files.archive }}</li>
          <li class="archive-entry">{{ files.original }}</li>
          <li class="archive-entry">{{ files.reduced }}</li>
        </ul>
        <ul v-else>
          <li>{{ files.original }}</li>
        </ul>
      </div>
      <details v-if="selection.format === 'bundle'" class="reduced-help">
        <summary>精简版会清空哪些内容？</summary>
        <p>
          首次测试结果、首次测试时间、首次测试人员、回归测试结果、回归测试时间、回归测试人员，以及结论。字段和表格结构保留。
        </p>
      </details>
    </div>
    <template #footer>
      <div class="download-footer">
        <ScButton :disabled="disabled" @click="visible = false">取消</ScButton>
        <ScButton
          type="primary"
          :disabled="disabled"
          :on-click="handleDownload"
        >
          {{
            disabled
              ? '正在生成文件…'
              : selection.format === 'bundle'
                ? '下载压缩包'
                : '下载 Word'
          }}
        </ScButton>
      </div>
    </template>
  </ScDialog>
</template>

<style scoped lang="scss">
.download-options {
  :deep(.el-form-item) {
    margin-bottom: 18px;
  }
  :deep(.el-form-item__label) {
    font-weight: 500;
  }
  :deep(.el-radio-group) {
    display: flex;
    width: 100%;
    gap: 12px;
  }
  :deep(.el-radio) {
    flex: 1;
    height: auto;
    min-height: 42px;
    padding: 12px;
    margin: 0;
    min-width: 0;
  }
  :deep(.el-radio.is-checked) {
    background: var(--el-color-primary-light-9);
  }
  :deep(.el-radio__label) {
    white-space: pre-line;
    overflow-wrap: anywhere;
    line-height: 1.6;
    font-weight: 400;
  }
  :deep(.format-options) {
    flex-direction: column;
  }
  :deep(.format-options .el-radio) {
    width: 100%;
  }
}
.download-files {
  padding: 12px 14px;
  border-radius: 4px;
  background: var(--el-fill-color-light);
  font-size: 13px;
  overflow-wrap: anywhere;
  ul {
    padding: 0;
    margin: 8px 0 0;
    list-style: none;
  }
  li + li {
    margin-top: 6px;
  }
  .archive-entry {
    padding-left: 16px;
    color: var(--el-text-color-regular);
  }
}
.reduced-help {
  margin-top: 12px;
  font-size: 12px;
  color: var(--el-text-color-regular);
  summary {
    cursor: pointer;
    color: var(--el-color-primary);
  }
  p {
    line-height: 1.7;
    margin-bottom: 0;
  }
}
.download-footer {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
}
@media (max-width: 480px) {
  .download-options :deep(.el-radio-group:not(.format-options)) {
    flex-wrap: wrap;
  }
  .download-options :deep(.el-radio) {
    flex-basis: 100%;
  }
}
</style>
