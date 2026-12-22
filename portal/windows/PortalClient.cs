using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Net;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

internal sealed class PortalProblem : Exception
{
    internal bool EndSession { get; private set; }
    internal bool RetryCode { get; private set; }
    internal PortalProblem(string message, bool end = false, bool retryCode = false) : base(message)
    { EndSession = end; RetryCode = retryCode; }
}

internal sealed class PortalClient
{
    internal sealed class Member
    {
        public long id { get; set; }
        public string name { get; set; }
    }
    internal sealed class Profile
    {
        public long id { get; set; }
        public string name { get; set; }
        public string homepage { get; set; }
        public string browser { get; set; }
        public string os { get; set; }
        public string device_type { get; set; }
        public override string ToString() { return "P-" + id.ToString("D4",CultureInfo.InvariantCulture) + "   " + Display(name); }
    }
    internal sealed class Device
    {
        public string id { get; set; }
        public bool current { get; set; }
        public long? profileId { get; set; }
        public string label { get; set; }
    }
    private sealed class Response
    {
        public bool ok { get; set; }
        public bool requiresSecondFactor { get; set; }
        public Member user { get; set; }
        public Profile[] profiles { get; set; }
        public Device[] devices { get; set; }
    }
    internal Member Account { get; private set; }
    internal Profile[] Saved { get; private set; }
    internal Device Here { get; private set; }
    private CookieContainer cookies = new CookieContainer();
    private static readonly Uri Site = new Uri(Program.Portal);
    private const int Maximum = 4194304;

