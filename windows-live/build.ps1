# Supply -WebView2Package for an offline build. Only this exact Microsoft SDK is accepted.
[CmdletBinding()]
param([string]$WebView2Package)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'PortalIcon.ps1')
$sdk = '1.0.4402.50'
$pin = 'CE932A5FC2E49A050839434EEC3D31F8FF0B7CB8E2FFCC79CB541B256F4B1F2B'
$nupkg = "microsoft.web.webview2.$sdk.nupkg"
$uri = "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$sdk/$nupkg"
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (![Environment]::Is64BitOperatingSystem -or !(Test-Path -LiteralPath $compiler -PathType Leaf)) {
    throw 'A Windows x64 .NET Framework installation is required.'
}
$sources = @('Program.cs','Browser.cs','PortalClient.cs','PortalWindow.cs','AndroidDevices.cs',
             'EmbeddedSdk.cs','DesktopShell.cs','BrowserPackages.cs') | ForEach-Object { Join-Path $PSScriptRoot $_ }
$outputDir = Join-Path $PSScriptRoot 'dist'
New-Item -Path $outputDir -ItemType Directory -Force | Out-Null
$output = Join-Path $outputDir 'Silent-MultiProfile-Windows.exe'
# Keep SDK inputs out of the launcher directory. Test the exact single-file layout.
$scratch = Join-Path $outputDir ('sdk-' + [Guid]::NewGuid().ToString('N'))
$null = New-Item -ItemType Directory -Path $scratch
$download = Join-Path $scratch $nupkg
$entries = @('lib/net462/Microsoft.Web.WebView2.Core.dll','lib/net462/Microsoft.Web.WebView2.WinForms.dll',
             'runtimes/win-x64/native/WebView2Loader.dll','LICENSE.txt','NOTICE.txt')
try {
    if (!$WebView2Package) {
        $cache = if ($env:NUGET_PACKAGES) { $env:NUGET_PACKAGES } else { Join-Path $HOME '.nuget\packages' }
        $WebView2Package = Join-Path $cache "microsoft.web.webview2\$sdk\$nupkg"
        if (!(Test-Path -LiteralPath $WebView2Package -PathType Leaf)) {
            & curl.exe --proto '=https' --fail --silent --show-error --max-time 120 --retry 2 --output $download $uri
            if ($LASTEXITCODE -ne 0) { throw "Cannot download the Microsoft WebView2 SDK $sdk" }
            $WebView2Package = $download
        }
    }
    Add-Type -AssemblyName System.IO.Compression
    $inputPath = (Resolve-Path -LiteralPath $WebView2Package).Path
    $stream = [IO.File]::OpenRead($inputPath)
    $resources = @()
    try {
        if ((Get-FileHash -Algorithm SHA256 -InputStream $stream).Hash -ne $pin) { throw 'Microsoft.Web.WebView2 package digest mismatch.' }
        $stream.Position = 0
        $zip = [IO.Compression.ZipArchive]::new($stream, [IO.Compression.ZipArchiveMode]::Read, $true)
        try {
            foreach ($entry in $entries) {
                $member = $zip.GetEntry($entry)
                if (!$member -or $member.Length -lt 1) { throw "Missing SDK entry $entry" }
                $leaf = [IO.Path]::GetFileName($entry)
                $target = Join-Path $scratch $leaf
                $source = $member.Open()
                try {
                    $file = [IO.File]::Open($target,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
                    try { $source.CopyTo($file) } finally { $file.Dispose() }
                } finally { $source.Dispose() }
                $resources += "/resource:$target,Silent.WebView2.$leaf"
            }
        } finally { $zip.Dispose() }
    } finally { $stream.Dispose() }
    Write-Output "PASS Microsoft.Web.WebView2 $sdk package digest and x64 redistributables"
    $core = Join-Path $scratch 'Microsoft.Web.WebView2.Core.dll'
    $forms = Join-Path $scratch 'Microsoft.Web.WebView2.WinForms.dll'
    $portalIcon = Join-Path $scratch 'portal.ico'
    New-PortalIcon $portalIcon
    & $compiler /nologo /target:winexe /platform:x64 /langversion:5 /optimize+ /warnaserror+ "/win32icon:$portalIcon" "/out:$output" /reference:System.Drawing.dll /reference:System.Windows.Forms.dll /reference:System.Web.Extensions.dll /reference:Microsoft.CSharp.dll "/reference:$core" "/reference:$forms" @resources @sources
    if ($LASTEXITCODE -ne 0) { throw "Compile failed: $LASTEXITCODE" }
    Assert-PortalIcon $output
} finally {
    foreach ($entry in $entries + @($nupkg,'portal.ico')) {
        $item = Join-Path $scratch ([IO.Path]::GetFileName($entry))
        if (Test-Path -LiteralPath $item -PathType Leaf) { Remove-Item -LiteralPath $item }
    }
    [IO.Directory]::Delete($scratch,$false)
}
$p = Start-Process -FilePath $output -ArgumentList '--self-test' -WindowStyle Hidden -Wait -PassThru
if ($p.ExitCode -ne 0) { throw "Windows self-test failed: $($p.ExitCode)" }
Write-Output 'PASS Windows offline self-tests'
Get-FileHash -LiteralPath $output -Algorithm SHA256
Get-AuthenticodeSignature -LiteralPath $output | Select-Object Status
