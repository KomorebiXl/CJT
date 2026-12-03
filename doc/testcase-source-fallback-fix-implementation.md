# 测试用例来源回退修复：实施设计与记录

> 2026-12-03 工作区清理：本次3个新增验证脚本、2个新增Java回归类和4组 `logs/` 材料已校验迁出，归档根为 `D:/project-doc-archive/rebuild_project/2026-12-03/testcase-verification-cleanup`，按 `rebuild_project/`、`risk_assessment_system/` 保留原路径。下文检查命令和产物位置是历史验证记录，不再是仓库现存入口；既有验证结论未改写，业务代码和迁移 SQL 保留。逐项清单与恢复说明见 `doc/ARCHIVE_INDEX.md`。

日期：2026-12-02。

当前阶段：前后端实施、编译和独立代码/隔离验证审核通过；用户明确授权后，源会话已完成 71 服务器上 risk_assess_dev 的真实迁移与必要索引，原缺字段查询已通过。未提交、推送或部署服务，真实页面与 AI 内容的完整业务验收仍未完成。最终审核结论以 `testcase-source-fallback-fix-review.md` 为准，实际交付及后续迁移见第 10–13 节。

## 1. 只读核对结论

| 已核实事实 | 代码位置（后端路径相对 `D:/project/risk_assessment_system`） | 对设计的约束 |
| --- | --- | --- |
| 首轮、回归字段同在结果记录；列表不使用 `dataType` 过滤 | `mapper/assessment/AssetAcceptanceResultMapper.xml:205–264,307–355` | 按当前结果记录优先，不虚构独立阶段快照 |
| 单项提取、保存、生成先查结果 ID 并锁结果行 | `service/impl/AiFunctionPointServiceImpl.java:119–125,176–186,291–315`、`AiTestCaseServiceImpl.java:601–627` | 新方案来源不能冒充结果 ID，锁必须重做来源适配 |
| 清单、生成物的 `result_id` 均是非空 `varchar(32)` | `sql/ai_test_case.sql:13–26,111–130` | 不能直接塞 `PLAN:<32位ID>`；采用新增明确字段并保留真实结果 ID |
| 成功生成记录按结果表 join 项目查询 | `mapper/assessment/AssetAiTestCaseMapper.xml:46–54` | 增量跳过与项目查询必须同步改造 |
| 生成记录没有素材/清单指纹字段 | `AssetAiTestCaseMapper.xml:7–34` | 后续来源切换时无法证明旧成功用例与最新素材一致 |
| 提取说明目前方案优先 | `AiFunctionPointServiceImpl.java:594–604` | 普通特性改为有效结果说明优先，方案仅补空 |
| 方案表没有执行结果字段，也没有 `enable` 字段 | `domain/AssetAcceptancePlan.java:18–133` | 方案适配默认有效；删除按 `del_flag`，不得凭空查询方案 enable |
| 结果含软删/禁用，另有物理删除方法 | `AssetAcceptanceResultMapper.xml:546–599`、`AssetAcceptanceResultController.java:3038–3049` | 解析时需读取墓碑；物理替换与明确删除区别处理 |
| 当前查到的结果批量物理删除调用用于导入替换，执行记录导出也删除后重建 | `AssetAcceptanceResultController.java:1665–1673,2708–2717`、`AssetAcceptancePlanServiceImpl.java:584–593` | 不把每次物理消失解释成业务删除；不能修改这些导出为 AI 初始化手段 |
| 现有清单完整快照使用 `expectedIds`，保存会重建行 ID | `AiFunctionPointServiceImpl.java:305–354` | 保留原校验；改名不等于放松并发保护 |
| 三个相关 Vue 已超过仓库上限 | `TestCaseSplitView.vue` 599 行、`FunctionPointPanel.vue` 561 行、`CaseDetailPanel.vue` 455 行 | 第 3 块需做就近职责拆分，使本次修改到的 Vue 各不超过 400 行 |

本次核对的是工作区实际文件，包括原有未提交依据修复，未以 HEAD 覆盖文件。行号为设计时位置。

## 2. 选定实现：显式 itemRef + 原结果关联兼容

不新增执行记录，不新建独立测试用例业务主表。新增的 `item_ref` 仅在两个既有 AI 产物表中表达稳定逻辑身份，真实物理来源单独表达。

### 2.1 稳定身份与当前来源分离

