#!/usr/bin/env python3
"""CI-only synthetic WebView isolation acceptance. Never run on a physical device."""
import argparse, contextlib, http.server, json, os, pathlib, queue, re, shutil
import ssl, subprocess, tempfile, threading, time, sys, xml.etree.ElementTree as ET
ROOT = pathlib.Path(__file__).resolve().parents[1]
PKG = "online.silentbot.multiprofile.qa"
ORIG = "online.silentbot.multiprofile"
NS = "http://schemas.android.com/apk/res/android"
ANDROID = pathlib.Path(os.environ.get("ANDROID_HOME", os.environ.get("ANDROID_SDK_ROOT", "/invalid")))
ADB = str(ANDROID / "platform-tools" / "adb")

def cmd(*args):
    try:
        return subprocess.run([str(x) for x in args], check=True,text=True,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=150).stdout
    except subprocess.CalledProcessError as exc:
        raise RuntimeError("QA command failed: "+str(args[0])+"\n"+(exc.stdout or "")) from exc
def adb(*args): return cmd(ADB,*args).strip()
def put(path,text):
    path.parent.mkdir(parents=True,exist_ok=True)
    path.write_text(text,encoding="utf-8")

def prepare_keys(work):
    cmd("openssl","req","-x509","-newkey","rsa:2048","-nodes","-days","2",
        "-subj","/CN=SilentBot isolated QA CA","-addext","basicConstraints=critical,CA:TRUE",
        "-keyout",work/"ca.key","-out",work/"qa_ca.pem")
    cmd("openssl","req","-newkey","rsa:2048","-nodes","-subj","/CN=localhost",
        "-keyout",work/"leaf.key","-out",work/"leaf.csr")
    put(work/"leaf.ext","subjectAltName=DNS:localhost,IP:127.0.0.1\nbasicConstraints=critical,CA:FALSE\nextendedKeyUsage=serverAuth\n")
    cmd("openssl","x509","-req","-in",work/"leaf.csr","-CA",work/"qa_ca.pem",
        "-CAkey",work/"ca.key","-CAcreateserial","-days","2","-extfile",work/"leaf.ext","-out",work/"leaf.pem")
    cmd("openssl","verify","-CAfile",work/"qa_ca.pem","-verify_hostname","localhost",work/"leaf.pem")
    cmd("openssl","verify","-CAfile",work/"qa_ca.pem","-verify_ip","127.0.0.1",work/"leaf.pem")
    cmd("keytool","-genkeypair","-keystore",work/"qa.jks","-storepass","test-only-pass",
        "-keypass","test-only-pass","-alias","qa","-keyalg","RSA","-validity","2","-dname","CN=CI only")

