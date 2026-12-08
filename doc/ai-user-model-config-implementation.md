# 用户自助 AI 模型配置实施记录

日期：2026-12-08。实现仓库仍为前后端各自的 `liaoyq` 工作树，未提交或推送。
本轮取代上一轮“全系统唯一启用模型”的设计，运行时不再读取旧全局模型指针或旧个人 Key 表作为兜底。

## 最终行为

- 登录用户自行新增、编辑、测试、删除自己的模型和私有 API Key；查询仅返回掩码。
- 模型 ID 必填；名称可空，列表回退显示 ID；基础地址必填；协议固定 OpenAI Responses API。
- Temperature 默认 0.9，技能显式 Temperature（包括 0）优先，否则使用任务发起账号启用模型的值。
- 新增表单默认未启用；新增、编辑通过“是否启用”开关明确选择。只有省略该字段的旧客户端在没有启用项时新增首项才自动启用。
- 当前启用项禁止删除，需先新增/启用替代项；没有任何模型的账号不能调用 AI。
- 每个账号最多有一个启用模型，可以全部停用。账号间互不影响，同账号切换通过事务及账号行锁串行。
- 列表按创建时间倒序、相同创建时间按配置 ID 倒序；编辑和切换启用状态不改变排序。
- `enabled` 请求与响应统一为字符串：`'1'` 为启用、`'0'` 为未启用；页面显示文字，表单开关使用相同字符串值。
- 每条配置独立存储密钥密文和密钥绑定地址。编辑留空保留原密钥；变更服务地址必须填写新密钥。
- 弹窗空 Key 且已有保存配置时，只测试保存的配置；输入新 Key 时测试当前候选字段。前一种请求不提交候选地址，避免旧 Key 被发送到未保存的新地址。
- 个人信息页 AI 服务页签和组件已删除。管理员密钥状态页仍可查看掩码及清除用户全部模型密钥，不能代建/代启用用户模型。

## 2026-12-08 创建时间排序与字符串状态调整

- 增量脚本：后端仓库的 `sql/ai_user_models_create_time_upgrade.sql`。已有用户模型表仅执行该脚本；新安装使用更新后的完整建表脚本。不要为补字段重跑旧凭据导入。
- 开发库 `192.168.1.71:3306/risk_assess_dev` 已执行增量升级，`create_time` 为非空 DATETIME、默认 CURRENT_TIMESTAMP。已有两条记录以升级时的更新时间回填，无法还原未曾记录的真实创建时间；后续新增保存真实创建时间。
- 升级前完整备份保存在 `logs/ai-model-config/db-backups/risk_assess_dev-before-ai-model-create-time-20261208-181757.sql`（65,923,399 字节）。升级前后原有字段及启用指针的摘要一致，重复执行也不覆盖创建时间。
- 前端类型检查、针对性 ESLint、3 项页面交互回归通过；后端 10 模块实际 Maven 编译通过，模型业务回归 230 项检查通过。
- 使用实际 MyBatis Mapper 连接开发库执行了 19 项检查，覆盖字符串状态、创建时间优先排序、同时间 ID 倒序、新增、编辑及停用。验证写入全部回滚，原有模型内容及启用指针已核对恢复；未发起真实 AI 请求。
- 本次后端字段类型发生变化，运行中的开发服务需要重启，浏览器刷新后使用新的前后端契约。

## 数据与接口

`ai_user_model`：`version` 主键、`user_id`、模型字段、`api_key_cipher`、`key_base_url`、`create_time`、审计字段。创建时间只在新增时写入，更新不覆盖。
`ai_user_model_active`：`user_id` 为主键，`(user_id, config_version)` 复合外键只可指向该账号自己的模型。
`ai_user_model_legacy_import`：独立迁移账本，不随用户删除配置而删除，防止重复迁移复活原密钥。

所有自助接口只从 `SecurityUtils` 取得当前用户 ID，DTO 不接受 owner；Service 和 SQL 再按 user_id 限定数据。
系统管理员调用自助接口同样只能访问自己的配置。接口认证使用既有 `anyRequest().authenticated()`，自助操作不要求系统管理权限。

| 方法 | 路径（前缀 /system/aiModelConfig） | 行为 |
| --- | --- | --- |
| GET | /list?modelId=... | 当前账号列表，返回标准 rows/total |
| GET | / | 当前账号启用项或 null |
| GET | /{version} | 仅当前账号的详情/掩码 |
| POST | / | 新增自己的配置；首项自动启用 |
| PUT | / | 编辑自己的配置；空 Key 保留，但地址变更需新 Key |
| DELETE | /{version} | 删除自己的非当前项 |
| POST | /{version}/enable | 原子切换自己的当前项 |
| POST | /{version}/test | 只测试自己的已存模型/密钥 |
| POST | /test | 测试候选字段/新密钥；编辑时先验证记录归属 |

