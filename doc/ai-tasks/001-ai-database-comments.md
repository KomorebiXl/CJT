# 001 — AI 数据库注释缺失与乱码修复

- 状态：待验收
- 方案版本：v1
- 制定日期：2026-12-11
- 工作区基线：前端已有无关修改及未跟踪 doc/sql/upgrade_v2_0_ai.sql，均保留；后端工作区干净。

## 目标与范围

修复开发库 192.168.1.71:3306/risk_assess_dev 的 AI 表注释缺失和乱码，同时修正源建表、升级 SQL 与 2.0 首次上线 SQL。此前只读检查发现 36 个空字段注释、3 个乱码表注释和 ai_user_config 的 9 个乱码字段注释。

## 实施方案 v1

1. 复用后端 application-dev.yml 连接配置及现有 MySQL 客户端，以 UTF-8 文件和 utf8mb4 连接执行。
2. 修正后端 sql/ai_model_config.sql、ai_model_profiles_upgrade.sql、ai_user_models_upgrade.sql 的字段注释，以及 ai_test_case_source_fallback_upgrade.sql、ai_user_models_create_time_upgrade.sql 中 MODIFY/ADD 的注释；相关源 SQL 显式设置连接字符集。
3. 修正 doc/sql/upgrade_v2_0_ai.sql，并新增独立的存量注释修复 SQL。存量脚本先检查结构与基线一致，再只修改 COMMENT；兼容历史表未安装的环境，缺少已安装表的目标字段则停止。
4. 在 script/db/ 中新增专用执行与验证工具，在 logs/ai-schema-comments-20261211/ 保存结构基线、备份、验证结果与后端文件修改前后副本。
5. 完整备份开发库后执行，验证字段定义（除注释）、表属性（除注释）、索引约束、数据指纹保持一致，并重复执行验证幂等。

### 验收条件与验证

- 范围内 36 个空字段注释及 9 个乱码字段注释全部修复，3 个乱码表注释恢复为源定义。
- SQL 源定义与首次上线脚本的持久表列均有注释；相关 MODIFY 不丢注释。
- 增量修复重复执行无额外修改，改变字段定义的环境在 DDL 前被拒绝。
- 数据仅在服务端计算摘要，报告不输出密钥、密文或业务行内容。
- 不把开发库验证声称为生产部署成功；生产执行由用户控制。

## 用户确认与方案变更

- 来源：本聊天。上一轮已提出补齐 36 个空注释、3 个乱码表注释及 9 个乱码字段注释，修正源 SQL 与 2.0 整合 SQL，备份开发库后执行并验证。
- 用户本轮原话：“需要针对这个问题进行修复，现在都无法进行更新上线”。对应 v1，授权上述修复、开发库执行与自检。未授权提交、推送或生产部署。

## GLM 实施记录

### 实施 1（2026-12-11，方案 v1，Codex 执行）

- 实际修改：后端六个源 SQL 已修改；新增后端 sql/repair_ai_comments_20261211.sql，与本仓库 doc/sql/repair_ai_comments_20261211.sql 字节一致。修正本仓库 doc/sql/upgrade_v2_0_ai.sql 的 17 个空注释；新增 doc/sql/README.md 说明首次安装和存量修复的适用方式。新增 script/db/repair_ai_comments.py，用于本次基线保存、修复脚本生成、文件同步、全量备份、执行与核验。
- 源脚本防复发：六个相关源文件均使用 SET NAMES utf8mb4；四条来源升级 MODIFY 与创建时间 ADD/MODIFY 均保留注释。
- 实际数据库变化：开发库 36 个空字段注释、9 个乱码字段注释、3 个乱码表注释修复；另将 asset_ai_doc_set 纳入验证，合计检查 11 张 AI 表。
- 全量备份：logs/ai-schema-comments-20261211/risk_assess_dev-before-comments-20261211-095248.sql，73,773,736 字节。备份结束标记及 SHA-256 已验证，元信息在 backup.json；完整备份位于 git 忽略目录，不作为上线脚本提交。
- 验证命令：`python script/db/repair_ai_comments.py validate`。创建空的临时验证数据库，验证全部字段预检先于表 ALTER、不匹配结构被拒绝、COMMENT-only、重复执行；实际执行 15 条建表语句，覆盖 11 张表 93 个字段且无空注释；验证原来源升级四条 MODIFY 路径、创建时间 ADD/MODIFY 及重复升级。临时库已清理。结果：scratch-verification.json。
- 开发库执行命令：`python script/db/repair_ai_comments.py apply-db`。完整备份成功后执行，比较 11 张表所有字段属性及去掉 COMMENT 的 SHOW CREATE TABLE 完全一致，行数与数据 SHA-256 摘要一致，重复执行一致。结果：verification.json、before.json、after.json。
- 最后复核：`python script/db/repair_ai_comments.py verify` 通过；六个后端源文件与审阅修改稿一致；前后端存量修复 SQL 字节一致；Python 语法解析及后端 `git diff --check -- sql` 通过。
- 执行中处理：mysqldump 不接受 mysql 客户端的 connect-timeout 参数，首次备份调用失败，未执行任何业务库 DDL；移除该不兼容参数后完整备份并执行成功。
- 偏离方案：无业务范围变化。用户已在聊天授权实施，故将上一轮已确认方案补录到本文件后直接执行，没有要求重复确认；后端目录在工作区外的写入已通过执行权限审批。
- 未验证事项：未执行生产库迁移、发布或重启；未执行完整 2.0 菜单、字典和权限初始化存储过程。生产库结构与基线不同时，增量脚本会拒绝执行，须按该库实际定义生成注释修复语句。现有业务数据是否本身存在乱码不在本次已确认的注释修复范围。
- 当前状态：修复与自检完成，待独立验收；不自行登记验收通过。

## 验收记录

待独立验收。

## 交付文件整理（2026-12-11）

- 用户授权：“有用的留下，没有用的全都删掉，并且说明不要每次都往项目里面留测试脚本”。
- 保留当前首次上线 SQL `doc/sql/upgrade_v2_0_ai_20261211.sql`、存量注释修复 SQL `doc/sql/repair_ai_comments_20261211.sql`、执行说明和本任务记录。
- 清理被替代的 `doc/sql/upgrade_v2_0_ai.sql`、一次性本机工具 `script/db/repair_ai_comments.py` 及 Python 缓存。上方实施记录中的路径和命令是历史执行证据，不再代表当前可运行入口。
- 本地基线、备份与验证报告继续留在 Git 已忽略的 `logs/ai-schema-comments-20261211/`；本次整理不执行 SQL、不改变既有验收结论。

## SQL 归属纠正（2026-12-11）

- 数据库脚本统一维护于后端仓库 `D:/project/risk_assessment_system/sql/`：首次上线使用 `upgrade_v2_0_ai_20261211.sql`，存量注释修复使用 `repair_ai_comments_20261211.sql`，执行说明见 `README-ai.md`。
- 首次上线 SQL 迁移前后 SHA-256 一致；后端已有的注释修复 SQL 与前端副本 SHA-256 一致，沿用后端文件。前端 `doc/sql/` 的三份文件已删除。
- 上文的前端 SQL 路径保留为历史记录，当前入口以上述后端目录为准。本次只整理文件归属，未执行数据库 SQL。
