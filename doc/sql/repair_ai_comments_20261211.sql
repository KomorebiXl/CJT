-- AI 注释专项增量修复，2026-12-11。仅修改 COMMENT，不重跑数据导入或菜单迁移。
-- 执行前备份、暂停应用写入，选择正确业务数据库，以 UTF-8 文件和 utf8mb4 连接执行完整脚本。
-- mysql --default-character-set=utf8mb4 -h HOST -u USER -p DATABASE < repair_ai_comments_20261211.sql
-- 适用：字段结构与本次核对的开发库基线相同；未安装的历史表跳过。
-- 全部字段先预检，结构不匹配时在任何 ALTER TABLE 前停止；禁止 --force。
-- 本脚本不是首次建库或功能升级脚本；只修复注释，不补建缺失的业务表/字段。
-- MySQL DDL 隐式提交；失败须保留输出并核查，可重复执行。
SET NAMES utf8mb4;
SET @ai_comment_old_wait=@@SESSION.lock_wait_timeout;
SET SESSION lock_wait_timeout=15;
DELIMITER $$
DROP PROCEDURE IF EXISTS repair_ai_comments_20261211$$
CREATE PROCEDURE repair_ai_comments_20261211()
BEGIN
  IF DATABASE() IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Select the target business database first';
  END IF;
  IF (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name IN ('ai_function_point','asset_ai_test_case','ai_user_config','ai_user_model','ai_user_model_active','ai_user_model_legacy_import')) <> 6 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Required AI tables missing; verify database or use fresh-install SQL';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_model_config')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema=DATABASE()
       AND c.table_name='ai_model_config' AND c.column_name='version' AND c.COLUMN_DEFAULT <=> NULL AND c.IS_NULLABLE <=> 'NO' AND c.DATA_TYPE <=> 'bigint' AND c.CHARACTER_MAXIMUM_LENGTH <=> NULL AND c.CHARACTER_OCTET_LENGTH <=> NULL AND c.NUMERIC_PRECISION <=> '19' AND c.NUMERIC_SCALE <=> '0' AND c.DATETIME_PRECISION <=> NULL AND c.CHARACTER_SET_NAME <=> NULL AND c.COLLATION_NAME <=> NULL AND c.COLUMN_TYPE <=> 'bigint' AND c.COLUMN_KEY <=> 'PRI' AND c.EXTRA <=> '' AND c.GENERATION_EXPRESSION <=> '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Schema differs: ai_model_config.version; regenerate repair for this environment';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_model_config')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema=DATABASE()
       AND c.table_name='ai_model_config' AND c.column_name='model' AND c.COLUMN_DEFAULT <=> NULL AND c.IS_NULLABLE <=> 'NO' AND c.DATA_TYPE <=> 'varchar' AND c.CHARACTER_MAXIMUM_LENGTH <=> '100' AND c.CHARACTER_OCTET_LENGTH <=> '300' AND c.NUMERIC_PRECISION <=> NULL AND c.NUMERIC_SCALE <=> NULL AND c.DATETIME_PRECISION <=> NULL AND c.CHARACTER_SET_NAME <=> 'utf8mb3' AND c.COLLATION_NAME <=> 'utf8mb3_general_ci' AND c.COLUMN_TYPE <=> 'varchar(100)' AND c.COLUMN_KEY <=> '' AND c.EXTRA <=> '' AND c.GENERATION_EXPRESSION <=> '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Schema differs: ai_model_config.model; regenerate repair for this environment';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_model_config')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema=DATABASE()
       AND c.table_name='ai_model_config' AND c.column_name='base_url' AND c.COLUMN_DEFAULT <=> NULL AND c.IS_NULLABLE <=> 'NO' AND c.DATA_TYPE <=> 'varchar' AND c.CHARACTER_MAXIMUM_LENGTH <=> '255' AND c.CHARACTER_OCTET_LENGTH <=> '765' AND c.NUMERIC_PRECISION <=> NULL AND c.NUMERIC_SCALE <=> NULL AND c.DATETIME_PRECISION <=> NULL AND c.CHARACTER_SET_NAME <=> 'utf8mb3' AND c.COLLATION_NAME <=> 'utf8mb3_general_ci' AND c.COLUMN_TYPE <=> 'varchar(255)' AND c.COLUMN_KEY <=> '' AND c.EXTRA <=> '' AND c.GENERATION_EXPRESSION <=> '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Schema differs: ai_model_config.base_url; regenerate repair for this environment';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_model_config')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema=DATABASE()
       AND c.table_name='ai_model_config' AND c.column_name='api_key_cipher' AND c.COLUMN_DEFAULT <=> NULL AND c.IS_NULLABLE <=> 'NO' AND c.DATA_TYPE <=> 'varchar' AND c.CHARACTER_MAXIMUM_LENGTH <=> '512' AND c.CHARACTER_OCTET_LENGTH <=> '1536' AND c.NUMERIC_PRECISION <=> NULL AND c.NUMERIC_SCALE <=> NULL AND c.DATETIME_PRECISION <=> NULL AND c.CHARACTER_SET_NAME <=> 'utf8mb3' AND c.COLLATION_NAME <=> 'utf8mb3_general_ci' AND c.COLUMN_TYPE <=> 'varchar(512)' AND c.COLUMN_KEY <=> '' AND c.EXTRA <=> '' AND c.GENERATION_EXPRESSION <=> '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Schema differs: ai_model_config.api_key_cipher; regenerate repair for this environment';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_model_config')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema=DATABASE()
       AND c.table_name='ai_model_config' AND c.column_name='update_by' AND c.COLUMN_DEFAULT <=> NULL AND c.IS_NULLABLE <=> 'NO' AND c.DATA_TYPE <=> 'varchar' AND c.CHARACTER_MAXIMUM_LENGTH <=> '64' AND c.CHARACTER_OCTET_LENGTH <=> '192' AND c.NUMERIC_PRECISION <=> NULL AND c.NUMERIC_SCALE <=> NULL AND c.DATETIME_PRECISION <=> NULL AND c.CHARACTER_SET_NAME <=> 'utf8mb3' AND c.COLLATION_NAME <=> 'utf8mb3_general_ci' AND c.COLUMN_TYPE <=> 'varchar(64)' AND c.COLUMN_KEY <=> '' AND c.EXTRA <=> '' AND c.GENERATION_EXPRESSION <=> '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Schema differs: ai_model_config.update_by; regenerate repair for this environment';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_model_config')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema=DATABASE()
       AND c.table_name='ai_model_config' AND c.column_name='update_time' AND c.COLUMN_DEFAULT <=> NULL AND c.IS_NULLABLE <=> 'NO' AND c.DATA_TYPE <=> 'datetime' AND c.CHARACTER_MAXIMUM_LENGTH <=> NULL AND c.CHARACTER_OCTET_LENGTH <=> NULL AND c.NUMERIC_PRECISION <=> NULL AND c.NUMERIC_SCALE <=> NULL AND c.DATETIME_PRECISION <=> '0' AND c.CHARACTER_SET_NAME <=> NULL AND c.COLLATION_NAME <=> NULL AND c.COLUMN_TYPE <=> 'datetime' AND c.COLUMN_KEY <=> '' AND c.EXTRA <=> '' AND c.GENERATION_EXPRESSION <=> '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Schema differs: ai_model_config.update_time; regenerate repair for this environment';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_model_profile')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema=DATABASE()
       AND c.table_name='ai_model_profile' AND c.column_name='version' AND c.COLUMN_DEFAULT <=> NULL AND c.IS_NULLABLE <=> 'NO' AND c.DATA_TYPE <=> 'bigint' AND c.CHARACTER_MAXIMUM_LENGTH <=> NULL AND c.CHARACTER_OCTET_LENGTH <=> NULL AND c.NUMERIC_PRECISION <=> '19' AND c.NUMERIC_SCALE <=> '0' AND c.DATETIME_PRECISION <=> NULL AND c.CHARACTER_SET_NAME <=> NULL AND c.COLLATION_NAME <=> NULL AND c.COLUMN_TYPE <=> 'bigint' AND c.COLUMN_KEY <=> 'PRI' AND c.EXTRA <=> 'auto_increment' AND c.GENERATION_EXPRESSION <=> '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Schema differs: ai_model_profile.version; regenerate repair for this environment';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_model_profile')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema=DATABASE()
       AND c.table_name='ai_model_profile' AND c.column_name='model_id' AND c.COLUMN_DEFAULT <=> NULL AND c.IS_NULLABLE <=> 'NO' AND c.DATA_TYPE <=> 'varchar' AND c.CHARACTER_MAXIMUM_LENGTH <=> '100' AND c.CHARACTER_OCTET_LENGTH <=> '300' AND c.NUMERIC_PRECISION <=> NULL AND c.NUMERIC_SCALE <=> NULL AND c.DATETIME_PRECISION <=> NULL AND c.CHARACTER_SET_NAME <=> 'utf8mb3' AND c.COLLATION_NAME <=> 'utf8mb3_general_ci' AND c.COLUMN_TYPE <=> 'varchar(100)' AND c.COLUMN_KEY <=> '' AND c.EXTRA <=> '' AND c.GENERATION_EXPRESSION <=> '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Schema differs: ai_model_profile.model_id; regenerate repair for this environment';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_model_profile')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema=DATABASE()
       AND c.table_name='ai_model_profile' AND c.column_name='model_name' AND c.COLUMN_DEFAULT <=> NULL AND c.IS_NULLABLE <=> 'YES' AND c.DATA_TYPE <=> 'varchar' AND c.CHARACTER_MAXIMUM_LENGTH <=> '100' AND c.CHARACTER_OCTET_LENGTH <=> '300' AND c.NUMERIC_PRECISION <=> NULL AND c.NUMERIC_SCALE <=> NULL AND c.DATETIME_PRECISION <=> NULL AND c.CHARACTER_SET_NAME <=> 'utf8mb3' AND c.COLLATION_NAME <=> 'utf8mb3_general_ci' AND c.COLUMN_TYPE <=> 'varchar(100)' AND c.COLUMN_KEY <=> '' AND c.EXTRA <=> '' AND c.GENERATION_EXPRESSION <=> '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Schema differs: ai_model_profile.model_name; regenerate repair for this environment';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_model_profile')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema=DATABASE()
       AND c.table_name='ai_model_profile' AND c.column_name='base_url' AND c.COLUMN_DEFAULT <=> NULL AND c.IS_NULLABLE <=> 'NO' AND c.DATA_TYPE <=> 'varchar' AND c.CHARACTER_MAXIMUM_LENGTH <=> '255' AND c.CHARACTER_OCTET_LENGTH <=> '765' AND c.NUMERIC_PRECISION <=> NULL AND c.NUMERIC_SCALE <=> NULL AND c.DATETIME_PRECISION <=> NULL AND c.CHARACTER_SET_NAME <=> 'utf8mb3' AND c.COLLATION_NAME <=> 'utf8mb3_general_ci' AND c.COLUMN_TYPE <=> 'varchar(255)' AND c.COLUMN_KEY <=> '' AND c.EXTRA <=> '' AND c.GENERATION_EXPRESSION <=> '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Schema differs: ai_model_profile.base_url; regenerate repair for this environment';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_model_profile')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema=DATABASE()
       AND c.table_name='ai_model_profile' AND c.column_name='temperature' AND c.COLUMN_DEFAULT <=> '0.90' AND c.IS_NULLABLE <=> 'NO' AND c.DATA_TYPE <=> 'decimal' AND c.CHARACTER_MAXIMUM_LENGTH <=> NULL AND c.CHARACTER_OCTET_LENGTH <=> NULL AND c.NUMERIC_PRECISION <=> '3' AND c.NUMERIC_SCALE <=> '2' AND c.DATETIME_PRECISION <=> NULL AND c.CHARACTER_SET_NAME <=> NULL AND c.COLLATION_NAME <=> NULL AND c.COLUMN_TYPE <=> 'decimal(3,2)' AND c.COLUMN_KEY <=> '' AND c.EXTRA <=> '' AND c.GENERATION_EXPRESSION <=> '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Schema differs: ai_model_profile.temperature; regenerate repair for this environment';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_model_profile')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema=DATABASE()
       AND c.table_name='ai_model_profile' AND c.column_name='update_by' AND c.COLUMN_DEFAULT <=> '' AND c.IS_NULLABLE <=> 'NO' AND c.DATA_TYPE <=> 'varchar' AND c.CHARACTER_MAXIMUM_LENGTH <=> '64' AND c.CHARACTER_OCTET_LENGTH <=> '192' AND c.NUMERIC_PRECISION <=> NULL AND c.NUMERIC_SCALE <=> NULL AND c.DATETIME_PRECISION <=> NULL AND c.CHARACTER_SET_NAME <=> 'utf8mb3' AND c.COLLATION_NAME <=> 'utf8mb3_general_ci' AND c.COLUMN_TYPE <=> 'varchar(64)' AND c.COLUMN_KEY <=> '' AND c.EXTRA <=> '' AND c.GENERATION_EXPRESSION <=> '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Schema differs: ai_model_profile.update_by; regenerate repair for this environment';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_model_profile')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema=DATABASE()
       AND c.table_name='ai_model_profile' AND c.column_name='update_time' AND c.COLUMN_DEFAULT <=> NULL AND c.IS_NULLABLE <=> 'NO' AND c.DATA_TYPE <=> 'datetime' AND c.CHARACTER_MAXIMUM_LENGTH <=> NULL AND c.CHARACTER_OCTET_LENGTH <=> NULL AND c.NUMERIC_PRECISION <=> NULL AND c.NUMERIC_SCALE <=> NULL AND c.DATETIME_PRECISION <=> '0' AND c.CHARACTER_SET_NAME <=> NULL AND c.COLLATION_NAME <=> NULL AND c.COLUMN_TYPE <=> 'datetime' AND c.COLUMN_KEY <=> '' AND c.EXTRA <=> '' AND c.GENERATION_EXPRESSION <=> '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Schema differs: ai_model_profile.update_time; regenerate repair for this environment';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_model_active')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema=DATABASE()
       AND c.table_name='ai_model_active' AND c.column_name='singleton_id' AND c.COLUMN_DEFAULT <=> NULL AND c.IS_NULLABLE <=> 'NO' AND c.DATA_TYPE <=> 'tinyint' AND c.CHARACTER_MAXIMUM_LENGTH <=> NULL AND c.CHARACTER_OCTET_LENGTH <=> NULL AND c.NUMERIC_PRECISION <=> '3' AND c.NUMERIC_SCALE <=> '0' AND c.DATETIME_PRECISION <=> NULL AND c.CHARACTER_SET_NAME <=> NULL AND c.COLLATION_NAME <=> NULL AND c.COLUMN_TYPE <=> 'tinyint' AND c.COLUMN_KEY <=> 'PRI' AND c.EXTRA <=> '' AND c.GENERATION_EXPRESSION <=> '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Schema differs: ai_model_active.singleton_id; regenerate repair for this environment';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_model_active')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema=DATABASE()
       AND c.table_name='ai_model_active' AND c.column_name='config_version' AND c.COLUMN_DEFAULT <=> NULL AND c.IS_NULLABLE <=> 'NO' AND c.DATA_TYPE <=> 'bigint' AND c.CHARACTER_MAXIMUM_LENGTH <=> NULL AND c.CHARACTER_OCTET_LENGTH <=> NULL AND c.NUMERIC_PRECISION <=> '19' AND c.NUMERIC_SCALE <=> '0' AND c.DATETIME_PRECISION <=> NULL AND c.CHARACTER_SET_NAME <=> NULL AND c.COLLATION_NAME <=> NULL AND c.COLUMN_TYPE <=> 'bigint' AND c.COLUMN_KEY <=> 'MUL' AND c.EXTRA <=> '' AND c.GENERATION_EXPRESSION <=> '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Schema differs: ai_model_active.config_version; regenerate repair for this environment';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_user_model')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema=DATABASE()
       AND c.table_name='ai_user_model' AND c.column_name='version' AND c.COLUMN_DEFAULT <=> NULL AND c.IS_NULLABLE <=> 'NO' AND c.DATA_TYPE <=> 'bigint' AND c.CHARACTER_MAXIMUM_LENGTH <=> NULL AND c.CHARACTER_OCTET_LENGTH <=> NULL AND c.NUMERIC_PRECISION <=> '19' AND c.NUMERIC_SCALE <=> '0' AND c.DATETIME_PRECISION <=> NULL AND c.CHARACTER_SET_NAME <=> NULL AND c.COLLATION_NAME <=> NULL AND c.COLUMN_TYPE <=> 'bigint' AND c.COLUMN_KEY <=> 'PRI' AND c.EXTRA <=> 'auto_increment' AND c.GENERATION_EXPRESSION <=> '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Schema differs: ai_user_model.version; regenerate repair for this environment';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_user_model')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema=DATABASE()
       AND c.table_name='ai_user_model' AND c.column_name='user_id' AND c.COLUMN_DEFAULT <=> NULL AND c.IS_NULLABLE <=> 'NO' AND c.DATA_TYPE <=> 'varchar' AND c.CHARACTER_MAXIMUM_LENGTH <=> '32' AND c.CHARACTER_OCTET_LENGTH <=> '128' AND c.NUMERIC_PRECISION <=> NULL AND c.NUMERIC_SCALE <=> NULL AND c.DATETIME_PRECISION <=> NULL AND c.CHARACTER_SET_NAME <=> 'utf8mb4' AND c.COLLATION_NAME <=> 'utf8mb4_0900_ai_ci' AND c.COLUMN_TYPE <=> 'varchar(32)' AND c.COLUMN_KEY <=> 'MUL' AND c.EXTRA <=> '' AND c.GENERATION_EXPRESSION <=> '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Schema differs: ai_user_model.user_id; regenerate repair for this environment';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_user_model')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema=DATABASE()
       AND c.table_name='ai_user_model' AND c.column_name='model_id' AND c.COLUMN_DEFAULT <=> NULL AND c.IS_NULLABLE <=> 'NO' AND c.DATA_TYPE <=> 'varchar' AND c.CHARACTER_MAXIMUM_LENGTH <=> '100' AND c.CHARACTER_OCTET_LENGTH <=> '400' AND c.NUMERIC_PRECISION <=> NULL AND c.NUMERIC_SCALE <=> NULL AND c.DATETIME_PRECISION <=> NULL AND c.CHARACTER_SET_NAME <=> 'utf8mb4' AND c.COLLATION_NAME <=> 'utf8mb4_0900_ai_ci' AND c.COLUMN_TYPE <=> 'varchar(100)' AND c.COLUMN_KEY <=> '' AND c.EXTRA <=> '' AND c.GENERATION_EXPRESSION <=> '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Schema differs: ai_user_model.model_id; regenerate repair for this environment';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_user_model')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema=DATABASE()
       AND c.table_name='ai_user_model' AND c.column_name='model_name' AND c.COLUMN_DEFAULT <=> NULL AND c.IS_NULLABLE <=> 'YES' AND c.DATA_TYPE <=> 'varchar' AND c.CHARACTER_MAXIMUM_LENGTH <=> '100' AND c.CHARACTER_OCTET_LENGTH <=> '400' AND c.NUMERIC_PRECISION <=> NULL AND c.NUMERIC_SCALE <=> NULL AND c.DATETIME_PRECISION <=> NULL AND c.CHARACTER_SET_NAME <=> 'utf8mb4' AND c.COLLATION_NAME <=> 'utf8mb4_0900_ai_ci' AND c.COLUMN_TYPE <=> 'varchar(100)' AND c.COLUMN_KEY <=> '' AND c.EXTRA <=> '' AND c.GENERATION_EXPRESSION <=> '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Schema differs: ai_user_model.model_name; regenerate repair for this environment';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_user_model')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema=DATABASE()
       AND c.table_name='ai_user_model' AND c.column_name='base_url' AND c.COLUMN_DEFAULT <=> NULL AND c.IS_NULLABLE <=> 'NO' AND c.DATA_TYPE <=> 'varchar' AND c.CHARACTER_MAXIMUM_LENGTH <=> '255' AND c.CHARACTER_OCTET_LENGTH <=> '1020' AND c.NUMERIC_PRECISION <=> NULL AND c.NUMERIC_SCALE <=> NULL AND c.DATETIME_PRECISION <=> NULL AND c.CHARACTER_SET_NAME <=> 'utf8mb4' AND c.COLLATION_NAME <=> 'utf8mb4_0900_ai_ci' AND c.COLUMN_TYPE <=> 'varchar(255)' AND c.COLUMN_KEY <=> '' AND c.EXTRA <=> '' AND c.GENERATION_EXPRESSION <=> '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Schema differs: ai_user_model.base_url; regenerate repair for this environment';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_user_model')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema=DATABASE()
       AND c.table_name='ai_user_model' AND c.column_name='temperature' AND c.COLUMN_DEFAULT <=> '0.90' AND c.IS_NULLABLE <=> 'NO' AND c.DATA_TYPE <=> 'decimal' AND c.CHARACTER_MAXIMUM_LENGTH <=> NULL AND c.CHARACTER_OCTET_LENGTH <=> NULL AND c.NUMERIC_PRECISION <=> '3' AND c.NUMERIC_SCALE <=> '2' AND c.DATETIME_PRECISION <=> NULL AND c.CHARACTER_SET_NAME <=> NULL AND c.COLLATION_NAME <=> NULL AND c.COLUMN_TYPE <=> 'decimal(3,2)' AND c.COLUMN_KEY <=> '' AND c.EXTRA <=> '' AND c.GENERATION_EXPRESSION <=> '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Schema differs: ai_user_model.temperature; regenerate repair for this environment';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_user_model')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema=DATABASE()
       AND c.table_name='ai_user_model' AND c.column_name='api_key_cipher' AND c.COLUMN_DEFAULT <=> NULL AND c.IS_NULLABLE <=> 'YES' AND c.DATA_TYPE <=> 'varchar' AND c.CHARACTER_MAXIMUM_LENGTH <=> '512' AND c.CHARACTER_OCTET_LENGTH <=> '2048' AND c.NUMERIC_PRECISION <=> NULL AND c.NUMERIC_SCALE <=> NULL AND c.DATETIME_PRECISION <=> NULL AND c.CHARACTER_SET_NAME <=> 'utf8mb4' AND c.COLLATION_NAME <=> 'utf8mb4_0900_ai_ci' AND c.COLUMN_TYPE <=> 'varchar(512)' AND c.COLUMN_KEY <=> '' AND c.EXTRA <=> '' AND c.GENERATION_EXPRESSION <=> '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Schema differs: ai_user_model.api_key_cipher; regenerate repair for this environment';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_user_model')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema=DATABASE()
       AND c.table_name='ai_user_model' AND c.column_name='key_base_url' AND c.COLUMN_DEFAULT <=> NULL AND c.IS_NULLABLE <=> 'YES' AND c.DATA_TYPE <=> 'varchar' AND c.CHARACTER_MAXIMUM_LENGTH <=> '255' AND c.CHARACTER_OCTET_LENGTH <=> '1020' AND c.NUMERIC_PRECISION <=> NULL AND c.NUMERIC_SCALE <=> NULL AND c.DATETIME_PRECISION <=> NULL AND c.CHARACTER_SET_NAME <=> 'utf8mb4' AND c.COLLATION_NAME <=> 'utf8mb4_0900_ai_ci' AND c.COLUMN_TYPE <=> 'varchar(255)' AND c.COLUMN_KEY <=> '' AND c.EXTRA <=> '' AND c.GENERATION_EXPRESSION <=> '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Schema differs: ai_user_model.key_base_url; regenerate repair for this environment';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_user_model')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema=DATABASE()
       AND c.table_name='ai_user_model' AND c.column_name='legacy_config_id' AND c.COLUMN_DEFAULT <=> NULL AND c.IS_NULLABLE <=> 'YES' AND c.DATA_TYPE <=> 'varchar' AND c.CHARACTER_MAXIMUM_LENGTH <=> '32' AND c.CHARACTER_OCTET_LENGTH <=> '128' AND c.NUMERIC_PRECISION <=> NULL AND c.NUMERIC_SCALE <=> NULL AND c.DATETIME_PRECISION <=> NULL AND c.CHARACTER_SET_NAME <=> 'utf8mb4' AND c.COLLATION_NAME <=> 'utf8mb4_0900_ai_ci' AND c.COLUMN_TYPE <=> 'varchar(32)' AND c.COLUMN_KEY <=> 'UNI' AND c.EXTRA <=> '' AND c.GENERATION_EXPRESSION <=> '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Schema differs: ai_user_model.legacy_config_id; regenerate repair for this environment';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_user_model')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema=DATABASE()
       AND c.table_name='ai_user_model' AND c.column_name='update_by' AND c.COLUMN_DEFAULT <=> '' AND c.IS_NULLABLE <=> 'NO' AND c.DATA_TYPE <=> 'varchar' AND c.CHARACTER_MAXIMUM_LENGTH <=> '64' AND c.CHARACTER_OCTET_LENGTH <=> '256' AND c.NUMERIC_PRECISION <=> NULL AND c.NUMERIC_SCALE <=> NULL AND c.DATETIME_PRECISION <=> NULL AND c.CHARACTER_SET_NAME <=> 'utf8mb4' AND c.COLLATION_NAME <=> 'utf8mb4_0900_ai_ci' AND c.COLUMN_TYPE <=> 'varchar(64)' AND c.COLUMN_KEY <=> '' AND c.EXTRA <=> '' AND c.GENERATION_EXPRESSION <=> '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Schema differs: ai_user_model.update_by; regenerate repair for this environment';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_user_model')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema=DATABASE()
       AND c.table_name='ai_user_model' AND c.column_name='create_time' AND c.COLUMN_DEFAULT <=> 'CURRENT_TIMESTAMP' AND c.IS_NULLABLE <=> 'NO' AND c.DATA_TYPE <=> 'datetime' AND c.CHARACTER_MAXIMUM_LENGTH <=> NULL AND c.CHARACTER_OCTET_LENGTH <=> NULL AND c.NUMERIC_PRECISION <=> NULL AND c.NUMERIC_SCALE <=> NULL AND c.DATETIME_PRECISION <=> '0' AND c.CHARACTER_SET_NAME <=> NULL AND c.COLLATION_NAME <=> NULL AND c.COLUMN_TYPE <=> 'datetime' AND c.COLUMN_KEY <=> '' AND c.EXTRA <=> 'DEFAULT_GENERATED' AND c.GENERATION_EXPRESSION <=> '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Schema differs: ai_user_model.create_time; regenerate repair for this environment';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_user_model')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema=DATABASE()
       AND c.table_name='ai_user_model' AND c.column_name='update_time' AND c.COLUMN_DEFAULT <=> NULL AND c.IS_NULLABLE <=> 'NO' AND c.DATA_TYPE <=> 'datetime' AND c.CHARACTER_MAXIMUM_LENGTH <=> NULL AND c.CHARACTER_OCTET_LENGTH <=> NULL AND c.NUMERIC_PRECISION <=> NULL AND c.NUMERIC_SCALE <=> NULL AND c.DATETIME_PRECISION <=> '0' AND c.CHARACTER_SET_NAME <=> NULL AND c.COLLATION_NAME <=> NULL AND c.COLUMN_TYPE <=> 'datetime' AND c.COLUMN_KEY <=> '' AND c.EXTRA <=> '' AND c.GENERATION_EXPRESSION <=> '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Schema differs: ai_user_model.update_time; regenerate repair for this environment';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_user_model_active')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema=DATABASE()
       AND c.table_name='ai_user_model_active' AND c.column_name='user_id' AND c.COLUMN_DEFAULT <=> NULL AND c.IS_NULLABLE <=> 'NO' AND c.DATA_TYPE <=> 'varchar' AND c.CHARACTER_MAXIMUM_LENGTH <=> '32' AND c.CHARACTER_OCTET_LENGTH <=> '128' AND c.NUMERIC_PRECISION <=> NULL AND c.NUMERIC_SCALE <=> NULL AND c.DATETIME_PRECISION <=> NULL AND c.CHARACTER_SET_NAME <=> 'utf8mb4' AND c.COLLATION_NAME <=> 'utf8mb4_0900_ai_ci' AND c.COLUMN_TYPE <=> 'varchar(32)' AND c.COLUMN_KEY <=> 'PRI' AND c.EXTRA <=> '' AND c.GENERATION_EXPRESSION <=> '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Schema differs: ai_user_model_active.user_id; regenerate repair for this environment';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_user_model_active')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema=DATABASE()
       AND c.table_name='ai_user_model_active' AND c.column_name='config_version' AND c.COLUMN_DEFAULT <=> NULL AND c.IS_NULLABLE <=> 'YES' AND c.DATA_TYPE <=> 'bigint' AND c.CHARACTER_MAXIMUM_LENGTH <=> NULL AND c.CHARACTER_OCTET_LENGTH <=> NULL AND c.NUMERIC_PRECISION <=> '19' AND c.NUMERIC_SCALE <=> '0' AND c.DATETIME_PRECISION <=> NULL AND c.CHARACTER_SET_NAME <=> NULL AND c.COLLATION_NAME <=> NULL AND c.COLUMN_TYPE <=> 'bigint' AND c.COLUMN_KEY <=> '' AND c.EXTRA <=> '' AND c.GENERATION_EXPRESSION <=> '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Schema differs: ai_user_model_active.config_version; regenerate repair for this environment';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_user_model_legacy_import')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema=DATABASE()
       AND c.table_name='ai_user_model_legacy_import' AND c.column_name='legacy_config_id' AND c.COLUMN_DEFAULT <=> NULL AND c.IS_NULLABLE <=> 'NO' AND c.DATA_TYPE <=> 'varchar' AND c.CHARACTER_MAXIMUM_LENGTH <=> '32' AND c.CHARACTER_OCTET_LENGTH <=> '128' AND c.NUMERIC_PRECISION <=> NULL AND c.NUMERIC_SCALE <=> NULL AND c.DATETIME_PRECISION <=> NULL AND c.CHARACTER_SET_NAME <=> 'utf8mb4' AND c.COLLATION_NAME <=> 'utf8mb4_0900_ai_ci' AND c.COLUMN_TYPE <=> 'varchar(32)' AND c.COLUMN_KEY <=> 'PRI' AND c.EXTRA <=> '' AND c.GENERATION_EXPRESSION <=> '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Schema differs: ai_user_model_legacy_import.legacy_config_id; regenerate repair for this environment';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_user_model_legacy_import')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema=DATABASE()
       AND c.table_name='ai_user_model_legacy_import' AND c.column_name='user_id' AND c.COLUMN_DEFAULT <=> NULL AND c.IS_NULLABLE <=> 'NO' AND c.DATA_TYPE <=> 'varchar' AND c.CHARACTER_MAXIMUM_LENGTH <=> '32' AND c.CHARACTER_OCTET_LENGTH <=> '128' AND c.NUMERIC_PRECISION <=> NULL AND c.NUMERIC_SCALE <=> NULL AND c.DATETIME_PRECISION <=> NULL AND c.CHARACTER_SET_NAME <=> 'utf8mb4' AND c.COLLATION_NAME <=> 'utf8mb4_0900_ai_ci' AND c.COLUMN_TYPE <=> 'varchar(32)' AND c.COLUMN_KEY <=> '' AND c.EXTRA <=> '' AND c.GENERATION_EXPRESSION <=> '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Schema differs: ai_user_model_legacy_import.user_id; regenerate repair for this environment';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_user_model_legacy_import')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema=DATABASE()
       AND c.table_name='ai_user_model_legacy_import' AND c.column_name='imported_at' AND c.COLUMN_DEFAULT <=> NULL AND c.IS_NULLABLE <=> 'NO' AND c.DATA_TYPE <=> 'datetime' AND c.CHARACTER_MAXIMUM_LENGTH <=> NULL AND c.CHARACTER_OCTET_LENGTH <=> NULL AND c.NUMERIC_PRECISION <=> NULL AND c.NUMERIC_SCALE <=> NULL AND c.DATETIME_PRECISION <=> '0' AND c.CHARACTER_SET_NAME <=> NULL AND c.COLLATION_NAME <=> NULL AND c.COLUMN_TYPE <=> 'datetime' AND c.COLUMN_KEY <=> '' AND c.EXTRA <=> '' AND c.GENERATION_EXPRESSION <=> '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Schema differs: ai_user_model_legacy_import.imported_at; regenerate repair for this environment';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_function_point')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema=DATABASE()
       AND c.table_name='ai_function_point' AND c.column_name='result_id' AND c.COLUMN_DEFAULT <=> NULL AND c.IS_NULLABLE <=> 'YES' AND c.DATA_TYPE <=> 'varchar' AND c.CHARACTER_MAXIMUM_LENGTH <=> '32' AND c.CHARACTER_OCTET_LENGTH <=> '96' AND c.NUMERIC_PRECISION <=> NULL AND c.NUMERIC_SCALE <=> NULL AND c.DATETIME_PRECISION <=> NULL AND c.CHARACTER_SET_NAME <=> 'utf8mb3' AND c.COLLATION_NAME <=> 'utf8mb3_general_ci' AND c.COLUMN_TYPE <=> 'varchar(32)' AND c.COLUMN_KEY <=> 'MUL' AND c.EXTRA <=> '' AND c.GENERATION_EXPRESSION <=> '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Schema differs: ai_function_point.result_id; regenerate repair for this environment';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_function_point')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema=DATABASE()
       AND c.table_name='ai_function_point' AND c.column_name='item_ref' AND c.COLUMN_DEFAULT <=> NULL AND c.IS_NULLABLE <=> 'NO' AND c.DATA_TYPE <=> 'varchar' AND c.CHARACTER_MAXIMUM_LENGTH <=> '40' AND c.CHARACTER_OCTET_LENGTH <=> '120' AND c.NUMERIC_PRECISION <=> NULL AND c.NUMERIC_SCALE <=> NULL AND c.DATETIME_PRECISION <=> NULL AND c.CHARACTER_SET_NAME <=> 'utf8mb3' AND c.COLLATION_NAME <=> 'utf8mb3_general_ci' AND c.COLUMN_TYPE <=> 'varchar(40)' AND c.COLUMN_KEY <=> 'MUL' AND c.EXTRA <=> '' AND c.GENERATION_EXPRESSION <=> '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Schema differs: ai_function_point.item_ref; regenerate repair for this environment';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='asset_ai_test_case')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema=DATABASE()
       AND c.table_name='asset_ai_test_case' AND c.column_name='result_id' AND c.COLUMN_DEFAULT <=> NULL AND c.IS_NULLABLE <=> 'YES' AND c.DATA_TYPE <=> 'varchar' AND c.CHARACTER_MAXIMUM_LENGTH <=> '32' AND c.CHARACTER_OCTET_LENGTH <=> '96' AND c.NUMERIC_PRECISION <=> NULL AND c.NUMERIC_SCALE <=> NULL AND c.DATETIME_PRECISION <=> NULL AND c.CHARACTER_SET_NAME <=> 'utf8mb3' AND c.COLLATION_NAME <=> 'utf8mb3_general_ci' AND c.COLUMN_TYPE <=> 'varchar(32)' AND c.COLUMN_KEY <=> '' AND c.EXTRA <=> '' AND c.GENERATION_EXPRESSION <=> '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Schema differs: asset_ai_test_case.result_id; regenerate repair for this environment';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='asset_ai_test_case')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema=DATABASE()
       AND c.table_name='asset_ai_test_case' AND c.column_name='item_ref' AND c.COLUMN_DEFAULT <=> NULL AND c.IS_NULLABLE <=> 'NO' AND c.DATA_TYPE <=> 'varchar' AND c.CHARACTER_MAXIMUM_LENGTH <=> '40' AND c.CHARACTER_OCTET_LENGTH <=> '120' AND c.NUMERIC_PRECISION <=> NULL AND c.NUMERIC_SCALE <=> NULL AND c.DATETIME_PRECISION <=> NULL AND c.CHARACTER_SET_NAME <=> 'utf8mb3' AND c.COLLATION_NAME <=> 'utf8mb3_general_ci' AND c.COLUMN_TYPE <=> 'varchar(40)' AND c.COLUMN_KEY <=> 'MUL' AND c.EXTRA <=> '' AND c.GENERATION_EXPRESSION <=> '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Schema differs: asset_ai_test_case.item_ref; regenerate repair for this environment';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_user_config')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema=DATABASE()
       AND c.table_name='ai_user_config' AND c.column_name='id' AND c.COLUMN_DEFAULT <=> NULL AND c.IS_NULLABLE <=> 'NO' AND c.DATA_TYPE <=> 'varchar' AND c.CHARACTER_MAXIMUM_LENGTH <=> '32' AND c.CHARACTER_OCTET_LENGTH <=> '96' AND c.NUMERIC_PRECISION <=> NULL AND c.NUMERIC_SCALE <=> NULL AND c.DATETIME_PRECISION <=> NULL AND c.CHARACTER_SET_NAME <=> 'utf8mb3' AND c.COLLATION_NAME <=> 'utf8mb3_general_ci' AND c.COLUMN_TYPE <=> 'varchar(32)' AND c.COLUMN_KEY <=> 'PRI' AND c.EXTRA <=> '' AND c.GENERATION_EXPRESSION <=> '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Schema differs: ai_user_config.id; regenerate repair for this environment';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_user_config')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema=DATABASE()
       AND c.table_name='ai_user_config' AND c.column_name='user_id' AND c.COLUMN_DEFAULT <=> NULL AND c.IS_NULLABLE <=> 'NO' AND c.DATA_TYPE <=> 'varchar' AND c.CHARACTER_MAXIMUM_LENGTH <=> '32' AND c.CHARACTER_OCTET_LENGTH <=> '96' AND c.NUMERIC_PRECISION <=> NULL AND c.NUMERIC_SCALE <=> NULL AND c.DATETIME_PRECISION <=> NULL AND c.CHARACTER_SET_NAME <=> 'utf8mb3' AND c.COLLATION_NAME <=> 'utf8mb3_general_ci' AND c.COLUMN_TYPE <=> 'varchar(32)' AND c.COLUMN_KEY <=> 'UNI' AND c.EXTRA <=> '' AND c.GENERATION_EXPRESSION <=> '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Schema differs: ai_user_config.user_id; regenerate repair for this environment';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_user_config')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema=DATABASE()
       AND c.table_name='ai_user_config' AND c.column_name='api_key_cipher' AND c.COLUMN_DEFAULT <=> NULL AND c.IS_NULLABLE <=> 'NO' AND c.DATA_TYPE <=> 'varchar' AND c.CHARACTER_MAXIMUM_LENGTH <=> '512' AND c.CHARACTER_OCTET_LENGTH <=> '1536' AND c.NUMERIC_PRECISION <=> NULL AND c.NUMERIC_SCALE <=> NULL AND c.DATETIME_PRECISION <=> NULL AND c.CHARACTER_SET_NAME <=> 'utf8mb3' AND c.COLLATION_NAME <=> 'utf8mb3_general_ci' AND c.COLUMN_TYPE <=> 'varchar(512)' AND c.COLUMN_KEY <=> '' AND c.EXTRA <=> '' AND c.GENERATION_EXPRESSION <=> '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Schema differs: ai_user_config.api_key_cipher; regenerate repair for this environment';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_user_config')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema=DATABASE()
       AND c.table_name='ai_user_config' AND c.column_name='base_url' AND c.COLUMN_DEFAULT <=> NULL AND c.IS_NULLABLE <=> 'YES' AND c.DATA_TYPE <=> 'varchar' AND c.CHARACTER_MAXIMUM_LENGTH <=> '255' AND c.CHARACTER_OCTET_LENGTH <=> '765' AND c.NUMERIC_PRECISION <=> NULL AND c.NUMERIC_SCALE <=> NULL AND c.DATETIME_PRECISION <=> NULL AND c.CHARACTER_SET_NAME <=> 'utf8mb3' AND c.COLLATION_NAME <=> 'utf8mb3_general_ci' AND c.COLUMN_TYPE <=> 'varchar(255)' AND c.COLUMN_KEY <=> '' AND c.EXTRA <=> '' AND c.GENERATION_EXPRESSION <=> '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Schema differs: ai_user_config.base_url; regenerate repair for this environment';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_user_config')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema=DATABASE()
       AND c.table_name='ai_user_config' AND c.column_name='remark' AND c.COLUMN_DEFAULT <=> NULL AND c.IS_NULLABLE <=> 'YES' AND c.DATA_TYPE <=> 'varchar' AND c.CHARACTER_MAXIMUM_LENGTH <=> '255' AND c.CHARACTER_OCTET_LENGTH <=> '765' AND c.NUMERIC_PRECISION <=> NULL AND c.NUMERIC_SCALE <=> NULL AND c.DATETIME_PRECISION <=> NULL AND c.CHARACTER_SET_NAME <=> 'utf8mb3' AND c.COLLATION_NAME <=> 'utf8mb3_general_ci' AND c.COLUMN_TYPE <=> 'varchar(255)' AND c.COLUMN_KEY <=> '' AND c.EXTRA <=> '' AND c.GENERATION_EXPRESSION <=> '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Schema differs: ai_user_config.remark; regenerate repair for this environment';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_user_config')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema=DATABASE()
       AND c.table_name='ai_user_config' AND c.column_name='create_by' AND c.COLUMN_DEFAULT <=> '' AND c.IS_NULLABLE <=> 'YES' AND c.DATA_TYPE <=> 'varchar' AND c.CHARACTER_MAXIMUM_LENGTH <=> '32' AND c.CHARACTER_OCTET_LENGTH <=> '96' AND c.NUMERIC_PRECISION <=> NULL AND c.NUMERIC_SCALE <=> NULL AND c.DATETIME_PRECISION <=> NULL AND c.CHARACTER_SET_NAME <=> 'utf8mb3' AND c.COLLATION_NAME <=> 'utf8mb3_general_ci' AND c.COLUMN_TYPE <=> 'varchar(32)' AND c.COLUMN_KEY <=> '' AND c.EXTRA <=> '' AND c.GENERATION_EXPRESSION <=> '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Schema differs: ai_user_config.create_by; regenerate repair for this environment';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_user_config')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema=DATABASE()
       AND c.table_name='ai_user_config' AND c.column_name='create_time' AND c.COLUMN_DEFAULT <=> NULL AND c.IS_NULLABLE <=> 'YES' AND c.DATA_TYPE <=> 'datetime' AND c.CHARACTER_MAXIMUM_LENGTH <=> NULL AND c.CHARACTER_OCTET_LENGTH <=> NULL AND c.NUMERIC_PRECISION <=> NULL AND c.NUMERIC_SCALE <=> NULL AND c.DATETIME_PRECISION <=> '0' AND c.CHARACTER_SET_NAME <=> NULL AND c.COLLATION_NAME <=> NULL AND c.COLUMN_TYPE <=> 'datetime' AND c.COLUMN_KEY <=> '' AND c.EXTRA <=> '' AND c.GENERATION_EXPRESSION <=> '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Schema differs: ai_user_config.create_time; regenerate repair for this environment';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_user_config')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema=DATABASE()
       AND c.table_name='ai_user_config' AND c.column_name='update_by' AND c.COLUMN_DEFAULT <=> '' AND c.IS_NULLABLE <=> 'YES' AND c.DATA_TYPE <=> 'varchar' AND c.CHARACTER_MAXIMUM_LENGTH <=> '32' AND c.CHARACTER_OCTET_LENGTH <=> '96' AND c.NUMERIC_PRECISION <=> NULL AND c.NUMERIC_SCALE <=> NULL AND c.DATETIME_PRECISION <=> NULL AND c.CHARACTER_SET_NAME <=> 'utf8mb3' AND c.COLLATION_NAME <=> 'utf8mb3_general_ci' AND c.COLUMN_TYPE <=> 'varchar(32)' AND c.COLUMN_KEY <=> '' AND c.EXTRA <=> '' AND c.GENERATION_EXPRESSION <=> '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Schema differs: ai_user_config.update_by; regenerate repair for this environment';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_user_config')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema=DATABASE()
       AND c.table_name='ai_user_config' AND c.column_name='update_time' AND c.COLUMN_DEFAULT <=> NULL AND c.IS_NULLABLE <=> 'YES' AND c.DATA_TYPE <=> 'datetime' AND c.CHARACTER_MAXIMUM_LENGTH <=> NULL AND c.CHARACTER_OCTET_LENGTH <=> NULL AND c.NUMERIC_PRECISION <=> NULL AND c.NUMERIC_SCALE <=> NULL AND c.DATETIME_PRECISION <=> '0' AND c.CHARACTER_SET_NAME <=> NULL AND c.COLLATION_NAME <=> NULL AND c.COLUMN_TYPE <=> 'datetime' AND c.COLUMN_KEY <=> '' AND c.EXTRA <=> '' AND c.GENERATION_EXPRESSION <=> '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Schema differs: ai_user_config.update_time; regenerate repair for this environment';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_model_config') THEN
    ALTER TABLE `ai_model_config`
      MODIFY COLUMN `version` bigint NOT NULL COMMENT '配置版本号（主键）',
      MODIFY COLUMN `model` varchar(100) NOT NULL COMMENT '模型标识',
      MODIFY COLUMN `base_url` varchar(255) NOT NULL COMMENT 'AI服务地址',
      MODIFY COLUMN `api_key_cipher` varchar(512) NOT NULL COMMENT '历史全局API密钥密文（已退役）',
      MODIFY COLUMN `update_by` varchar(64) NOT NULL COMMENT '更新者',
      MODIFY COLUMN `update_time` datetime NOT NULL COMMENT '更新时间';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_model_profile') THEN
    ALTER TABLE `ai_model_profile`
      MODIFY COLUMN `version` bigint NOT NULL AUTO_INCREMENT COMMENT '模型配置版本号（自增主键）',
      MODIFY COLUMN `model_id` varchar(100) NOT NULL COMMENT '模型标识',
      MODIFY COLUMN `model_name` varchar(100) DEFAULT NULL COMMENT '模型显示名称',
      MODIFY COLUMN `base_url` varchar(255) NOT NULL COMMENT 'AI服务地址',
      MODIFY COLUMN `temperature` decimal(3,2) NOT NULL DEFAULT '0.90' COMMENT '采样温度',
      MODIFY COLUMN `update_by` varchar(64) NOT NULL DEFAULT '' COMMENT '更新者',
      MODIFY COLUMN `update_time` datetime NOT NULL COMMENT '更新时间',
      COMMENT = 'AI 模型配置（不存储密钥）';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_model_active') THEN
    ALTER TABLE `ai_model_active`
      MODIFY COLUMN `singleton_id` tinyint NOT NULL COMMENT '唯一启用指针主键（固定为1）',
      MODIFY COLUMN `config_version` bigint NOT NULL COMMENT '启用的模型配置版本号',
      COMMENT = '唯一启用配置指针；业务只使用singleton_id=1';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_user_model') THEN
    ALTER TABLE `ai_user_model`
      MODIFY COLUMN `version` bigint NOT NULL AUTO_INCREMENT COMMENT '用户模型配置版本号（自增主键）',
      MODIFY COLUMN `user_id` varchar(32) NOT NULL COMMENT '所属用户id（sys_user.user_id）',
      MODIFY COLUMN `model_id` varchar(100) NOT NULL COMMENT '模型标识',
      MODIFY COLUMN `model_name` varchar(100) DEFAULT NULL COMMENT '模型显示名称',
      MODIFY COLUMN `base_url` varchar(255) NOT NULL COMMENT 'AI服务地址',
      MODIFY COLUMN `temperature` decimal(3,2) NOT NULL DEFAULT '0.90' COMMENT '采样温度',
      MODIFY COLUMN `api_key_cipher` varchar(512) DEFAULT NULL COMMENT '用户私有API密钥密文',
      MODIFY COLUMN `key_base_url` varchar(255) DEFAULT NULL COMMENT '私有密钥绑定的服务地址',
      MODIFY COLUMN `legacy_config_id` varchar(32) DEFAULT NULL COMMENT '迁移来源的旧个人配置id',
      MODIFY COLUMN `update_by` varchar(64) NOT NULL DEFAULT '' COMMENT '更新者',
      MODIFY COLUMN `create_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
      MODIFY COLUMN `update_time` datetime NOT NULL COMMENT '更新时间';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_user_model_active') THEN
    ALTER TABLE `ai_user_model_active`
      MODIFY COLUMN `user_id` varchar(32) NOT NULL COMMENT '所属用户id（每用户唯一启用指针）',
      MODIFY COLUMN `config_version` bigint DEFAULT NULL COMMENT '该用户启用的模型配置版本号（空表示未启用）';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_user_model_legacy_import') THEN
    ALTER TABLE `ai_user_model_legacy_import`
      MODIFY COLUMN `legacy_config_id` varchar(32) NOT NULL COMMENT '已迁移的旧个人配置id（主键）',
      MODIFY COLUMN `user_id` varchar(32) NOT NULL COMMENT '所属用户id',
      MODIFY COLUMN `imported_at` datetime NOT NULL COMMENT '迁移入账时间';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_function_point') THEN
    ALTER TABLE `ai_function_point`
      MODIFY COLUMN `result_id` varchar(32) DEFAULT NULL COMMENT '测试项id（asset_acceptance_result.id）',
      MODIFY COLUMN `item_ref` varchar(40) NOT NULL COMMENT '测试用例逻辑身份 P:planId/R:resultId';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='asset_ai_test_case') THEN
    ALTER TABLE `asset_ai_test_case`
      MODIFY COLUMN `result_id` varchar(32) DEFAULT NULL COMMENT '验收测试结果id（asset_acceptance_result.id）',
      MODIFY COLUMN `item_ref` varchar(40) NOT NULL COMMENT '测试用例逻辑身份 P:planId/R:resultId';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ai_user_config') THEN
    ALTER TABLE `ai_user_config`
      MODIFY COLUMN `id` varchar(32) NOT NULL COMMENT '主键id',
      MODIFY COLUMN `user_id` varchar(32) NOT NULL COMMENT '用户id（sys_user.user_id）',
      MODIFY COLUMN `api_key_cipher` varchar(512) NOT NULL COMMENT 'AES加密后的API Key（带v1:前缀）',
      MODIFY COLUMN `base_url` varchar(255) DEFAULT NULL COMMENT '个人密钥绑定的服务地址（历史空值仅归官方服务）',
      MODIFY COLUMN `remark` varchar(255) DEFAULT NULL COMMENT '备注',
      MODIFY COLUMN `create_by` varchar(32) DEFAULT '' COMMENT '创建者',
      MODIFY COLUMN `create_time` datetime DEFAULT NULL COMMENT '创建时间',
      MODIFY COLUMN `update_by` varchar(32) DEFAULT '' COMMENT '更新者',
      MODIFY COLUMN `update_time` datetime DEFAULT NULL COMMENT '更新时间',
      COMMENT = '用户个人AI配置';
  END IF;
END$$
CALL repair_ai_comments_20261211()$$
DROP PROCEDURE repair_ai_comments_20261211$$
DELIMITER ;
SET SESSION lock_wait_timeout=@ai_comment_old_wait;
