<!--测试用例-右栏详情（摘要条 + 功能点评审面板 + 折叠详情 + 按功能点用例块）；
    选中行由父组件传入，单项重新生成完成后 emit regenerated 由父组件刷新树-->
<script setup lang="ts">
import { RefreshRight } from '@element-plus/icons-vue'
import type { TestCaseFnItemResult } from '@/types/projectProcess/testCases'
import type { DynamicFileColumn } from '@/types/projectProcess/projectProcessCommon'
import FunctionPointPanel from './FunctionPointPanel.vue'
import { useCaseDetailPanel } from './useCaseDetailPanel'
const props = defineProps<{
  /** 当前选中测试项（空=未选择） */
  row: TestCaseFnItemResult | null
  /** 动态文件列定义（折叠区展示） */
  dynamicColumns: DynamicFileColumn[]
  /** 隐藏单项 AI 动作（单项生成按钮+功能点面板）；用户文档集等整特性单表形态用（需求6.2） */
  hideAiActions?: boolean
}>()
const emit = defineEmits<{ (e: 'regenerated' | 'saved'): void }>()
const {
  AI_DATA_COLUMNS,
  showDetail,
  panelTitle,
  emptyDescription,
  detailExpanded,
  detailFields,
  effectiveCases,
  priorityTagType,
  caseBlockTitle,
  canRegenerate,
  regenerateCurrent,
  fpPanelRef
} = useCaseDetailPanel(props, emit)
defineExpose({
  refreshFunctionPoints: () => fpPanelRef.value?.refresh(),
  ensureSaved: () => fpPanelRef.value?.ensureSaved() ?? Promise.resolve(true)
})
</script>

<template>
  <div class="detail-panel">
    <div class="panel-header">
      <div class="panel-title" :title="panelTitle">{{ panelTitle }}</div>
      <ScButton
        v-if="canRegenerate && !props.hideAiActions"
        type="primary"
        :icon="RefreshRight"
        :on-click="() => regenerateCurrent()"
      >
        {{ props.row?.aiExpansion ? '重新生成' : '生成' }}
      </ScButton>
    </div>
    <div ref="detailScrollRef" class="panel-scroll">
      <template v-if="showDetail">
        <el-alert
          v-if="props.row?.generationState === 'STALE'"
          title="测试项素材或功能点已更新，请重新生成用例后下载"
          type="warning"
          :closable="false"
          show-icon
        />
        <div class="summary-bar">
          <el-tag v-if="props.row?.sourceType" size="small" type="info">{{
            props.row.sourceType === 'PLAN' ? '方案数据' : '首轮/回归结果数据'
          }}</el-tag>
          <div class="s-item">
            <span class="s-label">首次测试</span>
            <span class="s-value">
              {{ props.row!.firstTester || '--' }}
              {{ props.row!.firstTestTime || '' }}
            </span>
          </div>
          <div class="s-item">
            <span class="s-label">回归测试</span>
            <span class="s-value">
              {{ props.row!.regressionTester || '--' }}
              {{ props.row!.regressionTestTime || '' }}
            </span>
          </div>
        </div>
        <FunctionPointPanel
          v-if="!props.hideAiActions"
          ref="fpPanelRef"
          :result-id="props.row?.itemRef ? undefined : props.row?.id"
          :item-ref="props.row?.itemRef"
          :source-version="props.row?.sourceVersion"
          :item-name="props.row?.item"
          :item-number="props.row?.serialNumber"
          @saved="emit('saved')"
        />
        <div class="detail-collapse">
          <el-collapse v-model="detailExpanded">
            <el-collapse-item title="更多详情" name="detail">
              <el-descriptions
                :column="2"
                border
                size="small"
                class="detail-desc"
              >
                <el-descriptions-item
                  v-for="field in detailFields"
                  :key="field.label"
                  :label="field.label"
                  :span="2"
                >
                  {{ field.value }}
                </el-descriptions-item>
              </el-descriptions>
            </el-collapse-item>
          </el-collapse>
        </div>
        <div class="panel-body">
          <div
            v-for="(item, index) in effectiveCases"
            :key="index"
            class="case-block"
          >
            <div class="case-header">
              <span class="case-title" :title="caseBlockTitle(item)">
                {{ caseBlockTitle(item) }}
              </span>
              <el-tag
                v-if="(item.priority || '').trim()"
                :type="priorityTagType(item.priority)"
                size="small"
              >
                {{ item.priority }}
              </el-tag>
            </div>
            <el-descriptions :column="1" border size="small" class="case-desc">
              <el-descriptions-item label="需求描述">
                {{ item.requirementDesc || '--' }}
              </el-descriptions-item>
              <el-descriptions-item label="前提条件">
                {{ item.precondition || '--' }}
              </el-descriptions-item>
              <el-descriptions-item label="测试步骤">
                {{ item.step || '--' }}
              </el-descriptions-item>
            </el-descriptions>
            <div class="case-table">
              <ScTable
                :data="item.dataRows"
                :table-columns="AI_DATA_COLUMNS"
                size="small"
                :show-action="false"
                :show-pagination="false"
              >
                <template #empty>
                  <el-empty
                    :image-size="80"
                    description="暂无测试数据行（AI 降级或未生成数据）"
                  />
                </template>
              </ScTable>
            </div>
          </div>
        </div>
      </template>
      <el-empty v-else :image-size="100" :description="emptyDescription" />
    </div>
  </div>
</template>

<style scoped lang="scss">
.detail-panel {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 5px;
  background-color: var(--card-bg, #fff);
  overflow: hidden;

  .panel-scroll {
    flex: 1;
    min-height: 0;
    overflow: auto;
    overscroll-behavior-y: contain;
    overflow-anchor: none;
  }

  .panel-header {
    flex-shrink: 0;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    padding: 10px 12px;
    border-bottom: 1px solid var(--el-border-color-lighter);

    .panel-title {
      flex: 1;
      min-width: 0;
      font-weight: 600;
      font-size: 14px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
  }

  .summary-bar {
    flex-shrink: 0;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 24px;
    padding: 8px 12px;
    border-bottom: 1px solid var(--el-border-color-lighter);

    .s-item {
      display: flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
    }

    .s-label {
      color: var(--el-text-color-secondary);
      font-size: 13px;
      white-space: nowrap;
    }

    .s-value {
      font-size: 13px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
  }

  .detail-collapse {
    flex-shrink: 0;
    border-bottom: 1px solid var(--el-border-color-lighter);

    :deep(.el-collapse) {
      border-top: none;

      .el-collapse-item__header {
        padding: 0 12px;
        height: 36px;
        line-height: 36px;
        font-size: 13px;
        color: var(--el-text-color-secondary);
        background-color: transparent;
        border-bottom: none;
      }

      .el-collapse-item__wrap {
        border-bottom: none;
      }

      .el-collapse-item__content {
        padding: 0 12px 10px;
      }
    }
  }

  .detail-desc {
    :deep(.el-descriptions__label) {
      width: 110px;
      min-width: 110px;
    }

    // AI 扩写文本含换行，默认 normal 会丢行
    :deep(.el-descriptions__content) {
      white-space: pre-wrap;
      word-break: break-word;
    }
  }

  .panel-body {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 10px 12px;

    .case-block {
      flex-shrink: 0;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .case-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .case-title {
      flex: 1;
      min-width: 0;
      font-weight: 600;
      font-size: 13px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    // AI 扩写文本含换行，默认 normal 会丢行
    .case-desc :deep(.el-descriptions__content) {
      white-space: pre-wrap;
      word-break: break-word;
    }
  }
}
</style>
