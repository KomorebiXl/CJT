<script setup lang="ts">
import { computed } from 'vue'
import { Cpu } from '@element-plus/icons-vue'
import type { AiModelConfig } from '@/api/adminManagement/aiModelConfig-api'
const props = defineProps<{ config: AiModelConfig }>()
const connectionState = computed(() => {
  if (!props.config) return '读取中'
  if (props.config.configured) return '已配置'
  return props.config.apiKeyMasked ? '服务已停用' : '待配置'
})
</script>

<template>
  <section class="provider-strip" aria-label="模型供应商">
    <div class="provider-identity">
      <div class="provider-icon">
        <el-icon :size="26"><Cpu /></el-icon>
      </div>
      <div>
        <div class="provider-name">DeepSeek <span>模型服务</span></div>
        <p>全局默认供应商</p>
      </div>
    </div>
    <div class="provider-protocol">
      <span class="meta-label">接口协议</span><span>OpenAI Responses API</span>
    </div>
    <span
      class="status-pill"
      :class="{ ready: config.configured, warning: !config.configured }"
      ><span class="status-dot" />{{ connectionState }}</span
    >
  </section>
</template>

<style scoped lang="scss">
@use '../ai-model-config.scss';
.provider-strip {
  display: flex;
  align-items: center;
  gap: 28px;
  padding: 22px 26px;
  margin-bottom: 22px;
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  border-radius: 12px;
  box-shadow: 0 3px 12px #1e253603;
}
.provider-identity {
  display: flex;
  align-items: center;
  gap: 14px;
  flex: 1;
}
.provider-icon {
  display: grid;
  place-items: center;
  width: 50px;
  height: 50px;
  border: 1px solid #dce7fc;
  border-radius: 13px;
  background: var(--color-info-bg);
  color: var(--page-blue);
}
.provider-name {
  font-size: 21px;
  font-weight: 650;
  letter-spacing: -0.4px;
}
.provider-name span {
  margin-left: 10px;
  color: var(--page-muted);
  font-size: 12px;
  font-weight: 400;
  letter-spacing: 0;
}
.provider-identity p {
  margin-top: 5px;
  font-size: 12px;
  color: var(--page-muted);
}
.provider-protocol {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-right: 28px;
  border-right: 1px solid var(--card-border);
  font-size: 13px;
}
.status-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 6px 11px;
  border-radius: 20px;
  font-size: 12px;
  white-space: nowrap;
}
.status-pill.ready {
  color: var(--color-success-text);
  background: var(--color-success-bg);
}
.status-pill.warning {
  color: var(--color-warning-text);
  background: var(--color-warning-bg);
}
.status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
}
@media (max-width: 900px) {
  .provider-strip {
    padding: 20px;
    gap: 16px;
    flex-wrap: wrap;
  }
  .provider-protocol {
    border: 0;
    padding: 0;
  }
  .provider-identity {
    min-width: 210px;
  }
}
@media (max-width: 540px) {
  .provider-protocol {
    order: 3;
    width: 100%;
    gap: 5px;
  }
  .provider-name span {
    display: none;
  }
  .provider-identity {
    min-width: 0;
  }
}
</style>
