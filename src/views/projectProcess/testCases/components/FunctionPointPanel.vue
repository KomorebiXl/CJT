<!--功能点编辑面板：提取后可直接生成，所有编辑显式保存；
    由 TestCaseSplitView 在选中叶子测试项时挂载，resultId 变化自动加载清单，
    任务结束后由父组件调 refresh() 刷新-->
<script setup lang="ts">
import type { FunctionPointEditorProps } from '@/types/projectProcess/testCases'
import { useFunctionPointEditor } from './useFunctionPointEditor'
const props = defineProps<FunctionPointEditorProps>()
const emit = defineEmits<{ (e: 'saved'): void }>()
const {
  fpPoints,
  fpLoading,
  fpExtracting,
  fpExtractionError,
  fpDirty,
  loadedResultId,
  fpBusy,
  sourceConflict,
  FP_REMOVE_REASONS,
  fpFunctionPoints,
  fpRemoved,
  persist,
  extractCurrent,
  addFpPoint,
  reloadCurrent,
  editPoint,
  removePoint,
  moveToFp,
  deleteFp,
  refresh,
  ensureSaved,
  getSourceRequest
} = useFunctionPointEditor(props, emit)
defineExpose({ refresh, ensureSaved, getSourceRequest })
</script>

<template>
  <div v-loading="fpLoading" class="fp-panel">
    <div class="fp-header">
      <span class="fp-title">
        功能点清单
        <!-- 常驻不卸载：切换测试项时若随清单清空重挂，el-tag 自带的 leave 过渡会出现
             “宽度塌缩+右移”的位移动画（2026-11-18 反馈1），故改为三态文案 -->
        <el-tag v-if="fpPoints.length || fpLoading" type="info" size="small">
          {{
            fpLoading
              ? '加载中…'
              : `有效 ${fpFunctionPoints.length} · 剔除 ${fpRemoved.length}`
          }}
        </el-tag>
      </span>
      <div class="fp-actions">
        <el-button
          size="small"
          :disabled="fpBusy || !loadedResultId || sourceConflict"
          :loading="fpExtracting"
          @click="extractCurrent"
        >
          AI提取
        </el-button>
        <el-button
          size="small"
          :disabled="fpBusy || !loadedResultId"
          @click="addFpPoint"
          >添加</el-button
        >
        <el-button
          size="small"
          :disabled="!fpDirty || fpBusy || sourceConflict"
          @click="persist()"
          >保存编辑</el-button
        >
        <el-button size="small" :disabled="fpBusy" @click="reloadCurrent"
          >刷新</el-button
        >
      </div>
    </div>
    <el-alert
      v-if="fpExtractionError"
      :title="
        sourceConflict
          ? '测试项来源已变更，未保存草稿已保留'
          : `测试项「${[props.itemNumber, props.itemName].filter(Boolean).join(' ') || props.itemRef || props.resultId}」功能点提取失败`
      "
      :description="fpExtractionError"
      :type="sourceConflict ? 'warning' : 'error'"
      :closable="false"
      show-icon
    />
    <div v-if="fpLoading" class="fp-empty">正在加载功能点清单…</div>
    <div
      v-else-if="(props.itemRef || props.resultId) && !loadedResultId"
      class="fp-empty"
    >
      功能点清单加载失败，请点击「刷新」重试。
    </div>
    <div v-else-if="loadedResultId && !fpPoints.length" class="fp-empty">
      暂无功能点清单。点击「AI提取」拆分功能点，未提取出有效功能点时使用测试项说明。
      也可手动添加功能点后保存。
    </div>
    <template v-else-if="fpPoints.length">
      <div class="fp-group-title">
        功能点（提取后可直接生成；编辑后需保存，保存会使该项已有用例失效）{{
          fpDirty ? ' · 有未保存编辑' : ''
        }}
      </div>
      <div
        v-for="point in fpFunctionPoints"
        :key="point.localKey"
        class="fp-row"
      >
        <el-input
          v-model="point.name"
          :disabled="fpBusy"
          @input="editPoint"
          size="small"
          placeholder="功能点名称"
          class="fp-name"
        />
        <el-input
          v-model="point.description"
          type="textarea"
          :autosize="{ minRows: 1, maxRows: 4 }"
          :title="point.description"
          :disabled="fpBusy"
          @input="editPoint"
          size="small"
          placeholder="描述（可独立执行验证的操作）"
          class="fp-desc"
        />
        <el-button
          link
          type="warning"
          size="small"
          :disabled="fpBusy"
          @click="removePoint(point)"
        >
          剔除
        </el-button>
        <el-button link size="small" :disabled="fpBusy" @click="deleteFp(point)"
          >删除</el-button
        >
      </div>
      <template v-if="fpRemoved.length">
        <div class="fp-group-title">剔除区（非功能描述，可改判拉回）</div>
        <div v-for="point in fpRemoved" :key="point.localKey" class="fp-row">
          <span class="fp-src" :title="point.sourceText || point.name">
            {{ point.name }}
          </span>
          <el-select
            v-model="point.removeReason"
            :disabled="fpBusy"
            size="small"
            class="fp-reason"
            @change="editPoint"
          >
            <el-option
              v-for="reason in FP_REMOVE_REASONS"
              :key="reason"
              :label="reason"
              :value="reason"
            />
          </el-select>
          <el-button
            link
            type="primary"
            size="small"
            :disabled="fpBusy"
            @click="moveToFp(point)"
          >
            拉回功能点
          </el-button>
          <el-button
            link
            size="small"
            :disabled="fpBusy"
            @click="deleteFp(point)"
            >删除</el-button
          >
        </div>
        <div v-if="!fpFunctionPoints.length" class="fp-empty">
          当前清单无有效功能点。请重新提取，或添加、恢复功能点后保存。
        </div>
      </template>
    </template>
  </div>
</template>

<style scoped lang="scss">
.fp-panel {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--el-border-color-lighter);

  .fp-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .fp-title {
    font-size: 13px;
    font-weight: 600;
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .fp-actions {
    display: flex;
    gap: 4px;
    flex-shrink: 0;
  }

  .fp-empty {
    font-size: 12px;
    color: var(--el-text-color-secondary);
    line-height: 1.6;
  }

  .fp-group-title {
    font-size: 12px;
    color: var(--el-text-color-secondary);
    padding-top: 2px;
  }

  .fp-row {
    display: flex;
    align-items: center;
    gap: 6px;

    .fp-name {
      width: 220px;
      flex-shrink: 0;
    }

    .fp-desc {
      flex: 1;
      min-width: 0;
    }

    .fp-src {
      flex: 1;
      min-width: 0;
      font-size: 13px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .fp-reason {
      width: 130px;
      flex-shrink: 0;
    }

    .fp-status {
      flex-shrink: 0;
    }
  }
}
</style>
