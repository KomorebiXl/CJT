import { defineFormItems } from '@/utils/form'
import { testCaseDownloadVersionLabels } from '@/utils/testCaseDownload'
import type {
  TestCaseDownloadFormData,
  TestCaseDownloadScopeOption
} from '@/types/projectProcess/testCases'

/**
 * 下载弹窗表单项：多范围入口（如功能性外层）在最前拼接「下载范围」段。
 * 分段工厂分别定义再组合（宽化数组不能再嵌套 defineFormItems），disabled
 * 由调用方 findFormItem 原地更新，配置对象创建后保持稳定，禁止重建。
 */
export const createDownloadFormItems = (
  disabled: boolean,
  scopes: TestCaseDownloadScopeOption[] = []
) => {
  const versionItems = defineFormItems<TestCaseDownloadFormData>([
    {
      prop: 'caseType',
      label: '用例版本',
      type: 'radio',
      componentProps: {
        disabled,
        border: true,
        radioOptions: Object.entries(testCaseDownloadVersionLabels).map(
          ([value, label]) => ({ value, label })
        )
      }
    },
    {
      prop: 'contents',
      label: '下载内容',
      type: 'checkbox',
      componentProps: {
        disabled,
        checkboxOptions: [
          { label: '有内容', value: 'content' },
          { label: '空白', value: 'blank' }
        ]
      }
    }
  ])
  if (!scopes.length) return versionItems
  const scopeItems = defineFormItems<TestCaseDownloadFormData>([
    {
      prop: 'scope',
      label: '下载范围',
      type: 'radio',
      componentProps: {
        disabled,
        radioOptions: scopes.map(({ label, value }) => ({ value, label }))
      }
    }
  ])
  return [...scopeItems, ...versionItems]
}
