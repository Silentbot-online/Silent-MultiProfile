using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;
using System.Security.Cryptography.X509Certificates;

// All executable locations, publishers and switches belong to the application.
// A portal profile contributes only its numeric IDs and one validated URL.
internal sealed class Browser
{
    // Public, account-independent destination for profiles with no saved homepage.
    internal const string StartPage = Program.Portal + "start";

    private sealed class Vendor
    {
        internal readonly string Name, Relative, Publisher, Product, Download;
        internal Vendor(string name, string path, string publisher, string product, string download)
        { Name = name; Relative = path; Publisher = publisher; Product = product; Download = download; }
    }

    private static readonly Vendor[] Vendors = {
        new Vendor("Chrome", @"Google\Chrome\Application\chrome.exe", "Google LLC", "Google Chrome", "https://www.google.com/chrome/"),
        new Vendor("Edge", @"Microsoft\Edge\Application\msedge.exe", "Microsoft Corporation", "Microsoft Edge", "https://www.microsoft.com/en-us/edge/download"),
        new Vendor("Firefox", @"Mozilla Firefox\firefox.exe", "Mozilla Corporation", "Firefox", "https://www.firefox.com/en-US/"),
        new Vendor("Brave", @"BraveSoftware\Brave-Browser\Application\brave.exe", "Brave Software, Inc.", "Brave Browser", "https://brave.com/download/"),
        new Vendor("Opera", @"Opera\opera.exe", "Opera Norway AS", "Opera Internet Browser", "https://www.opera.com/download")
    };

    // Only the entries above have a launch path. Mobile and manual choices
    // can open guidance, never a guessed executable or substitute browser.
    internal sealed class Guide
    {
        internal readonly string Name, Title, Steps, Help;
        internal Guide(string name, string title, string steps, string help)
        { Name = name; Title = title; Steps = steps; Help = help; }
        public override string ToString() { return Title; }
        internal bool CanLaunch { get { return Array.Exists(Vendors, item => item.Name == Name); } }
    }

    internal static readonly IList<Guide> Guides = Array.AsReadOnly(new [] {
        new Guide("Chrome", "Google Chrome", "Open Chrome > Help > About Google Chrome. Relaunch if prompted.",
            "https://support.google.com/chrome/answer/95414?hl=en"),
        new Guide("Edge", "Microsoft Edge", "Open Edge > Help and feedback > About Microsoft Edge. Restart if prompted.",
            "https://support.microsoft.com/en-us/edge/microsoft-edge-update-settings"),
        new Guide("Firefox", "Mozilla Firefox", "Open Firefox > Help > About Firefox. Restart to apply the update.",
            "https://support.mozilla.org/en-US/kb/update-firefox-latest-release"),
        new Guide("Brave", "Brave", "Open the Brave menu > About Brave. Relaunch if prompted.",
            "https://brave.com/latest/"),
        new Guide("Opera", "Opera", "Open the Opera menu > Update & Recovery. Check for updates and relaunch.",
            "https://help.opera.com/en/latest/crashes-and-issues/"),
        new Guide("Samsung Internet", "Samsung Browser", "Manual setup only. Check Samsung for supported devices. On Android use Galaxy Store or Google Play for updates.",
            "https://browser.samsung.com/"),
        new Guide("Safari", "Safari", "On a Mac, iPhone or iPad, open Settings > General > Software Update. There is no current Safari installer for Windows.",
            "https://support.apple.com/en-us/102665")
    });

    internal static ProcessStartInfo GuideStart(string name, bool help)
    {
        foreach (var guide in Guides)
        {
            if (guide.Name != name) continue;
            string address = help ? guide.Help : DownloadUrl(name);
            Uri uri;
            if (!Uri.TryCreate(address, UriKind.Absolute, out uri) || uri.Scheme != Uri.UriSchemeHttps ||
                !uri.IsDefaultPort || !String.IsNullOrEmpty(uri.UserInfo))
                throw new InvalidOperationException("Publisher page unavailable.");
            return new ProcessStartInfo { FileName = uri.AbsoluteUri, UseShellExecute = true };
        }
        throw new ArgumentException("Choose a listed browser.");
    }

