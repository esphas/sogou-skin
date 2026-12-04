$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$outDir = $PSScriptRoot
$candidateDir = Split-Path $outDir -Parent
New-Item -ItemType Directory -Force -Path (Join-Path $outDir 'layers') | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $outDir 'decor') | Out-Null
function New-Canvas([int]$w,[int]$h) { return [System.Drawing.Bitmap]::new($w,$h,[System.Drawing.Imaging.PixelFormat]::Format32bppArgb) }
function New-Graphics($image) {
 $g=[System.Drawing.Graphics]::FromImage($image);$g.Clear([System.Drawing.Color]::Transparent)
 $g.CompositingQuality=[System.Drawing.Drawing2D.CompositingQuality]::HighQuality
 $g.InterpolationMode=[System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
 $g.PixelOffsetMode=[System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
 return $g
}
function Save-Png($image,[string]$name) { $image.Save((Join-Path $outDir $name),[System.Drawing.Imaging.ImageFormat]::Png) }
function Single-Layer($source,[int]$width,[int]$height,[int]$top) {
 $im=New-Canvas ($width*4) ($height*4);$g=New-Graphics $im
 # Reuse the fixed top and bottom. Only the clean eight-row band is extended.
 foreach($band in @(@(40,20,($top-12),20),@(92,8,($top+8),16),@(100,28,($top+24),28))) {
  $g.DrawImage($source,[System.Drawing.Rectangle]::new(0,$band[2]*4,$width*4,$band[3]*4),[System.Drawing.Rectangle]::new(0,$band[0]*4,$width*4,$band[1]*4),[System.Drawing.GraphicsUnit]::Pixel)
 }
 $g.Dispose();return $im
}
$cover=[System.Drawing.Bitmap]::FromFile((Join-Path $candidateDir 'layers\01_cover.png'))
$paper=[System.Drawing.Bitmap]::FromFile((Join-Path $candidateDir 'layers\02_paper.png'))
$bow=[System.Drawing.Bitmap]::FromFile((Join-Path $candidateDir 'decor\bow_navy_star_master.png'))
$ring=[System.Drawing.Bitmap]::FromFile((Join-Path $candidateDir 'candidate_spiral_tile_master.png'))
try {
 foreach($kind in @(@{name='pinyin_single';w=136;h=128;top=76},@{name='candidate_single';w=72;h=64;top=12})) {
  $name=$kind.name;$w=$kind.w;$h=$kind.h;$top=$kind.top
  $lc=Single-Layer $cover $w $h $top;$lp=Single-Layer $paper $w $h $top
  Save-Png $lc "layers\${name}_cover.png";Save-Png $lp "layers\${name}_paper.png"
  $lb=New-Canvas ($w*4) ($h*4);$gb=New-Graphics $lb
  $gb.TranslateTransform(48,($top+5)*4);$gb.RotateTransform(-4)
  $gb.DrawImage($bow,[System.Drawing.Rectangle]::new(-56,-56,112,112));$gb.Dispose();Save-Png $lb "layers\${name}_bow.png"
  $lr=New-Canvas ($w*4) ($h*4);$gr=New-Graphics $lr
  foreach($x in @(8,24,40)) {$gr.DrawImage($ring,[System.Drawing.Rectangle]::new($x*4,($top-10)*4,64,64))}
  $gr.Dispose();Save-Png $lr "layers\${name}_spiral.png"
  $master=New-Canvas ($w*4) ($h*4);$gm=New-Graphics $master
  $gm.DrawImageUnscaled($lc,0,0);$gm.DrawImageUnscaled($lp,0,0)
  Save-Png $master "${name}_base_master.png"
  $gm.DrawImageUnscaled($lr,0,0);$gm.DrawImageUnscaled($lb,0,0);$gm.Dispose()
  Save-Png $master "${name}_master.png"
  $run=New-Canvas $w $h;$g=New-Graphics $run;$g.DrawImage($master,[System.Drawing.Rectangle]::new(0,0,$w,$h));$g.Dispose();Save-Png $run "$name.png"
  $lc.Dispose();$lp.Dispose();$lb.Dispose();$lr.Dispose();$master.Dispose();$run.Dispose()
 }
 foreach($name in @('charm_moon','charm_star5','charm_sparkle4')) {
  foreach($suffix in @('','_master')) { Copy-Item -LiteralPath (Join-Path $candidateDir "decor\$name$suffix.png") -Destination (Join-Path $outDir "decor\$name$suffix.png") -Force }
 }
} finally { $cover.Dispose();$paper.Dispose();$bow.Dispose();$ring.Dispose() }
Write-Output 'Created two single-line backgrounds, 4x masters, separate layers and shared charm sprites. Source art was read only.'

