# 首轮执行记录表补全覆盖修复实施记录

> 2026-12-02 证据位置更新：本文原 `logs/` 下的验证产物已迁至 `D:/project-doc-archive/rebuild_project/2026-12-02/logs/`，逐文件校验后保留原内容和相对层级，详见 [归档索引](./ARCHIVE_INDEX.md)。下文历史命令与输出记录保留当时位置；查证旧 `logs/...` 文件时，应以归档根目录拼接路径。重跑验证请使用新的 `-OutputDirectory`，避免覆盖历史证据。本次仅迁移资料，不重新执行或改写当时的验证结论。

日期：2026-12-01。状态：本地实现及字段类型补修完成，后端编译、前端类型检查、可控回归和原会话独立复审通过；按用户授权提交。真实AI与目标环境验收项仍待核验，未推送、部署或启动/重启服务，未修改真实数据库、未调用真实AI。最终复审见 `execution-record-feature-fill-fix-review.md`，下文保留分轮交付记录。

## 工作区基线与授权

- 前端 `D:/project/rebuild_project`，后端 `D:/project/risk_assessment_system`，按实际工作区文件增量修改，未从HEAD还原任何实现。
- 开始时前端仅确认方案未跟踪，后端已有 `ras-admin/src/main/resources/application-dev.yml` 修改。交接描述中的其他工作区状态与当前不同，未按旧状态覆盖。该YAML未由本次修改。
- 两仓库及父目录没有找到适用的磁盘AGENTS.md，遵循用户消息中的规则。后端Git使用单次 `-c safe.directory=D:/project/risk_assessment_system`，没有写全局配置。
- 后端写入及编译均经过正常工具审批。未执行git add/commit/reset，保留工具层或其他流程现有的暂存状态；审核时同时查看暂存、未暂存和新文件。

## 实际实现与定位

后端Java路径以下以 `ras-assessment/src/main/java/com/zjsc/ras/assessment/` 为前缀。

| 文件/方法 | 修改与取舍 |
| --- | --- |
| `service/impl/AssetAcceptancePlanServiceImpl.java`，`fillExecutionRows`、`executionRecordBasisText` | 统一准备依据，与Excel列偏移无关。合并=名称+说明；分列保留说明再追加当前项目PLAN启用非空来源，保留配置名称和顺序，再校验subject/type/enable/other1-8。标题不生成，依据为空有原因。 |
| 同文件 `buildFunctionResultExcel` | 复用已有功能性补全，不丢原带名称编号容错思想。每个范围使用随机前缀+固定宽度临时行键，原业务编号随名称展示；结果通过IdentityHashMap映射回原对象，不改编号，也不以重复编号作唯一键。 |
| 同文件 `buildResultExcel(dto, report, fileName)` | 2/3/5/6/7逐子特性补全C/D。原普通Excel入口不额外调用AI，批量入口显式传报告开启。原列布局、标题合并、下拉和来源动态列保留。 |
| 同文件 `generateFirstRoundReliabilityWord` | 仅首轮批量入口显式调用补全，按子特性隔离，给临时ResultVo设置precondition/step，再复用原12列表格。共享Word渲染方法无AI调用。详细用例使用副本，不修改原PlanVo正文。 |
| `service/impl/AiExecutionRecordServiceImpl.java` / `service/IAiExecutionRecordService.java` | 仍用触发点50与每批12行。支持前后/全角空格、键+名称、边界符及最长匹配；拒绝错误键和重复返回。整批解析后提交，单字段有效内容保留但计未完成，少返回按输入识别。凭证解析异常、未配置、无cases、批次失败有原因，其他批次继续。 |
| `domain/dto/ExecutionRecordFillResult.java` | 按临时键分开返回字段和原因、实际批次数、无法匹配返回数。 |
| `domain/dto/ExecutionRecordExportReport.java` | 请求内报告，无ThreadLocal。统计叶子输入/完整/无依据/缺行/其他失败、计划及实际批次、耗时；有未完成项时ZIP附 `生成说明.txt`，含文件/范围/原编号/名称/原因。 |
| `controller/AssetAcceptancePlanController.java`，`resultBatchExportSoftWare` | 同一报告传三个补全路径；8文档集和9性能保持原分支；最终写说明并记总计。ZIP使用资源自动关闭，写入错误向上抛出。 |
| `service/IAssetAcceptancePlanService.java` | 增加显式批量重载和可靠性入口。 |
| PlanService的Word/截图渲染 | 真实模板加载/渲染失败不再静默返回空结果；Word写入失败抛错，渲染资源自动关闭。补全捕获边界不包含文件生成。 |
| `constant/AiTriggerPoints.java` | 更新触发点覆盖说明，继续兼容 `${subjectName}` / `${subsystemName}` / `${rows}`。 |
| `sql/ai_execution_record_skill.sql` | 代码默认与出厂种子同步为“测试范围”；固定schema允许需求来源，并明确no为临时行键。种子不再模糊UPDATE已有自定义模板，也不自动重设已有采样参数。 |
| `sql/ai_execution_record_skill_upgrade_20261201.sql` | 只对已核对的完整旧默认做BINARY精确比较，归一CRLF/LF；先SELECT审核再人工执行UPDATE。自定义及未识别历史模板不匹配，需人工审查或技能页恢复默认。本轮未执行SQL。 |
| 前端 `src/views/projectProcess/initialTest/initialTestGuidelines/components/GenerateExecutionRecordDialog.vue` | 明示1～7、合并/分列依据、空依据跳过及ZIP说明；成功文案改“文件已生成”，不声称全部补全成功。 |

