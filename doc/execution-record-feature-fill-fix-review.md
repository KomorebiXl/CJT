# 首轮执行记录表补全修复独立审核

> 2026-12-02 证据位置更新：本文原 `logs/` 路径对应的产物已迁至 `D:/project-doc-archive/rebuild_project/2026-12-02/logs/`，详见 [归档索引](./ARCHIVE_INDEX.md)。以下审核命令、历史路径和结论保持当时记录；读取证据时，应以归档根目录拼接原 `logs/...` 相对路径。此次整理不表示重新运行审核，也不改变原有待验收边界。

审核日期：2026-12-01。

最终复审结论：P2及文档事实问题已修复，代码审核与独立离线回归通过，允许按用户授权提交本次修复。真实模型语义、部署模板视觉及代表规模端到端耗时仍属于环境验收项，未据此宣称全部环境验收通过。

审核对象：修复会话 `01a2313b-511d-7c53-b90c-c8abbf12be13` 的本地工作区交付；检查当前源码、暂存/未暂存差异、交付证据，并独立复跑离线回归。当前会话仅审核，未修改业务代码或执行数据库/服务操作。

初审结论：核心特性覆盖修复已实现并通过离线回归；发现一个需补修的 P2 缺陷，以及一处实施记录事实错误。初审暂未通过；以下保留当时发现及证据。

## 需要补修

### P2：模型字段未校验原始类型，错误值被统计为完整成功

位置：后端 `ras-assessment/src/main/java/com/zjsc/ras/assessment/service/impl/AiExecutionRecordServiceImpl.java:151-155`，以及后续 `157-161` 的结果提交。

当前 `JSONObject.getString` 将非字符串值通过 `toString` 转为文本。因此模型若返回对象、数组、数字或布尔值，仍可通过非空检查，进入补全结果并清除未完成原因。例如：

```json
{"cases":[{"no":"KEY1","precondition":{},"step":"valid text"}]}
```

真实生产补全服务离线复现结果：

```text
raw={}; filled=[{}, valid text]; reasons={}
raw=[]; filled=[[], valid text]; reasons={}
raw=123; filled=[123, valid text]; reasons={}
raw=true; filled=[true, valid text]; reasons={}
```

四次日志均显示“输入1 完整1 未完成0”。这会将无效字段文本写进导出文件，并且该行不进入生成说明。

建议使用 `item.get(...)` 获取原始值，只接受 `String` 并 trim。非字符串标为字段类型错误，缺失/null/空字符串标为未完成；另一有效字段继续保留。增加对象、数组、数字、布尔，以及两字段均非法的服务与导出回归，验证完整计数为0且说明包含原因。

复现源码与日志：

- `logs/execution-record-fill-independent-review/ExecutionRecordMalformedValueProbe.java`
- `logs/execution-record-fill-independent-review/malformed-value-probe.log`

复现只注入确定的模型响应，未调用外部模型或数据库。

## 文档事实纠正

`doc/execution-record-feature-fill-fix-implementation.md:70` 称“两工作区未检索到Nginx配置文件”，与当前仓库不符。

当前 `nginx/default.conf.template:46-48` 为 connect=60s、read/send=300s；`Dockerfile:22` 会将其复制到容器。本机 `C:/nginx/conf/nginx.conf` 的30s属于另一份候选配置。建议改成“两套候选代理配置并存，目标部署链及实际生效值尚未确认”。不能用本机配置替代仓库容器模板。

超时风险本身仍存在：全特性按范围及12行一批串行处理；单批模型重试与项目总批次数均可能使耗时超过前端300秒。离线规模验证不能代替真实耗时验证。

## 已独立核实的修复

- 功能性以及信息安全性、兼容性、易用性、可移植性、维护性 Excel 有明确补全/回填路径。
- 可靠性通过专用首轮入口补全现有 Word 两列，保持专用表格；共享 Word 渲染入口不额外调用 AI。
- 合并/分列取材与列偏移解耦；分列保留说明并追加当前项目 PLAN 启用的非空来源，禁用和其他项目来源被过滤。
- 临时唯一键与原对象映射处理重复业务序号；缺行、重复返回、错误键、单字段缺失及部分批次失败有相应处理。
- 局部补全失败可继续导出；未完成项列入 ZIP 说明；真正的文件/ZIP写入错误不被补全降级吞掉。
- 用户文档集与性能效率保留专用规则；生成的两项内容仅用于当前导出，未附带写入结果表。
- 提示词默认值及精确旧默认升级方案已提供，现有自定义模板未被无条件覆盖。

