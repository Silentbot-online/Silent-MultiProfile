using System;
using System.Windows.Forms;
using System.Drawing;
using System.IO;
using System.Globalization;
using System.Collections.Generic;
using System.Threading.Tasks;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

// The portal is the only trusted document. Saved sites use a different controller
// and data directory. They never receive the app marker or the message handler.
internal sealed class DesktopShell : Form
{
    static readonly Color Navy = Color.FromArgb(10, 16, 31), PanelInk = Color.FromArgb(19, 30, 50),
        TextInk = Color.FromArgb(237, 243, 254), Grey = Color.FromArgb(179, 194, 218),
        Teal = Color.FromArgb(103, 227, 200), Accent = Color.FromArgb(75, 62, 222);
    readonly Panel content = new Panel { Dock = DockStyle.Fill };
    readonly FlowLayoutPanel rail = new FlowLayoutPanel { Dock = DockStyle.Left, Width = 193,
        BackColor = PanelInk, Padding = new Padding(14, 23, 12, 12), FlowDirection = FlowDirection.TopDown, WrapContents = false, AutoScroll = true };
    readonly Label foot = new Label { Dock = DockStyle.Bottom, Height = 43, Padding = new Padding(15,0,8,0),
        ForeColor = Teal, TextAlign = ContentAlignment.MiddleLeft, AutoEllipsis = true, UseMnemonic = false };
    readonly Panel workspace = new Panel { Dock = DockStyle.Fill };
    readonly Panel session = new Panel { Dock = DockStyle.Fill };
    readonly FlowLayoutPanel setup = Section(), settings = Section();
    readonly ComboBox picker = new ComboBox { Width = 295, DropDownStyle = ComboBoxStyle.DropDownList,
        BackColor = PanelInk, ForeColor = TextInk, FlatStyle = FlatStyle.Flat, AccessibleName = "Browser or component" };
    readonly Label local = Copy("", Teal), available = Copy("", Grey), operation = Copy("", Teal), versions = Copy("", Grey);
    readonly CheckBox temporary = new CheckBox { Text = "Use private browsing for the next profile", AutoSize = true, ForeColor = TextInk };
    readonly TextBox pageInput = new TextBox { Dock=DockStyle.Fill, BackColor=Navy, ForeColor=TextInk, MaxLength=2048, AccessibleName="Enter a web address" };
    readonly Label address = new Label { Dock = DockStyle.Fill, ForeColor = TextInk, Padding = new Padding(9,0,0,0),
        TextAlign = ContentAlignment.MiddleLeft, AutoEllipsis = true, UseMnemonic = false, AccessibleName = "Current site" };
    readonly Dictionary<string,Button> tabs = new Dictionary<string,Button>();
    readonly List<Browser> inventory = new List<Browser>();
    readonly bool checking;
    Button install, update, check, scan;
    WebView2 portal, viewer;
    bool working, starting, loadingProfile;
    double zoom = 1;
    int testResult = 1;
    internal int TestResult { get { return testResult; } }