- `itemRef = P:<planId>`：有经过严格范围验证的方案关联时，以方案为稳定锚点；当前内容可以来自方案，也可以来自该方案对应的结果记录。
- `itemRef = R:<resultId>`：没有可靠方案关联的结果新增项，以结果为锚点。
- `sourceType = PLAN | RESULT`、`sourceId`：当前实际读取的物理记录；首轮与回归均属 RESULT，不把缺失阶段标记猜成“已回归”。
- `resultId` 只允许真实结果记录 ID，方案来源为 null；`planId` 只允许真实方案 ID。前端不能自行声明可信归属。
- 32 位 ID 加 2 位前缀为 34 字符，`item_ref varchar(40)` 足够；大小写和前缀由服务端生成并严格校验。物理 ID 限制按现有项目实际 ID 契约校验，不用截断、拼接猜测匹配。
- 新列表 `id`、`parentId` 均使用 itemRef，另返回上述来源字段；普通结果列表的 ID 契约不动。Word 构建器收到的只是临时适配对象，使用逻辑 ID 对齐树、清单与生成物，不写回结果表。

采用方案锚点的目的：方案提取后出现首轮/回归，只变当前来源，不更换同一业务项的 AI 产物主关联。不把阶段变化本身当作素材变化。

### 2.2 范围匹配与合并

解析服务 `TestCaseSourceService` 一次读取指定项目范围的方案、结果及删除/禁用记录：

1. 优先验证结果 `relateId` 指向的方案属于同项目、特性、子特性、子系统。失配关系报错，不跨范围绑定。
2. 无有效关联的历史项，用同范围 `serialNumber + item` 做唯一匹配；任意一侧重复或多结果竞争同一方案，给明确歧义提示，不取首条。名称被改且无可靠关联时不强行认定同项。
3. 有效结果替代已匹配方案的内容；缺结果的方案补齐；没有方案关联的结果新增项保留。目录和合并父叶子规则保持原行为。
4. 读取 `del_flag=1` 或 `enable=0` 的结果用于抑制同一方案回退：该项视为明确删除/禁用，不计入提取/生成/下载。存在明确的新有效后继结果时，以该后继为准；多有效后继仍报歧义。
5. 只剩方案且查不到结果（包括历史替换后无结果）时允许回退。物理删除且没有任何墓碑/历史关联的数据无法证明删除意图，本次不凭空推断。现有明确删除/禁用路径可观察的墓碑不能被查询条件提前过滤掉。
6. 源项被禁用/删除时，后代不作为孤立可操作项复活；祖先去重、父 ID 映射、排序、根节点完整性统一在解析层处理。
7. 结果的非空名称、说明优先。结果说明空白时只从唯一同项方案补说明；方案来源前提/步骤无原值则为空，由既有生成流程补写。不得把方案正文包装成执行结论。
8. 非合并项目生成的需求依据，PLAN 用方案侧配置/`other1..8`，RESULT 用结果侧配置/字段；提取仍仅使用测试项及有效说明，不把需求来源悄悄并入原提取 hash。
9. 普通特性 1–7 使用该服务。8/9 继续原专用查询/生成规则；集中下载只替换普通特性集合，保留 8/9 的专用分支。
10. 查询、解析或权限异常直接失败；绝不把异常当空集合回退。

### 2.3 混合树的具体构建步骤

先匹配覆盖关系，再过滤有效性，最后建树，不能反过来：

1. 第一遍为范围内原始方案/结果（含墓碑）建立 `物理类型+物理ID → 规范itemRef` 映射，记录每个规范节点的有效来源、覆盖状态和原始父引用。原始裸 ID 即使相同也属于两个命名空间。
2. 第二遍生成选中节点：有覆盖取 RESULT，否则取 PLAN；已禁用/软删覆盖项标记不可操作并抑制其方案回退。使用映射重写父 ID。RESULT 节点采用结果父关系，PLAN 补齐节点采用方案父关系，因此方案子节点可以正确挂到已被结果替代的 P 父节点下。
3. 原始根节点仍为根。缺失父引用时只允许在可靠关联下，使用已验证的同一方案父节点补齐；找不到可靠父节点、产生环或同项多父时明确报数据关系异常，不静默平铺或挂到任意节点。
4. 先计算禁用/删除祖先的后代抑制，再做叶子收集。最终统一计算 `parentRefs`：分类行不生成；非分类节点如果仍是其他有效节点的父级，按既有合并父叶子语义不单独生成，子节点各自提取。不能用两个物理表各自的 parentIds 判断后再拼接。
5. `mergedParent` 从解析后的规范父上下文读取，保留既有“父为非分类行时可继承空前提/步骤并带父测试项名称”的规则，不再拿规范 P 引用去结果表按 ID 查询。
6. 每个同父兄弟保留选中来源的 sort；同 sort 使用原始序号、规范 itemRef 做确定性排序。Word、列表和批量叶子选择直接复用同一棵树，避免三套排序/合并逻辑。

