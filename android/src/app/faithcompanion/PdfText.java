package app.faithcompanion;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.zip.DataFormatException;
import java.util.zip.Inflater;

/**
 * The text of a PDF, page by page, in content-stream order: enough for what Google Drive hands over when it
 * exports a Google Doc as PDF (the only type Drive on his phone offers for Google files since Dec 2026).
 * Handles classic xref PDFs with FlateDecode streams and Type0 / Identity-H fonts with ToUnicode CMaps
 * (Google's Skia renderer), plus simple fonts (bytes as Latin-1). No layout: glyphs come out in drawing order,
 * a newline after each text object, which is all the answers doc needs (its payload ignores whitespace).
 * Pure Java, no Android calls: unit-tested in SyncTest with a real Google Docs export.
 */
final class PdfText {
    private PdfText() { }

    static final int MAX_OUT = 8 * 1024 * 1024;

    private static final class Obj { String dict = ""; byte[] stream; }

    private static final class Font {
        Map<Integer, String> map = new HashMap<>();
        int bytes = 1;
        boolean hasMap;
    }

    private static final Pattern OBJ = Pattern.compile("(\\d+)\\s+(\\d+)\\s+obj\\b");
    private static final Pattern REF = Pattern.compile("(\\d+)\\s+\\d+\\s+R");

    static String text(byte[] pdf) throws IOException {
        if (pdf == null || pdf.length < 8) throw new IOException("not a PDF");
        String s = new String(pdf, StandardCharsets.ISO_8859_1);
        if (!s.startsWith("%PDF-")) throw new IOException("not a PDF");
        Map<Integer, Obj> objs = objects(pdf, s);
        List<Integer> pages = pages(objs);
        StringBuilder out = new StringBuilder();
        Map<Integer, Font> fontCache = new HashMap<>();
        for (int p : pages) {
            Obj page = objs.get(p);
            if (page == null) continue;
            Map<String, Font> fonts = pageFonts(page, objs, fontCache);
            for (int c : contents(page.dict)) {
                Obj co = objs.get(c);
                if (co == null || co.stream == null) continue;
                byte[] data = decode(co);
                if (data != null) runContent(data, fonts, out);
                if (out.length() > MAX_OUT) throw new IOException("PDF text too large");
            }
            out.append('\n');
        }
        return out.toString();
    }

    /** Every "N G obj ... endobj": its dictionary text (Latin-1) and raw stream bytes. */
    private static Map<Integer, Obj> objects(byte[] pdf, String s) {
        Map<Integer, Obj> out = new HashMap<>();
        Matcher m = OBJ.matcher(s);
        int from = 0;
        while (m.find(from)) {
            int num = Integer.parseInt(m.group(1));
            int start = m.end();
            int end = s.indexOf("endobj", start);
            if (end < 0) end = s.length();
            Obj o = new Obj();
            int st = s.indexOf("stream", start);
            if (st >= 0 && st < end && !(st >= 3 && s.startsWith("end", st - 3))) {
                o.dict = s.substring(start, st);
                int dataStart = st + 6;
                if (dataStart < s.length() && s.charAt(dataStart) == '\r') dataStart++;
                if (dataStart < s.length() && s.charAt(dataStart) == '\n') dataStart++;
                int len = -1;
                Matcher lm = Pattern.compile("/Length\\s+(\\d+)(\\s+\\d+\\s+R)?").matcher(o.dict);
                if (lm.find() && lm.group(2) == null) len = Integer.parseInt(lm.group(1));
                int es;
                if (len >= 0 && dataStart + len <= pdf.length && s.startsWith("endstream", skipWs(s, dataStart + len))) es = dataStart + len;
                else {
                    es = s.indexOf("endstream", dataStart);
                    if (es < 0) es = end;
                    // strip the EOL before endstream
                    if (es > dataStart && s.charAt(es - 1) == '\n') es--;
                    if (es > dataStart && s.charAt(es - 1) == '\r') es--;
                }
                o.stream = new byte[Math.max(0, es - dataStart)];
                System.arraycopy(pdf, dataStart, o.stream, 0, o.stream.length);
                int realEnd = s.indexOf("endobj", es);
                end = realEnd < 0 ? s.length() : realEnd;
            } else {
                o.dict = s.substring(start, end);
            }
            out.put(num, o);
            from = Math.max(end, m.end());
        }
        return out;
    }

