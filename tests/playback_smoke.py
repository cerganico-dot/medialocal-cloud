"""Browser acceptance test. Uses only a synthetic silent video and mocked search metadata."""
import json
import re
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
DEMO = ROOT / 'demo' / 'medialocal-test.mp4'
class RangeHandler(SimpleHTTPRequestHandler):
    """Emulate Pages' byte-range support for random access to the tiny test file."""
    def do_GET(self):
        if self.path.split('?', 1)[0] != '/demo/medialocal-test.mp4':
            return super().do_GET()
        data = DEMO.read_bytes()
        match = re.fullmatch(r'bytes=(\d+)-(\d*)', self.headers.get('Range', ''))
        start, end = (int(match[1]), int(match[2]) if match[2] else len(data)-1) if match else (0, len(data)-1)
        end = min(end, len(data)-1)
        if start > end:
            self.send_response(416)
            self.send_header('Content-Range', f'bytes */{len(data)}')
            self.end_headers()
            return
        self.send_response(206 if match else 200)
        self.send_header('Content-Type', 'video/mp4')
        self.send_header('Accept-Ranges', 'bytes')
        self.send_header('Content-Length', str(end-start+1))
        if match: self.send_header('Content-Range', f'bytes {start}-{end}/{len(data)}')
        self.end_headers()
        self.wfile.write(data[start:end+1])