def build(work,platform,tools,source,assets):
    work.mkdir(parents=True)
    ET.register_namespace("android",NS)
    manifest=ET.parse(source/"AndroidManifest.xml")
    m=manifest.getroot()
    if m.get("package")!=ORIG: raise AssertionError("Unexpected app package")
    m.set("package",PKG)
    app=m.find("application")
    app.set("{"+NS+"}networkSecurityConfig","@xml/qa_network_security")
    app.set("{"+NS+"}label","Silent MultiProfile QA ONLY")
    for activity in app.findall("activity"):
        name=activity.get("{"+NS+"}name")
        if not name or not name.startswith("."): raise AssertionError("unexpected activity name")
        activity.set("{"+NS+"}name",ORIG+name)
        affinity=activity.get("{"+NS+"}taskAffinity")
        if affinity is not None:
            if not re.fullmatch(re.escape(ORIG)+r"\.slot[1-5]",affinity):
                raise AssertionError("unexpected production task affinity")
            activity.set("{"+NS+"}taskAffinity",PKG+affinity[len(ORIG):])
    manifest.write(work/"AndroidManifest.xml",encoding="utf-8",xml_declaration=True)
    shutil.copytree(source/"src",work/"src")
    f=work/"src"/"Navigation.java"
    t=f.read_text(encoding="utf-8")
    # Fixture-only origin/authority substitution. Refuse source drift and all nonfixture hosts/ports.
    replacements = (
        ('static final String HOST = "multiprofile.silentbot.online";',
         'static final String HOST = "127.0.0.1";'),
        ('"https://" + HOST + "/login"', '"https://" + HOST + ":8443/login"'),
        ('"https://" + HOST + route', '"https://" + HOST + ":8443" + route'),
        ('uri.getPort() != -1 && uri.getPort() != 443',
         'uri.getPort() != 8443 || (!"127.0.0.1".equals(host) && !"localhost".equalsIgnoreCase(host))'),
        ('host + (uri.getPort() == 443 ? ":443" : "")', 'host + ":8443"'),
    )
    for old,new in replacements:
        if t.count(old)!=1: raise AssertionError("QA-only fixture authority substitution failed: "+old)
        t=t.replace(old,new)
    put(f,t)
    put(work/"res"/"xml"/"qa_network_security.xml",'''<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted="false"><trust-anchors><certificates src="@raw/qa_ca"/></trust-anchors></base-config>
</network-security-config>''')
    raw=work/"res"/"raw";raw.mkdir();shutil.copyfile(assets/"qa_ca.pem",raw/"qa_ca.pem")
    icon=work/"res"/"drawable-xxxhdpi";icon.mkdir()
    shutil.copyfile(source.parent/"public"/"icon-192.png",icon/"portal_icon.png")
    aapt=tools/"aapt2"; androidjar=platform/"android.jar"
    cmd(aapt,"compile","--dir",work/"res","-o",work/"resources.zip")
    cmd(aapt,"link","-o",work/"resources.apk","-I",androidjar,"--manifest",work/"AndroidManifest.xml",work/"resources.zip")
    classes=work/"classes";classes.mkdir();dex=work/"dex";dex.mkdir()
    cmd("javac","--release","8","-encoding","UTF-8","-classpath",androidjar,"-d",classes,*sorted((work/"src").glob("*.java")))
    cmd("jar","cf",work/"classes.jar","-C",classes,".")
    cmd("java","-cp",tools/"lib"/"d8.jar","com.android.tools.r8.D8","--release","--lib",androidjar,
        "--min-api","28","--output",dex,work/"classes.jar")
    cmd("jar","uf",work/"resources.apk","-C",dex,"classes.dex")
    cmd(tools/"zipalign","-p","4",work/"resources.apk",work/"aligned.apk")
    apk=work/"QA-ONLY.apk"
    cmd(tools/"apksigner","sign","--ks",assets/"qa.jks","--ks-pass","pass:test-only-pass",
        "--key-pass","pass:test-only-pass","--out",apk,work/"aligned.apk")
    cmd(tools/"apksigner","verify",apk)
    if "package: name='"+PKG+"'" not in cmd(aapt,"dump","badging",apk): raise AssertionError("Not QA package")
    return apk

class Fixture(http.server.ThreadingHTTPServer):
    def __init__(self,work):
        super().__init__(("127.0.0.1",0),Handler)
        self.events=queue.Queue()
        self.portal_events=queue.Queue()
        self.stage=None
        self.lock=threading.Lock()
        ctx=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        ctx.load_cert_chain(work/"leaf.pem",work/"leaf.key")
        self.socket=ctx.wrap_socket(self.socket,server_side=True)
    def control(self,stage):
        with self.lock: self.stage=dict(stage)
    def getstage(self):
        with self.lock: return dict(self.stage) if self.stage else None

