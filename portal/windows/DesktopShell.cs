using System;
using System.Windows.Forms;
using System.Drawing;
using System.IO;
using System.Globalization;
using System.Collections.Generic;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

// Only native UI controls can change these three per-Windows-user preferences.
// No URLs, sign-in details, portal identifiers or browsing data are serialized.
internal sealed class DesktopPreferences
{
    internal readonly int Percent;
    internal readonly bool Private, CloseOnReturn;

    internal DesktopPreferences(int percent = 100, bool usePrivate = false, bool close = false)
    {
        if (percent < 75 || percent > 150) throw new ArgumentOutOfRangeException("percent");
        Percent = percent; Private = usePrivate; CloseOnReturn = close;
    }

    const string Name = "preferences-v1.json";
    internal static DesktopPreferences Read(string folder)
    {
        Browser.ValidatePath(folder);
        string path = Path.Combine(folder,Name);
        try {
            Browser.ValidatePath(path);
            using (var input = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read))
            using (var reader = new StreamReader(input)) {
                if (input.Length > 1024) throw new InvalidDataException();
                var serializer = new JavaScriptSerializer { MaxJsonLength = 1024, RecursionLimit = 3 };
                var data = serializer.DeserializeObject(reader.ReadToEnd()) as Dictionary<string,object>;
                object percent, isPrivate, close;
                if (data == null || data.Count != 3 ||
                    !data.TryGetValue("zoomPercent",out percent) || !(percent is int) ||
                    !data.TryGetValue("privateByDefault",out isPrivate) || !(isPrivate is bool) ||
                    !data.TryGetValue("closeOnReturn",out close) || !(close is bool))
                    throw new InvalidDataException();
                return new DesktopPreferences((int)percent,(bool)isPrivate,(bool)close);
            }
        } catch (FileNotFoundException) { return new DesktopPreferences(); }
    }

    internal void Write(string folder)
    {
        Browser.ValidatePath(folder);
        string path = Path.Combine(folder,Name);
        string temp = Path.Combine(folder,Guid.NewGuid().ToString("N")+".tmp");
        var data = new {zoomPercent=Percent, privateByDefault=Private, closeOnReturn=CloseOnReturn};
        bool created = false;
        try {
            using (var file = new FileStream(temp, FileMode.CreateNew, FileAccess.Write, FileShare.None)) {
                created = true;
                using (var writer = new StreamWriter(file)) {
                    writer.Write(new JavaScriptSerializer().Serialize(data));
                    writer.Flush(); file.Flush(true);
                }
            }
            if (File.Exists(path)) {
                Browser.ValidatePath(path);
                File.Replace(temp,path,null);
            } else File.Move(temp,path);
            created = false;
        } finally { if (created) File.Delete(temp); }
    }

    internal static bool SelfTest()
    {
        string folder = Path.Combine(Path.GetTempPath(),"SMP-prefs-"+Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(folder);
        string path = Path.Combine(folder,Name);
        try {
            var defaults = Read(folder);
            if (defaults.Percent != 100 || defaults.Private || defaults.CloseOnReturn || File.Exists(path)) return false;
            new DesktopPreferences(125,true,true).Write(folder);
            var saved = Read(folder);
            if (saved.Percent != 125 || !saved.Private || !saved.CloseOnReturn) return false;
            foreach (string invalid in new[]{"{}","[]",new string('x',1025),
                "{\"zoomPercent\":151,\"privateByDefault\":true,\"closeOnReturn\":false}",
                "{\"zoomPercent\":74,\"privateByDefault\":true,\"closeOnReturn\":false}",
                "{\"zoomPercent\":100,\"privateByDefault\":\"false\",\"closeOnReturn\":true}"}) {
                File.WriteAllText(path,invalid);
                try { Read(folder); return false; }
                catch (InvalidDataException) { }
                catch (ArgumentOutOfRangeException) { }
            }
            defaults.Write(folder);
            var restored = Read(folder);
            return restored.Percent == 100 && !restored.Private && !restored.CloseOnReturn &&
                Directory.GetFiles(folder).Length == 1;
        } finally {
            if (File.Exists(path)) File.Delete(path);
            Directory.Delete(folder,false);
        }
    }
}

