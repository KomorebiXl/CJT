param(
    [string]$BackendRoot = 'D:/project/risk_assessment_system',
    [string]$Jdk = 'C:/Program Files/Java/jdk1.8.0_281',
    [switch]$SkipCompile
)
$ErrorActionPreference = 'Stop'
$outputDirectory = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../logs/execution-record-async/verification'))
New-Item -ItemType Directory -Force -Path $outputDirectory | Out-Null
if (-not $SkipCompile) {
    $env:JAVA_HOME = $Jdk
    Push-Location $BackendRoot
    try {
        & 'D:/tools/apache-maven-3.9.16/bin/mvn.cmd' -o -s 'D:/tools/maven-settings.xml' -pl ras-assessment -am -DskipTests compile *> (Join-Path $outputDirectory 'backend-compile.log')
        if ($LASTEXITCODE -ne 0) {
            Get-Content -LiteralPath (Join-Path $outputDirectory 'backend-compile.log') -Tail 50
            throw 'Backend compilation failed'
        }
    } finally { Pop-Location }
}
$classes = Join-Path $outputDirectory 'classes'
New-Item -ItemType Directory -Force -Path $classes | Out-Null
$modules = @('ras-assessment', 'ras-common', 'ras-system', 'ras-framework', 'ras-background', 'ras-flowable')
$classpath = (($modules | ForEach-Object { Join-Path $BackendRoot "$_/target/classes" }) + (Join-Path $BackendRoot 'ras-admin/target/ras-admin/WEB-INF/lib/*')) -join ';'
$names = @('ExecutionRecordFillRegression', 'ExecutionRecordFieldTypeRegression', 'ExecutionRecordAsyncRegression')
$sources = $names | ForEach-Object { Join-Path $BackendRoot "ras-assessment/src/test/java/com/zjsc/ras/assessment/util/$_.java" }
& (Join-Path $Jdk 'bin/javac.exe') -encoding UTF-8 -source 8 -target 8 -cp $classpath -d $classes $sources
if ($LASTEXITCODE -ne 0) { throw 'Regression compilation failed' }
foreach ($name in $names) {
    & (Join-Path $Jdk 'bin/java.exe') '-Dfile.encoding=UTF-8' -cp "$classes;$classpath" "com.zjsc.ras.assessment.util.$name" $outputDirectory *> (Join-Path $outputDirectory "$name.log")
    if ($LASTEXITCODE -ne 0) {
        Get-Content -LiteralPath (Join-Path $outputDirectory "$name.log") -Tail 45
        throw "Regression failed: $name"
    }
    Get-Content -LiteralPath (Join-Path $outputDirectory "$name.log") -Tail 2
}
