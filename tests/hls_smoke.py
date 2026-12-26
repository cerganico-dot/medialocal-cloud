"""Actual HLS.js playback of original silent MPEG-TS segments, never third-party videos."""
import json, os, threading
from collections import Counter
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
DEMO = ROOT / 'demo' / 'hls'
HLS_JS = Path(os.environ['HLS_JS'])
CDN = 'https://cdn.jsdelivr.net/npm/hls.js@1.6.13/dist/hls.min.js'
ORIGIN = 'https://media.example.invalid/'
class Handler(SimpleHTTPRequestHandler):
    extensions_map = dict(SimpleHTTPRequestHandler.extensions_map, **{'.m3u8':'application/vnd.apple.mpegurl','.ts':'video/mp2t'})
httpd = ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=str(ROOT)))
threading.Thread(target=httpd.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{httpd.server_port}/'
checks = []
reqs = Counter()
failed = False
manifest_broken = True
unexpected = []

def record(name, data=None):
    checks.append({'check': name, 'result': 'pass', 'data': data})
    print(json.dumps(checks[-1], ensure_ascii=False), flush=True)

def state(page):
    return page.locator('#video').evaluate('(v)=>({time:v.currentTime,width:v.videoWidth,height:v.videoHeight,duration:v.duration,paused:v.paused,ready:v.readyState,src:v.currentSrc,error:v.error?.message})')

def play(page, until=4.2):
    page.wait_for_function("document.querySelector('#video').readyState >= 1 && !document.querySelector('#play-toggle').disabled",timeout=30000)
    page.locator('#play-toggle').click()
    page.wait_for_function('(t)=>document.querySelector("#video").currentTime >= t',arg=until,timeout=35000)
    st=state(page)
    assert st['width']==160 and st['height']==90 and 5.9 <= st['duration'] <= 6.1 and not st['paused'], st
    return st

def direct(page, name):
    page.locator('#direct-url').fill(ORIGIN+name)
    page.locator('#direct-type').select_option('hls')
    page.locator('#direct-rights').check()
    page.locator('#direct-open').click()

def route_all(route):
    global failed
    addr = route.request.url
    reqs[addr] += 1
    if addr.startswith(url):
        return route.continue_()
    if addr == 'https://medialocal-search.onrender.com/health':
        return route.fulfill(json={'ok':True},headers={'Access-Control-Allow-Origin':'*'})
    if addr.startswith('https://medialocal-search.onrender.com/api/v1/search') and 'type=direct' in addr:
        return route.fulfill(json=[{'id':'ml-live-demo','sourceKind':'direct','title':'Demo HLS en vivo simulada','author':'MediaLocal','liveNow':True,'directPlayback':{'url':ORIGIN+'live-test.m3u8','type':'hls'}}],headers={'Access-Control-Allow-Origin':'*'})
    if addr == CDN:
        return route.fulfill(path=str(HLS_JS), content_type='application/javascript')
    if addr.startswith(ORIGIN):
        name = addr.removeprefix(ORIGIN)
        headers={'Access-Control-Allow-Origin':'*'}
        if name == 'broken.m3u8' and manifest_broken:
            return route.fulfill(status=404,body='not available',headers=headers)
        if name == 'segment1.ts' and not failed:
            failed=True
            return route.fulfill(status=503,body='temporary failure',headers=headers)
        if name == 'live-test.m3u8':
            lines = (DEMO/'test.m3u8').read_text().splitlines()
            manifest = '\n'.join(line for line in lines if not line.startswith(('#EXT-X-ENDLIST','#EXT-X-PLAYLIST-TYPE'))) + '\n'
            return route.fulfill(body=manifest,content_type='application/vnd.apple.mpegurl',headers=headers)
        if name in ('test.m3u8','broken.m3u8'):
            return route.fulfill(path=str(DEMO/'test.m3u8'),content_type='application/vnd.apple.mpegurl',headers=headers)
        if name in ('segment0.ts','segment1.ts','segment2.ts'):
            return route.fulfill(path=str(DEMO/name),content_type='video/mp2t',headers=headers)
    unexpected.append(addr)
    route.abort()

try:
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True,channel='chrome',args=['--no-sandbox'])
        context = browser.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,device_scale_factor=2,service_workers='block')
        context.route('**/*',route_all)
        page=context.new_page()
        page.goto(url+'?diagnostics=1')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.get_by_role('button',name='Reproducir: Prueba HLS sin audio').click()
        st=play(page)
        mode = page.evaluate("window.Hls?.version ? 'HLS.js '+window.Hls.version : 'native '+document.querySelector('#video').canPlayType('application/vnd.apple.mpegurl')")
        assert all(reqs[url+'demo/hls/segment'+str(n)+'.ts']>=1 for n in range(3)),reqs
        record('mobile-emulated Chrome: default browser selected path decoded all three hosted segments',{'mode':mode,'playback':st})
        page.locator('#play-toggle').click()
        assert state(page)['paused']
        page.locator('#video').evaluate('(v)=>v.currentTime=1.2')
        page.wait_for_function("Math.abs(document.querySelector('#video').currentTime-1.2)<0.1 && !document.querySelector('#video').seeking",timeout=12000)
        assert page.locator('#dl-btn').is_hidden()
        page.locator('#back').click()
        assert page.locator('#video').evaluate("(v)=>v.paused && !v.hasAttribute('src')")
        record('paused, sought backwards, returned to library and released HLS')
        context.close()
        # Exercise MSE fallback even on Chrome versions with native HLS. Override only
        # the HLS capability query; video rendering, MSE, fetch, decode are real.
        context = browser.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,service_workers='block')
        context.add_init_script("""const native=HTMLMediaElement.prototype.canPlayType;
          HTMLMediaElement.prototype.canPlayType=function(type){
            if (/mpegurl/i.test(type)) return '';
            return native.call(this,type);
          };""")
        context.route('**/*',route_all)
        page=context.new_page()
        page.goto(url+'?diagnostics=1')
        page.get_by_role('button',name='Reproducir: Prueba HLS sin audio').click()
        st=play(page)
        version=page.evaluate('window.Hls?.version')
        assert version=='1.6.13' and reqs[CDN]>=1, (version,reqs)
        record('HLS.js 1.6.13 real MSE playback of all hosted segments',st)
        page.locator('#back').click()
        direct(page,'test.m3u8')
        st=play(page)
        assert failed and reqs[ORIGIN+'segment1.ts']>=2,reqs
        record('authorized HTTPS HLS recovered from a 503 segment request',{'playback':st,'segment1_attempts':reqs[ORIGIN+'segment1.ts']})
        page.locator('#back').click()
        direct(page,'broken.m3u8')
        page.locator('#retry').wait_for(state='visible',timeout=35000)
        assert 'HLS' in page.locator('#player-status').inner_text()
        assert page.locator('#play-toggle').is_disabled()
        manifest_broken=False
        page.locator('#retry').click()
        st=play(page,until=0.8)
        assert reqs[ORIGIN+'broken.m3u8']>=2
        record('unavailable HLS manifest shows retry and recovers after restoration',st)
        page.locator('#back').click()
        page.locator('#direct-mode').click()
        page.get_by_role('button',name='Ver aquí: Demo HLS en vivo simulada').click()
        page.wait_for_function("document.querySelector('#video').readyState >= 1 && !document.querySelector('#play-toggle').disabled",timeout=30000)
        start=state(page)['time']
        page.locator('#play-toggle').click()
        page.wait_for_function('(t)=>document.querySelector("#video").currentTime > t+0.25',arg=start,timeout=20000)
        st=state(page)
        assert st['width']==160 and st['height']==90 and page.locator('#youtube-frame iframe').count()==0,st
        record('direct search decodes original segments in simulated live HLS playlist',st)
        page.locator('#back').click()
        assert not unexpected, unexpected
        browser.close()
    print(json.dumps({'checks':checks,'passed':len(checks)==6,'requests':dict(reqs)},ensure_ascii=False))
finally:
    httpd.shutdown()
