using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Globalization;
using System.Text.RegularExpressions;
using System.Security.Cryptography;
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
        internal readonly Downloaded Package;
        internal Result(string message, bool success = false, bool unavailable = false, Downloaded package = null)
        { Message = message; Success = success; Unavailable = unavailable; Package = package; }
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
            case "Download": return "download" + pick + " --disable-interactivity";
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

    private static string Publisher(string name)
    {
        switch (name)
        {
            case "Chrome": return "Google LLC";
            case "WebView2": case "Edge": return "Microsoft Corporation";
            case "Firefox": return "Mozilla Corporation";
            case "Brave": return "Brave Software, Inc.";
            case "Opera": return "Opera Norway AS";
            default: throw new ArgumentException();
        }
    }
    private static string Digest(FileStream file)
    {
        file.Position = 0;
        using (var sha = SHA256.Create()) return BitConverter.ToString(sha.ComputeHash(file)).Replace("-", "");
    }
    private static string ExpectedDigest(string output)
    {
        // No dependency on WinGet's translated field labels. Fail closed when
        // a catalog listing is ambiguous or the selected version changed.
        var entries = Regex.Matches(output, @"(?im)^[^\r\n]{0,96}:\s*([a-f0-9]{64})[ \t]*\r?$");
        return entries.Count == 1 ? entries[0].Groups[1].Value.ToUpperInvariant() : null;
    }
    private static double Megabytes(string value, string unit)
    {
        double amount = Double.Parse(value.Replace(',', '.'), CultureInfo.InvariantCulture);
        return amount * (unit == "GB" ? 1024 : unit == "MB" ? 1 : unit == "KB" ? 1.0/1024 : 1.0/1048576);
    }
    private sealed class Transfer
    {
        readonly Stopwatch clock = Stopwatch.StartNew();
        double previous, lastTime = -1;
        internal string Status(string line)
        {
            var m = Regex.Match(line, @"(\d{1,6}(?:[.,]\d{1,4})?)\s*([KMG]?B)\s*/\s*(\d{1,6}(?:[.,]\d{1,4})?)\s*([KMG]?B)");
            if (!m.Success) return null;
            var now = clock.Elapsed.TotalSeconds;
            var size = Megabytes(m.Groups[1].Value,m.Groups[2].Value);
            var total = Megabytes(m.Groups[3].Value,m.Groups[4].Value);
            if (total <= 0 || size > total || (now - lastTime < .5 && size < total)) return null;
            string status = String.Format(CultureInfo.InvariantCulture, "{0:F1} / {1:F1} MiB",size,total);
            if (lastTime >= 0 && now-lastTime >= .5 && size >= previous)
                status += String.Format(CultureInfo.InvariantCulture,"   {0:F2} MiB/s",(size-previous)/(now-lastTime));
            previous=size; lastTime=now;
            return status;
        }
    }

    private static uint Invoke(string file, string args, out string output,
        IProgress<string> progress = null, CancellationToken stop = default(CancellationToken))
    {
        var start = new ProcessStartInfo(file, args) {
            UseShellExecute = false, WorkingDirectory = Environment.SystemDirectory,
            RedirectStandardOutput = true, RedirectStandardError = true,
            RedirectStandardInput = true, CreateNoWindow = true
        };
        // Only catalog or download commands use these redirected streams.
        // Installation is a distinct, user-initiated vendor UI action.
        var text = new StringBuilder();
        var meter = new Transfer();
        using (var process = new Process { StartInfo = start })
        {
            process.OutputDataReceived += delegate(object sender, DataReceivedEventArgs line) {
                if (line.Data == null) return;
                if (text.Length + line.Data.Length < 32768) text.AppendLine(line.Data);
                if (progress == null || line.Data.Length > 4096) return;
                string measured=meter.Status(line.Data);
                if (measured != null) progress.Report("Downloading   "+measured);
            };
            process.ErrorDataReceived += delegate { };
            stop.ThrowIfCancellationRequested();
            if (!process.Start()) throw new InvalidOperationException();
            process.StandardInput.Close();
            process.BeginOutputReadLine();
            process.BeginErrorReadLine();
            var elapsed=Stopwatch.StartNew();
            while (!process.WaitForExit(250))
            {
                if (stop.IsCancellationRequested || elapsed.Elapsed.TotalSeconds > (progress==null ? 45 : 1200))
                {
                    if (!process.HasExited) process.Kill(); // Only the current download or query, never an installer.
                    process.WaitForExit();
                    stop.ThrowIfCancellationRequested();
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
            case NoMatch: return new Result("No matching WinGet package. Check that this package is available for your PC.");
            case NoUpdate: case 0x8A15004F: return new Result("WinGet found no applicable update. Check the browser's update page.", true);
            case 0x8A150041: case 0x8A150046: return new Result("WinGet requires your agreement. Review the terms in WinGet.");
            case 0x8A150061: case 0x8A15010D: return new Result("WinGet reports an existing installation. Choose Rescan PC before updating.");
            case 0x8A150101: case 0x8A150111: return new Result("Close the browser and try again.");
            case 0x8A150102: return new Result("Another installation is running. Wait until it finishes.");
            case 0x8A150109: case 0x8A15010A: return new Result("Windows needs a restart. Save your work, restart and rescan.");
            case 0x8A15010C: case 0x800704C7: return new Result("Installation canceled. Choose Rescan PC to check the current version.");
            case 0x8A15010F: return new Result("Installation blocked by policy. Contact your administrator.");
            default: return new Result("WinGet returned 0x" + code.ToString("X8") + ". Check App Installer.");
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

    static void Clean(string directory)
    {
        // Only clean a flat, per-operation application cache. Never recurse or follow links.
        try
        {
            Browser.ValidatePath(directory);
            foreach (var path in Directory.GetFiles(directory))
            {
                Browser.ValidatePath(path);
                string ext = Path.GetExtension(path).ToLowerInvariant();
                if (ext == ".msi" || ext == ".exe" || ext == ".yaml") File.Delete(path);
            }
            Directory.Delete(directory, false);
        }
        catch (IOException) { }
        catch (UnauthorizedAccessException) { }
    }

    internal sealed class Downloaded : IDisposable
    {
        internal readonly string Name;
        readonly string path, hash, previous;
        FileStream held;
        internal Downloaded(string name, string source, string expected, string before)
        {
            Name=name; path=source; hash=expected; previous=before;
            Browser.ValidatePath(path);
            held=File.Open(path, FileMode.Open, FileAccess.Read, FileShare.Read);
            try { Verify(); }
            catch { held.Dispose(); throw; }
        }
        void Verify()
        {
            Browser.ValidatePath(path);
            if (held == null || Digest(held) != hash || !Browser.TrustedPublisher(path, held, Publisher(Name)))
                throw new InvalidDataException();
        }
        // Only called from the native Install button. Keep a read lock on the
        // checked bytes until the vendor has returned. No unattended arguments.
        internal Result Install()
        {
            try
            {
                Verify();
                if (previous != InstalledVersion(Name)) return new Result("Installation changed. Rescan and download the current package.");
                bool msi=String.Equals(Path.GetExtension(path), ".msi", StringComparison.OrdinalIgnoreCase);
                var start = new ProcessStartInfo {
                    UseShellExecute=true, WorkingDirectory=Environment.SystemDirectory,
                    FileName=msi ? Path.Combine(Environment.SystemDirectory,"msiexec.exe") : path,
                    Arguments=msi ? "/i \"" + path + "\"" : ""
                };
                using (var p=Process.Start(start))
                {
                    if (p==null) return new Result("Windows did not start setup.");
                    p.WaitForExit();
                    if (p.ExitCode==3010 || p.ExitCode==1641) return new Result("Setup needs a restart. Save work and restart Windows.");
                    if (p.ExitCode==1602) return new Result("Setup canceled.");
                    if (p.ExitCode!=0) return new Result("Publisher setup returned Windows code "+p.ExitCode+". Check the installed version.");
                }
                var version=InstalledVersion(Name);
                return version==null || previous==version
                    ? new Result("Setup closed. Finish any publisher prompts and rescan to verify the version.")
                    : new Result(Name+" "+version+" verified. "+(Name=="WebView2" ? "Restart this app." : "Return to Workspace to open your profile."),true);
            }
            catch (System.ComponentModel.Win32Exception e)
            {
                return new Result(e.NativeErrorCode==1223 ? "Setup canceled." : "Windows could not open the installer. Check device policy.");
            }
            catch { return new Result("Could not verify or complete setup. Rescan and retry."); }
            finally { Dispose(); }
        }
        public void Dispose()
        {
            if (held==null) return;
            held.Dispose(); held=null;
            Clean(Path.GetDirectoryName(path));
        }
    }

    static Result Download(string file, string name, string before, string digest, IProgress<string> progress, CancellationToken stop)
    {
        if (digest==null) return new Result("The WinGet catalog did not supply a unique installer checksum. Refresh the catalog and retry.");
        var root=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"SilentMultiProfile");
        Browser.ValidatePath(Path.GetDirectoryName(root));
        Directory.CreateDirectory(root); Browser.ValidatePath(root);
        var dir=Path.Combine(root,"Package-"+Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(dir); Browser.ValidatePath(dir);
        bool keep=false;
        try
        {
            progress.Report("Downloading "+name+" through WinGet. Speed appears when byte counts are available.");
            string output;
            var code=Invoke(file,Arguments(name,"Download")+" --download-directory \""+dir+"\"",out output,progress,stop);
            stop.ThrowIfCancellationRequested();
            if (code!=0) return Failure(code);
            progress.Report("Verifying the installer checksum and "+Publisher(name)+" signature...");
            Browser.ValidatePath(dir);
            string[] files=Array.FindAll(Directory.GetFiles(dir),p=>
                String.Equals(Path.GetExtension(p),".msi",StringComparison.OrdinalIgnoreCase) ||
                String.Equals(Path.GetExtension(p),".exe",StringComparison.OrdinalIgnoreCase));
            if (files.Length!=1) return new Result("No single supported installer found. Nothing was installed.");
            var ready=new Downloaded(name,files[0],digest,before);
            if (stop.IsCancellationRequested) { ready.Dispose(); stop.ThrowIfCancellationRequested(); }
            keep=true;
            return new Result(name+"   /   "+Publisher(name)+" verified. Choose Install downloaded file to run the publisher's setup.",true,false,ready);
        }
        finally { if (!keep) Clean(dir); }
    }

    private static Result Execute(string name, string action, IProgress<string> progress, CancellationToken stop)
    {
        string before = InstalledVersion(name);
        string status = before == null ? name + " not verified on this PC. " : name + " " + before + " installed. ";
        string file = FindWinGet();
        if (file == null) return new Result(status + "WinGet unavailable. Update Microsoft App Installer.", false, true);
        Browser.ValidatePath(file);
        using (var locked = File.Open(file, FileMode.Open, FileAccess.Read, FileShare.Read))
        {
            if (!Browser.TrustedPublisher(file, locked, "Microsoft Corporation"))
                return new Result(status + "WinGet signature not verified. Check App Installer before trying again.", false, true);
            string output;
            uint code = Invoke(file,SourceQuery,out output,null,stop);
            if (code != 0) return Failure(code);
            if (!OfficialSource(output)) return new Result(status + "Microsoft WinGet source not verified. Check App Installer before trying again.",false,true);
            code=Invoke(file,Arguments(name,"Check"),out output,null,stop);
            if (code!=0) return Failure(code);
            var digest=ExpectedDigest(output);
            if (before!=null)
            {
                code=Invoke(file,Arguments(name,"Installed"),out output,null,stop);
                if (code==NoMatch) return new Result(status+"WinGet cannot match this installation. Review the version in Browser setup.",true);
                if (code!=0) return Failure(code);
                code=Invoke(file,Arguments(name,"Available"),out output,null,stop);
                if (code!=0 && code!=NoMatch && code!=NoUpdate) return Failure(code);
                if (code!=0 || output.IndexOf(PackageId(name),StringComparison.OrdinalIgnoreCase)<0)
                    return new Result(status+"No applicable update listed by WinGet.",true);
            }
            if (action=="Check") return new Result(status+(before==null ? "Listed in WinGet. Choose Download." : "WinGet lists an update."),true);
            return Download(file,name,before,digest,progress,stop);
        }
    }

    internal static Task<Result> Run(string name, string action, IProgress<string> progress=null, CancellationToken stop=default(CancellationToken))
    {
        if (PackageId(name) == null) return Task.FromResult(new Result("Manual setup only. Use Publisher help.", false, true));
        if (action != "Check" && !(action=="Download" && progress!=null)) return Task.FromResult(new Result("Unknown package action."));
        if (Interlocked.CompareExchange(ref busy, 1, 0) != 0) return Task.FromResult(new Result("A browser package operation is already running."));
        return Task.Run<Result>(delegate {
            try { return Execute(name,action,progress,stop); }
            catch (OperationCanceledException) { return new Result("Canceled. Nothing was installed."); }
            catch (InvalidDataException) { return new Result("Installer checksum or publisher did not match. Download again."); }
            catch (TimeoutException) { return new Result("WinGet timed out. Check the connection and retry."); }
            catch (IOException) { return new Result("Check available disk space and local folder access, then retry."); }
            catch (System.ComponentModel.Win32Exception e)
            {
                return new Result(e.NativeErrorCode == 5 ?
                    "Windows denied access to WinGet. Check your device policy." :
                    "WinGet could not start (Windows error " + e.NativeErrorCode + "). Check Microsoft App Installer.", false, true);
            }
            catch (Exception) { return new Result("WinGet or the installer could not be verified. Check Microsoft App Installer.", false, true); }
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
                Arguments(guide.Name, "Download") != "download" + pick + " --disable-interactivity" ||
                String.IsNullOrEmpty(Publisher(guide.Name))) return false;
        }
        string json = "{\"Name\":\"winget\",\"Arg\":\"" + SourceUrl + "\",\"Type\":\"Microsoft.PreIndexed.Package\",\"Identifier\":\"" +
                      SourceId + "\",\"Data\":\"" + SourceId + "\"}";
        var digest=new string('B',64);
        var meter=new Transfer();
        return supported == 5 && PackageId("WebView2") == "Microsoft.EdgeWebView2Runtime" &&
            ExpectedDigest("  Installer SHA256: "+digest+"\r\n")==digest &&
            ExpectedDigest("Hash: "+digest+"\nHash: "+digest)==null && ExpectedDigest("bad")==null &&
            meter.Status("Download pending")==null && meter.Status("1.5 MB / 25 MB")=="1.5 / 25.0 MiB" &&
            OfficialSource(json) && !OfficialSource(json.Replace(SourceUrl, "https://example.org/")) &&
            !OfficialSource(json.Replace(SourceId, "Other")) && !OfficialSource("") &&
            !Run("Chrome --all", "Download").Result.Success && !Run("Firefox", "Update --all").Result.Success &&
            !Run("Chrome","Install").Result.Success && !Run("Edge","Download").Result.Success;
    }
}