class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def respond(self,body):
        b=body.encode("utf-8")
        self.send_response(200);self.send_header("Content-Type","text/html; charset=utf-8")
        self.send_header("Cache-Control","no-store")
        self.send_header("Content-Security-Policy","default-src 'none'; script-src 'unsafe-inline'; connect-src 'self'; style-src 'unsafe-inline'")
        self.send_header("Content-Length",str(len(b)));self.end_headers();self.wfile.write(b)
    def do_GET(self):
        host=self.headers.get("Host","")
        if self.path=="/login" and host=="127.0.0.1:8443":
            stage=self.server.getstage()
            if not stage: return self.send_error(409)
            data=json.dumps(stage)
            self.respond('''<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
<style>html,body{margin:0;width:100%;height:100%;background:#10182b}#open-fixture{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:#16436a;color:white;font:bold 30px sans-serif;text-align:center;text-decoration:underline}#open-fixture:focus{outline:4px solid #b4daff;outline-offset:-8px}</style><a id="open-fixture" aria-label="Open fixture" tabindex="0" autofocus href="https://localhost:8443/probe">Open fixture</a>
<script>
const stage = '''+data+''';
const priorCookie=(document.cookie.match(/(?:^|;\\s*)qa_portal=([^;]*)/)||[])[1]||null;
const priorStorage=localStorage.getItem("qa_portal");
if(stage.portalWrite){
    document.cookie="qa_portal="+stage.portalWrite+"; Path=/; Max-Age=3600; Secure; SameSite=Strict";
    localStorage.setItem("qa_portal",stage.portalWrite);
}
const fixtureLink=document.getElementById("open-fixture");fixtureLink.focus({preventScroll:true});
fetch("/portal-report",{method:"POST",headers:{"Content-Type":"application/json"},
 body:JSON.stringify({id:stage.id,priorCookie,priorStorage,afterStorage:localStorage.getItem("qa_portal"),fixtureLinkFocused:document.activeElement===fixtureLink})});
</script>''')
        elif self.path in ("/probe","/probe-next") and host=="localhost:8443":
            stage=self.server.getstage()
            if not stage: return self.send_error(409)
            print("Controlled HTTPS preview reached",stage["id"],flush=True)
            data=json.dumps(stage)
            self.respond('''<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
<h1>Controlled local profile fixture</h1><p id="result">Checking</p><script>
const stage = '''+data+''';
const priorCookie=(document.cookie.match(/(?:^|;\\s*)qa_slot=([^;]*)/)||[])[1]||null;
const priorStorage=localStorage.getItem("qa_slot");
if(stage.write!==null){
    document.cookie="qa_slot="+stage.write+"; Path=/; Max-Age=3600; Secure; SameSite=Strict";
    localStorage.setItem("qa_slot",stage.write);
}
fetch("/report",{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({id:stage.id,priorCookie,priorStorage,afterStorage:localStorage.getItem("qa_slot")})})
    .then(r=>{if(!r.ok)throw Error("report");document.querySelector("#result").textContent="Report sent";})
    .catch(()=>document.querySelector("#result").textContent="Report failed");
</script>''')
        else: self.send_error(404)
    def do_POST(self):
        host=self.headers.get("Host")
        portal=self.path=="/portal-report" and host=="127.0.0.1:8443"
        preview=self.path=="/report" and host=="localhost:8443"
        if not (portal or preview): return self.send_error(404)
        try:
            n=int(self.headers["Content-Length"])
            if not 0<n<=4000: raise ValueError("size")
            report=json.loads(self.rfile.read(n))
            report["headerCookie"]=dict(part.strip().split("=",1) for part in self.headers.get("Cookie","").split(";") if "=" in part).get("qa_portal" if portal else "qa_slot")
            (self.server.portal_events if portal else self.server.events).put(report)
        except (ValueError,KeyError,TypeError): return self.send_error(400)
        self.respond("OK")

def ui_tree():
    adb("shell","uiautomator","dump","/sdcard/silent-qa-window.xml")
    return ET.fromstring(adb("exec-out","cat","/sdcard/silent-qa-window.xml"))

def valid_bounds(node):
    b=list(map(int,re.findall(r"\d+",node.get("bounds",""))))
    return b if len(b)==4 and b[2]>b[0] and b[3]>b[1] else None

