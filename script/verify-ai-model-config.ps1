param([string]$BackendRoot = 'D:/project/risk_assessment_system', [string]$Jdk = 'C:/Program Files/Java/jdk1.8.0_281', [switch]$ModelOnly)
$ErrorActionPreference = 'Stop'
$output = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../logs/ai-model-config/verification'))
$classes = Join-Path $output 'classes'
New-Item -ItemType Directory -Force $classes,"$output/out","$output/tmp" | Out-Null
$module = Join-Path $BackendRoot 'ras-assessment'
$dependencies = (Get-Content "$module/target/test-classpath.txt" -Raw).Trim()
$classpath = "$classes;$module/target/classes;$module/target/test-classes;$module/src/main/resources;$dependencies"
$production = @(
 'domain/AiModelConfig.java','domain/AiSkill.java','domain/AiUserConfig.java',
 'domain/dto/AiCredentials.java','domain/dto/AiModelConfigRequest.java','domain/dto/AiModelConfigView.java','domain/dto/AiCredentialException.java',
 'mapper/AiModelConfigMapper.java','config/DeepSeekProperties.java','client/DeepSeekClient.java',
 'service/IAiUserConfigService.java','service/impl/AiModelConfigService.java','service/impl/AiUserConfigServiceImpl.java',
 'service/impl/AiTestCaseServiceImpl.java','service/impl/AiFunctionPointServiceImpl.java',
 'service/impl/AiExecutionRecordServiceImpl.java','service/impl/AssetAcceptancePlanServiceImpl.java',
 'service/impl/ExecutionRecordExportService.java',
 'task/AiTestCaseTaskManager.java','task/ExecutionRecordExportTaskManager.java',
 'controller/AiModelConfigController.java','controller/AiUserConfigController.java','util/AesKeyCipher.java'
)
$compileTests = @('AiModelConfigRegression','ExecutionRecordFillRegression','ExecutionRecordAsyncRegression','ExecutionRecordFieldTypeRegression','CompactTestCaseDownloadRegression','CompactTestCaseExportTaskRegression','LegacyScopeDownloadModeRegression')
$tests = $compileTests
if ($ModelOnly) { $tests = @('AiModelConfigRegression') }
$sources = @($production | ForEach-Object { Join-Path $module "src/main/java/com/zjsc/ras/assessment/$_" })
$sources += @(
 (Join-Path $BackendRoot 'ras-system/src/main/java/com/zjsc/ras/system/mapper/SysMenuMapper.java'),
 (Join-Path $BackendRoot 'ras-system/src/main/java/com/zjsc/ras/system/service/impl/SysMenuServiceImpl.java')
)
$sources += @($compileTests | ForEach-Object { Join-Path $module "src/test/java/com/zjsc/ras/assessment/util/$_.java" })
& (Join-Path $Jdk 'bin/javac.exe') -encoding UTF-8 -source 8 -target 8 -classpath $classpath -d $classes @sources *> "$output/compile.log"
$code = $LASTEXITCODE
Write-Output "Target Java source compilation exit=$code"
if ($code -ne 0) { Get-Content "$output/compile.log" -Tail 100; exit $code }
# Synthetic encryption secret only; do not read any real account Key/environment secret in tests.
$previousSecret = $env:AI_KEY_ENCRYPT_SECRET
$env:AI_KEY_ENCRYPT_SECRET = 'offline-ai-model-regression-secret'
try {
 foreach ($name in $tests) {
  & (Join-Path $Jdk 'bin/java.exe') '-Dfile.encoding=UTF-8' "-Djava.io.tmpdir=$output/tmp" -classpath $classpath "com.zjsc.ras.assessment.util.$name" "$output/out" *> "$output/$name.log"
  $code = $LASTEXITCODE
  Write-Output "$name exit=$code"
  Get-Content "$output/$name.log" -Tail 6
  if ($code -ne 0) { exit $code }
 }
} finally { $env:AI_KEY_ENCRYPT_SECRET = $previousSecret }
Write-Output "Compiled changed sources and regression suites: $classes"
