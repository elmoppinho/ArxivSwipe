import json, tempfile, shutil, threading, functools
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
with tempfile.TemporaryDirectory() as tmp:
 root=Path(tmp)/'site'; shutil.copytree(ROOT,root); data=root/'data'; data.mkdir(exist_ok=True)
 (data/'index.json').write_text('{"days":[]}'); (data/'network.json').write_text('{"direct":[],"second":[]}'); (data/'publications.json').write_text('{"entries":[]}')
 h={'result':'ok','event':'workflow_dispatch','finishedAt':'2026-12-10T07:25:00Z','runId':'123','feeds':{c:{'ok':True,'date':'2026-12-10','count':1} for c in ['math.AP','math.FA','math-ph','math.SP']}}
 (data/'sync-status.json').write_text(json.dumps(h))
 server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(root)));threading.Thread(target=server.serve_forever,daemon=True).start()
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage']);ctx=browser.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True);page=ctx.new_page();page.goto(f'http://127.0.0.1:{server.server_port}/',timeout=8000);page.wait_for_function('window.arxivBootOK && !busy',timeout=15000)
   assert '#123' in page.evaluate('digestStatus');page.evaluate('navigator.serviceWorker.ready');page.wait_for_function('!!navigator.serviceWorker.controller',timeout=15000)
   page.evaluate("state.grants=[{id:'safe',title:'Keep this'}];save()");page.locator('#sync').click();h.update(runId='124',finishedAt='2026-12-10T07:30:00Z');(data/'sync-status.json').write_text(json.dumps(h));page.evaluate('window.dispatchEvent(new Event("focus"))');page.wait_for_function('digestStatus.includes("#124")',timeout=15000)
   page.locator('#close').click();page.reload();page.wait_for_function('window.arxivBootOK && !busy',timeout=15000);assert '#124' in page.evaluate('digestStatus');assert page.evaluate('state.grants[0].id')=='safe';ctx.set_offline(True);page.reload();page.wait_for_function('window.arxivBootOK && !busy',timeout=15000);assert page.evaluate('state.grants[0].id')=='safe';assert '#124' in page.evaluate('digestStatus');browser.close();print('Browser: resume with digest dialog, local data, offline reload passed')
 finally:server.shutdown()
