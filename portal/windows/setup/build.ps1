# Build a per-user, self-contained Windows Installer package without administrator rights.
[CmdletBinding()]
param([string]$LauncherPath, [string]$OutputDirectory)
$ErrorActionPreference = 'Stop'
$windowsDir = Split-Path -Parent $PSScriptRoot
. (Join-Path $windowsDir 'PortalIcon.ps1')
$project = Split-Path -Parent $windowsDir
if (!$OutputDirectory) { $OutputDirectory = Join-Path (Split-Path -Parent $project) 'setup-output' }
[void][IO.Directory]::CreateDirectory($ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutputDirectory))
$destination = (Resolve-Path -LiteralPath $OutputDirectory).Path
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$output = Join-Path $destination 'Silent-MultiProfile-Setup-1.1.0.exe'
$work = Join-Path $destination ('tmp-' + [guid]::NewGuid().ToString('N').Substring(0,12))
$null = New-Item -Path $work -ItemType Directory
$payload = Join-Path $work 'PortalExe'
$package = Join-Path $work 'Package.msi'
$cabinet = Join-Path $work 'Payload.cab'
$exeName = 'Silent-MultiProfile-Windows.exe'
if ($LauncherPath) {
    Copy-Item -LiteralPath $LauncherPath -Destination $payload
} else {
    $archive = Join-Path $project 'downloads\portal-windows-preview-1.1.0.zip'
    $catalogue = Get-Content -Raw -LiteralPath (Join-Path $project 'downloads\manifest.json') | ConvertFrom-Json
    $preview = @($catalogue.files | Where-Object { $_.file -eq 'portal-windows-preview-1.1.0.zip' })
    if ($preview.Count -ne 1 -or (Get-FileHash -LiteralPath $archive).Hash -ne $preview[0].sha256) { throw 'Unexpected preview archive' }
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zip = [IO.Compression.ZipFile]::OpenRead($archive)
    try { [IO.Compression.ZipFileExtensions]::ExtractToFile($zip.GetEntry($exeName),$payload) }
    finally { $zip.Dispose() }
}
$hash = (Get-FileHash -LiteralPath $payload).Hash
$size = (Get-Item -LiteralPath $payload).Length
if ([Reflection.AssemblyName]::GetAssemblyName($payload).Name -ne 'Silent-MultiProfile-Windows' -or [Diagnostics.FileVersionInfo]::GetVersionInfo($payload).FileVersion -ne '1.1.0.0') { throw 'Expected Silent MultiProfile 1.1.0 launcher' }
if (!$LauncherPath -and $hash -ne $catalogue.launcherSha256) { throw 'Unexpected launcher binary' }
Push-Location -LiteralPath $work
try {
    & "$env:WINDIR\System32\makecab.exe" /D CompressionType=MSZIP PortalExe Payload.cab | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Cabinet creation failed' }
    $null = New-Item -Path 'check' -ItemType Directory
    & "$env:WINDIR\System32\expand.exe" 'Payload.cab' 'check\PortalExe' | Out-Null
    if ($LASTEXITCODE -ne 0 -or (Get-FileHash -LiteralPath 'check\PortalExe').Hash -ne $hash) { throw 'Cabinet verification failed' }
} finally { Pop-Location }
function Invoke-MsiMember($Object,[string]$Name,[object[]]$Arguments,[string]$Method='InvokeMethod') {
    $Object.GetType().InvokeMember($Name,$Method,$null,$Object,$Arguments)
}
function Write-MsiRow([string]$Sql,[object]$Record=$null) {
    $query = $Sql.Replace('@',[char]96)
    $view = Invoke-MsiMember $db OpenView @($query)
    try {
        if ($null -eq $Record) { $null = Invoke-MsiMember $view Execute @() }
        else { $null = Invoke-MsiMember $view Execute @($Record) }
    } catch { throw "Failed MSI statement $query. $($_.Exception.Message)" }
    finally { $null = Invoke-MsiMember $view Close @() }
}
function New-MsiTable([string]$Name,[string]$Columns,[string]$Primary) {
    Write-MsiRow "CREATE TABLE @$Name@ ($Columns PRIMARY KEY $Primary)"
}
function Add-MsiRow([string]$Name,[string]$Columns,[string]$Values) {
    $names = ($Columns.Split(',') | ForEach-Object { '@' + $_ + '@' }) -join ','
    Write-MsiRow "INSERT INTO @$Name@ ($names) VALUES ($Values)"
}
function New-SetupPackage {
    $installer = New-Object -ComObject WindowsInstaller.Installer
    $db = Invoke-MsiMember $installer OpenDatabase @([string]$package,3)
    $summary = Invoke-MsiMember $db SummaryInformation @(15) GetProperty
    $properties = @{ 1=1252; 2='Installation Database'; 3='Silent MultiProfile 1.1.0'; 4='SilentBot'; 7='Intel;1033'; 9=([guid]::NewGuid().ToString('B').ToUpperInvariant()); 14=500; 15=10; 18='Silent MultiProfile Setup' }
    foreach ($property in $properties.GetEnumerator()) {
        $null = Invoke-MsiMember $summary Property @($property.Key,$property.Value) SetProperty
    }
    $null = Invoke-MsiMember $summary Persist @()
    New-MsiTable Property '@Property@ CHAR(72) NOT NULL, @Value@ CHAR(0) NOT NULL LOCALIZABLE' '@Property@'
    $values = @{
        ProductCode='{E46F9576-BD81-4EEE-8564-4348B7E66710}'
        UpgradeCode='{098ACB3E-4716-4031-A89B-862E9ED40E76}'
        ProductName='Silent MultiProfile'
        ProductVersion='1.1.0'
        ProductLanguage='1033'
        Manufacturer='SilentBot'
        ARPNOMODIFY='1'
        ARPNOREPAIR='1'
        ARPURLINFOABOUT='https://multiprofile.silentbot.online/downloads'
        MSIRESTARTMANAGERCONTROL='Disable'
    }
    foreach ($v in $values.GetEnumerator()) { Add-MsiRow Property 'Property,Value' "'$($v.Key)','$($v.Value)'" }
    New-MsiTable Directory '@Directory@ CHAR(72) NOT NULL, @Directory_Parent@ CHAR(72), @DefaultDir@ CHAR(255) NOT NULL LOCALIZABLE' '@Directory@'
    $columns = 'Directory,Directory_Parent,DefaultDir'
    Add-MsiRow Directory 'Directory,DefaultDir' "'TARGETDIR','SourceDir'"
    Add-MsiRow Directory $columns "'LocalAppDataFolder','TARGETDIR','.'"
    Add-MsiRow Directory $columns "'ProgramsDir','LocalAppDataFolder','Programs'"
    Add-MsiRow Directory $columns "'PORTALDIR','ProgramsDir','SILENTMP|Silent MultiProfile'"
    Add-MsiRow Directory $columns "'ProgramMenuFolder','TARGETDIR','.'"
    New-MsiTable Component '@Component@ CHAR(72) NOT NULL, @ComponentId@ CHAR(38), @Directory_@ CHAR(72) NOT NULL, @Attributes@ SHORT NOT NULL, @Condition@ CHAR(255), @KeyPath@ CHAR(72)' '@Component@'
    Add-MsiRow Component 'Component,ComponentId,Directory_,Attributes,KeyPath' "'App','{B304A5C9-5AAD-47D0-82D8-0B8E3AED55BD}','PORTALDIR',4,'Stamp'"
    New-MsiTable Registry '@Registry@ CHAR(72) NOT NULL, @Root@ SHORT NOT NULL, @Key@ CHAR(255) NOT NULL LOCALIZABLE, @Name@ CHAR(255) LOCALIZABLE, @Value@ CHAR(0) LOCALIZABLE, @Component_@ CHAR(72) NOT NULL' '@Registry@'
    Add-MsiRow Registry 'Registry,Root,Key,Name,Value,Component_' "'Stamp',1,'Software\SilentBot\Silent MultiProfile Setup','LauncherHash','$hash','App'"
    # Read the original user location before costing for both repair and uninstall.
    Add-MsiRow Registry 'Registry,Root,Key,Name,Value,Component_' "'Location',1,'Software\SilentBot\Silent MultiProfile Setup','InstallDirectory','[PORTALDIR]','App'"
    # AppSearch queries Signature even for registry-only lookups (MSI error 2228 if absent).
    # Leave it empty: a matching signature would turn a raw registry lookup into a file search.
    New-MsiTable Signature '@Signature@ CHAR(72) NOT NULL, @FileName@ CHAR(255) NOT NULL, @MinVersion@ CHAR(20), @MaxVersion@ CHAR(20), @MinSize@ LONG, @MaxSize@ LONG, @MinDate@ LONG, @MaxDate@ LONG, @Languages@ CHAR(255)' '@Signature@'
    New-MsiTable RegLocator '@Signature_@ CHAR(72) NOT NULL, @Root@ SHORT NOT NULL, @Key@ CHAR(255) NOT NULL, @Name@ CHAR(255), @Type@ SHORT' '@Signature_@'
    Add-MsiRow RegLocator 'Signature_,Root,Key,Name,Type' "'SavedPortalDir',1,'Software\SilentBot\Silent MultiProfile Setup','InstallDirectory',2"
    New-MsiTable AppSearch '@Property@ CHAR(72) NOT NULL, @Signature_@ CHAR(72) NOT NULL' '@Property@,@Signature_@'
    Add-MsiRow AppSearch 'Property,Signature_' "'PORTALDIR','SavedPortalDir'"
    New-MsiTable Feature '@Feature@ CHAR(38) NOT NULL, @Feature_Parent@ CHAR(38), @Title@ CHAR(64) LOCALIZABLE, @Description@ CHAR(255) LOCALIZABLE, @Display@ SHORT, @Level@ SHORT NOT NULL, @Directory_@ CHAR(72), @Attributes@ SHORT NOT NULL' '@Feature@'
    Add-MsiRow Feature 'Feature,Title,Display,Level,Attributes' "'Main','Silent MultiProfile',1,1,0"
    New-MsiTable FeatureComponents '@Feature_@ CHAR(38) NOT NULL, @Component_@ CHAR(72) NOT NULL' '@Feature_@,@Component_@'
    Add-MsiRow FeatureComponents 'Feature_,Component_' "'Main','App'"
    New-MsiTable File '@File@ CHAR(72) NOT NULL, @Component_@ CHAR(72) NOT NULL, @FileName@ CHAR(255) NOT NULL LOCALIZABLE, @FileSize@ LONG NOT NULL, @Version@ CHAR(72), @Language@ CHAR(20), @Attributes@ SHORT, @Sequence@ SHORT NOT NULL' '@File@'
    Add-MsiRow File 'File,Component_,FileName,FileSize,Version,Attributes,Sequence' "'PortalExe','App','SILENTMP.EXE|$exeName',$size,'1.1.0.0',512,1"
    New-MsiTable Media '@DiskId@ SHORT NOT NULL, @LastSequence@ LONG NOT NULL, @DiskPrompt@ CHAR(64) LOCALIZABLE, @Cabinet@ CHAR(255), @VolumeLabel@ CHAR(32), @Source@ CHAR(72)' '@DiskId@'
    Add-MsiRow Media 'DiskId,LastSequence,Cabinet' "1,1,'#Payload.cab'"
    New-MsiTable Shortcut '@Shortcut@ CHAR(72) NOT NULL, @Directory_@ CHAR(72) NOT NULL, @Name@ CHAR(128) NOT NULL LOCALIZABLE, @Component_@ CHAR(72) NOT NULL, @Target@ CHAR(72) NOT NULL, @Arguments@ CHAR(255), @Description@ CHAR(255) LOCALIZABLE, @Hotkey@ SHORT, @Icon_@ CHAR(72), @IconIndex@ SHORT, @ShowCmd@ SHORT, @WkDir@ CHAR(72)' '@Shortcut@'
    Add-MsiRow Shortcut 'Shortcut,Directory_,Name,Component_,Target,WkDir' "'Start','ProgramMenuFolder','SILENTMP|Silent MultiProfile','App','[#PortalExe]','PORTALDIR'"
    New-MsiTable InstallExecuteSequence '@Action@ CHAR(72) NOT NULL, @Condition@ CHAR(255), @Sequence@ SHORT' '@Action@'
    $sequence = 0
    foreach ($action in ('AppSearch CostInitialize FileCost CostFinalize InstallValidate InstallInitialize ProcessComponents UnpublishFeatures RemoveShortcuts RemoveRegistryValues RemoveFiles InstallFiles CreateShortcuts WriteRegistryValues RegisterUser RegisterProduct PublishFeatures PublishProduct InstallFinalize'.Split(' '))) {
        $sequence += 100
        Add-MsiRow InstallExecuteSequence 'Action,Sequence' "'$action',$sequence"
    }
    $record = Invoke-MsiMember $installer CreateRecord @(1)
    $null = Invoke-MsiMember $record SetStream @(1,[string]$cabinet)
    Write-MsiRow "INSERT INTO @_Streams@ (@Name@,@Data@) VALUES ('Payload.cab',?)" $record
    $null = Invoke-MsiMember $db Commit @()
}
New-SetupPackage
[GC]::Collect()
[GC]::WaitForPendingFinalizers()

