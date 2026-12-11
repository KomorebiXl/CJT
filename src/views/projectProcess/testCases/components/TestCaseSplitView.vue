<!--测试用例-左树导航 + 右侧 AI 扩写详情共享骨架（功能性里层与六个特性页共用）：
    本组件只负责范围编排（范围参数/批量任务按钮/数据获取），
    下载与任务卡片元信息见 useTestCaseScopeDownload，平铺按钮见 useTestCaseFlatButtons，
    左树见 LeftTreePanel，右栏详情见 CaseDetailPanel，功能点评审见 FunctionPointPanel-->
<script setup lang="ts">
import { ElMessage } from 'element-plus'
import { isHandledError } from '@/utils/request/handler/errorHandler'
import type {
  TestCaseAiDocSetRecord,
  TestCaseFnItemResult
} from '@/types/projectProcess/testCases'
import {
  getDocSetAPI,
  getTestCaseFnItemListAPI
} from '@/api/projectProcess/testCases-api'
import LeftTreePanel from './LeftTreePanel.vue'
import CaseDetailPanel from './CaseDetailPanel.vue'
import DocSetStepCard from './DocSetStepCard.vue'
import TestCaseVersionDialog from './TestCaseVersionDialog.vue'
import TestCaseDownloadDialog from './TestCaseDownloadDialog.vue'
import {
  useTestCaseGeneration,
  isStandardFeature,
  type CaseType,
  type GenerateMode
} from '../useTestCaseGeneration'
import { PROCESS_PROJECT_ID_KEY } from '@/constant/globalVariables'
import { sessionStorage } from '@/utils/storage'
import { getProcessProjectDetail } from '@/utils/processProject'
import type { DynamicFileColumn } from '@/types/projectProcess/projectProcessCommon'
import { useScConfirm } from '@/hooks/useScConfirmDialog.ts'
import { OperateButtonGroup } from '../../components'
import { useAiTaskStore } from '@/store/modules/ai-task-store'
import { useTestCaseScopeDownload } from './useTestCaseScopeDownload'
import { useTestCaseFlatButtons } from './useTestCaseFlatButtons'

const props = withDefaults(
  defineProps<{
    /** 特性码（功能性=1，六个特性=2..7） */
    feature: string
    /** 特性中文名（Tag 展示 / 生成确认文案 / 任务卡片与文件命名） */
    featureName: string
    /** 子特性码（功能性固定 1；六个特性不传=不限） */
    subFeature?: string
    /** 所属子系统（功能性里层传；六个特性为项目级不传） */
    subsystem?: { id: string; name: string }
    /** 显示「返回」按钮（功能性里层回外层用） */
    showBack?: boolean
  }>(),
  { showBack: false }
)

const emit = defineEmits<{
  (e: 'back'): void
}>()

const { scConfirm } = useScConfirm()
const aiTaskStore = useAiTaskStore()

/** 生成/下载共用范围参数 */
const scopeParams = computed(() => ({
  feature: props.feature,
  ...(props.subFeature ? { subFeature: props.subFeature } : {}),
  ...(props.subsystem ? { subsystem: props.subsystem.id } : {})
}))

/** 用户文档集（feature=8，2026-11-12 需求6.2）：整特性一张用例表，
 *  生成=单次 AI 步骤扩写（触发点40），不走逐项提取/生成/重新生成 */
const isDocSet = computed(() => props.feature === '8')

/** 性能效率（feature=9，2026-11-13 需求6.4）：纯规则提取（测试准备/测试策略/事务说明直取原值），无生成步骤，仅下载 */
const isPerformance = computed(() => props.feature === '9')

/** 范围名：子系统名（功能性）或特性名（六个特性），用于 Tag / 确认文案 / 文件命名 */
const scopeName = computed(() => props.subsystem?.name ?? props.featureName)

// ---- 数据获取（树 + 动态文件列） ----
const loading = ref(false)
const treeRows = ref<TestCaseFnItemResult[]>([])
const dynamicData = ref<DynamicFileColumn[]>([])
/** 当前选中行（由左树抛出） */
const currentRow = ref<TestCaseFnItemResult | null>(null)

const fetchTreeData = async () => {
  loading.value = true
  try {
    const { data } = await getTestCaseFnItemListAPI({
      // 接口实际不分页，参数类型必填分页与搜索字段，传哑参数（同 menu list 先例）；搜索改为前端树过滤
      pageNum: 1,
      pageSize: 30,
      serialNumber: '',
      item: '',
      dataType: '2',
      ...scopeParams.value
    })
    treeRows.value = data?.result?.rows ?? []
    dynamicData.value = data?.files ?? []
  } finally {
    loading.value = false
  }
}

