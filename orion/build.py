"""Builds DoomBreaker-iPhone.zip, for Orion on iPhone, from ../chrome.

Run: python3 orion/build.py
Each replacement must match exactly once, so if chrome/ changes shape this
stops with an error instead of building something broken.
"""
import json, re, shutil, zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
C = HERE.parent / 'chrome'
P = HERE / 'build'
shutil.rmtree(P, ignore_errors=True)
P.mkdir()
shutil.copytree(C / 'icons', P / 'icons', ignore=shutil.ignore_patterns('.*'))
for f in ('popup.html', 'popup.css', 'engine.js'):
    shutil.copy(C / f, P / f)
r = lambda f: (C / f).read_text()
def sub(s,a,b):
    assert s.count(a)==1,(a,s.count(a)); return s.replace(a,b)
m=json.loads(r('manifest.json')); del m['background'],m['minimum_chrome_version']; m['version']='1.0.2'
json.dump(m,open(P / 'manifest.json', 'w'),indent=2)
get="const storeGet = (keys) => new Promise((ok) => chrome.storage.local.get(keys, (r) => ok(r ?? {})));\n"
p=r('popup.js')
p=sub(p,"\nconst $ =","\n"+get+"const $ =")
p=sub(p,"chrome.storage.local.get(['settings', 'state'])","storeGet(['settings', 'state'])")
(P / 'popup.js').write_text(p)
engine=re.sub(r'^export ','',r('engine.js'),flags=re.M); assert 'import ' not in engine
bg=r('background.js'); h=bg[bg.index('async function handle'):]
h=sub(h,'handle(msg, sender)','handle(msg)')
h=sub(h,"chrome.storage.local.get(['settings', 'state'])","storeGet(['settings', 'state'])")
h=sub(h,"if (leave && sender.tab) await chrome.tabs.update(sender.tab.id, { url: 'chrome://newtab/' });","if (leave) leaving = true;")
h=sub(h,"await chrome.storage.local.set({ state });","await new Promise((ok) => chrome.storage.local.set({ state }, ok));\n    if (leaving) location.replace('about:blank');")
h=sub(h,"let shown = null;","let shown = null;\n  let leaving = false;")
badge='''
// Shows a problem on the page, since a phone has no console to look at.
function badge(text) {
  const put = () => {
    document.getElementById('doom-breaker-badge')?.remove();
    const b = document.createElement('div');
    b.id = 'doom-breaker-badge';
    b.textContent = text;
    b.style.cssText = 'position:fixed;left:12px;right:12px;bottom:90px;z-index:2147483647;padding:12px;border-radius:12px;background:#2A8040;color:#fff;font:16px system-ui;text-align:center';
    document.documentElement.append(b);
    setTimeout(() => b.remove(), 8000);
  };
  if (document.documentElement) put(); else addEventListener('DOMContentLoaded', put);
}
const fail = (e) => badge(`Doom Breaker error: ${e?.message ?? e}`);
let queue = Promise.resolve();
'''
c=r('content.js')
c=sub(c,"""  const sheet = new CSSStyleSheet();
  sheet.replaceSync(CSS);
  shadow.adoptedStyleSheets = [sheet];""","""  try {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(CSS);
    shadow.adoptedStyleSheets = [sheet];
  } catch {
    shadow.append(Object.assign(document.createElement('style'), { textContent: CSS }));
  }""")
c=sub(c,"return await chrome.runtime.sendMessage({ site, ...msg });","const job = queue.then(() => handle({ site, ...msg }));\n      queue = job.catch(() => {});\n      return await job;")
c=sub(c,"    } catch {\n      // The extension","    } catch (e) {\n      fail(e);\n      // The extension")
c=sub(c,"document.hasFocus()","true")
c=sub(c,"    if (watched) show(v);","    try { if (watched) show(v); } catch (e) { fail(e); }")
i=c.index("  chrome.storage.onChanged"); 
c=c[:i]+"""  let known = null;
  async function readSettings() {
    const { settings } = await storeGet('settings');
    const text = JSON.stringify(settings?.sites ?? []);
    if (text !== known) { known = text; applySettings(settings); }
  }
  readSettings().catch(fail);
  setInterval(() => readSettings().catch(() => {}), 2000);
})();
"""
(P / 'content.js').write_text("// Built from the Chrome version for phones: everything runs in the page, with no background script.\n(() => {\n"+get+engine+badge+h+c+"})();\n")

with zipfile.ZipFile(HERE / 'DoomBreaker-iPhone.zip', 'w', zipfile.ZIP_DEFLATED) as z:
    for f in sorted(P.rglob('*')):
        if f.is_file():
            # A fixed date, so the zip only changes when its contents do.
            z.writestr(zipfile.ZipInfo(str(f.relative_to(P)), (2026, 1, 1, 0, 0, 0)), f.read_bytes(), zipfile.ZIP_DEFLATED)
print('Built orion/DoomBreaker-iPhone.zip')
