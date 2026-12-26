package app.faithcompanion;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;

/** Plain-Java unit tests for Sync (run against android.jar; no device needed). */
public class SyncTest {
    static void ok(boolean b, String what) { if (!b) throw new AssertionError(what); }

    static byte[] fixture(String name) throws IOException {
        return java.nio.file.Files.readAllBytes(java.nio.file.Paths.get(System.getProperty("fc.root", "."), "tests", "java", "fixtures", name));
    }

    /** 846: the answers Google Doc, read from the exports Drive really makes of it (fixtures: a two-page test Doc
     *  written by tools/cloud-answer.cjs doc through the Docs connector, exported as PDF / DOCX / text). */
    static void answersDoc() throws Exception {
        String fromPdf = Sync.answersFromExport("application/pdf", fixture("answers-doc.pdf"));
        ok(fromPdf.startsWith("{\"rows\":[{\"id\":\"test-cc-1\"") && fromPdf.contains("\"id\":\"test-ack-2\"") && fromPdf.endsWith("]}"), "PDF of the two-page answers Doc reads back: " + fromPdf.substring(0, Math.min(120, fromPdf.length())));
        ok(fromPdf.contains("Test\\u0020week") && fromPdf.contains("\\u2014") && fromPdf.contains("Sun"), "page 2 and the escapes are there");
        ok(fromPdf.equals(Sync.answersFromExport("", fixture("answers-doc.pdf"))), "PDF recognised by its header");
        ok(fromPdf.equals(Sync.answersFromExport(Sync.DOCX, fixture("answers-doc.docx"))), "the DOCX export gives the same JSON");
        ok(fromPdf.equals(Sync.answersFromExport("", fixture("answers-doc.docx"))), "DOCX recognised inside the zip");
        ok(fromPdf.equals(Sync.answersFromExport("text/plain", fixture("answers-doc.txt"))), "the text export (BOM, CRLF) gives the same JSON");
        String txt = new String(fixture("answers-doc.txt"), StandardCharsets.UTF_8);
        ok(Sync.wlaPayload(txt.replace("\n", "\n \u00A0\t")) != null, "any whitespace is ignored");
        ok(Sync.wlaPayload(txt.replace(":END", "")) == null, "no end marker: refused");
        ok(Sync.wlaPayload(txt.substring(0, txt.length() / 2)) == null, "cut in half: refused");
        ok(Sync.wlaPayload(txt.replace("test-ack-2", "test-ack-22")) == null, "length doesn't match: refused");
        ok(Sync.wlaPayload("WLA1:x:{\"rows\":[]}:END") == null && Sync.wlaPayload("WLA1:11:{\"rows\":[]}:END") != null, "length must be a number");
        ok(Sync.wlaPayload("WLA1:12:{\"other\":[]}:END") == null, "only a rows object");
        // a PDF that isn't the answers Doc (a Sheet's PDF cuts the cells): a plain message, never rows from it
        String plain = "BT /F1 12 Tf 72 700 Td (id task answer-json at) Tj ET";
        String pdf = "%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n"
            + "3 0 obj\n<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n"
            + "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n"
            + "5 0 obj\n<< /Length " + plain.length() + " >>\nstream\n" + plain + "\nendstream\nendobj\ntrailer << /Root 1 0 R >>\n%%EOF\n";
        ok(PdfText.text(pdf.getBytes(StandardCharsets.ISO_8859_1)).contains("id task answer-json at"), "a simple-font PDF (uncompressed, Latin-1) reads");
        String why = null;
        try { Sync.answersFromExport("application/pdf", pdf.getBytes(StandardCharsets.ISO_8859_1)); } catch (IOException e) { why = e.getMessage(); }
        ok(why != null && why.equals(Sync.NOT_ANSWERS_DOC) && why.contains("wellness-answers-doc"), "a PDF without answers says which file to pick: " + why);
        ok(Sync.friendlyAnswersError(new IOException(Sync.pdfNotDocError())).equals(Sync.pdfNotDocError()), "the Sheet-as-PDF message is shown as it is");
        boolean bad = false;
        try { PdfText.text("not a pdf".getBytes(StandardCharsets.UTF_8)); } catch (IOException e) { bad = true; }
        ok(bad, "not a PDF: an error, not empty text");
        // a mangled PDF never hangs or throws something unexpected
        byte[] real = fixture("answers-doc.pdf");
        java.util.Random rnd = new java.util.Random(7);
        for (int k = 0; k < 40; k++) {
            byte[] m = real.clone();
            for (int j = 0; j < 30; j++) m[8 + rnd.nextInt(m.length - 8)] = (byte) rnd.nextInt(256);
            try { Sync.answersFromExport("application/pdf", m); } catch (IOException e) { /* fine */ }
        }
        byte[] cut = java.util.Arrays.copyOf(real, real.length / 2);
        try { String p = Sync.answersFromExport("application/pdf", cut); ok(false, "half a PDF gave rows: " + p); } catch (IOException e) { ok(true, ""); }
        ok(Sync.answersTryTypes(new String[]{ "application/pdf" }).indexOf("application/pdf") == Sync.answersTryTypes(new String[]{ "application/pdf" }).size() - 1, "PDF is tried last");
        ok(Sync.answersTypes(new String[]{ Sync.DOCX, "application/pdf" }).contains(Sync.DOCX), "an offered DOCX is tried");
    }

