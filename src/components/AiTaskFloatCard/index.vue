<!--项目流程内任务入口与抽屉；收起不清理任务，退出流程统一检查停止状态。-->
<script setup lang="ts">
import { MagicStick } from '@element-plus/icons-vue'
import { useAiTaskStore } from '@/store/modules/ai-task-store'
import { usePermission } from '@/components/ScBaseComponents/ScResourcePage/hooks/usePermission.ts'
import { useTestCaseDownload } from '@/hooks/useTestCaseDownload'
import TestCaseDownloadDialog from '@/views/projectProcess/testCases/components/TestCaseDownloadDialog.vue'
import { useScopeStore } from '@/store/modules/scope-store'
import type { TestCaseDownloadOptions } from '@/types/projectProcess/testCases'
import { formatTaskTiming } from './taskTiming'

const aiTaskStore = useAiTaskStore()
const { hasPermission } = usePermission()

const progress = computed(() => aiTaskStore.progress)
const timingText = computed(() =>
  progress.value ? formatTaskTiming(progress.value) : ''
)
const scopeStore = useScopeStore()
const currentTask = computed(() =>
  aiTaskStore.meta?.subjectId === scopeStore.processProjectId
    ? progress.value
    : null
)
const hasFailures = computed(
  () =>
    currentTask.value?.taskType === 'extract' &&
    (currentTask.value.pendingFailed ?? currentTask.value.failed ?? 0) > 0 &&
    !!currentTask.value.taskId
)
const drawerSize = computed(() =>
  hasFailures.value ? 'min(1120px, 94vw)' : 'min(600px, 94vw)'
)
const entryStatus = computed(() => {
  if (aiTaskStore.exitPending) return '正在退出…'
  if (!currentTask.value) return '暂无任务'
  if (aiTaskStore.lostConnection) return '进度待确认'
  if (currentTask.value.cleanupPending) return '清理待重试'
  if (currentTask.value.status === 'running') return '进行中'
  if (currentTask.value.status === 'failed' || hasProblem.value) return '需处理'
  if (currentTask.value.status === 'stopped') return '已停止'
  return '已完成'
})
watch(
  () => scopeStore.processProjectId,
  subjectId => {
    aiTaskStore.drawerVisible = false
    if (subjectId) void aiTaskStore.resume(subjectId)
  },
  { immediate: true }
)

/** 卡片形态：进行中 / 失联 / 完成（含部分失败）/ 失败 / 已停止 */
const phase = computed(() => {
  if (aiTaskStore.lostConnection) return 'lost'
  const status = progress.value?.status
  if (status === 'running') return 'running'
  if (status === 'failed') return 'failed'
  if (status === 'stopped') return 'stopped'
  return 'done'
})

const hasProblem = computed(
  () =>
    (progress.value?.failed ?? 0) > 0 ||
    (progress.value?.pendingFailed ?? 0) > 0 ||
    (progress.value?.degraded ?? 0) > 0
)

/** 任务类型（generate 用例生成 / extract 功能点提取；后端快照携带） */
const isExtract = computed(() => progress.value?.taskType === 'extract')

const title = computed(() => {
  const noun = isExtract.value ? '功能点提取' : '测试用例生成'
  switch (phase.value) {
    case 'running':
      return `AI ${noun}中`
    case 'lost':
      return '进度暂时无法获取'
    case 'failed':
      return `${noun}任务失败`
    case 'stopped':
      return `${noun}已停止`
    default:
      return hasProblem.value ? `${noun}完成（部分未成功）` : `${noun}完成`
  }
})

const progressStatus = computed(() => {
  if (phase.value === 'failed') return 'exception'
  if (phase.value === 'lost' || phase.value === 'stopped') return 'warning'
  if (phase.value === 'done') return hasProblem.value ? 'warning' : 'success'
  return undefined
})

const taskStatusClass = computed(() => {
  if (
    aiTaskStore.exitPending ||
    aiTaskStore.lostConnection ||
    progress.value?.cleanupPending
  )
    return 'is-warning'
  if (phase.value === 'running') return 'is-running'
  if (phase.value === 'failed' || hasProblem.value) return 'is-danger'
  if (phase.value === 'stopped') return 'is-stopped'
  return 'is-success'
})

/** 停止：点击即发停止请求（无二次确认——确认期间的生成会随停止作废，犹豫即浪费；
 *  误触代价=重新生成，可接受；在途调用（≤并发数）跑完后完全停止） */
const handleStop = () => aiTaskStore.stop()