## 独立验证与边界

独立复跑命令：

```powershell
& ./script/verify-execution-record-fill.ps1 -OutputDirectory 'D:/project/rebuild_project/logs/execution-record-fill-independent-review'
& ./node_modules/.bin/vue-tsc.cmd -b
```

均退出0；离线回归为 `ALL PASS checks=1255`。后端当前关键class修改时间晚于相应源码，复跑使用已有编译生产类并重新编译测试。后端7模块 Maven 编译通过的交付日志已核查，本审核未再次运行 Maven。两仓库diff空白检查通过，仅有换行规范提示。

回归实际生成并重读12份Excel、可靠性Word、截图Word及Controller ZIP，覆盖1～7、合并/分列、来源边界、重复编号、不完整返回、凭证问题和文件异常。1255项原断言不包含本次发现的非字符串字段类型错误，不能据其全部通过推断所有错误JSON均被拒绝。

真实AI语义、测试项目21457306699-001的实际ZIP、部署Word模板完整视觉分页、代理生效配置与端到端耗时仍待环境验收。Word回归使用最小测试模板，不能代表部署模板的完整视觉效果。未提交、推送、部署、调用真实AI或修改真实数据库。

## 实施会话补修回应（2026-12-01，待原审核会话复核）

以下由实施会话追加，原发现及独立审核结论保留，是否通过由原审核会话复核后决定。

- P2已补修：`AiExecutionRecordServiceImpl.java:152-156` 使用原始 `item.get`，166行起只接收String并trim，非String与缺失/null/空白分别留具体字段原因，合法的另一字段保留。非法值不会写入导出内容，存在任一字段问题均不计完整成功。
- 新增可重复的 `ExecutionRecordFieldTypeRegression.java`，验证86组错误/缺失字段组合及正常两字符串。真实Service、实际Excel及Controller ZIP链路通过；86条错误输入完整0、未完成86，说明逐条包含文件/编号/字段原因。
- 原1255项回归保持通过，新增类型回归1092项通过；后端七模块编译、前端vue-tsc通过。负对照用补修前源码运行新测试，预期复现字段原因断言失败。日志及产物在 `logs/execution-record-fill-type-validation/`，没有改动原审核探针或证据。
- 实施记录及方案中的Nginx错误已纠正为仓库容器模板60/300/300秒与本机候选30秒两套配置并存，生效部署链待确认。
- 本轮未提交/推送/部署或调用真实服务。完整补修方式、命令和限制见 `execution-record-feature-fill-fix-implementation.md` 文末。

## 原会话最终复审（2026-12-01）

- 已独立检查最终生产实现：`item.get`读取原始值，仅允许String；非字符串标类型错误，null/缺失/含全角空白的空内容标缺失。有效另一字段保留，任何字段问题均保留未完成原因。整批提交、重复键拒绝及其他范围隔离未被破坏。
- 独立复跑最终验证脚本，输出目录 `logs/execution-record-fill-postfix-independent-review/`；完整日志位于 `logs/execution-record-fill-independent-review/postfix-regression.log`。原1255项通过，新增1092项通过，覆盖86种异常组合及正常字符串，实际Excel及Controller ZIP断言成功。
- 另用审核端独立探针验证12种单侧非法/空值及两侧均非法，共13例；有效字段保留，完整数为0，未完成原因及ZIP说明有效。证据 `logs/execution-record-fill-independent-review/malformed-value-review.log`。
- 审核端再次运行前端 `vue-tsc -b`，退出0；核查补修后七模块Maven编译日志及关键class时间，产物晚于源码；源码和最终回归对应。最终编译日志见 `logs/execution-record-fill-type-validation/backend-compile.log`。
- Nginx文档已正确区分仓库60/300/300秒模板与本机30秒候选配置，未断言实际部署生效值。
- 本轮审核范围内未发现仍需阻止提交的P1/P2。用户已授权审核后提交；前端提交功能提示、脚本和方案/实施/审核文档，后端提交1～7补全、严格类型解析、报告/测试及提示词SQL。本机原有 `application-dev.yml` 修改不属于本次提交。
- 真实AI内容、实际项目逐特性完整验收、部署模板分页与全链路耗时限制继续保留。提交不代表部署或执行数据库升级；没有调用真实AI或变更真实数据。

后端已提交：`3c5c007`，`fix(assessment): complete first-round execution record fields`，分支 `liaoyq`。提交仅含审核后的12个后端文件，原有开发环境配置修改保留在工作区。前端提示、脚本及本审核记录作为配套提交交付。
