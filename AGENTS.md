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
2. 一次只做一项已确认的完整任务。任务内的文件修改、自检和缺陷修复可以连续完成，不需要逐文件或逐步骤确认；完成后说明结果，再进入下一项任务。
3. 不要顺手重构与当前任务无关的代码。

### 方案与实施交接

- 使用项目技能 `.agents/skills/plan-review/SKILL.md` 制定交给 GLM 的方案或验收其实施结果。制定方案只编写任务文档，验收默认只检查和反馈；用户明确要求时才修改业务代码。
- 任务文档统一放在 `doc/ai-tasks/`，一项需求一份文件，保存方案、用户确认记录、实施记录和验收结论。使用方式见 `doc/ai-tasks/README.md`。
- 用户确认方案，或明确要求执行指定版本的方案，即授权完成该任务范围内的实施、自检和修复。执行者应将实际授权原话和对应版本写入任务文档；单独修改状态或由模型自行宣称已批准不代表用户授权。
- 优先查代码和文档解决信息缺口，只有影响业务结果且无法查明的问题才集中询问。普通实现细节自行决定；扩大范围、改变业务含义或发现方案无法成立时，先说明阻塞及最小调整方案。
- GLM 读取任务文档和适用的项目规范后实施，保留已确认方案原文，追加改动与验证记录。无需读取规划技能也应能独立执行任务文档。
- 验收以已确认的目标、验收条件、项目硬性规范和相关回归为依据，一次集中列出必修问题。个人偏好和可选优化不作为退回理由，新增需求另开任务；未执行的验证必须明确标注。

### 临时脚本与交付清理

- 不要每次实施都往项目里新增测试脚本、验证脚本或测试辅助工具。优先复用项目已有检查命令与测试设施；简单检查直接执行命令。
- 确需临时脚本时，放在系统临时目录，任务结束后清理，不留在 `script/`、`src/` 或其他项目目录，也不提交到 Git。
- 只有用户明确要求长期保留的测试，才纳入仓库；不为完成一次验证自行搭建或遗留测试框架。
- 交付前检查工作区，清理本任务产生的临时文件和缓存；正式构建工具、有效上线 SQL、执行说明及必要任务记录应保留。
- 数据库建表、升级、修复 SQL 及其执行说明统一放在后端仓库 `risk_assessment_system/sql/`，不要在前端仓库新增或保留副本。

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
