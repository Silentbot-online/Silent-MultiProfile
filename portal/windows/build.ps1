$ErrorActionPreference = 'Stop'
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (!(Test-Path -LiteralPath $compiler -PathType Leaf)) { throw 'The 64-bit .NET Framework compiler is required.' }
$sources = @('Program.cs', 'Browser.cs', 'PortalClient.cs', 'PortalWindow.cs', 'AndroidDevices.cs') | ForEach-Object { Join-Path $PSScriptRoot $_ }
$outputDir = Join-Path $PSScriptRoot 'dist'
New-Item -Path $outputDir -ItemType Directory -Force | Out-Null
$output = Join-Path $outputDir 'Silent-MultiProfile-Windows.exe'
& $compiler /nologo /target:winexe /platform:anycpu /optimize+ /warnaserror+ "/out:$output" /reference:System.Drawing.dll /reference:System.Windows.Forms.dll /reference:System.Web.Extensions.dll /reference:Microsoft.CSharp.dll $sources
if ($LASTEXITCODE -ne 0) { throw "Compile failed: $LASTEXITCODE" }
$p = Start-Process -FilePath $output -ArgumentList '--self-test' -WindowStyle Hidden -Wait -PassThru
if ($p.ExitCode -ne 0) { throw "Windows self-test failed: $($p.ExitCode)" }
Write-Output 'PASS Windows offline self-tests'
Get-FileHash -LiteralPath $output -Algorithm SHA256
Get-AuthenticodeSignature -LiteralPath $output | Select-Object Status