    public static void main(String[] args) throws Exception {
        long t0 = 1_700_000_000_000L;
        ok(Sync.shouldAutoSync(0, t0), "never synced: due");
        ok(!Sync.shouldAutoSync(t0, t0 + 10 * 60_000L), "10 min later: not due yet");
        ok(!Sync.shouldAutoSync(t0, t0 + 29 * 60_000L + 59_000L), "just under 30 min: not due");
        ok(Sync.shouldAutoSync(t0, t0 + 30 * 60_000L), "at 30 min: due");
        ok(Sync.shouldAutoSync(t0, t0 + 90 * 60_000L), "after 30 min: due");
        ok(Sync.shouldAutoSync(t0, t0 - 5000L), "clock moved back: does not get stuck");

        ok(Sync.DEFAULT_NAME.equals(Sync.cleanName(null)), "null name -> default");
        ok(Sync.DEFAULT_NAME.equals(Sync.cleanName("  \n\t  ")), "blank name -> default");
        ok("my-sync.json".equals(Sync.cleanName("  my-\nsync.json  ")), "strips control chars");
        StringBuilder big = new StringBuilder();
        for (int i = 0; i < 200; i++) big.append('a');
        ok(Sync.cleanName(big.toString()).length() == 120, "capped at 120");

        String st0 = Sync.statusJson(false, "wellness-sync.json", 0, "", false);
        ok(st0.contains("\"configured\":false") && st0.contains("\"name\":\"\"") && st0.contains("\"busy\":false"), "unconfigured json: " + st0);
        String st1 = Sync.statusJson(true, "drive \"sync\".json", 12345L, "err\nline", true);
        ok(st1.contains("\"configured\":true") && st1.contains("\"lastSync\":12345") && st1.contains("\"busy\":true")
            && st1.contains("\\\"sync\\\"") && !st1.contains("\n"), "configured json escaped: " + st1);
        ok(Sync.statusJson(true, "a.json", -5L, null, false).contains("\"lastSync\":0"), "negative lastSync clamped");

        ok(Sync.friendlyError(new SecurityException("denied"), true).toLowerCase().contains("write"), "security write");
        ok(Sync.friendlyError(new SecurityException("denied"), false).toLowerCase().contains("read"), "security read");
        ok(Sync.friendlyError(new UnsupportedOperationException("no write"), true).toLowerCase().contains("refused writes"), "unsupported write refusal");
        ok(Sync.friendlyError(new FileNotFoundException("gone"), true).toLowerCase().contains("not found"), "missing file");
        ok(Sync.friendlyError(new IOException("Read-only file system"), true).toLowerCase().contains("refused writes"), "read-only write refusal");
        ok(Sync.friendlyError(new IOException("network timeout"), false).contains("network timeout"), "generic io error");
        ok(Sync.friendlyError(null, true).toLowerCase().contains("write"), "null throwable");

        ByteArrayOutputStream out = new ByteArrayOutputStream();
        String sample = "{\"app\":\"wellness\",\"text\":\"Magandang umaga ☀️\"}";
        Sync.writeStream(out, sample);
        String readBack = Sync.readStream(new ByteArrayInputStream(out.toByteArray()), 1024);
        ok(sample.equals(readBack), "utf-8 stream round-trip");
        ok("".equals(Sync.readStream(new ByteArrayInputStream(new byte[0]), 1024)), "empty stream");
        StringBuilder big4 = new StringBuilder(4 * 1024 * 1024 + 16);
        while (big4.length() < 4 * 1024 * 1024) big4.append("{\"k\":\"Magandang umaga\"},");
        ByteArrayOutputStream bigOut = new ByteArrayOutputStream();
        Sync.writeStream(bigOut, big4.toString());
        ok(big4.toString().equals(Sync.readStream(new ByteArrayInputStream(bigOut.toByteArray()), Sync.MAX_READ_BYTES)), "a 4 MB sync file (a year of use) round-trips");

        boolean capped = false;
        try {
            Sync.readStream(new ByteArrayInputStream("1234567890".getBytes(StandardCharsets.UTF_8)), 5);
        } catch (IOException e) {
            capped = e.getMessage() != null && e.getMessage().contains("too large");
        }
        ok(capped, "maxBytes guard enforced");

        // Task 32: virtual Google Sheet MIME selection, CSV parsing, answersFromCsv, errors
        ok("text/csv".equals(Sync.chooseAnswersMime(new String[]{"application/pdf", "text/csv", "text/plain"})), "prefers text/csv");
        ok("text/comma-separated-values".equals(Sync.chooseAnswersMime(new String[]{"application/pdf", "text/comma-separated-values"})), "fallback comma-separated");
        ok("application/json".equals(Sync.chooseAnswersMime(new String[]{"application/json"})), "accepts json");
        ok("text/plain".equals(Sync.chooseAnswersMime(new String[]{"application/pdf", "text/plain"})), "accepts text/plain");
        ok(Sync.chooseAnswersMime(new String[]{"application/pdf", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}) == null, "rejects binary-only");
        ok(Sync.chooseAnswersMime(null) == null && Sync.chooseAnswersMime(new String[0]) == null, "empty stream types");

        String csv = "\uFEFFid,task,answer-json,at\r\n"
            + "r1,advice,\"{\"\"headline\"\":\"\"Steady, calm week\"\",\"\"points\"\":[\"\"one\"\",\"\"two\"\"]}\",2026-11-21T12:00:00Z\r\n"
            + "\r\n"
            + "r2,coach-scenario,\"{\n\"\"title\"\":\"\"Bedtime\"\",\n\"\"scenario\"\":\"\"She cries ☀️\"\"\n}\",\r\n"
            + "short-row,only-two\n"
            + " ,advice,\"{\"\"skip\"\":true}\",2026-11-21T13:00:00Z\n";
        List<List<String>> parsed = Sync.parseCsv(csv);
        ok(parsed.size() == 5, "parsed 5 non-empty rows, got " + parsed.size());
        ok("id".equals(parsed.get(0).get(0)) && "at".equals(parsed.get(0).get(3)), "header parsed");
        ok("r1".equals(parsed.get(1).get(0)) && parsed.get(1).get(2).contains("\"Steady, calm week\""), "doubled quotes + comma");
        ok("r2".equals(parsed.get(2).get(0)) && parsed.get(2).get(2).contains("\n") && parsed.get(2).get(2).contains("☀️") && "".equals(parsed.get(2).get(3)), "multiline + unicode + trailing empty col");

        String rowsJson = Sync.answersFromCsv(csv);
        ok(rowsJson.startsWith("{\"rows\":[") && rowsJson.endsWith("]}"), "rows json wrapper: " + rowsJson);
        ok(rowsJson.contains("\"id\":\"r1\"") && rowsJson.contains("\"task\":\"advice\""), "contains r1");
        ok(rowsJson.contains("\"id\":\"r2\"") && rowsJson.contains("\\u000a") && rowsJson.contains("☀️"), "contains r2 with escaped newline");
        ok(!rowsJson.contains("short-row") && !rowsJson.contains("\"id\":\"id\""), "skips header, short row, blank id");

        // No-header CSV keeps first row
        String noHeader = "r9,weekly-plan,\"{\"\"headline\"\":\"\"Rest\"\"}\",2026-11-21T14:00:00Z";
        ok(Sync.answersFromCsv(noHeader).contains("\"id\":\"r9\""), "no-header csv kept");
        // JSON passthrough
        String rawJson = "\uFEFF  {\"answers\":{\"r1\":{\"task\":\"advice\"}}}  ";
        ok("{\"answers\":{\"r1\":{\"task\":\"advice\"}}}".equals(Sync.answersFromCsv(rawJson)), "json passthrough");
        ok("{\"rows\":[]}".equals(Sync.answersFromCsv("   \r\n  ")), "blank csv -> empty rows");

        // Binary export (XLSX/PDF) rejected clearly
        boolean badBin = false;
        try { Sync.answersFromCsv("PK\u0003\u0004binary-xlsx"); } catch (IOException e) { badBin = e.getMessage().contains("CSV"); }
        ok(badBin, "rejects xlsx binary");
        boolean badPdf = false;
        try { Sync.answersFromCsv("%PDF-1.7"); } catch (IOException e) { badPdf = e.getMessage().contains("CSV"); }
        ok(badPdf, "rejects pdf binary");

        // Google Drive exports a Google Sheet as XLSX (not CSV): read it directly
        String sst = "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><sst xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\" count=\"6\" uniqueCount=\"6\">"
            + "<si><t>id</t></si><si><t>task</t></si><si><t>answer-json</t></si><si><t>at</t></si>"
            + "<si><t>{&quot;task&quot;:&quot;advice&quot;,&quot;answer&quot;:{&quot;headline&quot;:&quot;Steady &amp; calm, ☀️&quot;}}</t></si>"
            + "<si><r><t>r</t></r><r><rPr><b/></rPr><t xml:space=\"preserve\">1</t></r><rPh><t>x</t></rPh></si></sst>";
        String sheet = "<?xml version=\"1.0\" encoding=\"UTF-8\"?><worksheet xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\"><sheetData>"
            + "<row r=\"1\"><c r=\"A1\" t=\"s\"><v>0</v></c><c r=\"B1\" t=\"s\"><v>1</v></c><c r=\"C1\" t=\"s\"><v>2</v></c><c r=\"D1\" t=\"s\"><v>3</v></c></row>"
            + "<row r=\"2\"><c r=\"A2\" t=\"s\"><v>5</v></c><c r=\"B2\" t=\"inlineStr\"><is><t>advice</t></is></c><c r=\"C2\" t=\"s\"><v>4</v></c><c r=\"D2\" t=\"str\"><v>2026-11-21T12:00:00Z</v></c></row>"
            + "<row r=\"3\"></row><row r=\"4\"><c r=\"A4\" t=\"inlineStr\"><is><t>r2</t></is></c><c r=\"C4\" t=\"inlineStr\"><is><t>{&quot;error&quot;:&quot;no&quot;}</t></is></c><c r=\"D4\"><v>46000.5</v></c></row>"
            + "</sheetData></worksheet>";
        String wb = "<workbook xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\" xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\"><sheets>"
            + "<sheet name=\"Sheet1\" sheetId=\"1\" r:id=\"rId3\"/><sheet name=\"Other\" sheetId=\"2\" r:id=\"rId4\"/></sheets></workbook>";
        String rels = "<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\">"
            + "<Relationship Id=\"rId4\" Type=\"x\" Target=\"worksheets/sheet1.xml\"/><Relationship Id=\"rId3\" Type=\"x\" Target=\"worksheets/sheet2.xml\"/></Relationships>";
        String other = "<worksheet xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\"><sheetData><row r=\"1\"><c r=\"A1\" t=\"inlineStr\"><is><t>wrong sheet</t></is></c></row></sheetData></worksheet>";
        java.io.ByteArrayOutputStream zb = new java.io.ByteArrayOutputStream();
        try (java.util.zip.ZipOutputStream zo = new java.util.zip.ZipOutputStream(zb)) {
            String[][] files = { { "[Content_Types].xml", "<Types/>" }, { "xl/workbook.xml", wb }, { "xl/_rels/workbook.xml.rels", rels },
                { "xl/sharedStrings.xml", sst }, { "xl/worksheets/sheet2.xml", sheet }, { "xl/worksheets/sheet1.xml", other } };
            for (String[] f : files) { zo.putNextEntry(new java.util.zip.ZipEntry(f[0])); zo.write(f[1].getBytes("UTF-8")); zo.closeEntry(); }
        }
        byte[] xlsx = zb.toByteArray();
        List<List<String>> xr = Sync.parseXlsx(xlsx);
        ok(xr.size() == 3, "xlsx: header + 2 rows (empty row skipped), got " + xr);
        ok("id".equals(xr.get(0).get(0)) && "at".equals(xr.get(0).get(3)), "xlsx header from shared strings, workbook's first sheet");
        ok("r1".equals(xr.get(1).get(0)), "rich text runs joined, phonetic run left out: " + xr.get(1).get(0));
        ok("advice".equals(xr.get(1).get(1)) && xr.get(1).get(2).contains("Steady & calm, ☀️") && "2026-11-21T12:00:00Z".equals(xr.get(1).get(3)), "inline, entities, unicode, str: " + xr.get(1));
        ok("r2".equals(xr.get(2).get(0)) && "".equals(xr.get(2).get(1)) && "46000.5".equals(xr.get(2).get(3)), "missing column kept empty, number: " + xr.get(2));
        String xj = Sync.answersFromExport(Sync.XLSX, xlsx);
        ok(xj.startsWith("{\"rows\":[") && xj.contains("\"id\":\"r1\"") && xj.contains("\"id\":\"r2\"") && !xj.contains("\"id\":\"id\""), "xlsx -> rows json: " + xj);
        ok(Sync.answersFromExport("", xlsx).equals(xj), "xlsx recognised by its zip header too");
        ok(Sync.answersFromExport("text/csv", csv.getBytes("UTF-8")).equals(Sync.answersFromCsv(csv)), "csv export unchanged");
        boolean notSheet = false;
        try { Sync.parseXlsx("PK\u0003\u0004junk".getBytes("UTF-8")); } catch (IOException e) { notSheet = e.getMessage().contains("spreadsheet"); }
        ok(notSheet, "a broken zip says it isn't a spreadsheet");
        ok(Sync.column("A1") == 0 && Sync.column("D7") == 3 && Sync.column("AA3") == 26 && Sync.column("") == -1, "column refs");
        List<String> tries = Sync.answersTypes(new String[]{ "application/pdf", Sync.XLSX });
        ok(tries.size() == 1 && Sync.XLSX.equals(tries.get(0)), "Drive offering only pdf + xlsx: xlsx tried " + tries);
        tries = Sync.answersTypes(new String[]{ Sync.XLSX, "text/csv" });
        ok(tries.size() == 2 && "text/csv".equals(tries.get(0)), "csv first when offered " + tries);
        ok(Sync.answersTypes(null).isEmpty(), "nothing offered");
        List<String> fallbackTries = Sync.answersTryTypes(new String[]{ "application/pdf" });
        ok(fallbackTries.contains(Sync.XLSX) && fallbackTries.contains("text/csv") && fallbackTries.contains("text/plain")
            && Sync.XLSX.equals(fallbackTries.get(0)), "pdf-only offered still tries XLSX, CSV, plain: " + fallbackTries);
        List<String> csvFirstTries = Sync.answersTryTypes(new String[]{ "text/csv", "application/pdf" });
        ok("text/csv".equals(csvFirstTries.get(0)) && csvFirstTries.contains(Sync.XLSX), "advertised CSV tried first, XLSX fallback kept: " + csvFirstTries);
        ok(Sync.isPdfOnly(new String[]{ "application/pdf" }), "pdf-only detected");
        ok(!Sync.isPdfOnly(new String[]{ "application/pdf", Sync.XLSX }), "pdf+xlsx is not pdf-only");
        ok(!Sync.isPdfOnly(null) && !Sync.isPdfOnly(new String[0]), "empty is not pdf-only");
        String ee = Sync.exportError(new String[]{ "application/pdf" }, new java.io.FileNotFoundException("x"));
        ok(ee.contains("Drive offered: application/pdf") && ee.contains("Change answers sheet") && ee.contains("wellness-answers-doc"), "export error names offered types and points to the answers Doc: " + ee);
        ok(Sync.friendlyAnswersError(new IOException(ee)).equals(ee), "that message is shown as it is");
        String eeSecPdf = Sync.exportError(new String[]{ "application/pdf" }, new SecurityException("only pdf"), true);
        ok(!eeSecPdf.contains("refused permission") && eeSecPdf.contains("wellness-answers-doc"), "SecurityException on unoffered CSV/XLSX when PDF is readable gives pdf-only guidance: " + eeSecPdf);
        String eeSecDenied = Sync.exportError(new String[]{ "application/pdf" }, new SecurityException("revoked"), false);
        ok(eeSecDenied.contains("refused permission") && eeSecDenied.contains("pick the Google Doc wellness-answers-doc"), "true permission refusal keeps the permission message and points to the answers Doc (854): " + eeSecDenied);
        ok(eeSecDenied.equals("Google Drive refused permission to read the answers sheet. Drive offered: application/pdf. " + Sync.PICK_DOC), "854: the owner's phone message now names the Doc: " + eeSecDenied);
        ok(Sync.friendlyAnswersError(new SecurityException("revoked")).contains("wellness-answers-doc"), "854: a SecurityException reading answers names the Doc");
        String g = Sync.withGrant(eeSecDenied, new SecurityException("revoked"), false);
        ok(g.contains("application/pdf (permission gone). Tap Change answers sheet") && g.length() <= 300, "901: refused, permission gone: " + g);
        ok(Sync.withGrant(eeSecDenied, new SecurityException("x"), true).contains("(permission still there). Tap"), "901: refused by Drive itself");
        ok(Sync.withGrant(eeSecDenied, new SecurityException("x"), null).equals(eeSecDenied), "901: couldn't tell");
        ok(Sync.withGrant(ee, new java.io.FileNotFoundException("x"), false).equals(ee), "901: not a refusal");
        ok(Sync.exportError(null, new java.io.FileNotFoundException("gone")).contains("wellness-answers-doc"), "854: nothing offered still names the Doc");
        answersDoc();

        String stAns = Sync.statusJson(true, "wellness-sync.json", 10L, "", false, true, "wellness-answers", "Drive refused");
        ok(stAns.contains("\"answersConfigured\":true") && stAns.contains("\"answersName\":\"wellness-answers\"")
            && stAns.contains("\"answersError\":\"Drive refused\""), "answers status fields: " + stAns);

        ok(Sync.friendlyAnswersError(new SecurityException("denied")).contains("permission"), "answers security error");
        ok(Sync.friendlyAnswersError(new UnsupportedOperationException("no csv")).contains("CSV"), "answers unsupported error");
        ok(Sync.friendlyAnswersError(new FileNotFoundException("missing")).contains("answers sheet"), "answers not found error");
        ok(Sync.friendlyAnswersError(new IOException("virtual document not openable")).contains("export"), "answers virtual error");

        ok("text/plain".equals(Sync.mimeFor("faith-journal-2026-11-23.txt")), "txt -> text/plain");
        ok("application/json".equals(Sync.mimeFor("wellness-backup-2026-11-23.json")), "json backup");
        ok("application/json".equals(Sync.mimeFor(null)), "null name -> json");
        ok("text/plain".equals(Sync.mimeFor("JOURNAL.TXT")), "case-insensitive");
        System.out.println("SyncTest ok");
    }
}
