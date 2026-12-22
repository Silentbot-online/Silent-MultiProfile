# Runs on a new GitHub-hosted Windows machine, never a customer device.
param([Parameter(Mandatory=$true)][ValidateSet('Chrome','Edge','Firefox','Brave','Opera')][string]$Browser)
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:RUNNER_OS -ne 'Windows') { throw 'Requires a disposable hosted Windows runner' }
function Install-VerifiedBrowser([string]$Url, [string]$Digest, [string]$Publisher, [string]$Switches) {
    $name = [System.IO.Path]::GetFileName(([Uri]$Url).AbsolutePath)
    $file = Join-Path $env:RUNNER_TEMP $name
    & curl.exe --fail --location --silent --show-error --proto '=https' --max-time 110 --retry 2 --output $file $Url
    if ($LASTEXITCODE -ne 0 -or (Get-FileHash -LiteralPath $file).Hash -ne $Digest) { throw "Unable to verify $name" }
    $signature = Get-AuthenticodeSignature -LiteralPath $file
    if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.GetNameInfo(0,$false) -ne $Publisher) { throw "Wrong signer for $name" }
    Write-Output "PASS official download, digest and Authenticode for $name"
    $opts = @{FilePath=$file;PassThru=$true;WindowStyle='Hidden'}
    if ($Switches) { $opts.ArgumentList = $Switches }
    $process = Start-Process @opts
    if (!$process.WaitForExit(120000)) { throw "$name did not finish" }
    if ($process.ExitCode -ne 0) { throw "$name returned $($process.ExitCode)" }
    Write-Output "PASS installed $Browser on the disposable worker"
}
# Probe the shipping two-step download on a worker where this vendor has
# not yet been installed. Windows PowerShell supplies the app's .NET Framework.
if ($Browser -in @('Brave','Opera')) {
    $releasePath = Join-Path (Split-Path -Parent $PSScriptRoot) 'downloads'
    $release = Get-Content -Raw -LiteralPath (Join-Path $releasePath 'manifest.json') | ConvertFrom-Json
    $preview = $release.files | Where-Object { $_.file -eq 'portal-windows-preview-1.1.0.zip' }
    $archive = Join-Path $releasePath $preview.file
    if ((Get-FileHash -LiteralPath $archive).Hash -ne $preview.sha256) { throw 'Download probe archive mismatch' }
    $probeDir = Join-Path $env:RUNNER_TEMP 'DownloadCheck'
    Expand-Archive -LiteralPath $archive -DestinationPath $probeDir
    $probeExe = Join-Path $probeDir 'Silent-MultiProfile-Windows.exe'
    if ((Get-FileHash -LiteralPath $probeExe).Hash -ne $release.launcherSha256) { throw 'Download probe executable mismatch' }
    $env:SMP_TEST_PREVIEW = $probeExe
    $env:SMP_TEST_VENDOR = $Browser
    & "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -Command {
        $ErrorActionPreference = 'Stop'
        $vendor = $env:SMP_TEST_VENDOR
        $publisher = if ($vendor -eq 'Opera') { 'Opera Norway AS' } else { 'Brave Software, Inc.' }
        $type = [Reflection.Assembly]::LoadFile($env:SMP_TEST_PREVIEW).GetType('BrowserPackages',$true)
        $fields = [Reflection.BindingFlags]'Instance,NonPublic'
        $run = $type.GetMethod('Run',[Reflection.BindingFlags]'Static,NonPublic')
        $stop = [Threading.CancellationTokenSource]::new(240000)
        try {
            $job = $run.Invoke($null,@($vendor,'Download',[System.Progress[string]]::new(),$stop.Token))
            $result = $job.GetAwaiter().GetResult()
            $package = $result.GetType().GetField('Package',$fields).GetValue($result)
            if (!$package) {
                $why = $result.GetType().GetField('Message',$fields).GetValue($result)
                throw "$vendor did not stage the installer. $why"
            }
            try {
                $path = $package.GetType().GetField('path',$fields).GetValue($package)
                $hash = $package.GetType().GetField('hash',$fields).GetValue($package)
                $signature = Get-AuthenticodeSignature -LiteralPath $path
                if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.GetNameInfo(0,$false) -ne $publisher) {
                    throw "Unexpected $vendor publisher"
                }
                if ((Get-FileHash -Algorithm SHA256 -LiteralPath $path).Hash -ne $hash) { throw 'Catalog hash mismatch' }
                Write-Output "PASS $vendor app download, SHA-256 and publisher $publisher"
            } finally { $package.Dispose() }
            if (Test-Path -LiteralPath (Split-Path -Parent $path)) { throw "Staged $vendor folder was not discarded" }
            Write-Output "PASS $vendor discarded without installing"
        } finally { $stop.Dispose() }
    }
    if ($LASTEXITCODE -ne 0) { throw "$Browser staging test failed" }
}
# Pinned x64 vendor downloads and hashes from microsoft/winget-pkgs.
if ($Browser -eq 'Opera') {
    Install-VerifiedBrowser 'https://get.geo.opera.com/pub/opera/desktop/142.0.6098.45/win/Opera_142.0.6098.45_Setup_x64.exe' '12B108B1A5DE07219CB82ACD012973F998637180B1E8C5534CB60AE47A6059FC' 'Opera Norway AS' '/silent /allusers=0 /launchbrowser=0 /setdefaultbrowser=0 /pintotaskbar=0'
}
if ($Browser -eq 'Brave') {
    Install-VerifiedBrowser 'https://github.com/brave/brave-browser/releases/download/v1.101.67/BraveBrowserStandaloneSilentSetup.exe' '6544386E14D53D54B4C029C4CE80D8C2F1EB74095DF029FEA5C8A1880AE6AF21' 'Brave Software, Inc.' ''
}

Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
$manifest = Get-Content -Raw -LiteralPath downloads/manifest.json | ConvertFrom-Json
$item = $manifest.files | Where-Object { $_.file -eq 'portal-windows-preview-1.1.0.zip' }
$package = Join-Path 'downloads' $item.file
if ((Get-FileHash -LiteralPath $package).Hash -ne $item.sha256) { throw 'Launcher ZIP mismatch' }
$out = Join-Path $env:RUNNER_TEMP 'CompanionTest'
Expand-Archive -LiteralPath $package -DestinationPath $out
$exe = Join-Path $out 'Silent-MultiProfile-Windows.exe'
node release-tools/windows-storage.mjs $exe $Browser
if ($LASTEXITCODE -ne 0) { throw "$Browser did not pass the launcher checks" }
