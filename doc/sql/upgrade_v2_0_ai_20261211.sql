-- 2.0 首次上线：AI 功能数据库初始化（2026-12-11 重新生成版，单文件执行）
-- 重新生成日期：2026-12-11。适用：现有业务库尚未安装 AI 功能。
-- 用户确认范围：尚未上线 AI 功能，需要整合本次全部 AI 相关变更。
-- 本次授权原话：“重新生成一条，SQL表有修复”；沿用“只生成，不用验证”的要求。
-- 已同步 2026-12-11 修复后的源表定义与中文 COMMENT；本次未执行 SQL 或数据库验证。
-- 历史记录：此前注释专项修复验证过抽取的建表语句，不代表本次文件已验证。
-- 本文件的完整建表、种子、菜单与权限初始化过程未执行；不是业务系统全量建库脚本。
--
-- 用法：先备份目标业务库，停止应用写入；选择正确数据库后完整运行本文件。
-- mysql --default-character-set=utf8mb4 -h HOST -P PORT -u USER -p DATABASE < upgrade_v2_0_ai_20261211.sql
-- 不要使用 --force；遇到错误应停止，保留输出并核查原因。
-- 需要 MySQL 8.0+，以及建表、建索引、临时表、CREATE/ALTER ROUTINE、EXECUTE 和数据读写权限。
-- DELIMITER 是客户端脚本指令；图形客户端请选择“执行脚本”，不要逐条执行过程正文。
--
-- 来源：后端 sql/ai_test_case.sql、ai_test_case_source_fallback_upgrade.sql、
-- ai_execution_record_skill.sql、ai_user_config.sql、ai_user_models_upgrade.sql，
-- test_case_feature_menu.sql、test_case_central_download_menu.sql 及当前 Controller/Mapper。
-- 直接使用最终表结构，不运行旧全局模型迁移，不导入开发库模型、密钥、用户或角色数据。
-- 已有完整 2.0 结构时可补齐缺失种子和菜单；已有旧版 AI 表时拒绝执行，须另做增量升级。
-- 菜单按业务路径定位，ID 使用自增；不删除旧菜单，不覆盖已有技能、模型与启用指针。
-- 仅给正常系统管理员角色授予新增管理/AI 操作权限。
-- 普通系统角色、项目角色的 AI 操作权限，执行后由管理员按实际职责分配。
-- DDL 会隐式提交；本文件不是全局原子事务。失败后已创建的表/索引可能保留。
-- 禁止与其他菜单写入、迁移脚本并发执行。

SET NAMES utf8mb4;

DELIMITER $$
DROP PROCEDURE IF EXISTS deploy_v2_0_ai_20261211$$
CREATE PROCEDURE deploy_v2_0_ai_20261211()
BEGIN
  DECLARE v_admin BIGINT;
  DECLARE v_execution BIGINT;
  DECLARE v_parent BIGINT;
  DECLARE v_menu BIGINT;
  DECLARE v_existing BIGINT;
  DECLARE v_i INT DEFAULT 1;
  DECLARE v_total INT;
  DECLARE v_lock INT DEFAULT 0;
  DECLARE v_lock_name VARCHAR(64);
  DECLARE v_kind CHAR(1);
  DECLARE v_key VARCHAR(64);
  DECLARE v_parent_key VARCHAR(64);
  DECLARE v_name VARCHAR(50);
  DECLARE v_path VARCHAR(200);
  DECLARE v_component VARCHAR(255);
  DECLARE v_perms VARCHAR(100);
  DECLARE v_order INT;
  DECLARE v_project TINYINT;
  DECLARE v_message VARCHAR(128);
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    DROP TEMPORARY TABLE IF EXISTS tmp_v2_ai_menu;
    IF v_lock = 1 THEN
      DO RELEASE_LOCK(v_lock_name);
    END IF;
    RESIGNAL;
  END;

  IF DATABASE() IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Select the target business database before running this script';
  END IF;
  SET v_lock_name = CONCAT('deploy_v2_ai_', LEFT(SHA2(DATABASE(), 256), 40));
  SELECT GET_LOCK(v_lock_name, 0) INTO v_lock;
  IF v_lock IS NULL OR v_lock <> 1 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Another V2 AI deployment is running';
  END IF;

  -- 所需业务表必须已存在且为 InnoDB；不初始化或覆盖原业务数据。
  IF (SELECT COUNT(*) FROM information_schema.tables
      WHERE table_schema = DATABASE() AND engine = 'InnoDB' AND table_name IN (
        'sys_menu', 'sys_role', 'sys_role_menu', 'subject_role_menu',
        'sys_dict_type', 'sys_dict_data', 'sys_user', 'risk_subject',
        'asset_acceptance_plan', 'asset_acceptance_result', 'risk_subject_item_basis_config'
      )) <> 11 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Required business tables are missing or not InnoDB';
  END IF;

  IF (SELECT COUNT(*) FROM sys_menu
      WHERE parent_id = 0 AND path = 'adminManagement' AND menu_type = 'M' AND status = '0') <> 1 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Expected one active adminManagement root menu';
  END IF;
  SELECT menu_id INTO v_admin FROM sys_menu
  WHERE parent_id = 0 AND path = 'adminManagement' AND menu_type = 'M' AND status = '0';

  IF (SELECT COUNT(*) FROM sys_menu
      WHERE path = 'executionLog' AND menu_type = 'M' AND subject_large_type = 10
        AND subject_type = '8' AND status = '0') <> 1 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Expected one active executionLog menu for subject 10/8';
  END IF;
  SELECT menu_id INTO v_execution FROM sys_menu
  WHERE path = 'executionLog' AND menu_type = 'M' AND subject_large_type = 10
    AND subject_type = '8' AND status = '0';

  -- 发现历史结构时不猜测迁移路径；本脚本只适用首次上线或完整结构的补跑。
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE()
             AND table_name IN ('ai_model_config', 'ai_model_profile', 'ai_model_active')) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Legacy global AI model tables exist; use a reviewed incremental migration';
  END IF;
  IF EXISTS (
    SELECT 1 FROM information_schema.tables t
    WHERE t.table_schema = DATABASE() AND (
      (t.table_name = 'ai_function_point' AND NOT EXISTS (
        SELECT 1 FROM information_schema.columns c WHERE c.table_schema = DATABASE()
          AND c.table_name = t.table_name AND c.column_name = 'item_ref' AND c.is_nullable = 'NO'))
      OR (t.table_name = 'asset_ai_test_case' AND (
        (SELECT COUNT(*) FROM information_schema.columns c WHERE c.table_schema = DATABASE()
          AND c.table_name = t.table_name AND c.column_name IN ('item_ref', 'subject_id', 'generation_hash', 'case_type')) <> 4
        OR NOT EXISTS (SELECT 1 FROM information_schema.statistics s WHERE s.table_schema = DATABASE()
          AND s.table_name = t.table_name AND s.index_name = 'uk_item_case' AND s.non_unique = 0)))
      OR (t.table_name = 'ai_user_model' AND NOT EXISTS (
        SELECT 1 FROM information_schema.columns c WHERE c.table_schema = DATABASE()
          AND c.table_name = t.table_name AND c.column_name = 'create_time' AND c.is_nullable = 'NO'))
    )
  ) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Existing AI schema is an old version; this fresh-install script will not migrate it';
  END IF;

  -- 1. AI 最终表结构（8 张）。统一 utf8mb4；外键仅限制用户模型内部归属。
