"""Tests for the Wellness PC link (pc/wellness_pc.py): pairing, the activity log, Claude jobs (with a stand-in
`claude` that answers like `claude -p --output-format json`), the summary, and the security checks.
Runs a real server on a free port with temporary folders.   python pc/test/test_pc.py"""
import datetime, hashlib, http.client, json, os, re, secrets, socket, ssl, stat, subprocess, sys, tempfile, threading, time

# his PC's time zone (the phone sends UTC times; the PC files them by its local date)
if hasattr(time, "tzset"):
    os.environ["TZ"] = "America/Halifax"
    time.tzset()
else:
    os.environ["TZ"] = "AST4ADT"
HERE = os.path.dirname(os.path.abspath(__file__))
TMP = tempfile.mkdtemp(prefix="wpc-")
os.environ["WELLNESS_STATE"] = os.path.join(TMP, "state")
os.environ["WELLNESS_PROGRESS"] = os.path.join(TMP, "progress")
s = socket.socket(); s.bind(("127.0.0.1", 0)); PORT = s.getsockname()[1]; s.close()
os.environ["WELLNESS_PORT"] = str(PORT)
os.environ["WELLNESS_DIST"] = os.path.join(TMP, "dist")
os.environ["LOUDBOOK_STATE"] = os.path.join(TMP, "lbstate")
os.environ["WELLNESS_KOKORO"] = os.path.join(TMP, "kokoro")
os.environ["WELLNESS_TAGALOG"] = os.path.join(TMP, "tgl")
s = socket.socket(); s.bind(("127.0.0.1", 0)); os.environ["LOUDBOOK_PORT"] = str(s.getsockname()[1]); s.close()

# a stand-in for Claude Code: echoes what it was asked in the shape of `claude -p --output-format json`
FAKE_PY = os.path.join(TMP, "claude.py" if os.name == "nt" else "claude")
FAKE = os.path.join(TMP, "claude.cmd") if os.name == "nt" else FAKE_PY
with open(FAKE_PY, "w", encoding="utf-8") as f:
    f.write("""#!/usr/bin/env python3
import json, os, sys
p = sys.stdin.read()
args = sys.argv[1:]
open(os.environ.get("WELLNESS_FAKE_ARGS", sys.argv[0] + '.args'), 'w', encoding='utf-8').write(json.dumps(args))
if os.environ.get("WELLNESS_CLAUDE_CALLS"):
    open(os.environ["WELLNESS_CLAUDE_CALLS"], "a", encoding="utf-8").write("1\\n")
if 'LIMIT-CLAUDE' in p:
    print(json.dumps({"type": "result", "subtype": "success", "is_error": True, "result": "You've reached your weekly usage limit (429 rate limit)"})); sys.exit(1)
if 'FAIL-PLEASE' in p:
    print(json.dumps({"type": "result", "subtype": "error_max_turns", "is_error": True, "result": ""})); sys.exit(1)
if 'REVOKED' in p:
    print(json.dumps({"type": "result", "subtype": "success", "is_error": True, "result": "Failed to authenticate. API Error: 401 OAuth access token has been revoked"})); sys.exit(1)
if 'CLAUDE-SESSION-LIMIT' in p:
    print(json.dumps({"type": "result", "subtype": "success", "is_error": True, "result": "You've hit your session limit · resets 12:40am (America/Halifax)"})); sys.exit(1)
if 'NOT-JSON' in p:
    print('Invalid API key'); sys.exit(1)
if 'Look at it with Read at:' in p:  # 899: a cook-chat message with a photo
    import re as _re
    m = _re.search(r'Read at:\\s*(\\S+)', p)
    exists = bool(m and os.path.exists(m.group(1)))
    ans = json.dumps({"reply": "chat-photo-exists=" + str(exists) + " path=" + (m.group(1) if m else "")})
elif 'writing his plan for the coming week' in p:
    ans = json.dumps({"headline": "plan " + ("SAW-CHECKIN" if "teething-note" in p else "") + (" SAW-NOTFIT" if "NOT FOR ME" in p else ""),
                      "parts": {"calm": {"focus": "f", "why": "w", "prefer": ["body"]}}, "check": "c"})
elif 'practical coach' in p:
    ans = json.dumps({"headline": "h", "points": [p[p.find('Activity'):p.find('Activity') + 60]], "next": "n"})
elif 'Grade a dad' in p:
    ans = 'Here you go:\\n```json\\n{"score": 7, "verdict": "Good start {really}.", "good": ["stayed calm"], "improve": ["name the feeling"], "better": "x", "why": "y", "practice": "z", "sources": []}\\n```'
elif 'ONE realistic' in p:
    ans = '{"title": "Teething at 3am", "skill": "Crying and comfort", "scenario": "S", "question": "Q"}'
elif 'Tagalog' in p and '7-day meal plan' not in p:  # the meal-plan prompt mentions Tagalog dish words too
    ans = 'Sure! {"ok": false, "corrected": "Kumain ka na ba?", "meaning": "Have you eaten?", "explain": "e", "tip": "t"} Hope that helps.'
elif 'Read and inspect the photo at:' in p:
    import re as _re
    m = _re.search(r'photo at:\\s*(\\S+)', p)
    exists = bool(m and os.path.exists(m.group(1)))
    ans = json.dumps({"summary": "photo-exists=" + str(exists), "items": [{"name": "milk", "qty": 0.5, "unit": "L", "status": "low", "cat": "dairy", "expiresInDays": 3, "amount": "half full"}]})
elif '7-day meal plan' in p:
    ans = json.dumps({"note": "Use expiring salmon first.", "days": [{"date": "2026-11-26", "breakfast": {"recipeId": "eggs-toast", "title": "Soft scrambled eggs, spinach & toast"}, "lunch": {"recipeId": "tuna-rice", "title": "10-minute tuna, avocado & cucumber rice bowl"}, "dinner": {"recipeId": "salmon-tray", "title": "20-minute baked salmon, spinach & potatoes"}}]})
elif 'wise-reasoning reflection partner' in p:
    ans = json.dumps({"blindSpots": ["Treating fatigue as bad intent"], "otherSide": "Everyone had a long day.", "reframe": "In a year, calm matters most.", "nextStep": "Pause and ask gently."})
elif 'single logged meal or snack' in p:
    ans = json.dumps({"kcal": 430, "pro": 15, "carb": 46, "fat": 21, "fib": 4, "iron": 2.1, "ca": 90, "vitc": 0, "k": 290, "breakdown": "2 slices white brioche + 2 tbsp peanut butter"})
else:
    ans = json.dumps({"headline": "h", "points": [p[p.find('Activity'):p.find('Activity') + 60]], "next": "n"})
print(json.dumps({"type": "result", "subtype": "success", "is_error": False, "result": ans}))
""")
if os.name == "nt":
    with open(FAKE, "w", encoding="utf-8") as f:
        f.write(f'@echo off\r\n"{sys.executable}" "{FAKE_PY}" %*\r\n')
else:
    os.chmod(FAKE, os.stat(FAKE).st_mode | stat.S_IEXEC)
os.environ["WELLNESS_FAKE_ARGS"] = FAKE + ".args"
os.environ["WELLNESS_CLAUDE_CALLS"] = FAKE + ".calls"
os.environ["WELLNESS_CLAUDE"] = FAKE

# a stand-in for Gemini CLI (`gemini -p ... --output-format json`)
FAKE_G_PY = os.path.join(TMP, "gemini.py" if os.name == "nt" else "gemini")
FAKE_G = os.path.join(TMP, "gemini.cmd") if os.name == "nt" else FAKE_G_PY
with open(FAKE_G_PY, "w", encoding="utf-8") as f:
    f.write("""#!/usr/bin/env python3
import json, os, sys
p = sys.stdin.read()
args = sys.argv[1:]
open(os.environ.get("WELLNESS_GEMINI_ARGS", sys.argv[0] + '.args'), 'w', encoding='utf-8').write(json.dumps(args))
if os.environ.get("WELLNESS_GEMINI_CALLS"):
    open(os.environ["WELLNESS_GEMINI_CALLS"], "a", encoding="utf-8").write("1\\n")
if 'LIMIT-GEMINI' in p:
    print(json.dumps({"error": {"type": "QuotaError", "message": "429 RESOURCE_EXHAUSTED: quota exceeded"}})); sys.exit(1)
if 'AUTH-GEMINI' in p:
    print(json.dumps({"error": {"message": "401 unauthenticated credentials"}})); sys.exit(1)
if 'Grade a dad' in p:
    ans = '```json\\n{"score": 8, "verdict": "Gemini graded.", "good": ["calm"], "improve": ["pause"], "better": "b", "why": "w", "practice": "p", "sources": []}\\n```'
else:
    ans = json.dumps({"headline": "from gemini", "points": ["backup ok"], "next": "keep going"})
print(json.dumps({"response": ans, "stats": {"totalTokens": 42}}))
""")
if os.name == "nt":
    with open(FAKE_G, "w", encoding="utf-8") as f:
        f.write(f'@echo off\r\n"{sys.executable}" "{FAKE_G_PY}" %*\r\n')
else:
    os.chmod(FAKE_G, os.stat(FAKE_G).st_mode | stat.S_IEXEC)
os.environ["WELLNESS_GEMINI_ARGS"] = FAKE_G + ".args"
os.environ["WELLNESS_GEMINI_CALLS"] = FAKE_G + ".calls"
os.environ["WELLNESS_GEMINI"] = os.path.join(TMP, "no-such-gemini")  # turned on explicitly in the backup tests below

sys.path.insert(0, os.path.join(HERE, ".."))
import wellness_pc as W  # noqa: E402

fails = 0
def check(name, cond, extra=""):
    global fails
    print(("ok   " if cond else "FAIL ") + name + ("" if cond else "  " + str(extra)))
    if not cond: fails += 1


# ---------------------------------------------------------------- pure parts
check("parse_answer: fenced json", W.parse_answer('x ```json\n{"a": 1}\n``` y') == {"a": 1})
check("parse_answer: words around, braces in strings", W.parse_answer('Sure {"a": "b}{", "c": {"d": 2}} ok') == {"a": "b}{", "c": {"d": 2}})
check("parse_answer: a stray brace first", W.parse_answer('{ oops } then {"a": 1}') == {"a": 1})
check("parse_answer: no json keeps the text", W.parse_answer("just words") == {"text": "just words"})
check("clean_event: good", W.clean_event({"id": "a", "at": "2026-11-19T10:00:00Z", "part": "calm", "kind": "session"}) is not None)
check("clean_event: unknown part", W.clean_event({"id": "a", "at": "2026-11-19T10:00:00Z", "part": "evil", "kind": "x"}) is None)
check("clean_event: bad date", W.clean_event({"id": "a", "at": "../../x", "part": "calm", "kind": "x"}) is None)
check("clean_event: long id", W.clean_event({"id": "a" * 500, "at": "2026-11-19", "part": "calm", "kind": "x"}) is None)
check("clean_event: huge data dropped", "data" not in W.clean_event({"id": "a", "at": "2026-11-19", "part": "calm", "kind": "x", "data": {"t": "y" * 10000}}))
check("private_ip", W.private_ip("192.168.1.5") and W.private_ip("10.0.0.1") and W.private_ip("100.101.1.1")
      and W.private_ip("::ffff:192.168.0.2") and not W.private_ip("8.8.8.8"))
check("pair codes: 12 letters from the alphabet", all(c in W.ALPHABET for c in W.new_code().replace("-", "")) and len(W.new_code()) == 14)
for t in W.TASKS:
    pr, tools = W.prompt_for(t, {"child": "Kid", "age": "11 months", "answer": "a", "summary": "S"})
    check("prompt " + t + " asks for JSON", "JSON" in pr and "ONE JSON object" in pr)
check("only grading and real-situation advice may search the web", W.prompt_for("coach-grade", {})[1] == "WebSearch,WebFetch"
      and W.prompt_for("coach-advice", {})[1] == "WebSearch,WebFetch" and W.prompt_for("advice", {})[1] == "" and W.prompt_for("coach-scenario", {})[1] == "")
for _t in ("coach-scenario", "coach-grade", "coach-advice"):
    _p = W.prompt_for(_t, {"can": "walks; gets down by herself", "age": "12 months old"})[0]
    check(_t + ": what she can do now is in the prompt", "walks; gets down by herself" in _p and "can and can't do yet" in _p, _p[:600])
    check(_t + ": nothing said, no can-do line", "can already do" not in W.prompt_for(_t, {"age": "12 months old"})[0])
_tn = [{"tip": "Pause one beat after a wobble", "notForMe": True, "reasons": ["I know this already"], "note": "She already does this"},
       {"tip": "Same bedtime song", "tried": "Didn\u2019t work"}, {"tip": "  "}, "x", {"tip": "No answer"}]
for _t in ("coach-scenario", "coach-grade", "coach-advice"):
    _p = W.prompt_for(_t, {"age": "12 months old", "tipNotes": _tn})[0]
    check(_t + ": his tip answers are in the prompt", "She already does this" in _p and "Same bedtime song" in _p
          and "Don't suggest again" in _p and "No answer" not in _p, _p[:900])
    check(_t + ": no tip answers, no tip line", "try this week\" tips" not in W.prompt_for(_t, {"age": "1", "tipNotes": "x"})[0])
_pp = W.prompt_for("coach-scenario", {"age": "12 months old", "practising": ["Falling asleep in the crib with you nearby", "", 5]})[0]
check("coach-scenario: what he is working on (teach list) is in the prompt", "Falling asleep in the crib with you nearby" in _pp and "Now and then set the moment" in _pp and "{{practising}}" not in _pp, _pp[:900])
check("coach-scenario: nothing marked doing, no line", "What he is working on" not in W.prompt_for("coach-scenario", {"age": "1"})[0])
check("tip notes keep the last 6", W.tip_notes({"tipNotes": [{"tip": "t%d" % i, "tried": "It worked"} for i in range(9)]}).count("It worked") == 6)
_cc = W.prompt_for("cook-chat", {"today": "2026-12-07", "people": [{"id": "me", "name": "You", "kind": "adult-m"}],
                                   "week": [{"date": "2026-12-07", "dinner": {"status": "out", "title": "party"}}],
                                   "messages": [{"who": "him", "text": "Mama cooks Friday"}]})
check("cook-chat: the planner's week and his message are in the prompt, no tools", "Mama cooks Friday" in _cc[0] and '"status": "out"' in _cc[0]
      and "ONE JSON object" in _cc[0] and _cc[1] == "", _cc[0][:400])
