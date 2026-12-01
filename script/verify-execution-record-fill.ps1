param(
    [string]$BackendRoot = 'D:/project/risk_assessment_system',
    [string]$Jdk = 'C:/Program Files/Java/jdk1.8.0_281',
    [string]$OutputDirectory = ''
)
$ErrorActionPreference = 'Stop'
if (-not $OutputDirectory) { $OutputDirectory = Join-Path $PSScriptRoot '../logs/execution-record-fill' }
$OutputDirectory = [IO.Path]::GetFullPath($OutputDirectory)
$classes = Join-Path $OutputDirectory 'classes'
New-Item -ItemType Directory -Force -Path $classes | Out-Null
$modules = @('ras-assessment','ras-common','ras-system','ras-framework','ras-background','ras-flowable')
$classpath = (($modules | ForEach-Object { Join-Path $BackendRoot "$_/target/classes" }) + (Join-Path $BackendRoot 'ras-admin/target/ras-admin/WEB-INF/lib/*')) -join ';'
$source = Join-Path $BackendRoot 'ras-assessment/src/test/java/com/zjsc/ras/assessment/util/ExecutionRecordFillRegression.java'
$fieldTypeSource = Join-Path $BackendRoot 'ras-assessment/src/test/java/com/zjsc/ras/assessment/util/ExecutionRecordFieldTypeRegression.java'
& (Join-Path $Jdk 'bin/javac.exe') -encoding UTF-8 -source 8 -target 8 -cp $classpath -d $classes $source $fieldTypeSource
if ($LASTEXITCODE -ne 0) { throw 'Fixture compilation failed' }
& (Join-Path $Jdk 'bin/java.exe') '-Dfile.encoding=UTF-8' -cp "$classes;$classpath" com.zjsc.ras.assessment.util.ExecutionRecordFillRegression $OutputDirectory
if ($LASTEXITCODE -ne 0) { throw 'Fixture verification failed' }
& (Join-Path $Jdk 'bin/java.exe') '-Dfile.encoding=UTF-8' -cp "$classes;$classpath" com.zjsc.ras.assessment.util.ExecutionRecordFieldTypeRegression $OutputDirectory
if ($LASTEXITCODE -ne 0) { throw 'Field type verification failed' }
