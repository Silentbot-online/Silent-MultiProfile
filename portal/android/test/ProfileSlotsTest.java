package online.silentbot.multiprofile;

import java.util.HashSet;
import java.util.Set;

public final class ProfileSlotsTest {
    public static void main(String[] args) {
        Set<String> seen = new HashSet<>();
        for (int i=1; i<=ProfileSlots.COUNT; i++) {
            String name = ProfileSlots.suffix(i);
            if (!seen.add(name) || name.equals("preview") ||
                !name.equals(ProfileSlots.suffix(i)) ||
                !ProfileSlots.label(i).equals("Local profile "+i)) throw new AssertionError();
        }
        for (int bad : new int[]{0,-1,5,Integer.MAX_VALUE}) {
            try { ProfileSlots.suffix(bad); throw new AssertionError("Invalid slot accepted"); }
            catch (IllegalArgumentException expected) { }
        }
        System.out.println("PASS 4 distinct stable local WebView storage suffixes and invalid-slot rejection");
    }
}
