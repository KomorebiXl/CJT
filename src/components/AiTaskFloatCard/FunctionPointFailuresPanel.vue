<script setup lang="ts">
import { getFunctionPointFailuresAPI } from '@/api/projectProcess/testCases-api'
import { useAiTaskStore } from '@/store/modules/ai-task-store'
import type { AiTaskMeta } from '@/store/modules/ai-task-meta'
import type { FunctionPointTaskFailure } from '@/types/projectProcess/testCases'
import { createFunctionPointFailuresConfig } from './functionPointFailures.config'
import { useFunctionPointFailures } from './useFunctionPointFailures'
import { usePermission } from '@/components/ScBaseComponents/ScResourcePage/hooks/usePermission'

const props = defineProps<{
  subjectId: string
  taskId: string
  scopeLabel: string
  taskMeta: AiTaskMeta | null
}>()

const aiTaskStore = useAiTaskStore()
const pageRef = useTemplateRef<PageInstance>('pageRef')
const pendingTotal = ref(0)
const { hasPermission } = usePermission()
const canRetry = computed(
  () =>
    hasPermission('acceptance:result:aiTestCase:generate') &&
    !aiTaskStore.isBusy &&
    aiTaskStore.progress?.cleanupPending !== true &&
    aiTaskStore.progress?.status !== 'stopped'
)
const { error, fetchData, retry, retryOne } = useFunctionPointFailures({
  subjectId: () => props.subjectId,
  taskId: () => props.taskId,
  taskMeta: () => props.taskMeta,
  onRetryStarted: () => {}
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
</script>

<template>
  <section aria-label="功能点提取失败明细">
    <div class="failure-heading">
      <div>
        <h3 class="failure-title">功能点提取失败明细</h3>
        <p class="failure-scope">{{ scopeLabel }}</p>
      </div>
      <span class="failure-count">待处理 {{ pendingTotal }} 项</span>
    </div>
    <p class="failure-hint">
      展示本批及重试链中尚未解决的失败项。可逐项重试，或勾选多项后批量重试。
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
  </section>
</template>

<style scoped lang="scss">
.failure-scope {
  margin: 4px 0 0;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  overflow-wrap: anywhere;
}

.failure-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
}

.failure-title {
  margin: 0;
  color: var(--el-text-color-primary);
  font-size: 15px;
  font-weight: 650;
}

.failure-count {
  flex: 0 0 auto;
  padding: 4px 9px;
  border-radius: 999px;
  background: var(--el-color-danger-light-9);
  color: var(--el-color-danger);
  font-size: 12px;
}

.failure-hint {
  margin: 0 0 12px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 1.6;
}

.failure-error {
  margin-bottom: 12px;
}

.failure-list {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: min(48vh, 440px);
  min-height: 200px;
}
</style>
