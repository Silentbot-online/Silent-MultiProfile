package online.silentbot.multiprofile;

import java.net.URI;

final class ProfileSlots {
    static final int COUNT = 5;
    static String suffix(int slot) {
        if (slot < 1 || slot > COUNT) throw new IllegalArgumentException("Unknown local profile");
        return "local_profile_" + slot;
    }
    static String key(int slot, String field) {
        if (!"name".equals(field) && !"homepage".equals(field)) throw new IllegalArgumentException("Unknown profile field");
        return suffix(slot) + "_" + field;
    }
    static boolean validName(String name) {
        return name != null && name.equals(name.trim()) && !name.isEmpty() && name.length() <= 48
            && !name.matches("(?s).*[\\p{Cc}\\p{Cf}].*");
    }
    // Empty homepage is a valid unconfigured state. Never persist a query or fragment.
    static String savedHomepage(String value) {
        if (value == null) return null;
        String url = value.trim();
        if (url.isEmpty()) return "";
        if (url.length() > 2048 || !Navigation.permit(url,true)) return null;
        URI uri=URI.create(url);
        return uri.getRawQuery()==null && uri.getRawFragment()==null ? url : null;
    }
    static String label(int slot) {
        suffix(slot);
        return "Local profile " + slot;
    }
}