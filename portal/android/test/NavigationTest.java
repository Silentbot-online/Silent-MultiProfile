package online.silentbot.multiprofile;

public final class NavigationTest {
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
    }
}
