package app.faithcompanion;

import java.util.Arrays;

/** 744 "Tell Cooking": the sentence on its way from Android into the page (Heard.java). */
public class HeardTest {
    static int fails = 0;
    static void check(String n, boolean ok, Object x) { System.out.println((ok ? "ok   " : "FAIL ") + n + (ok ? "" : "  " + x)); if (!ok) fails++; }
    public static void main(String[] a) {
        check("clean: one line, spaces folded", "we just ate half a pear".equals(Heard.clean("  we just\n ate\thalf  a pear ")), Heard.clean("  we just\n ate\thalf  a pear "));
        check("clean: 'that ...' from 'tell Wellness that ...' dropped", "we have 2 bags of spinach".equals(Heard.clean("that we have 2 bags of spinach")), Heard.clean("that we have 2 bags of spinach"));
        check("clean: nothing usable is null", Heard.clean(null) == null && Heard.clean("   \n ") == null && Heard.clean("that ") == null, "");
        StringBuilder big = new StringBuilder(); for (int i = 0; i < 300; i++) big.append("ab ");
        String c = Heard.clean(big.toString());
        check("clean: at most 400 characters, no trailing space", c.length() <= 400 && !c.endsWith(" "), c.length());
        check("761: a shared list keeps its line breaks before bullets and numbers", "we have spinach\n• a radish\n2. milk".equals(Heard.clean("we have spinach\r\n  • a radish\n2. milk ")), Heard.clean("we have spinach\r\n  • a radish\n2. milk "));
        check("clean: control characters go", "we ate rice".equals(Heard.clean("we\u0000 ate\u0007 rice")), Heard.clean("we\u0000 ate\u0007 rice"));
        check("best: first usable result", "we ate rice".equals(Heard.best(Arrays.asList("  ", null, "we ate rice", "we 8 rice"))), "");
        check("best: none", Heard.best(null) == null && Heard.best(Arrays.asList(" ", "")) == null, "");
        check("take: nothing waiting is empty", "".equals(Heard.take()) && !Heard.waiting(), "");
        Heard.put("  we have a daikon radish  ");
        check("put/take: handed over once", Heard.waiting() && "we have a daikon radish".equals(Heard.take()) && "".equals(Heard.take()), "");
        Heard.put("we ate rice"); Heard.put("   ");
        check("put: a blank one doesn't wipe the waiting sentence", "we ate rice".equals(Heard.take()), "");
        check("hashes are ones CalmAlarm allows", Heard.HASH_HEARD.equals(CalmAlarm.allowedHash(Heard.HASH_HEARD)) && Heard.HASH_LISTEN.equals(CalmAlarm.allowedHash(Heard.HASH_LISTEN)),
            CalmAlarm.allowedHash(Heard.HASH_HEARD));
        Heard.take();
        check("route: Share text > Tell Wellness waits and opens #cook/say/heard",
            Heard.HASH_HEARD.equals(Heard.route("android.intent.action.SEND", "app.faithcompanion.TellWellness", " we ate rice\n", null)) && "we ate rice".equals(Heard.take()), "");
        check("route: the Tell Wellness launcher entry opens it listening", Heard.HASH_LISTEN.equals(Heard.route("android.intent.action.MAIN", "app.faithcompanion.TellWellness", null, null)) && !Heard.waiting(), "");
        check("route: the normal Wellness icon is not for it", Heard.route("android.intent.action.MAIN", "app.faithcompanion.MainActivity", null, null) == null, "");
        check("route: a share with no text does nothing", Heard.route("android.intent.action.SEND", "app.faithcompanion.TellWellness", "  ", null) == null && !Heard.waiting(), "");
        check("route: a sayText extra (any intent) waits as heard", Heard.HASH_HEARD.equals(Heard.route("android.intent.action.VIEW", "app.faithcompanion.MainActivity", null, "that she ate a banana")) && "she ate a banana".equals(Heard.take()), "");
        check("route: null intent parts", Heard.route(null, null, null, null) == null, "");
        if (fails > 0) { System.out.println(fails + " failed"); System.exit(1); }
        System.out.println("HeardTest: all passed");
    }
}
