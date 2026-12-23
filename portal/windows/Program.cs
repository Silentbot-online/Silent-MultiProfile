using System;
using System.Diagnostics;
using System.Drawing;
using System.Net;
using System.IO;
using System.Collections.Generic;
using System.Web.Script.Serialization;
using System.Threading.Tasks;
using System.Windows.Forms;

[assembly: System.Reflection.AssemblyTitle("Silent MultiProfile for Windows")]
[assembly: System.Reflection.AssemblyVersion("1.1.0.0")]
[assembly: System.Reflection.AssemblyFileVersion("1.1.0.0")]

internal static class Program
{
    internal const string Portal = "https://multiprofile.silentbot.online/";
    [STAThread] static int Main(string[] args)
    {
        ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        if (args.Length==2 && args[0]=="--check-packages")
        {
            var result=BrowserPackages.Run(args[1],"Check").GetAwaiter().GetResult();
            Console.WriteLine(result.Message);
            return result.Success?0:result.Unavailable?3:1;
        }
        if (args.Length==0 || (args.Length==1 && (args[0]=="--test-shell" || args[0]=="--self-test" || args[0]=="--test-profile-storage")))
        {
            try { EmbeddedSdk.Initialize(args.Length==1); }
            catch (Exception e) {
                Console.WriteLine("SDK initialization failed: "+e.GetType().Name+" "+e.HResult);
                if (args.Length==0) MessageBox.Show("Could not load the verified desktop components. Check your local application data permissions and repair the installation.","Silent MultiProfile");
                return 1;
            }
        }
        if (args.Length == 1 && args[0] == "--self-test")
        {
            try
            {
                bool passed = Verify();
                Console.WriteLine(passed ? "PASS Windows offline self-tests" : "FAIL Windows offline self-tests");
                return passed ? 0 : 1;
            }
            catch (Exception e) { Console.WriteLine("Offline self-test could not finish: " + e.GetType().Name); return 1; }
        }
        if (args.Length == 1 && args[0] == "--list-browsers")
        {
            var installed = Browser.Detect();
            foreach (var browser in installed) Console.WriteLine(browser.ToString());
            return installed.Count == 0 ? 3 : 0;
        }
        if (args.Length == 1 && args[0] == "--check-live")
        {
            CheckResult live = Probe("api/live").GetAwaiter().GetResult();
            CheckResult ready = Probe("api/health").GetAwaiter().GetResult();
            return live.State == "available" && ready.State == "available" ? 0 : 1;
        }
        if (args.Length != 0 && (args.Length!=1 || args[0]!="--test-shell" && args[0]!="--test-profile-storage")) return 2;
        return StartDesktop(args.Length==1,args.Length==1 && args[0]=="--test-profile-storage");
    }

    [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.NoInlining)]
    private static int StartDesktop(bool check,bool storageTest)
    {
        using(var desktop=new DesktopShell(check,storageTest))
        {
            Application.Run(desktop);
            return check?desktop.TestResult:0;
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
                else if (record != null && record.TryGetValue("ok", out statusValue) && statusValue is bool)
                    value = (bool)statusValue ? (path == "api/live" ? "alive" : "ok") : "unavailable";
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

    internal static ProcessStartInfo BrowserStart(string suffix = "")
    {
        if (suffix != "" && suffix != "dashboard" && suffix != "dashboard/profiles" && suffix != "dashboard/devices" &&
            suffix != "register" && suffix != "forgot-password" && suffix != "terms" && suffix != "privacy" && suffix != "downloads") throw new ArgumentException("Unsupported portal destination.");
        return new ProcessStartInfo { FileName = Portal + suffix, UseShellExecute = true };
    }

    private static bool Verify()
    {
        try
        {
            Endpoint("//another.invalid/"); return false;
        }
        catch (ArgumentException) {}
        {
            return DesktopShell.SelfTest() && BrowserPackages.SelfTest() && EmbeddedSdk.Notices().Length>100 &&
                PortalClient.SelfTest() && Browser.SelfTest() && AndroidDevices.SelfTest() &&
                BrowserStart("dashboard/devices").FileName == Portal + "dashboard/devices" &&
                Endpoint("api/live").AbsoluteUri == Portal + "api/live" &&
                Endpoint("api/health").AbsoluteUri == Portal + "api/health" &&
                BrowserStart().FileName == Portal && BrowserStart().UseShellExecute &&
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

}