CREATE TABLE IF NOT EXISTS `asset_ai_test_case` (
  `id` varchar(32) NOT NULL COMMENT '主键id',
  `result_id` varchar(32) DEFAULT NULL COMMENT '验收测试结果id（asset_acceptance_result.id）',
  `item_ref` varchar(40) NOT NULL COMMENT '测试用例逻辑身份 P:planId/R:resultId',
  `subject_id` varchar(32) DEFAULT NULL COMMENT '项目id，历史孤儿保持NULL待核对',
  `generation_hash` varchar(64) DEFAULT NULL COMMENT '生成输入指纹；历史记录不可伪造回填',
  `expansion_json` mediumtext COMMENT 'AI扩写结果JSON（basis/requirementDesc/precondition/step/dataRows/priority）',
  `status` tinyint(1) DEFAULT '1' COMMENT '生成状态（1成功 2降级-原文回填 3失败）',
  `model` varchar(64) DEFAULT NULL COMMENT '生成模型',
  `case_type` varchar(8) DEFAULT 'detail' COMMENT '用例版本（detail详细-功能点拆分 simple常规-一测试项一用例；两版并存）',
  `create_by` varchar(32) DEFAULT '' COMMENT '创建者',
  `create_time` datetime DEFAULT NULL COMMENT '创建时间',
  `update_by` varchar(32) DEFAULT '' COMMENT '更新者',
  `update_time` datetime DEFAULT NULL COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_item_case` (`item_ref`, `case_type`),
  KEY `idx_ai_subject` (`subject_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='AI测试用例扩写结果';

CREATE TABLE IF NOT EXISTS `ai_skill` (
  `id` varchar(32) NOT NULL COMMENT '主键id',
  `trigger_point` varchar(16) NOT NULL COMMENT '触发点（字典ai_trigger_point，AI功能路由键）',
  `name` varchar(128) DEFAULT NULL COMMENT '技能名称',
  `prompt_template` mediumtext COMMENT '提示词模板（占位符：${item}/${precondition}/${step}/${subjectName}/${subsystemName}）',
  `temperature` decimal(3,2) DEFAULT NULL COMMENT '采样温度（0-2，空=用户当前模型配置；技能显式值优先）',
  `top_p` decimal(3,2) DEFAULT NULL COMMENT '核采样top_p（0-1，空=模型默认）',
  `max_tokens` int DEFAULT NULL COMMENT '最大输出tokens（输出上限，空=服务端默认）',
  `enable` tinyint(1) DEFAULT '1' COMMENT '启用标志（0不启用，1启用）',
  `remark` varchar(255) DEFAULT NULL COMMENT '备注',
  `create_by` varchar(32) DEFAULT '' COMMENT '创建者',
  `create_time` datetime DEFAULT NULL COMMENT '创建时间',
  `update_by` varchar(32) DEFAULT '' COMMENT '更新者',
  `update_time` datetime DEFAULT NULL COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_trigger_point` (`trigger_point`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='AI技能配置';

CREATE TABLE IF NOT EXISTS `ai_function_point` (
  `id` varchar(32) NOT NULL COMMENT '主键id',
  `result_id` varchar(32) DEFAULT NULL COMMENT '测试项id（asset_acceptance_result.id）',
  `item_ref` varchar(40) NOT NULL COMMENT '测试用例逻辑身份 P:planId/R:resultId',
  `subject_id` varchar(32) NOT NULL COMMENT '项目id（冗余，范围查询用）',
  `name` varchar(255) DEFAULT NULL COMMENT '功能点名称',
  `description` text COMMENT '功能点描述（可独立执行验证的操作）',
  `source_text` text COMMENT '提取来源原文片段',
  `source_hash` varchar(64) DEFAULT NULL COMMENT '提取时素材hash（说明变更阻断生成用）',
  `point_type` char(1) DEFAULT '1' COMMENT '1功能点 0非功能（剔除区）',
  `remove_reason` varchar(64) DEFAULT NULL COMMENT '剔除理由（point_type=0）',
  `status` char(1) DEFAULT '0' COMMENT '评审状态（0待评审 1已确认 2已剔除）',
  `sort` int DEFAULT '0' COMMENT '顺序',
  `del_flag` char(1) DEFAULT '0' COMMENT '删除标志（0存在 1删除）',
  `create_by` varchar(32) DEFAULT '' COMMENT '创建者',
  `create_time` datetime DEFAULT NULL COMMENT '创建时间',
  `update_by` varchar(32) DEFAULT '' COMMENT '更新者',
  `update_time` datetime DEFAULT NULL COMMENT '更新时间',
  PRIMARY KEY (`id`),
  KEY `idx_result_id` (`result_id`),
  KEY `idx_item_ref` (`item_ref`, `del_flag`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='AI功能点提取结果（两段式评审）';

CREATE TABLE IF NOT EXISTS `asset_ai_doc_set` (
  `id` varchar(32) NOT NULL COMMENT '主键id',
  `subject_id` varchar(32) NOT NULL COMMENT '项目id',
  `step` mediumtext COMMENT 'AI扩写的核查步骤',
  `status` tinyint(1) DEFAULT '1' COMMENT '生成状态（1成功 2降级-固定步骤兜底 3失败）',
  `model` varchar(64) DEFAULT NULL COMMENT '生成模型',
  `create_by` varchar(32) DEFAULT '' COMMENT '创建者',
  `create_time` datetime DEFAULT NULL COMMENT '创建时间',
  `update_by` varchar(32) DEFAULT '' COMMENT '更新者',
  `update_time` datetime DEFAULT NULL COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_subject_id` (`subject_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='AI用户文档集核查步骤';

CREATE TABLE IF NOT EXISTS `ai_user_config` (
  `id` varchar(32) NOT NULL COMMENT '主键id',
  `user_id` varchar(32) NOT NULL COMMENT '用户id（sys_user.user_id）',
  `api_key_cipher` varchar(512) NOT NULL COMMENT 'AES加密后的API Key（带v1:前缀）',
  `base_url` varchar(255) DEFAULT NULL COMMENT '个人密钥绑定的服务地址（历史空值仅归官方服务）',
  `remark` varchar(255) DEFAULT NULL COMMENT '备注',
  `create_by` varchar(32) DEFAULT '' COMMENT '创建者',
  `create_time` datetime DEFAULT NULL COMMENT '创建时间',
  `update_by` varchar(32) DEFAULT '' COMMENT '更新者',
  `update_time` datetime DEFAULT NULL COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_user` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户个人AI配置';

CREATE TABLE IF NOT EXISTS ai_user_model (
  version BIGINT NOT NULL AUTO_INCREMENT COMMENT '用户模型配置版本号（自增主键）',
  user_id VARCHAR(32) NOT NULL COMMENT '所属用户id（sys_user.user_id）',
  model_id VARCHAR(100) NOT NULL COMMENT '模型标识',
  model_name VARCHAR(100) NULL COMMENT '模型显示名称',
  base_url VARCHAR(255) NOT NULL COMMENT 'AI服务地址',
  temperature DECIMAL(3,2) NOT NULL DEFAULT 0.90 COMMENT '采样温度',
  api_key_cipher VARCHAR(512) NULL COMMENT '用户私有API密钥密文',
  key_base_url VARCHAR(255) NULL COMMENT '私有密钥绑定的服务地址',
  legacy_config_id VARCHAR(32) NULL COMMENT '迁移来源的旧个人配置id',
  update_by VARCHAR(64) NOT NULL DEFAULT '' COMMENT '更新者',
  create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  update_time DATETIME NOT NULL COMMENT '更新时间',
  PRIMARY KEY(version),
  UNIQUE KEY uk_ai_user_model_owner_version(user_id,version),
  UNIQUE KEY uk_ai_user_model_legacy(legacy_config_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户自助AI模型及其私有密钥';

CREATE TABLE IF NOT EXISTS ai_user_model_active (
  user_id VARCHAR(32) NOT NULL COMMENT '所属用户id（每用户唯一启用指针）',
  config_version BIGINT NULL COMMENT '该用户启用的模型配置版本号（空表示未启用）',
  PRIMARY KEY(user_id),
  CONSTRAINT fk_ai_user_model_active_owner FOREIGN KEY(user_id,config_version)
    REFERENCES ai_user_model(user_id,version)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='每用户唯一启用指针；空账号尚无配置';

CREATE TABLE IF NOT EXISTS ai_user_model_legacy_import (
  legacy_config_id VARCHAR(32) NOT NULL COMMENT '已迁移的旧个人配置id（主键）',
  user_id VARCHAR(32) NOT NULL COMMENT '所属用户id',
  imported_at DATETIME NOT NULL COMMENT '迁移入账时间',
  PRIMARY KEY(legacy_config_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='旧个人密钥迁移账本（不含密钥）';

  -- 2. 短事务项目锁依赖的来源索引。仅缺少等效完整前缀索引时补建，不更改来源数据。
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.statistics s
    WHERE s.table_schema = DATABASE() AND s.table_name = 'asset_acceptance_plan'
      AND s.seq_in_index = 1 AND s.column_name = 'subject_id' AND s.sub_part IS NULL
  ) THEN
    IF EXISTS (SELECT 1 FROM information_schema.statistics
        WHERE table_schema = DATABASE() AND table_name = 'asset_acceptance_plan' AND index_name = 'idx_v2_ai_plan_subject') THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Index name conflict: idx_v2_ai_plan_subject';
    END IF;
    ALTER TABLE `asset_acceptance_plan` ADD KEY `idx_v2_ai_plan_subject` (subject_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.statistics s
    WHERE s.table_schema = DATABASE() AND s.table_name = 'asset_acceptance_result'
      AND s.seq_in_index = 1 AND s.column_name = 'subject_id' AND s.sub_part IS NULL
  ) THEN
    IF EXISTS (SELECT 1 FROM information_schema.statistics
        WHERE table_schema = DATABASE() AND table_name = 'asset_acceptance_result' AND index_name = 'idx_v2_ai_result_subject') THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Index name conflict: idx_v2_ai_result_subject';
    END IF;
    ALTER TABLE `asset_acceptance_result` ADD KEY `idx_v2_ai_result_subject` (subject_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.statistics s
    WHERE s.table_schema = DATABASE() AND s.table_name = 'risk_subject_item_basis_config'
      AND s.seq_in_index = 1 AND s.column_name = 'subject_id' AND s.sub_part IS NULL
      AND EXISTS (SELECT 1 FROM information_schema.statistics s2
        WHERE s2.table_schema = s.table_schema AND s2.table_name = s.table_name
          AND s2.index_name = s.index_name AND s2.seq_in_index = 2
          AND s2.column_name = 'type' AND s2.sub_part IS NULL)
  ) THEN
    IF EXISTS (SELECT 1 FROM information_schema.statistics
        WHERE table_schema = DATABASE() AND table_name = 'risk_subject_item_basis_config' AND index_name = 'idx_v2_ai_basis_subject_type') THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Index name conflict: idx_v2_ai_basis_subject_type';
    END IF;
    ALTER TABLE `risk_subject_item_basis_config` ADD KEY `idx_v2_ai_basis_subject_type` (subject_id, type);
  END IF;

  START TRANSACTION;

  -- 3. AI 触发点字典与五种出厂技能。仅新增缺失项，保留已有模板及采样参数。
  INSERT INTO sys_dict_type (dict_name, dict_type, status, create_by, create_time, remark)
  SELECT 'AI触发点', 'ai_trigger_point', '0', 'admin', NOW(), 'AI功能路由键，值为代码契约'
  FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM sys_dict_type WHERE dict_type = 'ai_trigger_point');

  INSERT INTO sys_dict_data (dict_sort, dict_label, dict_value, dict_type, status, create_by, create_time, remark)
  SELECT d.sort_no, d.seed_label, d.seed_value, 'ai_trigger_point', '0', 'admin', NOW(), d.remark
  FROM (
    SELECT 10 sort_no, '测试用例扩写' seed_label, '10' seed_value, '详细版测试用例扩写' remark
    UNION ALL SELECT 20, '测试方案提取', '20', '测试项素材中的功能点提取'
    UNION ALL SELECT 30, '测试用例常规版扩写', '30', '一测试项一用例，含正反用例'
    UNION ALL SELECT 40, '用户文档集步骤扩写', '40', '用户文档集核查步骤扩写'
    UNION ALL SELECT 50, '执行记录表补全', '50', '首轮1至7按名称、说明及需求来源补全前提和步骤'
  ) d
  WHERE NOT EXISTS (SELECT 1 FROM sys_dict_data old
    WHERE old.dict_type = 'ai_trigger_point' AND old.dict_value = d.seed_value);

INSERT INTO `ai_skill` (`id`, `trigger_point`, `name`, `prompt_template`, `enable`, `remark`, `max_tokens`, `create_time`, `update_time`)
SELECT REPLACE(UUID(), '-', ''), '10', '测试用例AI扩写',
'你是一名资深软件测评工程师，正在为「${subjectName}」项目的「${subsystemName}」子系统编写正式的测试用例文档。
请严格基于以下原始素材编写测试用例，不得虚构素材中不存在的功能、字段、页面与行为：
【用例名称】${item}
【前提条件】${precondition}
【测试步骤】${step}
编写要求：
1. 先从【用例名称】与素材中枚举出全部功能点：素材描述了多个功能时，每个功能点必须独立成一条用例，仅当素材只包含单一功能时才输出一条；
2. 每条用例的需求描述需概括该功能点验证的内容与目标；
3. 前提条件（初始化）需补充测试环境、账号与数据状态等初始化要求；
4. 步骤需在原步骤基础上细化为可执行的操作序列；
5. 输入与预期结果只能来自素材语义范围，禁止虚构素材未提及的字段名、编码规则与数值限制，可在素材语义范围内补充测试细节；
6. 禁止编写素材未明示的行为能力：如实时更新、自动刷新、定时任务、并发处理等，除非素材明确描述该行为。',
1, '默认出厂模板，可在管理页调整；输出格式约束由系统拼接，勿在此描述JSON格式', 8192, NOW(), NOW()
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM ai_skill WHERE trigger_point = '10');

INSERT INTO `ai_skill` (`id`, `trigger_point`, `name`, `prompt_template`, `enable`, `remark`, `create_time`, `update_time`)
SELECT REPLACE(UUID(), '-', ''), '20', '方案功能点提取',
'你是一名资深软件测试分析师，正在分析「${subjectName}」项目「${subsystemName}」子系统的测试项。
请从以下测试项素材中提取功能点，并把非功能描述剔除：
【测试项素材】${item}
提取要求：
1. 功能点判据：可独立执行并验证的操作；素材描述了多个功能时逐点列出，仅包含单一功能时只列一条；
2. 并列结构必须按词性判拆：顿号、分号、逗号并列的多个操作动词必须拆为独立功能点（每个动词与其共同宾语组合成一条，如素材"组织机构基本信息新增、修改、变动、停用"必须拆为"组织机构基本信息新增""组织机构基本信息修改"等四条）；而并列的名词、渠道、对象列举（如"网站、APP、公众号"）只是对同一功能的说明，不得拆分；
3. 混合句必须拆开：操作动作进功能点，纯指标性表述（性能、安全、兼容性、可靠性等约束）进剔除区；
4. 不得虚构素材中不存在的功能点，不得把素材对数据状态的描述推导为行为能力（如由"实时数据""动态数据"推导出"实时更新""自动刷新"功能，素材未明示该行为即不得提取）。',
1, '两段式出厂模板；输出格式约束由系统拼接，勿在此描述JSON格式', NOW(), NOW()
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM ai_skill WHERE trigger_point = '20');

INSERT INTO `ai_skill` (`id`, `trigger_point`, `name`, `prompt_template`, `enable`, `remark`, `create_time`, `update_time`)
SELECT REPLACE(UUID(), '-', ''), '30', '测试用例常规版扩写',
'你是一名资深软件测评工程师，正在为「${subjectName}」项目的「${subsystemName}」子系统编写正式的测试用例文档。
请严格基于以下原始素材编写常规版测试用例（整个测试项仅一条用例，不按功能点拆分），不得虚构素材中不存在的功能、字段、页面与行为：
【用例名称】${item}
【前提条件】${precondition}
【测试步骤】${step}
编写要求：
1. 输出且仅输出一条用例，用例名称取测试项名称，需求描述概括该测试项验证的内容与目标；
2. 前提条件（初始化）需补充测试环境、账号与数据状态等初始化要求；
3. 步骤需在原步骤基础上细化为可执行的操作序列；
4. 数据行必须同时包含正用例与反用例：正用例验证正常输入与预期行为，反用例验证异常输入或误操作被正确处理，输入项可有多项；
5. 输入与预期结果只能来自素材语义范围，禁止虚构素材未提及的字段名、编码规则与数值限制，禁止编写素材未明示的行为能力（如实时更新、自动刷新、定时任务、并发处理）。',
1, '常规版出厂模板（2026-11-12 反馈4）；输出格式约束由系统拼接，勿在此描述JSON格式', NOW(), NOW()
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM ai_skill WHERE trigger_point = '30');

INSERT INTO `ai_skill` (`id`, `trigger_point`, `name`, `prompt_template`, `enable`, `remark`, `create_time`, `update_time`)
SELECT REPLACE(UUID(), '-', ''), '40', '用户文档集步骤扩写',
'你是一名资深软件测评工程师，正在为「${subjectName}」项目编写用户文档集测试用例的核查步骤。
请基于以下素材编写针对测试对象文档的人工核查步骤：
【测试对象文档】${documents}
【核查项清单】${items}
编写要求：
1. 步骤为有序操作序列（1. 2. 3. 分行），描述测试人员对文档开展人工核查的具体动作；
2. 必须覆盖【核查项清单】的全部核查项，可按文档维度组织（逐份文档核查）或按核查项维度组织；
3. 仅编写素材明示的核查内容，禁止虚构文档中未提及的功能、章节或内容。',
1, '用户文档集出厂模板（2026-11-12 需求6.2）；输出格式约束由系统拼接，勿在此描述JSON格式', NOW(), NOW()
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM ai_skill WHERE trigger_point = '40');

INSERT INTO `ai_skill` (`id`, `trigger_point`, `name`, `prompt_template`, `temperature`, `top_p`, `max_tokens`, `enable`, `remark`, `create_time`, `update_time`)
SELECT REPLACE(UUID(), '-', ''), '50', '执行记录表前提步骤补全',
'你是一名资深软件测试工程师，正在为「${subjectName}」项目「${subsystemName}」测试范围编制测试结果记录表。
请根据每个测试项的用例名称、预期结果及需求来源依据（如有），编写对应的前提条件与测试步骤：
【测试项清单】
${rows}
编写要求：
1. 前提条件：执行该测试项前必须满足的账号、数据或状态准备，一句以内；无特殊前提时写"无特殊前提，系统可正常访问"；
2. 测试步骤：可逐步执行验证的操作序列，以 1. 2. 3. 分行列出，2-5 步为宜，末步应与预期结果或需求来源依据呼应；
3. 只依据用例名称、预期结果与需求来源依据的语义编写，禁止虚构其中未提及的功能、字段、页面元素与数值限制。',
0.70, NULL, 8192, 1, '执行记录表出厂模板；输出格式约束由系统拼接，勿在此描述JSON格式', NOW(), NOW()
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM ai_skill WHERE trigger_point = '50');

  -- 4. 菜单定义：按父级+路径识别，组件/权限冲突即停止，不占用固定菜单 ID。
  DROP TEMPORARY TABLE IF EXISTS tmp_v2_ai_menu;
  CREATE TEMPORARY TABLE tmp_v2_ai_menu (
    seq INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    seed_key VARCHAR(64) NOT NULL UNIQUE,
    parent_key VARCHAR(64) NOT NULL,
    menu_name VARCHAR(50) NOT NULL,
    path VARCHAR(200) NOT NULL,
    component VARCHAR(255) NULL,
    perms VARCHAR(100) NOT NULL DEFAULT '',
    menu_type CHAR(1) NOT NULL,
    order_num INT NOT NULL,
    project_menu TINYINT NOT NULL DEFAULT 0,
    menu_id BIGINT NULL
  ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

  INSERT INTO tmp_v2_ai_menu
    (seed_key, parent_key, menu_name, path, component, perms, menu_type, order_num, project_menu)
  VALUES
    ('skills', 'ADMIN', '技能管理', 'skillsManagement', 'adminManagement/skillsManagement/index', 'system:aiSkill:list', 'C', 97, 0),
    ('keys', 'ADMIN', 'AI密钥管理', 'aiKeyManagement', 'adminManagement/aiKeyManagement/index', 'system:aiUserConfig:list', 'C', 98, 0),
    ('models', 'ADMIN', 'AI 模型配置', 'aiModelConfig', 'adminManagement/aiModelConfig/index', '', 'C', 99, 0),
    ('cases', 'EXECUTION', '测试用例', 'testCases', NULL, '', 'M', 80, 1),
    ('guide', 'cases', '测试用例指引', 'testCaseGuidelines', 'projectProcess/testCases/testCaseGuidelines/index', '', 'C', 9, 1),
    ('feature1', 'cases', '功能性', 'testCasesFunctionality', 'projectProcess/testCases/testCasesFunctionality/index', '', 'C', 10, 1),
    ('feature2', 'cases', '信息安全性', 'infoSecurityTestCase', 'projectProcess/testCases/testCaseFeature/index?feature=2', '', 'C', 20, 1),
    ('feature3', 'cases', '兼容性', 'compatibilityTestCase', 'projectProcess/testCases/testCaseFeature/index?feature=3', '', 'C', 30, 1),
    ('feature4', 'cases', '可靠性', 'reliabilityTestCase', 'projectProcess/testCases/testCaseFeature/index?feature=4', '', 'C', 40, 1),
    ('feature5', 'cases', '易用性', 'easeOfUseTestCase', 'projectProcess/testCases/testCaseFeature/index?feature=5', '', 'C', 50, 1),
    ('feature6', 'cases', '可移植性', 'portabilityTestCase', 'projectProcess/testCases/testCaseFeature/index?feature=6', '', 'C', 60, 1),
    ('feature7', 'cases', '维护性', 'maintainabilityTestCase', 'projectProcess/testCases/testCaseFeature/index?feature=7', '', 'C', 70, 1),
    ('feature8', 'cases', '用户文档集', 'userDocSetTestCase', 'projectProcess/testCases/testCaseFeature/index?feature=8', '', 'C', 80, 1),
    ('feature9', 'cases', '性能效率', 'performanceTestCase', 'projectProcess/testCases/testCaseFeature/index?feature=9', '', 'C', 90, 1),
    ('skillList', 'skills', '查询技能', '#', NULL, 'system:aiSkill:list', 'F', 1, 0),
    ('skillAdd', 'skills', '新增技能', '#', NULL, 'system:aiSkill:add', 'F', 2, 0),
    ('skillEdit', 'skills', '修改及恢复技能', '#', NULL, 'system:aiSkill:edit', 'F', 3, 0),
    ('skillRemove', 'skills', '删除技能', '#', NULL, 'system:aiSkill:remove', 'F', 4, 0),
    ('keyList', 'keys', '查看密钥状态', '#', NULL, 'system:aiUserConfig:list', 'F', 1, 0),
    ('keyReset', 'keys', '清除用户密钥', '#', NULL, 'system:aiUserConfig:reset', 'F', 2, 0),
    ('caseList', 'guide', '查询测试项', '#', NULL, 'acceptance:result:list', 'F', 1, 1),
    ('caseGenerate', 'guide', 'AI提取及生成', '#', NULL, 'acceptance:result:aiTestCase:generate', 'F', 2, 1),
    ('caseRegenerate', 'guide', 'AI重新生成', '#', NULL, 'acceptance:result:aiTestCase:regenerate', 'F', 3, 1),
    ('caseDownload', 'guide', '下载测试用例', '#', NULL, 'acceptance:result:aiTestCase:download', 'F', 4, 1);

  SELECT COUNT(*) INTO v_total FROM tmp_v2_ai_menu;
  WHILE v_i <= v_total DO
    SELECT seed_key, parent_key, menu_name, path, component, perms, menu_type, order_num, project_menu
      INTO v_key, v_parent_key, v_name, v_path, v_component, v_perms, v_kind, v_order, v_project
    FROM tmp_v2_ai_menu WHERE seq = v_i;
    SET v_parent = CASE v_parent_key WHEN 'ADMIN' THEN v_admin WHEN 'EXECUTION' THEN v_execution ELSE NULL END;
    IF v_parent IS NULL THEN
      SELECT menu_id INTO v_parent FROM tmp_v2_ai_menu WHERE seed_key = v_parent_key;
    END IF;
    IF v_parent IS NULL THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Menu seed parent was not resolved';
    END IF;

    SET v_menu = NULL;
    IF v_kind = 'F' THEN
      -- 复用现有同权限按钮，即使它原来位于其他业务页面；页面自身的权限串不当作按钮。
      SELECT COUNT(*), COALESCE(MIN(CASE WHEN status = '0' AND visible = '0' THEN menu_id END), MIN(menu_id))
        INTO v_existing, v_menu FROM sys_menu
      WHERE menu_type = 'F' AND perms = v_perms;
    ELSE
      SELECT COUNT(*), MIN(menu_id) INTO v_existing, v_menu FROM sys_menu
      WHERE parent_id = v_parent AND path = v_path;
    END IF;
    IF v_kind <> 'F' AND v_existing > 1 THEN
      SET v_message = CONCAT('Duplicate menu or permission: ', LEFT(v_key, 64));
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_message;
    END IF;

    IF v_menu IS NULL THEN
      IF v_component IS NOT NULL AND EXISTS (SELECT 1 FROM sys_menu WHERE component = v_component) THEN
        SET v_message = CONCAT('Component already exists at another path: ', LEFT(v_key, 64));
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_message;
      END IF;
      INSERT INTO sys_menu
        (menu_name, parent_id, order_num, path, component, is_frame, is_cache, menu_type,
         subject_large_type, subject_type, visible, status, perms, icon, create_by, create_time, remark)
      VALUES
        (v_name, v_parent, v_order, v_path, v_component, 1, 0, v_kind,
         IF(v_project = 1, 10, NULL), IF(v_project = 1, '8', NULL), '0', '0', v_perms, '#',
         'admin', NOW(), '2.0 AI首次上线初始化');
      SET v_menu = LAST_INSERT_ID();
    ELSEIF EXISTS (SELECT 1 FROM sys_menu WHERE menu_id = v_menu AND (
        menu_type <> v_kind OR status <> '0' OR visible <> '0'
        OR (v_kind <> 'F' AND (
          NOT (component <=> v_component)
          OR NOT (COALESCE(perms, '') <=> v_perms)
          OR (v_project = 1 AND (NOT (subject_large_type <=> 10) OR NOT (subject_type <=> '8')))
        ))
      )) THEN
      SET v_message = CONCAT('Existing menu differs or is disabled; review: ', LEFT(v_key, 64));
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_message;
    END IF;
    UPDATE tmp_v2_ai_menu SET menu_id = v_menu WHERE seq = v_i;
    SET v_i = v_i + 1;
  END WHILE;

  -- 保持指引处于九特性明细之前，只调整这一菜单的排序。
  SELECT menu_id INTO v_parent FROM tmp_v2_ai_menu WHERE seed_key = 'cases';
  SELECT menu_id INTO v_menu FROM tmp_v2_ai_menu WHERE seed_key = 'guide';
  SELECT COALESCE(MIN(order_num), 10) - 1 INTO v_order FROM sys_menu
  WHERE parent_id = v_parent AND menu_id <> v_menu AND menu_type <> 'F';
  UPDATE sys_menu SET order_num = v_order WHERE menu_id = v_menu AND NOT (order_num <=> v_order);

  -- 5. 管理员授权；不以执行记录的权限推断普通角色拥有新增 AI 操作权限。
  INSERT INTO sys_role_menu (role_id, menu_id)
  SELECT DISTINCT r.role_id, m.menu_id FROM sys_role r
  CROSS JOIN (
    SELECT menu_id FROM tmp_v2_ai_menu
    UNION ALL SELECT v_admin
    UNION ALL SELECT v_execution
  ) m
  WHERE r.role_key = 'admin' AND r.status = '0' AND r.del_flag = '0'
    AND NOT EXISTS (SELECT 1 FROM sys_role_menu old WHERE old.role_id = r.role_id AND old.menu_id = m.menu_id);

  -- 已经拥有“测试用例”目录的角色补齐可见页面；不复制生成、重生成、下载按钮权限。
  INSERT INTO sys_role_menu (role_id, menu_id)
  SELECT DISTINCT rm.role_id, s.menu_id FROM sys_role_menu rm
  JOIN tmp_v2_ai_menu s ON s.project_menu = 1 AND s.menu_type = 'C'
  WHERE rm.menu_id = v_parent AND NOT EXISTS (
    SELECT 1 FROM sys_role_menu old WHERE old.role_id = rm.role_id AND old.menu_id = s.menu_id);

  INSERT INTO subject_role_menu (id, subject_role_id, menu_id, del_flag, create_by, create_time)
  SELECT REPLACE(UUID(), '-', ''), allowed.subject_role_id, allowed.menu_id, '0', 'admin', NOW()
  FROM (
    SELECT DISTINCT rm.subject_role_id, s.menu_id FROM subject_role_menu rm
    JOIN tmp_v2_ai_menu s ON s.project_menu = 1 AND s.menu_type = 'C'
    WHERE rm.menu_id = v_parent AND rm.del_flag = '0'
      AND NOT EXISTS (SELECT 1 FROM subject_role_menu old
        WHERE old.subject_role_id = rm.subject_role_id AND old.menu_id = s.menu_id)
  ) allowed;

  COMMIT;
  DROP TEMPORARY TABLE tmp_v2_ai_menu;
  DO RELEASE_LOCK(v_lock_name);
  SET v_lock = 0;
  SELECT DATABASE() AS target_database, 'V2_AI_INITIALIZATION_FINISHED' AS deployment_result;
END$$
CALL deploy_v2_0_ai_20261211()$$
DROP PROCEDURE deploy_v2_0_ai_20261211$$
DELIMITER ;

-- 6. 执行后的核对输出。未附带或展示任何 API 密钥。
SELECT table_name, engine, table_collation FROM information_schema.tables
WHERE table_schema = DATABASE() AND table_name IN (
  'asset_ai_test_case', 'ai_skill', 'ai_function_point', 'asset_ai_doc_set',
  'ai_user_config', 'ai_user_model', 'ai_user_model_active', 'ai_user_model_legacy_import'
) ORDER BY table_name;
SELECT trigger_point, name, enable, temperature, top_p, max_tokens FROM ai_skill
WHERE trigger_point IN ('10', '20', '30', '40', '50') ORDER BY trigger_point;
SELECT menu_id, menu_name, parent_id, path, component, menu_type, perms, status, visible
FROM sys_menu WHERE component IN (
  'adminManagement/skillsManagement/index', 'adminManagement/aiKeyManagement/index',
  'adminManagement/aiModelConfig/index', 'projectProcess/testCases/testCaseGuidelines/index',
  'projectProcess/testCases/testCasesFunctionality/index'
) OR component LIKE 'projectProcess/testCases/testCaseFeature/index?feature=%'
  OR perms IN ('system:aiSkill:list', 'system:aiSkill:add', 'system:aiSkill:edit', 'system:aiSkill:remove',
    'system:aiUserConfig:list', 'system:aiUserConfig:reset', 'acceptance:result:list',
    'acceptance:result:aiTestCase:generate', 'acceptance:result:aiTestCase:regenerate',
    'acceptance:result:aiTestCase:download')
ORDER BY parent_id, order_num, menu_id;

-- 上线配套：
-- 1. 服务器配置固定且妥善保管的 AI_KEY_ENCRYPT_SECRET，发布配套前后端。
-- 2. 用户首次登录后，在“后台管理 / AI 模型配置”新增个人模型、密钥并启用；脚本不预置模型。
-- 3. 为实际使用者分配测试用例目录、指引、九特性页面及所需操作权限；
--    开启项目角色的账号，还需在项目角色中分配对应菜单及按钮。
--    acceptance:result:list 为查询依赖；generate/regenerate/download 分别控制生成/重生成/下载。
-- 4. 技能管理及密钥清除只按需授予管理人员；普通用户模型页由新版菜单服务按登录身份注入。
-- 5. 重新登录或刷新菜单缓存，人工检查角色入口、生成和下载。SQL执行成功不等于功能验收通过。
