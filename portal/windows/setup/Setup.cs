using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("Silent MultiProfile Setup")]
[assembly: AssemblyProduct("Silent MultiProfile")]
[assembly: AssemblyCompany("SilentBot")]
[assembly: AssemblyVersion("1.1.0.0")]
[assembly: AssemblyFileVersion("1.1.0.0")]

internal static class Setup
{
    private const string Product = "Silent MultiProfile";
    private const string ProductCode = "{E46F9576-BD81-4EEE-8564-4348B7E66710}";
    private const string Key = @"HKEY_CURRENT_USER\Software\SilentBot\Silent MultiProfile Setup";
    private const string Launcher = "Silent-MultiProfile-Windows.exe";
    private const string Title = Product + " Setup";
    private static readonly string DefaultFolder = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", Product);
    private static string Folder = DefaultFolder;
    private static string App { get { return Path.Combine(Folder, Launcher); } }
    private static readonly string Shortcut = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.Programs), Product + ".lnk");

    [DllImport("msi.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
    private static extern int MsiQueryProductStateW(string productCode);

    private static string Digest(Stream data)
    {
        using (var sha = SHA256.Create()) return BitConverter.ToString(sha.ComputeHash(data)).Replace("-", "");
    }

    private static string Checksum(string file)
    {
        using (var data = File.OpenRead(file)) return Digest(data);
    }

    private static Stream OpenPackage()
    {
        var data = Assembly.GetExecutingAssembly().GetManifestResourceStream("Package.msi");
        if (data == null || Digest(data) != Release.PackageHash)
            throw new InvalidDataException("The installer payload failed its integrity check. Download Setup again.");
        data.Position = 0;
        return data;
    }

    // Refuse device paths, linked ancestors and paths containing MSI command delimiters.
    private static void CheckPath(string path)
    {
        if (String.IsNullOrWhiteSpace(path) || path.Length < 3 || path[1] != ':' || path[2] != '\\' ||
            path.IndexOf(':', 2) >= 0 || path.IndexOfAny(new [] {'"', '\r', '\n', '\t', '\0', '/', '*', '?'}) >= 0 ||
            Path.GetFullPath(path) != path || new DriveInfo(path.Substring(0,3)).DriveType != DriveType.Fixed)
            throw new IOException("A required local Windows folder could not be resolved.");
        for (string item = path; !String.IsNullOrEmpty(item); item = Path.GetDirectoryName(item))
        {
            try
            {
                if ((File.GetAttributes(item) & FileAttributes.ReparsePoint) != 0)
                    throw new IOException("Setup cannot use a redirected folder or link.\n" + item);
            }
            catch (FileNotFoundException) {}
            catch (DirectoryNotFoundException) {}
        }
    }

    private static string Destination(string parent, bool fresh)
    {
        if (String.IsNullOrWhiteSpace(parent) || parent.Length < 3 || parent[1] != ':' || parent[2] != '\\')
            throw new IOException("Choose a folder on a local fixed drive.");
        string target = Path.Combine(parent, Product);
        if (target.Length + Launcher.Length + 1 >= 248)
            throw new IOException("Choose a shorter path for the application.");
        foreach (string part in target.Substring(3).Split('\\'))
        {
            if (part.Length == 0 || part.EndsWith(".") || part.EndsWith(" ") ||
                part.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0 ||
                System.Text.RegularExpressions.Regex.IsMatch(part,
                    @"^(CON|NUL|AUX|PRN|COM[1-9]|LPT[1-9])(\.|$)",
                    System.Text.RegularExpressions.RegexOptions.IgnoreCase))
                throw new IOException("Choose a valid Windows folder name.");
        }
        CheckPath(target);
        if (File.Exists(parent) || File.Exists(target) || (fresh && Directory.Exists(target)))
            throw new IOException("This destination is already in use. Choose a different parent folder.");
        return target;
    }

    // Earlier 1.1.0 builds installed to DefaultFolder without recording a location.
    private static string SavedFolder()
    {
        var value = Registry.GetValue(Key, "InstallDirectory", null);
        if (value == null) return DefaultFolder;
        var folder = (value as string ?? "").TrimEnd('\\');
        if (folder.Length < 4 || Path.GetFileName(folder) != Product ||
            Destination(Path.GetDirectoryName(folder), false) != folder)
            throw new IOException("The saved installation folder is invalid. Check Installed apps.");
        return folder;
    }

    private static bool CheckDestinations()
    {
        if (Destination(Path.GetDirectoryName(DefaultFolder), false) != DefaultFolder) return false;
        foreach (var bad in new [] { "", "D:", @"D:relative", @"\\host\share", @"\\?\C:\temp",
            @"C:\..\temp", @"C:\Bad:Stream", @"C:\NUL", @"C:\invalid.", "C:\\Bad\" PROPERTY=1" })
        {
            try { Destination(bad, false); return false; }
            catch (IOException) {}
            catch (ArgumentException) {}
        }
        return true;
    }

    private static void CheckLink()
    {
        if (!File.Exists(Shortcut)) return;
        dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell", true));
        dynamic link = shell.CreateShortcut(Shortcut);
        if (!String.Equals((string)link.TargetPath, App, StringComparison.OrdinalIgnoreCase) ||
            !String.IsNullOrEmpty((string)link.Arguments))
            throw new IOException("The Start menu shortcut belongs to another app. Setup has left it in place.");
    }

    private static bool Existing(bool initial = false)
    {
        CheckPath(App);
        CheckPath(Shortcut);
        int state = MsiQueryProductStateW(ProductCode);
        string marker = Registry.GetValue(Key, "LauncherHash", null) as string;
        if (state == -1 && marker == null && Registry.GetValue(Key,"InstallDirectory",null) == null &&
            !File.Exists(Shortcut) && !Directory.Exists(Shortcut)) {
            if (!initial) Destination(Path.GetDirectoryName(Folder), true);
            return false;
        }
        if (state != 5 || String.IsNullOrEmpty(marker) ||
            !String.Equals(SavedFolder(), Folder, StringComparison.OrdinalIgnoreCase) ||
            (File.Exists(App) && !String.Equals(Checksum(App), marker, StringComparison.Ordinal)))
            throw new IOException("Setup could not confirm ownership of the current installation. Close the companion and review Installed apps and the destination folder before retrying.\n" + Folder);
        CheckLink();
        return true;
    }

    // Only on disposable Windows CI workers. Keep full traces out of published logs.
    private static string Diagnostic(string log)
    {
        if (log == null) return "";
        string action = "", error = "";
        try {
            foreach (var line in File.ReadLines(log)) {
                var step = System.Text.RegularExpressions.Regex.Match(line, @"^Action ended [0-9:]+: ([A-Za-z]+)\. Return value 3\.");
                if (step.Success && action == "") action = " Action " + step.Groups[1].Value + ".";
                var code = System.Text.RegularExpressions.Regex.Match(line, @"\bError ([0-9]{4})\b");
                if (code.Success && error == "") error = " MSI error " + code.Groups[1].Value + ".";
            }
        } catch (IOException) {} catch (UnauthorizedAccessException) {}
        return action + error;
    }

    private static void Install(bool update)
    {
        if (Existing() != update) throw new IOException("The installation changed while Setup was open. Start again.");
        if (File.Exists(App))
            using (File.Open(App, FileMode.Open, FileAccess.ReadWrite, FileShare.None)) {}
        string staging = Path.Combine(Path.GetTempPath(), "SilentMP-" + Guid.NewGuid().ToString("N"));
        CheckPath(staging);
        Directory.CreateDirectory(staging);
        string package = Path.Combine(staging, "SilentMultiProfile.msi");
        string log = Environment.GetEnvironmentVariable("GITHUB_ACTIONS") == "true" &&
            Environment.GetEnvironmentVariable("RUNNER_ENVIRONMENT") == "github-hosted"
            ? Path.Combine(staging, "resolution.log") : null;
        try
        {
            using (var source = OpenPackage())
            using (var file = File.Open(package, FileMode.CreateNew, FileAccess.Write, FileShare.None))
                source.CopyTo(file);
            using (var file = File.Open(package, FileMode.Open, FileAccess.Read, FileShare.Read))
            {
                if (Digest(file) != Release.PackageHash) throw new InvalidDataException("The Windows Installer file failed verification.");
                string args = "/i \"" + package + "\" /passive /norestart PORTALDIR=\"" + Folder + "\"" +
                    (update ? " REINSTALL=ALL REINSTALLMODE=vamus" : "") +
                    (log == null ? "" : " /Lwea \"" + log + "\"");
                using (var process = Process.Start(new ProcessStartInfo {
                    FileName = Path.Combine(Environment.SystemDirectory, "msiexec.exe"), Arguments = args,
                    UseShellExecute = false, WorkingDirectory = staging
                }))
                {
                    process.WaitForExit();
                    if (process.ExitCode == 3010) throw new IOException("Windows requires a restart. Restart Windows before opening the companion.");
                    if (process.ExitCode == 1602) throw new OperationCanceledException("Installation was cancelled.");
                    if (process.ExitCode != 0) throw new IOException("Windows Installer returned " + process.ExitCode +
                        "." + Diagnostic(log) + " Close the companion, check Windows installation permissions and try again.");
                }
            }
        }
        finally
        {
            try { File.Delete(package); if (log != null) File.Delete(log); Directory.Delete(staging, false); }
            catch (IOException) {}
            catch (UnauthorizedAccessException) {}
        }
        if (!Existing() || Checksum(App) != Release.LauncherHash || !File.Exists(Shortcut))
            throw new IOException("Windows did not confirm the expected files. Run Setup again to repair the installation.");
    }

    private static bool Prompt(bool installed, bool update)
    {
        using (var form = new Form())
        {
            form.Text = Title;
            form.Font = new Font("Segoe UI", 10);
            form.StartPosition = FormStartPosition.CenterScreen;
            form.Icon = System.Drawing.Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            form.FormBorderStyle = FormBorderStyle.FixedDialog;
            form.MinimizeBox = form.MaximizeBox = false;
            form.AutoScaleMode = AutoScaleMode.Dpi;
            form.AutoSize = true;
            form.AutoSizeMode = AutoSizeMode.GrowAndShrink;
            form.BackColor = Color.FromArgb(15, 23, 42);
            form.ForeColor = Color.White;
            var panel = new FlowLayoutPanel { AutoSize = true, FlowDirection = FlowDirection.TopDown,
                WrapContents = false, Padding = new Padding(24, 20, 24, 20), Location = Point.Empty };
            form.Controls.Add(panel);
            panel.Controls.Add(new Label { Text = "WINDOWS   /   1.1.0   /   UNSIGNED PREVIEW", AutoSize = true,
                ForeColor = Color.FromArgb(100, 230, 214) });
            panel.Controls.Add(new Label { Text = installed ? "Ready to open" : Product, AutoSize = true,
                Margin = new Padding(0, 12, 0, 12), Font = new Font("Segoe UI", 19, FontStyle.Bold) });
            string details = installed ?
                "Open the companion and sign in with your portal account. You can also open Silent MultiProfile from Start." :
                "Install the companion for your Windows account and add a Start menu shortcut. Close the companion first. Browser data stays in place. This installer is unsigned. Check the download checksum before continuing.";
            panel.Controls.Add(new Label { AutoSize = true, MaximumSize = new Size(450, 0), Text = details });
            var location = new Label { AutoSize = true, MaximumSize = new Size(450, 0),
                Margin = new Padding(3, 10, 3, 14), UseMnemonic = false,
                ForeColor = Color.FromArgb(183, 198, 225), Text = Folder };
            var parent = new TextBox { Width = 440, MaxLength = 220, AccessibleName = "Installation parent folder",
                Text = Path.GetDirectoryName(Folder), Name = "InstallParent" };
            bool choose = !installed && !update;
            if (choose)
            {
                panel.Controls.Add(new Label { Text = "Install under", AutoSize = true, Margin = new Padding(3, 15, 3, 4) });
                panel.Controls.Add(parent);
                var row = new FlowLayoutPanel { AutoSize = true, WrapContents = false };
                var browse = new Button { Text = "Browse...", FlatStyle = FlatStyle.Flat, AutoSize = true };
                var reset = new Button { Text = "Use default", FlatStyle = FlatStyle.Flat, AutoSize = true };
                browse.Click += delegate {
                    using (var picker = new FolderBrowserDialog {
                        Description = "Select the parent folder for Silent MultiProfile", ShowNewFolderButton = true })
                    {
                        if (parent.Text == Path.GetDirectoryName(DefaultFolder) && Directory.Exists(parent.Text))
                            picker.SelectedPath = parent.Text;
                        if (picker.ShowDialog(form) == DialogResult.OK) parent.Text = picker.SelectedPath;
                    }
                };
                reset.Click += delegate { parent.Text = Path.GetDirectoryName(DefaultFolder); };
                row.Controls.AddRange(new Control[]{ browse, reset });
                panel.Controls.Add(row);
                parent.TextChanged += delegate {
                    location.ForeColor = Color.FromArgb(183,198,225);
                    location.Text = parent.Text.TrimEnd('\\') + "\\" + Product;
                };
            }
            panel.Controls.Add(location);
            var buttons = new FlowLayoutPanel { AutoSize = true, WrapContents = false };
            var accept = new Button { Text = installed ? "Open app" : update ? "Repair or update" : "Install",
                FlatStyle = FlatStyle.Flat, BackColor = Color.FromArgb(78, 70, 207), AutoSize = true,
                Padding = new Padding(16, 5, 16, 5) };
            accept.Click += delegate {
                if (choose)
                {
                    try { Folder = Destination(parent.Text, true); }
                    catch (Exception error) {
                        location.ForeColor = Color.LightSalmon;
                        location.Text = error.Message;
                        parent.Focus();
                        return;
                    }
                }
                form.DialogResult = DialogResult.OK;
            };
            var cancel = new Button { Text = installed ? "Done" : "Cancel", FlatStyle = FlatStyle.Flat, AutoSize = true,
                DialogResult = DialogResult.Cancel, Padding = new Padding(16, 5, 16, 5) };
            buttons.Controls.AddRange(new Control[] { accept, cancel });
            panel.Controls.Add(buttons);
            form.CancelButton = cancel;
            form.AcceptButton = accept;
            form.Shown += delegate { cancel.Focus(); };
            return form.ShowDialog() == DialogResult.OK;
        }
    }

    [STAThread]
    private static int Main(string[] args)
    {
        bool test = args.Length == 1 && args[0] == "--self-test";
        if (args.Length != 0 && !test) return 2;
        try
        {
            using (var package = OpenPackage())
                if (test) return package.Length > 0 && Release.LauncherHash.Length == 64 && CheckDestinations() ? 0 : 1;
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            if (!Environment.Is64BitOperatingSystem)
                throw new PlatformNotSupportedException("The in-app workspace requires 64-bit Windows.");
            Folder = SavedFolder();
            bool update = Existing(true);
            if (!Prompt(false, update)) return 1602;
            Install(update);
            if (Prompt(true, update))
            {
                CheckPath(App);
                if (Checksum(App) != Release.LauncherHash) throw new IOException("The application changed after installation.");
                Process.Start(new ProcessStartInfo { FileName = App, WorkingDirectory = Folder, UseShellExecute = false });
            }
            return 0;
        }
        catch (Exception e)
        {
            if (!test) MessageBox.Show(e.Message, Title, MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return 1;
        }
    }
}