_long = W.prompt_values("cook-chat", {"messages": [{"who": "him", "text": "m%d " % i + "x" * 3000} for i in range(30)]})["plandata"]
check("cook-chat: a long chat keeps the newest messages under 30000 characters", len(_long) <= 30000 and "m29 " in _long and "m0 " not in _long, len(_long))
# 554: cook-plan prompt values carry prefs, currentPlan, weekBreakdown, chat, and message (capped at 24000, allowlisted)
_cp_inp = {
    "weekStart": "2026-12-07",
    "prefs": {"servings": "3+baby", "batch": True},
    "currentPlan": {"days": {"2026-12-07": {"dinner": "Tinola"}}},
    "weekBreakdown": {"gaps": ["iron", "dha"]},
    "chat": [{"who": "me", "text": "More salmon please"}],
    "message": "Adjust Tuesday for Mama's sinigang",
    "ignoredSecret": "should-not-appear",
}
_cp_vals = W.prompt_values("cook-plan", _cp_inp)
_cp_cd = json.loads(_cp_vals["cookdata"])
check("554 cook-plan: cookdata carries prefs, currentPlan, weekBreakdown, chat, and message",
      all(k in _cp_cd for k in ("prefs", "currentPlan", "weekBreakdown", "chat", "message"))
      and _cp_cd["prefs"] == _cp_inp["prefs"]
      and _cp_cd["currentPlan"] == _cp_inp["currentPlan"]
      and _cp_cd["weekBreakdown"] == _cp_inp["weekBreakdown"]
      and _cp_cd["chat"] == _cp_inp["chat"]
      and _cp_cd["message"] == _cp_inp["message"]
      and "ignoredSecret" not in _cp_cd, _cp_cd)
_cp_prompt, _cp_tools = W.prompt_for("cook-plan", _cp_inp)
check("554 cook-plan: prompt renders cookdata fields cleanly with no tools",
      all(s in _cp_prompt for s in ("3+baby", "Tinola", "More salmon please", "Adjust Tuesday for Mama's sinigang"))
      and "ignoredSecret" not in _cp_prompt and "{{cookdata}}" not in _cp_prompt and _cp_tools == "", _cp_prompt[:400])
_cp_big = W.prompt_values("cook-plan", {"message": "z" * 30000})["cookdata"]
check("554 cook-plan: cookdata capped at 24000 characters", len(_cp_big) <= 24000, len(_cp_big))
_ca = W.progress("cloud-answers.json")
with open(_ca, "w", encoding="utf-8") as _f:
    json.dump({"answers": {"rabc-1": {"task": "cook-chat", "answer": {"reply": "hi"}}, "../evil": {"task": "x"}, "big": {"x": "y" * 70000}, "n": 5}}, _f)
check("cloud answers left on the PC: only well-formed ones", W.cloud_answers() == {"rabc-1": {"task": "cook-chat", "answer": {"reply": "hi"}}}, W.cloud_answers())
os.remove(_ca)
check("cloud answers: no file, none", W.cloud_answers() == {})
check("tip notes are not sent to the other tasks", "try this week" not in W.prompt_for("advice", {"summary": "S", "tipNotes": _tn})[0])
check("real-situation prompt carries his words and the age", "car seat" in W.prompt_for("coach-advice", {"situation": "car seat", "age": "11 months old"})[0]
      and "11 months old" in W.prompt_for("coach-advice", {"situation": "car seat", "age": "11 months old"})[0])

for t in W.TASKS:
    _tpl = W.read_prompt(t)
    _names = set(re.findall(r"\{\{([a-z]+)\}\}", _tpl))
    check("prompts/" + t + ".md: every {{name}} has a value", _names <= set(W.prompt_values(t, {})), _names)
    check("prompts/" + t + ".md: nothing left unfilled", "{{" not in W.prompt_for(t, {})[0])
check("prompt files: what he typed that looks like {{rules}} stays as typed",
      '"{{rules}} and {{nope}}"' in W.prompt_for("coach-advice", {"situation": "{{rules}} and {{nope}}"})[0])
check("prompt files: rules come from prompts/rules.md", W.read_prompt("rules") in W.prompt_for("advice", {})[0])
try: W.fill("a {{nope}}", {}); check("fill: an unknown name is an error", False)
except ValueError: check("fill: an unknown name is an error", True)
_old = W.PROMPTS; W.PROMPTS = os.path.join(TMP, "no-prompts")
try: W.prompt_for("advice", {}); check("missing prompt file: a clear error", False)
except RuntimeError as e: check("missing prompt file: a clear error", "prompts/advice.md" in str(e), e)
W.PROMPTS = _old

# ---------------------------------------------------------------- the server
threading.Thread(target=W.serve, daemon=True).start()
for _ in range(100):
    try: socket.create_connection(("127.0.0.1", PORT), 0.2).close(); break
    except OSError: time.sleep(0.1)
ctx = ssl.create_default_context(); ctx.check_hostname = False; ctx.verify_mode = ssl.CERT_NONE


def req(method, p, body=None, token=None, raw=None):
    c = http.client.HTTPSConnection("127.0.0.1", PORT, context=ctx, timeout=20)
    h = {"Content-Type": "application/json"}
    if token: h["Authorization"] = "Bearer " + token
    data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
    c.request(method, p, body=data, headers=h)
    der = c.sock.getpeercert(binary_form=True) if c.sock else None
    r = c.getresponse(); t = r.read().decode()
    c.close()
    try: o = json.loads(t)
    except ValueError: o = {"raw": t}
    return r.status, o, der


st, o, der = req("GET", "/v1/hello")
check("hello without a key", st == 200 and o.get("app") == "wellness", o)
st, o, _ = req("GET", "/v1/health")
check("health needs a key", st == 401, st)
st, o, _ = req("POST", "/v1/activity", {"events": []}, token="nope")
check("activity needs a key", st == 401, st)

# pairing off -> refused
nc = secrets.token_bytes(16)
st, o, _ = req("POST", "/v1/pair/start", {"nc": W.b64(nc)})
check("pairing refused when not switched on", st == 403, o)

# switch pairing on like `pair` does, with a known code
code = "ABCD-EFGH-JKMN"
W.write_json("pairing.json", {"key": W.b64(W.pair_key(code)), "expires": time.time() + 600, "tries": 0})
st, o, der = req("POST", "/v1/pair/start", {"nc": W.b64(nc)})
fp = hashlib.sha256(der).digest()
check("pair start answers with the cert fingerprint", st == 200 and o.get("fp") == fp.hex(), o)
ns = W.unb64(o["ns"]); key = W.pair_key(code)
check("the PC proves the code", W.unb64(o["mac"]) == W.mac(key, b"server", nc, ns, fp))
# a wrong code counts a try
st, o2, _ = req("POST", "/v1/pair/finish", {"nc": W.b64(nc), "ns": o["ns"], "mac": W.b64(W.mac(W.pair_key("WRNG-WRNG-WRNG"), b"client", nc, ns, fp)), "name": "x"})
check("wrong code refused", st == 403 and W.read_json("pairing.json", {}).get("tries") == 1, (st, o2))
st, o, der = req("POST", "/v1/pair/start", {"nc": W.b64(nc)})
ns = W.unb64(o["ns"])
st, o, _ = req("POST", "/v1/pair/finish", {"nc": W.b64(nc), "ns": o["ns"], "mac": W.b64(W.mac(key, b"client", nc, ns, fp)), "name": "Pixel 10 Pro"})
token = o.get("token")
check("right code pairs and gives a key", st == 200 and token and len(W.unb64(token)) == 32, o)
check("the PC keeps only a hash", token not in json.dumps(W.read_json("devices.json", [])))
st, o, _ = req("POST", "/v1/pair/start", {"nc": W.b64(nc)})
check("a code works once", st == 403, st)

st, o, _ = req("GET", "/v1/health", token=token)
check("health with the key", st == 200 and o.get("claude") is True, o)

# ---------------------------------------------------------------- app updates from the PC
st, o, _ = req("GET", "/v1/app/version", token=token)
check("no build yet: says so", st == 404 and "no app build" in o.get("error", ""), (st, o))
os.makedirs(os.path.join(TMP, "dist"))
open(os.path.join(TMP, "dist", "Wellness.apk"), "wb").write(b"PK" + os.urandom(300000))
json.dump({"code": 30463800, "name": "0.1.x", "size": 300002}, open(os.path.join(TMP, "dist", "version.json"), "w"))
st, o, _ = req("GET", "/v1/app/version", token=token)
check("version of the PC's build", st == 200 and o == {"code": 30463800, "name": "0.1.x", "size": 300002}, o)
st, o, _ = req("GET", "/v1/app/version")
check("app version needs the key", st == 401, st)
c = http.client.HTTPSConnection("127.0.0.1", PORT, context=ctx, timeout=20)
c.request("GET", "/v1/app/apk", headers={"Authorization": "Bearer " + token}); r = c.getresponse(); body = r.read(); c.close()
check("the APK streams in full", r.status == 200 and body == open(os.path.join(TMP, "dist", "Wellness.apk"), "rb").read(), (r.status, len(body)))

# ---------------------------------------------------------------- voices
st, o, _ = req("GET", "/v1/voice/info", token=token)
check("voice info: nothing on this PC yet", st == 200 and o == {"kokoro": None, "tagalog": None, "pcVoice": False}, o)
os.makedirs(os.path.join(TMP, "kokoro")); os.makedirs(os.path.join(TMP, "tgl"))
open(os.path.join(TMP, "kokoro", "model.onnx"), "wb").write(os.urandom(3 * 1024 * 1024 + 7))
open(os.path.join(TMP, "kokoro", "voices.bin"), "wb").write(b"v" * 1000)
st, o, _ = req("GET", "/v1/voice/info", token=token)
check("voice info: Kokoro found, Tagalog not (a file missing)", o.get("kokoro") == {"files": [{"name": "model.onnx", "size": 3 * 1024 * 1024 + 7}, {"name": "voices.bin", "size": 1000}]} and o.get("tagalog") is None, o)
c = http.client.HTTPSConnection("127.0.0.1", PORT, context=ctx, timeout=20)
c.request("GET", "/v1/voice/get?pack=kokoro&f=model.onnx", headers={"Authorization": "Bearer " + token}); r = c.getresponse(); body = r.read(); c.close()
check("voice file streams in full", r.status == 200 and body == open(os.path.join(TMP, "kokoro", "model.onnx"), "rb").read(), (r.status, len(body)))
for bad in ["pack=kokoro&f=../../x", "pack=kokoro&f=tokens.txt", "pack=evil&f=model.onnx", "pack=tagalog&f=model.onnx"]:
    st, o, _ = req("GET", "/v1/voice/get?" + bad, token=token)
    check("voice get refuses " + bad, st == 404, st)
st, o, _ = req("GET", "/v1/voice/get?pack=kokoro&f=model.onnx")
check("voice files need the key", st == 401, st)
st, o, _ = req("POST", "/v1/speak", {"text": "Hello"}, token=token)
check("speak without Loudbook's PC voice: says so", st == 503 and "isn't set up" in o.get("error", ""), (st, o))

# a stand-in for Loudbook's PC voice: its own certificate and devices.json, answers /v1/speak with PCM
import http.server as HS
os.makedirs(os.path.join(TMP, "lbstate"))
saved_state = W.STATE
W.STATE = os.path.join(TMP, "lbstate"); lb_cert, lb_key = W.ensure_cert(); W.STATE = saved_state
json.dump([{"name": "Pixel", "hash": "abc"}], open(os.path.join(TMP, "lbstate", "devices.json"), "w"))
lb_seen = []
class LB(HS.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_POST(self):
        n = int(self.headers["Content-Length"]); body = json.loads(self.rfile.read(n))
        tok = self.headers.get("Authorization", "")[7:]
        hashes = [d["hash"] for d in json.load(open(os.path.join(TMP, "lbstate", "devices.json")))]
        if hashlib.sha256(W.unb64(tok)).hexdigest() not in hashes:
            self.send_response(401); self.send_header("Content-Length", "2"); self.end_headers(); self.wfile.write(b"{}"); return
        lb_seen.append(body)
        pcm = b"\x01\x00" * 2400
        self.send_response(200); self.send_header("Content-Type", "audio/L16"); self.send_header("X-Sample-Rate", "24000")
        self.send_header("X-Engine", "natural"); self.send_header("X-Made-At", "1.000"); self.send_header("Content-Length", str(len(pcm)))
        self.end_headers(); self.wfile.write(pcm)
lb = HS.ThreadingHTTPServer(("127.0.0.1", int(os.environ["LOUDBOOK_PORT"])), LB)
lctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER); lctx.load_cert_chain(lb_cert, lb_key)
lb.socket = lctx.wrap_socket(lb.socket, server_side=True)
threading.Thread(target=lb.serve_forever, daemon=True).start()
c = http.client.HTTPSConnection("127.0.0.1", PORT, context=ctx, timeout=20)
c.request("POST", "/v1/speak", body=json.dumps({"text": "Be still and know", "sid": 6, "speed": 0.9}), headers={"Authorization": "Bearer " + token, "Content-Type": "application/json"})
r = c.getresponse(); body = r.read(); c.close()
check("speak goes through Loudbook's PC voice", r.status == 200 and len(body) == 4800 and r.getheader("X-Sample-Rate") == "24000" and r.getheader("X-Engine") == "natural", (r.status, len(body)))
check("asked for the natural voice, Nicole, at his speed", lb_seen and lb_seen[-1] == {"text": "Be still and know", "sid": 6, "speed": 0.9, "engine": "natural"}, lb_seen)
devs = json.load(open(os.path.join(TMP, "lbstate", "devices.json")))
check("this server became one of Loudbook's devices (hash only), the phone's kept", len(devs) == 2 and devs[0]["hash"] == "abc" and W.read_json("loudbook.json", {}).get("token") not in json.dumps(devs), devs)
c = http.client.HTTPSConnection("127.0.0.1", PORT, context=ctx, timeout=20)
c.request("POST", "/v1/speak", body=json.dumps({"text": "again"}), headers={"Authorization": "Bearer " + token, "Content-Type": "application/json"}); r = c.getresponse(); r.read(); c.close()
check("its key is reused, not added again", r.status == 200 and len(json.load(open(os.path.join(TMP, "lbstate", "devices.json")))) == 2, r.status)
# a different machine answering on Loudbook's port (other certificate) is refused
W.STATE = os.path.join(TMP, "other"); other_cert, _ = W.ensure_cert(); W.STATE = saved_state
import shutil as _sh
_sh.copy(other_cert, os.path.join(TMP, "lbstate", "cert.pem"))
st, o, _ = req("POST", "/v1/speak", {"text": "x"}, token=token)
check("speak refuses a stand-in with another certificate", st == 503 and "not Loudbook" in o.get("error", ""), (st, o))
lb.shutdown()
for bad in [{"text": ""}, {"text": "x" * 3000}, {"text": "x", "sid": "a"}]:
    st, o, _ = req("POST", "/v1/speak", bad, token=token)
    check("speak refuses " + json.dumps(bad)[:30], st == 400, st)

