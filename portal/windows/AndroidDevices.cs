using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Windows.Forms;

// This picker belongs to the local Windows user. There is no remote launch API.
internal static class AndroidDevices
{
    private const string Setup = "Install Android Emulator in Android Studio's SDK Manager. " +
        "From the welcome screen choose More Actions > Virtual Device Manager and create a device. " +
        "Use Device Manager directly if the SDK cannot be verified.";

    private static bool IsName(string name)
    {
        return name != null && Regex.IsMatch(name, @"\A[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}\z");
    }

    private static List<string> Names(string text)
    {
        var names = new List<string>();
        foreach (var line in text.Split(new[] { '\n', '\r' }, StringSplitOptions.RemoveEmptyEntries))
        {
            if (IsName(line) && !names.Contains(line)) names.Add(line);
            if (names.Count == 512) break;
        }
        return names;
    }

    private static IEnumerable<string> Roots()
    {
        yield return Environment.GetEnvironmentVariable("ANDROID_HOME");
        yield return Environment.GetEnvironmentVariable("ANDROID_SDK_ROOT");
        yield return @"D:\Android\Sdk";
        string local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        if (!String.IsNullOrEmpty(local)) yield return Path.Combine(local, "Android", "Sdk");
    }

    // Read metadata only from the selected local AVD under the configured root.
    // A descriptor may refer to a custom location. Never follow such a path.
    private const int Limit = 65536;
    private const string Unknown = "Configuration details unavailable. Check this device in Android Studio.";

    private static string AvdRoot()
    {
        string root = Environment.GetEnvironmentVariable("ANDROID_AVD_HOME");
        if (!String.IsNullOrWhiteSpace(root)) return root;
        root = Environment.GetEnvironmentVariable("ANDROID_EMULATOR_HOME");
        if (String.IsNullOrWhiteSpace(root)) root = Environment.GetEnvironmentVariable("ANDROID_USER_HOME");
        if (String.IsNullOrWhiteSpace(root))
        {
            root = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
            if (String.IsNullOrWhiteSpace(root)) return null;
            root = Path.Combine(root, ".android");
        }
        return Path.Combine(root, "avd");
    }

    private static string ReadLocal(string path)
    {
        Browser.ValidatePath(path);
        using (var file = File.Open(path, FileMode.Open, FileAccess.Read, FileShare.Read))
        {
            if (file.Length > Limit) throw new InvalidDataException();
            var bytes = new byte[(int)file.Length];
            int n = 0;
            while (n < bytes.Length)
            {
                int read = file.Read(bytes, n, bytes.Length - n);
                if (read == 0) throw new EndOfStreamException();
                n += read;
            }
            return Encoding.UTF8.GetString(bytes).TrimStart('\uFEFF');
        }
    }

    private static string Value(string ini, string key)
    {
        string found = null;
        using (var reader = new StringReader(ini))
        {
            string line;
            while ((line = reader.ReadLine()) != null)
            {
                int split = line.IndexOf('=');
                if (split < 0 || line.Substring(0, split).Trim() != key) continue;
                if (found != null) return "";
                found = line.Substring(split + 1).Trim();
            }
        }
        return found ?? "";
    }

    private static int Number(string raw, int min, int max)
    {
        int number;
        return Regex.IsMatch(raw, @"\A[0-9]{1,6}\z") &&
            Int32.TryParse(raw, NumberStyles.None, CultureInfo.InvariantCulture, out number) &&
            number >= min && number <= max ? number : 0;
    }

    private static string Describe(string config, string target)
    {
        if (config.Length > Limit || config.IndexOf('\0') >= 0) return Unknown;
        var parts = new List<string>();
        string image = Value(config, "image.sysdir.1").Replace('\\', '/');
        var api = Regex.Match(image, @"\Asystem-images/android-([0-9]{1,3})(?:-ext[0-9]+)?/");
        if (!api.Success) api = Regex.Match(target, @"\Aandroid-([0-9]{1,3})\z");
        int level = Number(api.Groups[1].Value, 1, 999);
        if (level > 0) parts.Add("Android API " + level);
        int width = Number(Value(config, "hw.lcd.width"), 1, 32768);
        int height = Number(Value(config, "hw.lcd.height"), 1, 32768);
        if (width > 0 && height > 0) parts.Add(width + " x " + height + " px");
        int ram = Number(Value(config, "hw.ramSize"), 1, 524288);
        if (ram > 0) parts.Add(ram + " MB RAM");
        return parts.Count > 0 ? String.Join("   |   ", parts) : Unknown;
    }

