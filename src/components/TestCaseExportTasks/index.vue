<script setup lang="ts">
import { useTestCaseExportTaskStore } from '@/store/modules/test-case-export-task-store'
import { useScConfirm } from '@/hooks/useScConfirmDialog'
import { useTaskDisplay } from './useTaskDisplay'
import ExportTaskItem from './components/ExportTaskItem.vue'
import type { TestCaseExportEntry } from '@/types/projectProcess/testCases'

const store = useTestCaseExportTaskStore()
const { display } = useTaskDisplay(() => store.entries)
const { scConfirm } = useScConfirm()
const summary = computed(() => {
  const active = store.entries.filter(
    entry =>
      entry.submissionPending ||
      ['queued', 'running'].includes(entry.task?.status || '')
  ).length
  return active ? `${active} 项正在处理` : `${store.entries.length} 项任务`
})
const regenerate = async (entry: TestCaseExportEntry) => {
  if (!store.entries.includes(entry)) return
  try {
    await scConfirm({
      message:
        '将读取当前数据重新生成，可能再次调用 AI。已有文件可先下载，确认重新生成？',
      confirmText: '重新生成'
    })
  } catch {
    return
  }
  if (!store.entries.includes(entry)) return
  await store.start(entry, () => store.entries.includes(entry))
}
</script>

<template>
  <ScDialog
    v-model="store.visible"
    class="export-tasks-dialog"
    title="用例导出任务"
    dialog-width="min(760px, calc(100vw - 24px))"
    :show-confirm-button="false"
    auto-height
    top="6vh"
  >
    <template #header="{ titleId, titleClass }">
      <span :id="titleId" :class="titleClass">用例导出任务</span
      ><span class="task-summary">{{ summary }}</span>
    </template>
    <div class="task-list">
      <ExportTaskItem
        v-for="entry in store.entries"
        :key="entry.key"
        :entry="entry"
        :display="display(entry)"
        :query="() => store.query(entry)"
        :download="() => store.download(entry)"
        :regenerate="() => regenerate(entry)"
      />
      <p v-if="!store.entries.length" class="empty">暂无导出任务。</p>
    </div>
    <template #footer>
      <div class="task-footer">
        <span>收起后后台继续生成，文件就绪后保留 24 小时。</span
        ><ScButton :on-click="() => (store.visible = false)">收起面板</ScButton>
      </div>
    </template>
  </ScDialog>
</template>

<style scoped>
.task-summary {
  margin-left: 12px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
.task-list {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 16px;
  max-height: calc(88dvh - 156px);
  overflow-y: auto;
  padding: 14px;
  overscroll-behavior: contain;
}
.task-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  width: 100%;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  text-align: left;
}
.empty {
  text-align: center;
  color: var(--el-text-color-secondary);
}
@media (max-width: 480px) {
  .task-list {
    padding: 4px;
    max-height: calc(88dvh - 180px);
  }
  .task-summary {
    display: none;
  }
  .task-footer {
    flex-wrap: wrap;
    gap: 10px;
  }
  .task-footer :deep(.el-button) {
    margin-left: auto;
  }
}
</style>

<style>
.sc-dialog.export-tasks-dialog .el-dialog__footer {
  height: auto;
  min-height: 64px;
  padding: 16px 24px;
}
@media (max-width: 480px) {
  .sc-dialog.export-tasks-dialog .el-dialog__footer {
    padding: 14px 16px;
  }
}
</style>
