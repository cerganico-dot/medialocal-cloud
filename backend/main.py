from fastapi import FastAPI, Query, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from yt_dlp import YoutubeDL
from threading import BoundedSemaphore
from authorized_sources import authorized_source, direct_search

app = FastAPI()
app.add_middleware(CORSMiddleware, allow_origins=["https://cerganico-dot.github.io"], allow_methods=["GET"], allow_headers=["*"])
slots = BoundedSemaphore(2)

@app.get("/health")
def health():
    return {"ok": True}

@app.get("/api/v1/search")
def search(q: str = Query(min_length=2,max_length=100), type: str = "video"):
    if type == "direct":
        return direct_search(q)
    if not slots.acquire(blocking=False):
        raise HTTPException(429,"Busy")
    try:
        with YoutubeDL({"quiet":True,"no_warnings":True,"extract_flat":True,"skip_download":True,"socket_timeout":10,"retries":0,"extractor_retries":0}) as ydl:
            result=ydl.extract_info("ytsearch12:"+q,download=False)
        return [{"directPlayback": authorized_source(e["id"]), "videoId":e["id"],"title":e.get("title",""),"author":e.get("channel") or e.get("uploader") or "", "liveNow":e.get("live_status")=="is_live","lengthSeconds":e.get("duration"),"videoThumbnails":[{"url":"https://i.ytimg.com/vi/"+e["id"]+"/hqdefault.jpg"}]} for e in result.get("entries",[]) if e and e.get("id")]
    except Exception:
        raise HTTPException(502,"YouTube search unavailable from this server")
    finally:
        slots.release()
