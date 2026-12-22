package online.silentbot.multiprofile;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.http.SslError;
import android.os.Build;
import android.os.Bundle;
import android.text.TextUtils;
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
    private Button retry;
    private String start;
    private boolean failed;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        // Ignore all launch extras on the exported activity.
        start = preview ? getIntent().getStringExtra("site") : Navigation.LOGIN;
        if (!Navigation.permit(start, preview)) { finish(); return; }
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
        if (preview) bar.addView(action("Close", v -> finish()));
        else bar.addView(action("Back", v -> back()));
        hostLabel = new TextView(this);
        hostLabel.setTextColor(Color.rgb(110,232,216));
        hostLabel.setSingleLine(true);
        hostLabel.setEllipsize(TextUtils.TruncateAt.MIDDLE);
        hostLabel.setGravity(Gravity.CENTER);
        hostLabel.setText(preview ? Navigation.host(start) : "Silent MultiProfile");
        bar.addView(hostLabel, new LinearLayout.LayoutParams(0, -2, 1));
        bar.addView(action("Reload", v -> { if (failed) open(); else web.reload(); }));
        root.addView(bar, -1, -2);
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
        });
        web.setWebViewClient(new Client());
        web.setDownloadListener((url, userAgent, disposition, mime, size) -> download(url));
        root.addView(web, new LinearLayout.LayoutParams(-1, 0, 1));
        open();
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

    private void notice(String message) {
        Toast.makeText(this, message, Toast.LENGTH_SHORT).show();
    }

    private void open() {
        failed = false;
        retry.setVisibility(View.GONE);
        error.setVisibility(View.GONE);
        web.setVisibility(View.VISIBLE);
        web.loadUrl(start);
    }

    private void failure(String message) {
        failed = true;
        web.stopLoading();
        web.setVisibility(View.GONE);
        loading.setVisibility(View.INVISIBLE);
        retry.setVisibility(View.VISIBLE);
        error.setText(message);
        error.setVisibility(View.VISIBLE);
    }

    private final class Client extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
            String target = req.getUrl().toString();
            if (Navigation.permit(target, preview)) return false;
            if (!req.isForMainFrame()) return true;
            if (!preview && req.hasGesture() && !req.isRedirect() &&
                    "GET".equals(req.getMethod()) && Navigation.permit(target, true)) {
                startActivity(new Intent(MainActivity.this, PreviewActivity.class)
                    .putExtra("site", target));
            } else notice("Choose an HTTPS link directly to open it.");
            return true;
        }

        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
            if (Navigation.permit(req.getUrl().toString(), preview)) return null;
            return new WebResourceResponse("text/plain","utf-8",403,"Blocked",null,
                new ByteArrayInputStream(new byte[0]));
        }

        @Override public void onPageStarted(WebView view, String url, Bitmap icon) {
            if (!Navigation.permit(url, preview)) { failure("This address cannot open here."); return; }
            if (preview) hostLabel.setText(Navigation.host(url));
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

    private void back() {
        if (!failed && web.canGoBack()) web.goBack();
        else finish();
    }

    @Override public void onBackPressed() { back(); }
    @Override protected void onResume() { super.onResume(); if (web != null) web.onResume(); }
    @Override protected void onPause() {
        if (web != null) { web.onPause(); CookieManager.getInstance().flush(); }
        super.onPause();
    }
    @Override protected void onDestroy() {
        if (web != null) {
            ((LinearLayout)web.getParent()).removeView(web);
            web.stopLoading();
            web.destroy();
        }
        super.onDestroy();
    }
}
