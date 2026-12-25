# MediaLocal Cloud

Biblioteca PWA en [GitHub Pages](https://cerganico-dot.github.io/medialocal-cloud/); buscador de metadatos mediante el backend HTTPS existente.

## Reproductor propio v6

- Video de 6 segundos de prueba, patrón visual sintético y sin audio, servido desde el mismo sitio.
- Archivos de video propios: se reproducen mediante URL Blob en el navegador, sin subirlos a un servidor.
- Fuente directa HTTPS MP4/M4V/MOV, WebM o HLS autorizada: se abre el archivo, no una página de video. HLS usa soporte nativo o carga HLS.js cuando se necesita.
- Reproducir/pausar, controles nativos (buscar dentro del video, volumen, pantalla completa cuando el navegador lo admite), volver a biblioteca, reintentar y mensajes de error.
- Los resultados de YouTube siguen abriendo la fuente original; no hay extracción, resolución de enlaces de video de YouTube ni eliminación de anuncios.

El patrón sintético se generó con FFmpeg:
```sh
ffmpeg -f lavfi -i 'testsrc=size=160x90:rate=12:duration=6' -an -c:v libx264 -preset veryfast -crf 30 -pix_fmt yuv420p -profile:v baseline -g 24 -movflags empty_moov+frag_keyframe+default_base_moof -f mp4 demo/medialocal-test.mp4
```

Las pruebas `tests/playback_smoke.py` sirven la aplicación con HTTP local y usan Chromium real: MP4 servido, pausa y búsqueda temporal, archivo local, fuente directa autorizada simulada, rechazo de páginas de video, fallos y flujo del buscador con metadatos simulados. No se descargan videos de terceros en CI.
