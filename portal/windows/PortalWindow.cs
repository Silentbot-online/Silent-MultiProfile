using System;
using System.Diagnostics;
using System.Drawing;
using System.Windows.Forms;
using System.IO;
using System.Threading.Tasks;
using System.Collections.Generic;

internal sealed class PortalWindow : Form
{
    readonly PortalClient api = new PortalClient();
    static readonly Color Ink = Color.FromArgb(237,242,255), Muted = Color.FromArgb(182,198,220),
        PanelColor = Color.FromArgb(22,33,54), Teal = Color.FromArgb(104,222,207);
    readonly FlowLayoutPanel stack = new FlowLayoutPanel { FlowDirection = FlowDirection.TopDown,
        WrapContents = false, AutoScroll = true, Dock = DockStyle.Fill, Padding = new Padding(21,14,21,14) };
    readonly FlowLayoutPanel login = Column(), home = Column(), challenge = Column();
    readonly TextBox email = Input(), password = Input(), factor = Input();
    readonly Timer challengeTimeout = new Timer { Interval = 120000 };
    readonly Stopwatch challengeAge = new Stopwatch();
    readonly Label member = TextLine("", Teal), details = TextLine("", Muted), destination = TextLine("", Ink),
        status = TextLine("", Teal), health = TextLine("", Muted), selection = TextLine("", Muted);
    readonly ComboBox profiles = Pick(610), browsers = Pick(332), sizes = Pick(260);
    readonly Button enter = ActionButton("Sign in", true), launch = ActionButton("Open browser", true),
        pin = ActionButton("Select here", false), shortcut = ActionButton("Create shortcut", false);
    readonly ComboBox guidePicker = Pick(215);
    readonly Label inventory = TextLine("Rescan to verify local versions.", Teal), steps = TextLine("", Muted);
    readonly Button download = ActionButton("Download page", false), help = ActionButton("Update help", false);
    bool busy, allowClose;

