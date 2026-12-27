"""Finite end-to-end test of two silent, publisher-hosted NASA editions."""
import json, threading,time
from pathlib import Path
import uvicorn
from fastapi.staticfiles import StaticFiles
from fastapi.testclient import TestClient
from playwright.sync_api import sync_playwright
from main import app
ROOT=Path(__file__).resolve().parents[1]
IDS=("PYsx8xUFOSk","CtTq4CYXp2g")
def main():
    with TestClient(app) as c:
      for vid in IDS:
        for q in (vid,"https://www.youtube.com/watch?v="+vid):
          r=c.get("/api/v1/search",params={"q":q,"type":"video"})
          assert r.status_code==200 and len(r.json())==1
          row=r.json()[0];assert row["id"]==vid and row["directPlayback"]["type"]=="webm"
    # Use actual HTML/JS and backend locally, only replacing host in test HTML copy.
    import tempfile,shutil
    with tempfile.TemporaryDirectory() as tmp:
      for name in ("index.html","app.js","styles.css","manifest.json"):
        shutil.copyfile(ROOT/name,Path(tmp)/name)
      html=Path(tmp)/"index.html";html.write_text(html.read_text().replace("https://medialocal-search.onrender.com","http://127.0.0.1:8027"))
      app.mount("/",StaticFiles(directory=tmp,html=True),name="static")
      server=uvicorn.Server(uvicorn.Config(app,host="127.0.0.1",port=8027,log_level="error"))
      threading.Thread(target=server.run,daemon=True).start()
      for _ in range(100):
        if server.started:break
        time.sleep(.1)
      result=[]
      with sync_playwright() as p:
        browser=p.chromium.launch(headless=True)
        for vid in IDS:
          page=browser.new_page(viewport={"width":390,"height":844})
          page.goto("http://127.0.0.1:8027/",wait_until="domcontentloaded",timeout=20000)
          page.locator("#search").fill(vid);page.locator("#search").press("Enter")
          page.locator(".card-open").first.wait_for(timeout=20000)
          result_title=page.locator(".card-title").first.inner_text()
          page.locator(".card-open").first.click()
          page.wait_for_function("document.querySelector('#video').readyState >= 1 || !!document.querySelector('#video').error",timeout=45000)
          page.locator("#play-toggle").click(timeout=12000)
          page.wait_for_function("document.querySelector('#video').currentTime > 1.1 || !!document.querySelector('#video').error",timeout=25000)
          data=page.evaluate("()=>{const v=document.querySelector('#video');return {time:v.currentTime,width:v.videoWidth,height:v.videoHeight,ready:v.readyState,error:v.error?.code||null,iframes:document.querySelectorAll('iframe').length,src:new URL(v.currentSrc).hostname}}")
          assert data["time"]>1.1 and data["width"]>0 and not data["error"] and not data["iframes"] and data["src"]=="assets.science.nasa.gov",data
          result.append({"id":vid,"title":result_title,**data})
          page.close()
        browser.close()
      server.should_exit=True
      print("PUBLISHER_PLAYBACK_RESULT",json.dumps(result))
if __name__=="__main__":main()