验收以“方案分类父被结果分类父覆盖，下面仍有方案独有子项”“结果新增深层子项”“非分类父带子项”“禁用父下面仍有方案子项”“两个来源裸 ID 相同”分别断言父引用和生成项集合。

## 3. 持久化和兼容迁移

新增脚本 `sql/ai_test_case_source_fallback_upgrade.sql`，通过 information_schema 检查列/索引后逐步执行，反复执行不覆盖已有 itemRef、不删除业务数据。不调用包含历史模板 UPDATE 的整份旧初始化脚本。

| 表 | 修改 |
| --- | --- |
| `ai_function_point` | 新增 `item_ref varchar(40)`；`result_id` 改为可空但仍只放真实结果 ID；新增 `item_ref,del_flag` 访问索引。保留现有 subject/source_hash/行ID/审计列 |
| `asset_ai_test_case` | 新增 `item_ref varchar(40)`、`subject_id varchar(32)`、`generation_hash varchar(64)`；`result_id` 可空；新增唯一键 `(item_ref,case_type)` 和项目索引。迁移后移除旧 `(result_id,case_type)` 唯一键，避免同项不同来源的真实结果关联与逻辑唯一性互相冲突 |
| 方案/结果表 | 不修改索引或业务结构。只核对已有索引；范围锁必须使用已核验 subject_id 前导索引，缺少时明确记录环境前提，不执行全表锁或擅自补 DDL |

迁移次序：先增加可空列/索引 → 历史 `item_ref` 回填为 `R:<原result_id>` → 按真实结果关联补生成表 subject_id → 校验重复/空关联 → 将两表 item_ref 设为 NOT NULL 并建逻辑唯一键 → 解除原 result_id 非空并移除旧唯一键。两表不会因补不到结果而丢弃原记录；生成表历史孤儿的 subject_id 可以为空，列出核对查询，正常列表不挂接它们。

特性 8/9 即使不启用方案回退，任何既有 AI 产物写入也须显式填 `R:<真实结果ID>`（或保持其原独立文档集表），不能依赖 nullable itemRef 绕过唯一键。旧索引移除前先验证新逻辑唯一约束已建立。

新写入一律非空 itemRef，迁移后服务启动/首次使用须检查必要 schema，缺迁移时明确失败。新前端必须配套新后端；先完成迁移再部署后端及前端，不允许新旧写入服务长期混跑。回滚只能在暂停新来源写入后做，不能删除方案来源产物来“恢复”旧非空约束。

### 3.1 旧 R 锚点升级为 P 锚点

旧产物按 R 锚点保留，不在列表 GET 中做数据库迁移。解析到可靠方案关联后，把当前规范 P 锚点和其已验证 R 别名一起查出：

- 只有一个活动清单：按其真实行 ID 返回，响应 itemRef 规范化成 P；人工编辑内容不改，行 ID 不改。有效素材一致时可继续保存/生成。
- 在下一次明确写操作的短事务中，把该 R 的产物关联转到 P。原 result_id 作为真实来源关联保留，审计列不伪造。
- P 与 R 各有活动清单，或同版本各有生成物时，不静默选一份/覆盖/拼接。返回“同项存在多份历史产物，需核对关联”，保留原数据并阻止该项生成/下载；隔离验证包含冲突场景。
- 结果重建但方案锚点有效时 P 不变，人工清单保留。无方案锚点的 R 结果被物理重建，没有可靠业务关联就不自动搬迁人工产物。
- 方案软删但仍可验证同范围、且有有效关联结果时，继续保持 P 锚点，使用有效结果素材，保留人工清单。方案物理消失后只有能证明原关联与范围时才承接；无证据则保留历史并提示重新提取，不能猜测或跨项复用。

示例：方案 A 的 itemRef 始终为 `P:A`；方案阶段清单/用例挂 `P:A`。导入首轮结果 B（relateId=A）后仍挂 `P:A`，只是 source 从 PLAN/A 变 RESULT/B。执行记录导出把 B 重建成 C（relateId=A）后，规范身份仍为 `P:A`。每一步都重新验证 A 与 B/C 的完整范围；若 C 关联到另一方案或出现重复关联，拒绝承接，不按相同序号“搬”旧清单。

