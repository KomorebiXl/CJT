import { ElMessage } from 'element-plus'
import { isHandledError } from '@/utils/request/handler/errorHandler'
import { Back } from '@element-plus/icons-vue'
import type {
  TestCaseAiDocSetRecord,
  TestCaseDownloadSelection
} from '@/types/projectProcess/testCases'
import {
  getTestCaseDownloadParams,
  getTestCaseDownloadFiles
} from '../testCaseDownload.config'
import {
  downloadAiTestCaseAPI,
  getDocSetAPI
} from '@/api/projectProcess/testCases-api'
import {
  useTestCaseGeneration,
  isStandardFeature,
  type CaseType,
  type GenerateMode
} from '../useTestCaseGeneration'
import { PROCESS_PROJECT_ID_KEY } from '@/constant/globalVariables'
import { sessionStorage } from '@/utils/storage'
import { downloadFile } from '@/utils/file'
import { getProcessProjectDetail } from '@/utils/processProject'
import { useScConfirm } from '@/hooks/useScConfirmDialog.ts'
import { useAiTaskStore } from '@/store/modules/ai-task-store'

import type { TestCaseSplitViewProps } from '@/types/projectProcess/testCases'
import { useTestCaseSource } from './useTestCaseSource'

export const useTestCaseSplitView = (
  props: Readonly<TestCaseSplitViewProps>,
  emit: (event: 'back') => void
) => {
  const { scConfirm } = useScConfirm()
  const aiTaskStore = useAiTaskStore()
  const downloadRoute = useRoute()

  /** 生成/下载共用范围参数 */
  const scopeParams = computed(() => ({
    feature: props.feature,
    ...(props.subFeature ? { subFeature: props.subFeature } : {}),
    ...(props.subsystem ? { subsystem: props.subsystem.id } : {})
  }))
  let downloadRevision = 0
  watch(
    () => [downloadRoute.fullPath, JSON.stringify(scopeParams.value)],
    () => downloadRevision++,
    { flush: 'sync' }
  )

  /** 用户文档集（feature=8，2026-11-12 需求6.2）：整特性一张用例表，
   *  生成=单次 AI 步骤扩写（触发点40），不走逐项提取/生成/重新生成 */
  const isDocSet = computed(() => props.feature === '8')

  /** 性能效率（feature=9，2026-11-13 需求6.4）：纯规则提取（测试准备/测试策略/事务说明直取原值），无生成步骤，仅下载 */
  const isPerformance = computed(() => props.feature === '9')

  /** 范围名：子系统名（功能性）或特性名（六个特性），用于 Tag / 确认文案 / 文件命名 */
  const scopeName = computed(() => props.subsystem?.name ?? props.featureName)

  /** 右下角任务卡片元信息（scopeName 传空 = 来源不明恢复，范围按本页特性维度） */
  const makeTaskMeta = (
    project: { id: number | string; code: string; name: string },
    scope?: string
  ) => ({
    subjectId: String(project.id),
    scopeLabel: `${project.name} · ${scope ?? '全部子系统'}`,
    downloadParams: {
      subjectId: String(project.id),
      ...scopeParams.value
    },
    fileName: scope
      ? `测试用例-${project.code}-${scope}.docx`
      : `测试用例-${project.code}.docx`
  })

  // ---- Source loading is shared with the view, with request/context guards. ----
  const {
    loading,
    treeRows,
    dynamicData,
    currentRow,
    fetchTreeData,
    contextKey
  } = useTestCaseSource(props)

  // ---- 用户文档集：整体特性 AI 核查步骤（生成后页面直接可见，不必下载文档核对） ----
  const docSetStep = ref<TestCaseAiDocSetRecord | null>(null)
  let docSetRequest = 0
  const fetchDocSetStep = async () => {
    if (!isDocSet.value) return
    const request = ++docSetRequest
    const context = contextKey()
    const detail = await getProcessProjectDetail()
    if (!detail?.id || context !== contextKey() || !extractionActive) return
    try {
      const { data } = await getDocSetAPI(String(detail.id))
      if (
        request !== docSetRequest ||
        context !== contextKey() ||
        !extractionActive
      )
        return
      docSetStep.value = data ?? null
    } catch {
      if (
        request === docSetRequest &&
        context === contextKey() &&
        extractionActive
      )
        docSetStep.value = null
    }
  }

  // ---- 平铺按钮（提取/生成/重新生成/下载） ----
  const getSubjectScope = async () => {
    const detail = await getProcessProjectDetail()
    if (!detail?.id) {
      ElMessage.error('未获取到项目信息')
      return null
    }
    return detail
  }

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
    const extractionContext = contextKey()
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
      if (!extractionActive || extractionContext !== contextKey()) return
      const detail = await getSubjectScope()
      if (!extractionActive || !detail || extractionContext !== contextKey())
        return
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
    const context = contextKey()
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
    if (!detail || !extractionActive || context !== contextKey()) return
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
  const downloadDialogVisible = ref(false)
  const generateMode = ref<GenerateMode>('increment')
  const openGenerate = (mode: GenerateMode) => {
    if (generation.disabled.value) return
    generateMode.value = mode
    generateDialogVisible.value = true
  }
  const pickGenerate = (caseType: CaseType) => {
    void generation.generate({ caseType, mode: generateMode.value })
  }
  const openDownload = () => {
    if (isDocSet.value || isPerformance.value)
      void handleDownloadWord({
        scope: 'current',
        caseType: 'detail',
        format: 'word'
      })
    else downloadDialogVisible.value = true
  }

  const downloading = ref(false)
  const handleDownloadWord = async (selection: TestCaseDownloadSelection) => {
    if (downloading.value || selection.scope !== 'current') return false
    downloading.value = true
    const subjectId = sessionStorage.get<string>(PROCESS_PROJECT_ID_KEY)
    const downloadScope = { ...scopeParams.value }
    const downloadScopeName = scopeName.value
    const directDownload = isDocSet.value || isPerformance.value
    const downloadPath = downloadRoute.fullPath
    const revision = downloadRevision
    const isCurrent = () =>
      extractionActive &&
      revision === downloadRevision &&
      sessionStorage.get<string>(PROCESS_PROJECT_ID_KEY) === subjectId &&
      downloadRoute.fullPath === downloadPath &&
      JSON.stringify(scopeParams.value) === JSON.stringify(downloadScope)
    try {
      const detail = await getProcessProjectDetail()
      if (!subjectId || !detail || String(detail.id) !== subjectId)
        throw new Error('未获取到点击时的项目信息')
      if (!isCurrent()) return false
      const response = await downloadAiTestCaseAPI({
        subjectId,
        ...downloadScope,
        ...getTestCaseDownloadParams(selection)
      })
      if (!isCurrent()) return false
      await downloadFile(
        response,
        directDownload
          ? `测试用例-${detail.code}-${downloadScopeName}.docx`
          : getTestCaseDownloadFiles(selection, downloadScopeName, detail.code)
              .download
      )
      return true
    } catch (error) {
      if (isCurrent() && !isHandledError(error)) {
        ElMessage.error(
          error instanceof Error
            ? error.message
            : '用例文档下载失败，请稍后重试'
        )
      }
      return false
    } finally {
      downloading.value = false
    }
  }

  const FLAT_BUTTONS = computed(() => {
    const list: Array<{
      id: string
      name: string
      type: any
      icon?: any
      permission?: string
    }> = []
    if (props.showBack) {
      list.push({ id: 'back', name: '返回', type: 'info', icon: Back })
    }
    if (isDocSet.value) {
      // 用户文档集：整特性单表语义，仅单次步骤生成 + 下载
      list.push(
        {
          id: 'generateDocSet',
          name: '生成文档集用例',
          type: 'primary',
          permission: 'acceptance:result:aiTestCase:generate'
        },
        {
          id: 'downloadWord',
          name: '下载用例文档',
          type: 'success',
          permission: 'acceptance:result:aiTestCase:download'
        }
      )
      return list
    }
    if (isPerformance.value) {
      // 性能效率：纯规则提取（无生成步骤），仅下载
      list.push({
        id: 'downloadWord',
        name: '下载用例文档',
        type: 'success',
        permission: 'acceptance:result:aiTestCase:download'
      })
      return list
    }
    list.push(
      {
        id: 'extractAll',
        name: '提取功能点',
        type: 'primary',
        permission: 'acceptance:result:aiTestCase:generate'
      },
      {
        id: 'reextractAll',
        name: '重新提取功能点',
        type: 'warning',
        permission: 'acceptance:result:aiTestCase:generate'
      },
      {
        id: 'generateAll',
        name: '生成测试用例',
        type: 'primary',
        permission: 'acceptance:result:aiTestCase:generate'
      },
      {
        id: 'regenerateAll',
        name: '重新生成',
        type: 'warning',
        permission: 'acceptance:result:aiTestCase:generate'
      },
      {
        id: 'downloadWord',
        name: '下载用例文档',
        type: 'success',
        permission: 'acceptance:result:aiTestCase:download'
      }
    )
    return list
  })

  // 平铺按钮随任务状态更新：进行中对应按钮显示进度、其余操作按钮禁用，下载中防重复点击
  const flatButtons = computed(() =>
    FLAT_BUTTONS.value.map(btn => {
      const isAction = [
        'extractAll',
        'reextractAll',
        'generateAll',
        'regenerateAll',
        'generateDocSet'
      ].includes(btn.id)
      if (
        isAction &&
        (extractPending.value ||
          aiTaskStore.isBusy ||
          generation.pending.value ||
          aiTaskStore.progress?.cleanupPending)
      ) {
        const p = aiTaskStore.progress
        const sameScope =
          p?.subjectId === sessionStorage.get<string>(PROCESS_PROJECT_ID_KEY) &&
          p?.feature === props.feature &&
          (p?.subFeature || '') === (props.subFeature || '') &&
          (p?.subsystem || '') === (props.subsystem?.id || '')
        const showTaskProgress =
          aiTaskStore.isRunning &&
          sameScope &&
          ((btn.id === 'extractAll' && p?.taskType === 'extract') ||
            (btn.id === 'generateDocSet' && p?.taskType !== 'extract'))
        return {
          ...btn,
          name: showTaskProgress
            ? `${p?.taskType === 'extract' ? '提取' : '生成'}中 ${p?.processed ?? 0}/${p?.total ?? 0}`
            : btn.id === 'generateAll'
              ? generation.buttonText.value
              : btn.name,
          disabled: true
        }
      }
      if (btn.id === 'downloadWord' && downloading.value) {
        return { ...btn, disabled: true }
      }
      return btn
    })
  )

  const handleFlatClick = async (btnId: string) => {
    if (btnId === 'back') emit('back')
    if (btnId === 'extractAll') await handleExtractAll()
    if (btnId === 'reextractAll') await handleExtractAll('overwrite')
    if (btnId === 'generateAll') openGenerate('increment')
    if (btnId === 'regenerateAll') openGenerate('overwrite')
    if (btnId === 'generateDocSet') await handleGenerateDocSet()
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

  return {
    scopeParams,
    isDocSet,
    isPerformance,
    scopeName,
    loading,
    treeRows,
    dynamicData,
    currentRow,
    fetchTreeData,
    docSetStep,
    generation,
    extractPending,
    generateDialogVisible,
    downloadDialogVisible,
    generateMode,
    downloading,
    pickGenerate,
    handleDownloadWord,
    flatButtons,
    handleFlatClick
  }
}