    private static int skipWs(String s, int i) {
        while (i < s.length() && Character.isWhitespace(s.charAt(i))) i++;
        return i;
    }

    private static byte[] decode(Obj o) {
        if (o.stream == null) return null;
        if (o.dict.contains("/FlateDecode")) return inflate(o.stream);
        if (o.dict.contains("/Filter")) return null; // other filters: images etc., not text
        return o.stream;
    }

    static byte[] inflate(byte[] in) {
        Inflater inf = new Inflater();
        try {
            inf.setInput(in);
            ByteArrayOutputStream out = new ByteArrayOutputStream(Math.max(64, in.length * 3));
            byte[] buf = new byte[16384];
            int idle = 0;
            while (!inf.finished()) {
                int n = inf.inflate(buf);
                if (n == 0) { if (inf.needsInput() || inf.needsDictionary() || ++idle > 3) break; } else idle = 0;
                out.write(buf, 0, n);
                if (out.size() > MAX_OUT * 4) return null;
            }
            return out.toByteArray();
        } catch (DataFormatException e) {
            return null;
        } finally {
            inf.end();
        }
    }

    /** Page object numbers in reading order (the page tree from the catalog; else every /Type /Page by number). */
    private static List<Integer> pages(Map<Integer, Obj> objs) {
        List<Integer> out = new ArrayList<>();
        Integer root = null;
        for (Map.Entry<Integer, Obj> e : objs.entrySet()) {
            String d = e.getValue().dict;
            if (Pattern.compile("/Type\\s*/Catalog\\b").matcher(d).find()) {
                Matcher m = Pattern.compile("/Pages\\s+(\\d+)\\s+\\d+\\s+R").matcher(d);
                if (m.find()) root = Integer.parseInt(m.group(1));
            }
        }
        if (root != null) walk(root, objs, out, new HashSet<Integer>(), 0);
        if (out.isEmpty()) {
            List<Integer> nums = new ArrayList<>(objs.keySet());
            java.util.Collections.sort(nums);
            for (int n : nums) if (Pattern.compile("/Type\\s*/Page(?![a-zA-Z])").matcher(objs.get(n).dict).find()) out.add(n);
        }
        return out;
    }

    private static void walk(int n, Map<Integer, Obj> objs, List<Integer> out, Set<Integer> seen, int depth) {
        if (depth > 32 || !seen.add(n)) return;
        Obj o = objs.get(n);
        if (o == null) return;
        if (Pattern.compile("/Type\\s*/Pages\\b").matcher(o.dict).find()) {
            Matcher km = Pattern.compile("/Kids\\s*\\[([^\\]]*)\\]").matcher(o.dict);
            if (!km.find()) return;
            Matcher r = REF.matcher(km.group(1));
            while (r.find()) walk(Integer.parseInt(r.group(1)), objs, out, seen, depth + 1);
        } else if (Pattern.compile("/Type\\s*/Page(?![a-zA-Z])").matcher(o.dict).find()) {
            out.add(n);
        }
    }

    private static List<Integer> contents(String dict) {
        List<Integer> out = new ArrayList<>();
        Matcher m = Pattern.compile("/Contents\\s*(\\[[^\\]]*\\]|\\d+\\s+\\d+\\s+R)").matcher(dict);
        if (!m.find()) return out;
        Matcher r = REF.matcher(m.group(1));
        while (r.find()) out.add(Integer.parseInt(r.group(1)));
        return out;
    }