若有效提取文本相同则保留清单行 ID 和人工编辑；若全部生成输入也相同且已保存 generationHash 匹配，则复用用例。若只改变前提/步骤/需求依据，保留清单但旧用例过期；若提取文本改变，清单与用例均过期。逻辑唯一键和规范身份保证这不是生成第二份测试项。

## 4. 接口契约

新增 `GET /asset/acceptance/result/aiTestCase/items`，权限沿用测试用例列表可访问能力，参数为现有 subjectId/feature/subFeature/subsystem；不接收 dataType 作为来源选择开关。响应保留 `result.rows` 和文件配置形状，普通项增加 itemRef/sourceType/sourceId/resultId/planId/sourceVersion/generationState。

保留现有 AI 入口 URL，增加参数而非把方案 ID 塞入旧字段：

- 清单查询：新增 `itemRef`；原 `resultId` 仍只解析真实结果，再规范化身份。默认 `data` 仍为旧数组；显式 `withSource=true` 才返回 `{items,itemRef,sourceVersion}`。
- 单项/小批量提取、重新生成：新增 `itemRefs`，旧 `resultIds` 保留；两者同时提交时拒绝。新前端发送 `itemRefs` 与各项 `expectedSourceVersion`。
- 清单保存：新增 `itemRef`、`expectedSourceVersion`；继续强制完整 `expectedIds` 和每条旧素材 hash。默认保存响应 `data` 仍为数组，显式 `withSource=true` 才封装 `{items,itemRef,sourceVersion}`，前端同步新行 ID。
- 范围提取/生成/下载：参数保持项目、特性、子特性、子系统、版本、模式，服务器统一解析来源。
- 功能点条目增加 itemRef；条目的 resultId 如有必须是真实关联，不作为新前端的主身份。
- 两个来源参数被伪造、跨项目/范围或与条目归属冲突时，在任何写入前拒绝。旧结果调用保持能查询和正常操作；若其清单或来源已切换到无法证明的旧快照，明确提示刷新，不降低版本保护来“兼容”。

失败项、writtenIds、任务范围和恢复快照使用 itemRef 绑定，增加独立 actualResultId 元信息（需要时），不让字段名诱导 cleanup 回结果表删除。停止只作废本任务 AI 产物，不动方案/结果记录。

## 5. 三类指纹及过期策略

1. **提取 hash**：保持实际代码的 `MD5(itemText)` 口径（现有 DTO 注释写 SHA-256，但实现是 MD5）；itemText 使用统一有效名称、说明和父项上下文。仅切换 PLAN/RESULT 且有效文本完全相同，不要求重新提取。文本变更即过期，保留历史人工清单供查看，生成/保存拒绝旧快照。
2. **sourceVersion**：SHA-256 的有序结构化快照，包括规范 itemRef、物理 sourceType/sourceId、有效范围/父节点、启停/删除状态、来源行和参与继承的父项内容。用于请求和 AI 在途写回保护；物理来源切换，即使文本相同，也拒绝切换前尚未完成的写请求，刷新后可复用清单。它不包含依据配置对象、启用状态或标签；依据配置一致性由 generationHash 的实际生成输入及提交时对应配置范围锁覆盖，不因配置改动一律要求重新提取。
3. **generationHash**：SHA-256 的有序生成输入，包括有效名称/说明、项目/子系统上下文、前提/步骤、当前启用需求依据、全部有效功能点的顺序/名称/描述以及 caseType。排除物理阶段 ID，所以同内容阶段转换可复用；内容、依据、清单或版本变化则旧生成物失效。生成开始和提交前分别计算并比较。

详情可显示已过期旧产物但必须明确标记，不能作为最新成功；增量跳过、失败保留旧成功、下载闸门三处共用 `generationHash` 有效性判断。修改清单即使仍留旧生成 JSON，也不能再被下载认作当前版本。

**审核确定的历史兼容**：无 generationHash 的旧成功，在原 RESULT 身份未变化、清单 source_hash 全部与当前有效提取素材一致、没有观察到来源迁移时，沿用原下载/增量成功兼容；状态注明 `LEGACY_COMPATIBLE`，不声称完整追溯旧输入。已知素材/清单变化、原结果身份改变、已观察迁移或无法证明上述条件时标记过期。禁止回填当前 hash 冒充历史，也不把所有历史用例统一禁用。

## 6. 锁、事务与来源切换

仅锁 PLAN 行不足以阻止另一事务插入首轮结果，因此采用**项目内短事务串行 + 来源范围锁**，不在数据库锁中等待 AI：

