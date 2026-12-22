using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using Microsoft.Win32;

// Only a local, explicit UI action can ask WinGet to install or upgrade.
// Neither portal records nor command-line strings supply programs, URLs or switches.
internal static class BrowserPackages
{
    private const string Family = "Microsoft.DesktopAppInstaller_8wekyb3d8bbwe";
    private const string SourceId = "Microsoft.Winget.Source_8wekyb3d8bbwe";
    private const string SourceUrl = "https://cdn.winget.microsoft.com/cache";
    private const string SourceQuery = "source export winget --disable-interactivity";
    private const uint NoMatch = 0x8A150014, NoUpdate = 0x8A15002B;
    private static int busy;

    internal sealed class Result
    {
        internal readonly bool Success, Unavailable;
        internal readonly string Message;
        internal Result(string message, bool success = false, bool unavailable = false)
        { Message = message; Success = success; Unavailable = unavailable; }
    }

    internal static string PackageId(string name)
    {
        switch (name)
        {
            case "Chrome": return "Google.Chrome";
            case "Edge": return "Microsoft.Edge";
            case "Firefox": return "Mozilla.Firefox";
            case "Brave": return "Brave.Brave";
            case "Opera": return "Opera.Opera";
            case "WebView2": return "Microsoft.EdgeWebView2Runtime";
            default: return null;
        }
    }

    private static string Arguments(string name, string action)
    {
        string id = PackageId(name);
        if (id == null) throw new ArgumentException();
        string pick = " --id " + id + " --exact --source winget";
        switch (action)
        {
            case "Check": return "show" + pick + " --disable-interactivity";
            case "Installed": return "list" + pick + " --disable-interactivity";
            case "Available": return "list" + pick + " --upgrade-available --disable-interactivity";
            case "Install": return "install" + pick + " --interactive --no-upgrade";
            case "Update": return "upgrade" + pick + " --interactive";
            default: throw new ArgumentException();
        }
    }

    // Resolve the package registered for this user. Do not search PATH or execute
    // a per-user WindowsApps alias, an extracted tool or a package manager shim.
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
    private static extern int GetPackagesByPackageFamily(string family, ref uint count,
        IntPtr names, ref uint characters, IntPtr buffer);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
    private static extern int GetPackagePathByFullName(string name, ref uint length, StringBuilder path);

    private static string FindWinGet()
    {
        const int More = 122;
        uint count = 0, chars = 0;
        if (GetPackagesByPackageFamily(Family, ref count, IntPtr.Zero, ref chars, IntPtr.Zero) != More ||
            count == 0 || count > 32 || chars == 0 || chars > 32768) return null;
        IntPtr names = IntPtr.Zero, data = IntPtr.Zero;
        try
        {
            names = Marshal.AllocHGlobal((int)count * IntPtr.Size);
            data = Marshal.AllocHGlobal((int)chars * 2);
            if (GetPackagesByPackageFamily(Family, ref count, names, ref chars, data) != 0) return null;
            for (int i = 0; i < count; i++)
            {
                string full = Marshal.PtrToStringUni(Marshal.ReadIntPtr(names, i * IntPtr.Size));
                if (String.IsNullOrEmpty(full) || !full.StartsWith("Microsoft.DesktopAppInstaller_", StringComparison.OrdinalIgnoreCase)
                    || !full.EndsWith("__8wekyb3d8bbwe", StringComparison.OrdinalIgnoreCase)) continue;
                uint length = 0;
                if (GetPackagePathByFullName(full, ref length, null) != More || length == 0 || length > 32768) continue;
                var location = new StringBuilder((int)length);
                if (GetPackagePathByFullName(full, ref length, location) != 0) continue;
                string root = location.ToString();
                if (!String.Equals(Path.GetFileName(root), full, StringComparison.OrdinalIgnoreCase) ||
                    !String.Equals(Path.GetFileName(Path.GetDirectoryName(root)), "WindowsApps", StringComparison.OrdinalIgnoreCase)) continue;
                string file = Path.Combine(root, "winget.exe");
                if (File.Exists(file)) return file;
            }
            return null;
        }
        finally
        {
            if (data != IntPtr.Zero) Marshal.FreeHGlobal(data);
            if (names != IntPtr.Zero) Marshal.FreeHGlobal(names);
        }
    }

    // Validate the source registration, not just a user-configurable source name.
    private static bool OfficialSource(string output)
    {
        int first = output.IndexOf('{'), last = output.LastIndexOf('}');
        if (first < 0 || last <= first || output.Length > 32768) return false;
        var json = new JavaScriptSerializer { MaxJsonLength = 32768, RecursionLimit = 5 };
        var fields = json.DeserializeObject(output.Substring(first, last - first + 1)) as Dictionary<string, object>;
        if (fields == null) return false;
        object value;
        return fields.TryGetValue("Name", out value) && "winget".Equals(value) &&
            fields.TryGetValue("Arg", out value) && SourceUrl.Equals(value) &&
            fields.TryGetValue("Type", out value) && "Microsoft.PreIndexed.Package".Equals(value) &&
            fields.TryGetValue("Identifier", out value) && SourceId.Equals(value) &&
            fields.TryGetValue("Data", out value) && SourceId.Equals(value);
    }

