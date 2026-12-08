<script setup lang="ts">
import type { ScBaseFormInstance } from '@/components/ScBaseForm/types/scBaseForm'
import type {
  AiModelConfigData,
  AiModelConfigSearchParams
} from '@/types/adminManagement/aiModelConfig'
import {
  deleteAiModelConfigAPI,
  getAiModelConfigDataAPI
} from '@/api/adminManagement/aiModelConfig-api'
import { useDeleteAction } from '@/hooks/useDeleteAction'
import { useAiModelForm } from './useAiModelForm'

const scResourcePageRef = useTemplateRef<PageInstance>('scResourcePageRef')
const refresh = () => scResourcePageRef.value?.refresh()
const dialogFormRef = useTemplateRef<ScBaseFormInstance>('dialogFormRef')
const {
  saved,
  visible,
  formData,
  confirmLoading,
  open,
  handleConfirm,
  pageDialogConfig,
  handleDialogTest
} = useAiModelForm(refresh, dialogFormRef)
const searchbarItems = reactive<SearchbarItems<AiModelConfigSearchParams>>([
  { label: '模型 ID', prop: 'modelId', type: 'input' }
])
const tableColumns = reactive<TableColumns>([
  { label: '模型 ID', prop: 'modelId', minWidth: 160 },
  { label: '模型名称', prop: 'modelName', minWidth: 140, slot: 'modelName' },
  {
    label: '请求基础地址',
    prop: 'baseUrl',
    minWidth: 220,
    showOverflowTooltip: true
  },
  { label: 'Temperature', prop: 'temperature', width: 120 },
  {
    label: '个人密钥',
    prop: 'apiKeyMasked',
    minWidth: 140,
    slot: 'apiKeyMasked'
  },
  { label: '状态', prop: 'enabled', width: 190, slot: 'enabled' }
])
const pageConfig: PageConfig<AiModelConfigData> = {
  searchConfig: { searchbarItems },
  treeConfig: { rowKey: 'version' },
  operateConfig: { defaultButtons: ['add'] },
  tableConfig: {
    tableColumns,
    showPagination: false,
    defaultButtonsConfig: { delete: { disabled: row => row.enabled === '1' } },
    customActionButtons: []
  },
  fetchData: getAiModelConfigDataAPI
}
const { handleDelete } = useDeleteAction<AiModelConfigData>(
  ids => deleteAiModelConfigAPI(ids[0]),
  {
    getId: row => String(row.version),
    message: '确定删除你自己的该模型及其密钥吗？',
    onSuccess: refresh
  }
)
const handlePageClick = (row?: AiModelConfigData) => open(row)
</script>

<template>
  <div class="page-card">
    <ScResourcePage
      ref="scResourcePageRef"
      :page-config="pageConfig"
      @add="handlePageClick()"
      @edit="handlePageClick"
      @delete="handleDelete"
    >
      <template #column-modelName="{ row }">
        {{ row.modelName || row.modelId }}
      </template>
      <template #column-apiKeyMasked="{ row }">
        {{ row.apiKeyMasked || '请编辑填写密钥' }}
      </template>
      <template #column-enabled="{ row }">
        <div class="model-status">
          <el-tag :type="row.enabled === '1' ? 'success' : 'info'">
            {{ row.enabled === '1' ? '启用' : '未启用' }}
          </el-tag>
        </div>
      </template>
    </ScResourcePage>
    <ScDialogForm
      ref="dialogFormRef"
      v-model="visible"
      :form-data="formData"
      :config="pageDialogConfig"
      :confirm-loading="confirmLoading"
      @confirm="handleConfirm"
    >
      <template #custom-apiKey>
        <ScInput
          v-model="formData.apiKey"
          type="password"
          :max-length="256"
          :placeholder="
            saved?.configured
              ? '留空保留已保存密钥；修改服务地址必须填写新密钥'
              : '填写该模型服务的个人 API Key'
          "
        />
        <p v-if="saved?.configured" class="key-hint">
          已保存：{{ saved.apiKeyMasked }}。明文不会返回浏览器。
        </p>
        <div class="test-action">
          <ScButton :disabled="confirmLoading" :on-click="handleDialogTest"
            >测试连接</ScButton
          >
        </div>
        <p class="key-hint">
          测试始终使用当前填写的模型参数；编辑时 Key
          留空会复用已保存密钥，但请求地址变更时需填写新密钥。
        </p>
      </template>
    </ScDialogForm>
  </div>
</template>

<style scoped lang="scss">
.key-hint {
  margin: 6px 0;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
.test-action {
  margin-top: 8px;
}
.model-status {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
}
</style>
