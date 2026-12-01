<script setup lang="ts">
import { Check, Connection, Key, Setting } from '@element-plus/icons-vue'
import type { AiModelConfig } from '@/api/adminManagement/aiModelConfig-api'
import type { ModelConfigAction } from '../composables/useAiModelConfig'
defineProps<{
  config: AiModelConfig
  action?: ModelConfigAction
  loading: boolean
  testPassed: boolean
  dirty: boolean
  canTest: boolean
  canSave: boolean
}>()
const model = defineModel<string>('model', { required: true })
const apiKey = defineModel<string>('apiKey', { required: true })
const emit = defineEmits<{ submit: [action: ModelConfigAction] }>()
</script>

<template>
  <section class="settings-panel" aria-labelledby="settings-title">
    <div class="panel-heading">
      <div class="panel-heading-title">
        <el-icon><Setting /></el-icon>
        <h2 id="settings-title">模型与密钥</h2>
      </div>
      <span v-if="dirty" class="draft-badge">有未保存的修改</span>
    </div>
    <el-form
      label-position="top"
      :disabled="!!action || loading"
      class="settings-form"
      @submit.prevent
    >
      <el-form-item label="默认模型" required>
        <el-select
          v-model="model"
          placeholder="请选择模型"
          size="large"
          class="full-width"
        >
          <el-option
            v-for="item in config.models"
            :key="item"
            :label="item"
            :value="item"
          />
        </el-select>
        <p class="field-hint">用于功能点提取、测试用例生成及执行记录补全。</p>
      </el-form-item>
      <el-form-item label="全局 API Key" :required="!config.apiKeyMasked">
        <el-input
          v-model="apiKey"
          type="password"
          show-password
          autocomplete="new-password"
          size="large"
          :prefix-icon="Key"
          :maxlength="256"
          :placeholder="
            config.apiKeyMasked
              ? '留空则保留当前密钥'
              : '请输入 DeepSeek API Key'
          "
        />
        <p class="field-hint">
          {{
            config.apiKeyMasked
              ? '已配置密钥，填写新值即可替换。'
              : '未配置个人密钥的用户将使用此全局密钥。'
          }}
        </p>
      </el-form-item>

      <div
        class="test-feedback"
        :class="{ passed: testPassed }"
        role="status"
        aria-live="polite"
      >
        <el-icon :size="18"
          ><Check v-if="testPassed" /><Connection v-else
        /></el-icon>
        <div>
          <strong>{{
            testPassed ? '测试通过，等待保存' : '保存前自动验证配置'
          }}</strong>
          <p>
            {{
              testPassed
                ? '当前填写的配置已通过测试，保存后才会生效。'
                : '保存时将验证所选模型与密钥，验证通过后更新配置。'
            }}
          </p>
        </div>
      </div>
      <div class="form-footer">
        <span>保存后，新任务将使用新配置</span>
        <div class="form-actions">
          <el-button
            v-if="canTest"
            :loading="action === 'test'"
            :icon="Connection"
            @click="emit('submit', 'test')"
            >测试配置</el-button
          >
          <el-button
            v-if="canSave"
            type="primary"
            :loading="action === 'save'"
            @click="emit('submit', 'save')"
            >保存并生效</el-button
          >
        </div>
      </div>
    </el-form>
  </section>
</template>

<style scoped lang="scss">
@use '../ai-model-config.scss';
.panel-heading-title {
  display: flex;
  align-items: center;
  gap: 9px;
}
.panel-heading-title .el-icon {
  color: var(--page-blue);
  font-size: 17px;
}
.draft-badge {
  padding: 4px 8px;
  color: var(--color-warning-text);
  background: var(--color-warning-bg);
  border-radius: 4px;
  font-size: 11px;
}
.settings-form {
  padding: 25px 24px 0;
}
.full-width {
  width: 100%;
}
.settings-form :deep(.el-form-item) {
  margin-bottom: 26px;
}
.settings-form :deep(.el-form-item__label) {
  padding-bottom: 9px;
  font-size: 13px;
  font-weight: 500;
  color: var(--text-primary);
}
.settings-form :deep(.el-select__wrapper),
.settings-form :deep(.el-input__wrapper) {
  border-radius: 7px;
}
.field-hint {
  margin-top: 9px;
  color: var(--page-muted);
  font-size: 12px;
  line-height: 1.7;
}
.test-feedback {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 15px 16px;
  margin-bottom: 26px;
  border-radius: 8px;
  background: #f5f8fd;
  color: var(--page-blue);
}
.test-feedback .el-icon {
  flex-shrink: 0;
  margin-top: 1px;
}
.test-feedback strong {
  display: block;
  font-size: 12px;
  font-weight: 500;
}
.test-feedback p {
  margin-top: 5px;
  color: var(--page-muted);
  font-size: 12px;
  line-height: 1.7;
}
.test-feedback.passed {
  background: var(--color-success-bg);
  color: var(--color-success-text);
}
.form-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  margin: 0 -24px;
  padding: 19px 24px;
  border-top: 1px solid var(--card-border);
}
.form-footer > span {
  color: var(--page-muted);
  font-size: 12px;
  line-height: 1.6;
}
.form-actions {
  display: flex;
  gap: 10px;
  flex-shrink: 0;
}
.form-actions :deep(.el-button + .el-button) {
  margin-left: 0;
}
@media (max-width: 1150px) {
  .form-footer {
    align-items: flex-start;
    flex-direction: column;
  }
  .form-actions {
    width: 100%;
    justify-content: flex-end;
  }
}
@media (max-width: 540px) {
  .settings-form {
    padding: 22px 18px 0;
  }
  .form-footer {
    margin: 0 -18px;
    padding: 18px;
  }
}
</style>
