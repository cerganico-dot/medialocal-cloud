# Estado coordinado — MediaLocal
Actualizado 26/12/2026, 20:38 ART.

## Confirmado
- [PWA v10](https://cerganico-dot.github.io/medialocal-cloud/?v=10) búsqueda, favoritos, diseño móvil/desktop, reproductor integrado oficial al seleccionar tarjeta, listo para Play. [CI 18/18](https://github.com/cerganico-dot/medialocal-cloud/actions/runs/51817631168). YouTube conserva anuncios y restricciones.
- Reproductor propio admite video local y archivos HTTPS directos autorizados, HLS (nativo o hls.js), pruebas con patrón sintético silencioso. No extractor ni proxy.
- LibreTube y NewPipe presentan fallos abiertos de reproducción [LibreTube 8959](https://github.com/libre-tube/LibreTube/issues/8959) y [NewPipe 13824](https://github.com/TeamNewPipe/NewPipe/issues/13824). No prometer sustituto Premium estable.
- Brave Android/iOS o Firefox con bloqueador general son navegadores alternativos; no heredan protecciones dentro de MediaLocal por abrir un iframe, ni equivalen a SDK Brave.

## Prototipos dentro de la app
- Requisito: navegar y reproducir dentro de MediaLocal, sin redirigir a otra app. No se modifica v10 hasta verificar.
- [Android GeckoView](https://github.com/cerganico-dot/medialocal-cloud/tree/lab/android-geckoview-20261225): motor Mozilla embebido, barra y navegación interna. APK ARM64 debug compilado, 5 unitarias y prueba en emulador Android 35 aprobadas (clip sintético mudo, navegación interna). [CI](https://github.com/cerganico-dot/medialocal-cloud/actions/runs/51847724073), [artifact](https://github.com/cerganico-dot/medialocal-cloud/actions/runs/51847724073/artifacts/17871754073), [informe](https://github.com/cerganico-dot/medialocal-cloud/blob/lab/android-geckoview-20261225/lab/evidence/android-native-gecko-qualification-20261225.md). [APK ARM64 directo](https://github.com/cerganico-dot/medialocal-cloud/releases/download/medialocal-android-lab-20261225-01/MediaLocal-Android-lab-arm64.apk) prerelease pública, SHA256 idéntico al APK aprobado, 205.36 MB, Android 8+, debug. [CI de entrega](https://github.com/cerganico-dot/medialocal-cloud/actions/runs/51848787520). No es Brave/Shields; YouTube y publicidad no verificados.
- [iOS WKWebView](https://github.com/cerganico-dot/medialocal-cloud/tree/lab/ios-webkit-shell-20261225/ios-lab): código aislado y [primer CI simulador cancelado antes de empezar](https://github.com/cerganico-dot/medialocal-cloud/actions/runs/51846082903), sin evidencia de compilación; [segundo intento macos-15-intel](https://github.com/cerganico-dot/medialocal-cloud/actions/runs/51848642340) compiló y aprobó reproducción silenciosa local/navegación; filtro sintético falló, 1/2; job cancelado al límite, sin IPA. Argentina: ruta WebKit nativa, no motor Brave/Blink embebible verificado; firma de iPhone pendiente.
- Pruebas sólo con archivos autorizados o sintéticos silenciosos, no extracción/proxy de YouTube ni descarga de material protegido. Bloqueo de contenido general, no prometer reproducción sin anuncios. Especificar claramente qué se comprobó y qué falta.

Leer estado y evidencia antes de duplicar implementación; sin gastos ni servicios nuevos.

**Resultado de prueba Android real de la aplicación:** el navegador integrado mantiene el reproductor y anuncios de YouTube. No cumple el objetivo de reproducción propia universal. No confundir navegación web con integración de un reproductor independiente; no se aprobó otro APK ni una solución sin anuncios.

## 26/12/2026 — versión web nativa sin iframe (20:38 ART)
El chat original reportó publicar el cambio v12 (sin reproductor oficial de YouTube). Verificación de [código fuente v12](https://github.com/cerganico-dot/medialocal-cloud/blob/4c65c83ad97498123e07a15ff5f54ec85f286b0d/app.js#L314): si un resultado no tiene una fuente directa autorizada, muestra no disponible y no abre iframe. La publicación de producción fue reportada en aquel chat, no revalidada en este registro. Search debe conservar catálogo YouTube; reproducción universal de resultados en player propio, sin anuncios, sigue sin resolver. No confundir con v10 ni con APK GeckoView anterior. Pruebas FFmpeg/mpv sobre NASA silenciosa devolvieron 403; no afirmar reproducción general.