1. 读阶段在一致的只读快照中解析来源、清单和三个版本值；AI 在事务外执行。
2. 提交阶段用独立短事务（`REQUIRES_NEW`、`REPEATABLE_READ`），先锁已有 risk_subject 项目行，按固定顺序锁已核验索引的方案/结果项目范围（包含墓碑），并只核对本次相关依据配置；不新增源表索引，不以未经验证的全项目/全配置锁声称安全。
3. 项目范围读取使用带 subject_id 索引的 `SELECT ... FOR UPDATE`，包括结果为空的情况。InnoDB RR next-key/range lock 阻止当前项目新增匹配结果的幻读；从锁查询返回值重建当前解析快照，不沿用早先非锁定读。此设计须通过真实 MySQL 空范围插入阻塞验证；内存替身不能证明范围锁。
4. 重核身份、sourceVersion、素材 hash、清单完整 ID 快照与生成 hash。全部一致才迁移已验证别名并保存产物；冲突抛业务异常，不能作为模型失败走降级。
5. 保存/提取/生成/停止清理共用同一逻辑身份与固定锁顺序。提取写回还要比较提取开始时清单行 ID 快照，避免 AI 在途覆盖人工刚保存的清单。
6. 源表导入、编辑事务不需新增 AI 业务写入；已有写入在范围锁期间等待。发生数据库死锁或锁超时则安全回滚，不留下半迁移/半清单；仅允许短事务有限重试，不能重复调用付费模型。
7. 批量收集时固定每项 sourceVersion 和完整清单 ID 快照；开始单项 AI 之前及提交前都核对，已换源/换清单不继续调用模型。保持原整批未就绪拦截、增量只看待处理集语义。

若真实库索引、存储引擎或隔离级别不满足上述锁前提，应作为未通过项处理，不能声称来源切换事务验证通过；本轮只交付脚本与离线验证，不擅自启动数据库。实际 Mapper 同时检查 InnoDB 与 subject_id 前导索引；依据配置范围为避免扫描其他类型，进一步要求现有 `(subject_id,type,...)` 前导复合索引。部署前须核对 `risk_subject_item_basis_config`，不能只查方案/结果表；缺少条件明确失败，由环境评估补齐，本轮无源表索引 DDL。

## 7. 最小改动落点与分块

### 第 2 块：后端

- 新增 `domain/dto/TestCaseSourceItem.java`：逻辑引用、实际来源、临时展示/Word 行、范围和版本，不复用实体 id 冒充物理结果。
- 新增 `service/ITestCaseSourceService.java`、`service/impl/TestCaseSourceServiceImpl.java`、`mapper/TestCaseSourceMapper.java` 与 XML：统一解析、批量别名、墓碑、只读列表和短事务锁。解析、存储适配职责超大时拆成同域工具，避免一个巨型类。
- 修改 `AiFunctionPoint`、`AssetAiTestCase`、`AiTestCaseMaterial`、Review/Regenerate DTO 及对应接口/Mapper：itemRef、来源快照、generationHash、迁移与双键兼容。
- 修改 `AiFunctionPointServiceImpl`、`AiTestCaseServiceImpl`、`AiTestCaseTaskManager`：素材优先级、提取/保存/生成及任务清理使用逻辑身份，原有保护保留。
- 修改 `AiTestCaseController`：专用列表与参数适配、普通/集中下载同源、过期判断；特性 8/9 留原分支。保持当前未提交的依据修复。
- 新增独立升级 SQL、实际 Service 隔离回归程序和前端仓库内可运行验证入口；不修改已有 `TestCaseBasisRegression.java` 作为本次“证据”。
- 普通方案/结果业务接口和统计不改；迁移脚本不执行真实数据库。

### 第 3 块：前端

- `testCases.d.ts` / API：新增来源类型、列表和 itemRef 参数，旧真实 resultId 仅作兼容；明确 8/9 原调用路径。
- `TestCaseSplitView.vue`：普通特性接专用来源列表，提取/生成身份透传；拆数据与范围动作到 `useTestCaseSource.ts`、`useTestCaseScopeActions.ts`，Vue 控制在 400 行内。
- `FunctionPointPanel.vue`：接 itemRef/sourceVersion，拆状态、加载/保存/提取到 `useFunctionPointEditor.ts`，按需抽清单展示子组件，保持已有未保存保护和失败显示。
- `CaseDetailPanel.vue`：接实际来源/过期状态、单项生成契约；拆纯展示或派生数据，保持 400 行内。
- `LeftTreePanel.vue` 继续以逻辑 id 选择恢复；复用现有全局任务 store/hook，只改来源键传递和必要类型，不改变通知业务。