    private static uint Invoke(string file, string args, bool interactive, out string output)
    {
        var start = new ProcessStartInfo(file, args) {
            UseShellExecute = false, WorkingDirectory = Environment.SystemDirectory,
            RedirectStandardOutput = !interactive, RedirectStandardError = !interactive,
            RedirectStandardInput = !interactive, CreateNoWindow = !interactive
        };
        // Installation runs visibly and waits for the user's own decisions.
        // No agreement, security override, force, elevation or restart flags.
        var text = new StringBuilder();
        using (var process = new Process { StartInfo = start })
        {
            if (!interactive)
            {
                process.OutputDataReceived += delegate(object sender, DataReceivedEventArgs line) {
                    if (line.Data != null && text.Length + line.Data.Length < 32768) text.AppendLine(line.Data);
                };
                process.ErrorDataReceived += delegate { };
            }
            if (!process.Start()) throw new InvalidOperationException();
            if (!interactive)
            {
                process.StandardInput.Close();
                process.BeginOutputReadLine();
                process.BeginErrorReadLine();
                if (!process.WaitForExit(45000))
                {
                    if (!process.HasExited) process.Kill(); // Only our own read-only query.
                    throw new TimeoutException();
                }
            }
            process.WaitForExit();
            output = text.ToString();
            return unchecked((uint)process.ExitCode);
        }
    }

    private static Result Failure(uint code)
    {
        switch (code)
        {
            case NoMatch: return new Result("No matching WinGet package. Use the publisher's setup or update help.");
            case NoUpdate: case 0x8A15004F: return new Result("WinGet found no applicable update. Check the browser's update page.", true);
            case 0x8A150041: case 0x8A150046: return new Result("WinGet requires your agreement. Review the terms in WinGet or use the publisher's page.");
            case 0x8A150061: case 0x8A15010D: return new Result("WinGet reports an existing installation. Rescan browsers before updating.");
            case 0x8A150101: case 0x8A150111: return new Result("Close the browser and try again.");
            case 0x8A150102: return new Result("Another installation is running. Wait until it finishes.");
            case 0x8A150109: case 0x8A15010A: return new Result("Windows needs a restart. Save your work, restart and rescan.");
            case 0x8A15010C: case 0x800704C7: return new Result("Installation canceled. Rescan browsers to check the current version.");
            case 0x8A15010F: return new Result("Installation blocked by policy. Contact your administrator.");
            default: return new Result("WinGet returned 0x" + code.ToString("X8") + ". Check App Installer or use the publisher's page.");
        }
    }

    // The Evergreen runtime is a settings dependency, never a launchable browser.
    // Use only the registered numeric version in a fixed Microsoft application path.
    internal static string WebView2Version()
    {
        const string client = @"SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}";
        foreach (RegistryHive hive in new[] { RegistryHive.LocalMachine, RegistryHive.CurrentUser })
        {
            try
            {
                using (var root = RegistryKey.OpenBaseKey(hive, RegistryView.Registry32))
                using (var key = root.OpenSubKey(client, false))
                {
                    Version version;
                    if (key == null || !Version.TryParse(key.GetValue("pv", null, RegistryValueOptions.DoNotExpandEnvironmentNames) as string, out version)
                        || version.Major <= 0 || version.Revision < 0) continue;
                    string parent = Environment.GetFolderPath(hive == RegistryHive.CurrentUser ?
                        Environment.SpecialFolder.LocalApplicationData : Environment.Is64BitOperatingSystem ?
                        Environment.SpecialFolder.ProgramFilesX86 : Environment.SpecialFolder.ProgramFiles);
                    if (String.IsNullOrEmpty(parent)) continue;
                    string file = Path.Combine(parent, @"Microsoft\EdgeWebView\Application", version.ToString(), "msedgewebview2.exe");
                    Browser.ValidatePath(file);
                    using (var locked = File.Open(file, FileMode.Open, FileAccess.Read, FileShare.Read))
                    {
                        if (!Browser.TrustedPublisher(file, locked, "Microsoft Corporation")) continue;
                        var info = FileVersionInfo.GetVersionInfo(file);
                        if (String.Equals(info.OriginalFilename, "msedgewebview2.exe", StringComparison.OrdinalIgnoreCase) &&
                            version.Equals(new Version(info.FileMajorPart, info.FileMinorPart, info.FileBuildPart, info.FilePrivatePart)))
                            return version.ToString();
                    }
                }
            }
            catch (Exception) { /* Missing or unreadable installation. Check the other scope. */ }
        }
        return null;
    }

    private static string InstalledVersion(string name)
    {
        if (name == "WebView2") return WebView2Version();
        Browser installed = Browser.Detect().Find(b => b.Name == name);
        return installed == null ? null : installed.Version;
    }

