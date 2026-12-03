import type {
  TestCaseFnItemResult,
  TestCaseSplitViewProps
} from '@/types/projectProcess/testCases'
import type { DynamicFileColumn } from '@/types/projectProcess/projectProcessCommon'
import {
  getTestCaseFnItemListAPI,
  getTestCaseSourceItemsAPI
} from '@/api/projectProcess/testCases-api'
import { sessionStorage } from '@/utils/storage'
import { PROCESS_PROJECT_ID_KEY } from '@/constant/globalVariables'

/** A list response can only update the project, route and scope that requested it. */
export const useTestCaseSource = (props: Readonly<TestCaseSplitViewProps>) => {
  const route = useRoute()
  const loading = ref(false)
  const treeRows = ref<TestCaseFnItemResult[]>([])
  const dynamicData = ref<DynamicFileColumn[]>([])
  const currentRow = ref<TestCaseFnItemResult | null>(null)
  const contextKey = () =>
    JSON.stringify([
      route.fullPath,
      sessionStorage.get<string>(PROCESS_PROJECT_ID_KEY),
      props.feature,
      props.subFeature,
      props.subsystem?.id
    ])
  let sequence = 0
  let disposed = false
  let mounted = false
  const fetchTreeData = async () => {
    const request = ++sequence
    const context = contextKey()
    const subjectId = sessionStorage.get<string>(PROCESS_PROJECT_ID_KEY)
    if (!subjectId) return
    const scope = {
      feature: props.feature,
      ...(props.subFeature ? { subFeature: props.subFeature } : {}),
      ...(props.subsystem ? { subsystem: props.subsystem.id } : {})
    }
    loading.value = true
    try {
      const { data } = /^[1-7]$/.test(scope.feature)
        ? await getTestCaseSourceItemsAPI({ subjectId, ...scope })
        : await getTestCaseFnItemListAPI({
            pageNum: 1,
            pageSize: 30,
            serialNumber: '',
            item: '',
            dataType: '2',
            ...scope
          })
      if (disposed || request !== sequence || context !== contextKey()) return
      treeRows.value = data?.result?.rows ?? []
      dynamicData.value = data?.files ?? []
    } finally {
      if (!disposed && request === sequence && context === contextKey())
        loading.value = false
    }
  }
  watch(
    contextKey,
    () => {
      sequence += 1
      treeRows.value = []
      dynamicData.value = []
      currentRow.value = null
      loading.value = false
      if (mounted) void fetchTreeData()
    },
    { flush: 'sync' }
  )
  onMounted(() => {
    mounted = true
  })
  onBeforeUnmount(() => {
    disposed = true
    sequence += 1
  })
  return {
    loading,
    treeRows,
    dynamicData,
    currentRow,
    fetchTreeData,
    contextKey
  }
}
