<!--测试用例-用户文档集 AI 核查步骤卡片（项目级一份；由 TestCaseSplitView 在 feature=8 时挂载）-->
<script setup lang="ts">
import type { TestCaseAiDocSetRecord } from '@/types/projectProcess/testCases'

defineProps<{
  /** 文档集核查步骤记录（未生成为 null） */
  step: TestCaseAiDocSetRecord | null
}>()
</script>

<template>
  <div class="docset-step-card">
    <div class="step-card-header">
      <span>AI 核查步骤（整特性一份，导出文档“步骤”列取此内容）</span>
      <el-tag
        v-if="step"
        :type="step.status === 2 ? 'warning' : 'success'"
        size="small"
      >
        {{ step.status === 2 ? '降级-固定步骤' : '已生成' }}
      </el-tag>
    </div>
    <pre v-if="step?.step" class="step-card-body">{{ step.step }}</pre>
    <div v-else class="step-card-empty">
      尚未生成，点击上方「生成文档集用例」基于测试对象文档与核查项清单扩写核查步骤
    </div>
  </div>
</template>

<style scoped lang="scss">
.docset-step-card {
  flex-shrink: 0;
  min-height: 0;
  max-height: 40%;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 5px;
  background-color: var(--card-bg, #fff);
  padding: 10px 12px;
  overflow: auto;
}

.step-card-header {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 13px;
  font-weight: 600;
  margin-bottom: 6px;
}

.step-card-body {
  margin: 0;
  flex: 1;
  min-height: 0;
  overflow: auto;
  overscroll-behavior-y: contain;
  white-space: pre-wrap;
  word-break: break-all;
  font-family: inherit;
  font-size: 13px;
  line-height: 1.6;
  color: var(--el-text-color-regular);
}

.step-card-empty {
  min-height: 0;
  padding: 14px 0;
  overflow: auto;
  font-size: 13px;
  color: var(--el-text-color-secondary);
  text-align: center;
}
</style>
