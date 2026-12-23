package online.silentbot.multiprofile;

import android.os.Bundle;
import android.webkit.WebView;

// Fixed private Android processes give each local browser slot its own WebView data directory.
// A slot is never silently reassigned; old shared preview storage is not opened.
public abstract class PreviewActivity extends MainActivity {
    private static String prepared;
    abstract int slot();

    public static final class Profile1 extends PreviewActivity { int slot() { return 1; } }
    public static final class Profile2 extends PreviewActivity { int slot() { return 2; } }
    public static final class Profile3 extends PreviewActivity { int slot() { return 3; } }
    public static final class Profile4 extends PreviewActivity { int slot() { return 4; } }

    public static final class Profile5 extends PreviewActivity { int slot() { return 5; } }

    @Override protected void onCreate(Bundle state) {
        String suffix = ProfileSlots.suffix(slot());
        // This must precede every WebView or CookieManager operation in this process.
        if (prepared == null) {
            WebView.setDataDirectorySuffix(suffix);
            prepared = suffix;
        } else if (!prepared.equals(suffix)) {
            // Never fall back to a shared data directory.
            throw new IllegalStateException("Mismatched WebView profile process");
        }
        super.onCreate(state);
    }
}