httpd = ThreadingHTTPServer(('127.0.0.1', 0), partial(RangeHandler, directory=str(ROOT)))
threading.Thread(target=httpd.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{httpd.server_port}/'
checks = []

def record(name, data=None):
    checks.append({'check': name, 'result': 'pass', 'data': data})
    print(json.dumps(checks[-1], ensure_ascii=False), flush=True)

def ready(page):
    page.wait_for_function("document.querySelector('#video').readyState >= 1 || document.querySelector('#video').error", timeout=15000)
    state = page.locator("#video").evaluate("(v)=>({ready:v.readyState, error:v.error?.message, code:v.error?.code, mp4:v.canPlayType(\"video/mp4; codecs=avc1.42E01E\"), source:v.currentSrc})")
    assert state["ready"] >= 1, state

def play(page):
    ready(page)
    page.locator('#play-toggle').click()
    page.wait_for_function("document.querySelector('#video').currentTime > 0.5", timeout=12000)
    return page.locator('#video').evaluate("(v)=>({time:v.currentTime, width:v.videoWidth, height:v.videoHeight, duration:v.duration, paused:v.paused})")

try:
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, channel='chrome', args=['--no-sandbox'])
        context = browser.new_context(viewport={'width':390, 'height':844}, service_workers='block')
        page = context.new_page()
        unexpected = []
        embed_requests = []
        def route_all(route):
            request = route.request
            if request.url.startswith(url):
                return route.continue_()
            if request.url == 'https://medialocal-search.onrender.com/health':
                return route.fulfill(json={'ok':True}, headers={'Access-Control-Allow-Origin':'*'})
            if request.url.startswith('https://medialocal-search.onrender.com/api/v1/search'):
                if 'type=direct' in request.url:
                    return route.fulfill(json=[{'id':'ml-demo-mp4','sourceKind':'direct','title':'Demo directa MP4','author':'MediaLocal','directPlayback':{'url':'https://media.example.invalid/demo.mp4','type':'mp4'}}],headers={'Access-Control-Allow-Origin':'*'})
                return route.fulfill(json=[{'videoId':'ML123456789', 'title':'Resultado simulado', 'author':'Canal de prueba', 'lengthSeconds':365}, {'videoId':'ML987654321', 'title':'Segundo resultado real de la búsqueda simulada', 'author':'Otro canal', 'lengthSeconds':125}, {'videoId':'../bad?url=x', 'title':'Inválido'}, {'videoId':'https://example.invalid', 'title':'Inválido'}], headers={'Access-Control-Allow-Origin':'*'})
            if request.url == 'https://media.example.invalid/demo.mp4':
                data = DEMO.read_bytes()
                match = re.fullmatch(r'bytes=(\d+)-(\d*)', request.headers.get('range',''))
                start, end = (int(match[1]), int(match[2]) if match[2] else len(data)-1) if match else (0,len(data)-1)
                end = min(end,len(data)-1)
                headers = {'Access-Control-Allow-Origin':'*','Accept-Ranges':'bytes','Content-Length':str(end-start+1)}
                if match: headers['Content-Range'] = f'bytes {start}-{end}/{len(data)}'
                return route.fulfill(body=data[start:end+1], status=206 if match else 200, content_type='video/mp4', headers=headers)
            if request.url == 'https://media.example.invalid/broken.mp4':
                return route.abort()
            if any(request.url.startswith('https://www.youtube-nocookie.com/embed/'+video_id+'?') for video_id in ('ML123456789','ML987654321')):
                embed_requests.append(request.url)
                return route.fulfill(body='<html><body>Fixture local de reproductor; no contenido externo</body></html>', content_type='text/html')
            if request.url.startswith('https://www.youtube.com/watch?v=ML123456789'):
                return route.fulfill(body='Fuente simulada', content_type='text/plain')
            unexpected.append(request.url)
            return route.abort()
        context.route('**/*', route_all)
        page.goto(url)
        assert page.locator('#source-panel').count() == 0 and page.locator('#nav-local').count() == 0
        record('catalog does not display local file panel')
        page.goto(url+'?diagnostics=1')
        assert page.locator('.card').count() == 2
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), 'mobile width overflow'
        record('mobile layout', {'width':390})
        page.get_by_role('button', name='Reproducir: Prueba de reproducción sin audio').click()
        frame = play(page)
        assert frame['width'] == 160 and frame['height'] == 90 and frame['duration'] >= 5.9 and not frame['paused'], frame
        page.locator('#play-toggle').click()
        assert page.locator('#video').evaluate("(v)=>v.paused")
        page.locator('#video').evaluate("(v)=>v.currentTime=3")
        page.wait_for_function("Math.abs(document.querySelector('#video').currentTime-3)<0.1 && !document.querySelector('#video').seeking", timeout=10000)
        record('hosted MP4 decoded, plays, pauses and seeks', frame)
        page.locator('#fav-btn').click()
        page.locator('#back').click()
        assert page.locator('#video').evaluate("(v)=>v.paused && !v.hasAttribute('src')")
        page.locator('#tab-favorites').click()
        assert page.get_by_role('button', name='Reproducir: Prueba de reproducción sin audio').is_visible()
        record('close releases media and favorite persists')
        page.locator('#tab-library').click()
        page.locator('#local-file').set_input_files(str(DEMO))
        frame = play(page)
        assert page.locator('#video').evaluate("(v)=>v.currentSrc.startsWith('blob:')")
        assert page.locator('#desc').inner_text().startswith('Archivo local.')
        page.locator('#back').click()
        assert not page.locator('#video').evaluate("(v)=>v.hasAttribute('src')")
        record('local file playback without upload', frame)
        page.locator('#direct-url').fill('https://media.example.invalid/demo.mp4')
        assert not page.locator('#direct-rights').is_checked()
        page.locator('#direct-open').click()
        assert page.locator('#player-view').is_hidden()
        assert page.locator('#direct-rights').evaluate("(e)=>!e.validity.valid")
        record('direct-media authorization still required')
        page.locator('#direct-url').fill('https://www.youtube.com/watch?v=ML123456789')
        page.locator('#direct-rights').check()
        page.locator('#direct-open').click()
        assert 'fuente original' in page.locator('#source-message').inner_text()
        assert page.locator('#player-view').is_hidden()
        record('video-sharing page is not resolved as direct media')
        page.locator('#direct-url').fill('https://media.example.invalid/demo.mp4')
        page.locator('#direct-open').click()
        frame = play(page)
        assert page.locator('#dl-btn').is_hidden()
        record('authorized direct media playback', frame)
        page.locator('#back').click()
        page.locator('#direct-url').fill('https://media.example.invalid/broken.mp4')
        page.locator('#direct-open').click()
        page.locator('#retry').wait_for(state='visible', timeout=15000)
        assert 'fuente' in page.locator('#player-status').inner_text().lower() or 'archivo' in page.locator('#player-status').inner_text().lower()
        page.locator('#back').click()
        record('diagnostic error and retry shown')
        page.locator('#search').fill('prueba')
        page.locator('#search-btn').click()
        button = page.get_by_role('button', name='Ver aquí: Resultado simulado')
        button.wait_for()
        assert page.locator('.card').count() == 2 and not embed_requests
        assert page.locator('#library-heading').inner_text() == 'Resultados de búsqueda'
        assert page.locator('#library-context').inner_text().endswith('“prueba”')
        assert page.locator('#source-panel').is_hidden()
        assert page.locator('.card').first.locator('.duration-badge').inner_text() == '6:05'
        card_thumb = page.locator('.card .thumb-wrap').first.bounding_box()
        assert card_thumb and abs(card_thumb['width']/card_thumb['height']-16/9)<.03, card_thumb
        button.click()
        assert page.locator('#youtube-view').is_visible()
        assert page.locator('#youtube-load').count() == 0
        assert page.locator('#youtube-rights').count() == 0
        assert page.locator('#youtube-frame iframe').count() == 1
        assert 'anuncios' in page.locator('#youtube-status').inner_text()
        assert page.locator('#player-view').is_hidden()
        assert page.locator('#youtube-related').is_visible()
        assert page.locator('#youtube-related .related-button').count() == 1
        assert page.locator('#youtube-related .related-title').inner_text() == 'Segundo resultado real de la búsqueda simulada'
        assert page.locator('#youtube-related .related-channel').inner_text() == 'Otro canal'
        record('search IDs validated, actual-query related list, no extra confirmation control')
        iframe=page.locator('#youtube-frame iframe')
        iframe.wait_for(state='visible')
        page.frame_locator('#youtube-frame iframe').get_by_text('Fixture local de reproductor; no contenido externo').wait_for()
        assert len(embed_requests)==1
        assert iframe.get_attribute('src') == 'https://www.youtube-nocookie.com/embed/ML123456789?playsinline=1&controls=1&autoplay=0&enablejsapi=0'
        assert iframe.get_attribute('referrerpolicy')=='strict-origin-when-cross-origin'
        assert iframe.get_attribute('title')=='Reproductor de YouTube: Resultado simulado'
        box = iframe.bounding_box()
        assert box and box['width'] >= 200 and box['height'] >= 200 and page.evaluate("document.documentElement.scrollWidth <= innerWidth"), box
        page.set_viewport_size({'width':1440,'height':900})
        desktop_frame = iframe.bounding_box()
        desktop_related = page.locator('#youtube-related').bounding_box()
        desktop_nav = page.locator('.tabs').bounding_box()
        assert desktop_frame and desktop_related and desktop_nav and desktop_frame['width'] >= 400, desktop_frame
        assert desktop_nav['x'] < desktop_frame['x'] < desktop_related['x'] and desktop_related['x'] >= desktop_frame['x']+desktop_frame['width']-2, (desktop_nav,desktop_frame,desktop_related)
        record('desktop layout: sidebar, main player and same-search videos', {'playerWidth':desktop_frame['width'],'relatedWidth':desktop_related['width']})
        page.set_viewport_size({'width':320,'height':700})
        box = iframe.bounding_box()
        assert box and box['width'] >= 200 and box['height'] >= 200 and page.evaluate("document.documentElement.scrollWidth <= innerWidth"), box
        record('one-click card opens official player, privacy-enhanced origin, no autoplay and responsive iframe (mocked)', {'width':box['width'],'height':box['height']})
        with page.expect_popup() as popup_info:
            page.locator('#youtube-source').click()
        popup = popup_info.value
        popup.wait_for_url('https://www.youtube.com/watch?v=ML123456789')
        popup.close()
        page.locator('#youtube-related .related-button').click()
        assert page.locator('#youtube-title').inner_text() == 'Segundo resultado real de la búsqueda simulada'
        page.frame_locator('#youtube-frame iframe').get_by_text('Fixture local de reproductor; no contenido externo').wait_for()
        assert page.locator('#youtube-frame iframe').count() == 1
        assert page.locator('#youtube-frame iframe').get_attribute('src') == 'https://www.youtube-nocookie.com/embed/ML987654321?playsinline=1&controls=1&autoplay=0&enablejsapi=0'
        assert len(embed_requests) == 2, embed_requests
        assert page.locator('#youtube-related .related-button').count() == 1
        page.locator('#youtube-fav').click()
        assert page.locator('#youtube-fav').get_attribute('aria-pressed') == 'true'
        page.locator('#youtube-back').click()
        assert page.locator('#youtube-frame iframe').count() == 0 and page.locator('#youtube-view').is_hidden()
        assert button.is_visible()
        page.locator('#tab-favorites').click()
        saved = page.get_by_role('button', name='Ver aquí: Segundo resultado real de la búsqueda simulada')
        assert saved.is_visible()
        page.reload()
        page.locator('#tab-favorites').click()
        assert saved.is_visible()
        assert page.locator('#youtube-frame iframe').count() == 0
        record('related navigation replaces player, YouTube metadata favorite persists after reload')
        page.locator('#clear-search').click()
        page.get_by_role('button', name='Reproducir: Prueba de reproducción sin audio').click()
        frame=play(page)
        assert frame['width']==160 and frame['height']==90
        page.locator('#back').click()
        record('source fallback, iframe cleared on back, own player still works')
        page.locator('#direct-mode').click()
        page.get_by_role('button',name='Ver aquí: Demo directa MP4').click()
        frame=play(page)
        assert frame['width']==160 and frame['height']==90
        assert page.locator('#youtube-frame iframe').count()==0 and len(embed_requests)==2
        record('direct-only search plays real MP4 pixels, never opens YouTube iframe',frame)
        page.locator('#back').click()
        assert not unexpected, unexpected
        browser.close()
    print(json.dumps({'checks':checks, 'passed': all(x['result']=='pass' for x in checks)}, ensure_ascii=False))
finally:
    httpd.shutdown()
