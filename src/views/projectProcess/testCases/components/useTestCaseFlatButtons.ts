import { Back } from '@element-plus/icons-vue'
import { useAiTaskStore } from '@/store/modules/ai-task-store'
import { PROCESS_PROJECT_ID_KEY } from '@/constant/globalVariables'
import { sessionStorage } from '@/utils/storage'

/** 平铺按钮 id（TestCaseSplitView 的 handleFlatClick 按此分发） */
export type TestCaseFlatAction =
  | 'back'
  | 'extractAll'
  | 'reextractAll'
  | 'generateAll'
  | 'regenerateAll'
  | 'generateDocSet'
  | 'downloadWord'

/**
 * 平铺按钮（提取/生成/重新生成/下载）定义与状态映射，从 TestCaseSplitView 抽出：
 * 进行中对应按钮显示进度、其余操作按钮禁用，下载中防重复点击（逻辑与拆分前一致）。
 */
export const useTestCaseFlatButtons = (options: {
  showBack: () => boolean
  isDocSet: () => boolean
  isPerformance: () => boolean
  feature: () => string
  subFeature: () => string | undefined
  subsystemId: () => string | undefined
  /** 当前范围提取/生成进行中 */
  extractPending: () => boolean
  /** 下载进行中（useTestCaseScopeDownload 的确认→下载全程忙态） */
  downloading: () => boolean
  generationPending: () => boolean
  generationText: () => string
}) => {
  const aiTaskStore = useAiTaskStore()

  const FLAT_BUTTONS = computed(() => {
    const list: Array<{
      id: TestCaseFlatAction
      name: string
      type: any
      icon?: any
      permission?: string
    }> = []
    if (options.showBack()) {
      list.push({ id: 'back', name: '返回', type: 'info', icon: Back })
    }
    if (options.isDocSet()) {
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
    if (options.isPerformance()) {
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
        (options.extractPending() ||
          aiTaskStore.isBusy ||
          options.generationPending() ||
          aiTaskStore.progress?.cleanupPending)
      ) {
        const p = aiTaskStore.progress
        const sameScope =
          p?.subjectId === sessionStorage.get<string>(PROCESS_PROJECT_ID_KEY) &&
          p?.feature === options.feature() &&
          (p?.subFeature || '') === (options.subFeature() || '') &&
          (p?.subsystem || '') === (options.subsystemId() || '')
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
              ? options.generationText()
              : btn.name,
          disabled: true
        }
      }
      if (btn.id === 'downloadWord' && options.downloading()) {
        return { ...btn, disabled: true }
      }
      return btn
    })
  )

  return { flatButtons }
}
