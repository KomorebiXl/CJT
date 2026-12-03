import { ElMessage } from 'element-plus'
import type { ScTableColumn } from '@/components/ScBaseComponents'
import type {
  TestCaseAiCase,
  TestCaseFnItemResult
} from '@/types/projectProcess/testCases'
import { regenerateAiTestCaseAPI } from '@/api/projectProcess/testCases-api'
import type { DynamicFileColumn } from '@/types/projectProcess/projectProcessCommon'
import { usePermission } from '@/components/ScBaseComponents/ScResourcePage/hooks/usePermission.ts'
import { getDictOptions } from '@/utils/dict'

export const useCaseDetailPanel = (
  props: Readonly<{
    /** 当前选中测试项（空=未选择） */
    row: TestCaseFnItemResult | null
    /** 动态文件列定义（折叠区展示） */
    dynamicColumns: DynamicFileColumn[]
    /** 隐藏单项 AI 动作（单项生成按钮+功能点面板）；用户文档集等整特性单表形态用（需求6.2） */
    hideAiActions?: boolean
  }>,
  emit: (event: 'regenerated' | 'saved') => void
) => {
  const route = useRoute()
  let active = true
  const contextKey = () =>
    JSON.stringify([route.fullPath, props.row?.id, props.row?.sourceVersion])
  onBeforeUnmount(() => {
    active = false
  })
  /** AI 扩写数据行列（编号/输入/预期结果），各特性通用 */
  const AI_DATA_COLUMNS: ScTableColumn[] = [
    { label: '编号', prop: 'no', width: 70, align: 'center' },
    { label: '输入', prop: 'input', minWidth: 180 },
    { label: '预期结果', prop: 'expected', minWidth: 220 }
  ]

  const { hasPermission } = usePermission()

  const isLeafRow = (row: TestCaseFnItemResult) =>
    String(row.titleFlag) !== '1' && !row.child?.length

  const showDetail = computed(() => !!props.row && isLeafRow(props.row))

  const dash = (v?: string | null) => (v && v.trim() ? v : '--')

  const panelTitle = computed(() =>
    props.row ? `${props.row.serialNumber} ${props.row.item}` : '未选择测试项'
  )

  const emptyDescription = computed(() => {
    if (!props.row) return '请在左侧选择测试项'
    if (!isLeafRow(props.row)) return '当前为分类行，请选择具体测试项'
    return '暂无 AI 扩写内容，可点击右上角按钮生成'
  })

  // ---- 摘要行 + 折叠详情 ----

  const detailScrollRef = useTemplateRef<HTMLDivElement>('detailScrollRef')

  /** 仅切换测试项时收起详情并回顶；同项刷新保留阅读位置。 */
  const detailExpanded = ref<string[]>([])
  watch(
    () => props.row?.id,
    async () => {
      detailExpanded.value = []
      await nextTick()
      detailScrollRef.value?.scrollTo({ top: 0 })
    }
  )

  /** 子特性码 → 标签映射（六个特性折叠区展示用；字典缺失回退码值，异步加载完自动生效） */
  const subFeatureLabels = ref<Record<string, string>>({})
  getDictOptions('sub_property')
    .then(options => {
      subFeatureLabels.value = Object.fromEntries(
        options.map(o => [o.value, o.label])
      )
    })
    .catch(() => {})

  /**
   * 折叠区共享字段：依据/测试项说明/首次与回归结果结论（问题7 对照展示）；
   * 前提条件/测试步骤/需求描述系用例级字段，随功能点用例块展示（见 effectiveCases）；
   * 子特性仅六个特性有值（功能性 subFeature=1 为占位码不显示）；
   * 动态文件字段运行时存在于行数据上，类型未声明——同动态列方案
   */
  const detailFields = computed(() => {
    const row = props.row
    const ai = row?.aiExpansion
    const fields: Array<{ label: string; value: string }> = []
    if (row?.subFeature && row.subFeature !== '1') {
      fields.push({
        label: '子特性',
        value: dash(subFeatureLabels.value[row.subFeature] || row.subFeature)
      })
    }
    fields.push(
      { label: '依据（与产品说明书的追踪关系）', value: dash(ai?.basis) },
      { label: '首次测试结果', value: dash(row?.firstResult) },
      { label: '首次结论', value: dash(row?.firstConclusion) },
      { label: '回归验证结果', value: dash(row?.regressionResult) },
      { label: '回归结论', value: dash(row?.regressionConclusion) },
      { label: '测试项说明', value: dash(row?.itemDescription) },
      { label: '备注', value: dash(row?.remark) }
    )
    const columns = props.row?.sourceFiles ?? props.dynamicColumns
    columns.forEach(d =>
      fields.push({
        label: d.name,
        value: dash((row as any)?.[d.field])
      })
    )
    return fields
  })

  // ---- 按功能点用例块 ----

  /** 有效用例列表（问题6 功能点拆分）：新结构 cases 优先；旧数据/无扩写包装为单条（原文回落） */
  const effectiveCases = computed<Array<TestCaseAiCase>>(() => {
    const row = props.row
    const ai = row?.aiExpansion
    if (ai?.cases?.length) return ai.cases
    return [
      {
        caseName: '',
        requirementDesc: ai?.requirementDesc ?? '',
        precondition: ai?.precondition ?? row?.precondition ?? '',
        step: ai?.step ?? row?.step ?? '',
        priority: ai?.priority ?? '',
        dataRows: ai?.dataRows ?? []
      }
    ]
  })

  const PRIORITY_TAG_TYPES: Record<string, 'danger' | 'warning' | 'info'> = {
    高: 'danger',
    中: 'warning',
    低: 'info'
  }

  const priorityTagType = (priority?: string) =>
    PRIORITY_TAG_TYPES[(priority || '').trim()] ?? 'info'

  /** 用例块标题：功能点名称，旧数据/未命名回落测试项名称 */
  const caseBlockTitle = (item: TestCaseAiCase) =>
    item.caseName?.trim() || props.row?.item || '未命名用例'

  // ---- 单项重新生成 ----

  /** 当前选中行可生成（叶子行且有权限） */
  const canRegenerate = computed(
    () =>
      !!props.row &&
      isLeafRow(props.row) &&
      hasPermission('acceptance:result:aiTestCase:regenerate')
  )

  const regenerating = ref(false)
  const regenerateCurrent = async () => {
    const row = props.row
    if (!row || regenerating.value) return
    const context = contextKey()
    const current = () =>
      active && context === contextKey() && row.id === props.row?.id
    regenerating.value = true
    try {
      if (!(await fpPanelRef.value?.ensureSaved()) || !current()) return
      const sourceRequest = fpPanelRef.value?.getSourceRequest()
      if (!sourceRequest || !current()) return
      const { data } = await regenerateAiTestCaseAPI(sourceRequest)
      if (!current()) return
      const item = data?.[0]
      if (!item || item.status === 3) {
        ElMessage.error(item?.message || '重新生成失败')
        return
      }
      if (item.status === 2) {
        ElMessage.warning('AI 调用失败，已按原文回填')
      } else {
        ElMessage.success('重新生成完成')
      }
      emit('regenerated')
    } finally {
      regenerating.value = false
    }
  }

  // ---- 功能点面板（任务结束后由父组件经 refreshFunctionPoints 刷新） ----
  const fpPanelRef = useTemplateRef<{
    refresh: () => Promise<void>
    ensureSaved: () => Promise<boolean>
    getSourceRequest: () =>
      | import('@/types/projectProcess/testCases').TestCaseAiRegenerateParams
      | null
  }>('fpPanelRef')

  return {
    AI_DATA_COLUMNS,
    showDetail,
    panelTitle,
    emptyDescription,
    detailExpanded,
    detailFields,
    effectiveCases,
    priorityTagType,
    caseBlockTitle,
    canRegenerate,
    regenerateCurrent,
    fpPanelRef
  }
}
