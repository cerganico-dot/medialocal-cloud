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
ffmpeg -f lavfi -i 'testsrc=size=160x90:rate=12:duration=6' -an -c:v libx264 -preset veryfast -crf 30 -pix_fmt yuv420p -profile:v baseline -g 24 -movflags +faststart -f mp4 demo/medialocal-test.mp4
```

Las pruebas `tests/playback_smoke.py` sirven la aplicación con HTTP local y usan Chromium real: MP4 servido, pausa y búsqueda temporal, archivo local, fuente directa autorizada simulada, rechazo de páginas de video, fallos y flujo del buscador con metadatos simulados. No se descargan videos de terceros en CI.

## HLS v7

La tarjeta **Prueba HLS sin audio** utiliza tres segmentos MPEG-TS H.264 de dos segundos, generados con FFmpeg a partir de un patrón visual sintético, con PTS inicial 0, 2 y 4 s; no hay contenido externo. Para repetir cada segmento, reemplazá `COLOR` (red/green/blue) y `OFFSET` (0/2/4):

```sh
ffmpeg -v error -f lavfi -i 'testsrc2=size=160x90:rate=12:duration=2' -vf 'drawbox=x=0:y=0:w=160:h=8:color=COLOR:t=fill' -an -c:v libx264 -threads 1 -preset veryfast -crf 35 -pix_fmt yuv420p -profile:v baseline -g 24 -keyint_min 24 -sc_threshold 0 -bf 0 -output_ts_offset OFFSET -mpegts_copyts 1 -f mpegts segment.ts
```

Se usa HLS nativo si el navegador lo admite; de lo contrario, HLS.js 1.6.13. Chrome 158 ya eligió reproducción nativa en CI y la prueba verificó además el camino MSE con HLS.js real. CI [51812711258](https://github.com/cerganico-dot/medialocal-cloud/actions/runs/51812711258) aprobó las 8 regresiones MP4/búsqueda y los 5 checks HLS. Las pruebas de navegador móvil emulado `tests/hls_smoke.py` usan el paquete HLS.js real, reproducen el demo y los segmentos, comprueban controles, recuperación tras fallo temporal de segmento y el botón Reintentar tras fallo del manifiesto; cualquier URL externa de contenido queda interceptada por el test. El servidor de una fuente directa tiene que admitir CORS si el navegador utiliza HLS.js. La compatibilidad con Safari/iOS y transmisiones HLS en vivo requiere validación por separado.