    private static string Details(string name)
    {
        if (!IsName(name)) return Unknown;
        try
        {
            string root = AvdRoot();
            if (root == null || !Regex.IsMatch(root, @"\A[A-Za-z]:[\\/]") || root.IndexOf(':', 2) >= 0)
                return Unknown;
            root = Path.GetFullPath(root);
            string part = Path.GetPathRoot(root);
            // Validate the root downwards before traversing a possible junction.
            if (new DriveInfo(part).DriveType != DriveType.Fixed) return Unknown;
            foreach (var segment in root.Substring(part.Length).Split('\\'))
            {
                if (segment.Length == 0) continue;
                part = Path.Combine(part, segment);
                if ((File.GetAttributes(part) & FileAttributes.ReparsePoint) != 0) return Unknown;
            }
            string descriptor = ReadLocal(Path.Combine(root, name + ".ini"));
            string folder = Path.Combine(root, name + ".avd");
            if (!String.Equals(folder, Value(descriptor, "path").Replace('/', '\\'),
                    StringComparison.OrdinalIgnoreCase)) return Unknown;
            Browser.ValidatePath(folder);
            return Describe(ReadLocal(Path.Combine(folder, "config.ini")), Value(descriptor, "target"));
        }
        catch (Exception e)
        {
            if (!(e is IOException || e is InvalidDataException || e is ArgumentException ||
                e is UnauthorizedAccessException || e is NotSupportedException ||
                e is System.Security.SecurityException)) throw;
            return Unknown;
        }
    }

    private static Process Start(string path, string name)
    {
        bool list = name == null;
        if (!list && !IsName(name)) throw new ArgumentException("Invalid device name.");
        Browser.ValidatePath(path);
        using (var locked = File.Open(path, FileMode.Open, FileAccess.Read, FileShare.Read))
        {
            if (!Browser.TrustedPublisher(path, locked, "Google LLC")) throw new UnauthorizedAccessException();
            var meta = FileVersionInfo.GetVersionInfo(path);
            if (!String.IsNullOrEmpty(meta.OriginalFilename) &&
                !String.Equals(meta.OriginalFilename, "emulator.exe", StringComparison.OrdinalIgnoreCase))
                throw new UnauthorizedAccessException();
            var process = Process.Start(new ProcessStartInfo {
                FileName = path, WorkingDirectory = Path.GetDirectoryName(path), UseShellExecute = false,
                Arguments = list ? "-list-avds" : "-avd " + name,
                RedirectStandardOutput = list, CreateNoWindow = true
            });
            if (process == null) throw new InvalidOperationException();
            return process;
        }
    }

    private static List<string> ListDevices(string path)
    {
        using (var listing = Start(path, null))
        {
            var buffer = new char[Limit + 1];
            var output = listing.StandardOutput.ReadBlockAsync(buffer, 0, buffer.Length);
            if (!listing.WaitForExit(8000) || !output.Wait(1000)) throw new TimeoutException();
            if (listing.ExitCode != 0 || output.Result > Limit) throw new InvalidOperationException();
            return Names(new string(buffer, 0, output.Result));
        }
    }

    private static string Find(out List<string> names, out string message)
    {
        names = new List<string>();
        message = "Android Emulator was not found. " + Setup;
        bool empty = false;
        var checkedPaths = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (string root in Roots())
        {
            if (String.IsNullOrWhiteSpace(root) || !Regex.IsMatch(root, @"\A[A-Za-z]:[\\/]")) continue;
            try
            {
                var path = Path.GetFullPath(Path.Combine(root, "emulator", "emulator.exe"));
                if (!checkedPaths.Add(path) || !File.Exists(path)) continue;
                names = ListDevices(path);
                if (names.Count > 0) return path;
                empty = true;
            }
            catch (Exception e)
            {
                if (!(e is IOException || e is UnauthorizedAccessException || e is ArgumentException ||
                    e is InvalidOperationException || e is TimeoutException || e is NotSupportedException ||
                    e is System.ComponentModel.Win32Exception || e is System.Security.SecurityException ||
                    e is System.Security.Cryptography.CryptographicException || e is AggregateException)) throw;
                message = e is TimeoutException ? "Discovery timed out. Close any SDK setup in progress, then refresh."
                    : "The Android SDK could not be verified or queried. Use Android Studio Device Manager.";
            }
        }
        if (empty) message = "No existing devices found. Create a virtual device in Android Studio, then refresh.";
        return null;
    }

