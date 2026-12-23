# Disposable hosted Windows runner only. No credentials, account changes or remote browser actions.
[CmdletBinding()]
param([Parameter(Mandatory=$true)][string]$Installer, [string]$PreviousInstaller, [string]$ExpectedLauncherHash, [string]$ExpectedPreviousInstallerHash = '3f8ca1fd751c23b10a20ab3475877f7906f3c3ee9fa698b942b7055c3e1eb5f9')
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:RUNNER_OS -ne 'Windows') {
    throw 'This integration check requires a clean GitHub-hosted Windows runner.'
}
$Installer = (Resolve-Path -LiteralPath $Installer).Path
$folder = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'Programs\Silent MultiProfile'
$application = Join-Path $folder 'Silent-MultiProfile-Windows.exe'
$link = Join-Path ([Environment]::GetFolderPath('Programs')) 'Silent MultiProfile.lnk'
$key = 'HKCU:\Software\SilentBot\Silent MultiProfile Setup'
$product = '{E46F9576-BD81-4EEE-8564-4348B7E66710}'
if ((Test-Path -LiteralPath $folder) -or (Test-Path -LiteralPath $link) -or (Test-Path -LiteralPath $key)) {
    throw 'The runner must not have a previous installation.'
}
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
# The hosted desktop may expose the native WinForms buttons without an Invoke provider.
# Limit this test to a child control of the setup window launched by this job.
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class InstallerButton {
    [DllImport("user32.dll")] public static extern bool IsChild(IntPtr parent, IntPtr child);
    private delegate bool EnumCallback(IntPtr h, IntPtr data);
    [DllImport("user32.dll")] private static extern bool EnumChildWindows(IntPtr parent, EnumCallback visit, IntPtr data);
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr h, out uint process);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] private static extern int GetClassName(IntPtr h, System.Text.StringBuilder name, int size);
    [DllImport("user32.dll", EntryPoint="SendMessageW",CharSet=CharSet.Unicode,ExactSpelling=true)] private static extern IntPtr SetText(IntPtr h, uint msg, IntPtr w, string l);
    [DllImport("user32.dll", EntryPoint="SendMessageW",CharSet=CharSet.Unicode,ExactSpelling=true)] private static extern IntPtr GetText(IntPtr h, uint msg, IntPtr w, System.Text.StringBuilder l);
    private static string Read(IntPtr child) {
        var text = new System.Text.StringBuilder(512);
        GetText(child, 0x000D, new IntPtr(text.Capacity), text);
        return text.ToString();
    }
    // Native WinForms text input can surface as a Document rather than an Edit
    // on a hosted desktop. Use the real control and verify the text it retained.
    public static string SetFolder(IntPtr parent, uint process, string expected, string path) {
        IntPtr child = IntPtr.Zero;
        int count = 0;
        EnumChildWindows(parent, delegate(IntPtr h, IntPtr data) {
            uint owner;
            GetWindowThreadProcessId(h, out owner);
            if (owner != process || !IsChild(parent,h)) return true;
            var name = new System.Text.StringBuilder(256);
            GetClassName(h, name, name.Capacity);
            string cls = name.ToString();
            if (cls.Equals("Edit", StringComparison.OrdinalIgnoreCase) ||
                cls.StartsWith("WindowsForms10.EDIT.",StringComparison.OrdinalIgnoreCase)) {
                child = h;
                count++;
            }
            return true;
        }, IntPtr.Zero);
        if (count != 1) return "native edit count " + count;
        if (Read(child) == path) return "verified";
        if (!String.Equals(Read(child),expected,StringComparison.OrdinalIgnoreCase)) return "unexpected default parent";
        SetText(child,0x000C,IntPtr.Zero,path);
        return Read(child) == path ? "verified" : "folder readback mismatch";
    }
    [DllImport("user32.dll", EntryPoint="PostMessageW")] private static extern bool PostMessage(IntPtr h, uint msg, IntPtr w, IntPtr l);
    public static bool Activate(IntPtr parent, IntPtr child) {
        return child != IntPtr.Zero && IsChild(parent,child) && PostMessage(child, 0x00F5, IntPtr.Zero, IntPtr.Zero);
    }
}
'@
function Invoke-SetupButton([Diagnostics.Process]$Process, [string]$Caption) {
    $deadline = [DateTime]::UtcNow.AddSeconds(35)
    $condition = [System.Windows.Automation.PropertyCondition]::new(
        [System.Windows.Automation.AutomationElement]::NameProperty, $Caption)
    while ([DateTime]::UtcNow -lt $deadline) {
        $Process.Refresh()
        if ($Process.HasExited) { throw "Setup returned $($Process.ExitCode) before $Caption." }
        if ($Process.MainWindowHandle -ne [IntPtr]::Zero) {
            $root = [System.Windows.Automation.AutomationElement]::FromHandle($Process.MainWindowHandle)
            $matchesByName = $root.FindAll([System.Windows.Automation.TreeScope]::Descendants,$condition)
            foreach ($element in $matchesByName) {
                if ($element.Current.ProcessId -ne $Process.Id -or !$element.Current.IsEnabled) { continue }
                $child = [IntPtr]($element.Current.NativeWindowHandle)
                if ([InstallerButton]::Activate($Process.MainWindowHandle, $child)) {
                    Write-Output ("Pressed " + $Caption)
                    return
                }
                $action = $null
                if ($element.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern,[ref]$action)) {
                    $action.Invoke()
                    return
                }
            }
        }
        Start-Sleep -Milliseconds 300
    }
    $Process.Refresh()
    Write-Output ('Setup window handle ' + $Process.MainWindowHandle + ' title ' + $Process.MainWindowTitle)
    if ($Process.MainWindowHandle -ne [IntPtr]::Zero) {
        $root = [System.Windows.Automation.AutomationElement]::FromHandle($Process.MainWindowHandle)
        $elements = $root.FindAll([System.Windows.Automation.TreeScope]::Descendants, [System.Windows.Automation.Condition]::TrueCondition)
        $elements | ForEach-Object { Write-Output ($_.Current.Name) }
    }
    throw "Timed out waiting for Setup button $Caption."
}
function Set-SetupParentFolder([Diagnostics.Process]$Process, [string]$ParentFolder) {
    $expected = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'Programs'
    $result = 'no installer window'
    $deadline = [DateTime]::UtcNow.AddSeconds(25)
    while ([DateTime]::UtcNow -lt $deadline) {
        $Process.Refresh()
        if ($Process.HasExited) { throw 'Setup did not offer a destination.' }
        if ($Process.MainWindowHandle -ne [IntPtr]::Zero) {
            $result = [InstallerButton]::SetFolder($Process.MainWindowHandle,$Process.Id,$expected,$ParentFolder)
            if ($result -eq 'verified') {
                Write-Output 'PASS selected custom parent and confirmed installer text'
                return
            }
        }
        Start-Sleep -Milliseconds 250
    }
    throw "Unable to select a custom installation folder ($result)."
}
function Invoke-SetupCycle([string]$Action, [string]$Finish, [int]$Expected = 0, [string]$ParentFolder = '') {
    # The setup dialog is the UI under test on this disposable hosted desktop.
    $process = Start-Process -FilePath $Installer -PassThru -WindowStyle Normal
    if ($ParentFolder) { Set-SetupParentFolder $process $ParentFolder }
    Invoke-SetupButton $process $Action
    if ($Finish) { Invoke-SetupButton $process $Finish }
    if (!$process.WaitForExit(20000) -or $process.ExitCode -ne $Expected) { throw "Unexpected installer result after $Action" }
}
function Assert-Installation {
    if (!(Test-Path -LiteralPath $application -PathType Leaf) -or !(Test-Path -LiteralPath $link -PathType Leaf)) {
        throw 'Missing executable or Start menu shortcut.'
    }
    if ((Get-FileHash -LiteralPath $application).Hash -ne (Get-ItemProperty -LiteralPath $key).LauncherHash) { throw 'Launcher checksum mismatch' }
    $shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut($link)
    if ($shortcut.TargetPath -ne $application -or $shortcut.Arguments) { throw 'Wrong shortcut target' }
}
Invoke-SetupCycle 'Cancel' '' 1602
if ((Test-Path -LiteralPath $folder) -or (Test-Path -LiteralPath $key)) { throw 'Cancellation left an installation.' }
Write-Output 'PASS setup cancellation'
$candidate = $Installer
if ($PreviousInstaller) {
    $Installer = (Resolve-Path -LiteralPath $PreviousInstaller).Path
    if ($ExpectedPreviousInstallerHash -notmatch '^[A-Fa-f0-9]{64} { throw 'Wrong baseline installer' }
    Invoke-SetupCycle 'Install' 'Done'
    Assert-Installation
    $previousHash = (Get-FileHash -LiteralPath $application).Hash
    $Installer = $candidate
    Invoke-SetupCycle 'Repair or update' 'Open app'
    if ((Get-FileHash -LiteralPath $application).Hash -eq $previousHash) { throw 'Upgrade left the previous executable in place' }
    Write-Output 'PASS upgrade from the earlier 1.1.0 setup'
} else {
    Invoke-SetupCycle 'Install' 'Open app'
}
if ($ExpectedLauncherHash -and (Get-FileHash -LiteralPath $application).Hash -ne $ExpectedLauncherHash) { throw 'Installed payload differs from the portable app' }
Assert-Installation
$launcher = $null
for ($i=0;$i -lt 35;$i++) {
    $launcher = Get-Process -Name 'Silent-MultiProfile-Windows' -ErrorAction SilentlyContinue |
        Where-Object { $_.Path -eq $application -and $_.MainWindowTitle -like 'Silent MultiProfile*' } | Select-Object -First 1
    if ($launcher) { break }
    Start-Sleep -Milliseconds 500
}
if (!$launcher) { throw 'No installed application window appeared.' }
$deadline = [DateTime]::UtcNow.AddSeconds(30)
while (!$launcher.HasExited -and [DateTime]::UtcNow -lt $deadline) {
    $launcher.Refresh()
    if (!$launcher.HasExited) { [void]$launcher.CloseMainWindow() }
    if ($launcher.WaitForExit(1000)) { break }
}
if (!$launcher.HasExited) { throw 'Application did not close normally.' }
Write-Output 'PASS install, shortcut, first launch and clean exit'
$probe = Start-Process -FilePath $application -ArgumentList '--self-test' -Wait -PassThru -WindowStyle Hidden
if ($probe.ExitCode -ne 0) { throw 'Installed launcher failed offline checks' }
$keep = Join-Path $folder 'independent-file.txt'
Set-Content -LiteralPath $keep -Value 'preserve'
Invoke-SetupCycle 'Repair or update' 'Done'
Assert-Installation
Write-Output 'PASS repair and installed application tests'
$uninstall = Start-Process -FilePath "$env:WINDIR\System32\msiexec.exe" -ArgumentList @('/x',$product,'/qn','/norestart') -WindowStyle Hidden -PassThru -Wait
if ($uninstall.ExitCode -ne 0 -or (Test-Path -LiteralPath $application) -or (Test-Path -LiteralPath $link) -or (Test-Path -LiteralPath $key)) { throw "Uninstall error $($uninstall.ExitCode)" }
if ((Get-Content -LiteralPath $keep) -ne 'preserve') { throw 'User file lost during repair or uninstall' }
Write-Output 'PASS uninstall preserved unrelated data'
if (!$PreviousInstaller) {
    $defaultFile = $keep
    $parent = Join-Path $env:RUNNER_TEMP ('Installer Test ' + [Guid]::NewGuid().ToString('N'))
    $folder = Join-Path $parent 'Silent MultiProfile'
    $application = Join-Path $folder 'Silent-MultiProfile-Windows.exe'
    Invoke-SetupCycle 'Install' 'Done' 0 $parent
    Assert-Installation
    if ((Get-ItemProperty -LiteralPath $key).InstallDirectory.TrimEnd('\') -ne $folder) { throw 'Incorrect saved folder.' }
    $keep = Join-Path $folder 'independent-file.txt'
    Set-Content -LiteralPath $keep -Value 'custom'
    Invoke-SetupCycle 'Repair or update' 'Done'
    Assert-Installation
    $uninstall = Start-Process -FilePath "$env:WINDIR\System32\msiexec.exe" -ArgumentList @('/x',$product,'/qn','/norestart') -WindowStyle Hidden -PassThru -Wait
    if ($uninstall.ExitCode -ne 0 -or (Test-Path -LiteralPath $application) -or (Test-Path -LiteralPath $link) -or (Test-Path -LiteralPath $key)) { throw "Custom folder uninstall error $($uninstall.ExitCode)" }
    if ((Get-Content -LiteralPath $keep) -ne 'custom' -or (Get-Content -LiteralPath $defaultFile) -ne 'preserve') { throw 'Unexpected loss of unrelated files' }
    Write-Output 'PASS custom path with spaces, persistent location, shortcut, repair, uninstall and unrelated files'
}
 -or (Get-FileHash -LiteralPath $Installer).Hash -ne $ExpectedPreviousInstallerHash) { throw 'Wrong baseline installer' }
    Invoke-SetupCycle 'Install' 'Done'
    Assert-Installation
    $previousHash = (Get-FileHash -LiteralPath $application).Hash
    $Installer = $candidate
    Invoke-SetupCycle 'Repair or update' 'Open app'
    if ((Get-FileHash -LiteralPath $application).Hash -eq $previousHash) { throw 'Upgrade left the previous executable in place' }
    Write-Output 'PASS upgrade from the earlier 1.1.0 setup'
} else {
    Invoke-SetupCycle 'Install' 'Open app'
}
if ($ExpectedLauncherHash -and (Get-FileHash -LiteralPath $application).Hash -ne $ExpectedLauncherHash) { throw 'Installed payload differs from the portable app' }
Assert-Installation
$launcher = $null
for ($i=0;$i -lt 35;$i++) {
    $launcher = Get-Process -Name 'Silent-MultiProfile-Windows' -ErrorAction SilentlyContinue |
        Where-Object { $_.Path -eq $application -and $_.MainWindowTitle -like 'Silent MultiProfile*' } | Select-Object -First 1
    if ($launcher) { break }
    Start-Sleep -Milliseconds 500
}
if (!$launcher) { throw 'No installed application window appeared.' }
$deadline = [DateTime]::UtcNow.AddSeconds(30)
while (!$launcher.HasExited -and [DateTime]::UtcNow -lt $deadline) {
    $launcher.Refresh()
    if (!$launcher.HasExited) { [void]$launcher.CloseMainWindow() }
    if ($launcher.WaitForExit(1000)) { break }
}
if (!$launcher.HasExited) { throw 'Application did not close normally.' }
Write-Output 'PASS install, shortcut, first launch and clean exit'
$probe = Start-Process -FilePath $application -ArgumentList '--self-test' -Wait -PassThru -WindowStyle Hidden
if ($probe.ExitCode -ne 0) { throw 'Installed launcher failed offline checks' }
$keep = Join-Path $folder 'independent-file.txt'
Set-Content -LiteralPath $keep -Value 'preserve'
Invoke-SetupCycle 'Repair or update' 'Done'
Assert-Installation
Write-Output 'PASS repair and installed application tests'
$uninstall = Start-Process -FilePath "$env:WINDIR\System32\msiexec.exe" -ArgumentList @('/x',$product,'/qn','/norestart') -WindowStyle Hidden -PassThru -Wait
if ($uninstall.ExitCode -ne 0 -or (Test-Path -LiteralPath $application) -or (Test-Path -LiteralPath $link) -or (Test-Path -LiteralPath $key)) { throw "Uninstall error $($uninstall.ExitCode)" }
if ((Get-Content -LiteralPath $keep) -ne 'preserve') { throw 'User file lost during repair or uninstall' }
Write-Output 'PASS uninstall preserved unrelated data'
if (!$PreviousInstaller) {
    $defaultFile = $keep
    $parent = Join-Path $env:RUNNER_TEMP ('Installer Test ' + [Guid]::NewGuid().ToString('N'))
    $folder = Join-Path $parent 'Silent MultiProfile'
    $application = Join-Path $folder 'Silent-MultiProfile-Windows.exe'
    Invoke-SetupCycle 'Install' 'Done' 0 $parent
    Assert-Installation
    if ((Get-ItemProperty -LiteralPath $key).InstallDirectory.TrimEnd('\') -ne $folder) { throw 'Incorrect saved folder.' }
    $keep = Join-Path $folder 'independent-file.txt'
    Set-Content -LiteralPath $keep -Value 'custom'
    Invoke-SetupCycle 'Repair or update' 'Done'
    Assert-Installation
    $uninstall = Start-Process -FilePath "$env:WINDIR\System32\msiexec.exe" -ArgumentList @('/x',$product,'/qn','/norestart') -WindowStyle Hidden -PassThru -Wait
    if ($uninstall.ExitCode -ne 0 -or (Test-Path -LiteralPath $application) -or (Test-Path -LiteralPath $link) -or (Test-Path -LiteralPath $key)) { throw "Custom folder uninstall error $($uninstall.ExitCode)" }
    if ((Get-Content -LiteralPath $keep) -ne 'custom' -or (Get-Content -LiteralPath $defaultFile) -ne 'preserve') { throw 'Unexpected loss of unrelated files' }
    Write-Output 'PASS custom path with spaces, persistent location, shortcut, repair, uninstall and unrelated files'
}
