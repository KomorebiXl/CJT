param(
    [string]$BackendRoot = 'D:/project/risk_assessment_system',
    [string]$SourceRoot = '',
    [string]$Jdk = 'C:/Program Files/Java/jdk1.8.0_281',
    [string]$OutputDirectory = ''
)
$ErrorActionPreference = 'Stop'
if (-not $SourceRoot) { $SourceRoot = $BackendRoot }
if (-not $OutputDirectory) { $OutputDirectory = Join-Path $PSScriptRoot '../logs/testcase-reduced-export' }
$OutputDirectory = [IO.Path]::GetFullPath($OutputDirectory)
$classes = Join-Path $OutputDirectory 'classes'
New-Item -ItemType Directory -Force -Path $classes | Out-Null
$modules = @('ras-assessment', 'ras-common', 'ras-system', 'ras-framework', 'ras-background', 'ras-flowable')
$classpath = (($modules | ForEach-Object { Join-Path $BackendRoot "$_/target/classes" }) + (Join-Path $BackendRoot 'ras-admin/target/ras-admin/WEB-INF/lib/*')) -join ';'
$prefix = 'ras-assessment/src/main/java/com/zjsc/ras/assessment'
$sources = @(
    (Join-Path $SourceRoot "$prefix/controller/AiTestCaseController.java"),
    (Join-Path $SourceRoot "$prefix/util/AiTestCaseWordBuilder.java"),
    (Join-Path $SourceRoot "$prefix/util/AiTestCaseExportPolicy.java"),
    (Join-Path $SourceRoot 'ras-assessment/src/test/java/com/zjsc/ras/assessment/util/AiTestCaseReducedExportRegression.java')
)
& (Join-Path $Jdk 'bin/javac.exe') -encoding UTF-8 -proc:none -cp $classpath -d $classes $sources
if ($LASTEXITCODE -ne 0) { throw 'Reduced export compilation failed' }
$log = Join-Path $OutputDirectory 'regression.log'
& (Join-Path $Jdk 'bin/java.exe') '-Dfile.encoding=UTF-8' -cp "$classes;$classpath" com.zjsc.ras.assessment.util.AiTestCaseReducedExportRegression (Join-Path $OutputDirectory 'fixtures') *> $log
if ($LASTEXITCODE -ne 0) { Get-Content -LiteralPath $log -Tail 25; throw 'Reduced export regression failed' }
Get-Content -LiteralPath $log -Tail 1