# ---------------------------------------------------------------- activity
today = datetime.date.today().isoformat()
yday = (datetime.date.today() - datetime.timedelta(days=1)).isoformat()
ev = [
    {"id": "calm/1", "at": today + "T08:00:00-04:00", "part": "calm", "kind": "session", "text": "Slow breathing", "data": {"mins": 5, "before": 4, "after": 2}},
    {"id": "wo/1", "at": today + "T09:00:00-04:00", "part": "workout", "kind": "set", "data": {"ex": "Push-ups", "n": 1, "val": 18, "w": None}},
    {"id": "wo/2", "at": today + "T09:02:00-04:00", "part": "workout", "kind": "set", "data": {"ex": "Push-ups", "n": 2, "val": 17}},
    {"id": "tl/1", "at": yday + "T20:00:00-04:00", "part": "tagalog", "kind": "review", "data": {"tl": "salamat", "right": False}},
    {"id": "tl/2", "at": yday + "T20:01:00-04:00", "part": "tagalog", "kind": "answer", "data": {"prompt": "Thank you", "ok": True}},
    {"id": "todo/1", "at": today + "T10:00:00-04:00", "part": "todo", "kind": "done", "text": "call Mom"},
    {"id": "bad", "at": "nope", "part": "calm", "kind": "x"},
]
week = {"lessonsDone": ["2026-11-18/1"], "weakWords": [{"tl": "salamat"}]}
st, o, _ = req("POST", "/v1/activity", {"events": ev, "tagalogWeek": week}, token=token)
check("activity saved (bad one skipped)", st == 200 and o == {"saved": 6, "got": 7}, o)
st, o, _ = req("POST", "/v1/activity", {"events": ev[:3] + [{"id": "calm/2", "at": today + "T21:00:00-04:00", "part": "calm", "kind": "session", "data": {"mins": 3}}]}, token=token)
check("sending again saves only what's new", o.get("saved") == 1, o)
lines = open(os.path.join(TMP, "progress", "activity", today + ".jsonl"), encoding="utf-8").read().splitlines()
check("one line per event in the day's file", len(lines) == 5 and all(json.loads(x)["id"] for x in lines), lines)
check("yesterday's events in yesterday's file", len(W.read_day(yday)) == 2)
check("the Tagalog week file is written", any(n.startswith("tagalog-week-") for n in os.listdir(os.path.join(TMP, "progress"))))
# a line cut short by a crash doesn't break anything
with open(os.path.join(TMP, "progress", "activity", today + ".jsonl"), "a", encoding="utf-8") as f: f.write('{"id": "half')
st, o, _ = req("POST", "/v1/activity", {"events": ev[:1]}, token=token)
check("a broken line is skipped, no duplicates", st == 200 and o.get("saved") == 0, o)
# a journal entry sent first without its words, then again with them (the phone gives it a new id ending /t):
# the day keeps both lines, the summary counts it once
req("POST", "/v1/activity", {"events": [{"id": "faith/j/x1", "at": today + "T08:00:00-04:00", "part": "faith", "kind": "awe", "data": {"chars": 5}}]}, token=token)
req("POST", "/v1/activity", {"events": [{"id": "faith/j/x1/t", "at": today + "T08:00:00-04:00", "part": "faith", "kind": "awe", "text": "Wow.", "data": {"chars": 5}}]}, token=token)
fa = [e for e in W.recent_events(7) if e["part"] == "faith"]
check("an event saved after a half-written line is kept", any(e["id"] == "faith/j/x1" for e in W.read_day(today)))
check("journal sent again with words counts once (the one with words)", len(fa) == 1 and fa[0].get("text") == "Wow.", fa)
check("summary: faith awe once", "- faith: 1 awe" in W.summarize(7), W.summarize(7))
summ = W.summarize(7)
check("summary: calm stress", "stress 4.0 -> 2.0" in summ, summ)
fbx = lambda i, h, about, helped: {"id": "fb/calm/after/" + i, "at": today + "T%02d:00:00-04:00" % h, "part": "calm", "kind": "feedback", "data": {"about": about, "a": {"helped": helped} if helped else {"block": ["Nothing"]}}}
req("POST", "/v1/activity", {"events": [fbx("a", 1, "ground@1", "A bit"), fbx("b", 2, "ground@2", "Not really"), fbx("c", 3, "sigh@3", "Not really"),
                                        fbx("d", 4, "ground@4", None), fbx("e", 5, "ground@5", "Not really")]}, token=token)
cline = [l for l in W.summarize(7).splitlines() if l.startswith("- calm:")][0]
check("summary: calm helped per practice and a 'Not really' run", "helped (his answers): ground 1 of 3, sigh 0 of 1" in cline and "the last 3 said \"Not really\" in a row" in cline, cline)
# meditation-path sits (attention 1-3, what got in the way) and what Calm is for (the last aim sent wins; not an active day)
sit = lambda i, h, pid, f, hind: {"id": "calm/" + today + "T%02d:00:00-04:00/" % h + pid + "/e" + str(i), "at": today + "T%02d:00:00-04:00" % h, "part": "calm", "kind": "session",
                                   "data": {"practice": pid, "mins": 20, "before": None, "after": None, "focus": f, "hind": hind}}
req("POST", "/v1/activity", {"events": [sit(1, 6, "count", 3, ["Nothing much"]), sit(2, 7, "count", 1, ["Sleepy"]), sit(3, 9, "follow", 3, ["Sleepy", "Restless"]),
    {"id": "calm/aim/" + (datetime.date.today() - datetime.timedelta(days=1)).isoformat() + "/calm/", "at": (datetime.date.today() - datetime.timedelta(days=1)).isoformat() + "T12:00:00-04:00", "part": "calm", "kind": "target", "data": {"aim": "calm", "stage": None}},
    {"id": "calm/aim/" + today + "/train/follow", "at": today + "T12:00:00-04:00", "part": "calm", "kind": "target", "data": {"aim": "train", "stage": "follow"}}]}, token=token)
cline = [l for l in W.summarize(7).splitlines() if l.startswith("- calm:")][0]
check("summary: meditation-path sits per stage, attention, obstacles", "meditation-path sits: count 2, follow 1" in cline
      and "attention mostly steady in 2 of 3 rated sits (1 mostly lost in thought)" in cline and "got in the way: Sleepy 2, Restless 1" in cline, cline)
check("summary: the newest sit in the app's words", "last sit: follow 20 min, mostly steady, in the way: Sleepy, Restless" in cline, cline)
check("summary: no time-of-day line with all sits in the morning", "steadiest sits" not in cline, cline)
req("POST", "/v1/activity", {"events": [sit(4, 23, "follow", 1, ["Sleepy"]), sit(5, 22, "follow", 1, [])]}, token=token)
cline2 = [l for l in W.summarize(7).splitlines() if l.startswith("- calm:")][0]
check("summary: the time of day his sits go best", "steadiest sits in the morning (2 of 3 mostly steady; late at night 0 of 2)" in cline2, cline2)
check("sit_times: like CalmCore.pathWhen", W.sit_times([(6, 3), (7, 3), (9, 2), (23, 1), (0, 1)]).startswith("steadiest sits in the morning")
      and W.sit_times([(6, 3), (7, 1), (23, 3), (22, 1)]) == "" and W.sit_times([(6, 3), (7, 3), (8, 3), (9, 3)]) == "" and W.sit_times([(None, 3)]) == "")
check("summary: Calm aim (the newest wins)", "he uses Calm to train the mind (the meditation path, now at stage follow)" in cline, cline)
w4 = {"id": "calm/" + today + "T23:30:00-04:00/follow/e9", "at": today + "T23:30:00-04:00", "part": "calm", "kind": "session", "data": {"practice": "follow", "mins": 20, "before": None, "after": None, "focus": 2, "hind": ["Interrupted"], "note": "she woke at minute 12, came back after"}}
req("POST", "/v1/activity", {"events": [w4]}, token=token)
cline4 = [l for l in W.summarize(7).splitlines() if l.startswith("- calm:")][0]
check("summary: the last sit's own words", 'in the way: Interrupted, in his words: "she woke at minute 12, came back after"' in cline4, cline4)
check("prompts: the weekly plan knows the sit options and the time-of-day note", all(x in open(os.path.join(os.path.dirname(os.path.abspath(W.__file__)), "prompts", "weekly-plan.md"), encoding="utf-8").read()
      for x in ("Quiet sit", "soft bell every 5 or 10 min", "steadiest sits")))
check("prompts: the weekly plan follows his meditation path", "put his current stage's id in calm.prefer" in open(os.path.join(os.path.dirname(os.path.abspath(W.__file__)), "prompts", "weekly-plan.md"), encoding="utf-8").read())
check("summary: workout sets", "Push-ups: 18, 17" in summ, summ)
check("summary: tagalog misses", "1/2 right" in summ and "salamat" in summ, summ)
check("summary: todo", "call Mom" in summ, summ)
check("summary: nothing for a part with no events", "- coach: nothing" in summ, summ)
req("POST", "/v1/activity", {"events": [{"id": "tl/3", "at": today + "T07:00:00-04:00", "part": "tagalog", "kind": "review", "data": {"tl": "opo", "right": True, "dir": "say"}}]}, token=token)
summ = W.summarize(7)
check("summary: Tagalog said (English first) counted apart", "2/3 right" in summ and "said in Tagalog 1/1" in summ, summ)
# 601: missed words: the most-missed first (with a count), then the newest; at most 12
_ev601 = [{"id": f"tl/m{i}", "at": today + f"T06:{i:02d}:00-04:00", "part": "tagalog", "kind": "review", "data": {"tl": w, "right": False}}
          for i, w in enumerate(["aso", "bata", "zebra", "zebra", "zebra", "pusa", "bata"] + [f"w{j:02d}" for j in range(12)])]
req("POST", "/v1/activity", {"events": _ev601}, token=token)
_m601 = [l for l in W.summarize(7).splitlines() if l.startswith("- tagalog:")][0].split("missed: ")[1]
check("601: most-missed first, newest next, 12 at most", _m601.startswith("zebra (3x), bata (2x), w11, w10") and _m601.count(",") == 11 and "aso" not in _m601, _m601)
check("575: no Easy line when nothing was marked Easy", "marked Easy" not in summ, summ)
req("POST", "/v1/activity", {"events": [{"id": f"tl/e{i}", "at": today + f"T07:1{i}:00-04:00", "part": "tagalog", "kind": "review", "data": {"tl": f"w{i}", "right": True, "easy": True}} for i in range(3)]}, token=token)
summ = W.summarize(7)
check("575: Easy reviews counted (3 of 4 right ones), most -> harder", "reviews marked Easy (known cold): 3 of 4 right (most: make new lessons harder)" in summ, summ)
# a workout set fixed on the phone (id + /e<ms>, newest wins) and one removed (id + /x)
b1, b2 = "workout/s1/" + today + "T08:00:00Z/0", "workout/s1/" + today + "T08:05:00Z/1"
req("POST", "/v1/activity", {"events": [
    {"id": b1, "at": today + "T08:00:00-04:00", "part": "workout", "kind": "set", "data": {"ex": "Squat", "n": 1, "val": 71}},
    {"id": b2, "at": today + "T08:05:00-04:00", "part": "workout", "kind": "set", "data": {"ex": "Row", "n": 1, "val": 9}}]}, token=token)
req("POST", "/v1/activity", {"events": [
    {"id": b1 + "/e100", "at": today + "T08:00:00-04:00", "part": "workout", "kind": "set", "data": {"ex": "Squat", "n": 1, "val": 18}},
    {"id": b1 + "/e200", "at": today + "T08:00:00-04:00", "part": "workout", "kind": "set", "data": {"ex": "Squat", "n": 1, "val": 17}},
    {"id": b2 + "/x", "at": today + "T08:05:00-04:00", "part": "workout", "kind": "set-removed"}]}, token=token)
wo = [e for e in W.recent_events(7) if e["part"] == "workout" and e["id"].startswith("workout/s1/")]
check("fixed set: only the newest value; removed set: gone", [(e["data"] or {}).get("val") for e in wo] == [17], wo)
# a workout finished, "Carry on", finished again: both ends arrive; only the newest counts (and the old-style id too)
req("POST", "/v1/activity", {"events": [
    {"id": "workout/end/s9", "at": today + "T09:30:00-04:00", "part": "workout", "kind": "workout-done", "data": {"sets": 8, "mins": 30}},
    {"id": "workout/end/s9/e100", "at": today + "T09:30:00-04:00", "part": "workout", "kind": "workout-done", "data": {"sets": 8, "mins": 30}},
    {"id": "workout/end/s9/e200", "at": today + "T10:10:00-04:00", "part": "workout", "kind": "workout-done", "data": {"sets": 12, "mins": 70}},
    {"id": "todo/done/t1/e100", "at": today + "T10:00:00-04:00", "part": "todo", "kind": "done", "text": "x"},
    {"id": "todo/done/t1/e300", "at": today + "T10:20:00-04:00", "part": "todo", "kind": "done", "text": "x"}]}, token=token)
ends = [e for e in W.recent_events(7) if e["id"].startswith("workout/end/s9")]
check("finished again: only the newest end counts", [e["data"]["sets"] for e in ends] == [12], ends)
# rest days he logged with a reason: in the summary as "not missed"; one undone (/x) is dropped
r1, r2 = "workout/rest/" + today + "/" + today + "T20:00:00.000Z", "workout/rest/" + today + "/" + today + "T19:00:00.000Z"
req("POST", "/v1/activity", {"events": [
    {"id": r2, "at": today + "T12:00:00-04:00", "part": "workout", "kind": "rest-day", "text": "Tired", "data": {"date": today, "why": "Tired"}},
    {"id": r2 + "/x", "at": today + "T12:00:00-04:00", "part": "workout", "kind": "rest-removed"},
    {"id": r1, "at": today + "T12:00:00-04:00", "part": "workout", "kind": "rest-day", "text": "Busy day", "data": {"date": today, "why": "Busy day"}}]}, token=token)
rests = [e for e in W.recent_events(7) if e["id"].startswith("workout/rest/")]
check("rest day: the undone one and its /x are dropped", [e["data"]["why"] for e in rests] == ["Busy day"], rests)
summ = W.summarize(7)
check("summary: rest days named as not missed", "rest days he logged on purpose (not missed workouts): " + today + " Busy day" in summ and "Tired" not in summ, summ)
# 904: fewer reps of a harder version are labelled, so the plan doesn't read them as getting weaker
req("POST", "/v1/activity", {"events": [
    {"id": f"workout/s904/{i}", "at": today + f"T20:1{i}:00-04:00", "part": "workout", "kind": "set", "data": dict({"ex": "Pushups", "n": i, "val": v}, **({"mod": m} if m else {}))}
    for i, (v, m) in enumerate([(20, ""), (19, ""), (6, "diamond"), (5, "diamond")])]}, token=token)