## 8. 基线保护及交付证据

第 1 块设计阶段仅新建本实施文档，后续业务实施增量见实际清单。初始工作区：

- 前端：3 个既有文档删除、3 个既有文档修改、未跟踪归档索引/依据验证脚本，以及源会话刚创建的修复方案。原有文件逐个以 `git status --short` 为准，不还原、不暂存。
- 后端：既有 `application-dev.yml`、`AiTestCaseController.java`、`IAiFunctionPointService.java`、`AiFunctionPointServiceImpl.java` 修改，以及已暂存新增 `TestCaseBasisRegression.java`，均保留。

源会话已建立 `logs/testcase-source-fallback-review` 保护基线备份；本执行会话不修改这些备份。后续增量审核以该基线和实施开始时实际文件共同核对，不能把已有依据修复算成本任务成果。

后续实施先保存精确差异基线和必要文件 hash，完成后给出本任务增量；不提交、不推送、不部署、不启动/重启共享服务、不调用真实付费 AI。

验证覆盖原方案第 7 节，另补：旧 R 记录惰性承接/冲突、方案与结果裸 ID 相同不碰撞、迁移重复执行、空结果范围插入竞争、历史无 generationHash 状态、停止清理新来源、同内容阶段转换与变更内容分别处理。离线验证与真实库/浏览器/模型验收分开报告。

## 9. 提交源会话的审核点

1. 接受新增显式 `item_ref`，保留真实可空 result_id；采用 P 稳定锚点 / R 独立结果锚点，不新增执行记录或独立用例主表。
2. 接受旧 R → P 的唯一别名惰性承接；多活动清单/同版本多产物冲突显式阻断，不自动覆盖。
3. 已按审核改为保守的旧 RESULT 兼容，不要求全量旧用例重生成；不回填伪造 generationHash。
4. 接受项目内短事务范围锁方案及真实 MySQL 锁行为仍需集成验收的边界。
5. 接受只支持可观察墓碑的删除抑制；历史物理删除无证据的意图不猜测，删除/替换的现有业务接口不顺手重构。

源会话先附修订放行第 2 块，独立审核后又放行第 3 块；两块已完成，当前停止等待最后复核。

## 10. 第 2 块实际交付（已审核）

- 已应用 19 个后端文件，逐文件原工作区 SHA-256 基线见 `logs/testcase-source-fallback-impl/manifest.json`；被改文件的原始字节备份在该目录 `baseline/`，原有依据修复与配置未被还原。
- 新增来源 DTO、`TestCaseSourceService`、锁 Mapper/XML、独立升级 SQL、`TestCaseSourceRegression.java`；其余增量集中于 AI 产物实体、DTO/Mapper、提取/生成 Service、批量任务和 Controller。
- 后端 7 模块离线 Maven 编译 `BUILD SUCCESS`，assessment 编译 475 个源文件，完成时间 2026-12-02 19:33:09（上海时间）；仅已有 deprecated/unchecked 警告。日志 `logs/testcase-source-fallback-impl/backend-compile.log`。
- 新增验证脚本 `script/verify-testcase-source-fallback.ps1` 使用真实 Service、任务收集和 Controller 策略、真实 MyBatis XML 解析及 Word 构建器；持久化与模型为内存替身。实际后端源码验证通过 146 项，生成重读 4 份 Word。证据在 `logs/testcase-source-fallback-impl/final-source/`。
- 120 叶子代表规模：列表两张来源表各加载 1 次；下载有效性判断不重新加载来源表。此为离线查询计数，不代表数据库规模性能基准。
- 清理 ID 竞态按源会话意见修正：生成写事务直接返回本次 UUID，任务不再提交后查询 ID；测试模拟提交后被其他请求重写，旧任务停止不会删到新产物。
- 原有 `TestCaseBasisRegression.java` 未改动，与源会话保护基线 SHA-256 一致；原脚本再次通过 66 项和 8 份 Word，证据 `logs/testcase-source-fallback-impl/final-basis/`。
- 源会话独立复验结果：新增 146 项/4 Word、原依据 66 项/8 Word 通过，独立证据在 `logs/testcase-source-fallback-review/backend-independent/`、`basis-after/`；已放行进入前端。
- 编译/隔离检查不证明真实数据库范围锁、迁移重复执行、真实页面/模型语义或目标项目端到端已通过。未提交/推送/部署，未执行真实 SQL 或付费 AI。

## 11. 第 3 块实际交付（已获源会话复验）

