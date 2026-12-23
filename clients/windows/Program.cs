using System;
using System.Diagnostics;
using System.Drawing;
using System.Net;
using System.IO;
using System.Collections.Generic;
using System.Web.Script.Serialization;
using System.Threading.Tasks;
using System.Windows.Forms;

internal static class Program
{
    internal const string Portal = "https://multiprofile.silentbot.online/";
    internal const string LoginPage = Portal + "login";
    [STAThread] static int Main(string[] args)
    {
        ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        if (args.Length == 1 && args[0] == "--self-test")
            return Verify() ? 0 : 1;
        if (args.Length == 1 && args[0] == "--check-live")
        {
            CheckResult live = Probe("api/live").GetAwaiter().GetResult();
            CheckResult ready = Probe("api/health").GetAwaiter().GetResult();
            return live.State == "available" && ready.State == "available" ? 0 : 1;
        }
        if (args.Length == 1 && args[0] == "--status")
        {
            Application.Run(new PortalWindow());
            return 0;
        }
        if (args.Length != 0) return 2;
        try { Process.Start(BrowserStart()); return 0; }
        catch (Exception ex)
        {
            if (!(ex is System.ComponentModel.Win32Exception || ex is InvalidOperationException)) throw;
            try { Process.Start(DefaultBrowserStart()); return 0; }
            catch (Exception fallback)
            {
                if (!(fallback is System.ComponentModel.Win32Exception || fallback is InvalidOperationException)) throw;
                MessageBox.Show("Could not open the Silent MultiProfile sign-in page: " + LoginPage,
                    "Silent MultiProfile", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                return 1;
            }
        }
    }

    internal sealed class CheckResult
    {
        internal string State { get; private set; }
        internal string Summary { get; private set; }
        internal CheckResult(string state, string summary) { State = state; Summary = summary; }
    }

    internal static CheckResult Classify(string path, int status, string contentType, string body)
    {
        bool isJson = contentType != null && string.Equals(contentType.Split(';')[0].Trim(),
            "application/json", StringComparison.OrdinalIgnoreCase);
        string value = null;
        if (isJson && body != null && body.Length <= 1024)
        {
            try
            {
                var record = new JavaScriptSerializer { MaxJsonLength = 1024, RecursionLimit = 4 }
                    .DeserializeObject(body) as Dictionary<string, object>;
                object statusValue;
                if (record != null && record.TryGetValue("status", out statusValue))
                    value = statusValue as string;
            }
            catch (ArgumentException) { }
            catch (InvalidOperationException) { }
        }
        if (status == 200 && ((path == "api/live" && value == "alive") ||
            (path == "api/health" && value == "ok")))
            return new CheckResult("available", "Responding (HTTP 200)");
        if (status == 503 && path == "api/health" && value == "unavailable")
            return new CheckResult("unavailable", "Not ready (HTTP 503)");
        return new CheckResult("unverified", "Gateway not verified (HTTP " + status + ")");
    }

    internal static Uri Endpoint(string path)
    {
        if (path != "api/live" && path != "api/health") throw new ArgumentException("Unsupported health endpoint.");
        return new Uri(new Uri(Portal), path);
    }

    private static CheckResult ReadResponse(string path, HttpWebResponse response)
    {
        int code = (int)response.StatusCode;
        if ((code != 200 && code != 503) || response.ContentLength > 1024 ||
            !response.ContentType.StartsWith("application/json", StringComparison.OrdinalIgnoreCase))
            return Classify(path, code, response.ContentType, null);
        using (var stream = response.GetResponseStream())
        {
            if (stream == null) return Classify(path, code, response.ContentType, null);
            byte[] bytes = new byte[1025];
            int used = 0;
            while (used < bytes.Length)
            {
                int count = stream.Read(bytes, used, bytes.Length - used);
                if (count == 0) break;
                used += count;
            }
            return Classify(path, code, response.ContentType,
                used > 1024 ? null : System.Text.Encoding.UTF8.GetString(bytes, 0, used));
        }
    }

    internal static Task<CheckResult> Probe(string path)
    {
        return Task.Run<CheckResult>(() =>
        {
            var request = (HttpWebRequest)WebRequest.Create(Endpoint(path));
            request.Method = "GET";
            request.Accept = "application/json";
            request.AllowAutoRedirect = false;
            request.UseDefaultCredentials = false;
            request.Timeout = 6000;
            request.ReadWriteTimeout = 6000;
            request.CachePolicy = new System.Net.Cache.RequestCachePolicy(System.Net.Cache.RequestCacheLevel.NoCacheNoStore);
            try
            {
                using (var response = (HttpWebResponse)request.GetResponse())
                    return ReadResponse(path, response);
            }
            catch (IOException)
            {
                return new CheckResult("unverified", "Response could not be read");
            }
            catch (WebException ex)
            {
                using (var response = ex.Response as HttpWebResponse)
                    if (response != null) try { return ReadResponse(path, response); } catch (IOException) { }
                return new CheckResult("unverified", "Network or TLS check did not complete");
            }
        });
    }

    internal static ProcessStartInfo DefaultBrowserStart()
    {
        return new ProcessStartInfo { FileName = LoginPage, UseShellExecute = true };
    }

    internal static ProcessStartInfo LoginAppStart(string edge)
    {
        return new ProcessStartInfo { FileName = edge, Arguments = "--app=\"" + LoginPage + "\"", UseShellExecute = false };
    }

    internal static ProcessStartInfo BrowserStart()
    {
        foreach (string root in new[] {
            Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),
            Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles) })
        {
            if (string.IsNullOrWhiteSpace(root)) continue;
            string edge = Path.Combine(root, "Microsoft", "Edge", "Application", "msedge.exe");
            if (File.Exists(edge)) return LoginAppStart(edge);
        }
        return DefaultBrowserStart();
    }

    private static bool Verify()
    {
        try
        {
            Endpoint("//another.invalid/"); return false;
        }
        catch (ArgumentException) {}
        using (var window = new PortalWindow())
        {
            return window.Controls.Count == 1 &&
                Endpoint("api/live").AbsoluteUri == Portal + "api/live" &&
                Endpoint("api/health").AbsoluteUri == Portal + "api/health" &&
                LoginPage == Portal + "login" && DefaultBrowserStart().FileName == LoginPage && DefaultBrowserStart().UseShellExecute &&
                LoginAppStart("edge.exe").Arguments == "--app=\"" + LoginPage + "\"" && !LoginAppStart("edge.exe").UseShellExecute &&
                Classify("api/live", 200, "application/json; charset=utf-8", "{\"status\":\"alive\"}").State == "available" &&
                Classify("api/health", 200, "application/json", "{\"status\":\"ok\"}").State == "available" &&
                Classify("api/health", 503, "application/json", "{\"status\":\"unavailable\"}").State == "unavailable" &&
                Classify("api/health", 200, "application/json", "{\"status\":\"alive\"}").State == "unverified" &&
                Classify("api/live", 200, "application/json", "{broken").State == "unverified" &&
                Classify("api/live", 200, "application/json", new string(' ', 1025)).State == "unverified" &&
                Classify("api/live", 200, "text/html", "").State == "unverified" &&
                Classify("api/live", 302, "application/json", "").State == "unverified" &&
                Classify("api/live", 404, "text/html", "").State == "unverified";
        }
    }

    private sealed class PortalWindow : Form
    {
        readonly Label live = new Label { Text = "Gateway: not checked yet", AutoSize = true };
        readonly Label ready = new Label { Text = "Readiness: not checked yet", AutoSize = true };
        readonly Button check = new Button { Text = "Check service status", AutoSize = true };
        internal PortalWindow()
        {
            Text = "Silent MultiProfile for Windows";
            MinimumSize = new Size(420, 280);
            AutoScaleMode = AutoScaleMode.Font;
            Size = new Size(520, 320);
            StartPosition = FormStartPosition.CenterScreen;
            var stack = new FlowLayoutPanel { FlowDirection = FlowDirection.TopDown, WrapContents = false,
                Dock = DockStyle.Fill, AutoScroll = true, Padding = new Padding(20) };
            stack.Controls.Add(new Label { Text = "Silent MultiProfile", AutoSize = true,
                Font = new Font(SystemFonts.MessageBoxFont.FontFamily, 16, FontStyle.Bold) });
            stack.Controls.Add(new Label { Text = "Windows companion for the Silent MultiProfile web portal.",
                MaximumSize = new Size(420, 0), AutoSize = true });
            var open = new Button { Text = "Open sign-in page", AutoSize = true };
            open.Click += delegate
            {
                try { Process.Start(BrowserStart()); }
                catch (Exception ex)
                {
                    if (!(ex is System.ComponentModel.Win32Exception || ex is InvalidOperationException)) throw;
                    MessageBox.Show(this, "Windows could not open your default browser. Use " + LoginPage,
                        Text, MessageBoxButtons.OK, MessageBoxIcon.Warning);
                }
            };
            check.Click += async delegate
            {
                check.Enabled = false;
                live.Text = "Gateway: checking...";
                ready.Text = "Readiness: checking...";
                try
                {
                    var results = await Task.WhenAll(Probe("api/live"), Probe("api/health"));
                    if (IsDisposed || Disposing) return;
                    live.Text = "Gateway: " + results[0].Summary;
                    ready.Text = "Readiness: " + results[1].Summary;
                }
                finally { if (!IsDisposed && !Disposing) check.Enabled = true; }
            };
            stack.Controls.Add(open);
            stack.Controls.Add(check);
            stack.Controls.Add(live);
            stack.Controls.Add(ready);
            stack.Controls.Add(new Label { Text = "Health checks do not verify login or email delivery.",
                MaximumSize = new Size(420, 0), AutoSize = true });
            Controls.Add(stack);
        }
    }
}