    /** The text inside the first balanced << >> after key in dict (key's value when it's an inline dictionary). */
    private static String innerDict(String dict, String key) {
        int k = dict.indexOf(key);
        while (k >= 0) {
            int i = skipWs(dict, k + key.length());
            if (i < dict.length() && (Character.isLetterOrDigit(dict.charAt(i)) && !Character.isDigit(dict.charAt(i)))) { k = dict.indexOf(key, k + 1); continue; }
            if (dict.startsWith("<<", i)) {
                int depth = 0;
                for (int j = i; j < dict.length() - 1; j++) {
                    if (dict.startsWith("<<", j)) { depth++; j++; }
                    else if (dict.startsWith(">>", j)) { depth--; j++; if (depth == 0) return dict.substring(i + 2, j - 1); }
                }
                return null;
            }
            Matcher r = Pattern.compile("^(\\d+)\\s+\\d+\\s+R").matcher(dict.substring(i));
            if (r.find()) return "@" + r.group(1);
            return null;
        }
        return null;
    }

    private static String resolveDict(String v, Map<Integer, Obj> objs) {
        if (v == null) return null;
        if (v.startsWith("@")) {
            Obj o = objs.get(Integer.parseInt(v.substring(1)));
            if (o == null) return null;
            String d = o.dict.trim();
            if (d.startsWith("<<") && d.endsWith(">>")) d = d.substring(2, d.length() - 2);
            return d;
        }
        return v;
    }

    private static Map<String, Font> pageFonts(Obj page, Map<Integer, Obj> objs, Map<Integer, Font> cache) {
        Map<String, Font> out = new HashMap<>();
        String res = resolveDict(innerDict(page.dict, "/Resources"), objs);
        if (res == null) return out;
        String fonts = resolveDict(innerDict(res, "/Font"), objs);
        if (fonts == null) return out;
        Matcher m = Pattern.compile("/([^\\s/<>\\[\\]()]+)\\s+(\\d+)\\s+\\d+\\s+R").matcher(fonts);
        while (m.find()) {
            int n = Integer.parseInt(m.group(2));
            Font f = cache.get(n);
            if (f == null) { f = font(objs.get(n), objs); cache.put(n, f); }
            out.put(m.group(1), f);
        }
        return out;
    }

    private static Font font(Obj o, Map<Integer, Obj> objs) {
        Font f = new Font();
        if (o == null) return f;
        if (o.dict.contains("/Type0") || o.dict.contains("/Identity-H") || o.dict.contains("/Identity-V")) f.bytes = 2;
        Matcher m = Pattern.compile("/ToUnicode\\s+(\\d+)\\s+\\d+\\s+R").matcher(o.dict);
        if (m.find()) {
            Obj cm = objs.get(Integer.parseInt(m.group(1)));
            byte[] data = cm == null ? null : decode(cm);
            if (data != null) cmap(new String(data, StandardCharsets.ISO_8859_1), f);
        }
        return f;
    }

    private static final Pattern HEX = Pattern.compile("<([0-9A-Fa-f\\s]*)>");

    /** A ToUnicode CMap: codespace width, bfchar and bfrange (both the start-value and the array forms). */
    static void cmap(String text, Font f) {
        Matcher cs = Pattern.compile("begincodespacerange\\s*<([0-9A-Fa-f]+)>").matcher(text);
        if (cs.find()) f.bytes = Math.max(1, cs.group(1).length() / 2);
        Matcher sec = Pattern.compile("beginbfchar(.*?)endbfchar", Pattern.DOTALL).matcher(text);
        while (sec.find()) {
            Matcher h = HEX.matcher(sec.group(1));
            while (h.find()) {
                int code = hexInt(h.group(1));
                if (!h.find()) break;
                f.map.put(code, utf16(h.group(1)));
            }
        }
        Matcher rs = Pattern.compile("beginbfrange(.*?)endbfrange", Pattern.DOTALL).matcher(text);
        while (rs.find()) {
            String body = rs.group(1);
            Matcher line = Pattern.compile("<([0-9A-Fa-f]+)>\\s*<([0-9A-Fa-f]+)>\\s*(<[0-9A-Fa-f\\s]*>|\\[[^\\]]*\\])").matcher(body);
            while (line.find()) {
                int lo = hexInt(line.group(1)), hi = hexInt(line.group(2));
                if (hi < lo || hi - lo > 65535) continue;
                String dst = line.group(3);
                if (dst.startsWith("[")) {
                    Matcher h = HEX.matcher(dst);
                    for (int c = lo; c <= hi && h.find(); c++) f.map.put(c, utf16(h.group(1)));
                } else {
                    String base = utf16(dst.substring(1, dst.length() - 1));
                    if (base.isEmpty()) continue;
                    char last = base.charAt(base.length() - 1);
                    String head = base.substring(0, base.length() - 1);
                    for (int c = lo; c <= hi; c++) f.map.put(c, head + (char) (last + (c - lo)));
                }
            }
        }
        f.hasMap = !f.map.isEmpty();
    }