- 普通特性 1–7 走专用来源列表；8/9 仍走原结果列表及专用动作。新清单查询/保存显式使用 withSource 包装响应，旧数组 API 保留。
- 单项提取、保存及生成传 itemRef 和已加载 sourceVersion；范围任务参数沿用原契约，由后端统一来源。动态依据使用每行 sourceFiles，空数组不错误回落为结果侧配置。
- 同一 P 锚点 sourceVersion 改变：无草稿刷新，有草稿保留内容、显示来源变化专用警告、禁止旧版保存/生成，用户确认刷新后才替换；成功刷新清理来源冲突提示。普通同版本任务刷新仍保留草稿。
- 切项目、切范围、切项、卸载和请求乱序均校验上下文；迟到清单、保存、提取、单项生成响应不写入新项或发出错误刷新。
- 三个原超限 Vue 就近抽出状态逻辑，保留原版式/样式；最终四个修改组件均小于 400 行（以源码和验证脚本实际计数为准）。
- `node script/test-testcase-source-frontend.mjs`：最终 **85 项通过**，执行真实 Vue 生命周期/响应式和实际 TS hook，HTTP/UI依赖为替身；不等同浏览器端到端。包含“来源冲突显式刷新后清理提示”断言；最终 85 项已由源会话独立复跑通过。
- `vue-tsc -b --pretty false`、目标文件 Prettier 检查、生产 Vite 构建均通过。生产日志只有已有 base 配置提示及插件耗时提示，未顺手修改全局配置。
- ESLint 首次按 `node_modules/eslint/bin/eslint.js` 路径执行失败；随后找到仓库已有 `node_modules/.bin/eslint.CMD`（pnpm 缓存 eslint@10.8.0），通过该入口对全部目标业务文件执行退出 0，仅有已有 `.eslintignore` 迁移提示。没有安装依赖或修改 lockfile，不能把首次路径错误记录成最终“未跑”。
- 检查日志：`logs/testcase-source-fallback-impl/frontend-typecheck.log`、`frontend-regression.log`、`frontend-eslint.log`、`frontend-format.log`、`frontend-build.log`。源会话已独立运行最终 85 项前端测试、vue-tsc、目标 ESLint/Prettier，通过并检查成功生产构建；也已回读来源冲突专用标题及升级 SQL 索引/引擎诊断。

### 本任务完整文件清单

后端根 `D:/project/risk_assessment_system`；以下 Java 主代码统一以 `ras-assessment/src/main/java/com/zjsc/ras/assessment/` 为前缀：

| 操作 | 文件 |
| --- | --- |
| 新增 | `domain/dto/TestCaseSourceItem.java` |
| 新增 | `mapper/TestCaseSourceMapper.java` |
| 新增 | `service/impl/TestCaseSourceService.java` |
| 修改 | `domain/AiFunctionPoint.java` |
| 修改 | `domain/AssetAiTestCase.java` |
| 修改 | `domain/dto/AiFunctionPointReviewDTO.java` |
| 修改 | `domain/dto/AiTestCaseRegenerateDTO.java` |
| 修改 | `mapper/AiFunctionPointMapper.java` |
| 修改 | `mapper/AssetAiTestCaseMapper.java` |
| 修改 | `service/IAiTestCaseService.java` |
| 修改 | `service/impl/AiFunctionPointServiceImpl.java` |
| 修改 | `service/impl/AiTestCaseServiceImpl.java` |
| 修改 | `task/AiTestCaseTaskManager.java` |
| 修改 | `controller/AiTestCaseController.java` |

其余后端文件：

| 操作 | 路径（相对后端根） |
| --- | --- |
| 修改 | `ras-assessment/src/main/resources/mapper/assessment/AiFunctionPointMapper.xml` |
| 修改 | `ras-assessment/src/main/resources/mapper/assessment/AssetAiTestCaseMapper.xml` |
| 新增 | `ras-assessment/src/main/resources/mapper/assessment/TestCaseSourceMapper.xml` |
| 新增 | `ras-assessment/src/test/java/com/zjsc/ras/assessment/util/TestCaseSourceRegression.java` |
| 新增 | `sql/ai_test_case_source_fallback_upgrade.sql` |

前端根 `D:/project/rebuild_project`：

