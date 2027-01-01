#!/usr/bin/env python3
"""Actual Chromium touch/pointer & IndexedDB regression, with a delayed mock archive."""
import asyncio, json, mimetypes, os
from pathlib import Path
from playwright.async_api import async_playwright
ROOT=Path(__file__).resolve().parents[1]
ORIGIN='https://arxiv-swipe.test'
OLD='2026-12-10'; NEW='2026-12-23'; MID='2026-12-22'
def paper(id,title='Local wellposedness'):
 return {'id':id,'title':title,'authors':['A. Author'],'abstract':'Test abstract','categories':['math.FA'],'feeds':['math.FA'],'type':'new','metadataComplete':True}
def issue(date,*papers): return {'date':date,'papers':list(papers)}
async def main():
 async with async_playwright() as pw:
  browser=await pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
  ctx=await browser.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,service_workers='block')
  page=await ctx.new_page(); errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
  gate=asyncio.Event(); first_day_requested=asyncio.Event(); data_requests=[]
  published={OLD:issue(OLD,paper('2612.10001'),paper('2612.10002'),paper('2612.10003')),NEW:issue(NEW,paper('2612.20001')),MID:issue(MID,paper('2612.20002'))}
  async def route(r):
   path=r.request.url.split('?')[0].removeprefix(ORIGIN+'/')
   if path=='data/index.json': return await r.fulfill(json={'days':[NEW,MID,OLD,'2026-12-21']})
   if path=='data/sync-status.json': return await r.fulfill(json={'event':'schedule','result':'ok','feeds':{}})
   if path=='data/publications.json': return await r.fulfill(json={'entries':[]})
   if path=='data/network.json': return await r.fulfill(json={'direct':[],'second':[]})
   if path.startswith('data/days/'):
    day=Path(path).stem;data_requests.append(day)
    if day==NEW: first_day_requested.set();await gate.wait()
    if day not in published:return await r.fulfill(status=503,body='simulated unavailable')
    return await r.fulfill(json=published[day])
   file=ROOT/(path or 'index.html')
   if file.is_file():return await r.fulfill(body=file.read_bytes(),content_type=mimetypes.guess_type(file.name)[0] or 'application/octet-stream')
   return await r.fulfill(status=404,body='missing')
  await page.route(ORIGIN+'/**',route)
  # Load a first shell offline from synthetic resources, seed a private local state,
  # then reload with multiple newly published days held back by the test.
  await page.add_init_script('Object.defineProperty(navigator,"onLine",{get:()=>!window.testOffline}); window.testOffline=true')
  await page.goto(ORIGIN+'/');await page.wait_for_function('initialized')
  assert await page.evaluate('APP_VERSION')=='4.10.12'
  await page.evaluate('''() => {let x=document.createElement("div");x.id="layoutTest";x.style.height="1500px";document.getElementById("main").append(x)}''')
  before=await page.locator('#nav').bounding_box()
  await page.evaluate('document.getElementById("appScroll").scrollTop=500')
  after=await page.locator('#nav').bounding_box()
  assert abs(before['y']-after['y'])<1 and await page.evaluate('window.scrollY===0')
  await page.evaluate('document.getElementById("layoutTest").remove();document.getElementById("appScroll").scrollTop=0')
  await page.evaluate('''async (old)=>{state.days[old.date]=old;state.selected=date=old.date;state.reviews=[{id:'review-1',title:'Private review',stage:'invited'}];await save();render()}''',published[OLD])
  await page.evaluate('window.testOffline=false; void sync(true)')
  await asyncio.wait_for(first_day_requested.wait(),5)
  assert await page.evaluate('!!archiveSyncPromise && !busy')
  # Right swipe using actual browser pointer events; sync is still waiting for a network response.
  card=page.locator('#paper');await card.scroll_into_view_if_needed();box=await card.bounding_box()
  x=box['x']+box['width']/2;y=box['y']+100
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+110,y,steps=6);await page.mouse.up()
  await page.wait_for_function(f'state.decisions["{OLD}|2612.10001"]==="yes" && !busy')
  # Left button is usable too, without waiting for the slow network.
  await page.locator('#no').click();await page.wait_for_function(f'state.decisions["{OLD}|2612.10002"]==="no" && !busy')
  # Keep a gesture active while the delayed first issue begins arriving.
  card=page.locator('#paper');await card.scroll_into_view_if_needed();box=await card.bounding_box()
  x=box['x']+box['width']/2;y=box['y']+100
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x-100,y,steps=6)
  assert await page.evaluate('swipeGestureActive')
  gate.set();await page.wait_for_timeout(200)
  assert await page.evaluate('swipeGestureActive && !busy')
  await page.mouse.up()
  await page.wait_for_function(f'state.decisions["{OLD}|2612.10003"]==="no" && !archiveSyncPromise && !busy',timeout=12000)
  assert await page.evaluate('date')==NEW
  assert await page.evaluate(f'!!state.days["{MID}"]')
  assert 'Teilweise geladen' in await page.locator('[data-local-sync]').inner_text()
  assert await page.evaluate('state.reviews[0].title')=='Private review'
  # Manual selection of an exhausted date still offers the next open day.
  await page.locator('#day').click();await page.locator('[data-pick-date="'+OLD+'"]').click()
  assert await page.locator('#nextOpenDay').count()==1
  await page.locator('#nextOpenDay').click()
  assert await page.evaluate('date')==NEW
  # The IndexedDB state survives an offline reload.
  await page.reload();await page.wait_for_function('initialized && !busy')
  assert await page.evaluate(f'state.decisions["{OLD}|2612.10001"]')=='yes'
  assert await page.evaluate(f'state.decisions["{OLD}|2612.10002"]')=='no'
  assert await page.evaluate('state.reviews[0].title')=='Private review'
  assert await page.evaluate('!!document.querySelector("#paper")')
  assert not errors,errors
  await browser.close()
  print('Resume regression passed: delayed/failed network, right and left decisions, active gesture preserved, next open issue, private data and offline reload.')
if __name__=='__main__': asyncio.run(main())
