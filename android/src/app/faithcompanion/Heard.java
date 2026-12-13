package app.faithcompanion;

import java.util.List;

/** "Tell Cooking" (744): the sentence he said, on its way into the app. Plain Java (unit-tested in HeardTest):
 *  the speech screen's result, the "Hey Google, tell Wellness ..." text, or text shared from another app, cleaned and
 *  kept until the page takes it once (MainActivity opens #cook/say/heard; cook.js calls FCAndroid.takeHeard()). */
final class Heard {
    static final int MAX = 400;
    static final String HASH_HEARD = "#cook/say/heard";
    static final String HASH_LISTEN = "#cook/say/listen";
    private static String pending;

    private Heard() {}

    /** One line, at most 400 characters, no control characters; null for nothing usable. */
    static boolean bullet(String s, int i) {
        char c = s.charAt(i);
        if ("•·*>-–—".indexOf(c) >= 0) return true;
        int j = i; while (j < s.length() && j - i < 2 && Character.isDigit(s.charAt(j))) j++;
        return j > i && j < s.length() && (s.charAt(j) == '.' || s.charAt(j) == ')');
    }
    static String clean(String s) {
        if (s == null) return null;
        StringBuilder b = new StringBuilder(Math.min(s.length(), MAX + 1));
        boolean space = false, line = false;
        for (int i = 0; i < s.length() && b.length() < MAX; i++) {
            char c = s.charAt(i);
            if (Character.isWhitespace(c) || Character.isISOControl(c)) {
                if (b.length() > 0) { space = true; if (c == '\n' || c == '\r') line = true; }
                continue;
            }
            // 761: a shared list keeps its line breaks before a bullet or "2." (the page reads them as items)
            if (space) { b.append(line && bullet(s, i) ? '\n' : ' '); space = false; line = false; if (b.length() >= MAX) break; }
            b.append(c);
        }
        String out = b.toString().trim();
        // the assistant sometimes hands over "that we just ate ..." from "tell Wellness that we just ate ..."
        if (out.regionMatches(true, 0, "that ", 0, 5)) out = out.substring(5).trim();
        else if (out.equalsIgnoreCase("that")) out = "";
        return out.isEmpty() ? null : out;
    }

    /** The speech screen's best guess (the first usable result). */
    static String best(List<String> results) {
        if (results == null) return null;
        for (String r : results) { String c = clean(r); if (c != null) return c; }
        return null;
    }

    /** Where an incoming intent goes (null: not for Tell Cooking). Text shared from another app (or an "sayText" extra)
     *  waits for the page and opens #cook/say/heard; the "Tell Wellness" launcher entry opens it listening. */
    static String route(String action, String component, String shared, String sayText) {
        String said = clean(sayText != null ? sayText : "android.intent.action.SEND".equals(action) ? shared : null);
        if (said != null) { put(said); return HASH_HEARD; }
        if ("android.intent.action.SEND".equals(action)) return null; // something shared that isn't text: nothing to do
        if (component != null && component.endsWith(".TellWellness")) return HASH_LISTEN;
        return null;
    }

    static synchronized void put(String s) { String c = clean(s); if (c != null) pending = c; }
    /** Hands the waiting sentence over once (a second call gets ""). */
    static synchronized String take() { String p = pending; pending = null; return p == null ? "" : p; }
    static synchronized boolean waiting() { return pending != null; }
}