summ904 = W.summarize(7)
check("904 summary: each run of a version is labelled", "Pushups: 20, 19 [standard], 6, 5 [diamond]" in summ904, summ904)
# 894: a 15-minute workout (the app's one-round version) is named as a full workout he chose
check("894 summary: no 15-minute line without one", "15-minute versions" not in summ, summ)
req("POST", "/v1/activity", {"events": [
    {"id": "workout/end/q894/e500", "at": today + "T20:45:00-04:00", "part": "workout", "kind": "workout-done", "text": "Day B", "data": {"day": "B", "sets": 6, "mins": 15, "quick": True}}]}, token=token)
summ = W.summarize(7)
check("894 summary: a 15-minute version is named, counted as a full workout", "15-minute versions he chose (one round of each superset, counted as full workouts, not weak ones): " + today in summ, summ)
req("POST", "/v1/activity", {"events": [
    {"id": "workout/target/" + today + "/3", "at": today + "T12:00:00-04:00", "part": "workout", "kind": "target", "data": {"perWeek": 3}},
    {"id": "workout/target/" + today + "/2", "at": today + "T12:00:00-04:00", "part": "workout", "kind": "target", "data": {"perWeek": 2}}]}, token=token)
summ = W.summarize(7)
wline = [l for l in summ.splitlines() if l.startswith("- workout:")][0]
check("summary: the last weekly target sent is named; it isn't a workout kind", "he aims for 2 workouts a week (his setting)" in wline and "target" not in wline, summ)
# 778: a set typed in kg is stored as lb to 0.001 (5 kg -> 11.023 lb); the summary shows it to 0.1 lb
req("POST", "/v1/activity", {"events": [
    {"id": "workout/kg1/" + today + "T13:00:00.000Z/0", "at": today + "T13:00:00-04:00", "part": "workout", "kind": "set", "data": {"day": "A", "ex": "Hammer Curls", "n": 1, "val": 12, "w": 11.023}}]}, token=token)
wline = [l for l in W.summarize(7).splitlines() if l.startswith("- workout:")][0]
check("summary: kg-entered weights shown to 0.1 lb", "Hammer Curls: 12@11lb" in wline and "11.023" not in wline, wline)
check("prompts: plan around his weekly target", all("workouts a week" in open(os.path.join(os.path.dirname(os.path.abspath(W.__file__)), "prompts", f), encoding="utf-8").read() for f in ("weekly-plan.md", "advice.md")))
check("prompts: the weekly plan uses his Calm 'helped' answers", "never put one at 0 of 2 or more in calm.prefer" in open(os.path.join(os.path.dirname(os.path.abspath(W.__file__)), "prompts", "weekly-plan.md"), encoding="utf-8").read())
check("prompts: rest days are never 'inconsistent'", all("never call him inconsistent" in open(os.path.join(os.path.dirname(os.path.abspath(W.__file__)), "prompts", f), encoding="utf-8").read() for f in ("weekly-plan.md", "advice.md")))
req("POST", "/v1/activity", {"events": [
    {"id": "workout/sore/" + today + "/e100", "at": today + "T12:00:00-04:00", "part": "workout", "kind": "sore", "data": {"date": today, "level": "A bit"}},
    {"id": "workout/sore/" + today + "/e200", "at": today + "T12:00:00-04:00", "part": "workout", "kind": "sore", "data": {"date": today, "level": "Very"}}]}, token=token)
summ = W.summarize(7)
check("summary: soreness before a workout, newest answer only", "sore before a workout: " + today + " Very" in summ and today + " A bit" not in summ, summ)
req("POST", "/v1/activity", {"events": [
    {"id": "fb/calm/after/empty@x", "at": today + "T13:00:00-04:00", "part": "calm", "kind": "feedback", "data": {"about": "slow@emptycheck", "a": {}}}]}, token=token)
check("summary: an un-tapped (empty) quick answer isn't listed", "slow@emptycheck" not in W.summarize(7), W.summarize(7))
req("POST", "/v1/activity", {"events": [
    {"id": "calm/" + today + "T12:00:00.000Z/body", "at": today + "T12:00:00.000Z", "part": "calm", "kind": "session", "data": {"practice": "body", "mins": 8, "before": 4, "after": None}},
    {"id": "calm/" + today + "T12:00:00.000Z/body/e500", "at": today + "T12:00:00.000Z", "part": "calm", "kind": "session", "data": {"practice": "body", "mins": 8, "before": 4, "after": 2}}]}, token=token)
cs = [e for e in W.recent_events(7) if e["id"].startswith("calm/" + today + "T12:00:00.000Z/body")]
check("a calm session rated after it was sent: counted once, with the rating", [e["data"]["after"] for e in cs] == [2], cs)
check("a to-do ticked again: counted once", len([e for e in W.recent_events(7) if e["id"].startswith("todo/done/t1")]) == 1)
# the phone sends UTC ("Z"): 22:30 in Halifax is already tomorrow in UTC, but it's today's activity
late = (datetime.datetime.combine(datetime.date.today(), datetime.time(22, 30)).astimezone().astimezone(datetime.timezone.utc)).strftime("%Y-%m-%dT%H:%M:%S.000Z")
check("(test set-up: the UTC date is tomorrow's)", late[:10] != today, late)
req("POST", "/v1/activity", {"events": [{"id": "calm/late", "at": late, "part": "calm", "kind": "session", "data": {"mins": 7}}]}, token=token)
check("an evening event (UTC time) is filed under the local day", any(e["id"] == "calm/late" for e in W.read_day(today)), late)
check("... and counted in today's summary", any(e["id"] == "calm/late" for e in W.recent_events(1)))
# a file written by an older version (filed under the UTC date): counted once, for its local day; not saved again
W.append_lines(W.day_file(late[:10]), [{"id": "calm/old", "at": late, "part": "calm", "kind": "session", "data": {"mins": 2}}])
st, o, _ = req("POST", "/v1/activity", {"events": [{"id": "calm/old", "at": late, "part": "calm", "kind": "session", "data": {"mins": 2}}]}, token=token)
check("an event already in the older (UTC-day) file is not saved twice", o.get("saved") == 0, o)
check("... and counts for its local day once", [e["id"] for e in W.recent_events(1)].count("calm/old") == 1)
check("... not for tomorrow", not any(e["id"] == "calm/old" for e in W.recent_events(1, datetime.date.today() + datetime.timedelta(days=1))))
# east of UTC the old files held early-morning events under the day before: also found there (and counted once)
early = datetime.datetime.combine(datetime.date.today(), datetime.time(6, 0)).astimezone().strftime("%Y-%m-%dT%H:%M:%S%z")
yday = (datetime.date.today() - datetime.timedelta(days=1)).isoformat()
W.append_lines(W.day_file(yday), [{"id": "calm/east", "at": early, "part": "calm", "kind": "session", "data": {"mins": 3}}])
st, o, _ = req("POST", "/v1/activity", {"events": [{"id": "calm/east", "at": early, "part": "calm", "kind": "session", "data": {"mins": 3}}]}, token=token)
check("an event already in the day-before file (east-of-UTC old version) is not saved twice", o.get("saved") == 0, o)
check("... and counts once for today", [e["id"] for e in W.recent_events(1)].count("calm/east") == 1)
st, o, _ = req("POST", "/v1/summary", {"days": 3}, token=token)
check("summary over the link", st == 200 and "Activity" in o.get("summary", ""), o)
# (the server answers 400 without reading the body, so the sender may see the connection close first: both are a refusal)
try: st, o, _ = req("POST", "/v1/activity", raw=b"x" * (W.MAX_BODY + 10), token=token)
except (ssl.SSLError, ConnectionError): st = 400
check("too big refused", st == 400, st)
st, o, _ = req("GET", "/v1/health", token=token)
check("still fine after a refused big request", st == 200, st)
st, o, _ = req("POST", "/v1/activity", raw=b"[1,2]", token=token)
check("not an object refused", st == 400, st)


# ---------------------------------------------------------------- Claude jobs
def ask(task, inp):
    st, o, _ = req("POST", "/v1/ask", {"task": task, "input": inp}, token=token)
    if st != 200: return st, o
    for _ in range(100):
        st, r, _ = req("GET", "/v1/job?id=" + o["job"], token=token)
        if r.get("state") != "running": return st, r
        time.sleep(0.1)
    return 0, {"state": "timeout"}


st, r = ask("coach-scenario", {"child": "Kid", "age": "11 months", "recent": [{"skill": "Sleep", "score": 6}]})
check("scenario", r.get("state") == "done" and r["answer"].get("title") == "Teething at 3am", r)
st, r = ask("coach-grade", {"child": "Kid", "age": "11 months", "scenario": "S", "question": "Q", "answer": "I pick her up"})
check("grading (fenced JSON with a brace in a string)", r.get("state") == "done" and r["answer"].get("score") == 7 and r["answer"]["verdict"] == "Good start {really}.", r)
args = json.load(open(FAKE + ".args"))
check("grading may use web search, nothing else", args[args.index("--tools") + 1] == "WebSearch,WebFetch" and args[args.index("--allowedTools") + 1] == "WebSearch,WebFetch" and "-p" in args, args)
hist = open(os.path.join(TMP, "progress", "coach", "history.jsonl"), encoding="utf-8").read().splitlines()
check("coach history kept on the PC", len(hist) == 2 and json.loads(hist[1])["answer"]["score"] == 7, hist)
st, r = ask("tagalog-check", {"task": "Ask: have you eaten?", "expected": "Kumain ka na ba?", "answer": "kain ka ba"})
check("tagalog check", r.get("state") == "done" and r["answer"].get("corrected") == "Kumain ka na ba?", r)
args = json.load(open(FAKE + ".args"))
check("tagalog check can't use tools", args[args.index("--tools") + 1] == "" and "--allowedTools" not in args, args)
st, r = ask("advice", {"question": ""})
check("advice gets the activity summary", r.get("state") == "done" and "Activity" in (r["answer"].get("points") or [""])[0], r)
st, r = ask("advice", {"question": "FAIL-PLEASE"})
check("a Claude error reaches the phone", r.get("state") == "error" and "error_max_turns" in r.get("error", ""), r)
st, r = ask("advice", {"question": "NOT-JSON"})
check("a broken Claude reply says what it said", r.get("state") == "error" and "Invalid API key" in r.get("error", ""), r)
st, r = ask("advice", {"question": "REVOKED"})
check("a revoked Claude login says how to sign in again", r.get("state") == "error" and "Sign in to Claude Code.bat" in r.get("error", ""), r)
check("explain_error: usage limit", "usage limit" in W.explain_error("API Error: 429 rate limit"))
st, r = ask("rm -rf", {})
check("unknown task refused", st == 400, (st, r))
st, r, _ = req("GET", "/v1/job?id=nope", token=token)
check("unknown job", st == 404, st)
# About you: check-ins and quick answers reach the summary and the weekly plan; a changed answer replaces the old one
evs = [{"id": "checkin/2026-11-19/e1", "at": "2026-11-19T12:00:00Z", "part": "checkin", "kind": "checkin", "data": {"sleep": "4–5 h", "wakes": "3+"}},
       {"id": "checkin/2026-11-19/e2", "at": "2026-11-19T12:00:00Z", "part": "checkin", "kind": "checkin", "data": {"sleep": "5–6 h", "wakes": "2"}, "text": "teething-note"},
       {"id": "fb/calm/after/body@x/e5", "at": "2026-11-19T13:00:00Z", "part": "calm", "kind": "feedback", "data": {"about": "body@x", "a": {"helped": "A bit"}}},
       {"id": "fb/calm/after/body@x/e9", "at": "2026-11-19T13:00:00Z", "part": "calm", "kind": "feedback", "data": {"about": "body@x", "a": {"helped": "A lot"}}},
       {"id": "fb/faith/after/day:10@y/e3", "at": "2026-11-19T13:30:00Z", "part": "faith", "kind": "feedback", "data": {"about": "day:10@y", "a": {}}, "text": "the rest verse stayed with me"},
       {"id": "fb/workout/notfit/coach:A/7", "at": "2026-11-19T14:00:00Z", "part": "workout", "kind": "not-for-me", "data": {"about": "coach:A", "a": {"reasons": ["Too generic"]}}, "text": "shown words | my note"}]
st, o, _ = req("POST", "/v1/activity", {"events": evs}, token=token)
check("check-in and answers accepted", st == 200, (st, o))
sm = W.summarize(14, datetime.date(2026, 11, 20))
check("summary has the newest check-in only", "sleep 5–6 h" in sm and "sleep 4–5 h" not in sm and "teething-note" in sm, sm)
# multi-day sick check-in: stillUnwell surfaces in plain words (even without a repeated note) and newest edit wins
req("POST", "/v1/activity", {"events": [
    {"id": "checkin/2026-11-20/e1", "at": "2026-11-20T12:00:00Z", "part": "checkin", "kind": "checkin", "data": {"stillUnwell": "Yes"}},
    {"id": "checkin/2026-11-21/e1", "at": "2026-11-21T12:00:00Z", "part": "checkin", "kind": "checkin", "data": {"sleep": "7 h+", "stillUnwell": "Yes"}},
    {"id": "checkin/2026-11-21/e2", "at": "2026-11-21T12:00:00Z", "part": "checkin", "kind": "checkin", "data": {"sleep": "7 h+", "stillUnwell": "Better now"}}]}, token=token)
sm_sick = W.summarize(14, datetime.date(2026, 11, 21))
req("POST", "/v1/activity", {"events": [
    {"id": "checkin/2026-11-17/e1", "at": "2026-11-17T12:00:00Z", "part": "checkin", "kind": "checkin", "data": {"sickDay": 3, "stillUnwell": "Yes"}}]}, token=token)
sm_day = W.summarize(14, datetime.date(2026, 11, 21))
check("summary: the app's sick-day count in plain words", "2026-11-17 sick day 3, still unwell: Yes" in sm_day and "sickDay" not in sm_day, sm_day)
check("summary: multi-day stillUnwell Yes and Better now in plain words", "2026-11-20 still unwell: Yes" in sm_sick and "2026-11-21 sleep 7 h+, still unwell: Better now" in sm_sick and "stillUnwell" not in sm_sick, sm_sick)
check("summary has the newest answer and the not-for-me flag", "helped: A lot" in sm and "helped: A bit" not in sm and "NOT FOR ME" in sm and "my note" in sm, sm)
check("feedback isn't counted as activity", "1 feedback" not in sm, sm)
check("his own words with a quick answer are marked as his words (even with no chip picked)", 'answers [day:10@y]  | in his words: "the rest verse stayed with me"' in sm, sm)
# a "not for me" he brought back (Settings) comes again as <id>/x: the plan stops counting it
req("POST", "/v1/activity", {"events": [{"id": "fb/calm/notfit/ground/9", "at": "2026-11-19T15:00:00Z", "part": "calm", "kind": "not-for-me", "data": {"about": "ground-unfit-test", "a": {"reasons": []}}},
    {"id": "fb/calm/notfit/ground/9/x", "at": "2026-11-19T16:00:00Z", "part": "calm", "kind": "not-for-me-removed"}]}, token=token)
