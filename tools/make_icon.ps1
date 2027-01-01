Add-Type -AssemblyName System.Drawing

$size = 192
$bmp = New-Object System.Drawing.Bitmap($size, $size)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.Clear([System.Drawing.Color]::FromArgb(18, 17, 22))

# 紫色圆形底
$brushCircle = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(79, 55, 139))
$g.FillEllipse($brushCircle, 16, 16, 160, 160)

# 圆角对话气泡
$path = New-Object System.Drawing.Drawing2D.GraphicsPath
$r = 16
$x = 46; $y = 62; $w = 100; $h = 66
$path.AddArc($x, $y, $r * 2, $r * 2, 180, 90)
$path.AddArc($x + $w - $r * 2, $y, $r * 2, $r * 2, 270, 90)
$path.AddArc($x + $w - $r * 2, $y + $h - $r * 2, $r * 2, $r * 2, 0, 90)
$path.AddArc($x, $y + $h - $r * 2, $r * 2, $r * 2, 90, 90)
$path.CloseFigure()
$brushBubble = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(234, 221, 255))
$g.FillPath($brushBubble, $path)

# 气泡尾巴
$tail = New-Object System.Drawing.Drawing2D.GraphicsPath
$points = [System.Drawing.Point[]]@(
  (New-Object System.Drawing.Point(54, 122)),
  (New-Object System.Drawing.Point(54, 146)),
  (New-Object System.Drawing.Point(80, 128))
)
$tail.AddPolygon($points)
$g.FillPath($brushBubble, $tail)

# 三个圆点
$dot = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(79, 55, 139))
foreach ($cx in 76, 96, 116) {
  $g.FillEllipse($dot, $cx - 6, 89, 12, 12)
}

$g.Dispose()
$out = Join-Path $PSScriptRoot '..\band-app\src\assets\logo.png'
New-Item -ItemType Directory -Force -Path (Split-Path $out) | Out-Null
$bmp.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()
Write-Output "saved $out"
