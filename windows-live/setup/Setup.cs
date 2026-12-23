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
    private static readonly string Folder = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", Product);
    private static readonly string App = Path.Combine(Folder, Launcher);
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

    // Only normal local paths under known user folders are supported. Fail closed on inaccessible ancestors.
    private static void CheckPath(string path)
    {
        if (String.IsNullOrWhiteSpace(path) || !Path.IsPathRooted(path) ||
            path.StartsWith(@"\\", StringComparison.Ordinal) || Path.GetFullPath(path) != path)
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

    private static void CheckLink()
    {
        if (!File.Exists(Shortcut)) return;
        dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell", true));
        dynamic link = shell.CreateShortcut(Shortcut);
        if (!String.Equals((string)link.TargetPath, App, StringComparison.OrdinalIgnoreCase) ||
            !String.IsNullOrEmpty((string)link.Arguments))
            throw new IOException("The Start menu shortcut belongs to another app. Setup has left it in place.");
    }

    private static bool Existing()
    {
        CheckPath(App);
        CheckPath(Shortcut);
        int state = MsiQueryProductStateW(ProductCode);
        string marker = Registry.GetValue(Key, "LauncherHash", null) as string;
        if (state == -1 && marker == null && !File.Exists(App) && !File.Exists(Shortcut) &&
            !Directory.Exists(Folder) && !File.Exists(Folder)) return false;
        if (state != 5 || String.IsNullOrEmpty(marker) ||
            (File.Exists(App) && !String.Equals(Checksum(App), marker, StringComparison.Ordinal)))
            throw new IOException("Setup could not confirm ownership of the current installation. Close the companion and review Installed apps and the destination folder before retrying.\n" + Folder);
        CheckLink();
        return true;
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
        try
        {
            using (var source = OpenPackage())
            using (var file = File.Open(package, FileMode.CreateNew, FileAccess.Write, FileShare.None))
                source.CopyTo(file);
            using (var file = File.Open(package, FileMode.Open, FileAccess.Read, FileShare.Read))
            {
                if (Digest(file) != Release.PackageHash) throw new InvalidDataException("The Windows Installer file failed verification.");
                string args = "/i \"" + package + "\" /passive /norestart" +
                    (update ? " REINSTALL=ALL REINSTALLMODE=vamus" : "");
                using (var process = Process.Start(new ProcessStartInfo {
                    FileName = Path.Combine(Environment.SystemDirectory, "msiexec.exe"), Arguments = args,
                    UseShellExecute = false, WorkingDirectory = staging
                }))
                {
                    process.WaitForExit();
                    if (process.ExitCode == 3010) throw new IOException("Windows requires a restart. Restart Windows before opening the companion.");
                    if (process.ExitCode == 1602) throw new OperationCanceledException("Installation was cancelled.");
                    if (process.ExitCode != 0) throw new IOException("Windows Installer returned " + process.ExitCode +
                        ". Close the companion, check Windows installation permissions and try again.");
                }
            }
        }
        finally
        {
            try { File.Delete(package); Directory.Delete(staging, false); }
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
            panel.Controls.Add(new Label { AutoSize = true, MaximumSize = new Size(450, 0), Margin = new Padding(3, 16, 3, 20),
                ForeColor = Color.FromArgb(183, 198, 225), Text = Folder });
            var buttons = new FlowLayoutPanel { AutoSize = true, WrapContents = false };
            var accept = new Button { Text = installed ? "Open app" : update ? "Repair or update" : "Install",
                FlatStyle = FlatStyle.Flat, BackColor = Color.FromArgb(78, 70, 207), AutoSize = true,
                DialogResult = DialogResult.OK, Padding = new Padding(16, 5, 16, 5) };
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
                if (test) return package.Length > 0 && Release.LauncherHash.Length == 64 ? 0 : 1;
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            if (!Environment.Is64BitOperatingSystem)
                throw new PlatformNotSupportedException("The in-app workspace requires 64-bit Windows.");
            bool update = Existing();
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
