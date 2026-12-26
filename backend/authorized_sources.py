"""Catalog of explicitly authorized publisher-provided direct video sources.

Set MEDIALOCAL_AUTHORIZED_SOURCES to a JSON object mapping YouTube video IDs
to direct HTTPS MP4/WebM/HLS URLs supplied by their rights holders.
No YouTube stream extraction, downloading or relaying is performed.
"""
import json
import os
import re
import unicodedata
from urllib.parse import urlsplit

VIDEO_ID = re.compile(r"^[A-Za-z0-9_-]{11}$")
EXTENSIONS = {"mp4": "mp4", "m4v": "mp4", "mov": "mp4", "webm": "webm", "m3u8": "hls"}
BLOCKED = ("youtube.com", "youtu.be", "googlevideo.com", "youtube-nocookie.com", "ytimg.com", "netflix.com", "nflxvideo.net", "spotify.com", "scdn.co", "disneyplus.com", "hulu.com", "primevideo.com", "tiktok.com", "instagram.com", "facebook.com", "fbcdn.net")

def authorized_source(video_id, catalog=None):
    if not isinstance(video_id, str) or not VIDEO_ID.fullmatch(video_id):
        return None
    if catalog is None:
        try:
            catalog = json.loads(os.getenv("MEDIALOCAL_AUTHORIZED_SOURCES", "{}"))
        except (ValueError, TypeError):
            return None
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
# NASA SVS explicitly identifies these exact editions as silent. The SVS FAQ
# permits reuse unless otherwise noted: https://science.nasa.gov/svs/svs-faq/
# Keep original publisher links, credits, and thumbnails; nothing is relayed.
_PUBLISHER_ROWS = [
    {
        "id": "ml-nasa-campo-magnetico",
        "title": "Campo magnético de la Tierra · sin audio",
        "author": "NASA/Goddard Space Flight Center Conceptual Image Lab",
        "liveNow": False,
        "directPlayback": {
            "url": "https://assets.science.nasa.gov/content/dam/science/cds/svs/a020000/a020000/a020068/magfields-webmhd.webm",
            "type": "webm"
        },
        "thumbnailUrl": "https://assets.science.nasa.gov/content/dam/science/cds/svs/a020000/a020000/a020068/magfields_pre-00002_print.jpg",
        "sourcePage": "https://science.nasa.gov/svs/view-of-the-earths-magnetic-field-3/",
        "keywords": "earth magnetosphere magnetosfera espacio sol"
    },
    {
        "id": "ml-nasa-supercomputadora",
        "title": "Supercomputadora de simulación climática · sin audio",
        "author": "NASA/Goddard Space Flight Center",
        "liveNow": False,
        "directPlayback": {
            "url": "https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a010500/a010568/broll_supercomputer-ipod_lg.m4v",
            "type": "mp4"
        },
        "thumbnailUrl": "https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a010500/a010568/broll_supercomputer-ipod_lg-00002_print.jpg",
        "sourcePage": "https://science.nasa.gov/svs/nccs-video-files/",
        "keywords": "clima tecnología tecnología ciencia informática computer weather"
    },
    {
        "id": "ml-nasa-hyperwall",
        "title": "Pantalla de visualización climática Hyperwall · sin audio",
        "author": "NASA/Goddard Space Flight Center",
        "liveNow": False,
        "directPlayback": {
            "url": "https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a010500/a010568/broll_vis_wall-ipod_lg.m4v",
            "type": "mp4"
        },
        "thumbnailUrl": "https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a010500/a010568/broll_vis_wall-ipod_lg-00027_print.jpg",
        "sourcePage": "https://science.nasa.gov/svs/nccs-video-files/",
        "keywords": "clima tecnología ciencia datos weather computadora"
    },
    {
        "id": "ml-nasa-hielo-artico",
        "title": "Desaparición del hielo del Ártico · sin audio",
        "author": "NASA Scientific Visualization Studio",
        "liveNow": False,
        "directPlayback": {
            "url": "https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/a004600/a004616/SeaIceAgeComp_noArrows_4k_rev1_1080p30.mp4",
            "type": "mp4"
        },
        "thumbnailUrl": "https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/a004600/a004616/SeaIceAgeComp_noArrows_4k-3100_print.jpg",
        "sourcePage": "https://science.nasa.gov/svs/disappearing-ice-101/",
        "keywords": "earth arctic sea ice tierra clima cambio climático"
    },
    {
        "id": "ml-nasa-luna",
        "title": "Ciclos cósmicos: la Luna · sin audio",
        "author": "NASA/Goddard Space Flight Center",
        "liveNow": False,
        "directPlayback": {
            "url": "https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a014300/a014320/MoonCosmicCycles_NoAudioH264.webm",
            "type": "webm"
        },
        "thumbnailUrl": "https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a014300/a014320/Cosmic_Cycles_Concert_Moon.jpg",
        "sourcePage": "https://science.nasa.gov/svs/cosmic-cycles-4-the-moon/",
        "keywords": "moon espacio cosmos apolo lunar"
    }
]

def _fold(value):
    return "".join(c for c in unicodedata.normalize("NFKD", value.casefold()) if not unicodedata.combining(c))

def direct_search(q):
    try:
        catalog = json.loads(os.getenv("MEDIALOCAL_AUTHORIZED_SOURCES", "{}"))
    except (ValueError, TypeError):
        catalog = {}
    rows = [
        {"id":"ml-demo-mp4", "title":"MediaLocal · Demo MP4 sin audio", "author":"MediaLocal", "lengthSeconds":6, "liveNow":False, "directPlayback":{"url":_DEMO_BASE+"medialocal-test.mp4","type":"mp4"}, "thumbnailUrl":_DEMO_BASE+"poster.svg"},
        {"id":"ml-demo-hls", "title":"MediaLocal · Demo HLS grabado sin audio", "author":"MediaLocal", "lengthSeconds":6, "liveNow":False, "directPlayback":{"url":_DEMO_BASE+"hls/test.m3u8","type":"hls"}, "thumbnailUrl":_DEMO_BASE+"poster.svg"}
    ]
    rows.extend(_PUBLISHER_ROWS)
    if isinstance(catalog, dict):
        for vid, meta in list(catalog.items())[:1000]:
            playback = authorized_source(vid, catalog)
            if not playback or not isinstance(meta, dict) or not isinstance(meta.get("title"), str):
                continue
            rows.append({"id":vid,"title":meta["title"][:500],"author":str(meta.get("author","Fuente autorizada"))[:250], "liveNow":meta.get("live") is True,"directPlayback":playback})
    normalized = _fold(q.strip())
    words = [] if normalized == "catalogo" else normalized.split()
    return [{**{key: value for key, value in row.items() if key != "keywords"}, "sourceKind":"direct"} for row in rows if all(w in _fold(row["title"]+" "+row["author"]+" "+row.get("keywords", "")) for w in words)][:100]