    static FlowLayoutPanel Section()
    {
        return new FlowLayoutPanel { Dock = DockStyle.Fill, FlowDirection = FlowDirection.TopDown, WrapContents = false,
            Padding = new Padding(27, 18, 16, 24), AutoScroll = true, BackColor = Navy };
    }
    static Label Copy(string message, Color color)
    {
        return new Label { AutoSize = true, UseMnemonic = false, Text = message, ForeColor = color,
            MaximumSize = new Size(630, 0), Margin = new Padding(4,6,4,7) };
    }
    static Label TitleLine(string message)
    {
        var l = Copy(message, TextInk);
        l.Font = new Font("Segoe UI", 17, FontStyle.Bold);
        l.Margin = new Padding(4,14,4,6);
        return l;
    }
    static Button Action(string text, Action onClick)
    {
        var b = new Button { Text = text, AutoSize = true, MinimumSize = new Size(70,37),
            ForeColor = TextInk, BackColor = PanelInk, FlatStyle = FlatStyle.Flat, Padding = new Padding(7,2,7,2),
            Margin = new Padding(3,4,3,5), UseMnemonic = false, AccessibleName = text };
        b.FlatAppearance.BorderSize = 0;
        b.FlatAppearance.MouseOverBackColor = Color.FromArgb(58,69,112);
        b.Click += delegate { try { onClick(); } catch { System.Media.SystemSounds.Beep.Play(); } };
        return b;
    }
    static FlowLayoutPanel Row(params Control[] group)
    {
        var box = new FlowLayoutPanel { AutoSize = true, WrapContents = false, Margin = Padding.Empty };
        box.Controls.AddRange(group);
        return box;
    }
    void Tab(string label, Action onClick)
    {
        var b = Action(label, onClick);
        b.AutoSize = false; b.Width = 155; b.Height = 42;
        b.TextAlign = ContentAlignment.MiddleLeft;
        tabs.Add(label, b);
        rail.Controls.Add(b);
    }
    void Note(string text, bool error = false)
    {
        foot.Text = text;
        foot.ForeColor = error ? Color.FromArgb(255,177,168) : Teal;
    }
    void Display(Panel page, string name)
    {
        foreach (var pair in tabs) pair.Value.BackColor = pair.Key == name ? Accent : PanelInk;
        foreach (Control c in content.Controls) c.Visible = c == page;
        page.BringToFront();
    }
    internal DesktopShell(bool test)
    {
        checking = test;
        Text = "Silent MultiProfile   |   Windows 1.1.0";
        Font = new Font("Segoe UI", 10);
        BackColor = Navy; ForeColor = TextInk;
        AutoScaleMode = AutoScaleMode.Dpi;
        AutoScaleDimensions = new SizeF(96F,96F);
        StartPosition = FormStartPosition.CenterScreen;
        var size = Screen.PrimaryScreen.WorkingArea.Size;
        MinimumSize = new Size(825, 530);
        Size = new Size(Math.Min(1360, size.Width), Math.Min(900, size.Height));
        var brand = Copy("Silent\nMultiProfile", TextInk);
        brand.Font = new Font("Segoe UI", 16, FontStyle.Bold);
        rail.Controls.Add(brand);
        rail.Controls.Add(Copy("DESKTOP   /   1.1.0", Teal));
        Tab("Workspace", ReturnHome);
        Tab("Browser setup", () => ShowSetup(null));
        Tab("Settings", () => { Display(settings,"Settings"); Note("These controls apply to this app on this PC."); });
        Tab("Profile view", () => { if (viewer != null) Display(session,"Profile view"); });
        tabs["Profile view"].Visible = false;
        rail.Controls.Add(Copy("Unsigned preview", Grey));
        rail.Controls.Add(Copy("Pages use Microsoft Edge WebView2.", Grey));
        ConstructSetup();
        ConstructSettings();
        ConstructSession();
        content.Controls.AddRange(new Control[]{workspace,setup,settings,session});
        Controls.AddRange(new Control[]{content,foot,rail});
        Display(workspace,"Workspace");
        Note("Starting the workspace...");
        Shown += async delegate {
            await LoadPortal();
            if (checking) await TestShell();
        };
        FormClosing += delegate(object sender, FormClosingEventArgs ev) {
            if (working && ev.CloseReason == CloseReason.UserClosing && !checking) {
                ev.Cancel = true; Note("Finish or cancel the current Windows package operation first.", true);
            }
        };
    }
    void ConstructSetup()
    {
        setup.Controls.Add(Copy("WINDOWS   /   SOFTWARE", Teal));
        setup.Controls.Add(TitleLine("Browser setup"));
        setup.Controls.Add(Copy("Choose a browser to check its installed version or request a Windows package. Installing another browser does not switch the engine used inside the workspace.", Grey));
        foreach (var guide in Browser.Guides) if (guide.CanLaunch) picker.Items.Add(guide.Name);
        picker.Items.Add("WebView2");
        picker.SelectedIndexChanged += delegate { operation.Text = ""; RefreshDetails(); };
        scan = Action("Rescan PC", () => { if (!working) Scan(); });
        setup.Controls.Add(Row(picker,scan));
        setup.Controls.Add(local);
        setup.Controls.Add(available);
        check = Action("Check version", () => Package("Check"));
        install = Action("Download and install", () => Package("Install"));
        update = Action("Update", () => Package("Update"));
        install.BackColor = Accent; update.BackColor = Accent;
        setup.Controls.Add(Row(check,install,update));
        setup.Controls.Add(operation);
        setup.Controls.Add(Copy("WinGet uses the Microsoft package source. Close the selected browser before updating. Windows or the publisher may ask you to confirm installation. If a package is unavailable, this app will not fetch a substitute.",Grey));
        setup.Controls.Add(TitleLine("Verified on this PC"));
        setup.Controls.Add(versions);
        setup.Controls.Add(Copy("Safari updates with Apple devices. Samsung Browser requires manual setup. Mobile app stores and system updates cannot be controlled by this Windows app.",Grey));
        setup.Controls.Add(Action("Return to workspace", ReturnHome));
        picker.SelectedIndex = 0;
    }
    void ConstructSettings()
    {
        settings.Controls.Add(Copy("SETTINGS   /   THIS WINDOW", Teal));
        settings.Controls.Add(TitleLine("Reading size"));
        var percent = Copy("100%", Teal);
        System.Action<double> scale = factor => {
            zoom = Math.Round(Math.Max(0.75,Math.Min(1.5,factor)),2);
            percent.Text = Math.Round(zoom*100).ToString(CultureInfo.InvariantCulture)+"%";
            if (portal != null && portal.CoreWebView2 != null) portal.ZoomFactor = zoom;
            if (viewer != null && viewer.CoreWebView2 != null) viewer.ZoomFactor = zoom;
        };
        settings.Controls.Add(Row(Action("Smaller",()=>scale(zoom-0.1)),percent,Action("Larger",()=>scale(zoom+0.1)),Action("Reset",()=>scale(1))));
        settings.Controls.Add(TitleLine("Profile storage"));
        settings.Controls.Add(temporary);
        settings.Controls.Add(Copy("Each saved profile uses a local folder for this portal account. Private browsing starts with a separate private session. It does not remove existing data or files you download. The workspace itself uses a private sign-in session.",Grey));
        settings.Controls.Add(TitleLine("Application"));
        settings.Controls.Add(Row(Action("Check services",CheckServices),Action("Updates and source",()=>NavigatePortal("downloads")),Action("Runtime setup",()=>ShowSetup("WebView2"))));
        settings.Controls.Add(Action("Reload workspace",()=>{ ReturnHome(); if (portal!=null && portal.CoreWebView2!=null) portal.Reload(); }));
        var notice = new TextBox { ReadOnly=true, Multiline=true, ScrollBars=ScrollBars.Vertical, Width=547, Height=220, BackColor=PanelInk, ForeColor=TextInk,
            Visible=false, AccessibleName="WebView2 SDK license and notices" };
        settings.Controls.Add(Action("SDK license and notices",()=>{ notice.Text=EmbeddedSdk.Notices(); notice.Visible=!notice.Visible; }));
        settings.Controls.Add(notice);
        settings.Controls.Add(Copy("Close your profile view and sign out in the workspace before leaving a shared PC. The embedded browser cannot use installed browser extensions.",Grey));
    }
    async void CheckServices()
    {
        try {
            Note("Checking the portal...");
            var result = await Task.WhenAll(Program.Probe("api/live"),Program.Probe("api/health"));
            if (!IsDisposed) Note("Portal: "+result[0].Summary+"     Account services: "+result[1].Summary);
        } catch { if (!IsDisposed) Note("Unable to check the portal right now.",true); }
    }
    void ConstructSession()
    {
        var header = new Panel { Dock=DockStyle.Top, Height=50, BackColor=PanelInk };
        var close = Action("Close profile",()=>{ DisposeProfile(); ReturnHome(); }); close.Dock=DockStyle.Right;
        var back = Action("Back",()=>{ if (viewer!=null && viewer.CanGoBack) viewer.GoBack(); }); back.Dock=DockStyle.Left;
        var reload = Action("Reload",()=>{ if (viewer!=null && viewer.CoreWebView2!=null) viewer.Reload(); }); reload.Dock=DockStyle.Left;
        header.Controls.AddRange(new Control[]{address,reload,back,close});
        session.Controls.Add(header);
        var bar = new Panel { Dock=DockStyle.Bottom,Height=42,BackColor=PanelInk,Padding=new Padding(6) };
        var field = pageInput;
        var go = Action("Go",()=> {
            if (viewer==null || viewer.CoreWebView2==null || !AllowedSite(field.Text.Trim())) {
                Note("Enter an address starting with https:// or http://",true);return;
            }
            viewer.CoreWebView2.Navigate(field.Text.Trim());field.Clear();
        });
        go.Dock=DockStyle.Right;
        field.KeyDown += (sender,e)=>{ if(e.KeyCode==Keys.Enter){ e.SuppressKeyPress=true;go.PerformClick(); } };
        bar.Controls.AddRange(new Control[]{field,go});
        session.Controls.Add(bar);
    }
    void ShowSetup(string name)
    {
        if (!working && name != null && picker.Items.Contains(name)) picker.SelectedItem = name;
        Display(setup,"Browser setup");
        Note("Choose a package action here. A web page cannot install software.");
        if (!working) Scan();
    }
    bool scanned;
    string runtime;
    void RefreshDetails()
    {
        string name = picker.Text;
        var active = inventory.Find(b => b.Name == name);
        string version = name == "WebView2" ? runtime : active == null ? null : active.Version;
        local.Text = !scanned ? "Scanning your PC..." : version == null ? "No verified installation found." : "Installed   /   " + version;
        available.Text = "Package   /   " + BrowserPackages.PackageId(name) + (name == "WebView2" ? "    •    Restart the app after installation." : "");
        install.Enabled = scanned && !working && version == null;
        update.Enabled = scanned && !working && version != null;
        check.Enabled = scanned && !working;
        picker.Enabled = scan.Enabled = !working;
        var lines = inventory.ConvertAll(b=>b.ToString());
        if (runtime != null) lines.Add("WebView2 Runtime   "+runtime);
        versions.Text = !scanned ? "" : lines.Count==0 ? "No supported installations verified." : String.Join(Environment.NewLine, lines.ToArray());
    }
    async Task RefreshSoftware()
    {
        var list = await Task.Run(()=>Browser.Detect());
        var installedRuntime = await Task.Run(()=>BrowserPackages.WebView2Version());
        if (IsDisposed) return;
        inventory.Clear(); inventory.AddRange(list); runtime = installedRuntime;
        scanned = true;
    }
    async void Scan()
    {
        if (working) return;
        working=true; scanned=false; RefreshDetails();
        try { await RefreshSoftware(); }
        catch { operation.Text = "Could not scan installed browsers. Check access and try Rescan PC."; }
        finally { working=false; if (!IsDisposed) RefreshDetails(); }
    }
    async void Package(string action)
    {
        if (working || !scanned) return;
        string name = picker.Text;
        if (BrowserPackages.PackageId(name)==null) return;
        working=true; RefreshDetails();
        operation.Text = action=="Check" ? "Checking the Windows package catalog..." : "Waiting for Windows to complete the "+action.ToLowerInvariant()+". Keep this window open.";
        operation.ForeColor=Teal;
        try {
            var result=await BrowserPackages.Run(name,action);
            await RefreshSoftware();
            if (!IsDisposed) {
                operation.Text=result.Message;
                operation.ForeColor=result.Success ? Teal : Color.FromArgb(255,196,158);
            }
        }
        catch { operation.Text="Windows could not complete this request. Check App Installer and rescan."; }
        finally { working=false; if (!IsDisposed) RefreshDetails(); }
    }
    internal static bool IsPortal(string value)
    {
        Uri u;
        return Uri.TryCreate(value,UriKind.Absolute,out u) && u.Scheme==Uri.UriSchemeHttps && u.IsDefaultPort &&
            u.IdnHost=="multiprofile.silentbot.online" && String.IsNullOrEmpty(u.UserInfo);
    }
    static bool AllowedSite(string value)
    {
        Uri u;
        return value=="about:blank" || (!String.IsNullOrWhiteSpace(value) && value.Length<=8192 &&
            Uri.TryCreate(value,UriKind.Absolute,out u) && (u.Scheme==Uri.UriSchemeHttp || u.Scheme==Uri.UriSchemeHttps) &&
            !String.IsNullOrEmpty(u.Host) && String.IsNullOrEmpty(u.UserInfo));
    }
    static string DataPath(string segment)
    {
        var path=Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        Browser.ValidatePath(path);
        foreach (string part in new[]{"SilentMultiProfile","Embedded",segment}) {
            path=Path.Combine(path,part);
            Directory.CreateDirectory(path); Browser.ValidatePath(path);
        }
        return path;
    }
    static WebView2 Create(string segment,bool inPrivate)
    {
        return new WebView2 {
            CreationProperties=new CoreWebView2CreationProperties{UserDataFolder=DataPath(segment),IsInPrivateModeEnabled=inPrivate},
            DefaultBackgroundColor=Navy, Dock=DockStyle.Fill
        };
    }
    void Guard(WebView2 view,bool trusted)
    {
        var core=view.CoreWebView2;
        core.Settings.AreHostObjectsAllowed=false;
        core.Settings.IsWebMessageEnabled=trusted;
        core.Settings.AreDevToolsEnabled=false;
        core.Settings.AreDefaultContextMenusEnabled=false;
        core.Settings.IsPasswordAutosaveEnabled=false;
        core.Settings.IsGeneralAutofillEnabled=false;
        core.Settings.IsStatusBarEnabled=false;
        core.Settings.IsZoomControlEnabled=false;
        core.LaunchingExternalUriScheme += (s,e)=> { e.Cancel=true; Note("External apps cannot be opened from this view.",true); };
        core.NavigationStarting += (s,e)=> {
            if (trusted ? !IsPortal(e.Uri) : !AllowedSite(e.Uri)) {
                e.Cancel=true;
                Note("This destination is unavailable in this view.",true);
            } else if (!trusted) address.Text="Opening site...";
        };
        core.NewWindowRequested += (s,e)=> {
            e.Handled=true;
            if (e.IsUserInitiated && (trusted ? IsPortal(e.Uri) : AllowedSite(e.Uri))) {
                string next=e.Uri;
                BeginInvoke((Action)delegate { if (!view.IsDisposed && view.CoreWebView2!=null) view.CoreWebView2.Navigate(next); });
            } else Note("The page requested a separate window. This app uses a single view.",true);
        };
        core.PermissionRequested += (s,e)=> {
            if (trusted || !e.IsUserInitiated) e.State=CoreWebView2PermissionState.Deny;
        };
        core.ProcessFailed += (s,e)=> {
            if (e.ProcessFailedKind==CoreWebView2ProcessFailedKind.BrowserProcessExited ||
                e.ProcessFailedKind==CoreWebView2ProcessFailedKind.RenderProcessExited)
                Note("This view stopped. Use the workspace recovery controls in Settings.",true);
        };
        view.ZoomFactor=zoom;
    }
    void ReturnHome()
    {
        Display(workspace,"Workspace");
        if (portal==null) { if (!starting) StartPortal(); return; }
        Note("Workspace    /    multiprofile.silentbot.online");
        portal.Focus();
    }
    void NavigatePortal(string route)
    {
        ReturnHome();
        if (portal!=null && portal.CoreWebView2!=null && route=="downloads")
            portal.CoreWebView2.Navigate(Program.Portal+"downloads");
    }
    async void StartPortal() { await LoadPortal(); }
    async Task LoadPortal()
    {
        if (starting || portal!=null || IsDisposed) return;
        starting=true;
        try {
            workspace.Controls.Clear();
            portal=Create("Portal",true);
            workspace.Controls.Add(portal);
            await portal.EnsureCoreWebView2Async();
            if (IsDisposed || portal==null) return;
            Guard(portal,true);
            var core=portal.CoreWebView2;
            core.WebMessageReceived += PortalMessage;
            await core.AddScriptToExecuteOnDocumentCreatedAsync(
                "if(window===window.top&&location.origin==='https://multiprofile.silentbot.online'){Object.defineProperty(window,'__SMP_DESKTOP__',{value:true});Object.defineProperty(window,'__SMP_NATIVE_LAUNCH__',{value:true});}");
            if (IsDisposed || portal==null) return;
            core.NavigationCompleted += (s,e)=> {
                if (e.IsSuccess && IsPortal(core.Source)) Note("Workspace    /    multiprofile.silentbot.online");
                else Note("Page unavailable. Check the connection, then use Settings to reload.",true);
            };
            core.Navigate(Program.Portal+"login");
        } catch (Exception e) {
            if (!IsDisposed) {
                if (portal!=null) { portal.Dispose(); portal=null; }
                var pane=Section();
                pane.Controls.Add(TitleLine("Workspace could not start"));
                pane.Controls.Add(Copy("This app needs Microsoft Edge WebView2 Runtime and a writable local profile folder. Use Browser setup to check the runtime and retry.",Grey));
                pane.Controls.Add(Row(Action("Runtime setup",()=>ShowSetup("WebView2")),Action("Retry",StartPortal)));
                workspace.Controls.Add(pane);
                Note("WebView2 unavailable: "+e.GetType().Name,true);
                if (checking) Console.WriteLine("SHELL init "+e.GetType().Name+" "+e.HResult);
            }
        } finally { starting=false; }
    }
    static bool ParseProfile(string value,out long account,out long profile,out string url)
    {
        account=profile=0;url="";
        if (String.IsNullOrEmpty(value) || value.Length>2100) return false;
        var fields=value.Split(new[]{':'},4);
        if (fields.Length!=4 || fields[0]!="profile" ||
            !long.TryParse(fields[1],NumberStyles.None,CultureInfo.InvariantCulture,out account) || account<=0 ||
            !long.TryParse(fields[2],NumberStyles.None,CultureInfo.InvariantCulture,out profile) || profile<=0 ||
            !AllowedSite(fields[3]))return false;
        url=fields[3];return true;
    }
    void PortalMessage(object sender,CoreWebView2WebMessageReceivedEventArgs e)
    {
        if (portal==null || !IsPortal(e.Source) || !IsPortal(portal.CoreWebView2.Source))return;
        string value;
        try {value=e.TryGetWebMessageAsString();} catch {return;}
        if (String.IsNullOrEmpty(value) || value.Length>2100) return;
        if (value=="signed-out") { DisposeProfile(); ReturnHome(); return; }
        if (!workspace.Visible || starting) return;
        if (value.StartsWith("setup:",StringComparison.Ordinal)) {
            string name=value.Substring(6);
            if (picker.Items.Contains(name)) ShowSetup(name);
            return;
        }
        long account,id;string url;
        if (value.StartsWith("open:",StringComparison.Ordinal)) {
            var f=value.Split(new[]{':'},5);
            if (f.Length==5 && ParseProfile("profile:"+f[1]+":"+f[2]+":"+f[4],out account,out id,out url)) OpenInstalled(f[3],account,id,url);
            return;
        }
        if (ParseProfile(value,out account,out id,out url)) ShowProfile(account,id,url);
    }
    void OpenInstalled(string name,long account,long id,string url)
    {
        try {
            var found=Browser.Detect().Find(b=>b.Name==name);
            if (found==null) { Note(name+" was not found on this PC. Install it or choose another browser.",true); return; }
            found.Launch(account,id,url=="about:blank"?"":url,0,0);
            Note("Opened the profile in "+name+".",false);
        }
        catch { Note("Unable to open "+name+". Refresh the browser list and try again.",true); }
    }
    void DisposeProfile()
    {
        var old=viewer; viewer=null;
        if (old!=null){ session.Controls.Remove(old);old.Dispose(); }
        tabs["Profile view"].Visible=false;
        address.Text=""; pageInput.Clear();pageInput.ClearUndo();
    }
    async void ShowProfile(long account,long id,string url)
    {
        try { await LoadProfile(account,id,url); }
        catch {
            DisposeProfile(); ReturnHome();
            Note("Unable to open this profile. Check local storage and the WebView2 runtime.",true);
        }
    }
    async Task LoadProfile(long account,long id,string url)
    {
        if (loadingProfile || account<=0 || id<=0 || !AllowedSite(url))return;
        loadingProfile=true;
        try {
            DisposeProfile();
            bool privacy=temporary.Checked;
            string folder=checking ? "ShellCheck" : "A"+account.ToString(CultureInfo.InvariantCulture)+"-P"+id.ToString(CultureInfo.InvariantCulture);
            var current=viewer=Create(folder,checking||privacy);
            session.Controls.Add(current); current.SendToBack();
            address.Text="Opening profile...";
            Display(session,"Profile view");
            tabs["Profile view"].Visible=true;
            await current.EnsureCoreWebView2Async();
            if (IsDisposed || current!=viewer)return;
            Guard(current,false);
            var core=current.CoreWebView2;
            core.SourceChanged += delegate {
                if (current!=viewer)return;
                Uri source;
                address.Text=Uri.TryCreate(core.Source,UriKind.Absolute,out source) && source.IsAbsoluteUri &&
                    source.Scheme!="about" ? source.GetLeftPart(UriPartial.Authority) : "No homepage configured";
            };
            core.Navigate(url);
            temporary.Checked=false;
            Note("P-"+id.ToString("D4")+"    /    Edge WebView2    /    "+(privacy?"Private session":"Local profile data"));
        } finally { loadingProfile=false; }
    }
    static async Task WaitForDocument(WebView2 view, string test)
    {
        for (int i=0;i<120;i++) {
            if (await view.CoreWebView2.ExecuteScriptAsync("Boolean("+test+")")=="true") return;
            await Task.Delay(250);
        }
        throw new TimeoutException("Document did not become ready");
    }
    async Task TestShell()
    {
        // Diagnostic route uses no credentials or live writes.
        string step="launch";
        try {
            if (portal==null)throw new InvalidOperationException();
            step="login";
            await WaitForDocument(portal,"window.__SMP_DESKTOP__===true && document.querySelector('#auth-form')");
            Console.WriteLine("PASS WebView2 portal startup");
            step="navigation";
            NavigatePortal("downloads");
            await WaitForDocument(portal,"window.__SMP_DESKTOP__===true && document.querySelector('#browser-search')");
            if (!portal.CoreWebView2.Profile.IsInPrivateModeEnabled)throw new InvalidOperationException();
            step="setup";
            await portal.CoreWebView2.ExecuteScriptAsync("window.chrome.webview.postMessage('setup:Firefox')");
            for(int i=0;i<80 && (working || !setup.Visible);i++) await Task.Delay(250);
            if (!setup.Visible || picker.Text!="Firefox" || working || !scanned || !check.Enabled)throw new InvalidOperationException();
            ReturnHome();
            if (!workspace.Visible || !portal.CoreWebView2.Source.StartsWith(Program.Portal+"downloads",StringComparison.Ordinal))throw new InvalidOperationException();
            Console.WriteLine("PASS workspace, software setup, verified scan and return");
            step="profile";
            await LoadProfile(1,1,Program.Portal+"login");
            if (viewer==null || viewer.CoreWebView2.Settings.IsWebMessageEnabled ||
                viewer.CoreWebView2.Environment.UserDataFolder==portal.CoreWebView2.Environment.UserDataFolder)throw new InvalidOperationException();
            await WaitForDocument(viewer,"document.querySelector('#auth-form') && window.__SMP_DESKTOP__===undefined");
            if (!viewer.CoreWebView2.Profile.IsInPrivateModeEnabled || !session.Visible || !IsPortal(viewer.CoreWebView2.Source)) throw new InvalidOperationException();
            DisposeProfile();ReturnHome();
            Console.WriteLine("PASS isolated unprivileged WebView2 profile and close");
            testResult=0;
        }
        catch(Exception e) { Console.WriteLine("FAIL desktop "+step+" "+e.GetType().Name+" "+e.HResult); }
        finally { Close(); }
    }
    internal static bool SelfTest()
    {
        long a,p;string link;
        if (!ParseProfile("profile:31:17:https://example.org/a:b",out a,out p,out link) ||
            a!=31 || p!=17 || link!="https://example.org/a:b" ||
            !IsPortal(Program.Portal+"dashboard") || IsPortal("https://multiprofile.silentbot.online.invalid/") ||
            IsPortal("https://multiprofile.silentbot.online:444/") || IsPortal("http://multiprofile.silentbot.online/")) return false;
        foreach (string bad in new[]{"profile:0:1:about:blank","profile:1:-1:about:blank","profile:1:2:file:///C:/invalid",
            "profile:1:2:javascript:test","profile:2:7:https://user@example.org/","setup:Chrome"}) {
            if (ParseProfile(bad,out a,out p,out link))return false;
        }
        using (var shell=new DesktopShell(false)) {
            return shell.picker.Items.Count==6 && shell.viewer==null && shell.portal==null &&
                !shell.install.Enabled && !shell.update.Enabled && !shell.check.Enabled && !shell.temporary.Checked;
        }
    }
}
