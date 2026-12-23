package online.silentbot.multiprofile;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.content.res.ColorStateList;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Insets;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.provider.DocumentsContract;
import android.provider.OpenableColumns;
import android.text.TextUtils;
import android.text.InputType;
import android.view.inputmethod.EditorInfo;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.*;
import android.widget.*;
import java.io.ByteArrayInputStream;

public class MainActivity extends Activity {
    private final boolean preview = this instanceof PreviewActivity;
    private WebView web;
    private ProgressBar loading;
    private TextView hostLabel, error;
    private Button retry, menu;
    private AlertDialog menuDialog, profileDialog;
    private EditText address;
    private Button previousPage, nextPage;
    private static final String LOCAL_PREFS = "device_local_browser_profiles";
    private String start;
    private boolean failed, pageReady;
    private int nextDocumentRequest = 4100;
    private PendingImport pending;

    private static final class PendingImport {
        final int request;
        final String page;
        final ValueCallback<Uri[]> callback;
        final CancellationSignal signal = new CancellationSignal();
        AlertDialog prompt;
        boolean launched;
        PendingImport(int code, String from, ValueCallback<Uri[]> result) {
            request = code;
            page = from;
            callback = result;
        }
    }

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        // Ignore all launch extras on the exported activity.
        start = preview ? getIntent().getStringExtra("site") : Navigation.LOGIN;
        if (!(preview && "".equals(start)) && !Navigation.permit(start, preview)) { finish(); return; }
        if (Build.VERSION.SDK_INT >= 33)
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.rgb(10,16,31));
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((v, insets) -> {
                Insets box = insets.getInsets(WindowInsets.Type.systemBars() |
                    WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(box.left, box.top, box.right, box.bottom);
                return insets;
            });
        }
        LinearLayout bar = new LinearLayout(this);
        bar.setGravity(Gravity.CENTER_VERTICAL);
                if (preview) {
            bar.addView(headerAction("Close", v -> closePreview()));
            bar.addView(headerAction("Profiles", v -> {
                // Switch back to the existing portal task; current WebView remains paused.
                startActivity(new Intent(MainActivity.this,MainActivity.class)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            }));
        }
        else bar.addView(headerAction("Back", v -> back()));
        hostLabel = new TextView(this);
        hostLabel.setTextColor(Color.rgb(110,232,216));
        hostLabel.setSingleLine(true);
        hostLabel.setEllipsize(TextUtils.TruncateAt.MIDDLE);
        hostLabel.setGravity(Gravity.CENTER);
        hostLabel.setText(preview ? previewTitle(start) : "Silent MultiProfile");
        bar.addView(hostLabel, new LinearLayout.LayoutParams(0, -2, 1));
        if (!preview) {
            menu = headerAction("Menu", v -> showMenu());
            menu.setContentDescription("Open dashboard menu");
            menu.setTextColor(Color.WHITE);
            menu.setBackgroundTintList(ColorStateList.valueOf(Color.rgb(77,65,210)));
            menu.setVisibility(View.GONE);
            bar.addView(menu);
        }
        bar.addView(headerAction("Reload", v -> { if (failed) open(); else web.reload(); }));
        root.addView(bar, -1, -2);
        if (preview) addBrowserControls(root);
        else {
            Button local = headerAction("Local browser profiles", v -> showProfileManager());
            local.setTextColor(Color.WHITE);
            local.setBackgroundTintList(ColorStateList.valueOf(Color.rgb(46,91,145)));
            root.addView(local, -1, -2);
        }
        loading = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        root.addView(loading, -1, (int)(3 * getResources().getDisplayMetrics().density));
        error = new TextView(this);
        error.setTextColor(Color.WHITE);
        error.setGravity(Gravity.CENTER);
        error.setPadding(28, 80, 28, 42);
        root.addView(error, -1, -2);
        retry = action(preview ? "Retry homepage" : "Return to sign in", v -> open());
        root.addView(retry, -1, -2);
        setContentView(root);

        WebView.setWebContentsDebuggingEnabled(false);
        web = new WebView(this);
        web.setSaveEnabled(false);
        WebSettings cfg = web.getSettings();
        cfg.setAllowFileAccess(false);
        cfg.setAllowContentAccess(false);
        cfg.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        cfg.setSafeBrowsingEnabled(true);
        cfg.setDomStorageEnabled(true);
        cfg.setJavaScriptCanOpenWindowsAutomatically(false);
        cfg.setSupportMultipleWindows(true); // The default onCreateWindow denies new windows.
        cfg.setJavaScriptEnabled(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onProgressChanged(WebView view, int n) {
                loading.setProgress(n);
                loading.setVisibility(!failed && n < 100 ? View.VISIBLE : View.INVISIBLE);
            }
            @Override public void onPermissionRequest(PermissionRequest request) { request.deny(); }
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                                        FileChooserParams params) {
                String page = view.getUrl();
                if (view != web || pending != null || !pageReady || failed || !hasWindowFocus()
                        || !Navigation.importPage(page, page, preview) || params == null
                        || !Navigation.importInput(params.getMode() == FileChooserParams.MODE_OPEN,
                            params.isCaptureEnabled(), params.getAcceptTypes())) {
                    callback.onReceiveValue(null);
                    return true;
                }
                // WebView does not provide the frame's gesture here. Require an explicit
                // native confirmation before launching the system picker.
                if (nextDocumentRequest > 65535) nextDocumentRequest = 4100;
                PendingImport item = new PendingImport(nextDocumentRequest++, page, callback);
                pending = item;
                item.prompt = new AlertDialog.Builder(MainActivity.this)
                    .setTitle("Choose a profile file?")
                    .setMessage("Share one local XLSX, CSV or JSON file with " + Navigation.HOST
                        + " for review. Maximum 2 MB. Keep passwords and cookies out of the file.")
                    .setPositiveButton("Choose file", (dialog, button) -> launchPicker(item))
                    .setNegativeButton("Cancel", (dialog, button) -> finishImport(item, null))
                    .setOnCancelListener(dialog -> finishImport(item, null))
                    .show();
                return true;
            }
        });
        web.setWebViewClient(new Client());
        web.setDownloadListener((url, userAgent, disposition, mime, size) -> download(url));
        root.addView(web, new LinearLayout.LayoutParams(-1, 0, 1));
        open();
    }

    private boolean currentImport(PendingImport item) {
        return item != null && item == pending && !isFinishing() && !isDestroyed() && !failed
            && pageReady && Navigation.importPage(item.page, web.getUrl(), preview);
    }

    private void finishImport(PendingImport item, Uri result) {
        if (item == null || item != pending) return;
        boolean deliver = result != null && currentImport(item);
        pending = null;
        item.signal.cancel();
        if (item.prompt != null) item.prompt.dismiss();
        item.callback.onReceiveValue(deliver ? new Uri[]{result} : null);
    }

    private void launchPicker(PendingImport item) {
        if (!currentImport(item)) { finishImport(item, null); return; }
        Intent choose = new Intent(Intent.ACTION_OPEN_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
            .putExtra(Intent.EXTRA_LOCAL_ONLY, true)
            .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, false)
            .putExtra(Intent.EXTRA_MIME_TYPES, Navigation.documentTypes());
        try {
            // Use an explicit OS document picker. Never execute a page-supplied intent.
            for (ResolveInfo entry : getPackageManager().queryIntentActivities(choose,
                    PackageManager.MATCH_DEFAULT_ONLY | PackageManager.MATCH_SYSTEM_ONLY)) {
                if (entry.activityInfo == null || !entry.activityInfo.exported) continue;
                choose.setClassName(entry.activityInfo.packageName, entry.activityInfo.name);
                item.launched = true;
                startActivityForResult(choose, item.request);
                return;
            }
        } catch (RuntimeException unavailable) { /* Cancel once below. */ }
        finishImport(item, null);
        notice("Android's document picker is unavailable.");
    }

    private boolean safeDocument(Uri uri, CancellationSignal signal) {
        // Android read access is temporary. Do not request persistent or broad storage access.
        if (!"content".equals(uri.getScheme()) || uri.getAuthority() == null
                || !uri.getAuthority().matches("[A-Za-z0-9_.-]+")
                || uri.getQuery() != null || uri.getFragment() != null
                || checkUriPermission(uri, android.os.Process.myPid(), android.os.Process.myUid(),
                    Intent.FLAG_GRANT_READ_URI_PERMISSION) != PackageManager.PERMISSION_GRANTED
                || !DocumentsContract.isDocumentUri(this, uri)) return false;
        String[] fields = {OpenableColumns.DISPLAY_NAME, DocumentsContract.Document.COLUMN_MIME_TYPE,
            OpenableColumns.SIZE};
        try (Cursor cursor = getContentResolver().query(uri, fields, null, null, null, signal)) {
            if (cursor == null || !cursor.moveToFirst() || cursor.getCount() != 1) return false;
            return Navigation.importDocument(cursor.getString(cursor.getColumnIndexOrThrow(fields[0])),
                cursor.getString(cursor.getColumnIndexOrThrow(fields[1])),
                cursor.getLong(cursor.getColumnIndexOrThrow(fields[2])));
        }
    }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        PendingImport item = pending;
        if (item == null || !item.launched || code != item.request) return;
        if (result != RESULT_OK || !currentImport(item) || data == null || data.getData() == null
                || data.getClipData() != null) {
            finishImport(item, null);
            return;
        }
        Uri uri = data.getData();
        // Providers may block. Keep metadata I/O off the UI thread, then check the
        // page and pending request once more before returning any URI to WebView.
        web.postDelayed(() -> {
            if (pending != item) return;
            finishImport(item, null);
            notice("The file provider did not respond. Try a local file.");
        }, 15000);
        new Thread(() -> {
            boolean allowed = false;
            try { allowed = safeDocument(uri, item.signal); }
            catch (RuntimeException rejected) { /* Treat inaccessible metadata as a cancellation. */ }
            final Uri selected = allowed ? uri : null;
            runOnUiThread(() -> {
                if (pending != item) return;
                if (selected == null && currentImport(item))
                    notice("Choose one readable XLSX, CSV or JSON file up to 2 MB.");
                finishImport(item, selected);
            });
        }, "Profile-file-check").start();
    }


    private SharedPreferences localProfiles() {
        return getSharedPreferences(LOCAL_PREFS, MODE_PRIVATE);
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private TextView panelText(String text, int size, boolean bold) {
        TextView view = new TextView(this);
        view.setText(text);
        view.setTextSize(size);
        view.setTextColor(Color.rgb(235,242,255));
        if (bold) view.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        view.setPadding(0, dp(3), 0, dp(3));
        return view;
    }

    private LinearLayout card() {
        LinearLayout view = new LinearLayout(this);
        view.setOrientation(LinearLayout.VERTICAL);
        view.setPadding(dp(14),dp(12),dp(14),dp(12));
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.rgb(28,40,65));
        bg.setCornerRadius(dp(12));
        bg.setStroke(dp(1),Color.rgb(64,83,113));
        view.setBackground(bg);
        return view;
    }

    private void closeProfiles() {
        if (profileDialog != null) profileDialog.dismiss();
        profileDialog = null;
    }

    private String localName(int slot) {
        ProfileSlots.suffix(slot);
        String name = localProfiles().getString(ProfileSlots.key(slot,"name"), ProfileSlots.label(slot));
        return ProfileSlots.validName(name) ? name : ProfileSlots.label(slot);
    }

    private String localHomepage(int slot) {
        ProfileSlots.suffix(slot);
        String stored = localProfiles().getString(ProfileSlots.key(slot,"homepage"), "");
        String safe = ProfileSlots.savedHomepage(stored);
        return safe == null ? "" : safe;
    }

    private String runtimeLabel() {
        try {
            PackageInfo info = WebView.getCurrentWebViewPackage();
            if (info != null && info.versionName != null)
                return "Android System WebView • " + info.versionName;
        } catch (RuntimeException ignored) { }
        return "Android System WebView • version unavailable";
    }

    // Local, explicitly opted-in profile-save notifications. No URL, slot name,
    // account data, WebView bridge or external transmission is involved.
    private static final String NOTIFICATION_PREF = "profile_save_notifications";
    private static final String NOTIFICATION_CHANNEL = "local_profile_saves";
    private static final int NOTIFICATION_REQUEST = 42001;
    private static final int PROFILE_SAVE_NOTICE = 42002;

    private android.app.NotificationManager notificationManager() {
        return getSystemService(android.app.NotificationManager.class);
    }

    private boolean notificationDeliveryAllowed() {
        android.app.NotificationManager manager = notificationManager();
        if (manager == null || !manager.areNotificationsEnabled()) return false;
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(
                android.Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return false;
        android.app.NotificationChannel channel = manager.getNotificationChannel(NOTIFICATION_CHANNEL);
        return channel != null && channel.getImportance() != android.app.NotificationManager.IMPORTANCE_NONE;
    }

    private boolean profileNotificationsEnabled() {
        return !preview && localProfiles().getBoolean(NOTIFICATION_PREF, false)
                && notificationDeliveryAllowed();
    }

    private void toggleProfileNotifications() {
        if (preview || isFinishing() || isDestroyed()) return;
        closeProfiles();
        android.app.NotificationManager manager = notificationManager();
        if (localProfiles().getBoolean(NOTIFICATION_PREF, false)) {
            localProfiles().edit().putBoolean(NOTIFICATION_PREF, false).commit();
            if (manager != null) manager.cancel(PROFILE_SAVE_NOTICE);
            showProfileManager();
            return;
        }
        if (manager == null) { notice("Notifications unavailable."); showProfileManager(); return; }
        try {
            android.app.NotificationChannel channel = new android.app.NotificationChannel(
                    NOTIFICATION_CHANNEL, "Local profile saves", android.app.NotificationManager.IMPORTANCE_LOW);
            channel.setDescription("Optional private reminders when local profile settings are saved.");
            channel.setLockscreenVisibility(android.app.Notification.VISIBILITY_SECRET);
            manager.createNotificationChannel(channel);
            if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(
                    android.Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS}, NOTIFICATION_REQUEST);
                return;
            }
            setNotificationConsent();
        } catch (RuntimeException e) { notice("Notifications unavailable."); showProfileManager(); }
    }

    private void setNotificationConsent() {
        boolean enabled = notificationDeliveryAllowed();
        if (!localProfiles().edit().putBoolean(NOTIFICATION_PREF, enabled).commit())
            enabled = false;
        if (!enabled) notice("Notifications remain off. You can allow them in Android app settings.");
        showProfileManager();
    }

    @Override public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(request, permissions, results);
        if (preview || request != NOTIFICATION_REQUEST || isFinishing() || isDestroyed()) return;
        if (results.length == 1 && results[0] == PackageManager.PERMISSION_GRANTED) setNotificationConsent();
        else {
            localProfiles().edit().putBoolean(NOTIFICATION_PREF, false).commit();
            showProfileManager();
        }
    }

    private void notifyProfileSaved() {
        if (!profileNotificationsEnabled()) return;
        try {
            notificationManager().notify(PROFILE_SAVE_NOTICE, new android.app.Notification.Builder(
                    this, NOTIFICATION_CHANNEL).setSmallIcon(getApplicationInfo().icon)
                    .setContentTitle("Local profile settings saved")
                    .setContentText("Your device-only profile settings were saved.")
                    .setVisibility(android.app.Notification.VISIBILITY_SECRET).setLocalOnly(true)
                    .setAutoCancel(true).setOnlyAlertOnce(true).build());
        } catch (RuntimeException unavailable) { /* Save already succeeded; OS may revoke consent anytime. */ }
    }


    private void showProfileManager() {
        if (preview || isFinishing() || isDestroyed()) return;
        if (pending != null) { notice("Finish or cancel the file picker first."); return; }
        closeMenu();
        closeProfiles();
        ScrollView scroll = new ScrollView(this);
        LinearLayout panel = new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setPadding(dp(18),dp(14),dp(18),dp(12));
        panel.setBackgroundColor(Color.rgb(10,16,31));
        panel.addView(panelText("Start browsing with local profiles",20,true));
        panel.addView(panelText(runtimeLabel(),14,false));
        panel.addView(panelText("Five independent device-only browser slots. Open or resume a slot; switch using Profiles and stop using Close. Android may reclaim background tasks; saved browser data remains separate. Portal sign-in stays separate.",14,false));
        panel.addView(panelText("Runtime: Android System WebView. Direct Android network. Per-profile proxy and additional engines are unavailable.",13,false));
        boolean requested = localProfiles().getBoolean(NOTIFICATION_PREF,false);
        panel.addView(panelText(profileNotificationsEnabled() ? "Profile save notifications on" :
            requested ? "Profile save notifications blocked by Android" : "Profile save notifications off",13,false));
        panel.addView(headerAction(requested ? "Disable profile save notifications" :
            "Enable profile save notifications", v -> toggleProfileNotifications()),-1,-2);
        for (int i=1; i<=ProfileSlots.COUNT; i++) {
            final int slot=i;
            final String saved=localHomepage(slot);
            LinearLayout item=card();
            item.addView(panelText(ProfileSlots.label(slot),13,true));
            item.addView(panelText(localName(slot),18,true));
            item.addView(panelText(saved.isEmpty() ? "Homepage not configured" : "Saved homepage • " + Navigation.host(saved),14,false));
            LinearLayout actions=new LinearLayout(this);
            Button config=headerAction("Configure", v -> configureProfile(slot));
            config.setContentDescription("Configure local profile "+slot);
            actions.addView(config,new LinearLayout.LayoutParams(0,-2,1));
            Button launch=headerAction("Open", v -> {
                if (!saved.isEmpty() && !Navigation.permit(saved,true)) return;
                closeProfiles();
                launchLocalProfile(slot,saved);
            });
            launch.setContentDescription("Open local profile "+slot);
            // An unconfigured slot starts with an empty native address field and no network request.
            actions.addView(launch,new LinearLayout.LayoutParams(0,-2,1));
            item.addView(actions,-1,-2);
            LinearLayout.LayoutParams margin=new LinearLayout.LayoutParams(-1,-2);
            margin.setMargins(0,dp(9),0,dp(3));
            panel.addView(item,margin);
        }
        scroll.addView(panel);
        profileDialog = new AlertDialog.Builder(this)
            .setTitle("Local browser workspace")
            .setView(scroll).setNegativeButton("Return to portal",null).show();
    }

    private void configureProfile(int slot) {
        ProfileSlots.suffix(slot);
        closeProfiles();
        LinearLayout form=new LinearLayout(this);
        form.setOrientation(LinearLayout.VERTICAL);
        form.setBackgroundColor(Color.rgb(10,16,31));
        form.setPadding(dp(20),dp(10),dp(20),dp(6));
        form.addView(panelText("Name",14,true));
        EditText name=new EditText(this);
        name.setSingleLine(true);
        name.setInputType(InputType.TYPE_CLASS_TEXT);
        name.setText(localName(slot));
        name.setContentDescription("Local profile name");
        form.addView(name,-1,-2);
        form.addView(panelText("HTTPS homepage (optional)",14,true));
        EditText home=new EditText(this);
        home.setSingleLine(true);
        home.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_URI);
        home.setHint("https://example.org/");
        home.setText(localHomepage(slot));
        home.setContentDescription("Local profile HTTPS homepage");
        form.addView(home,-1,-2);
        form.addView(panelText("Homepages are stored only on this Android user. Do not save private links or tokens. Editing will not erase or transfer the slot's browser data.",13,false));
        profileDialog = new AlertDialog.Builder(this)
            .setTitle("Configure " + ProfileSlots.label(slot))
            .setView(form).setNegativeButton("Cancel", (d,b) -> showProfileManager())
            .setPositiveButton("Save",null).show();
        profileDialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
            String n=name.getText().toString().trim();
            String u=ProfileSlots.savedHomepage(home.getText().toString());
            if (!ProfileSlots.validName(n)) { name.setError("Enter a name of 1-48 characters."); return; }
            if (u==null) { home.setError("Enter an external HTTPS homepage without query or fragment."); return; }
            if (!localProfiles().edit().putString(ProfileSlots.key(slot,"name"),n)
                    .putString(ProfileSlots.key(slot,"homepage"),u).commit()) {
                notice("Could not save local profile settings."); return;
            }
            notifyProfileSaved();
            notice("Local profile settings saved.");
            showProfileManager();
        });
    }

    private void launchLocalProfile(int slot, String target) {
        if (preview || target==null || (!target.isEmpty() && !Navigation.permit(target,true))) return;
        ProfileSlots.suffix(slot);
        final Class<?>[] profiles = {
            PreviewActivity.Profile1.class, PreviewActivity.Profile2.class,
            PreviewActivity.Profile3.class, PreviewActivity.Profile4.class, PreviewActivity.Profile5.class
        };
        startActivity(new Intent(MainActivity.this,profiles[slot-1]).putExtra("site",target).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
    }

    private void addBrowserControls(LinearLayout root) {
        LinearLayout nav = new LinearLayout(this);
        nav.setGravity(Gravity.CENTER_VERTICAL);
        previousPage = headerAction("Back", v -> { if (web!=null && web.canGoBack()) web.goBack(); });
        nextPage = headerAction("Forward", v -> { if (web!=null && web.canGoForward()) web.goForward(); });
        previousPage.setEnabled(false);
        nextPage.setEnabled(false);
        nav.addView(previousPage,new LinearLayout.LayoutParams(0,-2,1));
        nav.addView(nextPage,new LinearLayout.LayoutParams(0,-2,1));
        root.addView(nav,-1,-2);
        LinearLayout entry=new LinearLayout(this);
        entry.setGravity(Gravity.CENTER_VERTICAL);
        address=new EditText(this);
        address.setSingleLine(true);
        address.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_URI);
        address.setImeOptions(EditorInfo.IME_ACTION_GO);
        address.setTextColor(Color.WHITE);
        address.setText(start);
        address.setHint("Enter HTTPS address");
        address.setContentDescription("External HTTPS address");
        address.setSelectAllOnFocus(true);
        address.setOnEditorActionListener((view,id,event) -> {
            if(id==EditorInfo.IME_ACTION_GO){goToAddress();return true;} return false;
        });
        entry.addView(address,new LinearLayout.LayoutParams(0,-2,1));
        entry.addView(headerAction("Go",v -> goToAddress()));
        root.addView(entry,-1,-2);
    }

    private void goToAddress() {
        if (!preview || web==null || address==null) return;
        String target=address.getText().toString().trim();
        if (!Navigation.permit(target,true)) { address.setError("Only a valid external HTTPS address is allowed."); return; }
        address.clearFocus();
        start=target;
        open();
    }

    private void updateBrowserControls(String url) {
        if (!preview || web==null) return;
        previousPage.setEnabled(!failed && web.canGoBack());
        nextPage.setEnabled(!failed && web.canGoForward());
        if (address!=null && !address.hasFocus() && Navigation.permit(url,true)) address.setText(url);
    }

    private String previewTitle(String url) {
        return ProfileSlots.label(((PreviewActivity)this).slot()) + " | " + ("".equals(url) ? "New page" : Navigation.host(url));
    }

    private void chooseLocalProfile(String target) {
        if (preview || !Navigation.permit(target, true)) return;
        String[] labels = new String[ProfileSlots.COUNT];
        for (int i=0; i<labels.length; i++) labels[i] = ProfileSlots.label(i+1);
        new android.app.AlertDialog.Builder(this)
            .setTitle("Choose a persistent device-only profile")
            .setItems(labels, (dialog, which) -> {
                if (which < 0 || which >= ProfileSlots.COUNT) return;
                launchLocalProfile(which+1,target);
            }).setNegativeButton("Cancel", null).show();
    }

    private void download(String url) {
        final String file = "Silent-MultiProfile-1.1.0.apk";
        if (preview || !("https://" + Navigation.HOST + "/downloads/" + file).equals(url)) {
            notice("Only the official Android update can be saved here.");
            return;
        }
        if (Build.VERSION.SDK_INT < 29) {
            notice("On Android 9, use your browser to download the update.");
            return;
        }
        new android.app.AlertDialog.Builder(this).setTitle("Download Android update?")
            .setMessage("Save " + file + " in Downloads. You decide when to install it.")
            .setNegativeButton("Cancel", null).setPositiveButton("Download", (dialog, which) -> {
                try {
                    android.app.DownloadManager manager = getSystemService(android.app.DownloadManager.class);
                    manager.enqueue(new android.app.DownloadManager.Request(android.net.Uri.parse(url))
                        .setTitle(file).setMimeType("application/vnd.android.package-archive")
                        .setDestinationInExternalPublicDir(android.os.Environment.DIRECTORY_DOWNLOADS, file)
                        .setNotificationVisibility(android.app.DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED));
                    notice("Download requested. Check Downloads for progress.");
                } catch (RuntimeException e) { notice("Unable to save the update. Check your Downloads settings."); }
            }).show();
    }

    private Button action(String title, View.OnClickListener click) {
        Button b = new Button(this);
        b.setText(title);
        b.setAllCaps(false);
        b.setOnClickListener(click);
        return b;
    }

    private Button headerAction(String title, View.OnClickListener click) {
        Button button = action(title, click);
        float density = getResources().getDisplayMetrics().density;
        int touch = Math.round(48 * density), pad = Math.round(10 * density);
        button.setMinWidth(touch);
        button.setMinimumWidth(touch);
        button.setMinimumHeight(touch);
        button.setPadding(pad, 0, pad, 0);
        return button;
    }

    private void closeMenu() {
        if (menuDialog != null) menuDialog.dismiss();
        menuDialog = null;
    }

    private void updateMenu() {
        if (menu == null) return;
        String label = pageReady && !failed ? Navigation.dashboardLabel(web.getUrl(), preview) : null;
        menu.setVisibility(label != null ? View.VISIBLE : View.GONE);
        hostLabel.setText(label == null ? "Silent MultiProfile" : label);
        if (label == null) closeMenu();
    }

    private boolean canSwitch(String from, Navigation.Section target) {
        return pageReady && !failed && !isFinishing() && !isDestroyed()
            && Navigation.canSwitch(from, web.getUrl(), preview, target);
    }

    private void showMenu() {
        final String from = web.getUrl();
        String label = Navigation.dashboardLabel(from, preview);
        if (!pageReady || failed || label == null) return;
        Navigation.Section[] sections = Navigation.Section.values();
        String[] names = new String[sections.length];
        int selected = -1;
        for (int i = 0; i < sections.length; i++) {
            names[i] = sections[i].label;
            if (names[i].equals(label)) selected = i;
        }
        closeMenu();
        menuDialog = new AlertDialog.Builder(this)
            .setTitle("Dashboard menu")
            .setSingleChoiceItems(names, selected, (dialog, which) -> {
                dialog.dismiss();
                Navigation.Section target = sections[which];
                if (!canSwitch(from, target)) return;
                // No page inspection or JS bridge. Always ask before leaving a form.
                menuDialog = new AlertDialog.Builder(this)
                    .setTitle("Open " + target.label + "?")
                    .setMessage("Unsaved changes on this page may be lost. Stay here to save them first.")
                    .setNegativeButton("Stay here", null)
                    .setPositiveButton("Open", (confirmation, button) -> {
                        if (canSwitch(from, target)) web.loadUrl(target.url());
                    }).show();
            })
            .setNegativeButton("Cancel", null).show();
    }

    private void notice(String message) {
        Toast.makeText(this, message, Toast.LENGTH_SHORT).show();
    }

    private void open() {
        failed = false;
        retry.setVisibility(View.GONE);
        error.setVisibility(View.GONE);
        web.setVisibility(View.VISIBLE);
        if (preview && "".equals(start)) { loading.setVisibility(View.INVISIBLE); return; }
        web.loadUrl(start);
    }

    private void failure(String message) {
        failed = true;
        pageReady = false;
        finishImport(pending, null);
        updateMenu();
        web.stopLoading();
        web.setVisibility(View.GONE);
        loading.setVisibility(View.INVISIBLE);
        retry.setVisibility(View.VISIBLE);
        error.setText(message);
        error.setVisibility(View.VISIBLE);
        if (preview) updateBrowserControls(null);
    }

    private final class Client extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
            String target = req.getUrl().toString();
            if (Navigation.permit(target, preview)) return false;
            if (!req.isForMainFrame()) return true;
            if (!preview && req.hasGesture() && !req.isRedirect() &&
                    "GET".equals(req.getMethod()) && Navigation.permit(target, true)) {
                chooseLocalProfile(target);
            } else notice("Choose an HTTPS link directly to open it.");
            return true;
        }

        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
            if (Navigation.permit(req.getUrl().toString(), preview)) return null;
            return new WebResourceResponse("text/plain","utf-8",403,"Blocked",null,
                new ByteArrayInputStream(new byte[0]));
        }

        @Override public void onPageStarted(WebView view, String url, Bitmap icon) {
            pageReady = false;
            finishImport(pending, null);
            updateMenu();
            if (!Navigation.permit(url, preview)) { failure("This address cannot open here."); return; }
            if (preview) {
                hostLabel.setText(previewTitle(url));
                start=url;
                updateBrowserControls(url);
            }
        }

        @Override public void onPageFinished(WebView view, String url) {
            if (failed || !Navigation.permit(url, preview) || !url.equals(view.getUrl())) return;
            pageReady = true;
            updateMenu();
            if (preview) updateBrowserControls(url);
        }

        @Override public void doUpdateVisitedHistory(WebView view, String url, boolean reload) {
            // Includes history.replaceState when the portal sends an expired session to login.
            if (pending != null && (reload || !pending.page.equals(url))) finishImport(pending, null);
            if (pageReady) updateMenu();
            if (preview) updateBrowserControls(url);
        }

        @Override public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
            if (req.isForMainFrame()) failure("Unable to load the page. Check your connection and retry.");
        }

        @Override public void onReceivedHttpError(WebView view, WebResourceRequest req, WebResourceResponse res) {
            if (req.isForMainFrame() && res.getStatusCode() >= 400)
                failure("Page unavailable (HTTP " + res.getStatusCode() + ").");
        }

        @Override public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError err) {
            handler.cancel();
            failure("The secure connection could not be verified.");
        }
    }

    // Controlled close requests a synchronous flush before finishing the isolated WebView process view.
    // onPause also flushes as a lifecycle safeguard; an abrupt process kill is not a controlled close.
    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        // Single-task slot resume retains the current view instead of silently replacing its page.
        if (preview) notice("Resumed local browser. Use the address field to change pages.");
    }

    private void closePreview() {
        if (!preview) return;
        try {
            if (web != null) CookieManager.getInstance().flush();
        } catch (RuntimeException failure) {
            notice("Could not save browser state. Retry Close.");
            return;
        }
        finishAndRemoveTask();
    }

    private void back() {
        if (!failed && web.canGoBack()) web.goBack();
        else if (preview) closePreview();
        else finish();
    }

    @Override public void onBackPressed() { back(); }
    @Override protected void onResume() { super.onResume(); if (web != null) web.onResume(); }
    @Override protected void onPause() {
        if (web != null) { web.onPause(); CookieManager.getInstance().flush(); }
        super.onPause();
    }
    @Override protected void onDestroy() {
        closeMenu();
        closeProfiles();
        finishImport(pending, null);
        if (web != null) {
            ((LinearLayout)web.getParent()).removeView(web);
            web.stopLoading();
            web.destroy();
        }
        super.onDestroy();
    }
}
