# Integration checks for an ephemeral GitHub hosted Windows runner only.
param([switch]$Staging)
$ErrorActionPreference = 'Stop'
$base = if ($Staging) { 'https://flowing-mediumblue-deer-51.hostingersite.com' } else { 'https://multiprofile.silentbot.online' }
if ($env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:RUNNER_OS -ne 'Windows' -or $env:GITHUB_ACTIONS -ne 'true') {
    throw 'Requires a disposable Windows runner.'
}
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
$package = Get-Content -LiteralPath 'downloads\manifest.json' -Raw | ConvertFrom-Json
$preview = $package.files | Where-Object { $_.file -eq 'portal-windows-preview-1.1.0.zip' }
$source = $package.files | Where-Object { $_.file -eq 'portal-windows-source-1.1.0.zip' }
$setup = $package.files | Where-Object { $_.file -eq 'Silent-MultiProfile-Setup-1.1.0.exe' }
$android = $package.files | Where-Object { $_.file -eq 'Silent-MultiProfile-1.1.0.apk' }
if (!$setup -or !$preview -or !$source -or !$android -or $package.files.Count -ne 4) { throw 'Missing Windows package' }
$setupPath = Join-Path $env:RUNNER_TEMP $setup.file
$result = Invoke-WebRequest -UseBasicParsing -Uri ($base + '/downloads/' + $setup.file) -OutFile $setupPath -PassThru
if ($result.StatusCode -ne 200 -or (Get-FileHash -LiteralPath $setupPath).Hash -ne $setup.sha256 -or
    (Get-Item -LiteralPath $setupPath).Length -ne $setup.bytes) { throw 'Setup download mismatch' }
$testSetup = Start-Process -FilePath $setupPath -ArgumentList '--self-test' -WindowStyle Hidden -Wait -PassThru
if ($testSetup.ExitCode -ne 0) { throw 'Setup package check failed' }
Write-Output 'PASS downloaded Windows setup self-test'
foreach ($item in @($preview, $source)) {
    $path = Join-Path 'downloads' $item.file
    if ((Get-FileHash -LiteralPath $path).Hash -ne $item.sha256) { throw 'Package digest mismatch' }
    $dir = Join-Path $env:RUNNER_TEMP $item.file.Replace('.zip', '')
    Expand-Archive -LiteralPath $path -DestinationPath $dir
    if ($item -eq $source) {
        foreach ($entry in Get-ChildItem -LiteralPath $dir -Recurse -File) {
            $relative = $entry.FullName.Substring($dir.Length + 1)
            if ((Get-FileHash -LiteralPath $entry.FullName).Hash -ne (Get-FileHash -LiteralPath (Join-Path 'windows' $relative)).Hash) {
                throw 'Source archive mismatch'
            }
        }
    } else {
        $exe = Join-Path $dir 'Silent-MultiProfile-Windows.exe'
    }
    try {
        Invoke-WebRequest -UseBasicParsing -Uri ($base + '/downloads/' + $item.file) -Method Head | Out-Null
        throw 'Unexpected public archive'
    } catch { if ([int]$_.Exception.Response.StatusCode -ne 404) { throw } }
    Write-Output ('PASS blocked public ZIP ' + $item.file)
}
$apkPath = Join-Path $env:RUNNER_TEMP $android.file
Invoke-WebRequest -UseBasicParsing -Uri ($base + '/downloads/' + $android.file) -OutFile $apkPath
if ((Get-FileHash -LiteralPath $apkPath).Hash -ne $android.sha256) { throw 'Android release mismatch' }
if ((Get-FileHash -LiteralPath $exe).Hash -ne $package.launcherSha256) { throw 'Preview executable mismatch' }
foreach ($check in @('--self-test', '--check-live', '--list-browsers')) {
    $proc = Start-Process -FilePath $exe -ArgumentList $check -WindowStyle Hidden -Wait -PassThru
    if ($proc.ExitCode -ne 0) { throw "Launcher failed $check" }
    Write-Output "PASS preview $check"
}
& .\windows\build.ps1
if ($LASTEXITCODE -ne 0) { throw 'Source build failed' }
node windows/SamplePage.mjs --self-test
if ($LASTEXITCODE -ne 0) { throw 'Sample page failed' }
node release-tools/windows-storage.mjs $exe
if ($LASTEXITCODE -ne 0) { throw 'Local browser storage verification failed' }