    static TextBox Input()
    {
        return new TextBox { Width = 440, MaxLength = 256, BackColor = PanelColor, ForeColor = Ink,
            BorderStyle = BorderStyle.FixedSingle, Margin = new Padding(3,2,3,8) };
    }
    static FlowLayoutPanel Column()
    {
        return new FlowLayoutPanel { AutoSize = true, AutoSizeMode = AutoSizeMode.GrowAndShrink, Margin = Padding.Empty,
            FlowDirection = FlowDirection.TopDown, WrapContents = false };
    }
    static FlowLayoutPanel Row(params Control[] controls)
    {
        var row = new FlowLayoutPanel { AutoSize = true, AutoSizeMode = AutoSizeMode.GrowAndShrink, WrapContents = false,
            Margin = Padding.Empty };
        row.Controls.AddRange(controls);
        return row;
    }
    static ComboBox Pick(int width)
    {
        return new ComboBox { Width = width, DropDownStyle = ComboBoxStyle.DropDownList, BackColor = PanelColor,
            FlatStyle = FlatStyle.Flat, ForeColor = Ink, Margin = new Padding(3,4,9,6) };
    }
    static Label TextLine(string value, Color tone)
    {
        return new Label { Text = value, ForeColor = tone, AutoSize = true, UseMnemonic = false,
            Margin = new Padding(3,4,3,4), MaximumSize = new Size(610,0) };
    }
    static Button ActionButton(string text, bool primary)
    {
        var b = new Button { Text = text, AutoSize = true, Height = 35, FlatStyle = FlatStyle.Flat, ForeColor = Ink,
            BackColor = primary ? Color.FromArgb(75,65,210) : PanelColor, Padding = new Padding(9,3,9,3) };
        b.FlatAppearance.BorderSize = 0;
        return b;
    }
    Button ClickButton(string title, Action action)
    {
        var b = ActionButton(title,false);
        b.Click += delegate { try { action(); } catch { Report("Windows could not complete that action.", true); } };
        return b;
    }
    Button Web(string title, string suffix)
    {
        return ClickButton(title, () => Process.Start(Program.BrowserStart(suffix)));
    }
    void Report(string message, bool error = false)
    {
        status.Text = message;
        status.ForeColor = error ? Color.FromArgb(255,175,160) : Teal;
    }
    internal PortalWindow()
    {
        Text = "Silent MultiProfile   |   Windows 1.1.0";
        BackColor = Color.FromArgb(12,20,36);
        ForeColor = Ink;
        Font = new Font("Segoe UI",10);
        AutoScaleMode = AutoScaleMode.Dpi;
        AutoScaleDimensions = new SizeF(96F,96F);
        StartPosition = FormStartPosition.CenterScreen;
        MinimumSize = new Size(695,450);
        Size = new Size(700,Math.Min(860,Screen.PrimaryScreen.WorkingArea.Height));
        var title = TextLine("Silent MultiProfile", Ink);
        title.Font = new Font(Font.FontFamily,21,FontStyle.Bold);
        stack.Controls.Add(title);
        stack.Controls.Add(TextLine("WINDOWS   /   1.1.0      multiprofile.silentbot.online", Teal));
        stack.Controls.Add(status);
        stack.Controls.Add(login);
        password.UseSystemPasswordChar = true;
        factor.UseSystemPasswordChar = true;
        factor.MaxLength = 80;
        factor.AccessibleName = "Authenticator or recovery code";
        email.MaxLength = 191;
        email.AccessibleName = "Email address";
        password.AccessibleName = "Password";
        login.Controls.Add(TextLine("Email address",Ink));
        login.Controls.Add(email);
        login.Controls.Add(TextLine("Password",Ink));
        login.Controls.Add(password);
        challenge.Controls.Add(TextLine("Authenticator or recovery code",Ink));
        challenge.Controls.Add(factor);
        challenge.Controls.Add(TextLine("Use a six-digit authenticator code or one unused recovery code.",Muted));
        challenge.Controls.Add(ClickButton("Start over",() => CancelChallenge("Enter your email address and password.")));
        login.Controls.Add(challenge);
        challengeTimeout.Tick += delegate { CancelChallenge("The two-minute sign-in window expired. Please sign in again."); };
        Disposed += delegate { challengeTimeout.Dispose(); };
        enter.Click += delegate { Run(Login); };
        login.Controls.Add(Row(enter,Web("Create account","register"),Web("Forgot password","forgot-password")));
        login.Controls.Add(TextLine("Sign in with a verified account. This app keeps your session in memory only.", Muted));
        login.Controls.Add(Row(Web("Terms","terms"),Web("Privacy","privacy")));
        stack.Controls.Add(home);
        profiles.AccessibleName = "Saved profiles";
        profiles.SelectedIndexChanged += delegate { SelectBrowser(); };
        browsers.AccessibleName = "Installed browsers";
        browsers.SelectedIndexChanged += delegate { EnableActions(); };
        browsers.SelectionChangeCommitted += delegate {
            var chosen = browsers.SelectedItem as Browser;
            if (chosen != null) SelectGuide(chosen.Name);
        };
        sizes.AccessibleName = "Window size";
        sizes.Items.AddRange(new object[]{"Default size","Narrow   420 x 820","Tablet   820 x 1024","Desktop   1280 x 800"});
        sizes.SelectedIndex = 0;
        home.Controls.Add(member);
        home.Controls.Add(selection);
        home.Controls.Add(Row(ClickButton("Refresh",() => Run(RefreshAccount)),Web("Manage profiles","dashboard/profiles"),
            Web("Devices","dashboard/devices"),ClickButton("Sign out",() => Run(Logout))));
        home.Controls.Add(TextLine("Press Ctrl+Shift+L to hide this workspace and sign out of the companion.",Muted));
        KeyPreview = true;
        KeyDown += delegate(object sender, KeyEventArgs e)
        {
            if (e.KeyData != (Keys.Control | Keys.Shift | Keys.L) || busy) return;
            e.SuppressKeyPress = true;
            if (api.Account != null) Run(Logout);
            else { Erase(email); CancelChallenge("Sign-in cleared."); }
        };
        home.Controls.Add(TextLine("Saved profile",Ink));
        home.Controls.Add(profiles);
        home.Controls.Add(details);
        home.Controls.Add(destination);
        home.Controls.Add(TextLine("Verified local browser and starting window size", Ink));
        home.Controls.Add(Row(browsers,sizes));
        home.Controls.Add(TextLine("Window sizes are approximate. This PC runs real Windows browsers. Mobile hardware, OS and browser identity stay unchanged.",Muted));
        pin.Click += delegate { Run(Pin); };
        launch.Click += delegate { Run(Launch); };
        home.Controls.Add(Row(launch,pin));
        home.Controls.Add(TextLine("Each browser uses a separate folder for this account and profile. Sign-out leaves local browser data on this Windows account.",Muted));
        stack.Controls.Add(Row(TextLine("Browsers on this PC",Ink),ClickButton("Rescan browsers",() => Run(Rescan))));
        stack.Controls.Add(inventory);
        guidePicker.AccessibleName = "Browser installation and update guide";
        foreach (var guide in Browser.Guides) guidePicker.Items.Add(guide);
        guidePicker.SelectedIndexChanged += delegate { ShowGuide(); };
        download.Click += delegate { OpenGuide(false); };
        help.Click += delegate { OpenGuide(true); };
        stack.Controls.Add(Row(guidePicker,download,help));
        stack.Controls.Add(steps);
        stack.Controls.Add(TextLine("Use the publisher's installer or updater, then rescan. Versions are checked locally. Only verified Windows installations can open a profile.",Muted));
        guidePicker.SelectedIndex = 0;
        stack.Controls.Add(Row(ClickButton("Android devices",() => AndroidDevices.Show(this)),
            Web("Portal",""),Web("Companion updates","downloads")));
        shortcut.Click += delegate { try { ToggleShortcut(); } catch { Report("Could not update this desktop shortcut. Check the folder permissions.",true); } };
        stack.Controls.Add(Row(shortcut,ClickButton("Check services",() => Run(Check))));
        stack.Controls.Add(health);
        Controls.Add(stack);
        ShowAccount();
        FormClosing += ClosingWindow;
        Shown += delegate { Run(Rescan); };
    }