AI补全只用于本次导出；原有结果表清空/重建代码保留，但生成的两字段没有加入落库对象。未新增数据库字段、任务平台或额外服务。

## 可重复验证与证据

后端新增 `ras-assessment/src/test/java/com/zjsc/ras/assessment/util/ExecutionRecordFillRegression.java`，前端提供 `script/verify-execution-record-fill.ps1`。它使用真实补全实现、导出Service、批量Controller、POI及poi-tl；DeepSeek客户端、凭证、Redis、查询及所有持久化方法均为内存替身。缺模板、磁盘/ZIP写入错误均是测试注入。测试日志中相应WARN/ERROR及堆栈为预期的错误传播断言。

运行方式（PowerShell）：

```powershell
# 后端目录，使用已有本地依赖，7模块编译
$env:JAVA_HOME = 'C:/Program Files/Java/jdk1.8.0_281'
& D:/tools/apache-maven-3.9.16/bin/mvn.cmd -o -s D:/tools/maven-settings.xml -pl ras-assessment -am -DskipTests compile

# 前端目录
& ./node_modules/.bin/vue-tsc.cmd -b
& ./script/verify-execution-record-fill.ps1
```

首轮结果：后端 `BUILD SUCCESS`（7个反应堆项目成功，472源文件编译；仅已有弃用/unchecked警告），前端vue-tsc退出0无报错，离线回归 `ALL PASS checks=1255`。另离线提取比较确认代码默认=出厂种子=定向升级新模板，升级旧模板仅改变范围措辞，种子无UPDATE；没有执行真实SQL。独立审核随后发现原1255项未覆盖的字段类型校验缺陷，本轮补修与新增证据见文末；不能把首轮1255项通过解读为全部错误JSON已被拒绝。

| 检查 | 真实执行的断言 |
| --- | --- |
| 1～7覆盖、合并/分列 | 生成并重新打开12个Excel（两种模式×6种特性）；可靠性专用入口实际输出docx，检查12列、两字段、原用例正文、标题合并和换行。 |
| 说明与来源 | 同时提供说明和来源，部分行只有来源，混入禁用/空来源/其他项目配置；检查提示词保留说明与来源顺序、排除无效来源和标题。合并不传来源。 |
| 重复/错误编号 | 同scope重复业务编号、跨sheet相同编号，模型回传键+名称与全角空格；检查C/D对应各原行。直接回归1FA/15FA、最长前缀与错误编号拒绝。 |
| 模型不完整/失败 | 缺字段、少返回、错键、同键重复、无cases、缺凭证、凭证解析异常、中间批次抛错。实际Excel检查单字段保留和25行中13行成功、12行失败。 |
| 无依据/空范围 | 空特性不调AI；全部无依据只记录原因；标题不计叶子输入。 |
| 入口与持久化隔离 | 共享Word入口无额外AI调用；Fake持久化捕捉结果重建，断言落库对象没有AI两字段。 |
| 实际ZIP及8/9 | 调用真实批量Controller生成 `controller-all-features.zip`，逐文件解包重读；文档集核查表、性能10列和原正文保留，无8/9补全调用；说明包含缺行及无依据的文件和范围。 |
| 截图专用回归 | 实际走原截图渲染，合并及分列，检查功能性/兼容性动态6列及其他5列、来源/正文和无补全调用。缺截图模板传播错误。 |
| 真正文件错误 | 缺Word模板、写入异常、Controller的ZIP写入异常必须抛出，不能被AI降级捕获；完整任务不生成误导性失败说明。 |
| 规模与批次数 | 25个范围×121条=3025条，临时键匹配与实际生成流程全部成功，精确为275批。只证明批次数/映射/可控内容处理，不证明真实AI延迟。 |

