# AGENTS.md

本项目是 Vue 3 + TypeScript + Element Plus + Vite 的后台管理系统。任何 AI 编码代理（Codex 等）在本仓库工作时，必须遵守本文件。

## 1. 动手前必读

写任何页面或组件之前，先读完这两份文档，不要凭印象写：

- `doc/COMPONENTS_GUIDE.md`：通用组件的 Props / Emits / Slots / 实例方法 / 踩坑记录
- `doc/CRUD_GUIDE.md`：标准 CRUD 页的搭建规范

改动某个已有模块时，先看同目录及相邻模块是怎么写的，照着现有写法来，不要另起一套。

## 2. 组件与工具速查

**有对应公共组件的场景，一律使用公共组件，禁止用 Element Plus 原生组件重写。**

| 场景 | 必须使用 | 禁止 |
| --- | --- | --- |
| 列表页（搜索 + 操作栏 + 表格 + 分页） | `ScResourcePage` + `pageConfig` | 自己拼 `el-form` + `el-table` + `el-pagination` |
| 单独的表格 | `ScTable` | `el-table` |
| 单独的搜索栏 | `ScSearchbar` | 手写搜索表单 |
| 新增 / 编辑弹窗 | `ScDialogForm` + `useDialogForm` | `el-dialog` + `el-form` 手写 |
| 普通弹窗 | `ScDialog` | `el-dialog` |
| 配置驱动表单 | `ScBaseForm` + `defineFormItems<T>()` | 逐个手写 `el-form-item` |
| 删除确认 | `useDeleteAction` / `useScConfirm` | `ElMessageBox.confirm` |
| 文件上传弹窗 | `ScBaseUpload` + `useUploadDialog` | 手写 `el-upload` 弹窗 |
| 只选文件不上传 | `ScUploadDragger` | 手写 `el-upload` |
| 动态行表单 | `DynamicFormList` | 手写增删行逻辑 |
| 带自动 loading 的按钮 | `ScButton`（onClick 返回 Promise） | 手动维护 loading 变量 |
| 单行省略 + tooltip | `ScLinkText` | 手写省略样式 |
| 图标 | `SvgIcon` / `ScIconPicker` | 直接写 `<svg>` |
| 运行时修改表单项 | `findFormItem()` | 按下标去改数组 |

其他可复用 hooks 在 `src/hooks/`，工具函数在 `src/utils/`。动手写新的 hook 或工具前，先去这两个目录找有没有现成的。

**注册方式**：`ScButton`、`ScTable`、`ScSearchbar`、`ScResourcePage` 已全局注册，其余组件由 `unplugin-vue-components` 自动导入；Vue API 由 `unplugin-auto-import` 自动导入。**不要手动 import 这些东西。**

全局类型 `PageConfig<T>`、`PageInstance`、`SearchbarItems<T>`、`TableColumns`、`ExportConfig` 可以直接使用（见 `src/types/schema.d.ts`）。

## 3. 新建 CRUD 页面

标准 CRUD 页必须先用生成器生成骨架，再补业务细节：

```bash
pnpm page:create <EntityName> <中文名> --domain=<模块名> [--delete]
```

（`script/page-gen/README.md` 里写的是 `crud:create`，实际脚本名以 `package.json` 为准，是 `page:create`。）

生成器会产出 `src/types/<domain>/xxx.d.ts`、`src/api/<domain>/xxx-api.ts`、`src/views/<domain>/xxx/index.vue` 三个文件。只有交互明显不是标准 CRUD 的页面才允许手写。

## 4. 文件大小与拆分（硬性规定）

- 单个 `.vue` 文件**不得超过 400 行**。预计会超的，动手前就先规划好拆分。
- 拆分方式，参照现有目录结构：
  - 页面私有子组件放同级 `components/` 目录
  - 状态与业务逻辑抽成 `useXxx.ts` composable，放页面同级目录，较多时放 `composables/`
  - 搜索项、表格列、表单项等静态配置抽到 `xxx.config.ts`
  - 常量放 `constants.ts`
- `index.vue` 只做组合：引入配置、调用 composable、摆放组件。不要把几百行逻辑堆在里面。
- 写完后自己检查行数，超了就继续拆，不要直接交付。

## 5. 工作流程

1. **先出方案，再写代码。** 方案要说明：用到哪些已有组件 / hooks、要新建或修改哪些文件、每个文件大概负责什么。等用户确认后再动手。
2. 一次只做一块，做完说明改了什么，等确认再继续下一块。
3. 不要顺手重构与当前任务无关的代码。

## 6. 代码风格

- `<script setup lang="ts">` + Composition API。
- 新代码统一用箭头函数：`const handleSubmit = async () => {}`。
- 类型放在 `src/types/<模块>/`，接口放在 `src/api/<模块>/xxx-api.ts`，不要在页面里内联定义大段类型。
- 状态管理用 Pinia（`src/store/`）。
- 格式遵循 `.prettierrc`：无分号、单引号、无尾逗号、2 空格缩进。
- 提交信息遵循 Conventional Commits（`feat:` / `fix:` / `refactor:` / `docs:` …），由 commitlint 校验。

## 7. 常见坑（详见 COMPONENTS_GUIDE 第八节）

- `ScBaseForm` 的 `hide` 是 `v-show`，隐藏的必填项仍会阻断校验。需要随显隐变化的必填，要用函数式 rules 处理。
- 表格列插槽要同时满足两个条件：列定义里有 `slot` 键，模板里有对应的 `#column-xxx`。
- 搜索表单初值是 `null`（dateRange 是 `undefined`），处理参数时用 `??` 归一。
- `scConfirm` 用户点取消会 reject，需要用 try/catch 处理。
- 已声明但实际不生效的 API 不要用，清单见文档。
