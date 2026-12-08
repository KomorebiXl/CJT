<script setup lang="ts">
import { ElMessage } from 'element-plus'
import type { AiUserConfigStatusData } from '@/types/adminManagement/aiUserConfig'
import {
  getAiUserConfigListAPI,
  resetAiUserConfigAPI
} from '@/api/adminManagement/aiUserConfig-api.ts'
import { useScConfirm } from '@/hooks/useScConfirmDialog.ts'

/**
 * AI 密钥管理（仅管理员）：
 * 只看状态与重置（密钥泄露/人员离职），不提供明文查看与代填；
 * 用户本人在「AI 模型配置」管理自己的模型及密钥
 */
const { scConfirm } = useScConfirm()

const tableColumns = reactive<TableColumns>([
  { label: '登录账号', prop: 'userName', minWidth: 140 },
  { label: '用户昵称', prop: 'nickName', minWidth: 140 },
  {
    label: '个人密钥',
    prop: 'apiKeyMasked',
    slot: 'apiKeyMasked',
    minWidth: 160
  },
  {
    label: '接口地址',
    prop: 'baseUrl',
    minWidth: 200,
    showOverflowTooltip: true
  },
  { label: '更新时间', prop: 'updateTime', width: 160 }
])

const pageConfig: PageConfig<AiUserConfigStatusData> = {
  searchConfig: { searchbarItems: [] },
  operateConfig: { defaultButtons: [] },
  tableConfig: {
    tableColumns,
    showDefaultButtons: false,
    showPagination: false,
    customActionButtons: [
      {
        name: '重置',
        type: 'danger',
        text: true,
        permission: 'system:aiUserConfig:reset',
        show: row => row.configured,
        onClick: (row: AiUserConfigStatusData) => handleReset(row)
      }
    ]
  },
  fetchData: getAiUserConfigListAPI
}

const scResourcePageRef = useTemplateRef<PageInstance>('scResourcePageRef')

/** 清除该用户所有模型密钥；模型定义及其启用项保持不变。 */
const handleReset = async (row: AiUserConfigStatusData) => {
  try {
    await scConfirm({
      message: `将清除「${row.nickName || row.userName}」所有模型的密钥，清除后需本人到「AI 模型配置」重新填写，确认执行？`
    })
  } catch {
    return
  }
  await resetAiUserConfigAPI(row.userId)
  ElMessage.success('已重置')
  scResourcePageRef.value?.refresh()
}
</script>

<template>
  <div class="page-card">
    <ScResourcePage ref="scResourcePageRef" :page-config="pageConfig">
      <template #column-apiKeyMasked="{ row }">
        <el-tag v-if="row.configured" type="success">{{
          row.apiKeyMasked
        }}</el-tag>
        <el-tag v-else type="info">未配置</el-tag>
      </template>
    </ScResourcePage>
  </div>
</template>

<style scoped lang="scss">
.global-status {
  margin-bottom: 12px;
}
</style>