sm2 = W.summarize(14, datetime.date(2026, 11, 20))
check("a not-for-me brought back is gone from the summary (and not counted as activity)", "ground-unfit-test" not in sm2 and "not-for-me-removed" not in sm2 and "NOT FOR ME [coach:A]" in sm2, sm2)
st, r = ask("weekly-plan", {"age": "12 months old", "checkins": {"2026-11-19": {"note": "teething-note"}}, "feedback": []})
check("weekly plan sees his check-ins", r.get("state") == "done" and "SAW-CHECKIN" in r["answer"].get("headline", ""), r)
plans = open(os.path.join(TMP, "progress", "plans", "weekly.jsonl"), encoding="utf-8").read().splitlines()
check("weekly plan kept on the PC", len(plans) == 1 and json.loads(plans[0])["answer"]["parts"]["calm"]["prefer"] == ["body"], plans)
args = json.load(open(FAKE + ".args"))
check("weekly plan can't use tools", args[args.index("--tools") + 1] == "", args)
# Cooking tasks (cook-plan & cook-photo with temp image file + cleanup) and autopilot notes in summary
st, r = ask("wisdom-check", {"situation": "He is tense about a late dinner.", "assuming": "Assuming the evening is ruined."})
check("wisdom-check returns blindSpots and reframe with no tools",
      r.get("state") == "done" and len(r["answer"].get("blindSpots") or []) == 1 and "calm" in r["answer"].get("reframe", "").lower(), r)
args = json.load(open(FAKE + ".args"))
check("wisdom-check can't use tools", args[args.index("--tools") + 1] == "", args)
st, r = ask("cook-nutri", {"who": "adult", "meal": "breakfast", "foodtext": "peanut butter on toast", "portion": "Regular"})
check("cook-nutri returns kcal and breakdown with no tools",
      r.get("state") == "done" and r["answer"].get("kcal") == 430 and "brioche" in r["answer"].get("breakdown", "").lower(), r)
args = json.load(open(FAKE + ".args"))
check("cook-nutri can't use tools", args[args.index("--tools") + 1] == "", args)
st, r = ask("cook-plan", {"weekStart": "2026-11-23", "expiring": [{"name": "salmon", "daysLeft": 1}]})
check("cook-plan returns 7-day plan", r.get("state") == "done" and "salmon" in r["answer"].get("note", "").lower(), r)
import base64 as _b64
_tiny_jpg = _b64.b64encode(b"\xff\xd8\xff\xe0" + b"\x00" * 32 + b"\xff\xd9").decode("ascii")
st, r = ask("cook-photo", {"imageBase64": _tiny_jpg, "note": "fridge shelf", "pantry": []})
check("cook-photo writes temp image for Read tool and returns items",
      r.get("state") == "done" and r["answer"].get("summary") == "photo-exists=True" and len(r["answer"].get("items") or []) == 1, r)
args = json.load(open(FAKE + ".args"))
check("cook-photo allows Read tool only", args[args.index("--tools") + 1] == "Read" and args[args.index("--allowedTools") + 1] == "Read", args)
check("cook-photo cleans up temp image files after job", not any(f.startswith("cook-photo-") for f in os.listdir(W.STATE)))
check("cook-photo keeps the usual 12 turns", args[args.index("--max-turns") + 1] == "12", args)
# 899: a cook-chat message with a photo: saved for Claude to Read, Read only, the file gone after; without one, no tools
st, r = ask("cook-chat", {"today": "2026-12-22", "messages": [{"who": "him", "text": "What can I make with this?", "at": "2026-12-22T15:00:00Z", "photo": True}],
                          "imageBase64": _tiny_jpg, "photoAt": "2026-12-22T15:00:00Z"})
_rep = (r.get("answer") or {}).get("reply", "")
check("899: cook-chat with a photo saves it for Claude to Read", r.get("state") == "done" and "chat-photo-exists=True" in _rep, r)
args = json.load(open(FAKE + ".args"))
check("899: cook-chat with a photo may only Read", args[args.index("--tools") + 1] == "Read" and args[args.index("--allowedTools") + 1] == "Read", args)
_pp = _rep.split("path=")[-1]
check("899: the chat photo is deleted after the job", bool(_pp) and not os.path.exists(_pp), _pp)
st, r = ask("cook-chat", {"today": "2026-12-22", "messages": [{"who": "him", "text": "hi"}], "imageBase64": "!!not base64!!"})
check("899: cook-chat refuses a broken photo", st == 400 or r.get("state") == "error" or "base64" in json.dumps(r), (st, r))
st, r = ask("cook-chat", {"today": "2026-12-22", "messages": [{"who": "him", "text": "hi"}], "imageBase64": "A" * (W.MAX_PHOTO_B64 + 4)})
check("899: cook-chat refuses an oversized photo", st == 400 or r.get("state") == "error" or "too large" in json.dumps(r), (st, r))
st, r = ask("cook-chat", {"today": "2026-12-22", "messages": [{"who": "him", "text": "hi"}], "photopath": "/etc/passwd"})
args = json.load(open(FAKE + ".args"))
check("899: a photopath sent by the phone is ignored (no Read, no path in the prompt)", r.get("state") == "done" and args[args.index("--tools") + 1] == "" and "/etc/passwd" not in json.dumps(r), (args, r))
_cc0 = W.prompt_for("cook-chat", {"today": "2026-12-22", "messages": [{"who": "him", "text": "hi"}]})
_cc1 = W.prompt_for("cook-chat", {"today": "2026-12-22", "messages": [{"who": "him", "text": "hi", "photo": True}], "photopath": "/x/p.jpg", "photoAt": "2026-12-22T15:00:00Z"})
check("899: no photo, no Read and no photo paragraph", _cc0[1] == "" and "Read at:" not in _cc0[0] and "{{" not in _cc0[0], _cc0[1])
check("899: the photo paragraph names the file and the message", _cc1[1] == "Read" and "Read at: /x/p.jpg" in _cc1[0] and "2026-12-22T15:00:00Z" in _cc1[0], _cc1[1])
# cook-shop: his stores' prices for what's left to buy: web tools, more turns and time (LIMITS), stores and list in the prompt
st, r = ask("cook-shop", {"today": "2026-12-14", "stores": [{"name": "Store A", "worth": 0}, {"name": "Store B", "worth": 25}],
                          "items": [{"item": "chicken thighs", "amount": "2 kg chicken thighs", "cat": "meat"}]})
args = json.load(open(FAKE + ".args"))
check("cook-shop may search and fetch pages, with 40 turns",
      st == 200 and args[args.index("--tools") + 1] == "WebSearch,WebFetch" and args[args.index("--max-turns") + 1] == "40", (st, r, args))
_shop_prompt, _shop_tools = W.prompt_for("cook-shop", {"today": "2026-12-14", "stores": [{"name": "Store B", "worth": 25}], "items": [{"item": "eggs", "amount": "22 eggs"}]})
check("cook-shop prompt carries his stores, what an extra stop must save, and the list; no leftover placeholders",
      '"Store B"' in _shop_prompt and '"worth": 25' in _shop_prompt and '"22 eggs"' in _shop_prompt and "{{" not in _shop_prompt and W.LIMITS["cook-shop"]["timeout"] <= 540, _shop_prompt[-400:])
st, o, _ = req("POST", "/v1/activity", {"events": [
    {"id": "note/n1", "at": today + "T15:00:00-04:00", "part": "app", "kind": "autopilot-note", "text": "Add exact timer to Calm", "data": {"where": "#calm", "tag": "Feature", "nid": "n1"}},
    {"id": "note/n1/r", "at": today + "T15:00:00-04:00", "part": "app", "kind": "autopilot-note", "text": "Add exact timer to Calm", "data": {"where": "#calm", "tag": "Feature", "nid": "n1", "read": today + "T20:00:00-04:00"}},
    {"id": "note/n2", "at": today + "T16:00:00-04:00", "part": "app", "kind": "autopilot-note", "text": "More Filipino recipes", "data": {"where": "#cook", "tag": "Idea", "nid": "n2"}},
    {"id": "cook/m1", "at": today + "T18:00:00-04:00", "part": "cook", "kind": "me-meal", "text": "Baked salmon", "data": {"meal": "dinner", "portion": "Large"}},
    {"id": "cook/c1", "at": today + "T12:00:00-04:00", "part": "cook", "kind": "child-meal", "text": "Soft egg", "data": {"meal": "lunch", "ate": "Most of it"}}
]}, token=token)
check("autopilot notes and cook events accepted", st == 200 and o.get("saved") == 5, (st, o))
_sm2 = W.summarize(7)
check("summary includes cook counts and autopilot notes section",
      "his meals: 1 logged on 1 day(s), newest: Baked salmon" in _sm2 and "little one: 1 logged on 1 day(s), newest: Soft egg" in _sm2 and "Notes he left for the autopilot" in _sm2 and "Add exact timer to Calm" in _sm2, _sm2)
# 638: who he cooks for and this week's marks (a setting, not an active day; the last one sent wins)
st, o, _ = req("POST", "/v1/activity", {"events": [
    {"id": "cook/week/a", "at": today + "T12:00:00-04:00", "part": "cook", "kind": "target", "data": {"week": today, "adults": 2, "little": 1, "mama": 1, "out": 0, "skipped": 0, "made": 0, "leftovers": 0, "outDays": 0}},
    {"id": "cook/week/b", "at": today + "T12:00:00-04:00", "part": "cook", "kind": "target", "data": {"week": today, "adults": 3, "little": 1, "mama": 2, "out": 1, "skipped": 3, "made": 4, "leftovers": 0, "outDays": 1}}
]}, token=token)
_sm3 = W.summarize(7)
check("638: summary says who he cooks for and the week's marks as planned, not missed",
      "cooking for 3 adults + 1 little one; this week's meals marked: 4 cooked, 2 Mama cooks, 1 eating out, 3 not making, 1 day(s) out all day (Mama cooking, meals out and not making are planned, not missed)" in _sm3
      and "cooking for 2 adults" not in _sm3 and "1 target" not in _sm3, _sm3)
# 642: daily target settings (cook, workout, calm) keep only the newest per part per day on disk, never growing with taps
req("POST", "/v1/activity", {"events": [
    {"id": "cook/week/c", "at": today + "T12:00:00-04:00", "part": "cook", "kind": "target", "data": {"week": today, "adults": 3, "little": 1, "mama": 3, "out": 1, "skipped": 2, "made": 5, "leftovers": 0, "outDays": 1}},
    {"id": "workout/target/" + today + "/3-later", "at": today + "T12:00:00-04:00", "part": "workout", "kind": "target", "data": {"perWeek": 3}},
    {"id": "calm/aim/" + today + "/train/note", "at": today + "T12:00:00-04:00", "part": "calm", "kind": "target", "data": {"aim": "train", "stage": "note"}}
]}, token=token)
_day_evs = W.read_day(today)
_tgs = {p: [e["id"] for e in _day_evs if e.get("part") == p and e.get("kind") == "target"] for p in ("cook", "workout", "calm")}
check("642: only one target per part per day is kept in the day's events file",
      _tgs == {"cook": ["cook/week/c"], "workout": ["workout/target/" + today + "/3-later"], "calm": ["calm/aim/" + today + "/train/note"]}, _tgs)
check("642: non-target events in the day's file are kept intact",
      any(e["id"] == "cook/m1" for e in _day_evs) and any(e["id"] == "note/n2" for e in _day_evs), len(_day_evs))
# resending the same target is a no-op; toggling back to an earlier value replaces cleanly without duplicates
check("642: resending the current target saves 0", W.save_events([
    {"id": "cook/week/c", "at": today + "T12:00:00-04:00", "part": "cook", "kind": "target", "data": {"week": today, "adults": 3, "little": 1, "mama": 3, "out": 1, "skipped": 2, "made": 5, "leftovers": 0, "outDays": 1}}
]) == 0)
check("642: toggling back to an earlier target replaces in place", W.save_events([
    {"id": "cook/week/b", "at": today + "T12:00:00-04:00", "part": "cook", "kind": "target", "data": {"week": today, "adults": 3, "little": 1, "mama": 2, "out": 1, "skipped": 3, "made": 4, "leftovers": 0, "outDays": 1}}
]) == 1 and [e["id"] for e in W.read_day(today) if e.get("part") == "cook" and e.get("kind") == "target"] == ["cook/week/b"])
# 657: outDays > 0 with no meal marks formats cleanly (no leading comma) and keeps the "planned, not missed" note
_d_657a = datetime.date(2026, 10, 10)
_d_657b = datetime.date(2026, 10, 12)
W.save_events([
    {"id": "cook/week/657a", "at": _d_657a.isoformat() + "T12:00:00-04:00", "part": "cook", "kind": "target", "data": {"week": _d_657a.isoformat(), "adults": 2, "little": 1, "mama": 0, "out": 0, "skipped": 0, "made": 0, "leftovers": 0, "outDays": 2}},
    {"id": "cook/week/657b", "at": _d_657b.isoformat() + "T12:00:00-04:00", "part": "cook", "kind": "target", "data": {"week": _d_657b.isoformat(), "adults": 0, "little": 0, "mama": 0, "out": 0, "skipped": 0, "made": 0, "leftovers": 0, "outDays": 1}},
])
_sm657a = W.summarize(1, _d_657a)
_sm657b = W.summarize(1, _d_657b)
check("657: outDays with who and no meal marks has clean semicolon and planned-not-missed note",
      "- cook: nothing logged; cooking for 2 adults + 1 little one; this week: 2 day(s) out all day (Mama cooking, meals out and not making are planned, not missed)" in _sm657a, _sm657a)
check("657: outDays with no who and no meal marks has no leading comma and keeps planned-not-missed note",
      "- cook: nothing logged; this week: 1 day(s) out all day (Mama cooking, meals out and not making are planned, not missed)" in _sm657b and "; , 1 day(s)" not in _sm657b, _sm657b)
check("summary: one line per note, read ones marked, new ones NEW",
      _sm2.count("Add exact timer to Calm") == 1 and "[read] Add exact timer to Calm" in _sm2 and "[NEW] More Filipino recipes" in _sm2, _sm2)

os.environ["WELLNESS_CLAUDE"] = os.path.join(TMP, "no-such-claude")
st, r = ask("advice", {})
check("no Claude Code: says how to fix it", r.get("state") == "error" and "Claude Code" in r.get("error", ""), r)
os.environ["WELLNESS_CLAUDE"] = FAKE

