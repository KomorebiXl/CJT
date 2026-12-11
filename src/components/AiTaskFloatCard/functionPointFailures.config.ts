import type { FunctionPointTaskFailure } from '@/types/projectProcess/testCases'

export const createFunctionPointFailuresConfig = (options: {
  fetchData: (params: Record<string, unknown>) => Promise<{
    rows: FunctionPointTaskFailure[]
    total: number
  }>
  retryOne: (row: FunctionPointTaskFailure) => void
  retryDisabled: () => boolean
}) => {
  const searchbarItems: SearchbarItems<{ keyword: string }> = [
    { prop: 'keyword', label: '失败项', type: 'input' }
  ]
  const tableColumns: TableColumns = [
    { prop: 'serialNumber', label: '测试项编号', width: 125 },
    { prop: 'item', label: '测试项', minWidth: 250, showOverflowTooltip: true },
    { prop: 'featureLabel', label: '所属特性', width: 130 },
    { prop: 'subFeature', label: '子特性', width: 120 },
    {
      prop: 'message',
      label: '失败原因',
      minWidth: 300,
      showOverflowTooltip: true
    }
  ]
  return {
    searchConfig: { searchbarItems },
    operateConfig: { defaultButtons: [] },
    tableConfig: {
      tableColumns,
      pageSize: 20,
      pageSizes: [20, 50, 100],
      showSelection: true,
      reserveSelection: false,
      showIndex: false,
      showActionColumn: true,
      showDefaultButtons: false,
      customActionButtons: [
        {
          name: '重试',
          permission: 'acceptance:result:aiTestCase:generate',
          type: 'primary' as const,
          disabled: options.retryDisabled,
          onClick: options.retryOne
        }
      ]
    },
    treeConfig: { rowKey: 'itemRef' },
    fetchData: options.fetchData
  } satisfies PageConfig<FunctionPointTaskFailure>
}