    internal static bool SelfTest()
    {
        var names = Names("Pixel_8_API_35\r\nPixel_8_API_35\nSmall.Tablet-1\nINFO | initializing\n");
        if (names.Count != 2 || names[0] != "Pixel_8_API_35" || names[1] != "Small.Tablet-1") return false;
        foreach (var value in new[] { "", "..", "-flag", @"a\b", "name --arg", "a\n", "a\"b", new string('x',129) })
            if (IsName(value)) return false;
        string config = "image.sysdir.1=system-images\\android-35\\google_apis\\x86_64\\\r\n" +
            "hw.lcd.width = 1080\nhw.lcd.height=2400\nhw.ramSize=4096\nprivate=secret";
        if (Describe(config, "android-34") != "Android API 35   |   1080 x 2400 px   |   4096 MB RAM" ||
            Describe("hw.lcd.width=1080\nhw.ramSize=42 private", "android-33") != "Android API 33" ||
            Describe("hw.ramSize=512\nhw.ramSize=2048", "") != Unknown ||
            Describe("hw.lcd.width=-1\nhw.lcd.height=999999\nhw.ramSize=0", "android-1-private") != Unknown ||
            Describe(new string('x', Limit + 1), "android-35") != Unknown ||
            Describe("name=private\0\nhw.ramSize=1234", "") != Unknown) return false;
        return true;
    }