# ---------------------------------------------------------------- Gemini backup & reset schedule (Wed Claude / Mon Gemini)
_r_tue = W.next_reset(W.CLAUDE_RESET_DAY, W.CLAUDE_RESET_HOUR, datetime.datetime(2026, 11, 24, 18, 0))
check("Claude reset from Tue evening -> Wed noon", (_r_tue.year, _r_tue.month, _r_tue.day, _r_tue.hour, _r_tue.weekday()) == (2026, 11, 25, 12, 2), _r_tue)
_r_wed_am = W.next_reset(W.CLAUDE_RESET_DAY, W.CLAUDE_RESET_HOUR, datetime.datetime(2026, 11, 25, 9, 0))
check("Claude reset from Wed 9am -> same Wed noon", (_r_wed_am.day, _r_wed_am.hour) == (25, 12), _r_wed_am)
_r_wed_noon = W.next_reset(W.CLAUDE_RESET_DAY, W.CLAUDE_RESET_HOUR, datetime.datetime(2026, 11, 25, 12, 0))
check("Claude reset at/after Wed noon -> next Wed noon", (_r_wed_noon.month, _r_wed_noon.day, _r_wed_noon.hour) == (12, 2, 12), _r_wed_noon)
_r_sun = W.next_reset(W.GEMINI_RESET_DAY, W.GEMINI_RESET_HOUR, datetime.datetime(2026, 11, 29, 22, 0))
check("Gemini reset from Sun night -> Mon 00:00", (_r_sun.month, _r_sun.day, _r_sun.hour, _r_sun.weekday()) == (11, 30, 0, 0), _r_sun)
_r_mon = W.next_reset(W.GEMINI_RESET_DAY, W.GEMINI_RESET_HOUR, datetime.datetime(2026, 11, 30, 0, 0))
check("Gemini reset at Mon 00:00 -> next Mon 00:00", (_r_mon.month, _r_mon.day, _r_mon.hour, _r_mon.weekday()) == (12, 7, 0, 0), _r_mon)
_r_dst = W.next_reset(W.CLAUDE_RESET_DAY, W.CLAUDE_RESET_HOUR, datetime.datetime(2026, 10, 31, 15, 0))
check("Claude reset across DST end (1 Nov 2026) stays Wed 12:00 local", (_r_dst.month, _r_dst.day, _r_dst.hour) == (11, 4, 12), _r_dst)
check("is_usage_limit: catches quota/429/session limits, ignores auth/syntax/context limits",
      W.is_usage_limit("429 rate limit") and W.is_usage_limit("RESOURCE_EXHAUSTED") and W.is_usage_limit("weekly usage limit")
      and W.is_usage_limit("You've hit your session limit · resets 12:40am (America/Halifax)")
      and W.is_usage_limit("You've hit your 5-hour limit · resets 3pm")
      and not W.is_usage_limit("401 OAuth revoked") and not W.is_usage_limit("Invalid API key")
      and not W.is_usage_limit("Context length limit exceeded"))
check("is_usage_limit: a file size / tokens / recursion limit is not running out of usage (no Gemini hand-off until Wednesday)",
      not W.is_usage_limit("You have hit the file size limit") and not W.is_usage_limit("File size limit reached")
      and not W.is_usage_limit("Maximum recursion depth limit reached") and not W.is_usage_limit("reached the max output tokens limit")
      and W.is_usage_limit("Claude AI usage limit reached|1764000000") and W.is_usage_limit("You've hit your limit · resets 3pm")
      and W.is_usage_limit("429 Too Many Requests: token limit per minute"))
_sess_now = datetime.datetime(2026, 11, 26, 22, 50)
_sess_u = W.claude_reset_until("You've hit your session limit · resets 12:40am (America/Halifax)", _sess_now)
check("session limit with 'resets 12:40am' sets claude_until to 00:41 next day (not Wednesday)",
      (_sess_u.year, _sess_u.month, _sess_u.day, _sess_u.hour, _sess_u.minute) == (2026, 11, 27, 0, 41), _sess_u)
_sess_pm = W.claude_reset_until("You've hit your session limit · resets 3pm (America/Halifax)", datetime.datetime(2026, 11, 26, 11, 0))
check("session limit with 'resets 3pm' same day sets claude_until to 15:01 today",
      (_sess_pm.day, _sess_pm.hour, _sess_pm.minute) == (26, 15, 1), _sess_pm)
_sess_wk = W.claude_reset_until("You've hit your weekly limit · resets Wed 12pm (America/Halifax)", _sess_now)
check("weekly limit still resets on Wednesday noon",
      (_sess_wk.month, _sess_wk.day, _sess_wk.hour, _sess_wk.weekday()) == (12, 2, 12, 2), _sess_wk)
# the zone in the message wins over the PC's own zone (a PC set to Manila time, a Halifax reset time)
_zr = subprocess.run([sys.executable, "-c", "import datetime, sys; sys.path.insert(0, sys.argv[1]); import wellness_pc as W; "
                      "n = datetime.datetime(2026, 11, 27, 2, 50, tzinfo=datetime.timezone.utc); "
                      "u = W.claude_reset_until(\"You've hit your session limit \u00b7 resets 12:40am (America/Halifax)\", n); "
                      "print(u.astimezone(datetime.timezone.utc).strftime('%Y-%m-%d %H:%M'))", os.path.dirname(os.path.dirname(os.path.abspath(__file__)))],
                     capture_output=True, text=True, env=dict(os.environ, TZ="Asia/Manila"))
check("reset time read in the zone the message names (PC in Manila time): 00:41 Halifax = 04:41 UTC",
      _zr.stdout.strip() == "2026-11-27 04:41", (_zr.stdout + _zr.stderr)[-300:])
# summer DST (ADT = UTC-3) and UTC zone name, plus direct fallback check for Windows without tzdata
_z_sum = W.claude_reset_until("You've hit your session limit · resets 12:40am (America/Halifax)",
                              datetime.datetime(2026, 7, 15, 2, 50, tzinfo=datetime.timezone.utc))
check("summer Halifax reset uses ADT (UTC-3): 00:41 ADT = 03:41 UTC",
      _z_sum.astimezone(datetime.timezone.utc).strftime("%Y-%m-%d %H:%M") == "2026-07-15 03:41", _z_sum)
_z_utc = W.claude_reset_until("You've hit your session limit · resets 5am (UTC)",
                              datetime.datetime(2026, 11, 27, 2, 50, tzinfo=datetime.timezone.utc))
check("UTC zone in reset message parses cleanly",
      _z_utc.astimezone(datetime.timezone.utc).strftime("%Y-%m-%d %H:%M") == "2026-11-27 05:01", _z_utc)
_fb_hfx = W._NaDstZone("America/Halifax", -240)
check("fallback _NaDstZone matches Halifax winter (-4h), summer (-3h), and Nov 1 fall-back",
      datetime.datetime(2026, 11, 27, 4, 40, tzinfo=datetime.timezone.utc).astimezone(_fb_hfx).strftime("%H:%M %z") == "00:40 -0400"
      and datetime.datetime(2026, 7, 15, 3, 40, tzinfo=datetime.timezone.utc).astimezone(_fb_hfx).strftime("%H:%M %z") == "00:40 -0300"
      and datetime.datetime(2026, 11, 1, 4, 30, tzinfo=datetime.timezone.utc).astimezone(_fb_hfx).strftime("%H:%M %z") == "01:30 -0300"
      and datetime.datetime(2026, 11, 1, 5, 30, tzinfo=datetime.timezone.utc).astimezone(_fb_hfx).strftime("%H:%M %z") == "01:30 -0400")
_sess_fb = W.claude_reset_until("You've hit your session limit", _sess_now)
check("session limit without clock time falls back to +5 hours",
      (_sess_fb.day, _sess_fb.hour, _sess_fb.minute) == (27, 3, 50), _sess_fb)
check("gemini_tools_arg maps web search/fetch", W.gemini_tools_arg("WebSearch,WebFetch") == "google_web_search,web_fetch" and W.gemini_tools_arg("") == "")

# Claude limit with no Gemini installed -> clear error mentioning Wednesday + Gemini backup
st, r = ask("advice", {"question": "LIMIT-CLAUDE"})
check("Claude limit without Gemini CLI names Wednesday reset and Gemini backup",
      r.get("state") == "error" and "Wednesday" in r.get("error", "") and "Gemini" in r.get("error", ""), r)
W.write_json(W.AI_STATE_FILE, {})  # reset state before enabling Gemini

# Enable Gemini backup CLI
os.environ["WELLNESS_GEMINI"] = FAKE_G
for p in (FAKE + ".calls", FAKE_G + ".calls"):
    if os.path.exists(p): os.remove(p)

# 1. Claude hits usage limit -> same request succeeds on Gemini, and persists claude_until until Wednesday
st, r = ask("advice", {"question": "LIMIT-CLAUDE"})
check("Claude limit falls back to Gemini on the same request",
      r.get("state") == "done" and r.get("provider") == "gemini" and r["answer"].get("headline") == "from gemini", r)
g_args = json.load(open(FAKE_G + ".args"))
check("Gemini advice call has --output-format json and no --allowed-tools",
      "--output-format" in g_args and "json" in g_args and "--allowed-tools" not in g_args, g_args)
st_h, h, _ = req("GET", "/v1/health", token=token)
check("health reports Gemini backup active until Wednesday",
      st_h == 200 and h.get("gemini") is True and h.get("provider") == "gemini" and bool(h.get("claudeUntil")), h)

# 2. Next request skips Claude completely and stays on Gemini (grading gets google_web_search,web_fetch)
c_before = len(open(FAKE + ".calls").read().splitlines()) if os.path.exists(FAKE + ".calls") else 0
st, r = ask("coach-grade", {"child": "Kid", "age": "11 months", "scenario": "S", "question": "Q", "answer": "I pause"})
c_after = len(open(FAKE + ".calls").read().splitlines()) if os.path.exists(FAKE + ".calls") else 0
check("stays on Gemini without calling Claude again",
      c_after == c_before and r.get("state") == "done" and r.get("provider") == "gemini" and r["answer"].get("score") == 8, (c_before, c_after, r))
g_args = json.load(open(FAKE_G + ".args"))
check("Gemini grading maps tools to google_web_search,web_fetch",
      "--allowed-tools" in g_args and g_args[g_args.index("--allowed-tools") + 1] == "google_web_search,web_fetch", g_args)
hist_last = json.loads(open(os.path.join(TMP, "progress", "coach", "history.jsonl"), encoding="utf-8").read().splitlines()[-1])
check("coach history records provider=gemini", hist_last.get("provider") == "gemini", hist_last)

# 3. Gemini also hits its usage limit -> remembers Monday reset, tells user both resets
st, r = ask("advice", {"question": "LIMIT-GEMINI"})
check("both limits hit: names Wednesday (Claude) and Monday (Gemini)",
      r.get("state") == "error" and "Wednesday" in r.get("error", "") and "Monday" in r.get("error", ""), r)
ai_st = W.read_ai_state()
check("ai_state.json stores both claude_until and gemini_until", bool(ai_st.get("claude_until")) and bool(ai_st.get("gemini_until")), ai_st)

# 4. Time-travel: Thu Claude limit -> Sat Gemini limit -> Sun both out -> Mon Gemini resets -> Wed noon Claude resets
W.write_json(W.AI_STATE_FILE, {})
thu = datetime.datetime(2026, 11, 26, 10, 0)
sat = datetime.datetime(2026, 11, 28, 15, 0)
sun = datetime.datetime(2026, 11, 29, 12, 0)
mon = datetime.datetime(2026, 11, 30, 0, 5)
wed_before = datetime.datetime(2026, 12, 2, 11, 59)
wed_reset = datetime.datetime(2026, 12, 2, 12, 0)
ans, _, prov = W.run_ai("LIMIT-CLAUDE practical coach", "", now=thu)
check("Thu: Claude limit switches to Gemini (until Wed Dec 2 noon)", prov == "gemini" and W.read_ai_state()["claude_until"].startswith("2026-12-02T12:00:00"), W.read_ai_state())
try:
    W.run_ai("LIMIT-GEMINI practical coach", "", now=sat)
    check("Sat: Gemini limit recorded for Mon Nov 30", False)
except W.UsageLimitError as e:
    check("Sat: Gemini limit recorded for Mon Nov 30", "Monday" in str(e) and W.read_ai_state()["gemini_until"].startswith("2026-11-30T00:00:00"), (str(e), W.read_ai_state()))
g_before = len(open(FAKE_G + ".calls").read().splitlines())
try:
    W.run_ai("practical coach", "", now=sun)
    check("Sun: both still exhausted (neither CLI called)", False)
except W.UsageLimitError:
    g_after = len(open(FAKE_G + ".calls").read().splitlines())
    check("Sun: both still exhausted (neither CLI called)", g_after == g_before)
ans, _, prov = W.run_ai("practical coach", "", now=mon)
check("Mon 00:05: Gemini resets while Claude waits for Wed -> uses Gemini", prov == "gemini" and ans.get("headline") == "from gemini", (prov, ans))
ans, _, prov = W.run_ai("practical coach", "", now=wed_before)
check("Wed 11:59: still on Gemini just before Claude noon reset", prov == "gemini", prov)
ans, _, prov = W.run_ai("practical coach", "", now=wed_reset)
check("Wed 12:00: Claude resets -> automatically back on Claude", prov == "claude", prov)

# 5. Session limit ("You've hit your session limit · resets 12:40am (America/Halifax)") -> Gemini until 00:41, then back to Claude
W.write_json(W.AI_STATE_FILE, {})
t_hit = datetime.datetime(2026, 11, 26, 22, 50)
t_before = datetime.datetime(2026, 11, 27, 0, 40)
t_after = datetime.datetime(2026, 11, 27, 0, 41)
ans, _, prov = W.run_ai("CLAUDE-SESSION-LIMIT practical coach", "WebSearch,WebFetch", now=t_hit)
check("Session limit falls back to Gemini on same request and stores 00:41 reset",
      prov == "gemini" and ans.get("headline") == "from gemini"
      and W.read_ai_state()["claude_until"].startswith("2026-11-27T00:41:00"),
      (prov, ans, W.read_ai_state()))
ans, _, prov = W.run_ai("practical coach", "", now=t_before)
check("00:40: still on Gemini just before session reset", prov == "gemini", prov)
ans, _, prov = W.run_ai("practical coach", "", now=t_after)
check("00:41: automatically back on Claude after session reset", prov == "claude", prov)

# Gemini backup TimeoutExpired propagates cleanly (doesn't leak CLI command path via RuntimeError)
W.write_json(W.AI_STATE_FILE, {})
_orig_run_gemini = W.run_gemini
def _timeout_gemini(prompt, tools):
    raise subprocess.TimeoutExpired(["gemini", "-p"], 300)
W.run_gemini = _timeout_gemini
try:
    W.run_ai("LIMIT-CLAUDE practical coach", "", now=thu)
    check("Gemini backup timeout propagates TimeoutExpired cleanly", False)
except subprocess.TimeoutExpired:
    check("Gemini backup timeout propagates TimeoutExpired cleanly", True)
except Exception as e:
    check("Gemini backup timeout propagates TimeoutExpired cleanly", False, type(e).__name__ + ": " + str(e))
finally:
    W.run_gemini = _orig_run_gemini

