from fastapi import FastAPI, Query, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from yt_dlp import YoutubeDL
from threading import BoundedSemaphore
from urllib.parse import urlsplit, parse_qs
from authorized_sources import authorized_source, direct_search, VIDEO_ID

app = FastAPI()
app.add_middleware(CORSMiddleware, allow_origins=["https://cerganico-dot.github.io"], allow_methods=["GET"], allow_headers=["*"])
slots = BoundedSemaphore(2)

@app.get("/health")
def health():
    return {"ok": True, "searchVersion": "catalog-first-v2"}

def youtube_id(query):
    if VIDEO_ID.fullmatch(query):
        return query
    try:
        u = urlsplit(query)
        if u.scheme not in ("https", "http") or u.username or u.password:
            return None
        host = (u.hostname or "").lower().rstrip(".")
        parts = u.path.strip("/").split("/")
        vid = None
        if host == "youtu.be":
            vid = parts[0]
        elif host in ("youtube.com", "www.youtube.com", "m.youtube.com"):
            if u.path == "/watch":
                vid = parse_qs(u.query).get("v", [None])[0]
            elif len(parts) == 2 and parts[0] in ("shorts", "live", "embed"):
                vid = parts[1]
        return vid if vid and VIDEO_ID.fullmatch(vid) else None
    except ValueError:
        return None

def publisher_matches(q, show_all=False):
    # No requests to media URLs: the approved catalog is the source of truth.
    rows = direct_search("" if show_all else q)
    return [row for row in rows if VIDEO_ID.fullmatch(row["id"]) and authorized_source(row["id"])]

def merge_results(registered, entries):
    by_id = {row["id"]: row for row in registered}
    for e in entries or []:
        if not e or not isinstance(e.get("id"), str) or not VIDEO_ID.fullmatch(e["id"]):
            continue
        vid = e["id"]
        if vid in by_id:
            continue
        by_id[vid] = {"directPlayback": authorized_source(vid), "videoId": vid,
                      "title": e.get("title",""), "author": e.get("channel") or e.get("uploader") or "",
                      "liveNow": e.get("live_status")=="is_live", "lengthSeconds": e.get("duration"),
                      "videoThumbnails": [{"url": "https://i.ytimg.com/vi/"+vid+"/hqdefault.jpg"}]}
    return sorted(by_id.values(), key=lambda row: not bool(row.get("directPlayback")))

@app.get("/api/v1/search")
def search(q: str = Query(min_length=2,max_length=100), type: str = "video"):
    q = q.strip()
    identifier = youtube_id(q)
    if identifier:
        q = identifier
    registered = publisher_matches(q, show_all=type=="direct" and q.casefold() in ("medialocal", "todo", "todos"))
    if type == "direct" or (identifier and registered):
        return registered
    if not slots.acquire(blocking=False):
        if registered:
            return registered
        raise HTTPException(429,"Busy")
    try:
        # Flat metadata search only. Never retrieve or relay platform media.
        with YoutubeDL({"quiet":True,"no_warnings":True,"extract_flat":True,"skip_download":True,"socket_timeout":10,"retries":0,"extractor_retries":0}) as ydl:
            result = ydl.extract_info("ytsearch24:"+q,download=False)
        return merge_results(registered, result.get("entries",[]))
    except Exception:
        if registered:
            return registered
        raise HTTPException(502,"YouTube search unavailable from this server")
    finally:
        slots.release()