现存证据目录：`D:/project-doc-archive/rebuild_project/2026-12-02/logs/execution-record-fill/`（2026-12-02 从原 `D:/project/rebuild_project/logs/execution-record-fill/` 迁出；仓库已有logs忽略规则，不把二进制产物纳入代码改动）。包含 `backend-compile.log`、`frontend-typecheck.log`、`regression.log`、`verification-summary.txt`、`prompt-seed-check.txt`、产物SHA256清单、12个Excel、可靠性/截图Word、部分失败Excel和实际Controller ZIP。脚本重跑可重建fixture模板及文件。所有Word使用测试自造的最小循环模板，专用表格生成器为真实生产代码；本轮验证结构及内容，不等于部署模板的视觉验收。

## 耗时评估与待环境验收

- 前端接口超时保留300000ms。两套候选Nginx配置并存：仓库 `D:/project/rebuild_project/nginx/default.conf.template:46-48` 为connect=60s、read/send=300s，`Dockerfile:22` 将模板复制到容器；本机 `C:/nginx/conf/nginx.conf:30-32` 为connect/send/read均30s。原记录“两工作区未检索到Nginx配置文件”不成立，已按独立审核纠正。目标部署链、运行实例采用哪份配置及实际生效值尚未确认，未修改任何代理/服务配置。若实际read为30s，同步预算会进一步收紧。
- 补全仍按每范围 `ceil(有效依据行数/12)` 串行，项目总批数为各子系统/子特性之和。25范围×121行的fixture为275批；要在300秒内完成，扣除查询/渲染/传输前，平均每批也需低于约1.09秒。因此本轮不能认定该规模能满足同步预算。
- `DeepSeekProperties` 代码默认60秒，而仓库 `ras-admin/src/main/resources/application.yml` 实际配置单次180秒、重试2次。按持续读超时估算，单批三次尝试约540秒+1/2秒退避，连接阶段还有独立超时；单批异常重试就可能超过前端300秒。运行时覆盖值尚未核验。
- 请求报告现在记录计划/实际批数和总耗时，便于环境验收采样。可控模型的毫秒级耗时只覆盖本地逻辑，不能折算真实AI耗时。本轮按确认方案没有引入异步平台或提高服务超时。
- **待验收**：测试编号 `21457306699-001` / 项目 `分列项目测试-001` 的真实ZIP逐特性完整验收，真实模型的业务语义/文案质量、另一个合并项目、代表规模全链路耗时、目标代理配置；部署专用Word模板的视觉分页和换行。用户已查看实际下载文件并确认主功能有内容；这不构成错误格式回归或全部特性最终验收证明。本补修会话未执行这些外部操作，未宣称全链路已通过。
- 若代表规模超过同步预算，需解决耗时或另行确定异步方案后才能验收该规模；下载成功本身不等于两字段全部成功，未完成项以说明文件核对。

## 提示词升级与独立审核建议

代码默认和新安装种子已经泛化；已保存技能仍优先使用其原模板，保留自定义语义。部署人员应先审查定向SQL的SELECT候选完整内容，再决定是否运行后半段UPDATE；未匹配模板逐条审查，不能用LIKE或无条件覆盖。旧占位符继续有效，固定输出规则统一支持来源与临时行键。

原审核会话可先读本记录，再查看两个仓库暂存及未暂存diff，复跑上述命令并打开本地ZIP/Excel/Word证据。代码变更与离线验证已完成；真实环境、性能和视觉验收尚未完成。无需也未向原会话或其他人主动发消息。

## 2026-12-01 审核P2补修交付（待原审核会话复核）

本节为实施会话的补修记录，独立审核结论仍由原会话给出。本轮没有提交、推送、部署、启动/重启服务、修改真实数据库或调用真实AI。原1255项测试源码保持不变，已有其他修改继续保留；`application-dev.yml` 的补修前后SHA256一致。

### 修复方式及新增文件

- `AiExecutionRecordServiceImpl.java:152-156` 改用 `item.get("precondition")` / `item.get("step")` 取得原始值，并由 `readGeneratedText`（166行起）分别校验。只接受String并trim；非String标明“字段类型错误：具体字段（应为字符串）”，缺失/null/空白标明“字段缺失：具体字段”。全角空白也按缺失处理，返回空字符串。
- 单侧合法字符串仍保留，非法侧不进入字段内容；两侧均无有效文字时不写入结果。任一字段有问题均保留该行原因，不增加完整成功计数。两个字段的问题一起列出，继续通过原请求报告映射到文件、范围和业务编号。
- 结果仍在整批解析后提交，重复键拒绝、少返回识别、临时键映射和1～7输出路径均沿用本轮前实现；没有改变补全降级或落库语义。
- 新增 `ras-assessment/src/test/java/com/zjsc/ras/assessment/util/ExecutionRecordFieldTypeRegression.java`：真实生产补全Service逐项解析，随后实际生成、重读Excel和调用原Controller生成ZIP。只用内存查询/持久化替身及确定模型JSON。
- `script/verify-execution-record-fill.ps1` 现在同时编译两个测试类，依次运行原1255项及新的字段类型回归。无需修改旧测试或旧审核探针。
- 更正上文及确认方案中的Nginx事实：仓库容器模板connect60/read300/send300秒，与本机候选30秒配置并存；目标部署链及生效值尚未确认。