    internal PortalClient() { Clear(); }
    internal void Clear()
    {
        Account = null;
        Here = null;
        Saved = new Profile[0];
        cookies = new CookieContainer();
    }
    internal static string Display(string text)
    {
        return Regex.Replace(text ?? "", @"[\p{Cc}\p{Cf}]", " ");
    }
    private static JavaScriptSerializer Json()
    {
        return new JavaScriptSerializer { MaxJsonLength = Maximum, RecursionLimit = 16 };
    }
    internal static Uri Endpoint(string path, string verb)
    {
        if ((verb == "GET" && (path == "me" || path == "profiles" || path == "devices")) ||
            (verb == "POST" && (path == "login" || path == "logout")) ||
            (verb == "PUT" && path == "devices/current/profile"))
            return new Uri(Site, "api/" + path);
        throw new ArgumentException("Unsupported operation.");
    }
    private string RequireCookie(string key)
    {
        var item = cookies.GetCookies(Site)[key];
        if (item == null || !item.Secure || item.Path != "/" || item.Domain != Site.Host ||
            (key == "__Host-smp_sid" && !item.HttpOnly) || !Regex.IsMatch(item.Value, "^[a-f0-9]{64}$"))
            throw new PortalProblem("The secure session is unavailable. Sign in again.", true);
        return item.Value;
    }
    private static PortalProblem Fault(string path, int status, bool codeSent = false)
    {
        if (path == "login" && codeSent && status == 403)
            return new PortalProblem("Sign-in was declined. Try a fresh authenticator code or an unused recovery code.", true, true);
        if (status == 401) return new PortalProblem(path == "login" ?
            "Check your email and password." : "This session ended. Sign in again.", true);
        if (status == 403) return new PortalProblem(path == "login" ?
            "Check your email verification or contact support." : "Sign in again to authorize this request.", true);
        if (status == 404) return new PortalProblem("That record is no longer available. Refresh your profiles.");
        if (status == 429) return new PortalProblem("Too many requests. Wait a minute before trying again.");
        return new PortalProblem("The portal could not complete this request. Try again later.");
    }
    private Task<Response> Request(string path, string verb = "GET", object body = null, bool codeSent = false)
    {
        var request = (HttpWebRequest)WebRequest.Create(Endpoint(path, verb));
        request.Method = verb;
        request.UserAgent = "SilentMultiProfile/1.1 (Windows NT 10.0)";
        request.Accept = "application/json";
        request.CookieContainer = cookies;
        request.AllowAutoRedirect = false;
        request.UseDefaultCredentials = false;
        request.Timeout = request.ReadWriteTimeout = 12000;
        request.CachePolicy = new System.Net.Cache.RequestCachePolicy(System.Net.Cache.RequestCacheLevel.NoCacheNoStore);
        request.Headers["Origin"] = Site.GetLeftPart(UriPartial.Authority);
        if (path != "login")
        {
            if (Account == null) throw new PortalProblem("Sign in first.", true);
            RequireCookie("__Host-smp_sid");
            request.Headers["X-Portal-Account"] = Account.id.ToString(CultureInfo.InvariantCulture);
            if (verb != "GET") request.Headers["X-CSRF-Token"] = RequireCookie("__Host-smp_csrf");
        }
        return Task.Run(() =>
        {
            try
            {
                if (verb != "GET")
                {
                    byte[] buffer = Encoding.UTF8.GetBytes(Json().Serialize(body ?? new object()));
                    try
                    {
                        request.ContentType = "application/json; charset=utf-8";
                        request.ContentLength = buffer.Length;
                        using (var output = request.GetRequestStream()) output.Write(buffer, 0, buffer.Length);
                    }
                    finally { Array.Clear(buffer, 0, buffer.Length); }
                }
                using (var response = (HttpWebResponse)request.GetResponse())
                {
                    if ((int)response.StatusCode != 200 ||
                        !String.Equals(response.ContentType.Split(';')[0].Trim(), "application/json", StringComparison.OrdinalIgnoreCase) ||
                        response.ContentLength > Maximum) throw Fault(path, (int)response.StatusCode);
                    using (var input = response.GetResponseStream())
                    using (var data = new MemoryStream())
                    {
                        var buffer = new byte[8192];
                        int count;
                        while ((count = input.Read(buffer, 0, buffer.Length)) != 0)
                        {
                            if (data.Length + count > Maximum) throw Fault(path, 413);
                            data.Write(buffer, 0, count);
                        }
                        var result = Json().Deserialize<Response>(Encoding.UTF8.GetString(data.ToArray()));
                        if (result == null) throw Fault(path, 500);
                        return result;
                    }
                }
            }
            catch (WebException e)
            {
                using (var response = e.Response as HttpWebResponse)
                {
                    if (response != null) throw Fault(path, (int)response.StatusCode,codeSent);
                    throw new PortalProblem("Connection failed. Check your network and try again.");
                }
            }
        });
    }
    internal enum LoginResult { Challenge, SignedIn }
    private static object LoginBody(string email, string password, string code)
    {
        if (code == null) return new {email, password};
        if (String.IsNullOrWhiteSpace(code) || code.Length > 80)
            throw new PortalProblem("Enter an authenticator or recovery code.", true, true);
        return new {email, password, code = code.Trim()};
    }
    private LoginResult AcceptLogin(Response result, bool codeSent)
    {
        if (result.requiresSecondFactor)
        {
            Clear();
            if (result.user != null) throw Fault("login", 500);
            if (codeSent) throw Fault("login", 403, true);
            return LoginResult.Challenge;
        }
        if (!result.ok || result.user == null || result.user.id <= 0) throw Fault("login", 500);
        RequireCookie("__Host-smp_sid");
        RequireCookie("__Host-smp_csrf");
        Account = result.user;
        return LoginResult.SignedIn;
    }
    internal async Task<LoginResult> Login(string email, string password, string code = null)
    {
        Clear();
        try
        {
            var result = await Request("login", "POST", LoginBody(email,password,code), code != null);
            return AcceptLogin(result,code != null);
        }
        catch { Clear(); throw; }
    }
    internal async Task Refresh()
    {
        Saved = new Profile[0];
        Here = null;
        var member = (await Request("me")).user;
        if (member == null || Account == null || member.id != Account.id) throw Fault("me", 401);
        var profiles = (await Request("profiles")).profiles;
        var devices = (await Request("devices")).devices;
        if (profiles == null || devices == null) throw Fault("profiles", 500);
        Device current = null;
        foreach (Device d in devices)
        {
            if (d == null || !d.current) continue;
            if (current != null || String.IsNullOrEmpty(d.id)) throw Fault("devices", 401);
            current = d;
        }
        if (current == null) throw Fault("devices", 401);
        var seen = new HashSet<long>();
        foreach (var p in profiles)
            if (p == null || p.id <= 0 || !seen.Add(p.id)) throw Fault("profiles", 500);
        Account = member;
        Here = current;
        Saved = profiles;
    }
    internal async Task Pin(long? id)
    {
        var result = await Request("devices/current/profile", "PUT", new { profileId = id });
        if (!result.ok) throw Fault("devices", 500);
        await Refresh();
        if (Here.profileId != id) throw new PortalProblem("Selection changed. Review the current profile.");
    }
    internal async Task Logout()
    {
        try
        {
            if (Account != null && !(await Request("logout","POST")).ok) throw Fault("logout", 500);
        }
        finally { Clear(); }
    }