// Recorder stores only explicit native QA fixture actions. No browser, OS input,
// account, network, page content, URL, clipboard or timing replay is captured.
internal sealed class LocalWorkflow
{
    internal readonly string Name;
    internal readonly string[] Steps;
    internal LocalWorkflow(string name, IEnumerable<string> steps)
    {
        if (String.IsNullOrWhiteSpace(name) || name.Length>48 || name!=name.Trim()) throw new InvalidDataException("Invalid workflow name.");
        foreach(char c in name) if (!(Char.IsLetterOrDigit(c)||c==' '||c=='-'||c=='_')) throw new InvalidDataException("Invalid workflow name.");
        Name=name; Steps=new List<string>(steps).ToArray();
        if(Steps.Length<1||Steps.Length>100) throw new InvalidDataException("Invalid workflow length.");
        foreach(string step in Steps) if(!Allowed(step)) throw new InvalidDataException("Unsupported workflow step.");
    }
    public override string ToString(){return Name+" ("+Steps.Length+" steps)";}
    internal static bool Allowed(string value)
    {
        return value=="Desktop"||value=="Tablet"||value=="Phone"||value=="Portrait"||value=="Landscape"||value=="PanelOn"||value=="PanelOff";
    }
    const string FileName="local-workflows-v1.json";
    internal static List<LocalWorkflow> Read(string folder)
    {
        Browser.ValidatePath(folder);
        string path=Path.Combine(folder,FileName);
        try {
            Browser.ValidatePath(path);
            using(var fs=new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.Read))
            using(var r=new StreamReader(fs)) {
                if(fs.Length>131072)throw new InvalidDataException();
                var serializer=new JavaScriptSerializer{MaxJsonLength=131072,RecursionLimit=5};
                var rows=serializer.DeserializeObject(r.ReadToEnd()) as object[];
                if(rows==null||rows.Length>50)throw new InvalidDataException();
                var result=new List<LocalWorkflow>();
                foreach(var raw in rows) {
                    var row=raw as Dictionary<string,object>;object n,s;
                    if(row==null||row.Count!=2||!row.TryGetValue("name",out n)||!(n is string)||!row.TryGetValue("steps",out s)||!(s is object[]))throw new InvalidDataException();
                    var steps=new List<string>();
                    foreach(object step in (object[])s){if(!(step is string))throw new InvalidDataException();steps.Add((string)step);}
                    var workflow=new LocalWorkflow((string)n,steps);
                    if(result.Exists(w=>String.Equals(w.Name,workflow.Name,StringComparison.OrdinalIgnoreCase)))throw new InvalidDataException();
                    result.Add(workflow);
                }
                return result;
            }
        }catch(FileNotFoundException){return new List<LocalWorkflow>();}
    }
    internal static void Write(string folder,List<LocalWorkflow> workflows)
    {
        Browser.ValidatePath(folder);
        if(workflows.Count>50)throw new InvalidDataException();
        var names=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var rows=new List<object>();
        foreach(var w in workflows){if(!names.Add(w.Name))throw new InvalidDataException();rows.Add(new {name=w.Name,steps=w.Steps});}
        string path=Path.Combine(folder,FileName),temp=Path.Combine(folder,Guid.NewGuid().ToString("N")+".tmp");
        bool created=false;
        try {
            using(var fs=new FileStream(temp,FileMode.CreateNew,FileAccess.Write,FileShare.None)){
                created=true;
                using(var writer=new StreamWriter(fs)){writer.Write(new JavaScriptSerializer().Serialize(rows));writer.Flush();fs.Flush(true);}
            }
            if(File.Exists(path)){Browser.ValidatePath(path);File.Replace(temp,path,null);}else File.Move(temp,path);
            created=false;
        }finally{if(created)File.Delete(temp);}
    }
}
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
    readonly FlowLayoutPanel setup = Section(), settings = Section(), profileManager=Section(), recorder=Section();
    readonly Label managerProfile=TitleLine("No local profile running"), managerRuntime=Copy("",Teal), managerSummary=Copy("",Grey);
    readonly ListView managerTabs=new ListView {Width=550,Height=238,View=View.Details,FullRowSelect=true,MultiSelect=false,HideSelection=false,HeaderStyle=ColumnHeaderStyle.Nonclickable,BackColor=PanelInk,ForeColor=TextInk,AccessibleName="Actual local profile browser tabs"};
    readonly ComboBox managerPreview=new ComboBox {Width=165,DropDownStyle=ComboBoxStyle.DropDownList,BackColor=PanelInk,ForeColor=TextInk,FlatStyle=FlatStyle.Flat,AccessibleName="Resume with viewport preset"};
    Button managerResume,managerStop,managerHome,managerSaved;
    bool refreshingManager;
    long runningProfileId;
    readonly HashSet<WebView2> failedProfileViews=new HashSet<WebView2>();
    readonly ComboBox picker = new ComboBox { Width = 295, DropDownStyle = ComboBoxStyle.DropDownList,
        BackColor = PanelInk, ForeColor = TextInk, FlatStyle = FlatStyle.Flat, AccessibleName = "Browser or component" };
    readonly Label local = Copy("", Teal), available = Copy("", Grey), operation = Copy("", Teal), versions = Copy("", Grey);
    readonly CheckBox temporary = new CheckBox { Text = "Use private browsing for the next profile", AutoSize = true, ForeColor = TextInk };
    readonly CheckBox privateDefault = new CheckBox { Text = "Always open profiles in private mode", AutoSize = true, ForeColor = TextInk };
    readonly CheckBox closeDefault = new CheckBox { Text = "Close all local profiles when returning to Workspace", AutoSize = true, ForeColor = TextInk };
    readonly Label readingSize = Copy("", Teal), settingsStatus = Copy("", Grey);
    DesktopPreferences preferences = new DesktopPreferences();
    int draftPercent;
    bool unreadableSettings;
    readonly TextBox pageInput = new TextBox { Dock=DockStyle.Fill, BackColor=Navy, ForeColor=TextInk, MaxLength=2048, AccessibleName="Enter a web address" };
    readonly Label address = new Label { Dock = DockStyle.Fill, ForeColor = TextInk, Padding = new Padding(9,0,0,0),
        TextAlign = ContentAlignment.MiddleLeft, AutoEllipsis = true, UseMnemonic = false, AccessibleName = "Current site" };
    readonly Dictionary<string,Button> tabs = new Dictionary<string,Button>();
    readonly Button workspaceBack, workspaceForward;
    const string TeamRoute = "dashboard/team";
    bool historyQueued, checkedTeamCancel;
    readonly List<Browser> inventory = new List<Browser>();
    readonly bool checking;
    readonly bool localTest;
    readonly string diagnosticRoot = Path.Combine(Path.GetTempPath(), "SMP-native-"+Guid.NewGuid().ToString("N"));
    string bookmarkFolder;
    Button bookmarksButton, newProfileTabButton, closeProfileTabButton;
    readonly List<WebView2> profileViews=new List<WebView2>();
    readonly ComboBox profileTabPicker=new ComboBox {Width=300,DropDownStyle=ComboBoxStyle.DropDownList,BackColor=PanelInk,ForeColor=TextInk,FlatStyle=FlatStyle.Flat,AccessibleName="Open profile tabs"};
    sealed class RunningProfile {
        internal long Id;internal WebView2 Selected;internal List<WebView2> Views;
        internal string BookmarkFolder;internal int Preview;internal bool Rotated;
        public override string ToString(){return "P-"+Id.ToString("D4",CultureInfo.InvariantCulture)+" / "+Views.Count+" tab(s)";}
    }
    readonly Dictionary<long,RunningProfile> parkedProfiles=new Dictionary<long,RunningProfile>();
    long workspaceAccount;
    readonly ComboBox runningPicker=new ComboBox {Width=240,DropDownStyle=ComboBoxStyle.DropDownList,BackColor=PanelInk,ForeColor=TextInk,FlatStyle=FlatStyle.Flat,AccessibleName="Running local profiles"};
    Button resumeRunning;
    bool updatingRunning;
    const int ControllerSafetyCeiling=64;
    [System.Runtime.InteropServices.StructLayout(System.Runtime.InteropServices.LayoutKind.Sequential)]
    struct MemoryStatus {
        internal uint Length,Load;
        internal ulong TotalPhysical,AvailablePhysical,TotalPageFile,AvailablePageFile,TotalVirtual,AvailableVirtual,AvailableExtendedVirtual;
    }
    [System.Runtime.InteropServices.DllImport("kernel32.dll",SetLastError=true)]
    [return:System.Runtime.InteropServices.MarshalAs(System.Runtime.InteropServices.UnmanagedType.Bool)]
    static extern bool GlobalMemoryStatusEx(ref MemoryStatus state);
    static bool Admission(int count,ulong available) {
        return count>=0&&count<ControllerSafetyCeiling&&(count==0||available>=768UL*1024*1024);
    }
    int ControllerCount() {
        int count=profileViews.Count+(connectionProbe==null?0:1);
        foreach(var group in parkedProfiles.Values)count+=group.Views.Count;
        return count;
    }
    bool CanAddController() {
        int count=ControllerCount();
        var state=new MemoryStatus{Length=(uint)System.Runtime.InteropServices.Marshal.SizeOf(typeof(MemoryStatus)),Load=0,TotalPhysical=0,AvailablePhysical=0,TotalPageFile=0,AvailablePageFile=0,TotalVirtual=0,AvailableVirtual=0,AvailableExtendedVirtual=0};
        try {return Admission(count,GlobalMemoryStatusEx(ref state)?state.AvailablePhysical:0);}
        catch{return count==0;}
    }
    bool KnownProfileView(WebView2 view) {
        if(profileViews.Contains(view))return true;
        foreach(var group in parkedProfiles.Values)if(group.Views.Contains(view))return true;
        return false;
    }
    bool changingProfileTabs, openingProfileTab;
    int profileGeneration;
    long permissionEpoch;
    bool permissionPromptPending;
    WebView2 notificationConsentView;
    string notificationConsentOrigin;
    long notificationConsentEpoch;
    [System.Runtime.InteropServices.DllImport("user32.dll")]
    static extern IntPtr GetForegroundWindow();
    Button install, download, discard, cancelDownload, check, scan;
    BrowserPackages.Downloaded staged;
    System.Threading.CancellationTokenSource activeQuery;
    readonly ProgressBar transfer = new ProgressBar { Width=385, Height=7, Style=ProgressBarStyle.Marquee, Visible=false };
    WebView2 portal, viewer;
    bool working, starting, loadingProfile;
    double ReadingZoom { get { return preferences.Percent / 100.0; } }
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
        if(page!=recorder&&recorderState==1) RecorderPause(); if(page!=session)CancelConnectionCheck();
        InvalidateSiteConsent();
        foreach (var pair in tabs) pair.Value.BackColor = pair.Key == name ? Accent : PanelInk;
        foreach (Control c in content.Controls) c.Visible = c == page;
        page.BringToFront();
        RefreshWorkspaceHistory();
        if (page==session) SizeProfile();
        if (page==profileManager) {managerPreview.SelectedIndex=Math.Max(0,previewMode.SelectedIndex);RefreshProfileManager();}
    }
    Button HistoryButton(bool forward)
    {
        var button = Action(forward ? "Forward" : "Back", () => MoveWorkspace(forward));
        button.AccessibleName = "Workspace " + button.Text;
        button.AccessibleDescription = forward ? "Next workspace page. Alt+Right arrow." : "Previous workspace page. Alt+Left arrow.";
        button.AutoSize = false;
        button.MinimumSize = Size.Empty;
        button.Size = new Size(forward ? 86 : 63, 38);
        button.Padding = Padding.Empty;
        button.Enabled = false;
        return button;
    }
    // The workspace and the profile viewer never share a controller or history.
    void RefreshWorkspaceHistory()
    {
        if (IsDisposed || Disposing) return;
        bool back = false, forward = false, trusted = false, team = false;
        try {
            if (workspace.Visible && portal != null && !portal.IsDisposed) {
                var core = portal.CoreWebView2;
                if (core != null && IsPortal(core.Source)) {
                    back = core.CanGoBack;
                    forward = core.CanGoForward;
                    team = IsTeamPage(core.Source);
                    trusted = true;
                }
            }
        } catch (InvalidOperationException) { back = forward = false; }
          catch (System.Runtime.InteropServices.COMException) { back = forward = false; }
        workspaceBack.Enabled = back;
        workspaceForward.Enabled = forward;
        tabs["Team"].Enabled = trusted;
        if (workspace.Visible) {
            tabs["Team"].BackColor = team ? Accent : PanelInk;
            tabs["Workspace"].BackColor = team ? PanelInk : Accent;
        }
    }
    void MoveWorkspace(bool forward)
    {
        RefreshWorkspaceHistory();
        if (!(forward ? workspaceForward : workspaceBack).Enabled) return;
        if (forward) portal.GoForward();
        else portal.GoBack();
        portal.Focus();
    }
    bool QueueWorkspaceKey(Keys keys)
    {
        if (!workspace.Visible || IsDisposed || Disposing || !IsHandleCreated) return false;
        Button target;
        if (keys == (Keys.Alt | Keys.Left)) target = workspaceBack;
        else if (keys == (Keys.Alt | Keys.Right)) target = workspaceForward;
        else return false;
        if (!target.Enabled) return false;
        // Wait for the WebView2 accelerator callback to return before using COM.
        if (!historyQueued) {
            historyQueued = true;
            BeginInvoke((Action)delegate {
                historyQueued = false;
                if (!IsDisposed && !Disposing && workspace.Visible && target.Enabled) target.PerformClick();
            });
        }
        return true;
    }
    protected override bool ProcessCmdKey(ref Message msg, Keys keyData)
    {
        return QueueWorkspaceKey(keyData) || base.ProcessCmdKey(ref msg, keyData);
    }
    internal DesktopShell(bool test, bool storageTest = false)
    {
        checking = test; localTest=storageTest;
        Text = "Silent MultiProfile   |   Windows 1.1.0";
        Font = new Font("Segoe UI", 10);
        BackColor = Navy; ForeColor = TextInk;
        AutoScaleMode = AutoScaleMode.Dpi;
        AutoScaleDimensions = new SizeF(96F,96F);
        StartPosition = FormStartPosition.CenterScreen;
        Icon = System.Drawing.Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        var size = Screen.PrimaryScreen.WorkingArea.Size;
        MinimumSize = new Size(825, 530);
        Size = new Size(Math.Min(1360, size.Width), Math.Min(900, size.Height));
        var brand = Copy("Silent\nMultiProfile", TextInk);
        brand.Font = new Font("Segoe UI", 16, FontStyle.Bold);
        rail.Controls.Add(brand);
        rail.Controls.Add(Copy("DESKTOP   /   1.1.0", Teal));
        Tab("Workspace", ReturnHome);
        workspaceBack = HistoryButton(false);
        workspaceForward = HistoryButton(true);
        var history = Row(workspaceBack, workspaceForward);
        history.AutoSizeMode = AutoSizeMode.GrowAndShrink;
        history.AccessibleName = "Workspace history";
        rail.Controls.Add(history);
        Tab("Team", () => NavigatePortal(TeamRoute));
        tabs["Team"].Enabled = false;
        tabs["Team"].AccessibleDescription = "Open Team in this workspace. Sign-in is required. Save any changes first.";
        Tab("Profile manager",()=>Display(profileManager,"Profile manager"));
        tabs["Profile manager"].AccessibleDescription="Manage the actual local profile and its open browser tabs.";
        Tab("Operation recorder",()=>Display(recorder,"Operation recorder"));
        Tab("Browser setup", () => ShowSetup(null));
        Tab("Android devices", () => AndroidDevices.Show(this));
        Tab("Settings", () => { Display(settings,"Settings"); Note("These controls apply to this app on this PC."); });
        Tab("Profile view", () => { if (viewer != null) Display(session,"Profile view"); });
        tabs["Profile view"].Visible = false;
        rail.Controls.Add(Copy("Unsigned preview", Grey));
        var engineLabel=Copy("Open in app uses Edge WebView2. Installed browsers open in their own windows.", Grey);
        engineLabel.MaximumSize=new Size(155,0);
        rail.Controls.Add(engineLabel);
        ConstructSetup();
        ConstructSettings();
        ConstructSession();
        ConstructProfileManager();
        ConstructRecorder();
        content.Controls.AddRange(new Control[]{workspace,setup,settings,session,profileManager,recorder});
        Controls.AddRange(new Control[]{content,foot,rail});
        Display(workspace,"Workspace");
        Note("Starting the workspace...");
        Shown += async delegate {
            if (localTest) await TestProfileStorage();
            else { await LoadPortal(); if (checking) await TestShell(); }
        };
        FormClosing += delegate(object sender, FormClosingEventArgs ev) {
            if (working && ev.CloseReason == CloseReason.UserClosing && !checking) {
                ev.Cancel = true; Note("Finish or cancel the current Windows package operation first.", true);
            } else DisposeAllProfiles();
        };
        FormClosed += delegate {
            recorderTimer.Dispose();
            if (activeQuery!=null) activeQuery.Cancel();
            if (staged!=null) { staged.Dispose(); staged=null; }
        };
    }
    void ConstructSetup()
    {
        setup.Controls.Add(Copy("WINDOWS   /   SOFTWARE", Teal));
        setup.Controls.Add(TitleLine("Browser setup"));
        setup.Controls.Add(Copy("Install the browser saved in your profile, then rescan and return to Workspace. Open in app always uses Edge WebView2.", Grey));
        foreach (var guide in Browser.Guides) if (guide.CanLaunch) picker.Items.Add(guide.Name);
        picker.Items.Add("WebView2");
        picker.SelectedIndexChanged += delegate { operation.Text = ""; RefreshDetails(); };
        scan = Action("Rescan PC", () => { if (!working) Scan(); });
        setup.Controls.Add(Row(picker,scan));
        setup.Controls.Add(local);
        setup.Controls.Add(available);
        check = Action("Check version", () => Package("Check"));
        download = Action("Download", () => Package("Download"));
        cancelDownload = Action("Cancel", () => {
            if (activeQuery!=null) { activeQuery.Cancel(); cancelDownload.Enabled=false; operation.Text="Canceling..."; }
        });
        install = Action("Install downloaded file", () => Package("Install"));
        discard = Action("Discard", () => {
            if (working || staged==null) return;
            staged.Dispose(); staged=null; operation.Text="Download discarded."; RefreshDetails();
        });
        install.BackColor = Accent; download.BackColor = Accent;
        setup.Controls.Add(Row(check,download,cancelDownload));
        setup.Controls.Add(transfer);
        setup.Controls.Add(operation);
        setup.Controls.Add(Row(install,discard));
        setup.Controls.Add(Copy("Use Workspace while WinGet downloads. Return here to install the verified file before quitting the app. Close the selected browser before updating. Complete any prompts from Windows and the publisher.",Grey));
        setup.Controls.Add(TitleLine("Verified on this PC"));
        setup.Controls.Add(versions);
        setup.Controls.Add(Copy("Safari updates with Apple devices. Samsung Browser requires manual setup. Mobile app stores and system updates cannot be controlled by this Windows app.",Grey));
        setup.Controls.Add(Action("Return to workspace", ReturnHome));
        picker.SelectedIndex = 0;
    }
    readonly TextBox recorderName=new TextBox {Width=240,MaxLength=48,AccessibleName="Local workflow name"};
    readonly TextBox recorderSearch=new TextBox {Width=240,MaxLength=48,AccessibleName="Search saved workflows"};
    readonly ListBox recorderList=new ListBox {Width=555,Height=125,AccessibleName="Saved local QA workflows"};
    readonly Label recorderStatus=Copy("",Teal), recorderHelp=Copy("Only this synthetic native fixture is recorded. Create a named workflow, choose Record, use the fixture controls, then Stop and save. Review its steps before Play once. No websites, typing, account or OS activity is captured.",Grey);
    readonly Label fixtureText=Copy("LOCAL QA FIXTURE",TextInk), fixtureSide=Copy("App-local detail panel",Grey);
    readonly Panel fixtureFrame=new Panel {Size=new Size(480,260),BackColor=PanelInk,AccessibleName="Synthetic QA viewport"};
    readonly Panel fixtureSurface=new Panel {BackColor=Navy,AccessibleName="Local fixture surface"};
    readonly System.Windows.Forms.Timer recorderTimer=new System.Windows.Forms.Timer {Interval=500};
    readonly System.Diagnostics.Stopwatch recorderClock=new System.Diagnostics.Stopwatch();
    readonly List<string> recorderSteps=new List<string>();
    List<LocalWorkflow> recorderSaved=new List<LocalWorkflow>();
    int recorderState; // 0 idle, 1 recording, 2 paused, 3 stopped draft
    string fixtureSize="Desktop", fixtureOrientation="Portrait";
    bool fixturePanel=true, recorderReadFailed;
    Button recorderStart,recorderPause,recorderStop,recorderSave,recorderPlay,recorderRename,recorderDelete,recorderNew;
    LocalWorkflow RecorderSelected {get{return recorderList.SelectedItem as LocalWorkflow;}}

    void ConstructRecorder()
    {
        recorder.Controls.Add(TitleLine("Operation recorder"));
        recorder.Controls.Add(Copy("LOCAL QA WORKFLOWS / NOT WEBSITE AUTOMATION",Teal));
        recorder.Controls.Add(recorderHelp);
        recorder.Controls.Add(Row(Copy("Name",Grey),recorderName));
        recorderNew=Action("New",()=>{if(recorderState==0||checking||MessageBox.Show(this,"Discard the unsaved local draft?","New workflow",MessageBoxButtons.YesNo,MessageBoxIcon.Question,MessageBoxDefaultButton.Button2)==DialogResult.Yes)RecorderNew();});
        recorderStart=Action("Record",RecorderStart); recorderPause=Action("Pause",()=>{if(recorderState==1)RecorderPause();else RecorderResume();});
        recorderStop=Action("Stop",RecorderStop);recorderSave=Action("Save",RecorderSave);
        recorder.Controls.Add(Row(recorderNew,recorderStart,recorderPause,recorderStop,recorderSave));
        recorder.Controls.Add(recorderStatus);
        recorder.Controls.Add(TitleLine("Synthetic workspace fixture"));
        recorder.Controls.Add(Row(Action("Desktop",()=>FixtureApply("Desktop",true)),Action("Tablet",()=>FixtureApply("Tablet",true)),Action("Phone",()=>FixtureApply("Phone",true))));
        recorder.Controls.Add(Row(Action("Portrait",()=>FixtureApply("Portrait",true)),Action("Landscape",()=>FixtureApply("Landscape",true)),Action("Show panel",()=>FixtureApply("PanelOn",true)),Action("Hide panel",()=>FixtureApply("PanelOff",true))));
        fixtureSurface.Controls.Add(fixtureText); fixtureText.Location=new Point(10,10);
        fixtureSurface.Controls.Add(fixtureSide);fixtureSide.Location=new Point(10,40);
        fixtureFrame.Controls.Add(fixtureSurface);recorder.Controls.Add(fixtureFrame);
        recorder.Controls.Add(TitleLine("Saved workflows"));
        recorder.Controls.Add(Row(Copy("Search",Grey),recorderSearch));
        recorder.Controls.Add(recorderList);
        recorderPlay=Action("Review / play once",()=>{var w=RecorderSelected;if(w!=null&&recorderState==0&&((checking&&localTest)||(!checking&&MessageBox.Show(this,"Reset the local fixture, then apply these steps once?\n\n"+String.Join(" > ",w.Steps),"Review local workflow",MessageBoxButtons.YesNo,MessageBoxIcon.Question,MessageBoxDefaultButton.Button2)==DialogResult.Yes)))RecorderReplay(w);});
        recorderRename=Action("Rename",()=>RecorderRenameSelected());
        recorderDelete=Action("Delete",()=>RecorderDeleteSelected());
        recorder.Controls.Add(Row(recorderPlay,recorderRename,recorderDelete));
        recorder.Controls.Add(Action("Settings / tutorial",()=>{recorderHelp.Visible=!recorderHelp.Visible;Note("Recorder settings: this PC only; 50 workflows, 100 explicit fixture steps each; one-pass reviewed playback; no imports or background capture.");}));
        recorderSearch.TextChanged+=delegate{RecorderRefreshList();};
        recorderList.SelectedIndexChanged+=delegate{RecorderUpdate();};
        recorderTimer.Tick+=delegate{RecorderUpdate();};
        if(!checking) {
            try{recorderSaved=LocalWorkflow.Read(DataPath("Recorder"));}
            catch{recorderReadFailed=true;}
        }
        RecorderResetFixture();RecorderRefreshList();RecorderUpdate();
    }
    void RecorderRefreshList()
    {
        recorderList.Items.Clear();
        foreach(var w in recorderSaved)if(w.Name.IndexOf(recorderSearch.Text,StringComparison.OrdinalIgnoreCase)>=0)recorderList.Items.Add(w);
    }
    void RecorderUpdate()
    {
        if(recorderStart==null||recorderPlay==null)return;
        recorderStatus.Text=(recorderReadFailed?"Saved workflows unavailable; changes disabled. ":String.Empty)+new[]{"Idle","Recording","Paused","Stopped draft"}[recorderState]+" | "+recorderSteps.Count+" steps | "+recorderClock.Elapsed.ToString(@"hh\:mm\:ss");
        recorderStart.Enabled=recorderState==0&&!recorderReadFailed;
        recorderPause.Enabled=recorderState==1||recorderState==2;recorderPause.Text=recorderState==2?"Resume":"Pause";
        recorderStop.Enabled=recorderState==1||recorderState==2;
        recorderSave.Enabled=recorderState==3&&recorderSteps.Count>0&&!recorderReadFailed;
        recorderPlay.Enabled=recorderRename.Enabled=recorderDelete.Enabled=recorderState==0&&!recorderReadFailed&&RecorderSelected!=null;
        recorderNew.Enabled=true;
    }
    void RecorderResetFixture(){fixtureSize="Desktop";fixtureOrientation="Portrait";fixturePanel=true;FixtureRender();}
    void FixtureRender()
    {
        Size size=fixtureSize=="Phone"?new Size(115,225):fixtureSize=="Tablet"?new Size(180,235):new Size(450,220);
        if(fixtureOrientation=="Landscape"&&fixtureSize!="Desktop")size=new Size(size.Height,size.Width);
        fixtureSurface.Size=size;fixtureSurface.Location=new Point((fixtureFrame.Width-size.Width)/2,(fixtureFrame.Height-size.Height)/2);
        fixtureText.Text=fixtureSize+" / "+fixtureOrientation;fixtureSide.Visible=fixturePanel;
    }
    void FixtureApply(string step,bool capture)
    {
        if(!LocalWorkflow.Allowed(step))throw new InvalidDataException();
        if(step=="Desktop"||step=="Tablet"||step=="Phone")fixtureSize=step;
        else if(step=="Portrait"||step=="Landscape")fixtureOrientation=step;
        else fixturePanel=step=="PanelOn";
        FixtureRender();
        if(capture&&recorderState==1) {
            if(recorderSteps.Count<100)recorderSteps.Add(step);
            if(recorderSteps.Count==100)RecorderStop();
        }
        RecorderUpdate();
    }
    void RecorderNew(){recorderClock.Reset();recorderTimer.Stop();recorderSteps.Clear();recorderState=0;recorderName.Clear();RecorderResetFixture();RecorderUpdate();}
    void RecorderStart(){if(recorderState!=0||recorderReadFailed)return;RecorderResetFixture();recorderSteps.Clear();recorderState=1;recorderClock.Restart();recorderTimer.Start();RecorderUpdate();}
    void RecorderPause(){if(recorderState!=1)return;recorderClock.Stop();recorderState=2;recorderTimer.Stop();RecorderUpdate();}
    void RecorderResume(){if(recorderState!=2)return;recorderState=1;recorderClock.Start();recorderTimer.Start();RecorderUpdate();}
    void RecorderStop(){if(recorderState!=1&&recorderState!=2)return;recorderClock.Stop();recorderTimer.Stop();recorderState=3;RecorderUpdate();}
    bool RecorderCommit(List<LocalWorkflow> next)
    {
        if(recorderReadFailed)return false;
        try{LocalWorkflow.Write(DataPath("Recorder"),next);recorderSaved=next;RecorderRefreshList();RecorderUpdate();return true;}
        catch {Note("Unable to save workflows. Prior saved workflows remain unchanged.",true);return false;}
    }
    void RecorderSave()
    {
        if(recorderState!=3||recorderSteps.Count==0)return;
        try{
            var w=new LocalWorkflow(recorderName.Text.Trim(),recorderSteps);
            var next=new List<LocalWorkflow>(recorderSaved){w};
            if(RecorderCommit(next)){RecorderNew();Note("Local workflow saved.");}
        }catch{Note("Enter a unique workflow name (letters, digits, spaces, hyphens, underscores).",true);}
    }
    void RecorderReplay(LocalWorkflow w)
    {
        if(recorderState!=0||w==null)return;
        RecorderResetFixture();
        foreach(string step in w.Steps)FixtureApply(step,false);
        Note("Applied "+w.Steps.Length+" recorded fixture steps once. No website or network action.");
    }
    void RecorderRenameSelected()
    {
        var w=RecorderSelected;if(recorderState!=0||w==null)return;
        try {
            var edited=new LocalWorkflow(recorderName.Text.Trim(),w.Steps);
            if(!checking&&MessageBox.Show(this,"Rename the selected local workflow?","Rename workflow",MessageBoxButtons.YesNo,MessageBoxIcon.Question,MessageBoxDefaultButton.Button2)!=DialogResult.Yes)return;
            var next=new List<LocalWorkflow>(recorderSaved);next[next.IndexOf(w)]=edited;RecorderCommit(next);
        }catch{Note("Enter the new name in the Name field first.",true);}
    }
    void RecorderDeleteSelected()
    {
        var w=RecorderSelected;if(recorderState!=0||w==null)return;
        if(!checking&&MessageBox.Show(this,"Delete this saved local workflow?","Delete workflow",MessageBoxButtons.YesNo,MessageBoxIcon.Warning,MessageBoxDefaultButton.Button2)!=DialogResult.Yes)return;
        var next=new List<LocalWorkflow>(recorderSaved);next.Remove(w);RecorderCommit(next);
    }
    static Button RecorderButton(Control root,string label)
    {
        foreach(Control child in root.Controls) {
            var b=child as Button;if(b!=null&&b.Text==label)return b;
            var nested=RecorderButton(child,label);if(nested!=null)return nested;
        }
        return null;
    }
    void RecorderUiDiagnostic()
    {
        if(!checking||!localTest)throw new InvalidOperationException();
        tabs["Operation recorder"].PerformClick();
        if(!recorder.Visible)throw new InvalidOperationException("recorder panel hidden");
        recorderName.Text="UI fixture";
        recorderStart.PerformClick();RecorderButton(recorder,"Phone").PerformClick();
        recorderPause.PerformClick();RecorderButton(recorder,"Desktop").PerformClick();
        recorderPause.PerformClick();RecorderButton(recorder,"Landscape").PerformClick();
        RecorderButton(recorder,"Hide panel").PerformClick();recorderStop.PerformClick();
        if(recorderState!=3||recorderSteps.Count!=3)throw new InvalidOperationException("recorder buttons did not capture");
        recorderSave.PerformClick();if(recorderList.Items.Count!=1)throw new InvalidOperationException("recorder save failed");
        recorderList.SelectedIndex=0;recorderPlay.PerformClick(); // deterministic consent simulation, synthetic only
        if(!recorder.Visible||!fixtureSurface.Visible||fixtureSize!="Phone"||fixtureOrientation!="Landscape"||fixtureSide.Visible||
            fixtureSurface.Size!=new Size(225,115)||recorderSteps.Count!=0||
            !foot.Text.StartsWith("Applied 3 recorded fixture steps once.",StringComparison.Ordinal))
            throw new InvalidOperationException("visible fixture replay failed");
        recorderDelete.PerformClick();
        if(recorderList.Items.Count!=0||LocalWorkflow.Read(DataPath("Recorder")).Count!=0)throw new InvalidOperationException("recorder delete failed");
        Console.WriteLine("PASS visible native recorder buttons, safe fixture replay and local persistence (synthetic review consent)");
    }
    bool RecorderDiagnostic()
    {
        RecorderNew();recorderName.Text="QA fixture";
        RecorderStart();FixtureApply("Phone",true);RecorderPause();FixtureApply("Desktop",true);RecorderResume();
        FixtureApply("Landscape",true);FixtureApply("PanelOff",true);RecorderStop();
        if(recorderSteps.Count!=3||recorderSteps[0]!="Phone"||recorderSteps[1]!="Landscape"||recorderSteps[2]!="PanelOff")return false;
        RecorderSave();
        if(recorderSaved.Count!=1||recorderState!=0)return false;
        var saved=LocalWorkflow.Read(DataPath("Recorder"));
        if(saved.Count!=1||saved[0].Steps.Length!=3)return false;
        RecorderReplay(saved[0]);
        if(fixtureSize!="Phone"||fixtureOrientation!="Landscape"||fixturePanel||fixtureSurface.Size!=new Size(225,115)||recorderSteps.Count!=0)return false;
        recorderSearch.Text="nomatch";if(recorderList.Items.Count!=0)return false;
        recorderSearch.Clear();if(recorderList.Items.Count!=1)return false;
        recorderList.SelectedIndex=0;recorderName.Text="QA renamed";RecorderRenameSelected();
        if(LocalWorkflow.Read(DataPath("Recorder"))[0].Name!="QA renamed")return false;
        recorderList.SelectedIndex=0;RecorderDeleteSelected();
        if(LocalWorkflow.Read(DataPath("Recorder")).Count!=0)return false;
        try{new LocalWorkflow("no",new[]{"https://example.org/"});return false;}catch(InvalidDataException){}
        string path=Path.Combine(DataPath("Recorder"),"local-workflows-v1.json");
        File.WriteAllText(path,"[{\"name\":\"QA\",\"steps\":[\"ClickWebsite\"]}]");
        try{LocalWorkflow.Read(DataPath("Recorder"));return false;}catch(InvalidDataException){}
        File.Delete(path);
        return true;
    }
    void SettingsMessage(string message, bool warning = false)
    {
        settingsStatus.Text = message;
        settingsStatus.ForeColor = warning ? Color.FromArgb(255,196,158) : Teal;
    }
    void UpdateDraft(int percent)
    {
        draftPercent = Math.Max(75, Math.Min(150, percent));
        readingSize.Text = draftPercent.ToString(CultureInfo.InvariantCulture)+"%";
        bool changed = draftPercent != preferences.Percent || privateDefault.Checked != preferences.Private ||
            closeDefault.Checked != preferences.CloseOnReturn;
        if (changed) SettingsMessage("Changes pending. Choose Save settings to apply them.",true);
        else if (unreadableSettings) SettingsMessage("Settings could not be read. Private mode is on for safety. Save to replace the unreadable settings.",true);
        else SettingsMessage("No pending changes.");
    }
    void ShowDraft(DesktopPreferences values)
    {
        privateDefault.Checked = values.Private;
        closeDefault.Checked = values.CloseOnReturn;
        UpdateDraft(values.Percent);
    }
    void SavePreferences()
    {
        var next = new DesktopPreferences(draftPercent,privateDefault.Checked,closeDefault.Checked);
        try {
            if (!checking) next.Write(DataPath("Settings"));
        } catch {
            SettingsMessage("Unable to save. Check disk space and local folder permissions. Previous settings remain in use.",true);
            return;
        }
        preferences = next;
        unreadableSettings = false;
        if (preferences.Private) temporary.Checked = false;
        temporary.Enabled = !preferences.Private;
        try {
            if (portal != null && portal.CoreWebView2 != null) portal.ZoomFactor = ReadingZoom;
            SizeProfile();
            SettingsMessage("Saved for this Windows user. Privacy changes apply to newly opened profiles.");
        } catch { SettingsMessage("Saved. Restart the app to apply reading size.",true); }
    }
    void ConstructSettings()
    {
        if (!checking) {
            try { preferences = DesktopPreferences.Read(DataPath("Settings")); }
            catch {
                preferences = new DesktopPreferences(100,true,false);
                unreadableSettings = true;
            }
        }
        settings.Controls.Add(Copy("SETTINGS   /   THIS WINDOWS USER", Teal));
        settings.Controls.Add(TitleLine("Reading size"));
        settings.Controls.Add(Copy("The responsive preview temporarily fits the selected layout. Choose Reset in Profile view to restore your reading size.",Grey));
        settings.Controls.Add(Row(Action("Smaller",()=>UpdateDraft(draftPercent-5)),readingSize,Action("Larger",()=>UpdateDraft(draftPercent+5)),Action("Reset",()=>UpdateDraft(100))));
        settings.Controls.Add(TitleLine("In-app profile defaults"));
        settings.Controls.Add(Copy("Private mode blocks launches in installed browsers. Choose Open in app for a private session. Close separate browser windows yourself, even after signing out.",Grey));
        settings.Controls.Add(privateDefault);
        settings.Controls.Add(closeDefault);
        settings.Controls.Add(Copy("Private mode leaves existing local data and downloads in place. Closing a profile can discard unsaved work on that site.",Grey));
        var save = Action("Save settings",SavePreferences);
        save.BackColor = Accent;
        settings.Controls.Add(Row(save,Action("Revert",()=>ShowDraft(preferences)),Action("Restore defaults",()=>ShowDraft(new DesktopPreferences()))));
        settings.Controls.Add(settingsStatus);
        settings.Controls.Add(TitleLine("One-time privacy"));
        settings.Controls.Add(temporary);
        settings.Controls.Add(Copy("This choice applies immediately to the next profile only. It is unavailable when private mode is already the default. The workspace always uses a private sign-in session.",Grey));
        privateDefault.CheckedChanged += delegate { UpdateDraft(draftPercent); };
        closeDefault.CheckedChanged += delegate { UpdateDraft(draftPercent); };
        temporary.Enabled = !preferences.Private;
        ShowDraft(preferences);
        settings.Controls.Add(TitleLine("Application"));
        settings.Controls.Add(Row(Action("Check services",CheckServices),Action("App updates",()=>NavigatePortal("downloads")),Action("Runtime setup",()=>ShowSetup("WebView2"))));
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
    // Responsive layout only. Do not replace the active control or its browser state.
    readonly Panel profileCanvas=new Panel {Dock=DockStyle.Fill,BackColor=Navy,AccessibleName="Profile page"};
    readonly ComboBox previewMode=new ComboBox {Width=144, DropDownStyle=ComboBoxStyle.DropDownList,
        BackColor=PanelInk, ForeColor=TextInk, FlatStyle=FlatStyle.Flat, Margin=new Padding(4,8,4,4),
        AccessibleName="Responsive layout preview",AccessibleDescription="Fit a page size using Edge WebView2. This does not emulate a mobile OS."};
    readonly Label previewSize=Copy("",Teal);
    Button rotatePreview, resetPreview;
    bool rotatedPreview, sizingPreview;

    static readonly KeyValuePair<string,Size>[] layouts={
        new KeyValuePair<string,Size>("Full width",Size.Empty),
        new KeyValuePair<string,Size>("Compact phone",new Size(320,640)),
        new KeyValuePair<string,Size>("Phone",new Size(390,844)),
        new KeyValuePair<string,Size>("Large phone",new Size(430,932)),
        new KeyValuePair<string,Size>("Tablet",new Size(768,1024)),
        new KeyValuePair<string,Size>("Desktop",new Size(1366,768))
    };
    static Size TargetSize(int mode,bool rotated)
    {
        if (mode<=0 || mode>=layouts.Length) return Size.Empty;
        Size target=layouts[mode].Value;
        return rotated ? new Size(target.Height,target.Width) : target;
    }
    // At 100% page zoom a CSS pixel occupies dpi/96 control pixels.
    // Never enlarge a preset to fill spare space. Below the minimum zoom
    // keep the page accessible and identify the smaller viewport explicitly.
    static Rectangle FitLayout(Size area,Size target,int dpi,double reading,out double zoom,out bool limited)
    {
        zoom=reading;
        limited=false;
        if (area.Width<=0 || area.Height<=0) return Rectangle.Empty;
        if (target.IsEmpty) return new Rectangle(Point.Empty,area);
        double scale=dpi>0 ? dpi/96.0 : 1.0;
        double fit=Math.Min(area.Width/(double)target.Width,area.Height/(double)target.Height)/scale;
        limited=fit<0.25;
        zoom=Math.Max(0.25,Math.Min(1.0,fit));
        int width=Math.Min(area.Width,Math.Max(1,(int)Math.Round(target.Width*zoom*scale)));
        int height=Math.Min(area.Height,Math.Max(1,(int)Math.Round(target.Height*zoom*scale)));
        return new Rectangle((area.Width-width)/2,(area.Height-height)/2,width,height);
    }
    void SizeProfile()
    {
        if (IsDisposed || Disposing || profileCanvas.IsDisposed || rotatePreview==null || sizingPreview) return;
        int mode=previewMode.SelectedIndex;
        Size area=profileCanvas.ClientSize;
        bool active=viewer!=null && !viewer.IsDisposed && viewer.Parent==profileCanvas && viewer.CoreWebView2!=null;
        previewMode.Enabled=active;
        resetPreview.Enabled=active && mode>0;
        rotatePreview.Enabled=active && mode>0;
        if (!active || area.Width<1 || area.Height<1) { previewSize.Text=""; return; }
        sizingPreview=true;
        try {
            Size target=TargetSize(mode,rotatedPreview);
            int dpi=profileCanvas.DeviceDpi;
            double zoom;
            bool limited;
            Rectangle frame=FitLayout(area,target,dpi,ReadingZoom,out zoom,out limited);
            if (viewer.Bounds!=frame) viewer.Bounds=frame;
            if (Math.Abs(viewer.ZoomFactor-zoom)>0.000001) viewer.ZoomFactor=zoom;
            double scale=viewer.ZoomFactor*(dpi>0?dpi/96.0:1.0);
            int width=(int)Math.Round(frame.Width/scale), height=(int)Math.Round(frame.Height/scale);
            string size=String.Format(CultureInfo.InvariantCulture,"{0} x {1} CSS px   /   {2:0}%",width,height,viewer.ZoomFactor*100);
            previewSize.Text=limited ? size+"   /   Enlarge window" : size;
        } catch (InvalidOperationException) {
            previewSize.Text="View unavailable";
        } catch (System.Runtime.InteropServices.COMException) {
            previewSize.Text="View unavailable";
        } finally { sizingPreview=false; }
    }
    FlowLayoutPanel PreviewBar()
    {
        var strip=new FlowLayoutPanel { Dock=DockStyle.Top, AutoSize=true, WrapContents=true,
            AutoSizeMode=AutoSizeMode.GrowAndShrink, BackColor=PanelInk, AccessibleName="Responsive preview" };
        foreach (var layout in layouts) previewMode.Items.Add(layout.Key);
        previewSize.AccessibleName="Approximate viewport and page zoom";
        previewSize.MinimumSize=new Size(204,25);
        rotatePreview=Action("Rotate",()=>{ rotatedPreview=!rotatedPreview; SizeProfile(); });
        resetPreview=Action("Reset",()=>{ previewMode.SelectedIndex=0; previewMode.Focus(); });
        previewMode.SelectedIndexChanged+=delegate { rotatedPreview=false; SizeProfile(); };
        profileCanvas.ClientSizeChanged+=delegate { SizeProfile(); };
        strip.Controls.AddRange(new Control[]{Copy("Preview",Grey),previewMode,rotatePreview,resetPreview,previewSize});
        previewMode.SelectedIndex=0;
        return strip;
    }
    // Explicit one-shot first-party connection check using the selected profile's
    // existing WebView2 environment and a separate private diagnostic controller.
    // Never access a site cookie, arbitrary address, global proxy or account data.
    readonly TextBox expectedAddress=new TextBox{Width=170,MaxLength=45,AccessibleName="Expected IP for comparison only",BackColor=Navy,ForeColor=TextInk};
    readonly Label connectionStatus=Copy("System network / per-profile proxy unavailable",Grey);
    Button testConnection;
    bool connectionBusy; long connectionEpoch;
    WebView2 connectionProbe; TaskCompletionSource<ConnectionReport> connectionCompletion;
    sealed class ConnectionReport {
        internal string Address,Source;
    }
    static string CanonicalIp(string value) {
        if(String.IsNullOrWhiteSpace(value)||value.Length>45||value.Contains("%")||value.Trim()!=value)return null;
        System.Net.IPAddress address;
        if(!System.Net.IPAddress.TryParse(value,out address))return null;
        if(address.AddressFamily==System.Net.Sockets.AddressFamily.InterNetwork){
            string[] parts=value.Split('.');
            if(parts.Length!=4)return null;
            foreach(string part in parts){byte n;if(part.Length==0||part.Length>3||!Byte.TryParse(part,NumberStyles.None,CultureInfo.InvariantCulture,out n)||n.ToString(CultureInfo.InvariantCulture)!=part)return null;}
        }else if(address.IsIPv4MappedToIPv6)address=address.MapToIPv4();
        return address.ToString();
    }
    static ConnectionReport ParseConnection(string body) {
        if(String.IsNullOrEmpty(body)||body.Length>4096)return null;
        try {
            var obj=new JavaScriptSerializer{MaxJsonLength=4096,RecursionLimit=3}.DeserializeObject(body) as Dictionary<string,object>;
            object address,source;
            if(obj==null||obj.Count!=2||!obj.TryGetValue("address",out address)||!obj.TryGetValue("source",out source)||!(source is string))return null;
            string origin=(string)source;
            if(origin!="peer"&&origin!="relay"&&origin!="local"&&origin!="unavailable")return null;
            string ip=address is string?CanonicalIp((string)address):null;
            if((address!=null&&ip==null)||(ip==null&&origin!="unavailable")||(ip!=null&&origin=="unavailable"))return null;
            return new ConnectionReport{Address=ip,Source=origin};
        }catch{return null;}
    }
    static string DescribeConnection(ConnectionReport report,string expected) {
        if(report==null)return "Connection not verified (timeout, blocked route or invalid response).";
        if(report.Address==null)return "First-party service reachable; observed IP unavailable.";
        string source=report.Source=="peer"?"server peer":report.Source=="relay"?"relay-reported; not independent route proof":"local observation; public egress unverified";
        string comparison=expected==null?"":String.Equals(expected,report.Address,StringComparison.OrdinalIgnoreCase)?" / matches expected reference":" / differs from expected reference";
        return "Reachable / "+report.Address+" ("+source+")"+comparison;
    }
    static string ReadConnectionBody(Stream stream) {
        if(stream==null)return null;
        using(stream)using(var buffer=new MemoryStream()){
            byte[] chunk=new byte[512];int n;
            while((n=stream.Read(chunk,0,chunk.Length))>0){if(buffer.Length+n>4096)return null;buffer.Write(chunk,0,n);}
            return new System.Text.UTF8Encoding(false,true).GetString(buffer.ToArray());
        }
    }
    bool CurrentConnectionOrigin(WebView2 origin,int generation) {
        return !IsDisposed&&!Disposing&&generation==profileGeneration&&origin==viewer&&session.Visible&&ManagerReady(origin);
    }
    bool AllowedConnectionTarget(string target) {
        if(String.Equals(target,Program.Portal+"api/connection",StringComparison.Ordinal))return true;
        Uri uri;
        return checking&&localTest&&Uri.TryCreate(target,UriKind.Absolute,out uri)&&uri.Scheme=="http"&&uri.Host=="127.0.0.1"&&uri.AbsolutePath=="/api/connection"&&String.IsNullOrEmpty(uri.Query)&&String.IsNullOrEmpty(uri.Fragment)&&String.IsNullOrEmpty(uri.UserInfo);
    }
    void CancelConnectionCheck() {
        unchecked{connectionEpoch++;}if(connectionCompletion!=null)connectionCompletion.TrySetResult(null);
        // The asynchronous check owns and disposes its controller after the response callback and navigation settle.
        if(connectionStatus!=null)connectionStatus.Text="System network / per-profile proxy unavailable";
    }
    async Task<ConnectionReport> RunConnectionCheck(WebView2 origin,string target) {
        if(!AllowedConnectionTarget(target)||!ManagerReady(origin)||connectionProbe!=null||!CanAddController())return null;
        int generation=profileGeneration;
        if(!CurrentConnectionOrigin(origin,generation))return null;
        var completed=new TaskCompletionSource<ConnectionReport>(TaskCreationOptions.RunContinuationsAsynchronously); var navigationFinished=new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);connectionCompletion=completed;
        var probe=new WebView2{DefaultBackgroundColor=Navy,Dock=DockStyle.None,Visible=false,Size=new Size(1,1)};
        connectionProbe=probe;profileCanvas.Controls.Add(probe);
        try {
            var environment=origin.CoreWebView2.Environment;
            var options=environment.CreateCoreWebView2ControllerOptions();
            options.ProfileName="SMPConnectionProbe";options.IsInPrivateModeEnabled=true;
            var init=probe.EnsureCoreWebView2Async(environment,options);
            if(await Task.WhenAny(init,Task.Delay(10000))!=init)return null;
            await init;
            if(completed.Task.IsCompleted||connectionProbe!=probe||probe.IsDisposed||!CurrentConnectionOrigin(origin,generation))return null;
            var core=probe.CoreWebView2;
            if(!String.Equals(Path.GetFullPath(core.Environment.UserDataFolder),Path.GetFullPath(environment.UserDataFolder),StringComparison.OrdinalIgnoreCase)||
                !core.Profile.IsInPrivateModeEnabled||!String.Equals(core.Profile.ProfileName,options.ProfileName,StringComparison.OrdinalIgnoreCase))return null;
            core.Settings.AreHostObjectsAllowed=false;core.Settings.IsWebMessageEnabled=false;core.Settings.IsScriptEnabled=false;
            core.Settings.AreDevToolsEnabled=false;core.Settings.AreDefaultContextMenusEnabled=false;
            ulong navigation=0; core.NavigationStarting+=(s,e)=>{if(e.Uri=="about:blank"&&!e.IsRedirected)return;if(e.IsRedirected||!String.Equals(e.Uri,target,StringComparison.Ordinal)){e.Cancel=true;completed.TrySetResult(null);return;}navigation=e.NavigationId;};
            core.NewWindowRequested+=(s,e)=>e.Handled=true;
            core.PermissionRequested+=(s,e)=>{e.State=CoreWebView2PermissionState.Deny;e.Handled=true;};
            core.BasicAuthenticationRequested+=(s,e)=>e.Cancel=true;
            core.DownloadStarting+=(s,e)=>e.Cancel=true;
            core.ServerCertificateErrorDetected+=(s,e)=>e.Action=CoreWebView2ServerCertificateErrorAction.Cancel;
            core.ProcessFailed+=(s,e)=>completed.TrySetResult(null);
            core.AddWebResourceRequestedFilter("*",CoreWebView2WebResourceContext.All,CoreWebView2WebResourceRequestSourceKinds.All);
            core.WebResourceRequested+=(s,e)=>{
                if(e.Request.Uri=="about:blank")return; if(!String.Equals(e.Request.Uri,target,StringComparison.Ordinal)||e.Request.Method!="GET"){
                    e.Response=environment.CreateWebResourceResponse(new MemoryStream(new byte[0]),403,"Blocked","Content-Type: text/plain");return;
                }
                try{
                    foreach(string header in new[]{"Cookie","Authorization","Referer"})if(e.Request.Headers.Contains(header))e.Request.Headers.RemoveHeader(header);
                    e.Request.Headers.SetHeader("Cache-Control","no-cache, no-store"); if(checking&&localTest)Console.WriteLine("Connection QA: exact GET request allowed");
                }catch{e.Response=environment.CreateWebResourceResponse(new MemoryStream(new byte[0]),403,"Blocked","Content-Type: text/plain");completed.TrySetResult(null);}
            };
            core.NavigationCompleted+=(s,e)=>{if(navigation!=0&&navigation==e.NavigationId){navigationFinished.TrySetResult(true);if(!e.IsSuccess){if(checking&&localTest)Console.WriteLine("Connection QA: navigation failed "+e.WebErrorStatus);completed.TrySetResult(null);}}};
            core.WebResourceResponseReceived+=async (s,e)=>{
                if(!String.Equals(e.Request.Uri,target,StringComparison.Ordinal)||e.Request.Method!="GET")return;
                try{
                    var response=e.Response; if(checking&&localTest)Console.WriteLine("Connection QA: response status "+response.StatusCode);
                    if(response.StatusCode!=200||!response.Headers.Contains("Content-Type")||!String.Equals(response.Headers.GetHeader("Content-Type").Split(';')[0].Trim(),"application/json",StringComparison.OrdinalIgnoreCase)||!response.Headers.Contains("Cache-Control")||response.Headers.GetHeader("Cache-Control").IndexOf("no-store",StringComparison.OrdinalIgnoreCase)<0){completed.TrySetResult(null);return;}
                    Stream stream=await response.GetContentAsync();
                    string body=await Task.Run(()=>ReadConnectionBody(stream));
                    var report=ParseConnection(body);if(checking&&localTest)Console.WriteLine("Connection QA: parsed report "+(report!=null));completed.TrySetResult(report);
                }catch{completed.TrySetResult(null);}
            };
            if(checking&&localTest)Console.WriteLine("Connection QA: exact profile environment verified");core.Navigate(target);
            if(await Task.WhenAny(completed.Task,Task.Delay(12000))!=completed.Task)completed.TrySetResult(null);
            // Never dispose a WebView2 synchronously inside its response callback.
            await Task.WhenAny(navigationFinished.Task,Task.Delay(1800));
            if(!probe.IsDisposed&&!navigationFinished.Task.IsCompleted)try{core.Stop();}catch{}
            await Task.Delay(75);
            return CurrentConnectionOrigin(origin,generation)?await completed.Task:null;
        }catch{return null;}
        finally {
            if(connectionProbe==probe){connectionProbe=null;connectionCompletion=null;if(!profileCanvas.IsDisposed)profileCanvas.Controls.Remove(probe);}
            if(!probe.IsDisposed)probe.Dispose();
        }
    }
    async void TestSelectedConnection() {
        if(connectionBusy||viewer==null||!session.Visible)return;
        string expected=String.IsNullOrWhiteSpace(expectedAddress.Text)?null:CanonicalIp(expectedAddress.Text.Trim());
        if(!String.IsNullOrWhiteSpace(expectedAddress.Text)&&expected==null){connectionStatus.Text="Enter a valid IPv4 or IPv6 reference.";return;}
        var origin=viewer;int generation=profileGeneration;long epoch=connectionEpoch;
        connectionBusy=true;testConnection.Enabled=false;connectionStatus.Text="Checking selected profile's current system network...";
        try {
            var result=await RunConnectionCheck(origin,Program.Portal+"api/connection");
            if(epoch==connectionEpoch&&CurrentConnectionOrigin(origin,generation))connectionStatus.Text=DescribeConnection(result,expected);
        }finally{
            connectionBusy=false;if(!IsDisposed&&!Disposing)RefreshProfileTabs();
        }
    }
    FlowLayoutPanel ConnectionBar() {
        var strip=new FlowLayoutPanel{Dock=DockStyle.Top,AutoSize=true,WrapContents=true,BackColor=PanelInk,AccessibleName="Profile connection check"};
        testConnection=Action("Test Connection",TestSelectedConnection);testConnection.Enabled=false;
        strip.Controls.AddRange(new Control[]{Copy("Expected IP (comparison only)",Grey),expectedAddress,testConnection,connectionStatus});
        return strip;
    }
    async Task<ConnectionReport> TestLoopbackConnection(WebView2 origin,string body,int status) {
        var listener=new System.Net.Sockets.TcpListener(System.Net.IPAddress.Loopback,0);
        listener.Start();
        try{
            int port=((System.Net.IPEndPoint)listener.LocalEndpoint).Port;
            var requested=Task.Run(()=>{
                // Chromium may open idle speculative TCP connections before its
                // actual HTTP request. Do not mistake the first socket for GET.
                DateTime until=DateTime.UtcNow.AddSeconds(13);
                while(DateTime.UtcNow<until){
                    if(!listener.Pending()){System.Threading.Thread.Sleep(25);continue;}
                    using(var client=listener.AcceptTcpClient()){
                        client.ReceiveTimeout=700;client.SendTimeout=2000;
                        try{
                            using(var stream=client.GetStream())using(var reader=new StreamReader(stream,System.Text.Encoding.ASCII,false,512,true)){
                                string first=reader.ReadLine(),line;
                                if(first==null||!first.StartsWith("GET /api/connection HTTP/",StringComparison.Ordinal))continue;
                                int length=first.Length;
                                do{line=reader.ReadLine();if(line==null)break;length+=line.Length;if(length>8192)throw new InvalidDataException();}while(line.Length>0);
                                if(line==null)continue;
                                Console.WriteLine("Connection QA: loopback server received exact HTTP GET");
                                byte[] bytes=System.Text.Encoding.UTF8.GetBytes(body);
                                string headers="HTTP/1.1 "+status+" "+(status==200?"OK":status==302?"Found":"Unavailable")+"\r\n"+(status==302?"Location: http://127.0.0.1:"+port+"/denied\r\n":"")+"Content-Type: application/json\r\nCache-Control: no-store\r\nContent-Length: "+bytes.Length+"\r\nConnection: close\r\n\r\n";
                                byte[] head=System.Text.Encoding.ASCII.GetBytes(headers);
                                stream.Write(head,0,head.Length);stream.Write(bytes,0,bytes.Length);stream.Flush();
                                return true;
                            }
                        }catch(IOException){/* An idle or abandoned socket is not a request. */}
                    }
                }
                return false;
            });
            var result=await RunConnectionCheck(origin,"http://127.0.0.1:"+port+"/api/connection");
            if(await Task.WhenAny(requested,Task.Delay(3000))!=requested||!await requested)throw new InvalidOperationException("No runtime loopback response sent"); if(status==302){await Task.Delay(200);while(listener.Pending()){using(var client=listener.AcceptTcpClient()){client.ReceiveTimeout=400;try{using(var stream=client.GetStream())using(var reader=new StreamReader(stream)){var line=reader.ReadLine();if(line!=null&&line.StartsWith("GET /denied ",StringComparison.Ordinal))throw new InvalidOperationException("redirect request was sent");}}catch(IOException){}}}}
            return result;
        }finally{listener.Stop();}
    }
    void ConstructSession()
    {
        var header = new Panel { Dock=DockStyle.Top, Height=50, BackColor=PanelInk };
        var close = Action("Close profile",()=>{ DisposeProfile(); if(parkedProfiles.Count>0)Display(profileManager,"Profile manager");else ReturnHome(); }); close.Dock=DockStyle.Right;
        var back = Action("Back",()=>{ if (viewer!=null && viewer.CanGoBack) viewer.GoBack(); }); back.Dock=DockStyle.Left;
        var reload = Action("Reload",()=>{ if (viewer!=null && viewer.CoreWebView2!=null) viewer.Reload(); }); reload.Dock=DockStyle.Left;
        var forward = Action("Forward",()=>{ if (viewer!=null && viewer.CanGoForward) viewer.GoForward(); }); forward.Dock=DockStyle.Left;
        bookmarksButton=Action("Bookmarks",ShowBookmarks); bookmarksButton.Dock=DockStyle.Right; bookmarksButton.Enabled=false;
        header.Controls.AddRange(new Control[]{address,reload,forward,back,bookmarksButton,close});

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
        var tabStrip=new FlowLayoutPanel {Dock=DockStyle.Top,AutoSize=true,AutoSizeMode=AutoSizeMode.GrowAndShrink,WrapContents=true,BackColor=PanelInk,AccessibleName="In-app browser tabs"};
        newProfileTabButton=Action("New tab",()=>RequestProfileTab(viewer,"about:blank"));
        closeProfileTabButton=Action("Close tab",CloseProfileTab);
        profileTabPicker.SelectedIndexChanged+=delegate {if(!changingProfileTabs && profileTabPicker.SelectedIndex>=0 && profileTabPicker.SelectedIndex<profileViews.Count)SelectProfileTab(profileViews[profileTabPicker.SelectedIndex]);};
        tabStrip.Controls.AddRange(new Control[]{Copy("Tabs",Grey),profileTabPicker,newProfileTabButton,closeProfileTabButton});
        session.Controls.AddRange(new Control[]{profileCanvas,PreviewBar(),ConnectionBar(),tabStrip,header,bar});
        RefreshProfileTabs();
    }
    const string SavedProfilesRoute="dashboard/profiles";
    static string ProfilesDestination(string before,string current,bool confirmed) {
        if(!confirmed || !String.Equals(before,current,StringComparison.Ordinal) || !IsPortal(current) ||
            new Uri(current).AbsolutePath.TrimEnd('/')=="/"+SavedProfilesRoute)return null;
        return Program.Portal+SavedProfilesRoute;
    }
    void OpenSavedProfiles() {
        // The existing signed-in workspace remains the source of saved profiles and engine selections.
        // No new account bridge, copied session cookie or stored private profile inventory.
        if(portal==null||portal.IsDisposed||portal.CoreWebView2==null||!IsPortal(portal.CoreWebView2.Source)) {ReturnHome();return;}
        var core=portal.CoreWebView2;string before=core.Source;
        if(new Uri(before).AbsolutePath.TrimEnd('/')=="/"+SavedProfilesRoute){ReturnHome();return;}
        bool confirmed=!checking && MessageBox.Show(this,"Open saved profiles in the workspace? Unsaved changes on its current page may be lost.","Open saved profiles?",MessageBoxButtons.YesNo,MessageBoxIcon.Question,MessageBoxDefaultButton.Button2)==DialogResult.Yes;
        if(IsDisposed||Disposing||portal==null||portal.IsDisposed||portal.CoreWebView2!=core)return;
        string next=ProfilesDestination(before,core.Source,confirmed);
        if(next!=null){ReturnHome();core.Navigate(next);}
    }
    void ConstructProfileManager() {
        profileManager.Controls.Add(Copy("NATIVE WORKSPACE   /   LOCAL LIFECYCLE",Teal));
        profileManager.Controls.Add(TitleLine("Profile manager"));
        profileManager.Controls.Add(Copy("Saved names and settings live in the authenticated workspace. Switch between actual local WebView2 profiles here. Only the selected profile is visible; other open profiles retain their independent local session.",Grey));
        managerSaved=Action("Open saved profiles",OpenSavedProfiles);
        profileManager.Controls.Add(Row(managerSaved,Action("Browser setup",()=>ShowSetup(null)),Action("Android devices",()=>AndroidDevices.Show(this))));
        profileManager.Controls.Add(managerProfile);profileManager.Controls.Add(managerRuntime);profileManager.Controls.Add(managerSummary);
        resumeRunning=Action("Switch profile",()=> {
            var group=runningPicker.SelectedItem as RunningProfile;
            if(group!=null&&!loadingProfile&&!openingProfileTab)RestoreRunningProfile(group.Id);
        });
        runningPicker.SelectedIndexChanged+=delegate {if(!updatingRunning)RefreshManagerActions();};
        profileManager.Controls.Add(Row(Copy("Running profiles",Grey),runningPicker,resumeRunning));
        managerTabs.Columns.Add("Tab",45);managerTabs.Columns.Add("Site origin",255);managerTabs.Columns.Add("Runtime",105);managerTabs.Columns.Add("State",125);
        managerTabs.SelectedIndexChanged+=delegate {if(!refreshingManager)RefreshManagerActions();};
        managerTabs.DoubleClick+=delegate {if(managerResume.Enabled)managerResume.PerformClick();};
        profileManager.Controls.Add(managerTabs);
        foreach(var layout in layouts)managerPreview.Items.Add(layout.Key);
        managerPreview.SelectedIndex=0;
        managerResume=Action("Resume tab",ResumeManagerTab);
        managerHome=Action("Start page in new tab",()=> {if(ManagerReady(viewer)&&CanAddController()&&!openingProfileTab){Display(session,"Profile view");RequestProfileTab(viewer,Browser.StartPage);}});
        managerStop=Action("Stop local profile",StopManagedProfile);
        profileManager.Controls.Add(Row(Copy("Viewport",Grey),managerPreview,managerResume));
        profileManager.Controls.Add(Row(managerHome,managerStop,Action("Maximize / restore",()=>{WindowState=WindowState==FormWindowState.Maximized?FormWindowState.Normal:FormWindowState.Maximized;})));
        profileManager.Controls.Add(Copy("Open saved profiles to start an authorized profile. In-app browsing uses Microsoft Edge WebView2. Chrome, Firefox, Edge, Brave and Opera open separate verified installed browser windows when selected in the saved-profile workspace. Android tools use only a configured SDK and real available devices; no Android runtime is embedded here.",Grey));
        RefreshProfileManager();
    }
    bool ManagerReady(WebView2 view) {
        if(view==null||view.IsDisposed||failedProfileViews.Contains(view)||!profileViews.Contains(view))return false;
        try{return view.CoreWebView2!=null;}catch(InvalidOperationException){return false;}catch(System.Runtime.InteropServices.COMException){return false;}
    }
    WebView2 ManagerSelectedTab() {
        if(managerTabs.SelectedItems.Count!=1)return null;
        var selected=managerTabs.SelectedItems[0].Tag as WebView2;
        return profileViews.Contains(selected)?selected:null;
    }
    void RefreshManagerActions() {
        if(managerResume==null||managerStop==null||managerHome==null||IsDisposed||Disposing)return;
        managerResume.Enabled=!loadingProfile&&!openingProfileTab&&ManagerReady(ManagerSelectedTab());
        managerPreview.Enabled=managerResume.Enabled;
        managerStop.Enabled=profileViews.Count>0&&!loadingProfile&&!openingProfileTab;
        managerHome.Enabled=!loadingProfile&&!openingProfileTab&&ManagerReady(viewer)&&CanAddController();
        var group=runningPicker.SelectedItem as RunningProfile;
        if(resumeRunning!=null)resumeRunning.Enabled=!loadingProfile&&!openingProfileTab&&group!=null&&group.Id!=runningProfileId&&parkedProfiles.ContainsKey(group.Id);
    }
    void RefreshProfileManager() {
        if(IsDisposed||Disposing||managerResume==null||!profileManager.Visible)return;
        WebView2 previous=ManagerSelectedTab();
        long chosenId=runningPicker.SelectedItem is RunningProfile?((RunningProfile)runningPicker.SelectedItem).Id:runningProfileId;
        updatingRunning=true;
        try {
            runningPicker.Items.Clear();
            if(runningProfileId>0&&profileViews.Count>0)runningPicker.Items.Add(new RunningProfile{Id=runningProfileId,Views=profileViews,Selected=viewer});
            foreach(var group in parkedProfiles.Values)runningPicker.Items.Add(group);
            runningPicker.SelectedIndex=runningPicker.Items.Count>0?0:-1;
            for(int i=0;i<runningPicker.Items.Count;i++)if(((RunningProfile)runningPicker.Items[i]).Id==chosenId)runningPicker.SelectedIndex=i;
        } finally {updatingRunning=false;}
        refreshingManager=true;managerTabs.BeginUpdate();
        try {
            managerTabs.Items.Clear();
            if(profileViews.Count==0 || runningProfileId<=0) {
                managerProfile.Text="No local profile running";
                managerRuntime.Text="Runtime: not active";managerSummary.Text=parkedProfiles.Count==0?"Choose Open saved profiles to start a browser.":"Choose a running profile to resume its local browser.";
            } else {
                managerProfile.Text="P-"+runningProfileId.ToString("D4",CultureInfo.InvariantCulture)+"  /  Local profile";
                int ready=0;string runtime="not ready",privacy="not ready";
                foreach(var view in profileViews) {
                    bool current=ManagerReady(view);if(current)ready++;
                    string origin="Unavailable";
                    try{origin=ProfileTabLabel(view);if(view==viewer&&current){runtime=view.CoreWebView2.Environment.BrowserVersionString;privacy=view.CoreWebView2.Profile.IsInPrivateModeEnabled?"Private session":"Local profile data";}}catch(InvalidOperationException){}catch(System.Runtime.InteropServices.COMException){}
                    var item=new ListViewItem(new[]{(managerTabs.Items.Count+1).ToString(CultureInfo.InvariantCulture),origin,"WebView2",failedProfileViews.Contains(view)?"Stopped":current?(view==viewer?"Selected / ready":"Ready"):"Opening"});
                    item.Tag=view;managerTabs.Items.Add(item);
                    if(view==(previous??viewer))item.Selected=true;
                }
                managerRuntime.Text="Microsoft Edge WebView2  /  "+runtime;
                managerSummary.Text=privacy+"   /   "+ready.ToString(CultureInfo.InvariantCulture)+" ready of "+profileViews.Count.ToString(CultureInfo.InvariantCulture)+" local tabs / "+parkedProfiles.Count+" other running profiles / "+ControllerCount()+" total local controllers.";
            }
        } finally {managerTabs.EndUpdate();refreshingManager=false;RefreshManagerActions();}
    }
    void ResumeManagerTab() {
        var selected=ManagerSelectedTab();if(!ManagerReady(selected)||openingProfileTab||loadingProfile)return;
        int mode=managerPreview.SelectedIndex;
        Display(session,"Profile view");SelectProfileTab(selected);previewMode.SelectedIndex=mode;SizeProfile();
    }
    void StopManagedProfile() {
        if(profileViews.Count==0||loadingProfile||openingProfileTab)return;
        if(!localTest && MessageBox.Show(this,"Close all browser tabs in this local profile? Unsaved page changes may be lost. Saved profiles and regular browsing data are not deleted.","Stop local profile?",MessageBoxButtons.YesNo,MessageBoxIcon.Question,MessageBoxDefaultButton.Button2)!=DialogResult.Yes)return;
        DisposeProfile();RefreshProfileManager();Note("Local profile closed. Saved profiles were not changed.");
    }
    void ShowSetup(string name)
    {
        if (!working && staged==null && name != null && picker.Items.Contains(name)) picker.SelectedItem = name;
        Display(setup,"Browser setup");
        Note("Choose a package action here. A web page cannot install software.");
        if (!working && staged==null) Scan();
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
        download.Text=download.AccessibleName=version==null ? "Download" : "Download update";
        install.Visible=discard.Visible=staged!=null;
        install.Enabled=discard.Enabled=staged!=null && !working && staged.Name==name;
        download.Enabled=check.Enabled=scanned && !working && staged==null;
        picker.Enabled=scan.Enabled=!working && staged==null;
        cancelDownload.Visible=cancelDownload.Enabled=activeQuery!=null;
        transfer.Visible=working;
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
        if (BrowserPackages.PackageId(name)==null || checking) return;
        if (action=="Install" ? staged==null || staged.Name!=name : staged!=null) return;
        var query=action=="Install" ? null : new System.Threading.CancellationTokenSource();
        activeQuery=query;
        working=true; RefreshDetails();
        operation.Text = query!=null ? "Checking the Windows package catalog..." : "Verifying the file and waiting for publisher setup. Complete any prompts.";
        operation.ForeColor=Teal;
        try {
            BrowserPackages.Result result;
            if (query!=null) {
                var progress=new Progress<string>(value=>{
                    if (!IsDisposed && query==activeQuery && !query.IsCancellationRequested)
                        operation.Text=value;
                });
                result=await BrowserPackages.Run(name,action,progress,query.Token);
                activeQuery=null;
                if (IsDisposed || query.IsCancellationRequested) {
                    if (result.Package!=null) result.Package.Dispose();
                    if (!IsDisposed) operation.Text="Canceled. Nothing was installed.";
                    return;
                }
                staged=result.Package;
            } else {
                var ready=staged; staged=null;
                result=await Task.Run(()=>ready.Install());
                await RefreshSoftware();
            }
            if (!IsDisposed) {
                operation.Text=result.Message;
                operation.ForeColor=result.Success ? Teal : Color.FromArgb(255,196,158);
                Note(name+"   /   "+result.Message,!result.Success);
            }
        }
        catch { if (!IsDisposed) operation.Text="Windows could not complete this request. Check App Installer and rescan."; }
        finally {
            activeQuery=null;
            if (query!=null) query.Dispose();
            working=false;
            if (!IsDisposed) RefreshDetails();
        }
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
    string DataPath(string segment)
    {
        var path=checking ? diagnosticRoot : Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        if (checking) Directory.CreateDirectory(path);
        Browser.ValidatePath(path);
        foreach (string part in new[]{"SilentMultiProfile","Embedded",segment}) {
            path=Path.Combine(path,part);
            Directory.CreateDirectory(path); Browser.ValidatePath(path);
        }
        return path;
    }
    WebView2 Create(string segment,bool inPrivate)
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
            if(!trusted&&view==viewer)InvalidateSiteConsent();
            if (trusted ? !IsPortal(e.Uri) : !AllowedSite(e.Uri)) {
                e.Cancel=true;
                Note("This destination is unavailable in this view.",true);
            } else if (!trusted && viewer==view) address.Text="Opening site...";
        };
        core.NewWindowRequested += (s,e)=> {
            e.Handled=true;
            if (e.IsUserInitiated && trusted && IsPortal(e.Uri)) {
                string next=e.Uri;
                BeginInvoke((Action)delegate { if (!view.IsDisposed && view.CoreWebView2!=null && view==portal) view.CoreWebView2.Navigate(next); });
            } else if(e.IsUserInitiated && !trusted && view==viewer && session.Visible && AllowedSite(e.Uri)) {
                // Open a fresh tab from a direct user gesture only. No opener/window handle is passed to the site.
                string next=e.Uri; int generation=profileGeneration;
                BeginInvoke((Action)delegate {if(generation==profileGeneration && viewer==view && session.Visible)RequestProfileTab(view,next);});
            } else Note("Unrequested or unsupported separate window blocked.",true);
        };
        core.PermissionRequested += (s,e)=> HandleSitePermission(view,trusted,e);
        core.DownloadStarting += (s,e)=> {if(!trusted&&!SiteForeground(view))e.Cancel=true;};
        core.NotificationReceived += (s,e)=> {
            // Only a matching, foreground notification can use a previously approved one-shot request.
            bool allowed=false;
            try {allowed=!checking&&!trusted&&notificationConsentView==view&&notificationConsentEpoch==permissionEpoch&&
                SiteForeground(view)&&String.Equals(SecureOrigin(e.SenderOrigin),notificationConsentOrigin,StringComparison.Ordinal)&&
                SameSecureOrigin(e.SenderOrigin,core.Source);}
            catch {allowed=false;}
            finally {if(notificationConsentView==view){notificationConsentView=null;notificationConsentOrigin=null;}}
            if(!allowed)e.Handled=true; // Suppressed: do not falsely report that it was shown.
        };
        core.ProcessFailed += (s,e)=> {
            if (e.ProcessFailedKind==CoreWebView2ProcessFailedKind.BrowserProcessExited ||
                e.ProcessFailedKind==CoreWebView2ProcessFailedKind.RenderProcessExited) {
                if(!trusted&&KnownProfileView(view)){failedProfileViews.Add(view);RefreshProfileManager();}
                Note("This view stopped. Use the workspace recovery controls in Settings.",true);
            }
        };
        view.ZoomFactor=ReadingZoom;
    }
    // Only the app-owned expected WebView2 directory is eligible for permission migration.
    // Prior versions could save an Allow through the engine default. Clear just those states;
    // deny entries, cookies, site data and browser settings are not touched.
    static async Task ResetPersistedAllows(CoreWebView2 core,string expectedFolder) {
        if(!String.Equals(Path.GetFullPath(core.Environment.UserDataFolder),Path.GetFullPath(expectedFolder),StringComparison.OrdinalIgnoreCase))throw new InvalidOperationException("Unexpected permission profile directory");
        var profile=core.Profile;
        var before=await profile.GetNonDefaultPermissionSettingsAsync();
        if(before==null)throw new InvalidOperationException("Unable to inspect site permissions");
        foreach(var setting in before) if(setting.PermissionState==CoreWebView2PermissionState.Allow)
            await profile.SetPermissionStateAsync(setting.PermissionKind,setting.PermissionOrigin,CoreWebView2PermissionState.Default);
        var after=await profile.GetNonDefaultPermissionSettingsAsync();
        if(after==null)throw new InvalidOperationException("Unable to verify site permissions");
        foreach(var setting in after) if(setting.PermissionState==CoreWebView2PermissionState.Allow)throw new InvalidOperationException("Persisted site permission still allows access");
    }
    void InvalidateSiteConsent() {
        unchecked {permissionEpoch++;}notificationConsentView=null;notificationConsentOrigin=null;
    }
    bool SiteForeground(WebView2 view) {
        try {return !IsDisposed&&!Disposing&&Visible&&WindowState!=FormWindowState.Minimized&&IsHandleCreated&&GetForegroundWindow()==Handle&&
            session.Visible&&view!=null&&viewer==view&&!view.IsDisposed&&view.Visible&&profileViews.Contains(view)&&!failedProfileViews.Contains(view)&&view.CoreWebView2!=null;}
        catch(InvalidOperationException){return false;}catch(System.Runtime.InteropServices.COMException){return false;}
    }
    static string SecureOrigin(string value) {
        Uri u;
        if(String.IsNullOrWhiteSpace(value)||value.Length>8192||!Uri.TryCreate(value,UriKind.Absolute,out u)||u.Scheme!=Uri.UriSchemeHttps||
            String.IsNullOrEmpty(u.IdnHost)||!String.IsNullOrEmpty(u.UserInfo))return null;
        string host=u.IdnHost.ToLowerInvariant();
        if(u.HostNameType==UriHostNameType.IPv6&&!host.StartsWith("["))host="["+host+"]";
        return "https://"+host+(u.IsDefaultPort?"":":"+u.Port.ToString(CultureInfo.InvariantCulture));
    }
    static bool SameSecureOrigin(string requesting,string top) {
        string a=SecureOrigin(requesting),b=SecureOrigin(top);
        return a!=null&&b!=null&&String.Equals(a,b,StringComparison.Ordinal)&&!IsPortal(top);
    }
    static string SitePermissionName(CoreWebView2PermissionKind kind) {
        switch(kind) {
            case CoreWebView2PermissionKind.Notifications:return "display a site notification";
            case CoreWebView2PermissionKind.Camera:return "use your camera";
            case CoreWebView2PermissionKind.Microphone:return "use your microphone";
            case CoreWebView2PermissionKind.Geolocation:return "request your location";
            default:return null;
        }
    }
    static bool EligibleSitePermission(bool trusted,bool foreground,bool userInitiated,CoreWebView2PermissionKind kind,string requesting,string top) {
        return !trusted&&foreground&&userInitiated&&SitePermissionName(kind)!=null&&SameSecureOrigin(requesting,top);
    }
    static bool AllowSitePermission(bool eligible,bool affirmative,long capturedEpoch,long currentEpoch) {
        return eligible&&affirmative&&capturedEpoch==currentEpoch;
    }
    void HandleSitePermission(WebView2 view,bool trusted,CoreWebView2PermissionRequestedEventArgs e) {
        // Never allow the engine default or persisted grants from this event. If this runtime
        // cannot set nonpersistent consent, err on denial without any automatic device access.
        try {e.SavesInProfile=false;e.State=CoreWebView2PermissionState.Deny;e.Handled=true;}
        catch {try{e.State=CoreWebView2PermissionState.Deny;e.Handled=true;}catch{}return;}
        if(checking||permissionPromptPending||!SiteForeground(view)||!EligibleSitePermission(trusted,true,e.IsUserInitiated,e.PermissionKind,e.Uri,view.CoreWebView2.Source))return;
        var core=view.CoreWebView2;long epoch=permissionEpoch;int generation=profileGeneration;
        string requesting=e.Uri,origin=SecureOrigin(requesting),source=core.Source;var kind=e.PermissionKind;
        var deferral=e.GetDeferral();permissionPromptPending=true;
        try {
            BeginInvoke((Action)delegate {
                try {
                    bool current=generation==profileGeneration&&SiteForeground(view)&&view.CoreWebView2==core&&String.Equals(core.Source,source,StringComparison.Ordinal)&&
                        EligibleSitePermission(trusted,true,e.IsUserInitiated,kind,requesting,core.Source);
                    if(!AllowSitePermission(current,true,epoch,permissionEpoch))return;
                    bool answer=MessageBox.Show(this,"Site origin: "+origin+"\n\nThis site asks to "+SitePermissionName(kind)+".\nAllow this one request? Your choice is not saved. Windows privacy settings still apply.\nCamera or microphone use may continue until the site stops or its tab is closed.",
                        "Site permission",MessageBoxButtons.YesNo,MessageBoxIcon.Question,MessageBoxDefaultButton.Button2)==DialogResult.Yes;
                    current=generation==profileGeneration&&SiteForeground(view)&&view.CoreWebView2==core&&String.Equals(core.Source,source,StringComparison.Ordinal)&&
                        EligibleSitePermission(trusted,true,e.IsUserInitiated,kind,requesting,core.Source);
                    if(!AllowSitePermission(current,answer,epoch,permissionEpoch))return;
                    if(kind==CoreWebView2PermissionKind.Notifications){notificationConsentView=view;notificationConsentOrigin=origin;notificationConsentEpoch=epoch;}
                    e.State=CoreWebView2PermissionState.Allow;
                } catch {notificationConsentView=null;notificationConsentOrigin=null;try{e.State=CoreWebView2PermissionState.Deny;}catch{}}
                finally {permissionPromptPending=false;try {deferral.Complete();}catch{}}
            });
        } catch {permissionPromptPending=false;try{deferral.Complete();}catch{}}
    }
    void ReturnHome()
    {
        if (preferences.CloseOnReturn) DisposeAllProfiles();
        Display(workspace,"Workspace");
        if (portal==null) { if (!starting) StartPortal(); return; }
        Note("Workspace    /    multiprofile.silentbot.online");
        portal.Focus();
    }
    static bool IsTeamPage(string source)
    {
        return IsPortal(source) && new Uri(source).AbsolutePath.TrimEnd('/') == "/" + TeamRoute;
    }
    static string TeamDestination(string from, string current, bool confirmed)
    {
        // The caller supplies no path. Reject stale confirmations and leave an
        // existing Team form (including a draft or fragment) exactly as it is.
        if (!confirmed || !String.Equals(from,current,StringComparison.Ordinal) ||
            !IsPortal(current) || IsTeamPage(current)) return null;
        return Program.Portal + TeamRoute;
    }
    void OpenTeam()
    {
        RefreshWorkspaceHistory();
        if (!tabs["Team"].Enabled || !workspace.Visible || portal==null || portal.IsDisposed) return;
        var core=portal.CoreWebView2;
        if (core==null || !IsPortal(core.Source)) return;
        string from=core.Source;
        if (IsTeamPage(from)) { portal.Focus(); return; }
        bool confirmed=false;
        // The diagnostic exercises the real rail button but always declines.
        if (checking) checkedTeamCancel=true;
        else confirmed = MessageBox.Show(this,
            "Open Team in this workspace? Unsaved changes on the current page may be lost.\n\nChoose No to stay here and save your work.",
            "Open Team?", MessageBoxButtons.YesNo, MessageBoxIcon.Question,
            MessageBoxDefaultButton.Button2)==DialogResult.Yes;
        if (IsDisposed || Disposing || portal==null || portal.IsDisposed ||
            portal.CoreWebView2!=core || !workspace.Visible) return;
        string destination=TeamDestination(from,core.Source,confirmed);
        if (destination!=null) core.Navigate(destination);
        else if (confirmed) Note("The workspace changed. Review the current page and choose Team again.",true);
        portal.Focus();
    }
    void NavigatePortal(string route)
    {
        if (route==TeamRoute) { OpenTeam(); return; }
        if (route!="downloads") return;
        ReturnHome();
        if (portal!=null && portal.CoreWebView2!=null)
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
            await ResetPersistedAllows(portal.CoreWebView2,DataPath("Portal"));
            if(IsDisposed || portal==null || portal.IsDisposed)return;
            Guard(portal,true);
            var core=portal.CoreWebView2;
            portal.KeyDown += (sender,e) => {
                if (QueueWorkspaceKey(e.KeyData)) e.SuppressKeyPress = e.Handled = true;
            };
            core.HistoryChanged += delegate { RefreshWorkspaceHistory(); };
            core.SourceChanged += delegate {
                RefreshWorkspaceHistory();
                Uri source;
                if(Uri.TryCreate(core.Source,UriKind.Absolute,out source)&&IsPortal(core.Source)&&
                    (source.AbsolutePath.TrimEnd('/')=="/login"||source.AbsolutePath.TrimEnd('/')=="/logout"))DisposeAllProfiles();
            };
            core.ProcessFailed += (s,e) => {
                if (!IsDisposed && !Disposing && (e.ProcessFailedKind==CoreWebView2ProcessFailedKind.BrowserProcessExited ||
                    e.ProcessFailedKind==CoreWebView2ProcessFailedKind.RenderProcessExited))
                    workspaceBack.Enabled = workspaceForward.Enabled = tabs["Team"].Enabled = false;
            };
            core.WebMessageReceived += PortalMessage;
            await core.AddScriptToExecuteOnDocumentCreatedAsync(
                "if(window===window.top&&location.origin==='https://multiprofile.silentbot.online'){Object.defineProperties(window,{__SMP_DESKTOP__:{value:true},__SMP_NATIVE_LAUNCH__:{value:true}});}");
            if (IsDisposed || portal==null) return;
            core.NavigationCompleted += (s,e)=> {
                RefreshWorkspaceHistory();
                if (e.IsSuccess && IsPortal(core.Source)) Note("Workspace    /    multiprofile.silentbot.online");
                else Note("Page unavailable. Check the connection, then use Settings to reload.",true);
            };
            core.Navigate(Program.Portal+"login");
        } catch (Exception e) {
            if (!IsDisposed) {
                if (portal!=null) { portal.Dispose(); portal=null; }
                RefreshWorkspaceHistory();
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
        // Resolve the legacy marker only when opening a profile. Ordinary browsing is unchanged.
        url=fields[3]=="about:blank" ? Browser.StartPage : fields[3];
        return true;
    }
    Browser.Selection diagnosticSelection;
    void PortalMessage(object sender,CoreWebView2WebMessageReceivedEventArgs e)
    {
        if (portal==null || !IsPortal(e.Source) || !IsPortal(portal.CoreWebView2.Source))return;
        string value;
        try {value=e.TryGetWebMessageAsString();} catch {return;}
        if (String.IsNullOrEmpty(value) || value.Length>2100) return;
        if (value=="signed-out") { diagnosticSelection=null; DisposeAllProfiles(); ReturnHome(); return; }
        if (!workspace.Visible || starting) return;
        if (value.StartsWith("setup:",StringComparison.Ordinal)) {
            string name=value.Substring(6);
            if (picker.Items.Contains(name)) ShowSetup(name);
            return;
        }
        long account,id;string url;
        if (value.StartsWith("open:",StringComparison.Ordinal)) {
            var request=Browser.Selection.Parse(value);
            if (request==null) { Note("Check the saved browser and homepage, then refresh your profiles.",true); return; }
            if (preferences.Private || temporary.Checked) {
                Note("Private mode is on. Choose Open in app or change your privacy settings.",true);
                return;
            }
            if (working || loadingProfile) { Note("Wait for the current operation to finish, then retry.",true); return; }
            // --test-shell checks real WebView2 delivery without opening any installed software.
            if (checking) { diagnosticSelection=request; return; }
            try {
                var opened=request.Start();
                if (opened==null) {
                    ShowSetup(request.Name);
                    Note("No verified "+request.Name+" installation found. Check Browser setup and rescan.",true);
                    return;
                }
                Note("Requested P-"+request.Profile.ToString("D4")+" in "+opened.Name+". Close that window separately.");
            } catch {
                Note("Could not start "+request.Name+". Close any window using this profile, rescan and retry.",true);
            }
            return;
        }
        if (ParseProfile(value,out account,out id,out url)) ShowProfile(account,id,url);
    }
    void ParkSelectedProfile() {
        if(runningProfileId<=0||profileViews.Count==0)return;
        CancelConnectionCheck();expectedAddress.Clear();InvalidateSiteConsent();profileGeneration++;
        foreach(var view in profileViews)if(!view.IsDisposed)view.Visible=false;
        parkedProfiles.Add(runningProfileId,new RunningProfile{Id=runningProfileId,Selected=viewer,Views=new List<WebView2>(profileViews),BookmarkFolder=bookmarkFolder,Preview=previewMode.SelectedIndex,Rotated=rotatedPreview});
        profileViews.Clear();viewer=null;runningProfileId=0;bookmarkFolder=null;
        address.Text="";pageInput.Clear();pageInput.ClearUndo();
    }
    bool RestoreRunningProfile(long id) {
        if(openingProfileTab||loadingProfile)return false;
        RunningProfile group;
        if(!parkedProfiles.TryGetValue(id,out group))return false;
        ParkSelectedProfile();parkedProfiles.Remove(id);
        runningProfileId=id;profileViews.AddRange(group.Views);bookmarkFolder=group.BookmarkFolder;
        viewer=group.Selected;
        previewMode.SelectedIndex=group.Preview;rotatedPreview=group.Rotated;
        bookmarksButton.Enabled=bookmarkFolder!=null;
        tabs["Profile view"].Visible=true;
        Display(session,"Profile view");
        if(ManagerReady(viewer))SelectProfileTab(viewer);
        else {RefreshProfileTabs();Note("This local profile stopped. Close it and reopen from saved profiles.",true);}
        return true;
    }
    void DisposeAllProfiles() {
        foreach(var group in parkedProfiles.Values)foreach(var old in group.Views) {
            profileCanvas.Controls.Remove(old);if(!old.IsDisposed)old.Dispose();
        }
        parkedProfiles.Clear();workspaceAccount=0;failedProfileViews.Clear();
        DisposeProfile();
    }
    void DisposeProfile()
    {
        CancelConnectionCheck();expectedAddress.Clear();InvalidateSiteConsent();profileGeneration++; openingProfileTab=false; viewer=null;runningProfileId=0;
        bookmarkFolder=null; if (bookmarksButton!=null) bookmarksButton.Enabled=false;
        foreach(var old in profileViews) {failedProfileViews.Remove(old);profileCanvas.Controls.Remove(old);if(!old.IsDisposed)old.Dispose();}
        profileViews.Clear();RefreshProfileTabs();
        rotatedPreview=false;
        previewMode.SelectedIndex=0;
        SizeProfile();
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
        if (loadingProfile || openingProfileTab || account<=0 || id<=0 || !AllowedSite(url))return;
        if(workspaceAccount!=0&&workspaceAccount!=account)DisposeAllProfiles();
        workspaceAccount=account;
        bool requestedPrivate=(checking&&!localTest)||preferences.Private||temporary.Checked;
        RunningProfile existing;
        bool parked=parkedProfiles.TryGetValue(id,out existing);
        WebView2 already=parked?existing.Selected:runningProfileId==id?viewer:null;
        if(already!=null) {
            if(!ManagerReady(already)){Note("Resume the stopped profile in Profile manager, close it and reopen.",true);return;}
            if(already.CoreWebView2.Profile.IsInPrivateModeEnabled!=requestedPrivate) {
                Note("That profile is already open in a different privacy mode. Close it before reopening.",true);return;
            }
            if(parked)RestoreRunningProfile(id);else {Display(session,"Profile view");SelectProfileTab(already);}
            temporary.Checked=false;return;
        }
        if(!CanAddController()){Note("Not enough available memory or controller capacity. Close a local tab/profile and try again.",true);return;}
        loadingProfile=true;
        try {
            ParkSelectedProfile();
            bool privacy=preferences.Private || temporary.Checked;
            string folder="A"+account.ToString(CultureInfo.InvariantCulture)+"-P"+id.ToString(CultureInfo.InvariantCulture);
            if (checking && !localTest) folder="ShellCheck";
            bool privateView=(checking && !localTest)||privacy;
            var current=viewer=Create(folder,privateView);
            runningProfileId=id;profileViews.Add(current);previewMode.SelectedIndex=0;rotatedPreview=false;
            bookmarkFolder=privateView ? null : DataPath(folder);
            current.Dock=DockStyle.None;
            profileCanvas.Controls.Add(current);
            SizeProfile();
            address.Text="Opening profile...";
            Display(session,"Profile view");
            tabs["Profile view"].Visible=true;
            await current.EnsureCoreWebView2Async();
            if (IsDisposed || current!=viewer)return;
            await ResetPersistedAllows(current.CoreWebView2,DataPath(folder));
            if(IsDisposed || current!=viewer || current.IsDisposed)return;
            Guard(current,false);
            bookmarksButton.Enabled=bookmarkFolder!=null;
            SizeProfile();
            var core=current.CoreWebView2;
            ObserveProfileTab(current);
            RefreshProfileTabs();
            core.Navigate(url);
            temporary.Checked=false;
            Note("P-"+id.ToString("D4")+"    /    Edge WebView2    /    "+(privacy?"Private session":"Local profile data"));
        } finally { loadingProfile=false; RefreshProfileTabs(); }
    }
    static string ProfileTabLabel(WebView2 view) {
        Uri source;
        if(view!=null && !view.IsDisposed && view.CoreWebView2!=null && Uri.TryCreate(view.CoreWebView2.Source,UriKind.Absolute,out source) && (source.Scheme==Uri.UriSchemeHttp||source.Scheme==Uri.UriSchemeHttps)) return source.GetLeftPart(UriPartial.Authority);
        return "New tab";
    }
    void RefreshProfileTabs() {
        if(IsDisposed||Disposing||newProfileTabButton==null)return;
        changingProfileTabs=true;
        try {
            profileTabPicker.Items.Clear();
            for(int i=0;i<profileViews.Count;i++)profileTabPicker.Items.Add((i+1).ToString(CultureInfo.InvariantCulture)+"  "+ProfileTabLabel(profileViews[i]));
            profileTabPicker.SelectedIndex=profileViews.IndexOf(viewer);
            profileTabPicker.Enabled=profileViews.Count>1 && !openingProfileTab;
            newProfileTabButton.Enabled=viewer!=null && viewer.CoreWebView2!=null && !loadingProfile && !openingProfileTab && CanAddController();
            closeProfileTabButton.Enabled=viewer!=null && viewer.CoreWebView2!=null && !loadingProfile && !openingProfileTab; if(testConnection!=null)testConnection.Enabled=ManagerReady(viewer)&&!loadingProfile&&!openingProfileTab&&!connectionBusy&&CanAddController();
        } finally {changingProfileTabs=false;}
        RefreshProfileManager();
    }
    void ObserveProfileTab(WebView2 current) {
        current.CoreWebView2.NavigationCompleted+=(s,e)=>{if(e.IsSuccess&&KnownProfileView(current)){failedProfileViews.Remove(current);RefreshProfileManager();}};
        current.CoreWebView2.SourceChanged+=delegate {
            if(!profileViews.Contains(current)||current.IsDisposed)return;
            if(current==viewer)address.Text=ProfileTabLabel(current);
            RefreshProfileTabs();
        };
    }
    void SelectProfileTab(WebView2 chosen) {
        if(!profileViews.Contains(chosen)||chosen.IsDisposed||chosen.CoreWebView2==null)return;
        if(viewer!=chosen){CancelConnectionCheck();InvalidateSiteConsent();}viewer=chosen;
        foreach(var tab in profileViews)if(!tab.IsDisposed)tab.Visible=tab==chosen;
        chosen.BringToFront();address.Text=ProfileTabLabel(chosen);pageInput.Clear();pageInput.ClearUndo();
        SizeProfile();RefreshProfileTabs();chosen.Focus();
    }
    async void RequestProfileTab(WebView2 origin,string url) {
        try {await OpenProfileTab(origin,url);} catch {if(!IsDisposed && session.Visible)Note("Could not open another tab. Keep using the current tab.",true);}
    }
    async Task<WebView2> OpenProfileTab(WebView2 origin,string url) {
        if(origin==null || origin!=viewer || !profileViews.Contains(origin) || origin.IsDisposed || origin.CoreWebView2==null ||
            !session.Visible || loadingProfile || openingProfileTab || !CanAddController() || !AllowedSite(url))return null;
        int generation=profileGeneration; openingProfileTab=true;
        RefreshProfileTabs();WebView2 current=null;
        try {
            var environment=origin.CoreWebView2.Environment;
            var options=environment.CreateCoreWebView2ControllerOptions();
            options.ProfileName=origin.CoreWebView2.Profile.ProfileName;
            options.IsInPrivateModeEnabled=origin.CoreWebView2.Profile.IsInPrivateModeEnabled;
            current=new WebView2 {DefaultBackgroundColor=Navy,Dock=DockStyle.None};
            current.Bounds=origin.Bounds;profileViews.Add(current);profileCanvas.Controls.Add(current);current.SendToBack();
            await current.EnsureCoreWebView2Async(environment,options);
            if(IsDisposed || generation!=profileGeneration || current.IsDisposed || !profileViews.Contains(current))return null;
            var core=current.CoreWebView2;
            if(!String.Equals(Path.GetFullPath(core.Environment.UserDataFolder),Path.GetFullPath(environment.UserDataFolder),StringComparison.OrdinalIgnoreCase) ||
                core.Profile.IsInPrivateModeEnabled!=options.IsInPrivateModeEnabled || !String.Equals(core.Profile.ProfileName,options.ProfileName,StringComparison.OrdinalIgnoreCase))throw new InvalidOperationException("Tab outside selected profile");
            Guard(current,false);ObserveProfileTab(current);
            if(!session.Visible) {current.Visible=false;} else SelectProfileTab(current);
            core.Navigate(url);return current;
        } catch {
            if(generation==profileGeneration && current!=null){profileViews.Remove(current);profileCanvas.Controls.Remove(current);if(!current.IsDisposed)current.Dispose();if(profileViews.Contains(origin)&&!origin.IsDisposed)SelectProfileTab(origin);}
            throw;
        } finally {if(generation==profileGeneration){openingProfileTab=false;RefreshProfileTabs();}}
    }
    void CloseProfileTab() {
        if(openingProfileTab || loadingProfile || viewer==null)return;
        if(profileViews.Count==1){DisposeProfile();if(parkedProfiles.Count>0)Display(profileManager,"Profile manager");else ReturnHome();return;}
        var previous=viewer;int index=profileViews.IndexOf(previous);
        if(index<0)return;
        profileViews.RemoveAt(index);failedProfileViews.Remove(previous);profileCanvas.Controls.Remove(previous);previous.Dispose();
        SelectProfileTab(profileViews[Math.Min(index,profileViews.Count-1)]);
    }
    // Bookmarks are explicit user saves only. Exclude query and fragments because they can contain session tokens.
    static bool BookmarkAllowed(string value) {
        Uri u;
        return value!=null && value.Length<=2048 && value!="about:blank" && AllowedSite(value) &&
            Uri.TryCreate(value,UriKind.Absolute,out u) && String.IsNullOrEmpty(u.Query) && String.IsNullOrEmpty(u.Fragment);
    }
    static List<string> ReadBookmarks(string folder) {
        Browser.ValidatePath(folder); string path=Path.Combine(folder,"silent-bookmarks-v1.json");
        if (!File.Exists(path)) return new List<string>();
        Browser.ValidatePath(path);
        using(var f=File.Open(path,FileMode.Open,FileAccess.Read,FileShare.Read))
        using(var reader=new StreamReader(f)) {
            if(f.Length>220000)throw new InvalidDataException();
            var list=new JavaScriptSerializer {MaxJsonLength=220000,RecursionLimit=3}.Deserialize<List<string>>(reader.ReadToEnd());
            if(list==null || list.Count>100)throw new InvalidDataException();
            var seen=new HashSet<string>(StringComparer.Ordinal);
            foreach(var item in list) if(!BookmarkAllowed(item)||!seen.Add(item))throw new InvalidDataException();
            return list;
        }
    }
    static void WriteBookmarks(string folder,List<string> list) {
        Browser.ValidatePath(folder); if(list.Count>100)throw new InvalidDataException();
        var seen=new HashSet<string>(StringComparer.Ordinal);
        foreach(var item in list)if(!BookmarkAllowed(item)||!seen.Add(item))throw new InvalidDataException();
        string path=Path.Combine(folder,"silent-bookmarks-v1.json"), temp=Path.Combine(folder,Guid.NewGuid().ToString("N")+".tmp");
        bool created=false;
        try {
            using(var f=new FileStream(temp,FileMode.CreateNew,FileAccess.Write,FileShare.None)) {
                created=true; using(var writer=new StreamWriter(f)) {writer.Write(new JavaScriptSerializer().Serialize(list));writer.Flush();f.Flush(true);}
            }
            if(File.Exists(path)){Browser.ValidatePath(path);File.Replace(temp,path,null);}else File.Move(temp,path);
            created=false;
        } finally {if(created)File.Delete(temp);}
    }
    void ShowBookmarks() {
        if (bookmarkFolder==null || viewer==null || viewer.CoreWebView2==null) return;
        var current=viewer; string folder=bookmarkFolder;
        List<string> list;
        try {list=ReadBookmarks(folder);} catch {Note("Bookmarks could not be read; no data changed.",true);return;}
        using(var dialog=new Form {Text="Profile bookmarks",StartPosition=FormStartPosition.CenterParent,Size=new Size(640,360),BackColor=Navy,ForeColor=TextInk,MinimizeBox=false,MaximizeBox=false}) {
            var entries=new ListBox {Dock=DockStyle.Fill, BackColor=Navy,ForeColor=TextInk,HorizontalScrollbar=true,AccessibleName="Profile bookmarks"};
            foreach(var item in list)entries.Items.Add(item);
            var add=Action("Save current page",()=> {
                if(current!=viewer || folder!=bookmarkFolder)return;
                string url=current.CoreWebView2.Source;
                if(!BookmarkAllowed(url)){MessageBox.Show(dialog,"Only HTTP(S) pages without credentials, query or fragment can be saved.");return;}
                if(list.Contains(url))return; if(list.Count>=100){MessageBox.Show(dialog,"Maximum of 100 bookmarks per profile.");return;}
                var next=new List<string>(list){url};
                try{WriteBookmarks(folder,next);list=next;entries.Items.Add(url);}catch{MessageBox.Show(dialog,"Unable to save; no bookmark changed.");}
            });
            var remove=Action("Remove",()=> {
                if(current!=viewer || folder!=bookmarkFolder || entries.SelectedIndex<0)return;
                int index=entries.SelectedIndex;var next=new List<string>(list);next.RemoveAt(index);
                try{WriteBookmarks(folder,next);list=next;entries.Items.RemoveAt(index);}catch{MessageBox.Show(dialog,"Unable to save; no bookmark changed.");}
            });
            var open=Action("Open",()=> {if(current==viewer && folder==bookmarkFolder && entries.SelectedIndex>=0){string url=list[entries.SelectedIndex];if(BookmarkAllowed(url)){current.CoreWebView2.Navigate(url);dialog.Close();}}});
            entries.DoubleClick+=delegate {open.PerformClick();};
            var buttons=Row(add,open,remove,Action("Close",dialog.Close));buttons.Dock=DockStyle.Bottom;
            dialog.Controls.AddRange(new Control[]{entries,buttons}); dialog.ShowDialog(this);
        }
    }
    // Close and wait for the browser process to release its user data folder before testing a reopen.
    async Task CloseDiagnosticProfile(bool fromManager=false) {
        var environment=viewer.CoreWebView2.Environment; var exited=new TaskCompletionSource<bool>();
        EventHandler<CoreWebView2BrowserProcessExitedEventArgs> handler=(s,e)=>exited.TrySetResult(true);
        environment.BrowserProcessExited+=handler;
        try {if(fromManager){Display(profileManager,"Profile manager");managerStop.PerformClick();if(profileViews.Count!=0||runningProfileId!=0||managerTabs.Items.Count!=0||managerStop.Enabled)throw new InvalidOperationException("manager stop");}else DisposeProfile(); if(await Task.WhenAny(exited.Task,Task.Delay(20000))!=exited.Task)throw new TimeoutException("Browser process did not exit for fixture");}
        finally {environment.BrowserProcessExited-=handler;}
    }
    void VerifyDiagnosticFolder(string expected) {
        if(viewer.CoreWebView2.Profile.IsInPrivateModeEnabled || !String.Equals(Path.GetFullPath(viewer.CoreWebView2.Environment.UserDataFolder),Path.GetFullPath(expected),StringComparison.OrdinalIgnoreCase))throw new InvalidOperationException("Expected regular isolated user data folder");
    }
    async Task TestProfileStorage() {
        string step="setup";
        try {
            string fixture=Path.Combine(diagnosticRoot,"fixture");Directory.CreateDirectory(fixture);
            File.WriteAllText(Path.Combine(fixture,"index.html"),"<!doctype html><title>Storage QA</title><p id='probe'>isolated fixture</p>");
            const string host="smp-storage-test.invalid"; string url="https://"+host+"/index.html";
            step="first profile";await LoadProfile(777,101,"about:blank");
            if(viewer==null||bookmarkFolder==null||viewer.CoreWebView2.Settings.IsWebMessageEnabled)throw new InvalidOperationException();
            step="synthetic permission migration";
            string testOrigin="https://"+host;
            var permissionProfile=viewer.CoreWebView2.Profile;
            await permissionProfile.SetPermissionStateAsync(CoreWebView2PermissionKind.Notifications,testOrigin,CoreWebView2PermissionState.Allow);
            await permissionProfile.SetPermissionStateAsync(CoreWebView2PermissionKind.Camera,testOrigin,CoreWebView2PermissionState.Deny);
            bool seededAllow=false;foreach(var setting in await permissionProfile.GetNonDefaultPermissionSettingsAsync())if(setting.PermissionKind==CoreWebView2PermissionKind.Notifications&&setting.PermissionState==CoreWebView2PermissionState.Allow&&SameSecureOrigin(setting.PermissionOrigin,testOrigin))seededAllow=true;
            if(!seededAllow)throw new InvalidOperationException("synthetic stale grant not seeded");
            await ResetPersistedAllows(viewer.CoreWebView2,bookmarkFolder);
            bool keptDeny=false;foreach(var setting in await permissionProfile.GetNonDefaultPermissionSettingsAsync()){
                if(setting.PermissionState==CoreWebView2PermissionState.Allow)throw new InvalidOperationException("synthetic stale grant remained");
                if(setting.PermissionKind==CoreWebView2PermissionKind.Camera&&setting.PermissionState==CoreWebView2PermissionState.Deny&&SameSecureOrigin(setting.PermissionOrigin,testOrigin))keptDeny=true;
            }
            if(!keptDeny)throw new InvalidOperationException("synthetic deny lost");
            Console.WriteLine("PASS synthetic persisted allow reset and deny preservation without device access");
            step="first profile fixture";
            viewer.CoreWebView2.SetVirtualHostNameToFolderMapping(host,fixture,CoreWebView2HostResourceAccessKind.DenyCors);
            viewer.CoreWebView2.Navigate(url);await WaitForDocument(viewer,"document.querySelector('#probe')");
            VerifyDiagnosticFolder(bookmarkFolder);
            await viewer.CoreWebView2.ExecuteScriptAsync("localStorage.setItem('probe','A')");
            var cookie=viewer.CoreWebView2.CookieManager.CreateCookie("probe","A",host,"/");
            cookie.IsSecure=true; cookie.Expires=DateTime.UtcNow.AddHours(1); cookie.SameSite=CoreWebView2CookieSameSiteKind.Strict;
            viewer.CoreWebView2.CookieManager.AddOrUpdateCookie(cookie);
            if(await viewer.CoreWebView2.ExecuteScriptAsync("localStorage.getItem('probe')==='A' && document.cookie.indexOf('probe=A')>=0")!="true")throw new InvalidOperationException();
            string first=bookmarkFolder;WriteBookmarks(first,new List<string>{url});
            step="real tabs in one profile";
            var firstView=viewer;var secondView=await OpenProfileTab(firstView,"about:blank");
            if(secondView==null || viewer!=secondView || profileViews.Count!=2 || firstView.Visible || !secondView.Visible || secondView.CoreWebView2.Settings.IsWebMessageEnabled)throw new InvalidOperationException("tab open");
            if(await OpenProfileTab(firstView,"about:blank")!=null || await OpenProfileTab(secondView,"file:///C:/invalid")!=null)throw new InvalidOperationException("inactive/disallowed tab open");
            secondView.CoreWebView2.SetVirtualHostNameToFolderMapping(host,fixture,CoreWebView2HostResourceAccessKind.DenyCors);
            secondView.CoreWebView2.Navigate(url);await WaitForDocument(secondView,"document.querySelector('#probe')");
            VerifyDiagnosticFolder(first);
            if(await secondView.CoreWebView2.ExecuteScriptAsync("localStorage.getItem('probe')==='A' && document.cookie.indexOf('probe=A')>=0")!="true")throw new InvalidOperationException("tabs do not share selected profile state");
            step="native profile manager";
            Display(profileManager,"Profile manager");RefreshProfileManager();
            if(managerTabs.Items.Count!=2 || !managerProfile.Text.StartsWith("P-0101") || !managerRuntime.Text.StartsWith("Microsoft Edge WebView2") || !managerStop.Enabled || !managerResume.Enabled)throw new InvalidOperationException("manager actual state");
            foreach(ListViewItem item in managerTabs.Items)item.Selected=false;
            managerTabs.Items[0].Selected=true;RefreshManagerActions();managerPreview.SelectedIndex=1;managerResume.PerformClick();
            if(viewer!=firstView||!session.Visible||previewMode.SelectedIndex!=1||!firstView.Visible||secondView.Visible||profileViews.Count!=2)throw new InvalidOperationException("manager select/resume");
            previewMode.SelectedIndex=0;
            Console.WriteLine("PASS native manager actual open-tab status, selection and responsive resume");
            SelectProfileTab(secondView);CloseProfileTab();
            if(viewer!=firstView||!secondView.IsDisposed||profileViews.Count!=1)throw new InvalidOperationException("tab close");
            Console.WriteLine("PASS actual selected-profile tab open, shared state, switch and close");
            await CloseDiagnosticProfile(true);
            Console.WriteLine("PASS manager stop closes all local tabs and clears status");
            step="second profile";await LoadProfile(777,102,"about:blank");
            viewer.CoreWebView2.SetVirtualHostNameToFolderMapping(host,fixture,CoreWebView2HostResourceAccessKind.DenyCors);
            viewer.CoreWebView2.Navigate(url);await WaitForDocument(viewer,"document.querySelector('#probe')");
            VerifyDiagnosticFolder(bookmarkFolder);
            if(bookmarkFolder==first||ReadBookmarks(bookmarkFolder).Count!=0||await viewer.CoreWebView2.ExecuteScriptAsync("localStorage.getItem('probe')===null && document.cookie.indexOf('probe=A')<0")!="true")throw new InvalidOperationException();
            Console.WriteLine("PASS separate account/profile folders, cookies, localStorage and bookmarks");
            await CloseDiagnosticProfile();
            step="reopen profile";await LoadProfile(777,101,"about:blank");
            viewer.CoreWebView2.SetVirtualHostNameToFolderMapping(host,fixture,CoreWebView2HostResourceAccessKind.DenyCors);
            viewer.CoreWebView2.Navigate(url);await WaitForDocument(viewer,"document.querySelector('#probe')");
            VerifyDiagnosticFolder(first);
            if(bookmarkFolder!=first || ReadBookmarks(first).Count!=1 || ReadBookmarks(first)[0]!=url) throw new InvalidOperationException("bookmark persistence");
            bool localPersisted=(await viewer.CoreWebView2.ExecuteScriptAsync("localStorage.getItem('probe')==='A'"))=="true";
            bool cookiePersisted=(await viewer.CoreWebView2.ExecuteScriptAsync("document.cookie.indexOf('probe=A')>=0"))=="true";
            Console.WriteLine("Reopen fixture storage="+localPersisted+" cookie="+cookiePersisted);
            if(!localPersisted || !cookiePersisted) throw new InvalidOperationException("profile browser state");
            Console.WriteLine("PASS reopen retained local profile session and bookmark");
            await CloseDiagnosticProfile();
            if(profileViews.Count!=0||viewer!=null||profileCanvas.Controls.Count!=0)throw new InvalidOperationException("stale tabs");
            step="private mode";temporary.Checked=true;await LoadProfile(777,101,"about:blank");
            if(bookmarkFolder!=null||bookmarksButton.Enabled||!viewer.CoreWebView2.Profile.IsInPrivateModeEnabled)throw new InvalidOperationException();
            var privateFirst=viewer;var privateSecond=await OpenProfileTab(privateFirst,"about:blank");
            if(privateSecond==null || !privateSecond.CoreWebView2.Profile.IsInPrivateModeEnabled || bookmarksButton.Enabled || bookmarkFolder!=null)throw new InvalidOperationException("private tab");
            CloseProfileTab();if(viewer!=privateFirst||profileViews.Count!=1)throw new InvalidOperationException("private tab close");
            Console.WriteLine("PASS private mode tabs do not expose persistent bookmarks");
            step="concurrent local profiles";
            privateFirst.CoreWebView2.SetVirtualHostNameToFolderMapping(host,fixture,CoreWebView2HostResourceAccessKind.DenyCors);
            privateFirst.CoreWebView2.Navigate(url);await WaitForDocument(privateFirst,"document.querySelector('#probe')");
            await privateFirst.CoreWebView2.ExecuteScriptAsync("localStorage.setItem('parallel','A')");
            await LoadProfile(777,103,"about:blank"); // current private profile stays retained independently
            var concurrent=viewer;
            if(concurrent==null||concurrent==privateFirst||privateFirst.IsDisposed||!parkedProfiles.ContainsKey(101)||privateFirst.Visible||ControllerCount()!=2)throw new InvalidOperationException("profile retention");
            concurrent.CoreWebView2.SetVirtualHostNameToFolderMapping(host,fixture,CoreWebView2HostResourceAccessKind.DenyCors);
            concurrent.CoreWebView2.Navigate(url);await WaitForDocument(concurrent,"document.querySelector('#probe')");
            if(await concurrent.CoreWebView2.ExecuteScriptAsync("localStorage.getItem('parallel')===null && localStorage.getItem('probe')===null && document.cookie.indexOf('probe=A')<0")!="true")throw new InvalidOperationException("concurrent isolation");
            await concurrent.CoreWebView2.ExecuteScriptAsync("localStorage.setItem('parallel','B')");
            Display(profileManager,"Profile manager");
            for(int index=0;index<runningPicker.Items.Count;index++)if(((RunningProfile)runningPicker.Items[index]).Id==101)runningPicker.SelectedIndex=index;
            if(!resumeRunning.Enabled)throw new InvalidOperationException("resume control unavailable");
            resumeRunning.PerformClick();
            if(viewer!=privateFirst||concurrent.Visible||!privateFirst.Visible||!parkedProfiles.ContainsKey(103)||ControllerCount()!=2||await privateFirst.CoreWebView2.ExecuteScriptAsync("localStorage.getItem('parallel')==='A'")!="true")throw new InvalidOperationException("profile switch");
            if(!RestoreRunningProfile(103)||viewer!=concurrent||await concurrent.CoreWebView2.ExecuteScriptAsync("localStorage.getItem('parallel')==='B'")!="true")throw new InvalidOperationException("profile restore");
            step="selected profile connection check";
            var result=await TestLoopbackConnection(concurrent,"{\"address\":\"203.0.113.5\",\"source\":\"peer\"}",200);
            if(result==null||result.Address!="203.0.113.5"||!DescribeConnection(result,"203.0.113.5").Contains("matches expected")||connectionProbe!=null||viewer!=concurrent)throw new InvalidOperationException("runtime connection check");
            if(await TestLoopbackConnection(concurrent,"{\"address\":\"203.0.113.5\",\"source\":\"peer\"}",503)!=null||
               await TestLoopbackConnection(concurrent,"{\"address\":\"bad\",\"source\":\"peer\"}",200)!=null||
               await TestLoopbackConnection(concurrent,"{}",302)!=null)throw new InvalidOperationException("invalid connection response");
            Console.WriteLine("PASS selected WebView2 environment loopback reachability, expected-IP match, error, malformed response and rejected redirect");
            DisposeAllProfiles();
            if(!privateFirst.IsDisposed||!concurrent.IsDisposed||ControllerCount()!=0||profileCanvas.Controls.Count!=0)throw new InvalidOperationException("all local profiles stop");
            Console.WriteLine("PASS simultaneous independent local WebView2 profiles, native switch, restore and account cleanup");
            step="native recorder UI";RecorderUiDiagnostic();
            testResult=0;
        } catch(Exception e){Console.WriteLine("FAIL profile storage "+step+" "+e.GetType().Name+" "+e.HResult);}
        finally {DisposeAllProfiles();Close();}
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
            await WaitForDocument(portal,"window.__SMP_DESKTOP__===true && window.__SMP_NATIVE_LAUNCH__===true && document.querySelector('#auth-form')");
            Console.WriteLine("PASS WebView2 portal startup");
            step="team shortcut";
            RefreshWorkspaceHistory();
            var team=tabs["Team"];
            string loginPage=portal.CoreWebView2.Source;
            if (!team.Visible || !team.Enabled || !team.TabStop || team.Parent!=rail ||
                TeamDestination(loginPage,loginPage,true)!=Program.Portal+"dashboard/team") throw new InvalidOperationException();
            team.PerformClick();
            if (!checkedTeamCancel || portal.CoreWebView2.Source!=loginPage || !workspace.Visible)
                throw new InvalidOperationException();
            await WaitForDocument(portal,"location.pathname==='/login' && document.querySelector('#auth-form')");
            Console.WriteLine("PASS WebView2 Team shortcut and cancellation preserve the sign-in page");
            step="navigation";
            NavigatePortal("downloads");
            const string downloadsReady="location.pathname==='/downloads' && window.__SMP_DESKTOP__===true && document.querySelector('#browser-search')";
            await WaitForDocument(portal,downloadsReady);
            if (!portal.CoreWebView2.Profile.IsInPrivateModeEnabled)throw new InvalidOperationException();
            step="workspace back";
            if (!workspaceBack.Enabled || workspaceForward.Enabled) throw new InvalidOperationException();
            workspaceBack.PerformClick();
            await WaitForDocument(portal,"location.pathname==='/login' && window.__SMP_DESKTOP__===true && document.querySelector('#auth-form')");
            step="workspace forward";
            if (!workspaceForward.Enabled || !QueueWorkspaceKey(Keys.Alt | Keys.Right)) throw new InvalidOperationException();
            await WaitForDocument(portal,downloadsReady);
            if (!workspaceBack.Enabled || workspaceForward.Enabled) throw new InvalidOperationException();
            Console.WriteLine("PASS workspace Back to login and Forward to downloads");
            step="selected browser bridge";
            foreach (var name in new[]{"Chrome","Edge","Firefox","Brave","Opera"}) {
                diagnosticSelection=null;
                await portal.CoreWebView2.ExecuteScriptAsync("window.chrome.webview.postMessage('open:91:21:"+name+":https://example.org/a:b')");
                for(int i=0;i<50 && diagnosticSelection==null;i++) await Task.Delay(100);
                if (diagnosticSelection==null || diagnosticSelection.Name!=name || diagnosticSelection.Account!=91 ||
                    diagnosticSelection.Profile!=21 || diagnosticSelection.Homepage!="https://example.org/a:b")
                    throw new InvalidOperationException();
                diagnosticSelection=null;
                await portal.CoreWebView2.ExecuteScriptAsync("window.chrome.webview.postMessage('open:91:21:"+name+":about:blank')");
                for(int i=0;i<50 && diagnosticSelection==null;i++) await Task.Delay(100);
                if (diagnosticSelection==null || diagnosticSelection.Name!=name ||
                    diagnosticSelection.Homepage!=Browser.StartPage) throw new InvalidOperationException();
            }
            Console.WriteLine("PASS default start page and explicit homepage delivery for five browser choices");
            await portal.CoreWebView2.ExecuteScriptAsync("window.chrome.webview.postMessage('signed-out')");
            for(int i=0;i<50 && diagnosticSelection!=null;i++) await Task.Delay(100);
            if (diagnosticSelection!=null) throw new InvalidOperationException();
            temporary.Checked=true;
            await portal.CoreWebView2.ExecuteScriptAsync("window.chrome.webview.postMessage('open:91:21:Chrome:about:blank')");
            for(int i=0;i<50 && !foot.Text.StartsWith("Private mode");i++) await Task.Delay(100);
            if (diagnosticSelection!=null || !foot.Text.StartsWith("Private mode")) throw new InvalidOperationException();
            temporary.Checked=false;
            Console.WriteLine("PASS selected browser bridge, sign-out and private mode guard");
            step="setup";
            await portal.CoreWebView2.ExecuteScriptAsync("window.chrome.webview.postMessage('setup:Firefox')");
            for(int i=0;i<80 && (working || !setup.Visible);i++) await Task.Delay(250);
            if (!setup.Visible || picker.Text!="Firefox" || working || !scanned || !check.Enabled)throw new InvalidOperationException();
            if (tabs["Team"].Enabled) throw new InvalidOperationException();
            if (workspaceBack.Enabled || workspaceForward.Enabled || QueueWorkspaceKey(Keys.Alt | Keys.Left)) throw new InvalidOperationException();
            ReturnHome();
            if (!workspace.Visible || !workspaceBack.Enabled || !portal.CoreWebView2.Source.StartsWith(Program.Portal+"downloads",StringComparison.Ordinal))throw new InvalidOperationException();
            Console.WriteLine("PASS workspace, software setup, verified scan and return");
            step="profile";
            await LoadProfile(1,1,Program.Portal+"login");
            if (viewer==null || viewer.CoreWebView2.Settings.IsWebMessageEnabled ||
                viewer.CoreWebView2.Environment.UserDataFolder==portal.CoreWebView2.Environment.UserDataFolder)throw new InvalidOperationException();
            await WaitForDocument(viewer,"document.querySelector('#auth-form') && window.__SMP_DESKTOP__===undefined && window.__SMP_NATIVE_LAUNCH__===undefined");
            if (!viewer.CoreWebView2.Profile.IsInPrivateModeEnabled || !session.Visible || !IsPortal(viewer.CoreWebView2.Source)) throw new InvalidOperationException();
            if (tabs["Team"].Enabled) throw new InvalidOperationException();
            if (workspaceBack.Enabled || workspaceForward.Enabled || QueueWorkspaceKey(Keys.Alt | Keys.Left)) throw new InvalidOperationException();
            step="responsive preview";
            var page=viewer.CoreWebView2;
            string before=page.Source;
            int full=int.Parse(await page.ExecuteScriptAsync("window.innerWidth"),CultureInfo.InvariantCulture);
            int fullHeight=int.Parse(await page.ExecuteScriptAsync("window.innerHeight"),CultureInfo.InvariantCulture);
            if (full<1 || fullHeight<1 || viewer.Bounds!=profileCanvas.ClientRectangle ||
                !tabs["Android devices"].Visible || !tabs["Android devices"].Enabled) throw new InvalidOperationException();
            for (int i=1;i<layouts.Length;i++) {
                previewMode.SelectedIndex=i;
                for (int j=0;j<2;j++) {
                    if (j==1) rotatePreview.PerformClick();
                    bool swapped=j==1,limited;
                    step="layout "+layouts[i].Key+(swapped?" rotated":"");
                    double zoom;
                    Size target=TargetSize(i,swapped);
                    Rectangle expected=FitLayout(profileCanvas.ClientSize,target,profileCanvas.DeviceDpi,ReadingZoom,out zoom,out limited);
                    if (rotatedPreview!=swapped || viewer.Bounds!=expected || Math.Abs(viewer.ZoomFactor-zoom)>0.001 ||
                        !rotatePreview.Enabled || !resetPreview.Enabled || previewSize.Text.Length==0) throw new InvalidOperationException();
                    if (limited) {
                        if (!previewSize.Text.Contains("Enlarge window")) throw new InvalidOperationException();
                        Console.WriteLine("Limited viewport for "+step);
                    } else {
                        // WebView2 rounds fractional control pixels to CSS pixels.
                        await WaitForDocument(viewer,String.Format(CultureInfo.InvariantCulture,
                            "Math.abs(window.innerWidth-{0})<=3 && Math.abs(window.innerHeight-{1})<=3",target.Width,target.Height));
                        Console.WriteLine("PASS WebView2 "+step+" "+target.Width+"x"+target.Height);
                    }
                    if (viewer.CoreWebView2!=page || page.Source!=before) throw new InvalidOperationException();
                }
            }
            step="reset preview";
            resetPreview.PerformClick();
            await WaitForDocument(viewer,String.Format(CultureInfo.InvariantCulture,"window.innerWidth==={0} && window.innerHeight==={1}",full,fullHeight));
            if (viewer.Bounds!=profileCanvas.ClientRectangle || previewMode.SelectedIndex!=0 || page.Source!=before ||
                viewer.CoreWebView2!=page || Math.Abs(viewer.ZoomFactor-ReadingZoom)>0.001) throw new InvalidOperationException();
            Console.WriteLine("PASS WebView2 viewport and zoom reset without navigation");
            previewMode.SelectedIndex=1;
            step="return and close";

            ReturnHome();
            if (viewer == null || !workspace.Visible || previewMode.SelectedIndex!=1) throw new InvalidOperationException();
            ShowDraft(new DesktopPreferences(115,true,true));
            SavePreferences();
            Display(session,"Profile view");
            if (previewMode.SelectedIndex!=1 || viewer.ZoomFactor>1.001) throw new InvalidOperationException();
            resetPreview.PerformClick();
            if (Math.Abs(viewer.ZoomFactor-1.15) > 0.01 || Math.Abs(portal.ZoomFactor-1.15) > 0.01 || temporary.Enabled)
                throw new InvalidOperationException();
            ReturnHome();
            if (viewer != null || !workspace.Visible || previewMode.SelectedIndex!=0 || rotatedPreview || profileCanvas.Controls.Count!=0) throw new InvalidOperationException();
            Console.WriteLine("PASS reading size, privacy defaults and optional close on return");
            Console.WriteLine("PASS isolated unprivileged WebView2 profile and close");
            testResult=0;
        }
        catch(Exception e) { Console.WriteLine("FAIL desktop "+step+" "+e.GetType().Name+" "+e.HResult); }
        finally { Close(); }
    }
    internal static bool SelfTest()
    {
        string from=Program.Portal+"dashboard/profiles",team=Program.Portal+"dashboard/team";
        var supported=new[]{CoreWebView2PermissionKind.Notifications,CoreWebView2PermissionKind.Camera,CoreWebView2PermissionKind.Microphone,CoreWebView2PermissionKind.Geolocation};
        foreach(var kind in supported) {
            if(!EligibleSitePermission(false,true,true,kind,"https://example.org/","https://example.org/path?x=1")||
                EligibleSitePermission(true,true,true,kind,"https://example.org/","https://example.org/path")||
                EligibleSitePermission(false,false,true,kind,"https://example.org/","https://example.org/path")||
                EligibleSitePermission(false,true,false,kind,"https://example.org/","https://example.org/path")||
                EligibleSitePermission(false,true,true,kind,"https://example.org/","https://other.example.org/")||
                EligibleSitePermission(false,true,true,kind,"https://example.org:444/","https://example.org/")||
                EligibleSitePermission(false,true,true,kind,"http://example.org/","http://example.org/")||
                EligibleSitePermission(false,true,true,kind,"https://user@example.org/","https://example.org/")||
                EligibleSitePermission(false,true,true,kind,Program.Portal,Program.Portal+"start")||
                EligibleSitePermission(false,true,true,kind,"about:blank","about:blank"))return false;
        }
        if(!SameSecureOrigin("https://EXAMPLE.org:443/","https://example.org/any")||
            EligibleSitePermission(false,true,true,CoreWebView2PermissionKind.ClipboardRead,"https://example.org/","https://example.org/")||
            AllowSitePermission(false,true,1,1)||AllowSitePermission(true,false,1,1)||AllowSitePermission(true,true,1,2)||!AllowSitePermission(true,true,1,1))return false;
        if(ProfilesDestination(team,team,true)!=from || ProfilesDestination(team,team,false)!=null || ProfilesDestination(from,from,true)!=null || ProfilesDestination(team,Program.Portal+"login",true)!=null || ProfilesDestination("https://example.org/","https://example.org/",true)!=null)return false;
        if (TeamDestination(from,from,true)!=team || TeamDestination(from,from,false)!=null ||
            TeamDestination(from,Program.Portal+"login",true)!=null ||
            TeamDestination(team,team,true)!=null || !IsTeamPage(team+"?view=members#access") ||
            IsTeamPage(team+"-other") || IsTeamPage(Program.Portal+"login?next=/dashboard/team")) return false;
        foreach (string blocked in new[]{null,"","file:///C:/example","about:blank","javascript:void(0)",
            "http://multiprofile.silentbot.online/dashboard","https://multiprofile.silentbot.online.invalid/dashboard",
            "https://other@multiprofile.silentbot.online/dashboard","https://multiprofile.silentbot.online:444/"})
            if (TeamDestination(blocked,blocked,true)!=null || IsTeamPage(blocked)) return false;
        long a,p;string link;
        foreach (var home in new[]{"about:blank",Browser.StartPage}) {
            if (!ParseProfile("profile:31:17:"+home,out a,out p,out link) ||
                a!=31 || p!=17 || link!="https://multiprofile.silentbot.online/start") return false;
        }
        if (!ParseProfile("profile:31:17:https://example.org/a:b",out a,out p,out link) ||
            a!=31 || p!=17 || link!="https://example.org/a:b" ||
            !IsPortal(Program.Portal+"dashboard") || IsPortal("https://multiprofile.silentbot.online.invalid/") ||
            IsPortal("https://multiprofile.silentbot.online:444/") || IsPortal("http://multiprofile.silentbot.online/")) return false;
        foreach (string bad in new[]{"profile:0:1:about:blank","profile:1:-1:about:blank","profile:1:2:file:///C:/invalid",
            "profile:1:2:javascript:test","profile:2:7:https://user@example.org/","setup:Chrome"}) {
            if (ParseProfile(bad,out a,out p,out link))return false;
        }
        var area=new Size(1200,600);
        double zoom;
        bool limited;
        if (FitLayout(area,Size.Empty,144,1.25,out zoom,out limited)!=new Rectangle(0,0,1200,600) || limited || zoom!=1.25 ||
            FitLayout(area,TargetSize(1,false),96,1.25,out zoom,out limited)!=new Rectangle(450,0,300,600) || limited || zoom!=0.9375 ||
            FitLayout(area,TargetSize(1,true),144,1.25,out zoom,out limited)!=new Rectangle(120,60,960,480) || limited || zoom!=1 ||
            FitLayout(new Size(100,100),TargetSize(5,false),96,1,out zoom,out limited)!=new Rectangle(0,0,100,100) || !limited || zoom!=0.25 ||
            FitLayout(Size.Empty,TargetSize(4,true),120,1,out zoom,out limited)!=Rectangle.Empty ||
            !TargetSize(-1,false).IsEmpty || !TargetSize(layouts.Length,true).IsEmpty) return false;
        foreach (int dpi in new[]{96,120,144,192}) {
            for (int i=1;i<layouts.Length;i++) {
                foreach (bool rotated in new[]{true,false}) {
                    Size target=TargetSize(i,rotated);
                    Rectangle fit=FitLayout(new Size(1600,1000),target,dpi,1.5,out zoom,out limited);
                    if (limited || zoom<0.25 || zoom>1 || fit.Left<0 || fit.Top<0 ||
                        fit.Right>1600 || fit.Bottom>1000 || Math.Abs(fit.Width*96/(dpi*zoom)-target.Width)>3 ||
                        Math.Abs(fit.Height*96/(dpi*zoom)-target.Height)>3) return false;
                }
            }
        }
        if(CanonicalIp("1")!=null||CanonicalIp("127.1")!=null||CanonicalIp("fe80::1%3")!=null||ParseConnection("{\"address\":null,\"source\":\"unavailable\"}")==null||ParseConnection("{\"address\":\"garbage\",\"source\":\"peer\"}")!=null||ParseConnection("{\"address\":\"203.0.113.7\",\"source\":\"peer\",\"unexpected\":1}")!=null)return false; if (!Admission(0,0)||Admission(1,0)||!Admission(13,1024UL*1024*1024)||Admission(64,UInt64.MaxValue))return false; if (!DesktopPreferences.SelfTest() || !BookmarkAllowed("https://example.org/path") || BookmarkAllowed("https://example.org/path?token=x") || BookmarkAllowed("https://user@example.org/") || BookmarkAllowed("about:blank") || BookmarkAllowed("file:///x") || BookmarkAllowed("https://example.org/#secret")) return false;
        using (var shell=new DesktopShell(true)) {
            if (!shell.tabs.ContainsKey("Team") || shell.tabs["Team"].Enabled ||
                shell.tabs["Team"].Parent!=shell.rail || !shell.tabs["Team"].TabStop) return false;
            if (shell.workspaceBack.Enabled || shell.workspaceForward.Enabled || shell.workspaceBack.Parent != shell.workspaceForward.Parent ||
                shell.workspaceBack.Parent.Parent != shell.rail || !shell.workspaceBack.TabStop || !shell.workspaceForward.TabStop) return false;
            shell.ShowDraft(new DesktopPreferences(120,true,true));
            if (shell.ReadingZoom!=1 || shell.preferences.Private || shell.preferences.CloseOnReturn) return false;
            shell.ShowDraft(shell.preferences);
            if (shell.draftPercent!=100 || shell.privateDefault.Checked || shell.closeDefault.Checked) return false;
            shell.UpdateDraft(200);
            if (shell.draftPercent!=150) return false;
            shell.UpdateDraft(20);
            if (shell.draftPercent!=75) return false;
            shell.ShowDraft(new DesktopPreferences(110,true,true));
            shell.SavePreferences();
            if (shell.ReadingZoom!=1.1 || !shell.preferences.Private || !shell.preferences.CloseOnReturn || shell.temporary.Enabled) return false;
            shell.ShowDraft(new DesktopPreferences());
            shell.SavePreferences();
            if (shell.ReadingZoom!=1 || shell.preferences.Private || shell.preferences.CloseOnReturn || !shell.temporary.Enabled) return false;
            if(!shell.RecorderDiagnostic())return false;
            return shell.tabs.ContainsKey("Android devices") && shell.rail.Controls.Contains(shell.tabs["Android devices"]) &&
                shell.picker.Items.Count==6 && shell.previewMode.Items.Count==layouts.Length && shell.previewMode.SelectedIndex==0 && !shell.rotatePreview.Enabled && !shell.resetPreview.Enabled && shell.viewer==null && shell.portal==null &&
                !shell.install.Enabled && !shell.download.Enabled && !shell.check.Enabled && !shell.temporary.Checked;
        }
    }
}