# Clean up Gemini state/env for remaining tests
W.write_json(W.AI_STATE_FILE, {})
# find_gemini prefers Antigravity CLI (agy) and falls back to Desktop/Loudbook/tools/node/gemini.cmd
_fake_home = os.path.join(TMP, "fake-home")
_fake_local = os.path.join(TMP, "fake-local")
_lb_gem = os.path.join(_fake_home, "Desktop", "Loudbook", "tools", "node", "gemini.cmd")
_agy_exe = os.path.join(_fake_local, "agy", "bin", "agy.exe")
os.makedirs(os.path.dirname(_lb_gem), exist_ok=True)
open(_lb_gem, "w", encoding="utf-8").write("@echo off\n")
_old_wg, _old_which, _old_exp, _old_local = os.environ.pop("WELLNESS_GEMINI", None), W.shutil.which, W.os.path.expanduser, W.LOCAL
try:
    W.shutil.which = lambda _name: None
    W.os.path.expanduser = lambda p: _fake_home if p == "~" else _old_exp(p)
    W.LOCAL = _fake_local
    _found_lb = W.find_gemini()
    check("find_gemini locates Desktop/Loudbook/tools/node/gemini.cmd when agy absent", _found_lb == _lb_gem, _found_lb)
    os.makedirs(os.path.dirname(_agy_exe), exist_ok=True)
    open(_agy_exe, "w", encoding="utf-8").write("")
    _found_agy = W.find_gemini()
    check("find_gemini prefers LOCAL/agy/bin/agy.exe over legacy gemini.cmd", _found_agy == _agy_exe, _found_agy)
finally:
    W.shutil.which, W.os.path.expanduser, W.LOCAL = _old_which, _old_exp, _old_local
    if _old_wg is not None: os.environ["WELLNESS_GEMINI"] = _old_wg

# Fake Antigravity CLI (agy): stream-json stdin/stdout envelope, auth error, and quota error
_agy_dir = os.path.join(TMP, "agy-test")
os.makedirs(_agy_dir, exist_ok=True)
_agy_py = os.path.join(_agy_dir, "fake_agy.py")
open(_agy_py, "w", encoding="utf-8").write("""import json, sys
open(sys.argv[1] + ".args", "w", encoding="utf-8").write(json.dumps(sys.argv[2:]))
raw = sys.stdin.read().strip()
msg = json.loads(raw)
content = msg["message"]["content"]
print(json.dumps({"event": "init", "conversation_id": "c1"}))
if "AGY-AUTH" in content:
    print(json.dumps({"event": "result", "result": {"status": "ERROR", "response": "", "error": "authentication required"}}))
    sys.exit(1)
if "AGY-QUOTA" in content:
    print(json.dumps({"event": "result", "result": {"status": "ERROR", "response": "", "error": "429 out of credits"}}))
    sys.exit(1)
print(json.dumps({"event": "result", "result": {"status": "SUCCESS", "response": json.dumps({"headline": "from agy", "seen": content[:20]})}}))
""")
if os.name == "nt":
    _fake_agy = os.path.join(_agy_dir, "agy.cmd")
    open(_fake_agy, "w", encoding="utf-8").write(f'@echo off\r\n"{sys.executable}" "{_agy_py}" "{_fake_agy}" %*\r\n')
else:
    _fake_agy = os.path.join(_agy_dir, "agy")
    open(_fake_agy, "w", encoding="utf-8").write(f'#!{sys.executable}\nimport os, sys\nos.execv("{sys.executable}", ["{sys.executable}", "{_agy_py}", "{_fake_agy}"] + sys.argv[1:])\n')
    os.chmod(_fake_agy, 0o755)
os.environ["WELLNESS_GEMINI"] = _fake_agy
_agy_ans, _ = W.run_gemini("Hello from wellness prompt", "WebSearch")
_agy_args = json.load(open(_fake_agy + ".args", encoding="utf-8"))
check("agy stream-json sends --input-format/--output-format stream-json and parses result",
      _agy_ans.get("headline") == "from agy" and _agy_ans.get("seen") == "Hello from wellness "
      and "--input-format" in _agy_args and "stream-json" in _agy_args and "--disable-slash-commands" in _agy_args, (_agy_ans, _agy_args))
try:
    W.run_gemini("AGY-AUTH", "")
    check("agy authentication error tells user to run Sign in to Gemini.bat", False)
except RuntimeError as e:
    check("agy authentication error tells user to run Sign in to Gemini.bat", "Sign in to Gemini.bat" in str(e), str(e))
try:
    W.run_gemini("AGY-QUOTA", "")
    check("agy quota error raises UsageLimitError", False)
except W.UsageLimitError as e:
    check("agy quota error raises UsageLimitError", "Monday" in str(e), str(e))

os.environ["WELLNESS_GEMINI"] = os.path.join(TMP, "no-such-gemini")

# an updated wellness_pc.py restarts the running server (exit 3 -> start-pc.cmd starts the new code)
import subprocess as sp
cp = os.path.join(TMP, "copy"); os.makedirs(cp)
src = open(os.path.join(HERE, "..", "wellness_pc.py"), encoding="utf-8").read()
open(os.path.join(cp, "wellness_pc.py"), "w", encoding="utf-8").write(src)
s2 = socket.socket(); s2.bind(("127.0.0.1", 0)); p2 = s2.getsockname()[1]; s2.close()
env = dict(os.environ, WELLNESS_PORT=str(p2), WELLNESS_STATE=os.path.join(TMP, "state2"), WELLNESS_UPDATE_CHECK="0.5")
proc = sp.Popen([sys.executable, os.path.join(cp, "wellness_pc.py"), "serve"], env=env, stdout=sp.PIPE, stderr=sp.STDOUT, text=True)
time.sleep(2.5)
open(os.path.join(cp, "wellness_pc.py"), "w", encoding="utf-8").write(src + "\n(broken")     # a half-written update
time.sleep(5)
check("a broken update doesn't restart it", proc.poll() is None, proc.poll())
time.sleep(1.1)
open(os.path.join(cp, "wellness_pc.py"), "w", encoding="utf-8").write(src + "\n# v2\n")
try: code = proc.wait(timeout=15)
except sp.TimeoutExpired: proc.kill(); code = None
check("an update restarts the server (exit 3)", code == 3, code)

# Advice summary counts active days from the first day there is any data, not a fixed window
_old = W.PROGRESS
W.PROGRESS = tempfile.mkdtemp(prefix="wpc-first-")
check("no data: no first day", W.first_day() is None, W.first_day())
W.append_lines(W.day_file("2026-11-19"), [{"id": "a1", "at": "2026-11-19T15:00:00Z", "part": "calm", "kind": "session", "data": {"mins": 5}}])
W.append_lines(W.day_file("2026-11-20"), [{"id": "a2", "at": "2026-11-20T15:00:00Z", "part": "faith", "kind": "awe"}])
check("first day is the earliest event", W.first_day() == "2026-11-19", W.first_day())
sm = W.summarize(14, datetime.date(2026, 11, 20))
check("2-day-old app: active 2 of 2 days", "Active on 2 of 2 days (the log starts 2026-11-19)." in sm, sm)
W.append_lines(W.day_file("2026-11-30"), [{"id": "a3", "at": "2026-11-30T15:00:00Z", "part": "faith", "kind": "awe"}])
sm = W.summarize(7, datetime.date(2026, 12, 1))
check("old enough: the full window", "Active on 1 of 7 days." in sm and "log starts" not in sm, sm)
# an evening event filed under the next UTC day (old-style file name) still counts from its local day
W.append_lines(W.day_file("2026-11-18"), [{"id": "a0", "at": "2026-11-18T01:30:00Z", "part": "faith", "kind": "awe"}])
check("old-style file: local day wins", W.first_day() == "2026-11-17", W.first_day())
# impossible calendar dates never crash save_events
check("clean_event rejects impossible date 2026-02-30", W.clean_event({"id": "bad1", "at": "2026-02-30T10:00:00Z", "part": "faith", "kind": "awe"}) is None)
check("clean_event rejects impossible date 2026-99-99", W.clean_event({"id": "bad2", "at": "2026-99-99", "part": "faith", "kind": "awe"}) is None)
check("clean_event rejects bad time suffix", W.clean_event({"id": "bad3", "at": "2026-11-20T99:99:99Z", "part": "faith", "kind": "awe"}) is None)
check("save_events ignores impossible dates without crashing", W.save_events([
    {"id": "bad1", "at": "2026-02-30T10:00:00Z", "part": "faith", "kind": "awe"},
    {"id": "good1", "at": "2026-11-21T15:00:00Z", "part": "faith", "kind": "awe"}
]) == 1)
# 616: a week with only quiet-timer sessions (no meditation path): a plain calm line, no path wording
W.PROGRESS = tempfile.mkdtemp(prefix="wpc-timer-")
W.append_lines(W.day_file("2026-12-02"), [{"id": f"t{i}", "at": f"2026-12-0{2 + i}T21:00:00-04:00", "part": "calm", "kind": "session", "data": {"practice": "timer", "mins": 15, "before": None, "after": None}} for i in range(3)])
_cl616 = [l for l in W.summarize(7, datetime.date(2026, 12, 6)).splitlines() if l.startswith("- calm:")][0]
check("616: quiet-timer week: sessions and minutes, nothing about path sits or stress", "45 min" in _cl616 and "meditation-path" not in _cl616 and "stress" not in _cl616 and "last sit" not in _cl616, _cl616)
# 554: summarize() caps long check-in notes (180), calm sit notes (300), autopilot notes (300), and feedback/not-for-me text (180)
_cap_prog = tempfile.mkdtemp(prefix="wpc-caps-")
W.PROGRESS = _cap_prog
_ck_long = "CK_" + "a" * 177 + "CK_TAIL_DROPPED"
_sit_long = "SIT_" + "b" * 296 + "SIT_TAIL_DROPPED"
_ap_long = "AP_" + "c" * 297 + "AP_TAIL_DROPPED"
_fb_long = "FB_" + "d" * 177 + "FB_TAIL_DROPPED"
_nf_long = "NF_" + "e" * 177 + "NF_TAIL_DROPPED"
W.append_lines(W.day_file("2026-12-07"), [
    {"id": "ck/cap", "at": "2026-12-07T14:00:00Z", "part": "checkin", "kind": "checkin", "text": _ck_long, "data": {"mood": "OK"}},
    {"id": "ca/cap", "at": "2026-12-07T15:00:00Z", "part": "calm", "kind": "session", "data": {"practice": "count", "mins": 15, "focus": 2, "note": _sit_long}},
    {"id": "ap/cap", "at": "2026-12-07T16:00:00Z", "part": "app", "kind": "autopilot-note", "text": _ap_long, "data": {"nid": "n-cap"}},
    {"id": "fb/cap", "at": "2026-12-07T17:00:00Z", "part": "faith", "kind": "feedback", "text": _fb_long, "data": {"about": "day:1", "a": {"felt": "Peaceful"}}},
    {"id": "nf/cap", "at": "2026-12-07T18:00:00Z", "part": "workout", "kind": "not-for-me", "text": _nf_long, "data": {"about": "ex:Plank", "a": {"reasons": ["Not now"]}}},
])
_sm_cap = W.summarize(7, datetime.date(2026, 12, 7))
check("554 summarize: check-in note kept up to 180 chars and tail dropped",
      ("CK_" + "a" * 177) in _sm_cap and "CK_TAIL_DROPPED" not in _sm_cap, _sm_cap)
check("554 summarize: calm sit note kept up to 300 chars and tail dropped",
      ("SIT_" + "b" * 296) in _sm_cap and "SIT_TAIL_DROPPED" not in _sm_cap, _sm_cap)
check("554 summarize: autopilot note kept up to 300 chars and tail dropped",
      ("AP_" + "c" * 297) in _sm_cap and "AP_TAIL_DROPPED" not in _sm_cap, _sm_cap)
check("554 summarize: feedback and not-for-me text kept up to 180 chars and tail dropped",
      ("FB_" + "d" * 177) in _sm_cap and "FB_TAIL_DROPPED" not in _sm_cap
      and ("NF_" + "e" * 177) in _sm_cap and "NF_TAIL_DROPPED" not in _sm_cap, _sm_cap)
W.PROGRESS = _old

# 565: Cooking prompt data stays valid JSON whatever the size (a [:30000] cut used to break it mid-object)
big_week = [{"date": f"2026-12-{7 + i:02d}", "dinner": {"title": "T" * 3000, "nutri": {"kcal": 600}}} for i in range(7)]
pv = W.prompt_values("cook-chat", {"today": "2026-12-08", "week": big_week, "pantry": [{"name": "p" * 500}] * 40,
                                   "messages": [{"who": "him", "text": "m" * 1400}, {"who": "claude", "text": "r" * 1400}]})
try: pdj = json.loads(pv["plandata"]); ok = True
except ValueError: ok = False; pdj = {}
check("565: cook-chat plandata valid JSON when huge", ok and len(pv["plandata"]) <= 30000, len(pv["plandata"]))
check("565: the week and messages kept, pantry dropped first", "pantry" not in pdj and len(pdj.get("week", [])) == 7 and len(pdj.get("messages", [])) == 2, list(pdj))
pv = W.prompt_values("cook-plan", {"weekStart": "2026-12-07", "currentPlan": big_week * 2, "message": "hi", "recentMeals": ["x" * 900] * 30})
try: cdj = json.loads(pv["cookdata"]); ok = True
except ValueError: ok = False; cdj = {}
check("565: cook-plan cookdata valid JSON when huge", ok and len(pv["cookdata"]) <= 24000 and cdj.get("message") == "hi", len(pv["cookdata"]))
small = W.prompt_values("cook-chat", {"today": "2026-12-08", "week": [{"date": "2026-12-08"}], "messages": [{"who": "him", "text": "hi"}]})
check("565: small plandata unchanged", json.loads(small["plandata"]) == {"today": "2026-12-08", "week": [{"date": "2026-12-08"}], "messages": [{"who": "him", "text": "hi"}]})

# 582: weekly-plan {{phone}} and cook-photo {{pantry}} stay valid JSON when long; the newest answers are kept
fb = [{"at": 1000 + i, "part": "calm", "note": f"FB{i:03d}_" + "n" * 300} for i in range(150)]
cks = {f"2026-11-{d:02d}": {"sleep": "7h", "note": "c" * 400} for d in range(10, 25)}
pv = W.prompt_values("weekly-plan", {"checkins": cks, "feedback": fb, "pantry": [{"name": f"P{i:03d}_" + "q" * 200} for i in range(120)]})
try: ph = json.loads(pv["phone"]); ok = True
except ValueError: ok = False; ph = {}
check("582: phone valid JSON within 20000", ok and len(pv["phone"]) <= 20000, len(pv["phone"]))
check("582: phone keeps the newest feedback and all check-ins", ph.get("feedback") and ph["feedback"][-1]["note"].startswith("FB149_")
      and not any(x["note"].startswith("FB000_") for x in ph["feedback"]) and len(ph.get("checkins", {})) == 15, len(ph.get("feedback", [])))
