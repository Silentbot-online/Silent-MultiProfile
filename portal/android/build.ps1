[CmdletBinding()]
param(
    [string]$Sdk = 'D:\Android\Sdk',
    [string]$Jdk = 'C:\Program Files\Android\Android Studio\jbr',
    [string]$Platform = 'android-36.1',
    [string]$BuildTools = '36.0.0'
)
$ErrorActionPreference = 'Stop'
$tools = Join-Path $Sdk "build-tools\$BuildTools"
$androidJar = Join-Path $Sdk "platforms\$Platform\android.jar"
$aapt = Join-Path $tools 'aapt2.exe'
$java = Join-Path $Jdk 'bin\java.exe'
$javac = Join-Path $Jdk 'bin\javac.exe'
$jar = Join-Path $Jdk 'bin\jar.exe'
$d8 = Join-Path $tools 'lib\d8.jar'
$align = Join-Path $tools 'zipalign.exe'
$icon = Join-Path (Split-Path -Parent $PSScriptRoot) 'public\icon-192.png'
foreach ($file in @($aapt,$java,$javac,$jar,$d8,$align,$icon,$androidJar)) {
    if (!(Test-Path -LiteralPath $file -PathType Leaf)) { throw "Missing build input $file" }
}
function Invoke-AndroidBuildStep([string]$Program, [string[]]$Arguments) {
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Program returned $LASTEXITCODE" }
}
$work = Join-Path $PSScriptRoot ('build\' + [Guid]::NewGuid().ToString('N').Substring(0,8))
foreach ($name in @('res\drawable-xxxhdpi','classes','test','dex','temp')) {
    New-Item -ItemType Directory -Path (Join-Path $work $name) -Force | Out-Null
}
Push-Location -LiteralPath $work
try {
    $javaTmp = "-Djava.io.tmpdir=$(Join-Path $work 'temp')"
    Copy-Item -LiteralPath $icon -Destination 'res\drawable-xxxhdpi\portal_icon.png'
    Invoke-AndroidBuildStep $javac @('--release','8','-encoding','UTF-8','-d','test','..\..\src\Navigation.java','..\..\src\ProfileSlots.java','..\..\test\NavigationTest.java','..\..\test\ProfileSlotsTest.java')
    Invoke-AndroidBuildStep $java @($javaTmp,'-cp','test','online.silentbot.multiprofile.NavigationTest')
    Invoke-AndroidBuildStep $java @($javaTmp,'-cp','test','online.silentbot.multiprofile.ProfileSlotsTest')
    Invoke-AndroidBuildStep $aapt @('compile','--dir','res','-o','resources.zip')
    Invoke-AndroidBuildStep $aapt @('link','-o','resources.apk','-I',$androidJar,'--manifest','..\..\AndroidManifest.xml','resources.zip')
    Invoke-AndroidBuildStep $javac @('--release','8','-encoding','UTF-8','-classpath',$androidJar,'-d','classes',
        '..\..\src\MainActivity.java','..\..\src\PreviewActivity.java','..\..\src\Navigation.java','..\..\src\ProfileSlots.java')
    Invoke-AndroidBuildStep $jar @("-J$javaTmp",'cf','classes.jar','-C','classes','.')
    Invoke-AndroidBuildStep $java @($javaTmp,'-cp',$d8,'com.android.tools.r8.D8','--release','--lib',$androidJar,'--min-api','28','--output','dex','classes.jar')
    Invoke-AndroidBuildStep $jar @("-J$javaTmp",'uf','resources.apk','-C','dex','classes.dex')
    $apk = 'Silent-MultiProfile-1.1.0-review-10106-unsigned.apk'
    Invoke-AndroidBuildStep $align @('-p','4','resources.apk',$apk)
    Invoke-AndroidBuildStep $align @('-c','-p','4',$apk)
    $metadata = Invoke-AndroidBuildStep $aapt @('dump','badging',$apk)
    if (!($metadata -match "^package: name='online.silentbot.multiprofile' versionCode='10106' versionName='1\.1\.0'") -or
        !($metadata -match "^launchable-activity: name='online.silentbot.multiprofile.MainActivity'") -or
        ($metadata -match 'application-debuggable') -or
        @($metadata -match '^uses-permission:').Count -ne 2 -or
        !($metadata -match "^uses-permission: name='android.permission.INTERNET'") -or !($metadata -match "^uses-permission: name='android.permission.POST_NOTIFICATIONS'")) { throw 'Unexpected APK metadata' }
    Write-Output 'PASS APK identity, version, launcher, Internet and optional notifications permissions and zip alignment'
    Write-Output 'Unsigned build for review. Do not distribute or install this artifact.'
    Get-FileHash -Algorithm SHA256 -LiteralPath $apk
} finally { Pop-Location }