    void SelectGuide(string name)
    {
        foreach (Browser.Guide guide in guidePicker.Items)
            if (guide.Name == name) { guidePicker.SelectedItem = guide; return; }
    }
    void ShowGuide()
    {
        var guide = guidePicker.SelectedItem as Browser.Guide;
        download.Enabled = guide != null && guide.CanLaunch;
        help.Enabled = guide != null;
        steps.Text = guide == null ? "" : guide.Steps;
        help.Text = guide != null && guide.CanLaunch ? "Update help" : "Publisher help";
    }
    void OpenGuide(bool update)
    {
        var guide = guidePicker.SelectedItem as Browser.Guide;
        if (guide == null || (!update && !guide.CanLaunch)) return;
        try
        {
            using (Process.Start(Browser.GuideStart(guide.Name, update))) { }
            Report("Requested the official " + guide.Title + " page in your default browser.");
        }
        catch { Report("Windows could not open this page. Check your default browser.",true); }
    }
    internal bool VerifyBrowserControls()
    {
        if (guidePicker.Items.Count != 7 || launch.Enabled) return false;
        foreach (var guide in Browser.Guides)
        {
            SelectGuide(guide.Name);
            if (guidePicker.SelectedItem != guide || download.Enabled != guide.CanLaunch ||
                !help.Enabled || steps.Text != guide.Steps || browsers.SelectedIndex != -1) return false;
        }
        SelectGuide("Chrome");
        return true;
    }

