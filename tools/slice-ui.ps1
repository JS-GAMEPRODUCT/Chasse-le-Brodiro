$ErrorActionPreference = "Stop"
$root = Resolve-Path (Join-Path $PSScriptRoot "..")
$cs = Join-Path $PSScriptRoot "ManualSliceUI.cs"
$outExe = Join-Path $env:TEMP "ManualSliceUI_brodiro.exe"

Write-Host "Compiling ManualSliceUI..."
$csc = Join-Path ${env:WINDIR} "Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if (-not (Test-Path $csc)) { $csc = Join-Path ${env:WINDIR} "Microsoft.NET\Framework\v4.0.30319\csc.exe" }
& $csc /nologo /optimize+ /out:$outExe /r:System.Drawing.dll $cs
if ($LASTEXITCODE -ne 0) { throw "Compile failed" }

Write-Host "Slicing..."
& $outExe $root
Write-Host "OK"
