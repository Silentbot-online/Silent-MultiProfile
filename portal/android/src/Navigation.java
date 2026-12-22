package online.silentbot.multiprofile;

import java.net.URI;
import java.net.URISyntaxException;

final class Navigation {
    static final String HOST = "multiprofile.silentbot.online";
    static final String LOGIN = "https://" + HOST + "/login";

    // Parse an absolute URI once and compare the complete ASCII authority.
    static String host(String raw) {
        if (raw == null || raw.length() > 8192 || raw.indexOf('\\') >= 0) return null;
        try {
            URI uri = new URI(raw);
            String host = uri.getHost();
            if (!"https".equalsIgnoreCase(uri.getScheme()) || host == null ||
                    uri.getRawUserInfo() != null || host.endsWith(".") ||
                    (uri.getPort() != -1 && uri.getPort() != 443)) return null;
            String expected = host + (uri.getPort() == 443 ? ":443" : "");
            return expected.equalsIgnoreCase(uri.getRawAuthority()) ? host : null;
        } catch (URISyntaxException invalid) {
            return null;
        }
    }

    static boolean permit(String url, boolean preview) {
        String host = host(url);
        return host != null && (preview != HOST.equalsIgnoreCase(host));
    }
}