    async void Run(Func<Task> operation)
    {
        if (busy) return;
        busy = true;
        stack.Enabled = false;
        UseWaitCursor = true;
        Report("Working...");
        try { await operation(); }
        catch (PortalProblem e)
        {
            if (e.EndSession) api.Clear();
            if (!(e.RetryCode && ChallengeValid())) ShowAccount();
            else Erase(factor);
            Report(e.Message,true);
        }
        catch
        {
            ShowAccount();
            Report("The operation could not finish. Check your connection, browser installation and local storage.",true);
        }
        finally
        {
            stack.Enabled = true;
            UseWaitCursor = busy = false;
            if (ChallengeValid()) factor.Focus();
            else if (api.Account == null && email.Text.Length == 0) email.Focus();
        }
    }
    private bool ChallengeValid()
    {
        return challengeAge.IsRunning && challengeAge.ElapsedMilliseconds < challengeTimeout.Interval;
    }
    private static void Erase(TextBox input)
    {
        input.Clear();
        input.ClearUndo();
    }
    private void ResetChallenge()
    {
        challengeTimeout.Stop();
        challengeAge.Reset();
        Erase(factor);
        Erase(password);
        email.ReadOnly = password.ReadOnly = false;
        challenge.Visible = false;
        enter.Text = "Sign in";
    }
    private void CancelChallenge(string message)
    {
        ResetChallenge();
        Report(message);
        if (email.Text.Length == 0) email.Focus(); else password.Focus();
    }
    private void BeginChallenge()
    {
        challengeAge.Restart();
        challengeTimeout.Start();
        email.ReadOnly = password.ReadOnly = true;
        challenge.Visible = true;
        enter.Text = "Verify and sign in";
        Report("Two-step verification required. Enter your code within two minutes.");
    }
    internal bool VerifyChallengeControls()
    {
        password.Text = "placeholder";
        BeginChallenge();
        factor.Text = "012345";
        bool protectedEntry = ChallengeValid() && password.ReadOnly && email.ReadOnly &&
            password.UseSystemPasswordChar && factor.UseSystemPasswordChar && factor.MaxLength >= 64 &&
            challengeTimeout.Enabled && enter.Text == "Verify and sign in";
        CancelChallenge("Cleared");
        return protectedEntry && !ChallengeValid() && !challengeTimeout.Enabled && !password.ReadOnly &&
            !email.ReadOnly && factor.Text.Length == 0 && password.Text.Length == 0 &&
            !factor.CanUndo && !password.CanUndo && enter.Text == "Sign in";
    }
    private void ShowAccount(long? select = null)
    {
        bool active = api.Account != null;
        login.Visible = !active;
        home.Visible = active;
        AcceptButton = active ? null : enter;
        profiles.Items.Clear();
        if (!active)
        {
            ResetChallenge();
            browsers.SelectedIndex = -1;
            EnableActions();
            member.Text = details.Text = destination.Text = selection.Text = "";
            return;
        }
        member.Text = PortalClient.Display(api.Account.name) + "   /   Account A-" + api.Account.id;
        var here = api.Here;
        selection.Text = here == null ? "Refresh to load this session." :
            (String.IsNullOrWhiteSpace(here.label) ? "This PC" : PortalClient.Display(here.label)) +
            (here.id.Length >= 12 ? "   /   S-" + here.id.Substring(4,8).ToUpperInvariant() : "") +
            (here.profileId.HasValue ? "   /   Selected profile P-" + here.profileId.Value.ToString("D4") : "   /   No profile selected here");
        long? wanted = select ?? (here == null ? null : here.profileId);
        int index = -1;
        foreach (var p in api.Saved)
        {
            int i = profiles.Items.Add(p);
            if (p.id == wanted) index = i;
        }
        profiles.SelectedIndex = index >= 0 ? index : profiles.Items.Count == 0 ? -1 : 0;
        SelectBrowser();
    }
    void EnableActions()
    {
        // During refresh the parent stack is disabled, so reading a child
        // control's Enabled property would suppress launch after sign-in.
        bool ready = profiles.SelectedItem != null && api.Here != null;
        pin.Enabled = ready;
        var selected = browsers.SelectedItem as Browser;
        launch.Enabled = ready && selected != null;
        launch.Text = selected == null ? "Open browser" : "Open " + selected.Name;
    }
    void SelectBrowser(string previous = null)
    {
        var p = profiles.SelectedItem as PortalClient.Profile;
        int chosen = -1;
        if (p != null)
        {
            if (previous == null)
            {
                sizes.SelectedIndex = p.device_type == "phone" ? 1 : p.device_type == "tablet" ? 2 : 0;
                SelectGuide(p.browser);
            }
            details.Text = PortalClient.Display(p.browser + "   /   " + p.os + "   /   " + p.device_type);
            Uri target;
            destination.Text = String.IsNullOrWhiteSpace(p.homepage) ? "IP and device details" :
                Uri.TryCreate(p.homepage,UriKind.Absolute,out target) ? "Open " + target.IdnHost : "Invalid homepage";
            for (int i=0;i<browsers.Items.Count;i++)
                if (((Browser)browsers.Items[i]).Name == (previous ?? p.browser)) chosen = i;
            if (chosen == -1) details.Text += "     See the guide below or choose a verified browser.";
            pin.Text = api.Here != null && api.Here.profileId == p.id ? "Clear selection" : "Select here";
        }
        else { details.Text = "Create a profile in the portal, then refresh."; destination.Text = ""; }
        browsers.SelectedIndex = chosen;
        EnableActions();
    }
    async Task Scan()
    {
        var previous = browsers.SelectedItem as Browser;
        var list = await Task.Run(() => Browser.Detect());
        browsers.Items.Clear();
        foreach (var b in list) browsers.Items.Add(b);
        inventory.Text = list.Count == 0 ? "No supported Windows installations verified." :
            String.Join("     /     ", list.ConvertAll(item => item.ToString()).ToArray());
        if (api.Account != null) SelectBrowser(previous == null ? null : previous.Name);
    }
    async Task Rescan()
    {
        await Scan();
        Report(ChallengeValid() ? "Enter your verification code to finish signing in." :
            browsers.Items.Count + " supported browser installations verified.");
    }
    async Task Login()
    {
        string address = email.Text.Trim();
        if (address.Length == 0 || password.Text.Length == 0) { Report("Enter your email address and password.",true); return; }
        bool verifying = challengeAge.IsRunning;
        if (verifying && !ChallengeValid()) { CancelChallenge("The two-minute sign-in window expired. Please sign in again."); return; }
        if (verifying && String.IsNullOrWhiteSpace(factor.Text)) { Report("Enter a code or choose Start over.",true); return; }
        var task = api.Login(address,password.Text,verifying ? factor.Text : null);
        Erase(factor);
        if (await task == PortalClient.LoginResult.Challenge)
        {
            BeginChallenge();
            return;
        }
        ResetChallenge();
        Erase(email);
        await Scan();
        await RefreshAccount();
    }
    async Task RefreshAccount()
    {
        await api.Refresh();
        ShowAccount();
        Report(api.Saved.Length + " saved profiles. " + browsers.Items.Count + " supported browsers verified.");
    }
    async Task Pin()
    {
        var p = (PortalClient.Profile)profiles.SelectedItem;
        long? id = api.Here.profileId == p.id ? (long?)null : p.id;
        await api.Pin(id);
        ShowAccount(p.id);
        Report(id.HasValue ? "Profile selected on this PC." : "Selection cleared.");
    }
    async Task Launch()
    {
        var before = (PortalClient.Profile)profiles.SelectedItem;
        var browser = (Browser)browsers.SelectedItem;
        int[] widths = {0,420,820,1280}, heights = {0,820,1024,800};
        int size = sizes.SelectedIndex;
        await api.Refresh();
        var current = Array.Find(api.Saved,p=>p.id == before.id);
        if (current == null || current.homepage != before.homepage || current.browser != before.browser ||
            current.name != before.name || current.device_type != before.device_type || current.os != before.os)
        {
            ShowAccount(before.id);
            Report("This profile changed. Review it before opening.",true);
            return;
        }
        try { browser.Launch(api.Account.id,current.id,current.homepage,widths[size],heights[size]); }
        catch (InvalidOperationException)
        {
            RequireRescan();
            return;
        }
        catch (IOException)
        {
            RequireRescan();
            return;
        }
        Report("Requested " + browser.Name + " for P-" + current.id.ToString("D4") + ". Check the browser window.");
    }
    void RequireRescan()
    {
        browsers.Items.Clear();
        EnableActions();
        inventory.Text = "Rescan to verify local versions.";
        Report("Windows could not start this browser. Rescan and check your local storage permissions.",true);
    }
    async Task Logout()
    {
        home.Visible = false;
        profiles.Items.Clear();
        browsers.SelectedIndex = -1;
        guidePicker.SelectedIndex = 0;
        member.Text = details.Text = destination.Text = selection.Text = "";
        Erase(email);
        ResetChallenge();
        try { await api.Logout(); Report("Signed out."); }
        catch { Report("Cleared locally. Check Devices in the portal to revoke this session.",true); }
        finally { ShowAccount(); }
    }
    async Task Check()
    {
        var results = await Task.WhenAll(Program.Probe("api/live"),Program.Probe("api/health"));
        health.Text = "Gateway   " + results[0].Summary + "     Readiness   " + results[1].Summary;
        Report("Service checks finished. Inbox delivery requires a separate test.");
    }
    async void ClosingWindow(object sender, FormClosingEventArgs args)
    {
        if (allowClose || args.CloseReason == CloseReason.WindowsShutDown) return;
        if (busy) { args.Cancel = true; return; }
        if (api.Account == null) return;
        args.Cancel = true;
        busy = true;
        stack.Enabled = false;
        Report("Ending session...");
        await Task.Yield();
        await Logout();
        allowClose = true;
        Close();
    }
    private void ToggleShortcut()
    {
        string desktop = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
        if (String.IsNullOrEmpty(desktop) || !Path.IsPathRooted(desktop)) throw new IOException();
        string path = Path.Combine(desktop,"Silent MultiProfile.lnk");
        dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell",true));
        dynamic entry = shell.CreateShortcut(path);
        if (File.Exists(path))
        {
            if (!String.Equals((string)entry.TargetPath,Application.ExecutablePath,StringComparison.OrdinalIgnoreCase) ||
                !String.IsNullOrEmpty((string)entry.Arguments)) { Report("A different shortcut already exists. It was left untouched.",true); return; }
            if (shortcut.Text != "Remove shortcut")
            {
                shortcut.Text = "Remove shortcut";
                Report("Your shortcut already exists. Choose Remove shortcut to delete this link.");
                return;
            }
            File.Delete(path);
            shortcut.Text = "Create shortcut";
            Report("Desktop shortcut removed.");
            return;
        }
        entry.TargetPath = Application.ExecutablePath;
        entry.WorkingDirectory = Application.StartupPath;
        entry.Description = "Silent MultiProfile for Windows";
        entry.Save();
        shortcut.Text = "Remove shortcut";
        Report("Desktop shortcut created. Keep this portable app in its current folder.");
    }
}
