<script setup lang="ts">
import { computed } from 'vue'
import { Key } from '@element-plus/icons-vue'
import type { AiModelConfig } from '@/api/adminManagement/aiModelConfig-api'
const props = defineProps<{ config: AiModelConfig }>()
const updatedAt = computed(() => {
  if (!props.config?.updateTime) return '—'
  const date = new Date(
    props.config.updateTime.replace(/([+-]\d{2})(\d{2})$/, '$1:$2')
  )
  if (Number.isNaN(date.getTime())) return '—'
  const parts = new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(date)
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find(part => part.type === type)?.value ?? ''
  return `${value('year')}-${value('month')}-${value('day')} ${value('hour')}:${value('minute')}:${value('second')}`
})
</script>

<template>
  <aside class="summary-column">
    <section class="summary-panel" aria-labelledby="current-title">
      <div class="panel-heading">
        <h2 id="current-title">当前生效配置</h2>
        <span class="live-label">
          {{ config.version ? '已发布' : '默认配置' }}
        </span>
      </div>
      <div class="current-model">
        <span class="meta-label">默认模型</span
        ><strong>{{ config.model }}</strong>
      </div>
      <dl class="config-details">
        <div>
          <dt>全局密钥</dt>
          <dd class="mono">{{ config.apiKeyMasked || '未配置' }}</dd>
        </div>
        <div>
          <dt>配置版本</dt>
          <dd>
            {{ config.version ? `V${config.version}` : '部署默认配置' }}
          </dd>
        </div>
        <div v-if="config.version">
          <dt>更新人</dt>
          <dd>{{ config.updateBy || '—' }}</dd>
        </div>
        <div v-if="config.version">
          <dt>更新时间</dt>
          <dd>{{ updatedAt }}</dd>
        </div>
      </dl>
      <div class="endpoint">
        <span class="meta-label">接口地址</span
        ><code>{{ config.baseUrl }}</code>
      </div>
    </section>
    <section class="usage-note" aria-labelledby="usage-title">
      <div class="usage-title">
        <el-icon><Key /></el-icon>
        <h3 id="usage-title">密钥如何使用</h3>
      </div>
      <p>用户已配置有效的个人密钥时优先使用个人密钥，否则回退到全局密钥。</p>
      <span>个人密钥可在「个人信息 · AI 服务」中管理。</span>
    </section>
  </aside>
</template>

<style scoped lang="scss">
@use '../ai-model-config.scss';
.summary-column {
  display: grid;
  gap: 20px;
}
.summary-panel .panel-heading {
  padding: 0 21px;
}
.live-label {
  color: var(--page-muted);
  font-size: 11px;
}
.current-model {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 21px;
  padding: 16px;
  background: var(--color-info-bg);
  border-left: 3px solid var(--page-blue);
  border-radius: 3px 7px 7px 3px;
}
.current-model strong {
  color: var(--page-blue);
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 17px;
  font-weight: 600;
  overflow-wrap: anywhere;
}
.config-details {
  display: grid;
  gap: 18px;
  padding: 0 21px;
  margin: 23px 0;
}
.config-details > div {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  font-size: 12px;
  line-height: 1.5;
}
.config-details dt {
  color: var(--page-muted);
  flex-shrink: 0;
}
.config-details dd {
  margin: 0;
  text-align: right;
  overflow-wrap: anywhere;
  min-width: 0;
}
.mono {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
}
.endpoint {
  display: flex;
  flex-direction: column;
  gap: 9px;
  margin: 0 21px;
  padding: 18px 0 22px;
  border-top: 1px solid var(--card-border);
}
.endpoint code {
  color: #516079;
  font-size: 12px;
  overflow-wrap: anywhere;
}
.usage-note {
  padding: 2px 9px;
}
.usage-title {
  display: flex;
  align-items: center;
  gap: 8px;
  color: #52617a;
}
.usage-title h3 {
  font-size: 12px;
  font-weight: 600;
}
.usage-note p {
  margin-top: 11px;
  color: var(--page-muted);
  font-size: 12px;
  line-height: 1.9;
}
.usage-note > span {
  display: block;
  margin-top: 10px;
  font-size: 11px;
  line-height: 1.8;
  color: var(--page-muted);
}
@media (max-width: 900px) {
  .summary-column {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
