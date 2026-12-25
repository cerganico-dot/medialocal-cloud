# 25 diciembre 2026 — MediaLocal navegador nativo Android: laboratorio aprobado

**Run:** [51847724073](https://github.com/cerganico-dot/medialocal-cloud/actions/runs/51847724073), job 160293068563, source commit 59cdb027537e4b93589e2ef5c0c21de0cefb648d; todos los pasos concluyeron success. Sin despliegue ni cambios en main.

## Motor y alcance
GeckoView Mozilla **162.0.20261218144139**, resolución de Maven estable oficial; Android Gradle Plugin 9.4.0, Gradle 9.6.0, compile SDK 37.2 y target 34. Mínimo Android 8/API26; APKs ARM64 y x86_64. [Brave Core](https://github.com/brave/brave-core/blob/master/README.md) describe un navegador completo basado en Chromium; no identificamos SDK público de Brave Shields para embeber. Este laboratorio usa GeckoView real con protección general de rastreo Mozilla (ETP), no Brave ni un bloqueador específico de publicidad o de ningún sitio.

## Verificación
- Compilación APK, testDebugUnitTest (NavPolicyTest: cinco casos), APK de pruebas e instalación en emulador Android 15/API 35: success.
- connectedDebugAndroidTest en Pixel 2/API 35 x86_64: BUILD SUCCESSFUL. El caso InsideBrowserTest verifica protección ETP activada, inicio de fixture local, gesto explícito para reproducción, decode de video sintético mudo WebM de 2 s hasta el final, enlace target=_blank dirigido a la misma vista, navegación Atrás y barra URL. El fixture local no consulta ni reproduce contenido externo.
- Las rutas previas fallidas se conservaron: ausencia de SDK/FFmpeg en runner, SDK 37.2 requerido (no 36/37.0), nombres minor de Android SDK y `cd` no persistente entre líneas del arnés. Todas corregidas en la configuración final y la ejecución válida.
 
## APKs y evidencia
- [APK ARM64 debug (ZIP, 102.72 MB)](https://github.com/cerganico-dot/medialocal-cloud/actions/runs/51847724073/artifacts/17871754073). SHA-256 de `app-arm64-v8a-debug.apk`: `bd3b336be30baa98b6cbb3adb2244519f94850412523ab148ebf78bdefa73402`.
- [Ambas ABI + resultados unitarios (ZIP)](https://github.com/cerganico-dot/medialocal-cloud/actions/runs/51847724073/artifacts/17872182689). SHA-256 de `app-x86_64-debug.apk`: `d783b6f130e17d1e0559d62767a6b0208c900dc6bbad78a3ab29619147541078`.
- [Informe de prueba del emulador](https://github.com/cerganico-dot/medialocal-cloud/actions/runs/51847724073/artifacts/17872793378).
- GitHub artifact ZIP tiene retención de siete días y requiere acceso a GitHub; no es release firmada de producción ni instalación automática en teléfono.
 
No se comprobó reproducción real de YouTube, anuncios, login, DRM, hardware físico ARM64, iOS ni reproducción en segundo plano. El reproductor usa navegación web estándar, no extrae o descarga medios, no manipula anuncios y respeta restricciones del sitio. La aplicación no hereda Shields de Brave. Para publicación posterior, validar licencias/avisos de dependencias, firmar release, usar motor actualizado y comprobar el flujo legítimo real. [Guía técnica del laboratorio](../../android-native/README.md).

## Entrega directa del mismo APK
El 25/12 se publicó el binario exacto por solicitud expresa, como prerelease de laboratorio (no producción): [APK ARM64 directo, 205.358.456 bytes](https://github.com/cerganico-dot/medialocal-cloud/releases/download/medialocal-android-lab-20261225-01/MediaLocal-Android-lab-arm64.apk). Run [51848787520](https://github.com/cerganico-dot/medialocal-cloud/actions/runs/51848787520) aprobó los seis pasos: recuperó el artifact original, verificó su SHA256, publicó y volvió a descargar la URL pública, comparó bytes y SHA256. No se recompiló. El digest del asset de release coincide con `bd3b336be30baa98b6cbb3adb2244519f94850412523ab148ebf78bdefa73402`. [Checksum](https://github.com/cerganico-dot/medialocal-cloud/releases/download/medialocal-android-lab-20261225-01/SHA256SUMS.txt) y [atribución](https://github.com/cerganico-dot/medialocal-cloud/releases/download/medialocal-android-lab-20261225-01/DEPENDENCIES.txt). No implica aprobación de la reproducción real de YouTube ni una instalación realizada en dispositivo físico.