// ---- 下载用例文档（2026-12-04 契约）：项目与范围只取任务元数据，不被当前页面覆盖；版本可重选（初始=任务生成版本），选择不回写元数据 ----
const {
  downloading: caseDownloading,
  clearDownloadError,
  download
} = useTestCaseDownload()
const downloadVisible = ref(false)
/** 任务元数据里的下载范围快照（项目/任务/范围唯一键与弹窗初始版本来源） */
const downloadTaskParams = computed(
  () => aiTaskStore.meta?.downloadParams ?? null
)
/** 任务生成版本只有 detail/simple，作为弹窗初始版本（可重选 compact 等） */
const downloadVersion = computed(() =>
  downloadTaskParams.value?.caseType === 'simple' ? 'simple' : 'detail'
)
/** 任务唯一键含范围字段：同项目同任务但范围被改写时也关闭旧下载弹窗 */
const downloadTaskKey = computed(
  () =>
    `${aiTaskStore.meta?.subjectId ?? ''}|${aiTaskStore.meta?.taskId ?? ''}|${JSON.stringify(downloadTaskParams.value)}`
)
const openDownload = () => {
  if (!downloadTaskParams.value || caseDownloading.value) return
  clearDownloadError()
  downloadVisible.value = true
}
const confirmDownload = (options: TestCaseDownloadOptions) => {
  if (
    aiTaskStore.exitPending ||
    !hasPermission('acceptance:result:aiTestCase:download')
  )
    return
  const meta = aiTaskStore.meta
  const scope = downloadTaskParams.value
  if (!meta || !scope) return
  const scopeKey = JSON.stringify(scope)
  void download(
    {
      scope,
      fileName: meta.fileName,
      // 项目/任务/范围任一变化都不再回写旧错误；已发出的旧请求仍可完成文件下载
      isCurrent: () => {
        const current = aiTaskStore.meta
        return (
          !aiTaskStore.exitPending &&
          scopeStore.processProjectId === meta.subjectId &&
          !!current?.downloadParams &&
          current.taskId === meta.taskId &&
          current.subjectId === meta.subjectId &&
          JSON.stringify(current.downloadParams) === scopeKey
        )
      }
    },
    options
  )
}

const canDownload = computed(
  () =>
    !aiTaskStore.exitPending &&
    !isExtract.value &&
    !!downloadTaskParams.value &&
    phase.value === 'done' &&
    (progress.value?.total ?? 0) > 0 &&
    hasPermission('acceptance:result:aiTestCase:download')
)

watch(downloadTaskKey, () => {
  downloadVisible.value = false
})
</script>

