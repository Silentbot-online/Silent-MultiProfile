package online.silentbot.multiprofile;

import android.os.Bundle;
import android.webkit.WebView;

// Non-exported activity in a second process. Its browser state is separate from the portal.
public final class PreviewActivity extends MainActivity {
    private static boolean prepared;

    @Override protected void onCreate(Bundle state) {
        if (!prepared) {
            WebView.setDataDirectorySuffix("preview");
            prepared = true;
        }
        super.onCreate(state);
    }
}