写入参数：`version`（编辑用）、`modelId`、`modelName?`、`baseUrl`、`temperature?`、`apiKey?`。
输出白名单 `AiModelConfigView`：模型字段、字符串 `enabled`、`configured`、`apiKeyMasked`、创建时间、更新时间；不含明文、密文或 owner 字段。启用状态从每账号唯一指针映射为字符串，不重复存储另一份状态。
旧个人信息 `/system/aiUserConfig/current*` 自助接口退役；管理员 `/list`、`/reset` 保留独立权限。

## 菜单

SQL 保留原 `adminManagement/aiModelConfig/index` 菜单 ID，并放在既有“后台管理”目录下；旧模型管理权限行退役。
迁移脚本按 `parent_id=0 AND path='adminManagement'` 查找父目录，不把环境里的2430写死进可移植脚本；缺父目录时不回退到顶层自助页。
菜单服务只在全局根查询中精确合入该后台管理父目录及AI模型自助子页，均按 ID 去重，不注入该目录其他子页。
因此无一般后台管理角色授权的普通账号和未来新账号仍能进入自己的模型页，不扩展其他管理菜单或项目权限。

## 用户级迁移脚本与初次实施边界

目标脚本：后端 `sql/ai_user_models_upgrade.sql`。初次实施阶段未执行该完整迁移；后续本地目录脚本更新与已授权的dev菜单单行调整见文末记录。上一轮 `ai_model_profiles_upgrade.sql` 属于已安装的旧全局结构，不是本轮目标迁移。
初次实施所依据的 dev 状态、旧迁移执行情况及备份路径来自根会话提供，当时未连接数据库确认或修改：
`D:/project/rebuild_project/logs/ai-model-config/db-backups/risk_assess_dev-before-ai-model-migration-20261208-140753.sql`。

建议根会话审核通过后按以下顺序处理：

1. 再备份当前数据库，使用 utf8mb4 连接；先确认 `ai_user_config` 存在。
2. 执行新脚本。DDL 创建新表；数据与菜单迁移位于事务中，DDL 本身遵循 MySQL 隐式提交规则。
3. 迁移只复制“个人密文 + 地址匹配的旧当前模型元数据”，地址保留个人原值（历史空地址仅归官方端点）。
4. 不迁移任何旧全局密钥，不把未启用的新全局配置变成用户当前项。
5. 个人地址不匹配旧当前模型的记录完整保留在旧表，末尾 `unmapped_personal_keys` 计数提示人工处理；不猜测模型、不改绑密钥。
6. 检查 `user_models`、`user_active`、`unmapped_personal_keys` 和复合外键，刷新菜单验证普通账号入口。
7. 重跑时保留用户当前选择；独立账本防止配置删除或清钥后再次导入旧密钥。

旧全局表、旧个人密文档案保留，但运行时解析不会读取它们。管理员明确重置用户密钥时，会在事务内清空该用户新配置密钥并删除其旧个人密钥档案。
未匹配记录的人工迁移需要另行明确该用户实际模型元数据，不能重新启用旧表 fallback。

## 验证结果

- `pnpm exec vue-tsc -b --pretty false`：通过。
- 本次改动 TS/Vue 定向 ESLint：通过，仅已有 `.eslintignore` 弃用警告。
- `pnpm build`：通过，最终构建日志 `logs/ai-model-config/frontend-user-build.log`。
- `node --test script/ai-model-config.test.mjs`：3/3 通过，运行真实页面 script 和表单 hook，替换网络/确认 UI。
- `./script/verify-ai-model-config.ps1`：Java 8 目标源码（含两个菜单源码）编译通过，7 套离线回归全部通过。
- 用户模型初次专项192项检查通过；目录调整后专项197项通过，新增普通用户父子菜单、去重、已有授权子页保留、缺父目录和不匹配父目录拒绝注入检查。覆盖实际 Controller/Service/Responses Client、Spring事务代理、内存Mapper/事务存储替身、跨用户IDOR、密钥保护和多账号并发切换。
- 其余回归：ExecutionRecordFillRegression 2495、ExecutionRecordAsyncRegression 147、ExecutionRecordFieldTypeRegression 1092、CompactTestCaseDownloadRegression 3531、CompactTestCaseExportTaskRegression 63、LegacyScopeDownloadModeRegression 3332，均通过。
- 初次实施未启动服务器、调用真实AI、执行新SQL或连接真实数据库；后续菜单单行更新已在授权后落dev库并验证，见文末。完整迁移的MySQL锁与约束、HTTP认证中间件/浏览器布局仍需环境验收。
- Java 验证使用本机既有 target 依赖和 classpath，显式重编译本次所有变更生产源码；不是全量 Maven 多模块构建。

