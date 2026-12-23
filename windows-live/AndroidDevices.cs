using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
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
            var output = listing.StandardOutput.ReadToEndAsync();
            if (!listing.WaitForExit(8000))
            {
                if (!listing.HasExited) listing.Kill();
                throw new TimeoutException();
            }
            if (listing.ExitCode != 0 || !output.Wait(1000)) throw new InvalidOperationException();
            return Names(output.Result);
        }
    }

    private static string Find(out List<string> names)
    {
        names = new List<string>();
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
            }
            catch (Exception e)
            {
                if (!(e is IOException || e is UnauthorizedAccessException || e is ArgumentException ||
                    e is InvalidOperationException || e is TimeoutException || e is NotSupportedException ||
                    e is System.ComponentModel.Win32Exception || e is System.Security.SecurityException ||
                    e is System.Security.Cryptography.CryptographicException || e is AggregateException)) throw;
            }
        }
        return null;
    }

    internal static bool SelfTest()
    {
        var names = Names("Pixel_8_API_35\r\nPixel_8_API_35\nSmall.Tablet-1\nINFO | initializing\n");
        if (names.Count != 2 || names[0] != "Pixel_8_API_35" || names[1] != "Small.Tablet-1") return false;
        foreach (var value in new[] { "", "..", "-flag", @"a\b", "name --arg", "a\n", "a\"b", new string('x',129) })
            if (IsName(value)) return false;
        return true;
    }

    internal static void Show(IWin32Window owner)
    {
        using (var dialog = new Form { Text = "Android virtual devices", StartPosition = FormStartPosition.CenterParent,
            MinimizeBox = false, MaximizeBox = false, AutoScaleMode = AutoScaleMode.Font, MinimumSize = new Size(480, 405),
            ClientSize = new Size(540, 385) })
        {
            var stack = new FlowLayoutPanel { Dock = DockStyle.Fill, Padding = new Padding(15), AutoScroll = true,
                FlowDirection = FlowDirection.TopDown, WrapContents = false };
            var info = new Label { Text = "Checking the local Android SDK...", AutoSize = true, MaximumSize = new Size(445, 0) };
            var select = new ComboBox { Width = 398, DropDownStyle = ComboBoxStyle.DropDownList, Enabled = false,
                AccessibleName = "Existing Android virtual device" };
            var start = new Button { Text = "Start selected device", AutoSize = true, Enabled = false };
            var reload = new Button { Text = "Refresh devices", AutoSize = true };
            var close = new Button { Text = "Close", AutoSize = true, DialogResult = DialogResult.Cancel };
            var actions = new FlowLayoutPanel { AutoSize = true };
            actions.Controls.AddRange(new Control[] { start, reload, close });
            var guide = new Label { AutoSize = true, MaximumSize = new Size(445,0), Text =
                "After Android boots, open its browser and sign in at multiprofile.silentbot.online. " +
                "Select your profile in Devices. Use a separate virtual device for each independent Android storage area." };
            var resources = new TextBox { Multiline = true, ReadOnly = true, Width = 398, Height = 54,
                AccessibleName = "Official Android Studio setup links", Text =
                "https://developer.android.com/studio\r\nhttps://developer.android.com/studio/run/managing-avds" };
            stack.Controls.AddRange(new Control[] { info, select, actions, guide, resources });
            dialog.Controls.Add(stack);
            dialog.CancelButton = close;
            string path = null;
            EventHandler refresh = async delegate {
                if (!reload.Enabled) return;
                reload.Enabled = start.Enabled = select.Enabled = false;
                select.Items.Clear();
                info.Text = "Checking the local Android SDK...";
                try
                {
                    List<string> names = null;
                    path = await Task.Run(() => Find(out names));
                    if (dialog.IsDisposed) return;
                    if (path == null) { info.Text = "No verified virtual devices available. " + Setup; return; }
                    foreach (string device in names) select.Items.Add(device);
                    select.SelectedIndex = 0;
                    info.Text = "Choose an existing device. Its apps and data remain on this computer.";
                    start.Enabled = select.Enabled = true;
                }
                catch (Exception) { if (!dialog.IsDisposed) info.Text = Setup; }
                finally { if (!dialog.IsDisposed) reload.Enabled = true; }
            };
            dialog.Shown += refresh;
            reload.Click += refresh;
            start.Click += async delegate {
                string name = select.SelectedItem as string;
                string exe = path;
                if (!IsName(name) || exe == null || MessageBox.Show(dialog, "Start " + name +
                    " using its existing local storage?", "Start Android virtual device",
                    MessageBoxButtons.YesNo, MessageBoxIcon.Question, MessageBoxDefaultButton.Button2) != DialogResult.Yes) return;
                reload.Enabled = select.Enabled = start.Enabled = false;
                info.Text = "Checking the selected device...";
                try
                {
                    var available = await Task.Run(() => ListDevices(exe));
                    if (dialog.IsDisposed) return;
                    if (!available.Contains(name)) { info.Text = "Device unavailable. Refresh the list."; return; }
                    using (var process = Start(exe, name))
                        info.Text = "Start requested for " + name + ". Check the emulator window for boot status.";
                }
                catch (Exception) { if (!dialog.IsDisposed) info.Text = "Start failed. " + Setup; }
                finally { if (!dialog.IsDisposed) reload.Enabled = true; }
            };
            dialog.ShowDialog(owner);
        }
    }
}
