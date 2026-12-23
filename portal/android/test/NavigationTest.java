package online.silentbot.multiprofile;

public final class NavigationTest {
    private static void expect(boolean value, String message) {
        if (!value) throw new AssertionError(message);
    }
    private static void testMenu() {
        String base = "https://multiprofile.silentbot.online";
        String[] routes = {"/dashboard", "/dashboard/profiles", "/dashboard/devices",
            "/dashboard/devices#network", "/dashboard/browsers", "/dashboard/team", "/dashboard/account",
            "/dashboard/activity", "/dashboard/settings"};
        Navigation.Section[] sections = Navigation.Section.values();
        expect(sections.length == routes.length, "Unexpected shortcut count");
        for (int i = 0; i < sections.length; i++) {
            String address = base + routes[i];
            Navigation.Section active = sections[i];
            expect(address.equals(active.url()), "Shortcut URL changed");
            check(address, true, false);
            expect(active.label.equals(Navigation.dashboardLabel(address, false)), "Wrong current section");
            expect(Navigation.dashboardLabel(address, true) == null, "Menu in preview");
            for (Navigation.Section target : sections) {
                expect(Navigation.canSwitch(address, address, false, target) == (target != active),
                    "Same section must not reload");
                expect(!Navigation.canSwitch(address, address, true, target), "Preview switched");
                expect(!Navigation.canSwitch(address, address + "?changed", false, target),
                    "Navigation changed during confirmation");
            }
        }
        expect("Devices".equals(Navigation.dashboardLabel(base + "/dashboard/devices/", false)), "Trailing slash");
        expect("Team".equals(Navigation.dashboardLabel(base + "/dashboard/team", false)), "Team destination");
        expect("Connection check".equals(Navigation.dashboardLabel(
            base + "/dashboard/devices?profiles=8#network", false)), "Connection deep link");
        expect("Profiles".equals(Navigation.dashboardLabel(
            "https://MULTIPROFILE.SILENTBOT.ONLINE:443/dashboard/profiles#workspace-title", false)), "Trusted link");
        expect("Administration".equals(Navigation.dashboardLabel(base + "/dashboard/admin", false)),
            "Admin page cannot return to member pages");
        for (String rejected : new String[]{null, "", Navigation.LOGIN, base + "/login?next=/dashboard",
            base + "/", base + "/register", base + "/downloads", base + "/start", base + "/api/me",
            base + "/dashboard/admin/users", base + "/dashboard/%70rofiles", base + "/dashboard%2fprofiles",
            base + "/dashboard/../dashboard", base + "/dashboard-other", base + "/dashboard//",
            base + ":8080/dashboard", base + ".example.org/dashboard", base + "@example.org/dashboard",
            "https://example.org/dashboard", "http://multiprofile.silentbot.online/dashboard",
            "javascript:void(0)", "file:///dashboard", "//multiprofile.silentbot.online/dashboard"}) {
            expect(Navigation.dashboardLabel(rejected, false) == null, "Menu visible on invalid route");
            expect(!Navigation.canSwitch(rejected, rejected, false, sections[0]), "Untrusted navigation");
        }
        System.out.println("PASS Android dashboard routes, current section, stale confirmation and preview restrictions");
    }
    private static void testImport() {
        String profiles = Navigation.Section.PROFILES.url();
        String overview = Navigation.Section.OVERVIEW.url();
        for (String allowed : new String[]{profiles, overview, profiles + "?sort=name#saved"}) {
            expect(Navigation.importPage(allowed, allowed, false), "Missing trusted import page");
            expect(!Navigation.importPage(allowed, allowed, true), "Preview may not import");
            expect(!Navigation.importPage(allowed, allowed + "#changed", false), "Stale import source");
        }
        expect(!Navigation.importPage(overview, profiles, false), "Import callback crossed trusted pages");
        for (String blocked : new String[]{Navigation.LOGIN, Navigation.Section.TEAM.url(),
                Navigation.Section.SETTINGS.url(), profiles + "/other", "https://example.org/dashboard/profiles",
                "https://multiprofile.silentbot.online.example.org/dashboard", null}) {
            expect(!Navigation.importPage(blocked, blocked, false), "Import outside profile workspace");
        }
        String xlsx = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
        String[] accepted = {".csv", ".json", ".xlsx", "text/csv", "application/json", xlsx};
        expect(Navigation.importInput(true, false, accepted), "Unexpected input rejection");
        expect(Navigation.importInput(true, false, new String[]{String.join(",", accepted)}),
            "Comma-separated WebView accept types");
        expect(!Navigation.importInput(false, false, accepted), "Multi-file or save picker");
        expect(!Navigation.importInput(true, true, accepted), "Capture picker");
        for (String[] bad : new String[][]{null, {}, {null}, {""}, {"*/*"}, {".csv,.apk"},
                {"application/json", "image/png"}, {".exe"}}) {
            expect(!Navigation.importInput(true, false, bad), "Unexpected input allowed");
        }
        expect(Navigation.importDocument("Example.XLSX", xlsx, 2000000L), "Spreadsheet size boundary");
        expect(Navigation.importDocument("Profiles.csv", "text/plain", 15), "Generic CSV");
        expect(Navigation.importDocument("Projects.JSON", "application/json", 2), "JSON");
        for (String bad : new String[]{null, "", ".xlsx", "../a.xlsx", "sub\\file.xlsx",
                "a\u202E.xlsx", "a.xlsx.apk", "file.xlsm", "a.csv"}) {
            expect(!Navigation.importDocument(bad, xlsx, 100), "Spoofed or invalid file");
        }
        for (long size : new long[]{-1, 0, 2000001, Long.MAX_VALUE})
            expect(!Navigation.importDocument("a.json", "application/json", size), "Invalid size");
        expect(!Navigation.importDocument("a.csv", null, 20), "Unknown MIME type");
        expect(!Navigation.importDocument("a.json", "text/html", 20), "Wrong MIME type");
        System.out.println("PASS Android Team navigation, metadata import sources, formats and size limits");
    }
    private static void check(String url, boolean workspace, boolean preview) {
        if (Navigation.permit(url, false) != workspace || Navigation.permit(url, true) != preview)
            throw new AssertionError("Unexpected navigation decision for " + url);
    }
    public static void main(String[] args) {
        check(Navigation.LOGIN, true, false);
        check("https://MULTIPROFILE.SILENTBOT.ONLINE:443/dashboard", true, false);
        check("https://multiprofile.silentbot.online/dashboard?go=https://example.org/", true, false);
        check("https://example.org/test", false, true);
        check("https://multiprofile.silentbot.online.example.org/", false, true);
        for (String url : new String[]{null, "", "http://multiprofile.silentbot.online/",
            "https://example.org:404/", "https://multiprofile.silentbot.online:8080/",
            "https://multiprofile.silentbot.online./", "https://example.org\\@multiprofile.silentbot.online/",
            "https://user@example.org", "https://multiprofile.silentbot.online@example.org",
            "file:///tmp/a", "content://docs/x", "intent://app", "javascript:void(0)",
            "//example.org/", "data:text/plain,sample", "https://example.org%3a443/"})
            check(url, false, false);
        System.out.println("PASS Android workspace and preview URL boundaries");
        testMenu();
        testImport();
    }
}