    internal static void Show(IWin32Window owner)
    {
        using (var dialog = new Form { Text = "Android virtual devices", StartPosition = FormStartPosition.CenterParent,
            MinimizeBox = false, MaximizeBox = false, AutoScaleMode = AutoScaleMode.Font,
            MinimumSize = new Size(440, 390), ClientSize = new Size(572, 512), BackColor = Color.White,
            ForeColor = Color.FromArgb(25, 36, 71) })
        using (var monitor = new Timer { Interval = 1000 })
        {
            var stack = new FlowLayoutPanel { Dock = DockStyle.Fill, Padding = new Padding(18), AutoScroll = true,
                FlowDirection = FlowDirection.TopDown, WrapContents = false };
            var title = new Label { Text = "Android Emulator   /   Local devices", AutoSize = true,
                ForeColor = Color.FromArgb(49, 57, 142), Padding = new Padding(0, 4, 0, 8) };
            var info = new Label { Text = "Checking the local Android SDK...", AutoSize = true,
                MaximumSize = new Size(498, 0), UseMnemonic = false, AccessibleName = "Device status" };
            var progress = new ProgressBar { Width = 490, Height = 6, Style = ProgressBarStyle.Marquee,
                AccessibleName = "Checking Android devices" };
            var select = new ComboBox { Width = 490, DropDownStyle = ComboBoxStyle.DropDownList, Enabled = false,
                AccessibleName = "Existing Android virtual device", Margin = new Padding(3, 12, 3, 6) };
            var details = new Label { AutoSize = true, MaximumSize = new Size(498, 0),
                BackColor = Color.FromArgb(238, 240, 255), Padding = new Padding(10),
                Text = "Select a device to see its configured hardware.", AccessibleName = "Saved device configuration" };
            var start = new Button { Text = "Start selected device", AutoSize = true, Enabled = false,
                BackColor = Color.FromArgb(72, 69, 200), ForeColor = Color.White, FlatStyle = FlatStyle.Flat };
            var reload = new Button { Text = "Refresh devices", AutoSize = true };
            var close = new Button { Text = "Close", AutoSize = true, DialogResult = DialogResult.Cancel };
            var actions = new FlowLayoutPanel { AutoSize = true, MaximumSize = new Size(498, 0),
                Margin = new Padding(0, 10, 0, 10) };
            actions.Controls.AddRange(new Control[] { start, reload, close });
            var guide = new Label { AutoSize = true, MaximumSize = new Size(498,0), Text =
                "Android opens in its own window. After it boots, sign in at multiprofile.silentbot.online " +
                "inside Android and assign a profile in Devices. Use a separate virtual device for independent storage.\r\n\r\n" +
                "Close this panel to return to your workspace. Closing the panel does not stop Android." };
            var resources = new TextBox { Multiline = true, ReadOnly = true, Width = 490, Height = 58,
                AccessibleName = "Official Android Studio setup links", Text =
                "https://developer.android.com/studio\r\nhttps://developer.android.com/studio/run/managing-avds" };
            stack.Controls.AddRange(new Control[] { title, info, progress, select, details, actions, guide, resources });
            dialog.Controls.Add(stack);
            dialog.CancelButton = close;
            string path = null;
            int revision = 0;
            Process launcher = null;
            Action<bool> busy = delegate(bool working) {
                progress.Visible = working;
                reload.Enabled = !working && launcher == null;
                select.Enabled = reload.Enabled && select.Items.Count > 0;
                start.Enabled = select.Enabled && select.SelectedIndex >= 0;
            };
            select.SelectedIndexChanged += async delegate {
                int token = ++revision;
                string name = select.SelectedItem as string;
                start.Enabled = select.Enabled && IsName(name);
                if (!IsName(name)) return;
                details.Text = "Reading saved configuration...";
                string summary;
                try { summary = await Task.Run(() => Details(name)); }
                catch (Exception) { summary = Unknown; }
                if (token == revision && !dialog.IsDisposed) details.Text = summary;
            };
            EventHandler refresh = async delegate {
                if (!reload.Enabled) return;
                busy(true);
                ++revision;
                path = null;
                select.Items.Clear();
                details.Text = "Choose a device to see its configured hardware.";
                info.Text = "Checking the local Android SDK...";
                try
                {
                    List<string> names = null;
                    string message = null;
                    path = await Task.Run(() => Find(out names, out message));
                    if (dialog.IsDisposed || !dialog.Visible) return;
                    if (path == null) { info.Text = message; return; }
                    foreach (string device in names) select.Items.Add(device);
                    select.SelectedIndex = 0;
                    info.Text = names.Count + " local device(s) found. Check your selection before starting.";
                }
                catch (Exception) { if (!dialog.IsDisposed) info.Text = Setup; }
                finally { if (!dialog.IsDisposed) busy(false); }
            };
            dialog.Shown += refresh;
            reload.Click += refresh;
            monitor.Tick += delegate {
                if (launcher == null) return;
                try
                {
                    if (!launcher.HasExited) return;
                    int code = launcher.ExitCode;
                    info.Text = code == 0
                        ? "Launcher exited. Check the emulator window to see whether Android is still running."
                        : "Launcher exited with code " + code + ". Check Device Manager for an active device or startup error.";
                }
                catch (Exception) { info.Text = "Launch status unavailable. Check Android Studio Device Manager."; }
                monitor.Stop();
                launcher.Dispose();
                launcher = null;
                busy(false);
            };
            start.Click += async delegate {
                string name = select.SelectedItem as string;
                string exe = path;
                if (!IsName(name) || exe == null || launcher != null || MessageBox.Show(dialog, "Start " + name +
                    " using its existing local storage?", "Start Android virtual device",
                    MessageBoxButtons.YesNo, MessageBoxIcon.Question, MessageBoxDefaultButton.Button2) != DialogResult.Yes) return;
                busy(true);
                info.Text = "Checking the selected device...";
                try
                {
                    var available = await Task.Run(() => ListDevices(exe));
                    if (dialog.IsDisposed || !dialog.Visible) return;
                    if (!available.Contains(name)) { info.Text = "Device unavailable. Refresh the list."; return; }
                    launcher = Start(exe, name);
                    info.Text = "Launcher started for " + name + ". Check the emulator window for Android boot status.";
                    monitor.Start();
                }
                catch (TimeoutException) { if (!dialog.IsDisposed) info.Text = "Device check timed out. Refresh and retry."; }
                catch (Exception) { if (!dialog.IsDisposed) info.Text = "Start failed. " + Setup; }
                finally { if (!dialog.IsDisposed) busy(false); }
            };
            try { dialog.ShowDialog(owner); }
            finally
            {
                ++revision;
                monitor.Stop();
                if (launcher != null) launcher.Dispose();
            }
        }
    }
}
