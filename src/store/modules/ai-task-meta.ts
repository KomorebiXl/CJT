import type {
  TestCaseAiDownloadParams,
  TestCaseAiTaskProgress
} from '@/types/projectProcess/testCases'

/** 范围信息不足时的兜底文案（快照不可信且无提交参数） */
export const INSUFFICIENT_SCOPE_LABEL =
  '任务范围信息不足，请回原范围选择版本下载'

/** 任务元信息：刷新页面后据此恢复轮询与「下载用例文档」入口（存 sessionStorage）。
 *  downloadParams 只承载项目与范围 + 生成版本（detail/simple），供下载弹窗取默认版本；
 *  实际下载参数由用户本次选择构建，此处旧版本/导出模式不得污染。 */
export type AiTaskMeta = {
  subjectId: string
  taskId?: string
  /** 范围说明，如「全部子系统」或子系统名 */
  scopeLabel: string
  /** 完成后下载用例文档所用范围（与本次生成范围一致） */
  downloadParams: TestCaseAiDownloadParams | null
  /** 下载文件名主体（版本标记由下载命名 helper 追加并消重） */
  fileName: string
}

/** 发起时按 taskId 登记的范围标签（localStorage），恢复兜底避免「项目+长ID」丑标签（2026-11-18 反馈2） */
export type AiTaskLabelSnapshot = {
  scopeLabel?: string
  fileName?: string
}

const featureNames: Record<string, string> = {
  '1': '功能性',
  '2': '信息安全性',
  '3': '兼容性',
  '4': '可靠性',
  '5': '易用性',
  '6': '可移植性',
  '7': '维护性',
  '8': '用户文档集',
  '9': '性能效率'
}

/** 恢复范围只信服务端任务快照；旧快照可以看进度，但不能猜测下载版本/范围。
 *  remembered 为发起时登记的范围标签，由调用方按 taskId+项目读取后传入。 */
export const resolveAiTaskMeta = (
  data: TestCaseAiTaskProgress,
  subjectId: string,
  displayMeta?: AiTaskMeta,
  submitted?: TestCaseAiDownloadParams,
  remembered?: AiTaskLabelSnapshot | null
): AiTaskMeta => {
  // 提取任务无版本语义：不提供下载参数，范围文案也不拼版本（2026-11-18 反馈2）
  const isExtract = data.taskType === 'extract'
  // 生成版本只有 detail/simple；compact 等下载专用版本不能借任务元数据回填。
  const trusted =
    data.subjectId === subjectId &&
    !!data.taskId &&
    (data.scope === 'allFeatures' || !!data.feature) &&
    (data.caseType === 'detail' || data.caseType === 'simple')
  const downloadParams: TestCaseAiDownloadParams | null = isExtract
    ? null
    : trusted
      ? {
          subjectId,
          ...(data.scope === 'allFeatures'
            ? { scope: data.scope }
            : { feature: data.feature as string }),
          ...(data.subFeature ? { subFeature: data.subFeature } : {}),
          ...(data.subsystem ? { subsystem: data.subsystem } : {}),
          caseType: data.caseType as 'detail' | 'simple'
        }
      : (submitted ?? null)
  // 范围只取任务自身快照/提交参数，绝不用当前路由改写任务归属；
  // 生成任务快照不可信（缺版本）时不拼版本文案，避免猜测下载范围
  const scopeParams =
    downloadParams ??
    (isExtract && (data.feature || data.scope === 'allFeatures')
      ? {
          subjectId,
          scope: data.scope,
          feature: data.feature,
          ...(data.subFeature ? { subFeature: data.subFeature } : {}),
          ...(data.subsystem ? { subsystem: data.subsystem } : {})
        }
      : null)
  const feature = scopeParams?.feature ?? ''
  const scope =
    scopeParams?.scope === 'allFeatures'
      ? '全部特性'
      : `${featureNames[feature] ?? `特性${feature}`}${scopeParams?.subFeature ? ` · 子特性${scopeParams.subFeature}` : ''}${scopeParams?.subsystem ? ` · 子系统${scopeParams.subsystem}` : ''}`
  const version = downloadParams?.caseType === 'simple' ? '常规版' : '详细版'
  const displayParams = displayMeta?.downloadParams
  const scopeKeyOf = (params?: TestCaseAiDownloadParams | null) =>
    `${params?.scope ?? ''}|${params?.feature ?? ''}|${params?.subFeature ?? ''}|${params?.subsystem ?? ''}`
  const sameScope =
    !!scopeParams &&
    !!displayParams &&
    displayParams.subjectId === subjectId &&
    scopeKeyOf(scopeParams) === scopeKeyOf(displayParams)
  // 只保留本次提交或同一任务的显示信息；恢复时绝不能用当前页面猜下载范围。
  const keepDisplay =
    sameScope &&
    (!!submitted || (!!data.taskId && displayMeta?.taskId === data.taskId))
  // 恢复兜底：优先发起时登记的真实范围文案，再退快照范围，最后才提示信息不足
  const scopeLabel =
    keepDisplay && displayMeta
      ? displayMeta.scopeLabel
      : (remembered?.scopeLabel ??
        (scope
          ? `${scope}${isExtract ? '' : ` · ${version}`}`
          : INSUFFICIENT_SCOPE_LABEL))
  const fileName =
    keepDisplay && displayMeta
      ? displayMeta.fileName
      : (remembered?.fileName ??
        (isExtract
          ? `功能点提取-${scope}.docx`
          : `测试用例-${subjectId}-${scope}-${version}.docx`))
  return {
    subjectId,
    taskId: data.taskId,
    scopeLabel,
    downloadParams,
    fileName
  }
}
