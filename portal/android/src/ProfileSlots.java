package online.silentbot.multiprofile;

final class ProfileSlots {
    static final int COUNT = 4;
    static String suffix(int slot) {
        if (slot < 1 || slot > COUNT) throw new IllegalArgumentException("Unknown local profile");
        return "local_profile_" + slot;
    }
    static String label(int slot) {
        suffix(slot);
        return "Local profile " + slot;
    }
}