<template>
  <ScButton
    v-if="scopeStore.isProcessCurrent"
    class="ai-task-entry"
    text
    :icon="MagicStick"
    :title="`AI任务：${entryStatus}`"
    :on-click="() => (aiTaskStore.drawerVisible = true)"
  >
    AI任务 <span class="ai-task-entry__status">{{ entryStatus }}</span>
  </ScButton>
  <el-drawer
    class="ai-task-drawer"
    v-if="scopeStore.isProcessCurrent"
    v-model="aiTaskStore.drawerVisible"
    title="AI任务"
    :size="drawerSize"
    append-to-body
    destroy-on-close
  >
    <div class="ai-task-project">
      <span class="ai-task-project__label">当前项目</span>
      <span class="ai-task-project__name">
        {{ scopeStore.processProject?.code }} ·
        {{ scopeStore.processProject?.name }}
      </span>
    </div>
    <el-alert
      v-if="aiTaskStore.exitPending"
      title="正在检查退出条件；确认停止后将等待在途项结束及本批清理完成"
      type="warning"
      :closable="false"
    />
    <section v-if="currentTask && progress" class="ai-task-card">
      <div class="ai-task-card__header">
        <div
          class="ai-task-card__icon-wrap"
          :class="{ 'is-running': phase === 'running' }"
        >
          <el-icon class="ai-task-card__icon"><MagicStick /></el-icon>
        </div>
        <div class="ai-task-card__heading">
          <h3 class="ai-task-card__title">{{ title }}</h3>
          <p class="ai-task-card__scope">
            {{ aiTaskStore.meta?.scopeLabel }}
          </p>
        </div>
        <span class="ai-task-card__status" :class="taskStatusClass">
          {{ entryStatus }}
        </span>
      </div>

      <div class="ai-task-card__progress">
        <div class="ai-task-card__progress-heading">
          <span>处理进度</span>
          <strong>
            {{ progress.processed ?? 0 }}
            <span>/ {{ progress.total ?? 0 }}</span>
          </strong>
        </div>
        <el-progress
          :percentage="aiTaskStore.percent"
          :status="progressStatus"
          :stroke-width="14"
          striped
          :striped-flow="phase === 'running'"
          :indeterminate="phase === 'running' && !progress.total"
          :show-text="false"
        />
        <div class="ai-task-card__progress-caption">
          <span>{{ aiTaskStore.percent }}% 完成</span>
          <span v-if="timingText">{{ timingText }}</span>
        </div>
      </div>

      <div class="ai-task-card__stats">
        <div class="ai-task-card__stat is-success">
          <span>成功</span>
          <strong>{{ progress.success ?? 0 }}</strong>
        </div>
        <div class="ai-task-card__stat is-danger">
          <span>失败</span>
          <strong>{{ progress.failed ?? 0 }}</strong>
        </div>
        <div class="ai-task-card__stat is-warning">
          <span>停止跳过</span>
          <strong>{{ progress.skipped ?? 0 }}</strong>
        </div>
        <div class="ai-task-card__stat is-neutral">
          <span>原文回填</span>
          <strong>{{ progress.degraded ?? 0 }}</strong>
        </div>
      </div>

      <div class="ai-task-card__tip" :class="taskStatusClass">
        <template v-if="phase === 'running'"
          >可以继续流程内的其他操作，任务进度将同步到顶部入口</template
        >
        <template v-else-if="phase === 'lost'"
          >任务可能仍在后台执行，网络恢复后可重试</template
        >
        <template v-else-if="phase === 'failed'">{{
          progress.message || '请稍后重试'
        }}</template>
        <template v-else-if="phase === 'stopped'">
          {{ progress.message || '已停止' }}——本批内容已作废，可重新发起生成
        </template>
        <template v-else-if="isExtract && progress.total === 0"
          >没有需要提取的测试项（素材未变更的已跳过）</template
        >
        <template v-else-if="progress.total === 0"
          >没有需要生成的测试项</template
        >
        <template v-else-if="isExtract && hasProblem"
          >有测试项提取失败，请查看失败明细，处理原因后再提取。普通提取会跳过素材未变更的成功项。</template
        >
        <template v-else-if="isExtract"
          >提取完成，可直接生成测试用例；也可先到测试项详情查看或编辑功能点清单</template
        >
        <template v-else-if="hasProblem"
          >未成功的项可进入子系统单项重新生成</template
        >
      </div>

      <div class="ai-task-card__footer">
        <ScButton
          v-if="progress.cleanupPending"
          size="small"
          type="danger"
          :disabled="
            aiTaskStore.isBusy ||
            !hasPermission('acceptance:result:aiTestCase:generate')
          "
          :on-click="handleStop"
        >
          重试作废
        </ScButton>
        <ScButton
          v-if="phase === 'lost' && !progress.cleanupPending"
          size="small"
          text
          :on-click="() => aiTaskStore.retry()"
        >
          重试
        </ScButton>
        <!-- 点击先选下载版本/内容（任务范围不可改），确认后走公共下载 hook -->
        <ScButton
          v-if="canDownload"
          size="small"
          type="success"
          :on-click="openDownload"
        >
          下载用例文档
        </ScButton>
        <ScButton
          v-if="phase === 'running'"
          size="small"
          type="danger"
          plain
          title="停止并作废本批已生成内容（在途项跑完后生效），再次生成将从头开始"
          :disabled="
            aiTaskStore.exitPending ||
            !hasPermission('acceptance:result:aiTestCase:generate')
          "
          :on-click="handleStop"
        >
          停止
        </ScButton>
      </div>
      <FunctionPointFailuresPanel
        v-if="hasFailures && aiTaskStore.meta && progress.taskId"
        class="ai-task-card__failures"
        :key="`${progress.taskId}:${aiTaskStore.finishSeq}`"
        :subject-id="aiTaskStore.meta.subjectId"
        :task-id="progress.taskId"
        :scope-label="aiTaskStore.meta.scopeLabel"
        :task-meta="aiTaskStore.meta"
      />
    </section>
    <el-empty v-else description="当前项目暂无 AI 任务" />
  </el-drawer>
  <TestCaseDownloadDialog
    v-model="downloadVisible"
    title="下载用例文档"
    :default-version="downloadVersion"
    :context-key="downloadTaskKey"
    :disabled="caseDownloading"
    @select="confirmDownload"
  />
</template>

<style scoped lang="scss">
@use './ai-task-float-card.scss';
</style>