def tap_bounds(b):
    adb("shell","input","tap",str((b[0]+b[2])//2),str((b[1]+b[3])//2))

def matches_label(node,expected):
    values=(node.get("text",""),node.get("content-desc",""))
    if expected=="Open fixture":
        return any(re.fullmatch(r"Open fixture(?:,\s*Link)?",v.strip(),re.IGNORECASE) for v in values)
    if expected=="Don't allow":
        return any(v.strip().replace("\u2019","'").casefold()==expected.casefold() for v in values)
    if expected in ("Save","Return to portal"):
        return any(v.strip().casefold()==expected.casefold() for v in values)
    return expected in values

def action_node(tree,expected):
    nodes=[n for n in tree.iter("node") if matches_label(n,expected) and valid_bounds(n)]
    clickable=[n for n in nodes if n.get("clickable")=="true" and n.get("enabled")!="false"]
    # Android WebView often exposes the one anchor twice: clickable parent plus nonclickable text child.
    # Prefer a unique actionable node, never tap an ambiguous parent/text pair or an ambiguous control.
    if len(clickable)==1: return clickable[0]
    if clickable or expected=="Open fixture": return None
    return nodes[0] if len(nodes)==1 else None

def self_test_action_node():
    tree=ET.fromstring('''<hierarchy>
    <node class="android.view.View" clickable="true" focused="true" text="Open fixture" bounds="[0,261][1080,2338]">
      <node class="android.widget.TextView" clickable="false" text="Open fixture" bounds="[322,1250][761,1347]"/>
    </node></hierarchy>''')
    selected=action_node(tree,"Open fixture")
    assert selected is not None and valid_bounds(selected)==[0,261,1080,2338]
    duplicate=ET.fromstring('''<hierarchy><node clickable="true" text="Open fixture" bounds="[0,0][10,10]"/><node clickable="true" text="Open fixture" bounds="[10,10][20,20]"/></hierarchy>''')
    assert action_node(duplicate,"Open fixture") is None
    textonly=ET.fromstring('''<hierarchy><node clickable="false" text="Open fixture" bounds="[0,0][10,10]"/></hierarchy>''')
    assert action_node(textonly,"Open fixture") is None
    native=ET.fromstring('''<hierarchy><node clickable="false" text="Local profile 1" bounds="[0,0][10,10]"/></hierarchy>''')
    assert action_node(native,"Local profile 1") is not None
    print("PASS reproduced WebView parent/text duplicate selection and ambiguity rejection (synthetic matcher)",flush=True)

def portal_foreground():
    activities=adb("shell","dumpsys","activity","activities")
    return any((PKG+"/"+ORIG+".MainActivity") in l and
               ("topResumedActivity" in l or "mResumedActivity" in l or "ResumedActivity" in l)
               for l in activities.splitlines())

def safe_ui_summary(tree):
    if tree is None: return "no readable UI tree"
    rows=[]
    for node in tree.iter("node"):
        cls=node.get("class","")
        if not cls.startswith("android."): cls="<other>"
        b=valid_bounds(node)
        vals=[]
        for key in ("text","content-desc"):
            v=node.get(key,"").strip()
            if not v: continue
            safe=re.fullmatch(r"(Open fixture(?:,\s*Link)?|Local profile [1-5]|Close|Profiles|Back|Reload|Menu|Cancel|Choose a persistent device-only profile|Silent MultiProfile(?: QA ONLY)?|Report sent|Checking|Controlled local profile fixture|Local browser profiles|Configure local profile [1-5]|Open local profile [1-5]|Local profile name|Local profile HTTPS homepage|External HTTPS address|QA-Slot-1|Saved homepage • localhost|Save|Return to portal|Go|Forward|Profile save notifications (?:on|off)|Enable profile save notifications|Disable profile save notifications|Allow|Don.t allow)",v,re.I)
            vals.append(v if safe else "<redacted "+str(len(v))+" chars>")
        if b and (vals or cls=="android.webkit.WebView" or node.get("focused")=="true"):
            rows.append({"class":cls,"bounds":b,"labels":vals,"focused":node.get("focused"),"clickable":node.get("clickable")})
        if len(rows)>=50: break
    return json.dumps(rows)

def locate_and_tap(expected,timeout=35,fixture_report=None):
    deadline=time.monotonic()+timeout
    tree=None
    while time.monotonic()<deadline:
        try:
            tree=ui_tree()
            node=action_node(tree,expected)
            if node is not None:
                if expected=="Open fixture":
                    if not fixture_report or not portal_foreground():
                        raise AssertionError("Fixture activation requires reported QA portal foreground")
                    print("Activating unique clickable fixture link",valid_bounds(node),flush=True)
                tap_bounds(valid_bounds(node));return
        except (RuntimeError,ET.ParseError): pass
        time.sleep(1)
    print("UI diagnostic",expected,safe_ui_summary(tree),flush=True)
    if expected=="Open fixture" and fixture_report and fixture_report.get("fixtureLinkFocused") is True:
        # Portal report proves the synthetic HTTPS page rendered and focused its one real anchor.
        # Ensure the actual QA MainActivity is the foreground activity before sending user input.
        if not portal_foreground(): raise AssertionError("QA portal is not foreground for fixture activation")
        webviews=[] if tree is None else [n for n in tree.iter("node")
                 if n.get("class")=="android.webkit.WebView" and n.get("package")==PKG and valid_bounds(n)]
        if len(webviews)==1:
            # The only fixture link fills the entire native WebView. Real tap, not intent injection.
            print("Activating full-viewport fixture link using unique WebView bounds",flush=True)
            tap_bounds(valid_bounds(webviews[0]));return
        # Prior emulator evidence showed focused Enter did not activate this link.
        # Do not repeat the known ineffective action or inject an intent. Fail with observed diagnostics.
    raise AssertionError("UI control not found: "+expected)


def close_and_wait(timeout=30):
    # A tap only queues UI input. Wait until the preview has actually closed and the portal resumes.
    # Candidate Close flushes cookies synchronously before finish(); only then can a force-stop follow.
    locate_and_tap("Close")
    deadline=time.monotonic()+timeout
    while time.monotonic()<deadline:
        if portal_foreground():
            print("PASS controlled Close returned to QA portal before restart",flush=True)
            return
        time.sleep(.5)
    try: tree=ui_tree()
    except (RuntimeError,ET.ParseError): tree=None
    print("Controlled Close diagnostic",safe_ui_summary(tree),flush=True)
    raise AssertionError("controlled Close did not return to QA portal")

def await_ui_label(label,timeout=25):
    deadline=time.monotonic()+timeout
    tree=None
    while time.monotonic()<deadline:
        try:
            tree=ui_tree()
            if any(matches_label(n,label) and valid_bounds(n) for n in tree.iter("node")): return
        except (RuntimeError,ET.ParseError): pass
        time.sleep(.5)
    print("Missing native workspace UI",label,safe_ui_summary(tree),flush=True)
    raise AssertionError("native workspace label not shown: "+label)

def replace_input(label,text):
    # Actual synthetic UI typing, not a WebView JavaScript bridge.
    locate_and_tap(label)
    adb("shell","input","keyevent","KEYCODE_MOVE_END")
    adb("shell","input","keyevent",*(["KEYCODE_DEL"]*64))
    adb("shell","input","text",text)
    await_ui_label(text)

def run(work,apk,baseline=None,diagnose_abrupt_stop=False):
    if adb("shell","getprop","ro.kernel.qemu")!="1": raise AssertionError("refusing physical device")
    if PKG in adb("shell","pm","list","packages",PKG): raise AssertionError("QA package already installed")
    server=Fixture(work);thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
    installed=False;reverse=False
    try:
        if "tcp:8443" in adb("reverse","--list"): raise AssertionError("existing reverse mapping")
        adb("reverse","tcp:8443","tcp:"+str(server.server_port));reverse=True
        adb("install",baseline or apk);installed=True
        def report_for(events,stage):
            deadline=time.monotonic()+45
            while time.monotonic()<deadline:
                try: report=events.get(timeout=max(.1,deadline-time.monotonic()))
                except queue.Empty: break
                if report.get("id")==stage: return report
            try: tree=ui_tree()
            except (RuntimeError,ET.ParseError): tree=None
            print("Missing controlled HTTPS stage",stage,safe_ui_summary(tree),flush=True)
            raise AssertionError("missing controlled HTTPS stage "+stage)
        def verify_portal(stage,prior,after):
            report=report_for(server.portal_events,stage)
            if (report.get("priorCookie"),report.get("priorStorage"),report.get("headerCookie"),report.get("afterStorage"))!=(prior,prior,after,after):
                raise AssertionError("portal storage mismatch: "+json.dumps(report))
            return report
        if baseline:
            stage={"id":"baseline-shared","write":"legacy-shared","portalWrite":"legacy-portal"}
            server.control(stage)
            adb("shell","am","start","-W","-n",PKG+"/"+ORIG+".MainActivity")
            portal_report=verify_portal(stage["id"],None,"legacy-portal")
            locate_and_tap("Open fixture",timeout=10,fixture_report=portal_report)
            report=report_for(server.events,stage["id"])
            if (report.get("priorCookie"),report.get("priorStorage"),report.get("headerCookie"),report.get("afterStorage"))!=(None,None,"legacy-shared","legacy-shared"):
                raise AssertionError("shared baseline marker mismatch")
            if not adb("shell","pidof",PKG+":preview"): raise AssertionError("legacy shared process missing")
            close_and_wait()
            adb("shell","am","force-stop",PKG)
            adb("install","-r",apk)  # same test key/QA application ID, increasing version.
            print("PASS signed synthetic baseline 10102 installed, portal/shared markers written, in-place upgrade to 10106",flush=True)
        def entry(stage,slot,expected,close=True,diagnostic=False):
            adb("shell","am","force-stop",PKG)
            server.control(stage)
            adb("shell","am","start","-W","-n",PKG+"/"+ORIG+".MainActivity")
            portal_expected="legacy-portal" if baseline else None
            portal_report=verify_portal(stage["id"],portal_expected,portal_expected)
            if baseline and stage["id"]=="write-1":
                print("PASS portal fixture cookie/localStorage survived in-place upgrade",flush=True)
            locate_and_tap("Open fixture",timeout=10,fixture_report=portal_report)
            locate_and_tap("Local profile "+str(slot))
            report=report_for(server.events,stage["id"])
            if diagnostic:
                # Hard-kill behavior is observational, not a durability promise. Only this slot's
                # old/new marker or absence is valid; never permit another slot's state.
                permitted=(None,"slot1","abrupt1")
                if report.get("priorCookie") not in permitted or report.get("priorStorage") not in permitted:
                    raise AssertionError("unexpected marker following abrupt termination")
                if report.get("afterStorage")!=report.get("priorStorage") or report.get("headerCookie")!=report.get("priorCookie"):
                    raise AssertionError("inconsistent abrupt-stop observation")
            else:
                if (report.get("priorCookie"),report.get("priorStorage"))!=(expected,expected):
                    raise AssertionError("wrong previous browser data: "+json.dumps(report))
                after=stage["write"] if stage["write"] is not None else expected
                if (report.get("afterStorage"),report.get("headerCookie"))!=(after,after):
                    raise AssertionError("wrong persisted browser data: "+json.dumps(report))
            if not adb("shell","pidof",PKG+":local_profile_"+str(slot)): raise AssertionError("missing isolated process")
            if close: close_and_wait()
            if diagnostic:
                print("DIAGNOSTIC abrupt-stop retention slot",slot,"cookie",report.get("priorCookie"),"localStorage",report.get("priorStorage"),flush=True)
            else:
                print("PASS",stage["id"],"slot",slot,"before",expected,"after",after,"controlledClose",close,flush=True)
            return report
        for slot in range(1,6):
            entry({"id":"write-"+str(slot),"write":"slot"+str(slot)},slot,None)
        adb("shell","am","force-stop",PKG)
        for slot in (5,4,2,1,3):
            entry({"id":"reopen-"+str(slot),"write":None},slot,"slot"+str(slot))
            adb("shell","am","force-stop",PKG)
        print("PASS all five normal Close/restart persistence stages; no hard-kill durability claim",flush=True)

        # New 10106 native manager UI, tested with no account or production credentials.
        portal_expected="legacy-portal" if baseline else None
        stage={"id":"manager-configure","write":None}
        adb("shell","am","force-stop",PKG)
        server.control(stage)
        adb("shell","am","start","-W","-n",PKG+"/"+ORIG+".MainActivity")
        verify_portal(stage["id"],portal_expected,portal_expected)
        locate_and_tap("Local browser profiles")
        locate_and_tap("Open local profile 1")
        await_ui_label("Local profile 1 | New page")
        stage={"id":"blank-go","write":None}
        server.control(stage)
        replace_input("External HTTPS address","https://localhost:8443/probe")
        locate_and_tap("Go")
        report=report_for(server.events,stage["id"])
        if tuple(report.get(k) for k in ("priorCookie","priorStorage","headerCookie","afterStorage"))!=("slot1",)*4:
            raise AssertionError("blank profile did not open real isolated browser")
        close_and_wait()
        locate_and_tap("Local browser profiles")
        locate_and_tap("Configure local profile 1")
        replace_input("Local profile name","QA-Slot-1")
        replace_input("Local profile HTTPS homepage","https://localhost:8443/probe")
        locate_and_tap("Save")
        await_ui_label("QA-Slot-1")
        await_ui_label("Saved homepage • localhost")
        locate_and_tap("Return to portal")
        # Prove the metadata survived process restart, then open a real isolated saved homepage.
        stage={"id":"manager-launch","write":None}
        adb("shell","am","force-stop",PKG)
        server.control(stage)
        adb("shell","am","start","-W","-n",PKG+"/"+ORIG+".MainActivity")
        verify_portal(stage["id"],portal_expected,portal_expected)
        locate_and_tap("Local browser profiles")
        await_ui_label("QA-Slot-1")
        await_ui_label("Saved homepage • localhost")
        locate_and_tap("Open local profile 1")
        report=report_for(server.events,stage["id"])
        if tuple(report.get(k) for k in ("priorCookie","priorStorage","headerCookie","afterStorage"))!=("slot1",)*4:
            raise AssertionError("native manager launched wrong storage profile")
        if not adb("shell","pidof",PKG+":local_profile_1"): raise AssertionError("native manager launched wrong process")
        print("PASS native profile rename and saved homepage persisted after restart; Open launched actual isolated slot 1",flush=True)

        # Explicit native address field and Go; actual fixture fetch verifies same WebView partition.
        stage={"id":"manager-go","write":None}
        server.control(stage)
        replace_input("External HTTPS address","https://localhost:8443/probe-next")
        locate_and_tap("Go")
        report=report_for(server.events,stage["id"])
        if tuple(report.get(k) for k in ("priorCookie","priorStorage","headerCookie","afterStorage"))!=("slot1",)*4:
            raise AssertionError("native Go lost isolated slot state")
        # History actions exercise actual native controls and visible destination, not a simulated state.
        locate_and_tap("Back")
        await_ui_label("https://localhost:8443/probe")
        locate_and_tap("Forward")
        await_ui_label("https://localhost:8443/probe-next")
        close_and_wait()
        print("PASS native address Go, Back, Forward and controlled Close retain actual isolated browser",flush=True)
        # Explicit opt-in from actual native controls; no permission grants via adb.
        locate_and_tap("Local browser profiles")
        await_ui_label("Profile save notifications off")
        locate_and_tap("Enable profile save notifications")
        locate_and_tap("Don't allow")
        await_ui_label("Profile save notifications off")
        def notification_posted():
            # Disposable emulator only. Inspect active record lines; never print other app data.
            result=adb("shell","cmd","notification","list")
            if "Unknown command" in result or "Exception" in result:
                raise AssertionError("Android active notification inspection unavailable")
            return any(("|"+PKG+"|42002|") in line for line in result.splitlines())
        if notification_posted(): raise AssertionError("notification posted after denial")
        locate_and_tap("Enable profile save notifications")
        locate_and_tap("Allow")
        await_ui_label("Profile save notifications on")
        locate_and_tap("Configure local profile 1")
        locate_and_tap("Save")
        await_ui_label("Profile save notifications on")
        deadline=time.monotonic()+15
        while time.monotonic()<deadline and not notification_posted(): time.sleep(.5)
        if not notification_posted(): raise AssertionError("explicitly enabled profile save did not post notification")
        locate_and_tap("Disable profile save notifications")
        await_ui_label("Profile save notifications off")
        deadline=time.monotonic()+15
        while time.monotonic()<deadline and notification_posted(): time.sleep(.5)
        if notification_posted(): raise AssertionError("disabling notifications did not clear active notice")
        locate_and_tap("Configure local profile 1")
        locate_and_tap("Save")
        await_ui_label("Profile save notifications off")
        if notification_posted(): raise AssertionError("notification posted after opt-out")
        locate_and_tap("Return to portal")
        print("PASS runtime Android permission denial/allow, local save notification, opt-out and cancellation",flush=True)

        # With actual five private Android tasks, retain each paused browser while switching.
        adb("shell","am","force-stop",PKG)
        pids={}
        prior="legacy-portal" if baseline else None
        for slot in range(1,6):
            stage={"id":"switch-"+str(slot),"write":None}
            server.control(stage)
            if slot==1:
                adb("shell","am","start","-W","-n",PKG+"/"+ORIG+".MainActivity")
            else:
                locate_and_tap("Reload")
            portal_report=verify_portal(stage["id"],prior,prior)
            locate_and_tap("Open fixture",timeout=10,fixture_report=portal_report)
            locate_and_tap("Local profile "+str(slot))
            report=report_for(server.events,stage["id"])
            if tuple(report.get(k) for k in ("priorCookie","priorStorage","headerCookie","afterStorage"))!=("slot"+str(slot),)*4:
                raise AssertionError("switch opened wrong persistent profile")
            pids[slot]=adb("shell","pidof",PKG+":local_profile_"+str(slot))
            if not pids[slot]: raise AssertionError("missing profile process on switch")
            locate_and_tap("Profiles")
            deadline=time.monotonic()+30
            while time.monotonic()<deadline and not portal_foreground(): time.sleep(.5)
            if not portal_foreground(): raise AssertionError("native Profiles switch did not restore portal task")
        tasks=adb("shell","dumpsys","activity","activities")
        for slot in range(1,6):
            if PKG+"/"+ORIG+".PreviewActivity$Profile"+str(slot) not in tasks:
                raise AssertionError("missing retained profile activity "+str(slot))
        # Resume existing slot, not a fresh task. Reload verifies the actual retained isolated browsing context.
        stage={"id":"switch-resume-1","write":None}
        server.control(stage)
        locate_and_tap("Reload")
        portal_report=verify_portal(stage["id"],prior,prior)
        locate_and_tap("Open fixture",timeout=10,fixture_report=portal_report)
        locate_and_tap("Local profile 1")
        await_ui_label("https://localhost:8443/probe")
        if adb("shell","pidof",PKG+":local_profile_1")!=pids[1]:
            raise AssertionError("slot 1 process was not retained on emulator")
        locate_and_tap("Reload")
        report=report_for(server.events,stage["id"])
        if tuple(report.get(k) for k in ("priorCookie","priorStorage","headerCookie","afterStorage"))!=("slot1",)*4:
            raise AssertionError("resumed slot 1 lost context")
        close_and_wait()
        print("PASS five retained Android task records, actual slot 1 process resume and controlled Close",flush=True)

        if diagnose_abrupt_stop:
            entry({"id":"abrupt-write","write":"abrupt1"},1,"slot1",close=False)
            # Deliberately terminate without pressing Close; distinguish from the release gate.
            adb("shell","am","force-stop",PKG)
            entry({"id":"abrupt-reopen","write":None},1,None,diagnostic=True)
        # Cleanup must also pass before success is reported.
    finally:
        failing=sys.exc_info()[0] is not None
        errors=[]
        if installed:
            try:
                if adb("uninstall",PKG)!="Success": raise AssertionError("QA uninstall failed")
            except Exception as error: errors.append(str(error))
        if reverse:
            try: adb("reverse","--remove","tcp:8443")
            except Exception as error: errors.append(str(error))
        server.shutdown();server.server_close();thread.join(timeout=5)
        if errors and not failing: raise AssertionError("QA cleanup failed: "+str(errors))
    print("PASS actual app entry, five isolated processes, cookies and localStorage across restart")

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--platform",default="android-36.1")
    parser.add_argument("--build-tools",default="36.0.0")
    parser.add_argument("--build-only",action="store_true")
    parser.add_argument("--baseline",type=pathlib.Path,help="Exact read-only baseline versionCode 10102 Android source")
    parser.add_argument("--self-test-action-node",action="store_true")
    parser.add_argument("--diagnose-abrupt-stop",action="store_true",help="Observe hard-kill retention separately; not a guarantee")
    opts=parser.parse_args()
    self_test_action_node()
    if opts.self_test_action_node: return
    with tempfile.TemporaryDirectory(prefix="silent-android-qa-") as d:
        work=pathlib.Path(d)
        platform=ANDROID/"platforms"/opts.platform
        tools=ANDROID/"build-tools"/opts.build_tools
        prepare_keys(work)
        version=ET.parse(ROOT/"AndroidManifest.xml").getroot().get("{"+NS+"}versionCode")
        if version!="10106": raise AssertionError("candidate versionCode must be 10106")
        apk=build(work/"candidate",platform,tools,ROOT,work)
        baseline=None
        if opts.baseline:
            src=opts.baseline.resolve()
            version=ET.parse(src/"AndroidManifest.xml").getroot().get("{"+NS+"}versionCode")
            if version!="10102": raise AssertionError("baseline versionCode must be 10102")
            baseline=build(work/"baseline",platform,tools,src,work)
        if not opts.build_only: run(work,apk,baseline,opts.diagnose_abrupt_stop)
        else: print("PASS isolated QA-only package build; no runtime claim")
if __name__=="__main__":main()
