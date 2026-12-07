$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$sheet = Join-Path $root 'assets\sprites\Brodiro aanimation.png'
$out = Join-Path $root 'assets\sprites\animations'
New-Item -ItemType Directory -Force -Path $out | Out-Null

Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition (Get-Content -LiteralPath (Join-Path $PSScriptRoot 'SliceAnimations.cs') -Raw) -ReferencedAssemblies System.Drawing

Write-Host "Slicing animation sheet..."
[SliceAnimations]::Run($sheet, $out, 14)
Write-Host "Done -> $out"