    private static int hexInt(String h) {
        String t = h.replaceAll("\\s", "");
        if (t.isEmpty()) return 0;
        return (int) Long.parseLong(t.length() > 8 ? t.substring(t.length() - 8) : t, 16);
    }

    private static String utf16(String h) {
        String t = h.replaceAll("\\s", "");
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i + 4 <= t.length(); i += 4) sb.append((char) Integer.parseInt(t.substring(i, i + 4), 16));
        if (t.length() == 2) sb.append((char) Integer.parseInt(t, 16));
        return sb.toString();
    }

    private static void show(byte[] str, Font f, StringBuilder out) {
        if (f == null) f = new Font();
        int w = f.bytes;
        for (int i = 0; i + w <= str.length; i += w) {
            int code = 0;
            for (int k = 0; k < w; k++) code = (code << 8) | (str[i + k] & 0xff);
            String u = f.map.get(code);
            if (u != null) out.append(u);
            else if (!f.hasMap && w == 1) out.append((char) code);
            else out.append('\uFFFD');
        }
    }

    /** Runs a content stream: tracks Tf and shows strings for Tj, TJ, ' and ". */
    private static void runContent(byte[] d, Map<String, Font> fonts, StringBuilder out) {
        List<Object> stack = new ArrayList<>();
        Font cur = null;
        int i = 0, n = d.length;
        List<Object> array = null;
        while (i < n) {
            int c = d[i] & 0xff;
            if (c == ' ' || c == '\n' || c == '\r' || c == '\t' || c == '\f' || c == 0) { i++; continue; }
            if (c == '%') { while (i < n && d[i] != '\n' && d[i] != '\r') i++; continue; }
            if (c == '(') {
                ByteArrayOutputStream b = new ByteArrayOutputStream();
                int depth = 1; i++;
                while (i < n && depth > 0) {
                    int ch = d[i] & 0xff;
                    if (ch == '\\' && i + 1 < n) {
                        int e = d[++i] & 0xff;
                        if (e == 'n') b.write('\n'); else if (e == 'r') b.write('\r'); else if (e == 't') b.write('\t');
                        else if (e == 'b') b.write('\b'); else if (e == 'f') b.write('\f');
                        else if (e >= '0' && e <= '7') {
                            int v = e - '0', k = 0;
                            while (k < 2 && i + 1 < n && d[i + 1] >= '0' && d[i + 1] <= '7') { v = v * 8 + (d[++i] - '0'); k++; }
                            b.write(v & 0xff);
                        } else if (e == '\r') { if (i + 1 < n && d[i + 1] == '\n') i++; }
                        else if (e != '\n') b.write(e);
                        i++; continue;
                    }
                    if (ch == '(') depth++;
                    else if (ch == ')') { depth--; if (depth == 0) { i++; break; } }
                    b.write(ch); i++;
                }
                push(stack, array, b.toByteArray());
                continue;
            }
            if (c == '<') {
                if (i + 1 < n && d[i + 1] == '<') { push(stack, array, "<<"); i += 2; continue; }
                int j = i + 1;
                StringBuilder hx = new StringBuilder();
                while (j < n && d[j] != '>') { char ch = (char) (d[j] & 0xff); if (Character.digit(ch, 16) >= 0) hx.append(ch); j++; }
                if (hx.length() % 2 == 1) hx.append('0');
                byte[] b = new byte[hx.length() / 2];
                for (int k = 0; k < b.length; k++) b[k] = (byte) Integer.parseInt(hx.substring(2 * k, 2 * k + 2), 16);
                push(stack, array, b);
                i = j + 1; continue;
            }
            if (c == '>') { i += (i + 1 < n && d[i + 1] == '>') ? 2 : 1; continue; }
            if (c == '[') { array = new ArrayList<>(); i++; continue; }
            if (c == ']') { if (array != null) stack.add(array); array = null; i++; continue; }
            if (c == '{' || c == '}') { i++; continue; }
            int j = i + 1;
            if (c == '/') {
                while (j < n && !delim(d[j] & 0xff)) j++;
                push(stack, array, "/" + new String(d, i + 1, j - i - 1, StandardCharsets.ISO_8859_1));
                i = j; continue;
            }
            while (j < n && !delim(d[j] & 0xff)) j++;
            String tok = new String(d, i, j - i, StandardCharsets.ISO_8859_1);
            i = j;
            if (tok.isEmpty()) { i++; continue; }
            char t0 = tok.charAt(0);
            if ((t0 >= '0' && t0 <= '9') || t0 == '-' || t0 == '+' || t0 == '.') { push(stack, array, tok); continue; }
            if (array != null) { array.add(tok); continue; }
            // an operator
            switch (tok) {
                case "Tf":
                    if (stack.size() >= 2 && stack.get(stack.size() - 2) instanceof String) {
                        String nm = (String) stack.get(stack.size() - 2);
                        cur = fonts.get(nm.startsWith("/") ? nm.substring(1) : nm);
                    }
                    break;
                case "Tj": case "'": case "\"":
                    if (tok.charAt(0) != 'T') out.append('\n');
                    if (!stack.isEmpty() && stack.get(stack.size() - 1) instanceof byte[]) show((byte[]) stack.get(stack.size() - 1), cur, out);
                    break;
                case "TJ":
                    if (!stack.isEmpty() && stack.get(stack.size() - 1) instanceof List) {
                        for (Object el : (List<?>) stack.get(stack.size() - 1)) {
                            if (el instanceof byte[]) show((byte[]) el, cur, out);
                            else if (el instanceof String) {
                                try { if (Double.parseDouble((String) el) < -250) out.append(' '); } catch (NumberFormatException ignored) { }
                            }
                        }
                    }
                    break;
                case "ET": case "T*":
                    out.append('\n');
                    break;
                case "BI": {
                    // inline image: skip to EI
                    int ei = indexOf(d, "EI", i);
                    i = ei < 0 ? n : ei + 2;
                    break;
                }
                default:
            }
            stack.clear();
        }
    }

    private static int indexOf(byte[] d, String s, int from) {
        byte[] b = s.getBytes(StandardCharsets.ISO_8859_1);
        outer:
        for (int i = Math.max(0, from); i + b.length <= d.length; i++) {
            for (int k = 0; k < b.length; k++) if (d[i + k] != b[k]) continue outer;
            boolean before = i == 0 || delim(d[i - 1] & 0xff), after = i + b.length >= d.length || delim(d[i + b.length] & 0xff);
            if (before && after) return i;
        }
        return -1;
    }

    private static void push(List<Object> stack, List<Object> array, Object v) {
        if (array != null) array.add(v); else stack.add(v);
    }

    private static boolean delim(int c) {
        return c == ' ' || c == '\n' || c == '\r' || c == '\t' || c == '\f' || c == 0
            || c == '(' || c == ')' || c == '<' || c == '>' || c == '[' || c == ']' || c == '{' || c == '}' || c == '/' || c == '%';
    }
}
