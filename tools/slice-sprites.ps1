$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$spritesDir = Join-Path $root 'assets\sprites'
$cs = Join-Path $PSScriptRoot 'SliceSprites.cs'

Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition (Get-Content -LiteralPath $cs -Raw) -ReferencedAssemblies @('System.Drawing', 'System.Core')

$pack1 = Join-Path $spritesDir 'Brodiro principal.png'
$pack2 = Join-Path $spritesDir 'Brodiro spéciaux.png'

$names1 = @(
  'brodiro_idle','brodiro_hit','brodiro_fly',
  'brodiro_swim','brodiro_run','brodiro_taunt'
)
$names2 = @(
  'brodiro_turbo','brodiro_ninja','brodiro_gold','brodiro_tank',
  'brodiro_airlines','brodiro_fake','brodiro_boss'
)

[SliceSprites]::Run($pack1, $names1, $spritesDir, 14)
[SliceSprites]::Run($pack2, $names2, $spritesDir, 14)

Write-Host "`nRepairing interior alpha..."
$repairCs = Join-Path $PSScriptRoot 'RepairSpriteAlpha.cs'
Add-Type -TypeDefinition (Get-Content -LiteralPath $repairCs -Raw) -ReferencedAssemblies System.Drawing
foreach ($n in ($names1 + $names2)) {
  $p = Join-Path $spritesDir ($n + '.png')
  [RepairSpriteAlpha]::RepairFile($p)
}

Write-Host "`nVerifying alpha corners..."
foreach ($n in ($names1 + $names2)) {
  $p = Join-Path $spritesDir ($n + '.png')
  $bmp = [System.Drawing.Bitmap]::FromFile($p)
  $c0 = $bmp.GetPixel(0, 0)
  $c1 = $bmp.GetPixel($bmp.Width - 1, 0)
  $c2 = $bmp.GetPixel(0, $bmp.Height - 1)
  Write-Host ("  {0}: {1}x{2} cornerA=({3},{4},{5})" -f $n, $bmp.Width, $bmp.Height, $c0.A, $c1.A, $c2.A)
  $bmp.Dispose()
}
Write-Host "`nDone."
