package app.faithcompanion;

/** Several PCs (main first, then backups) against the real PC server (pc/wellness_pc.py, started by tests/java.cjs).
 *  Plain Java (PcLink only). Args: port code. */
public class PcListTest {
    static int fails = 0;
    static void check(String name, boolean ok, Object extra) { System.out.println((ok ? "ok   " : "FAIL ") + name + (ok ? "" : "  " + extra)); if (!ok) fails++; }

    static String fp(String two) { StringBuilder b = new StringBuilder(); for (int i = 0; i < 32; i++) b.append(two); return b.toString(); }

    public static void main(String[] a) throws Exception {
        int port = Integer.parseInt(a[0]); String code = a[1];
        PcLink real = PcLink.pair("127.0.0.1", port, code, "Pixel");
        // a "main PC" that is off: nothing listens on port 1 (connection refused)
        PcLink off = new PcLink("127.0.0.1", 1, fp("ab"), "k", "Main PC");

        // storage: survives names with tabs, newlines and accents
        PcLink odd = new PcLink("192.168.1.5", 8780, fp("cd"), "t0k+/=", "Zoë's\tPC\nupstairs");
        java.util.List<PcLink> back = PcLink.decode(PcLink.encode(java.util.Arrays.asList(off, odd)));
        check("list kept and read back", back.size() == 2 && back.get(1).name.equals(odd.name) && back.get(1).token.equals("t0k+/=") && back.get(0).port == 1, back.size());
        check("bad lines are ignored", PcLink.decode("x\ty\nnope").isEmpty() && PcLink.decode("").isEmpty() && PcLink.decode(null).isEmpty(), "");

        // pairing again with the same PC keeps its place; a new PC goes last
        java.util.List<PcLink> l = PcLink.withPaired(new java.util.ArrayList<>(), off);
        l = PcLink.withPaired(l, real);
        check("a new PC goes last", l.size() == 2 && l.get(0) == off && l.get(1) == real, l.size());
        PcLink again = new PcLink("127.0.0.2", 1, off.fp, "new", "Main PC");
        l = PcLink.withPaired(l, again);
        check("the same PC paired again keeps its place", l.size() == 2 && l.get(0) == again && l.get(1) == real, l.size());

        // failover: main off, backup answers
        PcLink chain = PcLink.chain(new java.util.ArrayList<>(java.util.Arrays.asList(off, real)));
        check("chain is in order", chain == off && chain.next == real && real.next == null && chain.list().size() == 2, "");
        String h = chain.get("/v1/health", 3000);
        check("main off: the backup answers", h.contains("\"app\": \"wellness\""), h);
        long t0 = System.currentTimeMillis();
        chain.get("/v1/health", 3000);
        check("then the off PC is skipped for a while (fast)", System.currentTimeMillis() - t0 < 2000, System.currentTimeMillis() - t0);
        String r = chain.post("/v1/activity", "{\"events\":[{\"id\":\"t/9\",\"at\":\"2026-12-11T10:00:00Z\",\"part\":\"todo\",\"kind\":\"done\",\"text\":\"x\"}]}", 5000);
        check("posts go to the backup too", r.contains("\"saved\""), r);
        java.io.ByteArrayOutputStream apk = new java.io.ByteArrayOutputStream();
        check("app download from the backup", chain.download("/v1/app/apk", apk, 10000) == 250000 && apk.size() == 250000, apk.size());

        // the PC's own error is not retried on another PC
        PcLink wrongKey = new PcLink(real.host, real.port, real.fp, PcLink.b64(new byte[32]), "x");
        PcLink c2 = PcLink.chain(new java.util.ArrayList<>(java.util.Arrays.asList(wrongKey, new PcLink(real.host, real.port, real.fp, real.token, "y"))));
        try { c2.get("/v1/health", 3000); check("a PC that answers with an error isn't passed over", false, "answered"); }
        catch (PcLink.NoRetry e) { check("a PC that answers with an error isn't passed over", e.getMessage().contains("isn't paired"), e.getMessage()); }

        // every PC that answers, for /v1/answers
        PcLink c3 = PcLink.chain(new java.util.ArrayList<>(java.util.Arrays.asList(new PcLink("127.0.0.1", 1, fp("ef"), "k", "off"), new PcLink(real.host, real.port, real.fp, real.token, "z"))));
        java.util.List<String> all = c3.getAll("/v1/answers", 3000);
        check("answers from each PC that answers", all.size() == 1 && all.get(0).contains("answers"), all);
        PcLink none = PcLink.chain(new java.util.ArrayList<>(java.util.Arrays.asList(new PcLink("127.0.0.1", 1, fp("12"), "k", "off"))));
        try { none.getAll("/v1/answers", 2000); check("no PC answers: says so", false, ""); }
        catch (java.io.IOException e) { check("no PC answers: says so", true, null); }
        try { none.get("/v1/health", 2000); check("one PC, off: the error comes through", false, ""); }
        catch (java.io.IOException e) { check("one PC, off: the error comes through", !(e instanceof PcLink.NoRetry), e); }

        // a Claude job is checked on the PC that started it
        PcLink.skipMs = 0;
        String ask = chain.post("/v1/ask", "{\"task\":\"advice\",\"input\":{}}", 5000);
        String job = PcLink.str(ask, "job");
        check("ask started a job on the backup", job != null, ask);
        if (job != null) {
            // even if the main PC is "back" (skip time over), the job's checks go to the PC that has it
            // a chain whose first PC would answer "isn't paired": the job's checks still go to the PC that has the job
            PcLink first = new PcLink(real.host, real.port, real.fp, PcLink.b64(new byte[32]), "first");
            PcLink c4 = PcLink.chain(new java.util.ArrayList<>(java.util.Arrays.asList(first, real)));
            String j = c4.get("/v1/job?id=" + java.net.URLEncoder.encode(job, "UTF-8"), 5000);
            check("job checks go to the PC that started it", j.contains("\"state\""), j);
        }
        if (fails > 0) { System.out.println(fails + " failed"); System.exit(1); }
        System.out.println("PcListTest: all ok");
    }
}