# Ask the Windows Installer engine to resolve the package before embedding it.
# No InstallInitialize, ExecuteAction or file/registry writes run in this preflight.
function Test-SetupResolution {
    $installer = New-Object -ComObject WindowsInstaller.Installer
    $null = Invoke-MsiMember $installer UILevel @(2) SetProperty
    $session = Invoke-MsiMember $installer OpenPackage @([string]$package,1)
    try {
        $null = Invoke-MsiMember $session Property @('PORTALDIR',"$work\Resolution Check") SetProperty
        foreach ($action in 'AppSearch','CostInitialize','FileCost','CostFinalize') {
            $status = Invoke-MsiMember $session DoAction @($action)
            if ($status -ne 1) { throw "Windows Installer preflight failed at $action (result $status)." }
        }
    } finally {
        [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($session)
        [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($installer)
    }
    Write-Output 'PASS Windows Installer AppSearch and directory costing'
}
Test-SetupResolution
$packageHash = (Get-FileHash -LiteralPath $package).Hash
$constants = Join-Path $work 'Release.cs'
[IO.File]::WriteAllText($constants,('internal static class Release { internal const string LauncherHash = "' + $hash + '", PackageHash = "' + $packageHash + '"; }'))
$source = Join-Path $PSScriptRoot 'Setup.cs'
$built = Join-Path $work 'Setup.exe'
$portalIcon = Join-Path $work 'portal.ico'
New-PortalIcon $portalIcon
& $compiler /nologo /target:winexe /platform:anycpu /optimize+ /warnaserror+ "/win32icon:$portalIcon" "/out:$built" "/resource:$package,Package.msi" /reference:System.Drawing.dll /reference:System.Windows.Forms.dll /reference:Microsoft.CSharp.dll $source $constants
if ($LASTEXITCODE -ne 0) { throw "Compiler failed $LASTEXITCODE" }
Assert-PortalIcon $built
$probe = Start-Process -FilePath $built -ArgumentList '--self-test' -WindowStyle Hidden -Wait -PassThru
if ($probe.ExitCode -ne 0) { throw 'Embedded installer package check failed' }
Copy-Item -LiteralPath $built -Destination $output -Force
foreach ($file in @($payload,$package,$cabinet,$constants,$built,$portalIcon,(Join-Path $work 'check\PortalExe'))) {
    Remove-Item -LiteralPath $file
}
[IO.Directory]::Delete((Join-Path $work 'check'),$false)
[IO.Directory]::Delete($work,$false)
Write-Output "PASS installer cabinet and embedded package. Launcher SHA-256 $hash"
Get-FileHash -LiteralPath $output
Get-AuthenticodeSignature -LiteralPath $output | Select-Object Status
