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
        Set<String> keys=new HashSet<>();
        for(int i=1;i<=ProfileSlots.COUNT;i++){
            if(!keys.add(ProfileSlots.key(i,"name")) || !keys.add(ProfileSlots.key(i,"homepage"))) throw new AssertionError("metadata key collision");
        }
        if(!ProfileSlots.validName("Personal") || !ProfileSlots.validName("Work profile") ||
            ProfileSlots.validName("") || ProfileSlots.validName(" leading") ||
            ProfileSlots.validName("bad\nname") || ProfileSlots.validName("x\u202ey") ||
            ProfileSlots.validName("1234567890123456789012345678901234567890123456789")) throw new AssertionError("name validation");
        if(!"".equals(ProfileSlots.savedHomepage(" ")) || !"https://example.org/path".equals(ProfileSlots.savedHomepage(" https://example.org/path "))) throw new AssertionError("valid homepage");
        for(String bad : new String[]{null,"http://example.org/","https://multiprofile.silentbot.online/","https://example.org/?secret=1","https://example.org/#token","https://user:password@example.org/","https://example.org:8443/","file:///x","javascript:alert(1)"}) {
            if(ProfileSlots.savedHomepage(bad)!=null) throw new AssertionError("unsafe saved homepage accepted");
        }
        try { ProfileSlots.key(1,"token"); throw new AssertionError("unsupported metadata"); }
        catch(IllegalArgumentException expected) { }
        System.out.println("PASS 4 distinct stable local WebView storage suffixes and invalid-slot rejection");
        System.out.println("PASS eight distinct metadata keys, name validation, HTTPS saved homepage and query/fragment rejection");
    }
}