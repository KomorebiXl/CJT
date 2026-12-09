<script setup lang="ts">
import { getFunctionPointFailuresAPI } from '@/api/projectProcess/testCases-api'
import { useAiTaskStore } from '@/store/modules/ai-task-store'
import type { AiTaskMeta } from '@/store/modules/ai-task-meta'
import type { FunctionPointTaskFailure } from '@/types/projectProcess/testCases'
import { useRoute } from 'vue-router'
import { createFunctionPointFailuresConfig } from './functionPointFailures.config'
import { useFunctionPointFailures } from './useFunctionPointFailures'

const visible = defineModel<boolean>({ required: true })
const props = defineProps<{
  subjectId: string
  taskId: string
  scopeLabel: string
  taskMeta: AiTaskMeta | null
}>()

const aiTaskStore = useAiTaskStore()
const route = useRoute()
const pageRef = useTemplateRef<PageInstance>('failurePage')
const pendingTotal = ref(0)
const canRetry = computed(
  () =>
    !aiTaskStore.isBusy &&
    aiTaskStore.progress?.cleanupPending !== true &&
    aiTaskStore.progress?.status !== 'stopped'
)
const { error, fetchData, retry, retryOne } = useFunctionPointFailures({
  subjectId: () => props.subjectId,
  taskId: () => props.taskId,
  taskMeta: () => props.taskMeta,
  onRetryStarted: () => {
    visible.value = false
  }
})

const load = async (params: Record<string, unknown>) => {
  const result = await fetchData(params)
  pendingTotal.value = result.total
  if (String(params.keyword ?? '').trim()) {
    try {
      const { data } = await getFunctionPointFailuresAPI({
        subjectId: props.subjectId,
        taskId: props.taskId,
        pageNum: 1,
        pageSize: 1,
        view: 'pending'
      })
      if (data?.taskId === props.taskId) pendingTotal.value = data.total ?? 0
    } catch {
      // 搜索结果仍可用；全部重试按钮数量会在确认前再次从服务端读取。
    }
  }
  const featureNames: Record<string, string> = {
    '1': '功能性',
    '2': '信息安全性',
    '3': '兼容性',
    '4': '可靠性',
    '5': '易用性',
    '6': '可移植性',
    '7': '维护性'
  }
  return {
    ...result,
    rows: result.rows.map(row => ({
      ...row,
      featureLabel: featureNames[row.feature ?? ''] ?? row.feature ?? '--'
    }))
  }
}

const pageConfig = computed(() =>
  createFunctionPointFailuresConfig({
    fetchData: load,
    retryOne: (row: FunctionPointTaskFailure) => {
      void retryOne(row)
    },
    retryDisabled: () => !canRetry.value
  })
)

const retrySelected = () => {
  const selected = pageRef.value?.getSelectedRows() ?? []
  void retry(
    'selected',
    selected.map(row => row.itemRef),
    selected.length
  )
}

const retryAll = () => {
  void retry('allPending')
}

watch(
  () => route.fullPath,
  () => {
    visible.value = false
  }
)
</script>

<template>
  <ScDialog
    v-model="visible"
    class="function-point-failures-dialog"
    title="功能点提取失败明细"
    dialog-width="min(1100px, 95vw)"
    top="5vh"
    auto-height
    :show-confirm-button="false"
  >
    <p class="failure-scope">{{ scopeLabel }}</p>
    <p class="failure-hint">
      展示本批及重试链中尚未解决的失败项。停止任务按整批作废规则处理；明细仅保留至下一批任务开始或服务重启。
    </p>
    <el-alert
      v-if="error"
      :title="error"
      type="error"
      :closable="false"
      show-icon
      class="failure-error"
    />
    <div class="failure-list">
      <ScResourcePage
        :key="`${subjectId}:${taskId}`"
        ref="pageRef"
        :page-config="pageConfig"
      >
        <template #operate-button-slot>
          <ScButton type="primary" :disabled="!canRetry" @click="retrySelected">
            重试选中项
          </ScButton>
          <ScButton
            type="warning"
            :disabled="!canRetry || pendingTotal === 0"
            @click="retryAll"
          >
            重试全部待处理项（{{ pendingTotal }}）
          </ScButton>
        </template>
      </ScResourcePage>
    </div>
  </ScDialog>
</template>

<style scoped lang="scss">
.failure-scope {
  margin: 0 0 8px;
  color: var(--el-text-color-primary);
  font-weight: 600;
}

.failure-hint {
  margin: 0 0 12px;
  color: var(--el-text-color-secondary);
  line-height: 1.6;
}

.failure-error {
  margin-bottom: 12px;
}

:deep(.function-point-failures-dialog .el-dialog__body) {
  max-height: calc(90vh - 140px);
  overflow-y: auto;
}

.failure-list {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: min(48vh, 440px);
  min-height: 200px;
}
</style>