try: pa = json.loads(pv["pantry"]); ok = True
except ValueError: ok = False; pa = []
check("582: pantry valid JSON within 12000, first items kept", ok and len(pv["pantry"]) <= 12000 and pa and pa[0]["name"].startswith("P000_"), len(pv["pantry"]))
huge_ck = {f"2026-{m:02d}-{d:02d}": {"note": "z" * 900} for m in (10, 11) for d in range(1, 29)}
ph = json.loads(W.prompt_values("weekly-plan", {"checkins": huge_ck, "feedback": []})["phone"])
check("582: with only check-ins, the oldest days go first", "2026-11-28" in ph["checkins"] and "2026-10-01" not in ph["checkins"], sorted(ph["checkins"])[:2])
small = W.prompt_values("weekly-plan", {"checkins": {"2026-12-01": {"sleep": "5h"}}, "feedback": [{"at": 1}], "pantry": [{"name": "rice"}]})
check("582: small phone/pantry unchanged", json.loads(small["phone"]) == {"checkins": {"2026-12-01": {"sleep": "5h"}}, "feedback": [{"at": 1}]}
      and json.loads(small["pantry"]) == [{"name": "rice"}], small["phone"])
none = W.prompt_values("weekly-plan", {})
check("582: nothing sent stays as before", none["phone"] == '{"checkins": null, "feedback": null}' and none["pantry"] == "[]", none["phone"])

# 863: the weekly plan gets Move's per-exercise advice (kinds checked, junk dropped) and says not to contradict it
mv = W.prompt_values("weekly-plan", {"moveAdvice": [{"ex": "Rear Delt Flys", "kind": "down", "to": "5 lb", "last": "8/6/5 @ 10 lb"}, {"ex": "Pushups", "kind": "up", "to": "feet on a chair"},
                                                    {"ex": "X", "kind": "sideways"}, "junk", {"kind": "same"}, {"ex": "Plank", "kind": "same", "to": None}]})
check("863: moveadvice keeps the valid kinds", json.loads(mv["moveadvice"]) == [{"ex": "Rear Delt Flys", "kind": "down", "to": "5 lb", "last": "8/6/5 @ 10 lb"}, {"ex": "Pushups", "kind": "up", "to": "feet on a chair"}, {"ex": "Plank", "kind": "same"}], mv["moveadvice"])
check("863: an older app says so", W.prompt_values("weekly-plan", {})["moveadvice"] == "none sent (older app)" and W.prompt_values("weekly-plan", {"moveAdvice": "x"})["moveadvice"] == "none sent (older app)")
big = W.prompt_values("weekly-plan", {"moveAdvice": [{"ex": "E" * 300, "kind": "same", "last": "1/" * 200} for _ in range(40)]})["moveadvice"]
check("863: moveadvice stays valid JSON within 3000", len(big) <= 3000 and isinstance(json.loads(big), list), len(big))
wp, _ = W.prompt_for("weekly-plan", {"moveAdvice": [{"ex": "Rear Delt Flys", "kind": "down", "to": "5 lb"}]})
check("863: the weekly plan prompt carries it and says never contradict it", '"Rear Delt Flys"' in wp and "must never contradict it" in wp and "{{" not in wp)

# 610: cook-photo {{pantry}} with 30 long fridge names stays under 12,000 and keeps all 30 when they fit
p30_fit = [{"name": f"Item{i:02d}_" + "a" * 300, "status": "plenty", "cat": "produce"} for i in range(30)]
pv_fit = W.prompt_values("cook-photo", {"pantry": p30_fit, "note": "top shelf", "photopath": "/tmp/p.jpg"})
pa_fit = json.loads(pv_fit["pantry"])
check("610: cook-photo keeps all 30 long pantry items when they fit under 12000",
      len(pv_fit["pantry"]) <= 12000 and len(pa_fit) == 30 and pa_fit[0]["name"].startswith("Item00_") and pa_fit[-1]["name"].startswith("Item29_"),
      (len(pv_fit["pantry"]), len(pa_fit)))
p30_big = [{"name": f"Long{i:02d}_" + "b" * 500, "status": "low", "cat": "dairy"} for i in range(30)]
pv_big = W.prompt_values("cook-photo", {"pantry": p30_big, "note": "door", "photopath": "/tmp/p2.jpg"})
pa_big = json.loads(pv_big["pantry"])
check("610: cook-photo trims 30 oversized pantry items to valid JSON <= 12000 keeping the first items",
      len(pv_big["pantry"]) <= 12000 and 0 < len(pa_big) < 30 and pa_big[0]["name"].startswith("Long00_") and pa_big[-1]["name"].startswith(f"Long{len(pa_big)-1:02d}_"),
      (len(pv_big["pantry"]), len(pa_big)))
filled_photo = W.fill(W.read_prompt("cook-photo"), pv_big)
check("610: filled cook-photo prompt carries trimmed pantry JSON and leaves no placeholders",
      "{{" not in filled_photo and "Long00_" in filled_photo and "Long29_" not in filled_photo, len(filled_photo))

# 644: pc summarize Tagalog line names next week/lesson and waiting newer weeks (from weekSummary file and target event)
_p644_old = W.PROGRESS
W.PROGRESS = os.path.join(TMP, "p644")
try:
    os.makedirs(W.PROGRESS, exist_ok=True)
    # (a) Fallback from tagalog-week-*.json (weeklySummary without pace field): week 2 lesson 7 next, week 3 waiting
    _done644 = [f"2026-11-18/{i}" for i in range(1, 8)] + [f"2026-11-25/{i}" for i in range(1, 7)]
    W.save_tagalog_week({"app": "wellness-tagalog-summary", "lessonsDone": _done644, "packs": ["2026-11-18", "2026-11-25", "2026-12-02"]})
    W.save_events([{"id": "tl/p644-1", "at": "2026-12-08T10:00:00-04:00", "part": "tagalog", "kind": "review", "data": {"tl": "opo", "right": True}}])
    _tline1 = [l for l in W.summarize(7, datetime.date(2026, 12, 8)).splitlines() if l.startswith("- tagalog:")][0]
    check("644: Tagalog summary names next week/lesson and waiting week from weekSummary",
          "next: week 2 lesson 7; week 3 waiting" in _tline1, _tline1)
    # Even with no Tagalog activity in the window, the summary still reports pace from weekSummary
    W.save_events([{"id": "faith/p644-1", "at": "2026-12-20T10:00:00-04:00", "part": "faith", "kind": "day-done", "text": "Day 1"}])
    _tline_quiet = [l for l in W.summarize(7, datetime.date(2026, 12, 20)).splitlines() if l.startswith("- tagalog:")][0]
    check("644: quiet Tagalog window still shows next week/lesson and waiting week",
          _tline_quiet == "- tagalog: nothing; next: week 2 lesson 7; week 3 waiting", _tline_quiet)
    # (b) Phone daily target event overrides file and updates cleanly (multiple waiting weeks, latest week, all done)
    W.save_events([{"id": "tagalog/pace/2026-12-08/2026-11-25/7/w2.3.4", "at": "2026-12-08T12:00:00-04:00", "part": "tagalog", "kind": "target",
                    "data": {"allDone": False, "nextPack": "2026-11-25", "nextWeek": 2, "nextLesson": 7, "waiting": 2, "waitingWeeks": [3, 4]}}])
    _tline2 = [l for l in W.summarize(7, datetime.date(2026, 12, 8)).splitlines() if l.startswith("- tagalog:")][0]
    check("644: multiple waiting weeks formatted cleanly and target not counted as activity kind",
          "next: week 2 lesson 7; 2 newer weeks waiting (weeks 3, 4)" in _tline2 and "target" not in _tline2, _tline2)
    W.save_events([{"id": "tagalog/pace/2026-12-08/done/3", "at": "2026-12-08T12:00:00-04:00", "part": "tagalog", "kind": "target",
                    "data": {"allDone": True, "weeks": 3, "waiting": 0, "waitingWeeks": []}}])
    _tline3 = [l for l in W.summarize(7, datetime.date(2026, 12, 8)).splitlines() if l.startswith("- tagalog:")][0]
    check("644: all lessons done reported cleanly and replaces prior daily target",
          "all lessons done (3 weeks)" in _tline3 and "waiting" not in _tline3
          and len([e for e in W.read_day("2026-12-08") if e.get("part") == "tagalog" and e.get("kind") == "target"]) == 1, _tline3)
finally:
    W.PROGRESS = _p644_old

# 663: cook-chat keeps cooked fridge leftovers in plandata (and ahead of large arrays if trimmed)
_ck663 = ["Tinolang manok: 3 servings, made 2026-12-08, eat by 2026-12-11"]
_pv663 = W.prompt_values("cook-chat", {"today": "2026-12-09", "week": big_week, "cooked": _ck663,
                                      "pantry": [{"name": "p" * 500}] * 40,
                                      "messages": [{"who": "him", "text": "What should we eat tonight?"}]})
_pd663 = json.loads(_pv663["plandata"])
check("663: cook-chat plandata preserves cooked ahead of pantry when fitted",
      _pd663.get("cooked") == _ck663 and "pantry" not in _pd663, _pd663.get("cooked"))
_pr663 = W.prompt_for("cook-chat", {"today": "2026-12-09", "cooked": _ck663, "messages": [{"who": "him", "text": "hi"}]})
check("663: cook-chat filled prompt includes cooked fridge leftovers",
      _ck663[0] in _pr663[0], _pr663[0])
# 687: cooked food past its eat-by goes along as cookedOld (never to plan), and the prompt says what to do with it
_old687 = ["Adobo: made 2026-12-04, past its eat-by 2026-12-07 (don’t plan it)"]
_pr687 = W.prompt_for("cook-chat", {"today": "2026-12-09", "cooked": _ck663, "cookedOld": _old687, "messages": [{"who": "him", "text": "hi"}]})
check("687: cook-chat prompt carries cookedOld and the rule for it",
      _old687[0] in _pr687[0] and "`cookedOld`" in _pr687[0] and "never plan it" in _pr687[0], _pr687[0][-600:])

# 789: cooked food he froze goes along as `frozen`, and the prompt says how to plan it (From the freezer, thaw the day before)
_fz789 = ["Pork adobo: 3 servings, frozen 2026-12-10"]
_pr789 = W.prompt_for("cook-chat", {"today": "2026-12-14", "frozen": _fz789, "messages": [{"who": "him", "text": "hi"}]})
check("789: cook-chat prompt carries frozen cooked food and the rule for it",
      _fz789[0] in _pr789[0] and "`frozen`" in _pr789[0] and "From the freezer: <dish>" in _pr789[0] and "thaw the day before" in _pr789[0], _pr789[0][-600:])

# 692: cookSmaller (he chose ¾ size) goes along, and the prompt says the app shrinks amounts itself
_pr692 = W.prompt_for("cook-chat", {"today": "2026-12-09", "cookSmaller": True, "messages": [{"who": "him", "text": "hi"}]})
check("692: cook-chat prompt carries cookSmaller and says not to shrink amounts",
      '"cookSmaller": true' in _pr692[0] and "`cookSmaller`" in _pr692[0] and "never pre-scale or shrink" in _pr692[0], _pr692[0][-600:])
check("700: cook-chat prompt says a fromFridge meal already eats a serving", "`fromFridge: true`" in _pr692[0], "")
check("716: cook-chat prompt points him to the Week page's ¾ size switch", "Cook ¾ size" in _pr692[0] and "Back to full size" in _pr692[0], "")

# a backup PC (WELLNESS_BACKUP) shares the folder through Google Drive: it writes only its own files, never the main
# PC's, and both PCs read all of them (30 Dec 2026)
def _tree():
    out = {}
    for r_, _, fs in os.walk(W.PROGRESS):
        for f_ in fs:
            if "claude-work" in r_: continue
            q_ = os.path.join(r_, f_)
            with open(q_, "rb") as fh: out[os.path.relpath(q_, W.PROGRESS).replace("\\", "/")] = fh.read()
    return out
_day = (datetime.date.today() - datetime.timedelta(days=3)).isoformat()
_e = lambda i, hh, **k: dict({"id": i, "at": f"{_day}T{hh}:00:00-04:00", "part": "calm", "kind": "session", "data": {"mins": 5}}, **k)
W.save_events([_e("bk/1", "08"), _e("bk/t1", "08", part="cook", kind="target", data={"n": 1})])
_before = _tree()
_was, W.BACKUP = W.BACKUP, "home-lab"
_n = W.save_events([_e("bk/1", "08"), _e("bk/2", "10"), _e("bk/t2", "11", part="cook", kind="target", data={"n": 2})])
check("backup PC: saves only what the main PC's file doesn't have", _n == 2, _n)
W.save_events([_e("bk/t3", "12", part="cook", kind="target", data={"n": 3})])
W.save_tagalog_week({"lessonsDone": [], "pace": {"from": "backup"}})
W.Jobs.remember("weekly-plan", {}, {"headline": "x"}); W.Jobs.remember("coach-grade", {}, {"score": 1})
_after = _tree()
check("backup PC: the main PC's files are untouched", all(_after.get(k) == v for k, v in _before.items()), [k for k in _before if _after.get(k) != _before[k]])
_newf = sorted(set(_after) - set(_before))
check("backup PC: every new file is its own", len(_newf) == 4 and all(".home-lab.json" in k for k in _newf), _newf)
check("backup PC: its own older target is replaced", b"bk/t2" not in _after[f"activity/{_day}.home-lab.jsonl"] and b"bk/t3" in _after[f"activity/{_day}.home-lab.jsonl"])
check("a week with files from both PCs: the one written last", W._tagalog_pace_from_week_file() == {"from": "backup"}, W._tagalog_pace_from_week_file())
W.BACKUP = _was
_main = f"activity/{_day}.jsonl"
W.save_events([_e("bk/2", "10"), _e("bk/3", "09")])
check("main PC: sees the backup's events, adds only new ones, to its own file",
      _tree()[f"activity/{_day}.home-lab.jsonl"] == _after[f"activity/{_day}.home-lab.jsonl"] and b"bk/3" in _tree()[_main] and b"bk/2" not in _tree()[_main])
with open(os.path.join(W.PROGRESS, "activity", _day + " (1).jsonl"), "w", encoding="utf-8") as f: f.write(json.dumps(_e("bk/4", "13")) + "\n")
_ids = [e["id"] for e in W.read_day(_day) if e["id"].startswith("bk/")]
check("a day is read from every file, in time order, each event once (a Drive conflict copy too)", _ids == ["bk/1", "bk/t1", "bk/3", "bk/2", "bk/t3", "bk/4"], _ids)
for k in _newf + [f"activity/{_day} (1).jsonl"]: os.remove(os.path.join(W.PROGRESS, k))

# forget
W.main(["x", "forget"])
st, o, _ = req("GET", "/v1/health", token=token)
check("forget unpairs", st == 401, st)

print("all passed" if not fails else f"{fails} failed")
sys.exit(1 if fails else 0)