### 本轮命令与结果

```powershell
# D:/project/risk_assessment_system
$env:JAVA_HOME = 'C:/Program Files/Java/jdk1.8.0_281'
& D:/tools/apache-maven-3.9.16/bin/mvn.cmd -o -s D:/tools/maven-settings.xml -pl ras-assessment -am -DskipTests compile

# D:/project/rebuild_project
& ./node_modules/.bin/vue-tsc.cmd -b
& ./script/verify-execution-record-fill.ps1 -OutputDirectory 'D:/project/rebuild_project/logs/execution-record-fill-type-validation'
```

- 后端七模块 `BUILD SUCCESS`，本轮最终编译12月1日19:57:59（上海时间）完成，472个assessment源文件重新编译；仅已有弃用和unchecked警告。
- 前端vue-tsc退出0无错误；两个仓库diff空白检查通过，仅换行规范提示。
- 原回归仍为 `ALL PASS checks=1255`，覆盖重复键、少返回、跨sheet、1～7、合并/分列、局部失败、真实文件错误及8/9专用分支。
- 新回归为 `FIELD TYPE ALL PASS checks=1092; malformed scenarios=86`。四类非字符串对象/数组/数字/布尔分别放在两侧，含两侧均非法及混合；null/缺失/空串/ASCII空白、全角空白、非空对象/数组均覆盖。正常两字符串单独校验trim及完整成功。
- 实际Excel/Controller ZIP的86条错误格式输入：输入86、完整0、其他未完成86，计划/实际8批；逐单元格断言非法内容不写入、有用的另一字符串保留，逐条核对生成说明中的文件、范围、原编号与两个字段具体原因。正常两字符串另生成Excel，完整1、无未完成说明。
- 负对照使用补修前生产源码编译到单独的证据目录，运行同一新测试，预期在 `object-valid-step` 字段原因断言失败；修复后的生产类运行全部通过。未覆盖或回写生产target类。该对照证明新测试确实能捕获原P2。

本轮证据现存于 `D:/project-doc-archive/rebuild_project/2026-12-02/logs/execution-record-fill-type-validation/`（原 `D:/project/rebuild_project/logs/execution-record-fill-type-validation/`，2026-12-02 迁出）：

| 证据 | 内容 |
| --- | --- |
| `backend-compile.log`、`frontend-typecheck.log` | 必要编译和类型检查；前端日志为空表示无错误。 |
| `regression.log`、`verification-summary.txt` | 原1255项及新增1092项实际运行结果；原文件异常注入堆栈仍是预期断言。 |
| `field-types/service-field-types.tsv` | 每种原始JSON值、保留字段和精确未完成原因。 |
| `field-types/malformed-values.xlsx` | 86条错误格式输入的实际Excel产物，有效单字段保留。 |
| `field-types/malformed-values-controller.zip` | 真实Controller生成的Excel及生成说明；已解包重读验证。 |
| `field-types/malformed-values-生成说明.txt`、`field-types/excel-report-summary.txt` | 完整数0、未完成86以及各文件/编号/具体字段原因。 |
| `field-types/normal-strings.xlsx` | 正常两字符串成功路径。 |
| `baseline/negative-control.log`、`negative-control-summary.txt` | 补修前源码在新增测试中按预期失败。 |
| `source-sha256.txt`、`artifact-sha256.txt`、`baseline/` | 本轮源码/产物校验值、修改前源码及工作区状态，便于独立复核。 |

剩余限制保持：用户已看实际下载文件确认主功能有内容，仍需逐特性最终验收、真实AI语义、部署Word模板视觉分页、目标代理配置及代表规模全链路耗时验证。本轮错误格式检查全部为确定返回的离线验证，不构成真实AI/环境验收；不宣称原审核已通过。当前停在补修交付状态，由原会话复核并按用户授权决定提交。

交付时收到审核端回传：已独立复跑当前脚本，原1255项、新增1092项（86种异常场景）通过，另有独立13例检查通过。本段仅记录审核端通知；最终审核结论与两仓库提交由原会话完成，实施会话到此停止扩大改动，不提交。