    private readonly Vendor vendor;
    private readonly string executable;
    internal string Name { get { return vendor.Name; } }
    internal string Version { get; private set; }
    public override string ToString() { return Name + "  " + Version; }
    private Browser(Vendor item, string path, string version)
    { vendor = item; executable = path; Version = version; }

    internal static string DownloadUrl(string name)
    {
        foreach (var item in Vendors) if (item.Name == name) return item.Download;
        throw new ArgumentException("Choose a supported browser.");
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct TrustFile
    {
        internal uint Size;
        internal IntPtr Path, FileHandle, Subject;
    }
    [StructLayout(LayoutKind.Sequential)]
    private struct TrustData
    {
        internal uint Size;
        internal IntPtr Policy, Sip;
        internal uint UI, Revocation, Choice;
        internal IntPtr Info;
        internal uint StateAction;
        internal IntPtr State, Url;
        internal uint Flags, Context;
        internal IntPtr Signature;
    }
    [DllImport("wintrust.dll", ExactSpelling = true)]
    [DefaultDllImportSearchPaths(DllImportSearchPath.System32)]
    private static extern int WinVerifyTrust(IntPtr window, ref Guid action, ref TrustData data);
    [DllImport("wintrust.dll", ExactSpelling = true)]
    [DefaultDllImportSearchPaths(DllImportSearchPath.System32)]
    private static extern IntPtr WTHelperProvDataFromStateData(IntPtr state);
    [DllImport("wintrust.dll", ExactSpelling = true)]
    [DefaultDllImportSearchPaths(DllImportSearchPath.System32)]
    private static extern IntPtr WTHelperGetProvSignerFromChain(IntPtr provider, uint index, bool counter, uint counterIndex);
    [DllImport("wintrust.dll", ExactSpelling = true)]
    [DefaultDllImportSearchPaths(DllImportSearchPath.System32)]
    private static extern IntPtr WTHelperGetProvCertFromChain(IntPtr signer, uint index);

    // Windows Installer packages are compound documents. Read the certificate
    // from the verified WinTrust chain instead of parsing them as PE files.
    private static bool InstallerPublisher(IntPtr state, string publisher)
    {
        if (state == IntPtr.Zero) return false;
        var data = WTHelperProvDataFromStateData(state);
        if (data == IntPtr.Zero) return false;
        var chain = WTHelperGetProvSignerFromChain(data, 0, false, 0);
        if (chain == IntPtr.Zero) return false;
        var leaf = WTHelperGetProvCertFromChain(chain, 0);
        if (leaf == IntPtr.Zero || Marshal.ReadInt32(leaf) < 2 * IntPtr.Size) return false;
        // CRYPT_PROVIDER_CERT begins with cbStruct, then aligned PCCERT_CONTEXT.
        var cert = Marshal.ReadIntPtr(leaf, IntPtr.Size);
        if (cert == IntPtr.Zero) return false;
        using (var signer = new X509Certificate2(cert))
            return String.Equals(signer.GetNameInfo(X509NameType.SimpleName, false), publisher, StringComparison.OrdinalIgnoreCase);
    }

    // Use the Windows Authenticode policy and cached URL data. No interactive
    // trust prompts or certificate downloads during local inventory.
    private static bool Trusted(string path, FileStream locked, Vendor item)
    {
        return TrustedPublisher(path,locked,item.Publisher) &&
            String.Equals(FileVersionInfo.GetVersionInfo(path).ProductName, item.Product, StringComparison.OrdinalIgnoreCase);
    }
    internal static bool TrustedPublisher(string path, FileStream locked, string publisher)
    {
        var action = new Guid("00AAC56B-CD44-11d0-8CC2-00C04FC295EE");
        IntPtr text = IntPtr.Zero, memory = IntPtr.Zero;
        try
        {
            text = Marshal.StringToHGlobalUni(path);
            var file = new TrustFile { Size = (uint)Marshal.SizeOf(typeof(TrustFile)), Path = text,
                FileHandle = locked.SafeFileHandle.DangerousGetHandle() };
            memory = Marshal.AllocHGlobal((int)file.Size);
            Marshal.StructureToPtr(file, memory, false);
            var data = new TrustData { Size = (uint)Marshal.SizeOf(typeof(TrustData)),
                UI = 2, Choice = 1, Info = memory, Flags = 0x1000 };
            if (String.Equals(Path.GetExtension(path), ".msi", StringComparison.OrdinalIgnoreCase))
            {
                data.StateAction = 1;
                try
                {
                    return WinVerifyTrust(new IntPtr(-1), ref action, ref data) == 0 &&
                        InstallerPublisher(data.StateAction == 1 ? data.State : IntPtr.Zero, publisher);
                }
                finally
                {
                    data.StateAction = 2;
                    WinVerifyTrust(new IntPtr(-1), ref action, ref data);
                }
            }
            if (WinVerifyTrust(new IntPtr(-1), ref action, ref data) != 0) return false;
            using (var signer = new X509Certificate2(X509Certificate.CreateFromSignedFile(path)))
            {
                return String.Equals(signer.GetNameInfo(X509NameType.SimpleName, false), publisher,
                                     StringComparison.OrdinalIgnoreCase);
            }
        }
        finally
        {
            if (memory != IntPtr.Zero) Marshal.FreeHGlobal(memory);
            if (text != IntPtr.Zero) Marshal.FreeHGlobal(text);
            GC.KeepAlive(locked);
        }
    }

    internal static void ValidatePath(string path)
    {
        if (String.IsNullOrWhiteSpace(path) || path.Length < 3 || path[1] != ':' ||
            path[2] != '\\' || Path.GetFullPath(path) != path ||
            new DriveInfo(Path.GetPathRoot(path)).DriveType != DriveType.Fixed)
            throw new IOException("A local fixed drive is required.");
        for (string part = path; part != null; part = Path.GetDirectoryName(part))
            if ((File.GetAttributes(part) & FileAttributes.ReparsePoint) != 0)
                throw new IOException("Linked directories are not supported.");
    }

    private static string InstalledVersion(string path)
    {
        var v = FileVersionInfo.GetVersionInfo(path);
        return String.Format(CultureInfo.InvariantCulture, "{0}.{1}.{2}.{3}",
            v.FileMajorPart, v.FileMinorPart, v.FileBuildPart, v.FilePrivatePart);
    }

    internal static List<Browser> Detect()
    {
        var list = new List<Browser>();
        foreach (var item in Vendors)
        {
            foreach (var folder in new [] { Environment.SpecialFolder.ProgramFiles,
                Environment.SpecialFolder.ProgramFilesX86, Environment.SpecialFolder.LocalApplicationData })
            {
                try
                {
                    string root = Environment.GetFolderPath(folder);
                    if (String.IsNullOrEmpty(root) || root.StartsWith(@"\\")) continue;
                    // Opera uses a Programs subfolder for per-user installs.
                    string path = Path.Combine(root,
                        folder == Environment.SpecialFolder.LocalApplicationData && item.Name == "Opera"
                        ? @"Programs\Opera\opera.exe" : item.Relative);
                    if (!File.Exists(path)) continue;
                    ValidatePath(path);
                    using (var locked = File.Open(path, FileMode.Open, FileAccess.Read, FileShare.Read))
                    {
                        if (!Trusted(path, locked, item)) continue;
                        list.Add(new Browser(item, path, InstalledVersion(path)));
                        break;
                    }
                }
                catch (Exception e)
                {
                    if (!(e is IOException || e is UnauthorizedAccessException || e is System.Security.SecurityException ||
                        e is System.Security.Cryptography.CryptographicException || e is System.ComponentModel.Win32Exception ||
                        e is ArgumentException)) throw;
                    // Unreadable, updating or invalid installations stay out of the picker.
                }
            }
        }
        return list;
    }

    // A saved profile can select a verified browser, never a command or an executable path.
    internal sealed class Selection
    {
        internal readonly string Name, Homepage;
        internal readonly long Account, Profile;
        private Selection(string name, long account, long profile, string homepage)
        {
            Name = name; Account = account; Profile = profile; Homepage = homepage;
        }
        private static bool ValidId(string value, out long id)
        {
            return long.TryParse(value, NumberStyles.None, CultureInfo.InvariantCulture, out id) &&
                id > 0 && id <= 9007199254740991L && value == Id(id);
        }
        internal static Selection Parse(string message)
        {
            if (String.IsNullOrEmpty(message) || message.Length > 2100) return null;
            var fields = message.Split(new [] {':'}, 5);
            long account, profile;
            if (fields.Length != 5 || fields[0] != "open" ||
                !ValidId(fields[1], out account) || !ValidId(fields[2], out profile) ||
                !Array.Exists(Vendors, v => v.Name == fields[3]) || String.IsNullOrWhiteSpace(fields[4]))
                return null;
            try
            {
                // Older workspace builds use about:blank as their empty-home marker.
                string url = fields[4] == "about:blank" ? StartPage : fields[4];
                Home(url);
                return new Selection(fields[3], account, profile, url);
            }
            catch (ArgumentException) { return null; }
        }
        internal Browser Start()
        {
            var selected = Detect().Find(b => b.Name == Name);
            if (selected != null) selected.Launch(Account, Profile, Homepage, 0, 0);
            return selected;
        }
    }

    private static string Id(long value)
    {
        if (value <= 0) throw new ArgumentOutOfRangeException("value");
        return value.ToString(CultureInfo.InvariantCulture);
    }

    private static string[] Components(long account, long profile, Vendor item)
    {
        return new [] { "SilentMultiProfile", "BrowserData", "account-" + Id(account),
            "profile-" + Id(profile), item.Name };
    }

    private string DataDirectory(long account, long profile)
    {
        string path = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        ValidatePath(path);
        foreach (var name in Components(account, profile, vendor))
        {
            path = Path.Combine(path, name);
            Directory.CreateDirectory(path);
            ValidatePath(path);
        }
        return path;
    }

    private static string Home(string raw)
    {
        if (String.IsNullOrWhiteSpace(raw)) return StartPage;
        Uri uri;
        if (raw.Length > 500 || raw != raw.Trim() || raw.IndexOfAny(new [] {'"', '\\', '\r', '\n', '\t', '\0'}) >= 0 ||
            !Uri.TryCreate(raw, UriKind.Absolute, out uri) ||
            !(uri.Scheme == Uri.UriSchemeHttps || uri.Scheme == Uri.UriSchemeHttp) ||
            String.IsNullOrEmpty(uri.Host) || !String.IsNullOrEmpty(uri.UserInfo) ||
            uri.AbsoluteUri.IndexOf('"') >= 0)
            throw new ArgumentException("Use a valid HTTP or HTTPS homepage without credentials.");
        return uri.AbsoluteUri;
    }

    private static string Arguments(Vendor item, string directory, string url, int width, int height)
    {
        if (directory.IndexOf('"') >= 0 || directory.EndsWith("\\")) throw new ArgumentException("Invalid directory.");
        bool size = width != 0 || height != 0;
        if (size && (width < 240 || width > 8192 || height < 240 || height > 8192))
            throw new ArgumentException("Choose a valid window size.");
        var locale = CultureInfo.InvariantCulture;
        if (item.Name == "Firefox")
            return "-no-remote -profile \"" + directory + "\"" +
                (size ? String.Format(locale, " -width {0} -height {1}", width, height) : "") +
                " -new-window \"" + url + "\"";
        return "--user-data-dir=\"" + directory + "\" --no-first-run --new-window" +
            (size ? String.Format(locale, " --window-size={0},{1}", width, height) : "") + " \"" + url + "\"";
    }

    internal void Launch(long account, long profile, string homepage, int width, int height)
    {
        string url = Home(homepage);
        ValidatePath(executable);
        using (var locked = File.Open(executable, FileMode.Open, FileAccess.Read, FileShare.Read))
        {
            if (!Trusted(executable, locked, vendor) || InstalledVersion(executable) != Version)
                throw new InvalidOperationException("Browser identity changed. Refresh the browser list.");
            string folder = DataDirectory(account, profile);
            var start = new ProcessStartInfo {
                FileName = executable, WorkingDirectory = Path.GetDirectoryName(executable),
                Arguments = Arguments(vendor, folder, url, width, height), UseShellExecute = false
            };
            using (var process = Process.Start(start))
                if (process == null) throw new InvalidOperationException("Windows did not start the browser.");
        }
    }

    internal static bool SelfTest()
    {
        foreach (var value in new [] { "file:///C:/", "javascript:invalid", "--invalid", "https://user@example.org/",
            "https://example.org/\" --invalid", "https://example.org/\n" })
        {
            try { Home(value); return false; } catch (ArgumentException) { }
        }
        if (Home("") != "https://multiprofile.silentbot.online/start" || Home(null) != StartPage ||
            Home(" ") != StartPage || Home("https://example.org") != "https://example.org/") return false;
        try { Id(0); return false; } catch (ArgumentOutOfRangeException) { }
        if (Vendors.Length != 5 || Guides.Count != 7) return false;
        foreach (var vendor in Vendors)
        {
            string command = "open:91:21:" + vendor.Name + ":";
            var blank = Selection.Parse(command + "about:blank");
            var start = Selection.Parse(command + StartPage);
            string url = "https://example.org:8443/a:b?x=1";
            var link = Selection.Parse(command + url);
            if (blank == null || blank.Homepage != StartPage || start == null || start.Homepage != StartPage ||
                link == null || link.Name != vendor.Name || link.Account != 91 || link.Profile != 21 ||
                link.Homepage != url || Home(link.Homepage) != url) return false;
        }
        foreach (string bad in new [] { null, "", "open:0:1:Chrome:about:blank", "open:2:01:Edge:about:blank",
            "open:2:-1:Firefox:about:blank", "open:9007199254740992:1:Brave:about:blank",
            "open:2:1:Opera:", "open:1:2:Safari:about:blank", "open:1:2:chrome.exe:about:blank",
            "open:1:2:Firefox:javascript:void(0)", "open:1:2:Edge:https://u@example.org/",
            "open:1:2:Chrome:file:///C:/", "open:1:2:Brave:--invalid", "profile:1:2:Chrome:about:blank" })
            if (Selection.Parse(bad) != null) return false;
        var names = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var guide in Guides)
        {
            if (!names.Add(guide.Name) || String.IsNullOrWhiteSpace(guide.Steps)) return false;
            var help = GuideStart(guide.Name, true);
            if (help.FileName != guide.Help || !help.UseShellExecute || !String.IsNullOrEmpty(help.Arguments)) return false;
            if (guide.Name == "Safari" || guide.Name == "Samsung Internet")
            {
                if (guide.CanLaunch) return false;
                try { GuideStart(guide.Name, false); return false; } catch (ArgumentException) { }
            }
            else if (!guide.CanLaunch || GuideStart(guide.Name, false).FileName != DownloadUrl(guide.Name)) return false;
        }
        try { GuideStart("https://example.org/", true); return false; } catch (ArgumentException) { }
        if (!names.SetEquals(new[]{"Chrome","Edge","Firefox","Brave","Opera","Safari","Samsung Internet"})) return false;
        var folders = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var item in Vendors)
        {
            foreach (long a in new long[] { 1, 2 })
                foreach (long p in new long[] { 1, 2 })
                    if (!folders.Add(Path.Combine(Components(a, p, item)))) return false;
            string args = Arguments(item, @"C:\Example Profile", Home(""), 390, 844);
            if ((item.Name != "Firefox") != args.Contains(" --no-first-run ")) return false;
            if (!args.StartsWith(item.Name == "Firefox" ? "-no-remote -profile " : "--user-data-dir=") ||
                !args.EndsWith("\"" + StartPage + "\"", StringComparison.Ordinal) ||
                !DownloadUrl(item.Name).StartsWith("https://")) return false;
        }
        return true;
    }
}
