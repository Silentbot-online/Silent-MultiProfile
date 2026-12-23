package online.silentbot.multiprofile;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.Locale;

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
        TEAM("Team", "/dashboard/team"),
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

    private static final String CSV = "text/csv";
    private static final String JSON = "application/json";
    private static final String XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    private static final long MAX_IMPORT_BYTES = 2000000L;

    static boolean importPage(String from, String current, boolean preview) {
        String label = dashboardLabel(current, preview);
        return (Section.OVERVIEW.label.equals(label) || Section.PROFILES.label.equals(label))
            && current.equals(from);
    }

    static boolean importInput(boolean singleOpen, boolean capture, String[] types) {
        if (!singleOpen || capture || types == null || types.length == 0) return false;
        for (String group : types) {
            if (group == null) return false;
            // WebView versions can supply a comma-separated group or individual entries.
            for (String raw : group.split(",", -1)) {
                String type = raw.trim().toLowerCase(Locale.ROOT);
                if (!type.equals(".csv") && !type.equals(".json") && !type.equals(".xlsx")
                        && !type.equals(CSV) && !type.equals(JSON) && !type.equals(XLSX)) return false;
            }
        }
        return true;
    }

    static String[] documentTypes() {
        // Some local providers classify CSV or JSON as generic text or binary.
        return new String[]{CSV, JSON, XLSX, "text/plain", "text/comma-separated-values",
            "application/csv", "application/vnd.ms-excel", "text/json", "application/octet-stream"};
    }

    static boolean importDocument(String name, String mime, long size) {
        if (size <= 0 || size > MAX_IMPORT_BYTES || name == null || mime == null
                || name.length() > 255 || name.indexOf('/') >= 0 || name.indexOf('\\') >= 0
                || name.matches("(?s).*[\\p{Cc}\\p{Cf}].*")) return false;
        int dot = name.lastIndexOf('.');
        if (dot < 1) return false;
        String ext = name.substring(dot).toLowerCase(Locale.ROOT);
        String type = mime.trim().toLowerCase(Locale.ROOT);
        boolean binary = type.equals("application/octet-stream");
        boolean text = type.equals("text/plain");
        if (ext.equals(".csv")) return binary || text || type.equals(CSV) || type.equals("application/csv")
            || type.equals("text/comma-separated-values") || type.equals("application/vnd.ms-excel");
        if (ext.equals(".json")) return binary || text || type.equals(JSON) || type.equals("text/json");
        return ext.equals(".xlsx") && (type.equals(XLSX) || binary);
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
