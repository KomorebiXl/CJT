<script setup lang="ts">
import { ElMessage } from 'element-plus'
import {
  getAiModelConfigAPI,
  saveAiModelConfigAPI,
  testAiModelConfigAPI,
  type AiModelConfig
} from '@/api/adminManagement/aiModelConfig-api'
import { usePermission } from '@/components/ScBaseComponents/ScResourcePage/hooks/usePermission'

const { hasPermission } = usePermission()
const config = ref<AiModelConfig>()
const model = ref('')
const apiKey = ref('')
const loading = ref(false)
const action = ref<'test' | 'save'>()
const testPassed = ref(false)

const showTransportError = (error: unknown, message: string) => {
  // 业务错误由全局拦截器显示，HTTP 和网络错误在这里给出反馈。
  if (error instanceof Error) ElMessage.error(message)
}

const load = async () => {
  loading.value = true
  testPassed.value = false
  try {
    const { data } = await getAiModelConfigAPI()
    config.value = data
    model.value = data.model
  } catch (error) {
    showTransportError(error, '无法加载模型配置，请重试')
  } finally {
    loading.value = false
  }
}

watch([model, apiKey], () => {
  testPassed.value = false
})

const submit = async (type: 'test' | 'save') => {
  if (!config.value || action.value) return
  if (!config.value.models.includes(model.value)) {
    ElMessage.warning('请选择支持 Responses API 的 DeepSeek 模型')
    return
  }
  const key = apiKey.value.trim()
  if (!key && !config.value.apiKeyMasked) {
    ElMessage.warning('请填写全局 API Key')
    return
  }
  const params = {
    model: model.value,
    version: config.value.version,
    apiKey: key || undefined
  }
  action.value = type
  testPassed.value = false
  try {
    if (type === 'test') {
      await testAiModelConfigAPI(params)
      testPassed.value = true
    } else {
      await saveAiModelConfigAPI(params)
      apiKey.value = ''
      ElMessage.success('已保存，新任务将使用此配置')
      await load()
    }
  } catch (error) {
    showTransportError(error, '请求未完成，请刷新配置确认当前状态')
  } finally {
    action.value = undefined
  }
}

load()
</script>

<template>
  <div v-loading="loading" class="page-card ai-model-config">
    <h2>AI 模型配置</h2>
    <template v-if="config">
      <el-descriptions :column="1" class="config-state">
        <el-descriptions-item label="供应商">DeepSeek</el-descriptions-item>
        <el-descriptions-item label="协议"
          >OpenAI Responses API</el-descriptions-item
        >
        <el-descriptions-item label="接口地址">{{
          config.baseUrl
        }}</el-descriptions-item>
        <el-descriptions-item label="当前模型">{{
          config.model
        }}</el-descriptions-item>
        <el-descriptions-item label="全局密钥">
          {{ config.apiKeyMasked || '未配置' }}
          <el-tag
            v-if="config.apiKeyMasked && !config.configured"
            type="warning"
            >服务停用</el-tag
          >
        </el-descriptions-item>
        <el-descriptions-item label="配置版本">
          <template v-if="config.version">
            {{ config.version }} · {{ config.updateBy }} ·
            {{ config.updateTime }}
          </template>
          <template v-else>部署默认配置</template>
        </el-descriptions-item>
      </el-descriptions>

      <el-form label-position="top" :disabled="!!action" @submit.prevent>
        <el-form-item label="默认模型" required>
          <el-select v-model="model" placeholder="请选择模型">
            <el-option
              v-for="item in config.models"
              :key="item"
              :label="item"
              :value="item"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="全局 API Key" :required="!config.apiKeyMasked">
          <el-input
            v-model="apiKey"
            type="password"
            show-password
            autocomplete="new-password"
            :maxlength="256"
            :placeholder="
              config.apiKeyMasked ? '留空保留当前密钥' : '输入 DeepSeek API Key'
            "
          />
        </el-form-item>
        <el-form-item>
          <el-button @click="load">刷新配置</el-button>
          <el-button
            v-if="hasPermission('system:aiModelConfig:test')"
            :loading="action === 'test'"
            @click="submit('test')"
          >
            测试配置
          </el-button>
          <el-button
            v-if="hasPermission('system:aiModelConfig:edit')"
            type="primary"
            :loading="action === 'save'"
            @click="submit('save')"
          >
            保存并生效
          </el-button>
        </el-form-item>
      </el-form>
      <el-alert
        v-if="testPassed"
        type="success"
        title="所选模型已通过 Responses API 测试，配置尚未保存"
        :closable="false"
        show-icon
      />
    </template>
    <el-button v-else-if="!loading" @click="load">重新加载</el-button>
  </div>
</template>

<style scoped lang="scss">
.ai-model-config {
  min-height: 220px;
  padding: 20px 24px;
}

.config-state,
.el-form,
.el-alert {
  max-width: 520px;
}

.config-state {
  margin: 16px 0 20px;
}
</style>
