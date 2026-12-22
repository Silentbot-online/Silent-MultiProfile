package online.silentbot.multiprofile;

import java.net.URI;
import java.net.URISyntaxException;

final class Navigation {
    static final String HOST = "multiprofile.silentbot.online";
    static final String LOGIN = "https://" + HOST + "/login";

    // Only these fixed member destinations can be opened by the native menu.
    // The portal handles authorization and the administrator-only menu item.
    enum Section {
        OVERVIEW("Overview", "/dashboard"),
        PROFILES("Profiles", "/dashboard/profiles"),
        DEVICES("Devices", "/dashboard/devices"),
        CONNECTION("Connection check", "/dashboard/devices#network"),
        BROWSERS("Browsers", "/dashboard/browsers"),
        ACCOUNT("Account", "/dashboard/account"),
        ACTIVITY("Activity", "/dashboard/activity"),
        SETTINGS("Settings", "/dashboard/settings");

        final String label, route;
        Section(String label, String route) { this.label = label; this.route = route; }
        String url() { return "https://" + HOST + route; }
    }

    // Compare the raw path. Encoded slashes and lookalike routes are not shortcuts.
    static String dashboardLabel(String raw, boolean preview) {
        if (preview || !permit(raw, false)) return null;
        URI uri = URI.create(raw);
        String path = uri.getRawPath();
        if (path.endsWith("/")) path = path.substring(0, path.length() - 1);
        if ("/dashboard/admin".equals(path)) return "Administration";
        if (Section.DEVICES.route.equals(path) && "network".equals(uri.getRawFragment()))
            return Section.CONNECTION.label;
        for (Section section : Section.values())
            if (section.route.equals(path)) return section.label;
        return null;
    }

    static boolean canSwitch(String from, String current, boolean preview, Section target) {
        String label = dashboardLabel(current, preview);
        return label != null && current.equals(from) && target != null && !target.label.equals(label);
    }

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
