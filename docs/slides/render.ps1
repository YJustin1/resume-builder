param([string]$Name)
$dir = "C:\Users\justi\AppData\Local\Temp\rb-deck"
$app = New-Object -ComObject PowerPoint.Application
$pres = $app.Presentations.Open("$dir\$Name.pptx", $true, $false, $false)
$pres.SaveAs("$dir\$Name.pdf", 32)
$out = "$dir\$Name-png"
if (Test-Path $out) { Remove-Item -Recurse -Force $out }
New-Item -ItemType Directory $out | Out-Null
$i = 1
foreach ($s in $pres.Slides) { $s.Export("$out\slide-$i.png", "PNG", 1600, 900); $i++ }
$pres.Close()
if ($app.Presentations.Count -eq 0) { $app.Quit() }
Write-Output "ok $($i-1) slides"
