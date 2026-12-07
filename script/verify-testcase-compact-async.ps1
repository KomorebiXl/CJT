param(
    [string]$BackendRoot = 'D:/project/risk_assessment_system',
    [string]$Jdk = 'C:/Program Files/Java/jdk1.8.0_281'
)
$ErrorActionPreference = 'Stop'
$output = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../logs/testcase-compact-async-20261207/verification'))
$classes = Join-Path $output ('classes-' + (Get-Date -Format 'yyyyMMddHHmmssfff'))
New-Item -ItemType Directory -Force -Path $classes,"$output/out","$output/tmp" | Out-Null
$module = Join-Path $BackendRoot 'ras-assessment'
$dependencies = (Get-Content -LiteralPath "$module/target/test-classpath.txt" -Raw).Trim()
$classpath = "$classes;$module/target/classes;$module/target/test-classes;$module/src/main/resources;$dependencies"
$production = @(
    'domain/dto/TestCaseExportRequest.java',
    'domain/dto/CompactTestCaseExportReport.java',
    'task/CompactTestCaseExportTask.java',
    'task/CompactTestCaseExportTaskManager.java',
    'controller/CompactTestCaseExportTaskController.java',
    'service/impl/CompactTestCaseExportService.java',
    'service/impl/AiTestCaseCompactAssembler.java',
    'service/IAssetAcceptancePlanService.java',
    'service/impl/AssetAcceptancePlanServiceImpl.java',
    'util/AiTestCaseDownloadWriter.java',
    'util/AiTestCaseCompactWordBuilder.java',
    'controller/AiTestCaseController.java'
)
$names = @('CompactTestCaseDownloadRegression', 'CompactTestCaseExportTaskRegression', 'ExecutionRecordFillRegression', 'ExecutionRecordFieldTypeRegression', 'ExecutionRecordAsyncRegression', 'LegacyScopeDownloadModeRegression')
$sources = @($production | ForEach-Object { Join-Path $module "src/main/java/com/zjsc/ras/assessment/$_" })
$sources += @($names | ForEach-Object { Join-Path $module "src/test/java/com/zjsc/ras/assessment/util/$_.java" })
& (Join-Path $Jdk 'bin/javac.exe') -encoding UTF-8 -source 8 -target 8 -proc:none -classpath $classpath -d $classes @sources *> "$output/compile.log"
$compileExit = $LASTEXITCODE
Write-Output "Current source compilation exit=$compileExit"
if ($compileExit -ne 0) {
    Get-Content "$output/compile.log" -Tail 80
    exit $compileExit
}
foreach ($name in $names) {
    & (Join-Path $Jdk 'bin/java.exe') '-Dfile.encoding=UTF-8' "-Djava.io.tmpdir=$output/tmp" -classpath $classpath "com.zjsc.ras.assessment.util.$name" "$output/out" *> "$output/$name.log"
    $testExit = $LASTEXITCODE
    Write-Output "$name exit=$testExit"
    Get-Content "$output/$name.log" -Tail 5
    if ($testExit -ne 0) { exit $testExit }
}
Write-Output "Verified production classes: $classes"
