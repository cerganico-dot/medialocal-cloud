# MediaLocal Cloud

Biblioteca PWA en [GitHub Pages](https://cerganico-dot.github.io/medialocal-cloud/); buscador de metadatos mediante el backend HTTPS existente.

## Reproductor propio v6

- Video de 6 segundos de prueba, patrón visual sintético y sin audio, servido desde el mismo sitio.
- Archivos de video propios: se reproducen mediante URL Blob en el navegador, sin subirlos a un servidor.
- Fuente directa HTTPS MP4/M4V/MOV, WebM o HLS autorizada: se abre el archivo, no una página de video. HLS usa soporte nativo o carga HLS.js cuando se necesita.
- Reproducir/pausar, controles nativos (buscar dentro del video, volumen, pantalla completa cuando el navegador lo admite), volver a biblioteca, reintentar y mensajes de error.
- El reproductor propio no extrae enlaces de YouTube ni elimina anuncios.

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

## YouTube integrado v8 (experimental)

Los resultados del buscador pueden abrir el reproductor oficial en MediaLocal, usando el dominio `www.youtube-nocookie.com` de privacidad mejorada. No se crea ningún iframe hasta que el usuario confirma contenido autorizado y pulsa **Mostrar reproductor**; el reproductor oficial decide si el video permite inserción y puede mostrar anuncios. Existe un enlace al origen y el iframe se retira al volver o retirar la confirmación. La integración no descarga videos, no resuelve URLs de medios, no interfiere con anuncios y no promete sustituir YouTube Premium. Referencias: [reproductor integrado](https://developers.google.com/youtube/player_parameters), [privacidad](https://support.google.com/youtube/answer/171780), [anuncios](https://support.google.com/youtube/answer/132596).

Las pruebas de Chrome simulan exclusivamente la respuesta del iframe y del buscador para comprobar navegación, ID permitido, privacidad, controles, tamaño móvil, enlace al origen y limpieza; no acceden a ningún video externo ni demuestran que un video concreto pueda reproducirse. Se mantiene el reproductor propio MP4/HLS probado.

## Interfaz de video v9

Cabecera con búsqueda fija, navegación de inicio/favoritos/medios propios que se adapta a celular y escritorio, tarjetas de relación 16:9 con canal y duración cuando el buscador la devuelve, y vista de reproducción con otros resultados de la misma búsqueda (sin recomendación inventada). Los favoritos de metadatos se guardan localmente, sin almacenar archivos externos. La vista integrada sigue requiriendo confirmación y un clic; YouTube conserva anuncios, restricciones y controles. El reproductor propio MP4/HLS no cambia. Las pruebas de diseño incluyen pantalla de 390 px y 320 px y vista de escritorio de 1440 px.

## Acceso al reproductor integrado v10

La selección de una tarjeta en los resultados, los relacionados o los favoritos abre el iframe oficial de YouTube de privacidad mejorada en la pantalla de reproducción. No hay casilla ni botón de confirmación separado: el usuario pulsa el Play nativo del iframe (no autoplay). El aviso de uso autorizado y las condiciones del reproductor permanecen visibles, con enlace a la fuente original; al cambiar de video o volver a la biblioteca se elimina el iframe anterior. No hay extracción o descarga, bloqueo de anuncios ni modificación de la reproducción. El formulario de URL directa conserva su validación de autorización y el reproductor propio MP4/HLS no cambia.

Las pruebas de navegador simulan exclusivamente la respuesta del iframe para verificar la apertura con la selección, su sustitución al navegar, controles oficiales no-autoplay, favoritos y layouts escritorio/móvil, y prueban el reproductor propio con medios sintéticos sin audio. No se reproducen clips externos en las pruebas.
