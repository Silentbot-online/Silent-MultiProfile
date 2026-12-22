package online.silentbot.multiprofile;

public final class NavigationTest {
    private static void expect(boolean value, String message) {
        if (!value) throw new AssertionError(message);
    }
    private static void testMenu() {
        String base = "https://multiprofile.silentbot.online";
        String[] routes = {"/dashboard", "/dashboard/profiles", "/dashboard/devices",
            "/dashboard/devices#network", "/dashboard/browsers", "/dashboard/account",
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
    }
}
