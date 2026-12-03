<!--测试用例-左树导航 + 右侧 AI 扩写详情共享骨架（功能性里层与六个特性页共用）：
    本组件只负责范围编排（范围参数/批量任务按钮/数据获取），
    左树见 LeftTreePanel，右栏详情见 CaseDetailPanel，功能点评审见 FunctionPointPanel-->
<script setup lang="ts">
import type { TestCaseSplitViewProps } from '@/types/projectProcess/testCases'
import LeftTreePanel from './LeftTreePanel.vue'
import CaseDetailPanel from './CaseDetailPanel.vue'
import TestCaseVersionDialog from './TestCaseVersionDialog.vue'
import { OperateButtonGroup } from '../../components'
import { useTestCaseSplitView } from './useTestCaseSplitView'

const props = withDefaults(defineProps<TestCaseSplitViewProps>(), {
  showBack: false
})
const emit = defineEmits<{ (e: 'back'): void }>()
const {
  scopeParams,
  isDocSet,
  isPerformance,
  scopeName,
  loading,
  treeRows,
  dynamicData,
  currentRow,
  fetchTreeData,
  docSetStep,
  generation,
  extractPending,
  generateDialogVisible,
  downloadDialogVisible,
  generateMode,
  downloading,
  pickGenerate,
  handleDownloadWord,
  flatButtons,
  handleFlatClick
} = useTestCaseSplitView(props, emit)
</script>

<template>
  <div class="system-details">
    <TestCaseVersionDialog
      v-model="generateDialogVisible"
      :title="
        generateMode === 'overwrite' ? '重新生成测试用例' : '生成测试用例'
      "
      action="generate"
      :context-key="JSON.stringify(scopeParams)"
      :disabled="generation.disabled.value || extractPending"
      @select="pickGenerate"
    />
    <TestCaseVersionDialog
      v-model="downloadDialogVisible"
      title="下载用例文档"
      action="download"
      :context-key="JSON.stringify(scopeParams)"
      :disabled="downloading"
      :scope-label="scopeName"
      :download-handler="handleDownloadWord"
    />
    <div class="details-header">
      <div class="header-buttons">
        <OperateButtonGroup
          :flat-buttons="flatButtons"
          @flat-click="handleFlatClick"
        />
      </div>
      <el-tag>{{ scopeName }}</el-tag>
    </div>
    <div class="details-body">
      <LeftTreePanel
        :rows="treeRows"
        :loading="loading"
        @select="currentRow = $event"
      />
      <div class="right-column">
        <!-- 用户文档集：整特性 AI 核查步骤（项目级一份，生成后此卡片直接可见） -->
        <div v-if="isDocSet" class="docset-step-card">
          <div class="step-card-header">
            <span>AI 核查步骤（整特性一份，导出文档“步骤”列取此内容）</span>
            <el-tag
              v-if="docSetStep"
              :type="docSetStep.status === 2 ? 'warning' : 'success'"
              size="small"
            >
              {{ docSetStep.status === 2 ? '降级-固定步骤' : '已生成' }}
            </el-tag>
          </div>
          <pre v-if="docSetStep?.step" class="step-card-body">{{
            docSetStep.step
          }}</pre>
          <div v-else class="step-card-empty">
            尚未生成，点击上方「生成文档集用例」基于测试对象文档与核查项清单扩写核查步骤
          </div>
        </div>
        <CaseDetailPanel
          ref="detailPanelRef"
          :row="currentRow"
          :dynamic-columns="dynamicData"
          :hide-ai-actions="isDocSet || isPerformance"
          @regenerated="fetchTreeData()"
          @saved="fetchTreeData()"
        />
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.system-details {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
  overflow: hidden;
}

.details-header {
  flex-shrink: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  justify-content: space-between;
  align-items: center;

  .header-buttons {
    min-width: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 20px;
  }
}

.details-body {
  flex: 1;
  min-height: 0;
  display: flex;
  gap: 12px;
  overflow: hidden;
}

/* 用户文档集右栏：步骤卡片（项目级一份）+ 行级详情纵向排布 */
.right-column {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
  overflow: hidden;
}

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
