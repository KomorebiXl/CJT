<script setup lang="ts">
import type {
  TestCaseExportEntry,
  TestCaseExportDisplay
} from '@/types/projectProcess/testCases'
import {
  exportCount,
  exportEntryStatus,
  exportModeLabels,
  exportTime
} from '../taskDisplay'

const props = defineProps<{
  entry: TestCaseExportEntry
  display: Required<TestCaseExportDisplay>
  query: () => Promise<void>
  download: () => Promise<void>
  regenerate: () => Promise<void>
}>()
const details = ref(false)
const running = computed(() =>
  ['queued', 'running'].includes(props.entry.task?.status || '')
)
const ready = computed(
  () => !props.entry.submissionPending && props.entry.task?.status === 'ready'
)
const canRegenerate = computed(
  () => props.entry.known && !props.entry.submissionPending && !running.value
)
const busy = computed(
  () =>
    props.entry.checking || props.entry.submitting || props.entry.downloading
)
const metrics = computed(() => [
  {
    label: '已完成批次',
    value: props.entry.task?.completedBatches,
    unit: '批'
  },
  { label: '已发现需补全', value: props.entry.task?.pendingRows, unit: '项' },
  { label: '已复用定义', value: props.entry.task?.reusedRows, unit: '项' }
])
</script>

<template>
  <article class="export-task" :data-status="entry.task?.status || 'unknown'">
    <div class="task-head">
      <div class="project">
        <h3>{{ display.projectName }}</h3>
        <div class="project-code">{{ display.projectCode }}</div>
      </div>
      <span
        class="status-badge"
        :data-state="entry.submissionPending ? 'pending' : entry.task?.status"
        >{{ exportEntryStatus(entry) }}</span
      >
    </div>
    <div class="task-tags">
      <span>{{ display.scopeLabel }}</span
      ><span>精简版</span
      ><span>{{ exportModeLabels[entry.request.exportMode] }}</span>
    </div>
    <div class="task-phase" aria-live="polite">
      <div class="secondary">当前阶段</div>
      <div>
        {{
          entry.submissionPending
            ? '正在核实后台是否已受理，请恢复查询'
            : entry.task?.phase || '正在核实任务状态'
        }}
      </div>
    </div>
    <template v-if="running && !entry.submissionPending">
      <div class="task-stats">
        <div v-for="metric in metrics" :key="metric.label" class="task-stat">
          <div class="stat-value">
            {{ exportCount(metric.value) }}<span>{{ metric.unit }}</span>
          </div>
          <div class="secondary">{{ metric.label }}</div>
        </div>
      </div>
      <p class="qualifier">需补全项为累计扫描范围，不代表剩余数量。</p>
    </template>
    <div v-if="ready" class="task-result">
      <div class="secondary">
        可下载文件 ·
        {{ entry.request.exportMode === 'bundle' ? 'ZIP' : 'DOCX' }}
      </div>
      <ScLinkText
        :content="entry.task?.fileName || '文件名暂不可用'"
        :clickable="false"
      />
      <div class="secondary">
        有效期至 {{ exportTime(entry.task?.expiresAt) }}
      </div>
    </div>
    <div
      v-if="!entry.submissionPending && entry.task?.message"
      class="task-message"
      :class="{
        error: entry.task.status === 'failed',
        warning: entry.task.incompleteRows > 0
      }"
      :role="entry.task.status === 'failed' ? 'alert' : undefined"
    >
      <div v-if="entry.task.status === 'failed'" class="message-label">
        失败原因
      </div>
      {{ entry.task.message }}
    </div>
    <p
      v-if="
        !entry.submissionPending && entry.task && entry.task.incompleteRows > 0
      "
      class="warning feedback"
    >
      {{ exportCount(entry.task.incompleteRows) }}
      项定义未完整补全，请人工复核。
    </p>
    <p v-if="entry.queryError" class="warning feedback" role="alert">
      {{ entry.queryError }}；查询异常不代表后台生成失败。
    </p>
    <p
      v-if="!entry.submissionPending && entry.downloadError"
      class="error feedback"
      role="alert"
    >
      {{ entry.downloadError }}；可手动重试领取，无需重新生成。
    </p>
    <p
      v-if="!entry.submissionPending && entry.downloadTriggered"
      class="feedback"
    >
      已触发浏览器下载，请查看浏览器下载列表。
    </p>
    <div v-if="!entry.submissionPending" class="task-times">
      <span>提交时间　{{ exportTime(entry.task?.createdAt) }}</span
      ><span>最近更新　{{ exportTime(entry.task?.updatedAt) }}</span>
    </div>
    <div class="task-actions">
      <ScButton
        text
        :aria-expanded="details"
        :on-click="() => (details = !details)"
        >任务详情 {{ details ? '⌃' : '⌄' }}</ScButton
      >
      <div class="action-buttons">
        <ScButton
          v-if="ready && canRegenerate"
          :disabled="busy"
          :on-click="regenerate"
          >重新生成</ScButton
        >
        <ScButton
          v-if="!ready || entry.queryError || entry.submissionPending"
          :disabled="entry.checking || entry.submitting"
          :on-click="query"
          >{{
            entry.queryError || entry.submissionPending
              ? '恢复查询'
              : '刷新状态'
          }}</ScButton
        >
        <ScButton
          v-if="ready && !entry.submissionPending"
          type="primary"
          :disabled="busy || !entry.task?.downloadReady"
          :on-click="download"
          >{{
            entry.request.exportMode === 'bundle' ? '下载ZIP' : '下载Word文档'
          }}</ScButton
        >
        <ScButton
          v-if="!ready && canRegenerate"
          type="primary"
          :disabled="busy"
          :on-click="regenerate"
          >{{
            entry.task?.status === 'failed' ? '重试生成' : '重新生成'
          }}</ScButton
        >
      </div>
    </div>
    <dl v-if="details" class="task-details">
      <div>
        <dt>
          {{
            entry.submissionPending && entry.task ? '上次任务编号' : '任务编号'
          }}
        </dt>
        <dd>{{ entry.task?.taskId || '尚未确认' }}</dd>
      </div>
      <div>
        <dt>项目标识</dt>
        <dd>{{ entry.request.subjectId }}</dd>
      </div>
      <div>
        <dt>导出范围</dt>
        <dd>{{ display.scopeLabel }}</dd>
      </div>
      <div>
        <dt>文件类型</dt>
        <dd>
          {{
            entry.request.exportMode === 'bundle'
              ? 'ZIP（两份Word文档）'
              : 'Word文档（.docx）'
          }}
        </dd>
      </div>
    </dl>
  </article>
</template>

<style scoped src="./exportTaskItem.css"></style>