| 操作 | 路径 |
| --- | --- |
| 修改 | `src/api/projectProcess/testCases-api.ts` |
| 修改 | `src/types/projectProcess/testCases.d.ts` |
| 修改 | `src/views/projectProcess/testCases/components/TestCaseSplitView.vue` |
| 修改 | `src/views/projectProcess/testCases/components/FunctionPointPanel.vue` |
| 修改 | `src/views/projectProcess/testCases/components/CaseDetailPanel.vue` |
| 修改 | `src/views/projectProcess/testCases/components/LeftTreePanel.vue` |
| 新增 | `src/views/projectProcess/testCases/components/useTestCaseSource.ts` |
| 新增 | `src/views/projectProcess/testCases/components/useTestCaseSplitView.ts` |
| 新增 | `src/views/projectProcess/testCases/components/useFunctionPointEditor.ts` |
| 新增 | `src/views/projectProcess/testCases/components/useCaseDetailPanel.ts` |
| 新增 | `script/verify-testcase-source-fallback.ps1`（后端隔离验证入口） |
| 新增 | `script/test-testcase-source-frontend.mjs` |
| 新增并更新 | 本实施设计/报告文档 |

源会话维护的方案/审核文档不计为本执行会话业务代码成果。原有配置、归档改动、旧依据脚本和 `TestCaseBasisRegression.java` 保留。

相对实际工作区基线的补丁与 SHA-256 清单：`logs/testcase-source-fallback-impl/backend-delta.patch`、`backend-delivery.json`、`frontend-delta.patch`、`frontend-delivery.json`；后端 19 文件，前端 10 业务文件及 2 验证脚本。该清单不把已有依据修复算作本任务增量。

## 12. 迁移部署前提与未验证边界

以下是交付顺序，不表示本会话执行过迁移/部署：

1. 备份并暂停旧版 AI 写入。先单独运行升级脚本末尾只读诊断，核对 `risk_subject`、`asset_acceptance_plan`、`asset_acceptance_result`、`risk_subject_item_basis_config` 的 InnoDB 条件与实际索引；不能只核对方案/结果表。
2. 方案/结果范围锁需要完整 subject_id 前导索引；依据配置仅锁本项目对应类型，为避免扫描其他类型，实际 Mapper 要求完整 `(subject_id,type,...)` 前导索引。缺少条件会明确拒绝写入，由环境负责方评估补齐；本轮不提供或执行源表索引 DDL，也不降级成全表锁。
3. 在受控窗口执行独立升级脚本：新增 AI 产物列、回填历史 R 引用和能验证的项目关联、检查重复/孤儿、建立 itemRef 非空与版本唯一性、放宽真实 result_id 为空、移除已替代旧唯一键。不回填历史 generationHash，不运行旧初始化文件中的模板覆盖 UPDATE。
4. 原 RESULT 身份未变且清单素材匹配的历史成功沿用兼容；来源迁移无法证明一致或已知内容变更时才失效。孤儿/多活动清单不自动拼接。新产物始终记录真实生成指纹。
5. 迁移后配套部署新后端和新前端，避免旧写服务混跑；普通1–7使用新来源，8/9原语义不变。回滚前先停止新写入并保留方案来源产物，不能强行恢复 result_id 非空而删除数据。
6. 在允许的目标环境验收 `21457896465-000` 的完整列表→提取→保存→两版本生成→下载，再验收首轮/回归更新及结果 ID 重建衔接；真实 MySQL 事务/空范围插入与配置并发、SQL重复执行、浏览器视觉和真实 AI 内容均仍需环境验证。

本执行会话已停止实施，源会话已复验并准许交付；最终审核结论以独立 review 文档为准。没有执行 git add/commit/push、没有部署、没有真实 SQL、没有共享服务启停或真实付费模型调用。

## 13. 后续真实数据库迁移（由源审核会话执行）

用户在确认测试服务器为 71 后，明确授权“那就补齐这个操作”。2026-12-02 源会话在固定目标 `192.168.1.71:3306/risk_assess_dev` 完成配套字段、历史引用和项目关联迁移，以及三个必要源表范围索引；没有切换其他数据库服务器。

已更新备份并分段执行，程序退出 0。两张 AI 表全部旧字段 SHA-256 和行数前后相同（功能点16861、AI用例2909），251条历史孤儿保留。实际 Mapper 所需索引和可空约束已用独立数据库连接回读，原 `item_ref` 缺字段查询在 JDBC 与 MySQL 客户端均已通过。

证据：`logs/testcase-source-migration-20261202/approved-20261202T121916Z/`。目标项目 `21457896465-000` 的源表实际记录为方案78、结果0；新字段缺失问题已修复，页面完整流程及真实 AI 内容仍待用户在运行环境验收。源会话没有启停服务、调用付费模型或改动方案/结果业务数据。

本节更新第12节中的历史未执行状态；迁移前提和其他环境的部署顺序仍需遵循。