// ---- 用户文档集：整体特性 AI 核查步骤（生成后页面直接可见，不必下载文档核对） ----
const docSetStep = ref<TestCaseAiDocSetRecord | null>(null)
const fetchDocSetStep = async () => {
  if (!isDocSet.value) return
  const detail = await getProcessProjectDetail()
  if (!detail?.id) return
  try {
    const { data } = await getDocSetAPI(String(detail.id))
    docSetStep.value = data ?? null
  } catch {
    docSetStep.value = null
  }
}

// ---- 提取/生成/下载与任务卡片元信息 ----
const getSubjectScope = async () => {
  const detail = await getProcessProjectDetail()
  if (!detail?.id) {
    ElMessage.error('未获取到项目信息')
    return null
  }
  return detail
}

/** 下载弹窗与任务卡片元信息（普通特性/子特性/子系统与文档集、性能入口共用） */
const {
  dialogVisible: downloadDialogVisible,
  downloading: downloadingCase,
  makeTaskMeta,
  openDownload,
  confirmDownload: handleDownloadSelect
} = useTestCaseScopeDownload({
  scopeParams: () => scopeParams.value,
  scopeName: () => scopeName.value,
  displayScopeName: () =>
    props.subsystem
      ? `${props.featureName} · ${props.subsystem.name}`
      : props.featureName
})

/** 当前范围提取：默认跳过未变化项；overwrite 强制重新提取。 */
const extractPending = ref(false)
let extractionActive = true
onBeforeUnmount(() => {
  extractionActive = false
})
const handleExtractAll = async (mode: GenerateMode = 'increment') => {
  if (
    extractPending.value ||
    aiTaskStore.isBusy ||
    generation.pending.value ||
    aiTaskStore.progress?.cleanupPending
  )
    return
  extractPending.value = true
  const subjectId = sessionStorage.get<string>(PROCESS_PROJECT_ID_KEY)
  const extractionScope = { ...scopeParams.value }
  const extractionScopeName = scopeName.value
  try {
    try {
      await scConfirm({
        title: mode === 'overwrite' ? '重新提取功能点' : '提示',
        message:
          mode === 'overwrite'
            ? `将重新提取「${extractionScopeName}」范围内所有测试项的功能点，不跳过已有清单。重提成功后将覆盖该项原清单及人工编辑，并使详细版和常规版 AI 用例失效，需重新生成。停止任务会作废本批已提取结果，不恢复被覆盖的旧清单。确认执行？`
            : `将对「${extractionScopeName}」提取功能点（素材未变更且已有清单的项自动跳过；说明已变更项的人工编辑将被覆盖，已有 AI 用例将失效），确认执行？`,
        confirmText: mode === 'overwrite' ? '确认重新提取' : '确认提取'
      })
    } catch {
      return
    }
    if (!extractionActive) return
    const detail = await getSubjectScope()
    if (!extractionActive || !detail) return
    if (
      !subjectId ||
      String(detail.id) !== subjectId ||
      sessionStorage.get<string>(PROCESS_PROJECT_ID_KEY) !== subjectId ||
      JSON.stringify(scopeParams.value) !== JSON.stringify(extractionScope)
    ) {
      ElMessage.error('提取范围已变化，请重新操作')
      return
    }
    await aiTaskStore.start(
      { subjectId, ...extractionScope, mode },
      makeTaskMeta(detail, extractionScopeName),
      'extract'
    )
  } catch (error) {
    if (!isHandledError(error)) {
      ElMessage.error(
        error instanceof Error ? error.message : '提取任务提交失败'
      )
    }
  } finally {
    extractPending.value = false
  }
}

/** 「生成文档集用例」：整特性一次 AI 调用扩写核查步骤（用户文档集专用，需求6.2） */
const handleGenerateDocSet = async () => {
  try {
    await scConfirm({
      title: '提示',
      message: `将基于测试对象文档与核查项清单，AI 扩写「${scopeName.value}」核查步骤（约一次调用，完成后可直接下载用例文档），确认执行？`,
      confirmText: '确认生成'
    })
  } catch {
    return
  }
  const detail = await getSubjectScope()
  if (!detail) return
  try {
    await aiTaskStore.start(
      { subjectId: String(detail.id) },
      makeTaskMeta(detail, scopeName.value),
      'docset'
    )
  } catch (error) {
    if (!isHandledError(error)) {
      ElMessage.error(
        error instanceof Error ? error.message : '生成任务提交失败'
      )
    }
  }
}

