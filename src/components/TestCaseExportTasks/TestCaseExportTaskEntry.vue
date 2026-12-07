<script setup lang="ts">
import { Download } from '@element-plus/icons-vue'
import { useTestCaseExportTaskStore } from '@/store/modules/test-case-export-task-store'

const store = useTestCaseExportTaskStore()
const activeCount = computed(
  () =>
    store.entries.filter(
      entry =>
        entry.submissionPending ||
        ['queued', 'running'].includes(entry.task?.status || '')
    ).length
)
const title = computed(
  () =>
    `精简版用例导出：共 ${store.entries.length} 项任务${activeCount.value ? `，${activeCount.value} 项正在处理` : ''}`
)
</script>

<template>
  <ScButton
    v-if="store.entries.length"
    class="export-task-entry"
    text
    :icon="Download"
    :title="title"
    :aria-label="title"
    :on-click="() => (store.visible = true)"
  >
    <span class="entry-label">精简版用例导出</span>
    <span class="entry-count" :class="{ active: activeCount > 0 }">
      {{ store.entries.length }}
    </span>
  </ScButton>
</template>

<style scoped>
.export-task-entry {
  flex-shrink: 0;
  padding: 8px;
  color: var(--topbar-text-muted);
}
.entry-count {
  min-width: 18px;
  margin-left: 6px;
  padding: 0 4px;
  border-radius: 9px;
  background: var(--el-fill-color);
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 18px;
  text-align: center;
}
.entry-count.active {
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
}
@media (max-width: 680px) {
  .entry-label {
    display: none;
  }
}
</style>
