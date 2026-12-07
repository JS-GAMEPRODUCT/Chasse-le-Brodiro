$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$spritesDir = Join-Path $root 'assets\sprites'
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition (Get-Content -LiteralPath (Join-Path $PSScriptRoot 'RepairSpriteAlpha.cs') -Raw) -ReferencedAssemblies System.Drawing
Get-ChildItem -LiteralPath $spritesDir -Filter 'brodiro_*.png' | ForEach-Object {
  [RepairSpriteAlpha]::RepairFile($_.FullName)
}
Write-Host 'Repair done.'
