<script setup lang="ts">
import { Connection, Refresh } from '@element-plus/icons-vue'
import { usePermission } from '@/components/ScBaseComponents/ScResourcePage/hooks/usePermission'
import ModelProviderStatus from './components/ModelProviderStatus.vue'
import ModelConfigForm from './components/ModelConfigForm.vue'
import ModelConfigSummary from './components/ModelConfigSummary.vue'
import { useAiModelConfig } from './composables/useAiModelConfig'
const { hasPermission } = usePermission()
const {
  config,
  model,
  apiKey,
  loading,
  action,
  testPassed,
  dirty,
  load,
  submit
} = useAiModelConfig()
</script>

<template>
  <div class="model-page">
    <header class="page-heading">
      <div>
        <div class="eyebrow">AI 服务管理</div>
        <h1>AI 模型配置</h1>
        <p>统一管理默认模型与服务密钥，为测试工作提供 AI 支持。</p>
      </div>
      <ScButton
        :icon="Refresh"
        :loading="loading"
        :disabled="!!action"
        type="success"
        @click="load"
      >
        刷新配置
      </ScButton>
    </header>

    <div v-loading="loading" class="configuration-area" :aria-busy="loading">
      <template v-if="config">
        <ModelProviderStatus :config="config" />

        <div class="configuration-grid">
          <ModelConfigForm
            v-model:model="model"
            v-model:api-key="apiKey"
            :config="config"
            :action="action"
            :loading="loading"
            :test-passed="testPassed"
            :dirty="dirty"
            :can-test="hasPermission('system:aiModelConfig:test')"
            :can-save="hasPermission('system:aiModelConfig:edit')"
            @submit="submit"
          />

          <ModelConfigSummary :config="config" />
        </div>
      </template>
      <section v-else-if="!loading" class="empty-panel">
        <el-icon :size="36"><Connection /></el-icon>
        <h2>暂时无法读取配置</h2>
        <p>请检查服务连接后重试。</p>
        <el-button type="primary" plain :icon="Refresh" @click="load">
          重新加载
        </el-button>
      </section>
      <div v-else class="loading-placeholder" />
    </div>
  </div>
</template>

<style scoped lang="scss">
@use './ai-model-config.scss';
.model-page {
  --page-blue: var(--color-info-text, #2d5fd4);
  --page-muted: #6c788c;
  width: 100%;
  max-width: 1320px;
  margin: 0 auto;
  padding: 12px 12px 28px;
  box-sizing: border-box;
  color: var(--text-primary);
}
.page-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  margin-bottom: 26px;
}
.eyebrow {
  margin-bottom: 7px;
  color: var(--page-blue);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 1px;
}
h1 {
  font-size: 25px;
  font-weight: 600;
  letter-spacing: -0.5px;
  line-height: 1.4;
}
.page-heading p {
  margin-top: 8px;
  color: var(--page-muted);
  font-size: 13px;
  line-height: 1.7;
}
.configuration-area {
  min-height: 240px;
}
.configuration-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 330px;
  align-items: start;
  gap: 22px;
}
.empty-panel {
  display: flex;
  align-items: center;
  flex-direction: column;
  gap: 16px;
  padding: 70px 20px;
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  border-radius: 12px;
  color: var(--page-muted);
}
.empty-panel > .el-icon {
  color: #94a9d4;
}
.empty-panel h2 {
  color: var(--text-primary);
}
.empty-panel p {
  font-size: 13px;
  margin-bottom: 7px;
}
.loading-placeholder {
  min-height: 400px;
}
@media (max-width: 1150px) {
  .configuration-grid {
    grid-template-columns: minmax(0, 1fr) 290px;
    gap: 16px;
  }
}
@media (max-width: 900px) {
  .model-page {
    padding: 8px 2px 24px;
  }
  .configuration-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (max-width: 540px) {
  .page-heading {
    align-items: flex-start;
    gap: 12px;
  }
  .page-heading p {
    max-width: 240px;
  }
  h1 {
    font-size: 22px;
  }
  .page-heading > .el-button {
    padding: 8px 10px;
  }
}
</style>