    private static Result Execute(string name, string action)
    {
        string before = InstalledVersion(name);
        string status = before == null ? name + " not verified on this PC. " : name + " " + before + " installed. ";
        if (action == "Install" && before != null) return new Result(status + "Use Update to check for a newer version.");
        if (action == "Update" && before == null) return new Result(status + "Install it first or use the publisher's page.");
        string file = FindWinGet();
        if (file == null) return new Result(status + "WinGet unavailable. Update Microsoft App Installer or use the publisher's page.", false, true);
        Browser.ValidatePath(file);
        using (var locked = File.Open(file, FileMode.Open, FileAccess.Read, FileShare.Read))
        {
            if (!Browser.TrustedPublisher(file, locked, "Microsoft Corporation"))
                return new Result(status + "WinGet signature not verified. Use the publisher's page.", false, true);
            string output;
            uint code = Invoke(file, SourceQuery, false, out output);
            if (code != 0) return Failure(code);
            if (!OfficialSource(output)) return new Result(status + "Microsoft WinGet source not verified. Use the publisher's page.", false, true);
            if (action == "Check")
            {
                code = Invoke(file, Arguments(name, "Check"), false, out output);
                if (code != 0) return Failure(code);
                if (before == null) return new Result(status + "Listed in WinGet. Choose Install to start setup.", true);
                code = Invoke(file, Arguments(name, "Installed"), false, out output);
                if (code == NoMatch) return new Result(status + "WinGet cannot match this installation. Use Update help.", true);
                if (code != 0) return Failure(code);
                code = Invoke(file, Arguments(name, "Available"), false, out output);
                if (code != 0 && code != NoMatch && code != NoUpdate) return Failure(code);
                bool update = code == 0 && output.IndexOf(PackageId(name), StringComparison.OrdinalIgnoreCase) >= 0;
                return new Result(status + (update ? "WinGet lists an update." : "No update listed by WinGet. Check Update help for vendor updates."), true);
            }
            code = Invoke(file, Arguments(name, action), true, out output);
            if (code != 0) return Failure(code);
        }
        string after = InstalledVersion(name);
        if (after == null) return new Result("WinGet finished. Finish setup and check " + name + " again.");
        if (before == after) return new Result("Version unchanged. Close active windows and check again.");
        return new Result(name + " " + after + " verified. " + (name == "WebView2" ?
            "Reopen the application to use the runtime." : "Choose it in the installed browser list."), true);
    }

    internal static Task<Result> Run(string name, string action)
    {
        if (PackageId(name) == null) return Task.FromResult(new Result("Manual setup only. Use Publisher help.", false, true));
        if (action != "Check" && action != "Install" && action != "Update") return Task.FromResult(new Result("Unknown package action."));
        if (Interlocked.CompareExchange(ref busy, 1, 0) != 0) return Task.FromResult(new Result("A browser package operation is already running."));
        return Task.Run<Result>(delegate {
            try { return Execute(name, action); }
            catch (TimeoutException) { return new Result("WinGet check timed out. Check the connection and retry."); }
            catch (System.ComponentModel.Win32Exception e)
            {
                return new Result(e.NativeErrorCode == 5 ?
                    "Windows denied access to WinGet. Check your device policy or use the publisher's page." :
                    "WinGet could not start (Windows error " + e.NativeErrorCode + "). Check Microsoft App Installer.", false, true);
            }
            catch (Exception) { return new Result("WinGet could not be verified or started. Check Microsoft App Installer or use the publisher's page.", false, true); }
            finally { Interlocked.Exchange(ref busy, 0); }
        });
    }

    internal static bool SelfTest()
    {
        int supported = 0;
        foreach (Browser.Guide guide in Browser.Guides)
        {
            string id = PackageId(guide.Name);
            if ((id != null) != guide.CanLaunch) return false;
            if (id == null) continue;
            supported++;
            string pick = " --id " + id + " --exact --source winget";
            if (Arguments(guide.Name, "Check") != "show" + pick + " --disable-interactivity" ||
                Arguments(guide.Name, "Install") != "install" + pick + " --interactive --no-upgrade" ||
                Arguments(guide.Name, "Update") != "upgrade" + pick + " --interactive") return false;
        }
        string json = "{\"Name\":\"winget\",\"Arg\":\"" + SourceUrl + "\",\"Type\":\"Microsoft.PreIndexed.Package\",\"Identifier\":\"" +
                      SourceId + "\",\"Data\":\"" + SourceId + "\"}";
        return supported == 5 && PackageId("WebView2") == "Microsoft.EdgeWebView2Runtime" &&
            OfficialSource(json) && !OfficialSource(json.Replace(SourceUrl, "https://example.org/")) &&
            !OfficialSource(json.Replace(SourceId, "Other")) && !OfficialSource("") &&
            !Run("Chrome --all", "Install").Result.Success && !Run("Firefox", "Update --all").Result.Success;
    }
}
