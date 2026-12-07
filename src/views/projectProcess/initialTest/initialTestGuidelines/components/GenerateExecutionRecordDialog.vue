<script setup lang="ts">
import { getProcessProjectDetail } from '@/utils/processProject'
import { useExecutionRecordTaskStore } from '@/store/modules/execution-record-task-store'
import { WarningFilled } from '@element-plus/icons-vue'

defineOptions({ name: 'GenerateExecutionRecordDialog' })
const visible = defineModel<boolean>({ required: true })
const tasks = useExecutionRecordTaskStore()
const route = useRoute()
const countdown = ref(5)
const confirmAgain = ref(false)
const opening = ref(false)
const openError = ref('')
let timer: ReturnType<typeof setInterval> | undefined
let lifecycle = 0

const confirming = computed(() => !tasks.task || confirmAgain.value)
const canStart = computed(
  () =>
    tasks.known &&
    !tasks.active &&
    !tasks.submitting &&
    !tasks.downloading &&
    !openError.value &&
    !tasks.checking &&
    !opening.value &&
    countdown.value === 0
)
const clearCountdown = () => {
  if (timer !== undefined) clearInterval(timer)
  timer = undefined
}
const beginCountdown = () => {
  clearCountdown()
  countdown.value = 5
  timer = setInterval(() => {
    countdown.value--
    if (countdown.value <= 0) clearCountdown()
  }, 1000)
}
const close = () => {
  lifecycle++
  clearCountdown()
  tasks.detach()
  visible.value = false
}
const handleOpen = async () => {
  tasks.prepare()
  const ticket = ++lifecycle
  confirmAgain.value = false
  openError.value = ''
  opening.value = true
  beginCountdown()
  try {
    const detail = await getProcessProjectDetail()
    if (ticket !== lifecycle || !visible.value) return
    if (!detail) {
      openError.value = '无法获取当前项目，请重新查询'
      return
    }
    await tasks.observe(String(detail.id))
  } catch {
    if (ticket === lifecycle) openError.value = '无法恢复任务状态，请重新查询'
  } finally {
    if (ticket === lifecycle) opening.value = false
  }
}
const handleConfirm = async () => {
  if (!canStart.value) return
  await tasks.start()
  if (tasks.active || tasks.task?.status === 'ready') confirmAgain.value = false
}
const regenerate = () => {
  confirmAgain.value = true
  beginCountdown()
}
const handleClosed = () => {
  lifecycle++
  clearCountdown()
  tasks.detach()
}
watch(() => route.fullPath, close)
onUnmounted(handleClosed)
</script>

<template>
  <ScDialog
    v-model="visible"
    title="生成执行记录表"
    dialog-width="520px"
    auto-height
    :close-on-click-modal="false"
    align-center
    @open="handleOpen"
    @cancel="handleClosed"
    @closed="handleClosed"
  >
    <div v-if="opening || tasks.checking" class="status-body">
      正在查询当前项目的生成任务…
    </div>
    <div v-else-if="confirming" class="confirm-body">
      <el-icon :size="28" class="warn-icon"><WarningFilled /></el-icon>
      <div>
        <p class="confirm-title">
          生成执行记录表将清空并重建原有记录表数据，是否继续？
        </p>
        <p class="hint">
          功能性至维护性（1～7）的有效测试项将由 AI 补全前提条件和测试步骤。
          合并项目使用用例名称与说明／预期结果，分列项目还使用已启用的需求来源。
          无依据及未完成项会列入 ZIP 中的生成说明.txt。
        </p>
        <p class="hint">
          大项目可能耗时较长。任务启动后可关闭弹窗，稍后重新打开查看进度并下载。
        </p>
      </div>
    </div>
    <div v-else-if="tasks.task" class="status-body" aria-live="polite">
      <p class="status-title">{{ tasks.task.phase }}</p>
      <template v-if="tasks.active">
        <p>已处理 {{ tasks.task.completedBatches }} 批 AI 请求</p>
        <p class="hint">正在后台生成，可关闭弹窗，稍后重新打开查看。</p>
      </template>
      <template v-else-if="tasks.task.status === 'ready'">
        <p>{{ tasks.task.fileName }}</p>
        <p class="hint">
          {{
            tasks.downloadTriggered
              ? '已触发浏览器下载，请查看下载记录；也可以再次下载。'
              : '文件已就绪，可以下载。'
          }}
          文件保留 24 小时，请留意 ZIP 中的生成说明.txt。
        </p>
      </template>
      <p v-else class="error-text">{{ tasks.task.message }}</p>
      <p class="task-id">任务编号：{{ tasks.task.taskId }}</p>
    </div>
    <p v-if="openError || tasks.queryError" class="error-text" role="alert">
      {{ openError || tasks.queryError }}
    </p>
    <p v-if="tasks.downloadError" class="error-text" role="alert">
      {{ tasks.downloadError }}；请重新查询状态，文件仍有效时可直接重试下载。
    </p>
    <template #footer>
      <ScButton @click="close">关闭</ScButton>
      <ScButton
        v-if="!opening"
        :disabled="tasks.submitting || tasks.checking"
        @click="handleOpen"
      >
        重新查询
      </ScButton>
      <ScButton
        v-if="confirming"
        type="primary"
        :disabled="!canStart"
        @click="handleConfirm"
      >
        确定生成<span v-if="countdown > 0">（{{ countdown }}s）</span>
      </ScButton>
      <template v-else>
        <ScButton
          v-if="tasks.task?.status === 'ready' && tasks.task.downloadReady"
          type="primary"
          :disabled="tasks.downloading"
          @click="tasks.download"
        >
          下载 ZIP
        </ScButton>
        <ScButton
          v-if="tasks.known && !tasks.active"
          :disabled="tasks.downloading"
          type="warning"
          @click="regenerate"
        >
          重新生成
        </ScButton>
      </template>
    </template>
  </ScDialog>
</template>

<style lang="scss" scoped>
.confirm-body {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}
.warn-icon {
  flex-shrink: 0;
  color: var(--el-color-warning);
}
.confirm-title,
.status-title {
  margin-top: 0;
  font-weight: 600;
}
.status-body {
  padding: 8px 0;
  overflow-wrap: anywhere;
}
.hint,
.task-id {
  color: var(--el-text-color-secondary);
  line-height: 1.7;
  font-size: 13px;
}
.error-text {
  color: var(--el-color-danger);
  overflow-wrap: anywhere;
}
</style>
