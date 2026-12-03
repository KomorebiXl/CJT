import { ElMessage } from 'element-plus'
import type {
  AiFunctionPoint,
  FunctionPointEditorProps
} from '@/types/projectProcess/testCases'
import {
  extractFunctionPointsSyncAPI,
  getFunctionPointSourceAPI,
  saveFunctionPointSourceAPI
} from '@/api/projectProcess/testCases-api'
import { useScConfirm } from '@/hooks/useScConfirmDialog.ts'

export const useFunctionPointEditor = (
  props: Readonly<FunctionPointEditorProps>,
  emit: (event: 'saved') => void
) => {
  const { scConfirm } = useScConfirm()

  const route = useRoute()
  const identity = computed(() => props.itemRef ?? props.resultId)
  const sourceVersion = ref<string>()
  const sourceConflict = ref(false)
  const target = () =>
    props.itemRef ? { itemRef: props.itemRef } : { resultId: identity.value! }
  const contextKey = () => JSON.stringify([route.fullPath, identity.value])
  type ReviewPoint = AiFunctionPoint & { localKey: number }
  const fpPoints = ref<ReviewPoint[]>([])
  const fpLoading = ref(false)
  const fpExtracting = ref(false)
  const fpExtractionError = ref('')
  const fpSaving = ref(false)
  const fpDirty = ref(false)
  const loadedResultId = ref<string>()
  let contextVersion = 0
  let requestVersion = 0
  let extractionVersion = 0
  let savedPoints: AiFunctionPoint[] = []
  let savedResultId: string | undefined
  let saveQueue: Promise<unknown> = Promise.resolve()
  let pendingSaves = 0
  let localKey = 0
  const clonePoints = (
    points: (AiFunctionPoint & { localKey?: number })[]
  ): ReviewPoint[] =>
    points.map(point => ({ ...point, localKey: point.localKey ?? ++localKey }))
  const fpBusy = computed(
    () => fpLoading.value || fpExtracting.value || fpSaving.value
  )

  const FP_REMOVE_REASONS = [
    '性能约束',
    '安全要求',
    '兼容性要求',
    '可靠性要求',
    '其他非功能'
  ]

  const fpFunctionPoints = computed(() =>
    fpPoints.value.filter(p => p.pointType === '1')
  )
  const fpRemoved = computed(() =>
    fpPoints.value.filter(p => p.pointType === '0')
  )

  const fetchFunctionPoints = async () => {
    const resultId = identity.value
    const context = ++contextVersion
    const request = ++requestVersion
    const savedIds = new Set(
      savedResultId === resultId
        ? savedPoints.flatMap(point => (point.id ? [point.id] : []))
        : []
    )
    if (savedResultId !== resultId) {
      savedPoints = []
      savedResultId = undefined
    }
    loadedResultId.value = undefined
    fpPoints.value = []
    fpDirty.value = false
    fpLoading.value = false
    fpExtracting.value = false
    extractionVersion += 1
    if (!resultId) return
    fpLoading.value = true
    try {
      const { data } = await getFunctionPointSourceAPI(target())
      if (
        context !== contextVersion ||
        request !== requestVersion ||
        resultId !== identity.value
      )
        return
      sourceVersion.value = data.sourceVersion
      if (sourceConflict.value) fpExtractionError.value = ''
      sourceConflict.value = false
      savedPoints = clonePoints(data.items ?? [])
      savedResultId = resultId
      fpPoints.value = clonePoints(savedPoints)
      loadedResultId.value = resultId
      if (
        fpPoints.value.some(
          point =>
            point.pointType === '1' && point.id && !savedIds.has(point.id)
        )
      ) {
        fpExtractionError.value = ''
      }
    } catch {
      if (context === contextVersion && request === requestVersion) {
        fpPoints.value = []
      }
    } finally {
      if (context === contextVersion && request === requestVersion) {
        fpLoading.value = false
      }
    }
  }

  watch(
    () => [contextKey(), props.sourceVersion],
    (next, previous) => {
      if (previous?.[0] === next[0] && fpDirty.value) {
        contextVersion += 1
        requestVersion += 1
        sourceConflict.value = true
        fpExtractionError.value =
          '测试项来源或素材已更新，未保存草稿已保留；请复制需要的内容后点击刷新，再基于最新素材编辑'
        return
      }
      fpExtractionError.value = ''
      void fetchFunctionPoints()
    },
    { immediate: true, flush: 'sync' }
  )
  onBeforeUnmount(() => {
    contextVersion += 1
  })

  /** 捕获所属测试项；保存完成前禁止继续编辑，服务端校验完整清单快照。 */
  const persist = () => {
    const resultId = loadedResultId.value
    const context = contextVersion
    if (
      !resultId ||
      resultId !== identity.value ||
      sourceConflict.value ||
      fpLoading.value ||
      fpExtracting.value
    )
      return Promise.resolve(false)
    pendingSaves += 1
    fpSaving.value = true
    const operation = saveQueue.then(async () => {
      if (context !== contextVersion || resultId !== identity.value)
        return false
      const draft = clonePoints(fpPoints.value)
      if (draft.some(point => !point.name?.trim())) {
        ElMessage.warning('存在未填写名称的条目，请填写后再保存')
        return false
      }
      try {
        const { data } = await saveFunctionPointSourceAPI({
          ...target(),
          expectedSourceVersion: sourceVersion.value,
          expectedIds: savedPoints.flatMap(point =>
            point.id ? [point.id] : []
          ),
          items: draft
        })
        if (context !== contextVersion || resultId !== identity.value)
          return false
        sourceVersion.value = data.sourceVersion
        sourceConflict.value = false
        savedPoints = data.items.map(point => ({
          ...point,
          localKey: draft[point.sort ?? -1]?.localKey
        }))
        fpPoints.value = clonePoints(savedPoints)
        fpDirty.value = false
        emit('saved')
        ElMessage.success('功能点已保存，后续生成将使用保存后的清单')
        return true
      } catch {
        if (context === contextVersion) {
          ElMessage.error(
            '功能点保存失败，草稿已保留；清单冲突时请刷新后重新编辑'
          )
          fpDirty.value = true
        }
        return false
      }
    })
    saveQueue = operation.finally(() => {
      pendingSaves -= 1
      fpSaving.value = pendingSaves > 0
    })
    return operation
  }

  const editPoint = () => {
    fpDirty.value = true
  }

  /** 无选中项不阻止范围生成；有草稿时明确保存并生成，取消或失败均阻止提交。 */
  const ensureSaved = async () => {
    const context = contextVersion
    const resultId = identity.value
    await saveQueue
    if (context !== contextVersion || resultId !== identity.value) return false
    if (!resultId) return true
    if (!loadedResultId.value || fpBusy.value || sourceConflict.value) {
      ElMessage.warning('功能点清单正在处理或加载失败，请稍后重试')
      return false
    }
    if (fpDirty.value) {
      try {
        await scConfirm({
          title: '保存功能点修改',
          message: '存在未保存的功能点修改，是否保存后生成？',
          confirmText: '保存并生成',
          cancelText: '取消'
        })
      } catch {
        return false
      }
      if (
        context !== contextVersion ||
        resultId !== identity.value ||
        fpBusy.value
      )
        return false
      return persist()
    }
    return true
  }

  const refresh = async () => {
    await saveQueue
    if (fpDirty.value) {
      ElMessage.warning(
        '有未保存的功能点编辑，已保留草稿；可保存或点击刷新放弃编辑'
      )
      return
    }
    await fetchFunctionPoints()
  }

  const reloadCurrent = async () => {
    if (fpBusy.value) return
    if (fpDirty.value) {
      const context = contextVersion
      try {
        await scConfirm({
          title: '提示',
          message: '刷新将放弃未保存的编辑，确认刷新？',
          confirmText: '确认刷新'
        })
      } catch {
        return
      }
      if (context !== contextVersion) return
    }
    await fetchFunctionPoints()
  }

  /** 单项 AI 提取；明确告知人工编辑将被覆盖。 */
  const extractCurrent = async () => {
    const resultId = loadedResultId.value
    const context = contextVersion
    if (!resultId || fpBusy.value || sourceConflict.value) return
    try {
      await scConfirm({
        title: '提示',
        message:
          '将重新提取该测试项的功能点，覆盖当前清单及人工编辑，并使该项已有用例失效，是否继续？',
        confirmText: '确认提取'
      })
    } catch {
      return
    }
    if (context !== contextVersion || resultId !== identity.value) return
    fpExtracting.value = true
    fpExtractionError.value = ''
    const extraction = ++extractionVersion
    try {
      const { data } = await extractFunctionPointsSyncAPI({
        ...(props.itemRef
          ? {
              itemRefs: [props.itemRef],
              expectedSourceVersions: { [props.itemRef]: sourceVersion.value! }
            }
          : { resultIds: [resultId] })
      })
      if (context !== contextVersion || resultId !== identity.value) return
      const item = data?.[0]
      if (!item || item.status === 3) {
        fpExtractionError.value =
          item?.message || '功能点提取失败，服务未返回具体原因'
        return
      }
      ElMessage.success(
        '功能点提取完成，有效清单可直接生成用例，也可先编辑保存'
      )
      await fetchFunctionPoints()
      emit('saved')
    } catch (failure) {
      if (context !== contextVersion || resultId !== identity.value) return
      const reason = failure as { msg?: string; message?: string }
      fpExtractionError.value =
        reason.msg || reason.message || '功能点提取失败，请稍后重试'
    } finally {
      if (extraction === extractionVersion) fpExtracting.value = false
    }
  }

  const addFpPoint = () => {
    if (fpBusy.value || !loadedResultId.value) return
    fpPoints.value.push({
      localKey: ++localKey,
      name: '',
      description: '',
      pointType: '1',
      status: '0'
    })
    fpDirty.value = true
  }

  /** 剔除、恢复、删除均编辑草稿，统一点击保存后生效。 */
  const removePoint = (point: ReviewPoint) => {
    if (fpBusy.value) return
    point.pointType = '0'
    point.status = '2'
    if (!point.removeReason) point.removeReason = '其他非功能'
    editPoint()
  }

  const moveToFp = (point: ReviewPoint) => {
    if (fpBusy.value) return
    point.pointType = '1'
    point.status = '0'
    point.removeReason = undefined
    editPoint()
  }

  const deleteFp = (point: ReviewPoint) => {
    if (fpBusy.value) return
    const index = fpPoints.value.findIndex(
      item => item.localKey === point.localKey
    )
    if (index >= 0) fpPoints.value.splice(index, 1)
    editPoint()
  }

  const getSourceRequest = () => {
    if (sourceConflict.value || !loadedResultId.value) return null
    if (props.itemRef) {
      return sourceVersion.value
        ? {
            itemRefs: [props.itemRef],
            expectedSourceVersions: { [props.itemRef]: sourceVersion.value }
          }
        : null
    }
    return { resultIds: [identity.value!] }
  }
  return {
    fpPoints,
    fpLoading,
    fpExtracting,
    fpExtractionError,
    fpDirty,
    loadedResultId,
    fpBusy,
    sourceConflict,
    FP_REMOVE_REASONS,
    fpFunctionPoints,
    fpRemoved,
    persist,
    extractCurrent,
    addFpPoint,
    reloadCurrent,
    editPoint,
    removePoint,
    moveToFp,
    deleteFp,
    refresh,
    ensureSaved,
    getSourceRequest
  }
}