    internal static bool SelfTest()
    {
        var parsed = Json().Deserialize<Response>(
            "{\"profiles\":[{\"id\":23,\"name\":\"Sample\",\"browser\":\"Edge\"}],\"devices\":[{\"current\":true,\"profileId\":23}]}");
        if (parsed.profiles[0].id != 23 || parsed.devices[0].profileId != 23 ||
            Display("\u202eOK\r\n").Contains("\u202e") || !Fault("me",401).EndSession ||
            Endpoint("login", "POST").AbsoluteUri != Program.Portal + "api/login") return false;
        try { Endpoint("https://example.invalid", "GET"); return false; } catch (ArgumentException) { }
        var c = new PortalClient();
        try { c.RequireCookie("__Host-smp_sid"); return false; } catch (PortalProblem) { }
        var prompt = Json().Deserialize<Response>("{\"requiresSecondFactor\":true}");
        var ok = Json().Deserialize<Response>("{\"ok\":true,\"user\":{\"id\":42}}");
        string recovery = "1234-5678-9abc-def0-1234-5678-9abc-def0";
        if (Json().Serialize(LoginBody("sample","placeholder",null)).Contains("\"code\"") ||
            !Json().Serialize(LoginBody("sample","placeholder"," 012345 ")).Contains("\"code\":\"012345\"") ||
            !Json().Serialize(LoginBody("sample","placeholder",recovery)).Contains(recovery) ||
            !Fault("login",403,true).RetryCode || Fault("login",429,true).RetryCode ||
            Fault("login",403,false).RetryCode) return false;
        try { LoginBody("sample","placeholder"," "); return false; } catch (PortalProblem) { }
        if (c.AcceptLogin(prompt,false) != LoginResult.Challenge || c.Account != null) return false;
        try { c.AcceptLogin(prompt,true); return false; } catch (PortalProblem e) { if (!e.RetryCode) return false; }
        try { c.AcceptLogin(ok,true); return false; } catch (PortalProblem) { }
        c.cookies.SetCookies(Site, "__Host-smp_sid=" + new String('a',64) + "; Path=/; SameSite=Lax; Max-Age=604800; Secure; HttpOnly");
        try { c.AcceptLogin(ok,true); return false; } catch (PortalProblem) { }
        c.cookies.SetCookies(Site, "__Host-smp_csrf=" + new String('b',64) + "; Path=/; SameSite=Lax; Max-Age=604800; Secure");
        c.RequireCookie("__Host-smp_sid");
        c.RequireCookie("__Host-smp_csrf");
        if (c.AcceptLogin(ok,true) != LoginResult.SignedIn || c.Account.id != 42) return false;
        if (c.AcceptLogin(prompt,false) != LoginResult.Challenge || c.Account != null || c.cookies.Count != 0) return false;
        try
        {
            c.AcceptLogin(Json().Deserialize<Response>("{\"requiresSecondFactor\":true,\"user\":{\"id\":42}}"),false);
            return false;
        }
        catch (PortalProblem) { }
        c.Clear();
        return c.cookies.Count == 0;
    }
}
