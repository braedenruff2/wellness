package app.faithcompanion;

/** Plain-Java unit tests for Updater (run against android.jar; no device needed). */
public class UpdaterTest {
    static void ok(boolean b, String what) { if (!b) throw new AssertionError(what); }

    public static void main(String[] args) {
        // parseCode
        long[] c = Updater.parseCode("{\"code\": 30464210, \"name\": \"0.1.20261121.1410\"}");
        ok(c != null && c.length == 1 && c[0] == 30464210L, "valid version.json");
        ok(Updater.parseCode("{\"code\": 0}") == null, "zero code rejected");
        ok(Updater.parseCode("{\"code\": -5}") == null, "negative code rejected");
        ok(Updater.parseCode("{}") == null, "missing code rejected");
        ok(Updater.parseCode("not json") == null, "garbage rejected");

        // shouldDownload: skip installed, already-downloaded readyCode, or 3x failed; download strictly newer
        ok(!Updater.shouldDownload(100, 100, 0, 0), "same as installed: skip");
        ok(!Updater.shouldDownload(99, 100, 0, 0), "older than installed: skip");
        ok(Updater.shouldDownload(101, 100, 0, 0), "newer than installed, none ready: download");
        ok(!Updater.shouldDownload(101, 100, 101, 0), "already downloaded and ready: do not re-download");
        ok(!Updater.shouldDownload(101, 100, 102, 0), "older than ready: skip");
        ok(Updater.shouldDownload(102, 100, 101, 0), "newer than ready: download replacement");
        ok(Updater.shouldDownload(101, 100, 0, 2), "2 prior fails: try one more time");
        ok(!Updater.shouldDownload(101, 100, 0, 3), "3 prior fails: stop trying this version");

        // combineErrors: GitHub (where new builds land) always surfaces its error; the PC's goes first when both fail
        ok("GitHub: HTTP 503".equals(Updater.combineErrors(false, null, "GitHub: HTTP 503")), "unpaired GitHub failure surfaces");
        ok("".equals(Updater.combineErrors(false, null, null)), "unpaired GitHub ok: empty error");
        ok("".equals(Updater.combineErrors(false, null, "")), "unpaired empty string: empty error");
        ok("PC: timeout; GitHub: offline".equals(Updater.combineErrors(true, "PC: timeout", "GitHub: offline")), "paired both failed");
        ok("".equals(Updater.combineErrors(true, "PC: timeout", null)), "paired PC failed but GitHub ok");
        // 890: the PC answered with nothing newer and GitHub failed: the phone can't update, so say why (was "")
        ok("GitHub: offline".equals(Updater.combineErrors(true, null, "GitHub: offline")), "890 paired PC ok (nothing newer), GitHub offline surfaces");
        ok("GitHub: offline".equals(Updater.combineErrors(true, "", "GitHub: offline")), "890 empty PC error, GitHub offline surfaces");

        // 890 newerSeen: keeps the newest version any check saw ("code name")
        ok("30507243 0.1.20261219.0603".equals(Updater.newerSeen("", 30507243, "0.1.20261219.0603")), "890 first reading");
        ok("30507243 0.1.20261219.0603".equals(Updater.newerSeen("30507243 0.1.20261219.0603", 30400000, "0.1.old")), "890 PC behind GitHub: keep the newer");
        ok("30507300 0.1.new".equals(Updater.newerSeen("30507243 0.1.20261219.0603", 30507300, "0.1.new")), "890 newer replaces");
        ok("30507300 ".equals(Updater.newerSeen(null, 30507300, null)), "890 no name");
        ok("5 a".equals(Updater.newerSeen("x", 5, "a")), "890 unreadable old value is replaced");
        ok("".equals(Updater.newerSeen("", 0, "a")), "890 no code: nothing");

        // 890 installNow: only away from the app, nothing in the way, one ready and allowed
        ok(Updater.installNow(true, false, false, false, false, 101, true), "890 stopped, ready, allowed: install");
        ok(!Updater.installNow(false, false, false, false, false, 101, true), "890 in the app: wait");
        ok(!Updater.installNow(true, true, false, false, false, 101, true), "890 guided session running: wait");
        ok(!Updater.installNow(true, false, true, false, false, 101, true), "890 rotating: wait");
        ok(!Updater.installNow(true, false, false, true, false, 101, true), "890 own screen on top: wait");
        ok(!Updater.installNow(true, false, false, false, true, 101, true), "890 file pick open: wait");
        ok(!Updater.installNow(true, false, false, false, false, 0, true), "890 nothing ready");
        ok(!Updater.installNow(true, false, false, false, false, 101, false), "890 not allowed");

        System.out.println("ok Updater unit tests passed");
    }
}