## 工作区保护与已知流程记录

既有两份前端未跟踪计划文档及后端 `application-dev.yml` 未编辑。无 commit/push、无服务部署或重启。
本轮没有执行 `git add`；审批后的状态核对曾发现两个新增文件进了 index，按根会话指示只撤销这两个准确路径的暂存，保留工作区。命令记录不能确认 index 写入来源，不能把工具自动暂存当作已证实结论。最终交付前再次核对 index。
前一轮已在日志目录通过项目生成器生成同路径 CRUD 参考骨架，本轮沿用其公共 CRUD 结构调整，不改公共组件。

前端主要变更：模型页、`useAiModelForm.ts`、模型 API/类型、管理员状态页/API/类型、个人信息入口删除及测试脚本。
后端主要变更：用户模型 Domain/View/Request/Mapper/Service/Controller、凭证解析适配、管理员状态 Mapper/接口、精确菜单入口、迁移 SQL 与离线回归；沿用上一轮 Responses/Temperature 与凭证异常穿透实现。

## 2026-12-08 后续菜单目录修正与dev单行更新

用户明确要求将页面从最外层放回“后台管理”。本次未改前端源码，仅改后端菜单Mapper、菜单Service、可移植迁移脚本及专项菜单回归。

- Mapper新增 `selectSelfAdminManagementMenu`；父目录限定顶层 `adminManagement`、M类型、启用且可见。自助页限定精确component及该父目录、C类型、启用且可见。
- Service只在全局根菜单查询中按需补该父目录和这一页；已有目录及授权子页保持，项目菜单不注入。
- `./script/verify-ai-model-config.ps1 -ModelOnly`：目标Java源码编译通过，197项离线检查通过；未重新执行无关前端构建。
- 实库更新前于Asia/Shanghai 2026-12-08 16:39:35创建并校验完整备份：`logs/ai-model-config/db-backups/risk_assess_dev-before-ai-menu-parent-20261208-163935.sql`，65,919,061字节。
- 备份SHA256：`09acafc79bb92e3be5a4b2adcfd4612c127b5e32f3201c33afb96f46787b6626`。
- 连接使用utf8mb4，仅更新 `192.168.1.71/risk_assess_dev.sys_menu` 的3832行，`parent_id: 0 → 2430`，affectedRows=1。
- 同事务前后快照核对所有sys_menu列，变化仅该行parent_id；随后独立只读核实 `path=aiModelConfig`、`component=adminManagement/aiModelConfig/index`、`status=0` 均保持原值。
- 证据文件：`logs/ai-model-config/menu-parent-move-20261208-163935.json`。本次没有重跑完整用户模型迁移、没有重启或部署；运行服务尚需后续发布源码才能使用新增父子菜单注入逻辑。

## 2026-12-08 模型页面展示与表单启用开关调整

- 删除列表顶部说明；状态显示“启用/未启用”，状态列快捷按钮统一叫“启用”。操作列只保留编辑/删除，测试连接保留在新增/编辑表单内。
- 表单新增“是否启用”Switch，新增默认false，编辑回填实际状态。请求DTO新增可空Boolean enabled；明确true在账号事务内切换启用指针，明确false保持未启用或清除该项的启用指针。关闭后不会自动切换别条，AI调用明确提示未启用模型。
- 新界面首次新增也遵循开关选择，关闭时保持未启用。仅兼容缺少enabled字段的旧请求沿用首次自动启用行为；编辑旧请求未传字段时保持既有启用状态。当前启用项仍禁止直接删除，可先通过编辑关闭或启用其他项。
- 已通过vue-tsc、定向ESLint、前端3项交互回归、后端目标编译和210项用户模型专项检查。新增回归覆盖首项关闭、表单启用/停用、后续新增启用切换及关闭非当前项不影响其他选择。
- 本轮无数据库结构变更、未访问71数据库、未调用真实AI、未部署/重启、未提交/推送；开关服务端语义需更新并重启后端后生效。