const generation = useTestCaseGeneration({
  scope: () =>
    isStandardFeature(props.feature)
      ? {
          feature: props.feature,
          featureName: props.featureName,
          subFeature: props.subFeature,
          subsystem: props.subsystem
        }
      : null,
  beforeGenerate: async () =>
    (await detailPanelRef.value?.ensureSaved()) ?? false
})
const generateDialogVisible = ref(false)
const generateMode = ref<GenerateMode>('increment')
const openGenerate = (mode: GenerateMode) => {
  if (generation.disabled.value) return
  generateMode.value = mode
  generateDialogVisible.value = true
}
const pickGenerate = (caseType: CaseType) => {
  void generation.generate({ caseType, mode: generateMode.value })
}

// 平铺按钮定义与任务进度映射抽至 useTestCaseFlatButtons（含下载防重）
const { flatButtons } = useTestCaseFlatButtons({
  showBack: () => props.showBack,
  isDocSet: () => isDocSet.value,
  isPerformance: () => isPerformance.value,
  feature: () => props.feature,
  subFeature: () => props.subFeature,
  subsystemId: () => props.subsystem?.id,
  extractPending: () => extractPending.value,
  downloading: () => downloadingCase.value,
  generationPending: () => generation.pending.value,
  generationText: () => generation.buttonText.value
})

const handleFlatClick = async (btnId: string) => {
  if (btnId === 'back') emit('back')
  if (btnId === 'extractAll') await handleExtractAll()
  if (btnId === 'reextractAll') await handleExtractAll('overwrite')
  if (btnId === 'generateAll') openGenerate('increment')
  if (btnId === 'regenerateAll') openGenerate('overwrite')
  if (btnId === 'generateDocSet') await handleGenerateDocSet()
  // 文档集、性能效率同样先选版本/内容，不再绕过下载弹窗
  if (btnId === 'downloadWord') openDownload()
}

// 任务结束后刷新树与功能点清单（不在进行中逐次刷新：避免展开状态被反复重置）
const detailPanelRef = useTemplateRef<{
  refreshFunctionPoints: () => void
  ensureSaved: () => Promise<boolean>
}>('detailPanelRef')
watch(
  () => aiTaskStore.finishSeq,
  () => {
    if (
      aiTaskStore.meta?.subjectId !==
      sessionStorage.get<string>(PROCESS_PROJECT_ID_KEY)
    )
      return
    void fetchTreeData()
    detailPanelRef.value?.refreshFunctionPoints()
    void fetchDocSetStep()
  }
)

onMounted(async () => {
  await fetchTreeData()
  void fetchDocSetStep()
  // 进入页面时探测本项目任务，真实范围与版本由服务端快照恢复。
  await generation.resume()
})
</script>

<template>
  <div class="system-details">
    <TestCaseVersionDialog
      v-model="generateDialogVisible"
      :title="
        generateMode === 'overwrite' ? '重新生成测试用例' : '生成测试用例'
      "
      :context-key="JSON.stringify(scopeParams)"
      :disabled="generation.disabled.value || extractPending"
      @select="pickGenerate"
    />
    <TestCaseDownloadDialog
      v-model="downloadDialogVisible"
      title="下载用例文档"
      :context-key="JSON.stringify(scopeParams)"
      :disabled="downloadingCase"
      @select="handleDownloadSelect"
    />
    <div class="details-header">
      <div class="header-buttons">
        <OperateButtonGroup
          :flat-buttons="flatButtons"
          @flat-click="handleFlatClick"
        />
      </div>
      <el-tag>{{ scopeName }}</el-tag>
    </div>
    <div class="details-body">
      <LeftTreePanel
        :rows="treeRows"
        :loading="loading"
        @select="currentRow = $event"
      />
      <div class="right-column">
        <!-- 用户文档集：整特性 AI 核查步骤（项目级一份，生成后此卡片直接可见） -->
        <DocSetStepCard v-if="isDocSet" :step="docSetStep" />
        <CaseDetailPanel
          ref="detailPanelRef"
          :row="currentRow"
          :dynamic-columns="dynamicData"
          :hide-ai-actions="isDocSet || isPerformance"
          @regenerated="fetchTreeData()"
          @saved="fetchTreeData()"
        />
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.system-details {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
  overflow: hidden;
}

.details-header {
  flex-shrink: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  justify-content: space-between;
  align-items: center;

  .header-buttons {
    min-width: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 20px;
  }
}

.details-body {
  flex: 1;
  min-height: 0;
  display: flex;
  gap: 12px;
  overflow: hidden;
}

/* 用户文档集右栏：步骤卡片（DocSetStepCard）+ 行级详情纵向排布 */
.right-column {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
  overflow: hidden;
}
</style>
