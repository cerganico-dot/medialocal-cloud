#!/usr/bin/env python3
"""Self-owned local-only fixture; no outside network calls."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs
import json

HTML = '''<!doctype html><html lang="es"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<body><h1>Prueba de privacidad local</h1><p id="result" aria-live="polite">Pendiente</p>
<script>
const mode = new URLSearchParams(location.search).get("mode");
const row = {};
function report() {
  if (!("allowed" in row) || !("tracker" in row)) return;
  document.querySelector("#result").textContent =
    row.allowed && row.tracker ? "Privacidad: permitido y marcador cargaron" :
    row.allowed && !row.tracker ? "Privacidad: permitido sí, marcador bloqueado" : "Privacidad: error";
}
for (const key of ["allowed", "tracker"]) {
  const img = new Image(); img.alt = key;
  img.onload = ()=> { row[key] = true; report(); };
  img.onerror = ()=> { row[key] = false; report(); };
  document.body.appendChild(img);
  img.src = "/" + key + ".svg?mode=" + encodeURIComponent(mode);
}
</script></body></html>'''
SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><rect width="24" height="24" fill="#80d9cb"/></svg>'

class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        parsed = urlparse(self.path)
        mode = parse_qs(parsed.query).get("mode", [""])[0]
        print(json.dumps({"path": parsed.path, "mode": mode}), flush=True)
        if parsed.path == "/":
            data = HTML.encode()
            ctype = "text/html; charset=utf-8"
        elif parsed.path in ("/allowed.svg", "/tracker.svg"):
            data = SVG.encode()
            ctype = "image/svg+xml"
        else:
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)
    def log_message(self, format, *args):
        pass

if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", 18555), Handler).serve_forever()
