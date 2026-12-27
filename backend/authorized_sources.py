"""Catalog of explicitly authorized publisher-provided direct video sources.

Set MEDIALOCAL_AUTHORIZED_SOURCES to a JSON object mapping YouTube video IDs
to direct HTTPS MP4/WebM/HLS URLs supplied by their rights holders.
No YouTube stream extraction, downloading or relaying is performed.
"""
import json
import os
import re
from urllib.parse import urlsplit

VIDEO_ID = re.compile(r"^[A-Za-z0-9_-]{11}$")
EXTENSIONS = {"mp4": "mp4", "m4v": "mp4", "mov": "mp4", "webm": "webm", "m3u8": "hls"}
BLOCKED = ("youtube.com", "youtu.be", "googlevideo.com", "youtube-nocookie.com", "ytimg.com", "netflix.com", "nflxvideo.net", "spotify.com", "scdn.co", "disneyplus.com", "hulu.com", "primevideo.com", "tiktok.com", "instagram.com", "facebook.com", "fbcdn.net")

# Official USGS video and identical silent, public-domain publisher edition:
# https://www.youtube.com/watch?v=Mk6jAojn3VY
# https://www.usgs.gov/media/videos/northridge-ca-earthquake-open-file-report-94-179-i
_PUBLISHER_CATALOG = {
    # Official NASA Video uploads; matched to NASA SVS publisher downloads by
    # original title/description, credited animator, and duration. These WebM
    # editions have no audio stream; no YouTube media URL is accessed.
    "PYsx8xUFOSk": {
        "url": "https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a010300/a010361/Pulsars_1280x720_H264_30fps-webmhd.webm",
        "title": "Pulsar Animation",
        "author": "NASA Video",
        "lengthSeconds": 33,
        "sourcePage": "https://science.nasa.gov/svs/pulsars-emit-gamma-rays-from-equator/",
    },
    "CtTq4CYXp2g": {
        "url": "https://assets.science.nasa.gov/content/dam/science/cds/svs/a020000/a020100/a020136/pulsar_720p-webmhd.webm",
        "title": "Gamma Rays in Pulsars",
        "author": "NASA Video",
        "lengthSeconds": 39,
        "sourcePage": "https://science.nasa.gov/svs/gamma-rays-in-pulsars/",
    },
    "Mk6jAojn3VY": {
        "url": "https://usgs-ocapsv2-public-input-media.s3.us-west-2.amazonaws.com/assets/palladium/production/s3fs-public/northridge-report.mp4",
        "title": "Northridge, CA Earthquake Open File Report 94-179-I",
        "author": "USGS",
        "lengthSeconds": 1320,
        "sourcePage": "https://www.usgs.gov/media/videos/northridge-ca-earthquake-open-file-report-94-179-i",
    }
}

def _catalog():
    try:
        custom = json.loads(os.getenv("MEDIALOCAL_AUTHORIZED_SOURCES", "{}"))
    except (ValueError, TypeError):
        custom = {}
    return {**_PUBLISHER_CATALOG, **(custom if isinstance(custom, dict) else {})}

def authorized_source(video_id, catalog=None):
    if not isinstance(video_id, str) or not VIDEO_ID.fullmatch(video_id):
        return None
    if catalog is None:
        catalog = _catalog()
    if not isinstance(catalog, dict):
        return None
    raw = catalog.get(video_id)
    if isinstance(raw, dict):
        raw = raw.get("url")
    if not isinstance(raw, str) or len(raw) > 2048:
        return None
    try:
        url = urlsplit(raw)
        host = (url.hostname or "").lower().rstrip(".")
        if url.scheme != "https" or not host or url.username or url.password:
            return None
        if any(host == h or host.endswith("." + h) for h in BLOCKED):
            return None
        ext = url.path.rsplit(".", 1)[-1].lower()
        kind = EXTENSIONS.get(ext)
        if kind:
            return {"url": raw, "type": kind}
    except ValueError:
        pass
    return None

# Originals hosted with the application; both are silent, and HLS is VOD.
_DEMO_BASE = "https://cerganico-dot.github.io/medialocal-cloud/demo/"
def direct_search(q):
    catalog = _catalog()
    rows = [
        {"id":"ml-demo-mp4", "title":"MediaLocal · Demo MP4 sin audio", "author":"MediaLocal", "lengthSeconds":6, "liveNow":False, "directPlayback":{"url":_DEMO_BASE+"medialocal-test.mp4","type":"mp4"}, "thumbnailUrl":_DEMO_BASE+"poster.svg"},
        {"id":"ml-demo-hls", "title":"MediaLocal · Demo HLS grabado sin audio", "author":"MediaLocal", "lengthSeconds":6, "liveNow":False, "directPlayback":{"url":_DEMO_BASE+"hls/test.m3u8","type":"hls"}, "thumbnailUrl":_DEMO_BASE+"poster.svg"}
    ]
    if isinstance(catalog, dict):
        for vid, meta in list(catalog.items())[:1000]:
            playback = authorized_source(vid, catalog)
            if not playback or not isinstance(meta, dict) or not isinstance(meta.get("title"), str):
                continue
            rows.append({"id":vid,"title":meta["title"][:500],"author":str(meta.get("author","Fuente autorizada"))[:250], "liveNow":meta.get("live") is True,"lengthSeconds":meta.get("lengthSeconds"),"thumbnailUrl":"https://i.ytimg.com/vi/"+vid+"/hqdefault.jpg","directPlayback":playback})
    words=q.casefold().split()
    return [{**row, "sourceKind":"direct"} for row in rows if all(w in (row["id"]+" "+row["title"]+" "+row["author"]).casefold() for w in words)][:100]
