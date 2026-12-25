'use strict';
const $ = (sel) => document.querySelector(sel);
const media = [{ id: 'demo-silencioso', title: 'Prueba de reproducción sin audio', desc: 'Patrón visual original generado para MediaLocal; no contiene audio. Se sirve desde esta misma página.', src: 'demo/medialocal-test.mp4', type: 'mp4', poster: 'demo/poster.svg', duration: '0:06', downloadable: true }, { id: 'demo-hls-silencioso', title: 'Prueba HLS sin audio', desc: 'Patrón visual propio de 6 segundos, dividido en tres segmentos. No contiene audio ni se conecta a YouTube.', src: 'demo/hls/test.m3u8', type: 'hls', poster: 'demo/poster.svg', duration: '0:06', downloadable: false }];
const FAV_KEY = 'medialocal_favorites';
const headerStatus = $('#status'), grid = $('#grid'), empty = $('#empty'), count = $('#library-count');
const searchInput = $('#search'), libraryView = $('#library-view'), playerView = $('#player-view');
const video = $('#video'), playerStatus = $('#player-status'), playBtn = $('#play-toggle'), retryBtn = $('#retry');
const title = $('#title'), desc = $('#desc'), favBtn = $('#fav-btn'), dlBtn = $('#dl-btn');
let favorites = new Set(loadFavorites()), currentItem = null, hls = null, hlsPromise, loadId = 0, searchId = 0, searchController;
let view = 'library', searchItems = null, localUrl = null, terminalFailure = false;
let currentYoutube = null;
const youtubeView = $('#youtube-view'), youtubeFrame = $('#youtube-frame');

function loadFavorites() {
  try { const value = JSON.parse(localStorage.getItem(FAV_KEY) || '[]'); return Array.isArray(value) ? value : []; }
  catch { return []; }
}
function saveFavorites() { try { localStorage.setItem(FAV_KEY, JSON.stringify([...favorites])); } catch {} }
function toggleFavorite(id) { if (favorites.has(id)) favorites.delete(id); else favorites.add(id); saveFavorites(); updateFav(); render(); }
function updateFav() {
  favBtn.hidden = !currentItem || !currentItem.id || !media.some(x => x.id === currentItem.id);
  favBtn.textContent = currentItem && favorites.has(currentItem.id) ? '★ Favorito' : '☆ Favorito';
}
function updateConnection() { headerStatus.textContent = navigator.onLine === false ? 'Sin conexión' : 'Online'; }
window.addEventListener('online', updateConnection);
window.addEventListener('offline', updateConnection);
updateConnection();

function render() {
  const items = view === 'favorites' ? media.filter(m => favorites.has(m.id)) : searchItems ?? media;
  grid.replaceChildren();
  empty.hidden = items.length > 0;
  count.textContent = items.length + (view === 'favorites' ? ' favoritos' : searchItems !== null ? ' resultados' : ' videos');
  items.forEach(item => {
    const card = $('#item-tpl').content.cloneNode(true);
    const button = card.querySelector('.card-open'), img = card.querySelector('.thumb'), mark = card.querySelector('.fav-mark');
    if (item.poster) img.src = item.poster; else img.hidden = true;
    img.alt = '';
    card.querySelector('.type-badge').textContent = item.source ? 'YOUTUBE · VER AQUÍ' : item.type.toUpperCase();
    card.querySelector('.card-title').textContent = item.title;
    card.querySelector('.card-meta').textContent = item.source ? item.author + ' · Reproductor integrado' : item.duration;
    button.setAttribute('aria-label', item.source ? 'Ver aquí: ' + item.title : 'Reproducir: ' + item.title);
    button.addEventListener('click', () => {
      if (item.source) openYoutube(item);
      else openPlayer(item);
    });
    if (!item.source) {
      mark.hidden = false;
      mark.textContent = favorites.has(item.id) ? '★' : '☆';
      mark.setAttribute('aria-label', favorites.has(item.id) ? 'Quitar favorito' : 'Agregar favorito');
      mark.addEventListener('click', () => toggleFavorite(item.id));
    }
    grid.append(card);
  });
}
function setView(nextView) {
  if (currentItem) closePlayer(false);
  if (currentYoutube) closeYoutube(false);
  view = nextView;
  $('#tab-library').setAttribute('aria-selected', String(view === 'library'));
  $('#tab-favorites').setAttribute('aria-selected', String(view === 'favorites'));
  render();
}
$('#tab-library').addEventListener('click', () => setView('library'));
$('#tab-favorites').addEventListener('click', () => setView('favorites'));

function safeThumbnail(raw) {
  try { const u = new URL(raw); return u.protocol === 'https:' ? u.href : ''; } catch { return ''; }
}
function searchVideos(e) {
  e.preventDefault();
  const q = searchInput.value.trim();
  if (!q) return clearSearch();
  searchController?.abort();
  const controller = new AbortController(), id = ++searchId;
  searchController = controller;
  if (currentItem) closePlayer(false);
  view = 'library';
  setView('library');
  headerStatus.textContent = 'Buscando…';
  const base = new URL($('#endpoint').value);
  const url = new URL('/api/v1/search', base);
  url.search = new URLSearchParams({ q, type: 'video' });
  let timer = setTimeout(() => controller.abort(), 15000);
  fetch(url, { signal: controller.signal })
    .then(res => { if (!res.ok) throw new Error('HTTP ' + res.status); return res.json(); })
    .then(data => {
      if (id !== searchId) return;
      const list = Array.isArray(data) ? data : (Array.isArray(data.videos) ? data.videos : []);
      searchItems = list.filter(v => v && /^[A-Za-z0-9_-]{11}$/.test(v.videoId || v.id || '')).map(v => ({
        id: v.videoId || v.id,
        title: v.title || 'Video de YouTube',
        author: v.author || 'YouTube',
        source: 'https://www.youtube.com/watch?v=' + encodeURIComponent(v.videoId || v.id),
        poster: safeThumbnail(v.videoThumbnails?.[0]?.url || v.thumbnailUrl),
        type: 'source'
      }));
      headerStatus.textContent = searchItems.length + ' resultados';
      render();
    })
    .catch(err => {
      if (id !== searchId) return;
      headerStatus.textContent = err.name === 'AbortError' ? 'Búsqueda sin respuesta. Reintentá.' : 'Error de búsqueda. Reintentá.';
      searchItems = null;
      render();
    }).finally(() => { clearTimeout(timer); if (searchController === controller) searchController = null; });
}
function clearSearch() {
  ++searchId; searchController?.abort(); searchController = null; searchItems = null;
  searchInput.value = ''; setView('library'); updateConnection(); searchInput.focus();
}
$('#search-form').addEventListener('submit', searchVideos);
$('#clear-search').addEventListener('click', clearSearch);

function mediaMessage(message, canRetry = false) { playerStatus.textContent = message; retryBtn.hidden = !canRetry; }
function mediaFailure(message) { terminalFailure = true; playBtn.disabled = true; mediaMessage(message, true); }
function destroyPlayback(keepLocal = false) {
  ++loadId;
  if (hls) { hls.destroy(); hls = null; }
  video.pause();
  video.removeAttribute('src');
  video.load();
  if (!keepLocal && localUrl) { URL.revokeObjectURL(localUrl); localUrl = null; }
}
function getHls() {
  if (window.Hls) return Promise.resolve(window.Hls);
  if (!hlsPromise) {
    hlsPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/hls.js@1.6.13/dist/hls.min.js';
      const timer = setTimeout(() => { script.remove(); reject(new Error('Tiempo de espera HLS')); }, 12000);
      script.onload = () => { clearTimeout(timer); if (window.Hls) resolve(window.Hls); else { script.remove(); reject(new Error('HLS no disponible')); } };
      script.onerror = () => { clearTimeout(timer); script.remove(); reject(new Error('HLS no disponible')); };
      document.head.append(script);
    }).catch(error => { hlsPromise = null; throw error; });
  }
  return hlsPromise;
}
async function loadCurrent() {
  if (!currentItem) return;
  destroyPlayback(true);
  const id = loadId, item = currentItem;
  video.poster = item.poster || '';
  terminalFailure = false;
  playBtn.disabled = true;
  mediaMessage('Cargando video…');
  if (item.type === 'hls' && !video.canPlayType('application/vnd.apple.mpegurl')) {
    try {
      const Hls = await getHls();
      if (id !== loadId) return;
      if (!Hls.isSupported()) throw new Error('HLS no compatible');
      const instance = new Hls();
      hls = instance;
      let mediaRecoveries = 0;
      instance.on(Hls.Events.ERROR, (_, info) => {
        if (id !== loadId || terminalFailure) return;
        if (!info.fatal) {
          if (info.type === Hls.ErrorTypes.NETWORK_ERROR) mediaMessage('Reconectando HLS…');
          return;
        }
        if (info.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRecoveries++ === 0) {
          mediaMessage('Recuperando video HLS…');
          instance.recoverMediaError();
          return;
        }
        mediaFailure('No se pudo abrir HLS. Verificá permisos, URL, conexión y CORS del servidor. Podés reintentar.');
        instance.stopLoad();
      });
      instance.once(Hls.Events.MEDIA_ATTACHED, () => {
        if (id === loadId && hls === instance) instance.loadSource(item.src);
      });
      instance.attachMedia(video);
    } catch {
      if (id === loadId) mediaFailure('Tu navegador no admite HLS o no pudo cargar el soporte. Probá un MP4 autorizado o reintentá.');
    }
  } else {
    video.src = item.src;
    video.load();
  }
}
function openPlayer(item) {
  if (currentYoutube) closeYoutube(false);
  destroyPlayback();
  currentItem = item;
  title.textContent = item.title;
  desc.textContent = item.desc || '';
  dlBtn.hidden = !item.downloadable;
  if (item.downloadable) { dlBtn.href = item.src; dlBtn.download = item.filename || 'medialocal-test.mp4'; }
  else dlBtn.removeAttribute('href');
  updateFav();
  libraryView.classList.add('hidden'); playerView.classList.remove('hidden');
  playBtn.textContent = '▶ Reproducir';
  loadCurrent();
  playBtn.focus();
}
function closePlayer(doFocus = true) {
  currentItem = null;
  destroyPlayback();
  dlBtn.removeAttribute('href');
  playerView.classList.add('hidden'); libraryView.classList.remove('hidden');
  if (doFocus) searchInput.focus();
}
$('#back').addEventListener('click', () => closePlayer());
favBtn.addEventListener('click', () => { if (currentItem?.id) toggleFavorite(currentItem.id); });
retryBtn.addEventListener('click', loadCurrent);
playBtn.addEventListener('click', async () => {
  if (!currentItem) return;
  const id = loadId;
  if (!video.paused) return video.pause();
  if (video.ended) video.currentTime = 0;
  try { await video.play(); }
  catch {
    if (currentItem && id === loadId) mediaMessage('No se pudo reproducir. Revisá formato o conexión; también podés reintentar.', true);
  }
});
video.addEventListener('loadedmetadata', () => { if (currentItem && !terminalFailure) { playBtn.disabled = false; mediaMessage('Video listo.'); } });
video.addEventListener('playing', () => { if (currentItem && !terminalFailure) { playBtn.disabled = false; mediaMessage('Reproduciendo'); playBtn.textContent = '❚❚ Pausar'; } });
video.addEventListener('pause', () => { playBtn.textContent = '▶ Reproducir'; if (currentItem && !terminalFailure && !video.ended && video.readyState >= 1 && !video.error) mediaMessage('Pausado'); });
video.addEventListener('ended', () => { if (currentItem) { mediaMessage('Video finalizado.'); playBtn.textContent = '▶ Reproducir'; } });
video.addEventListener('waiting', () => { if (currentItem && !terminalFailure && !video.paused) mediaMessage('Cargando video…'); });
video.addEventListener('error', () => {
  if (!currentItem || terminalFailure || !video.error) return;
  if (currentItem.type === 'hls' && hls) return; // HLS.js handles MediaSource recovery itself
  const errors = { 1: 'Reproducción interrumpida.', 2: 'No se pudo acceder al archivo.', 3: 'Error al decodificar el video.', 4: 'Formato o fuente no compatible.' };
  mediaFailure((errors[video.error.code] || 'Error de reproducción.') + ' Revisá la fuente y el formato.');
});

$('#local-file').addEventListener('change', e => {
  const file = e.target.files?.[0];
  if (!file) return;
  e.target.value = '';
  if (!(file.type.startsWith('video/') || /\.(mp4|webm|m4v|mov)$/i.test(file.name))) {
    $('#source-message').textContent = 'Seleccioná un archivo de video compatible.';
    return;
  }
  const src = URL.createObjectURL(file);
  openPlayer({ title: file.name, filename: file.name, src, desc: 'Archivo local. No se envía a ningún servidor.', type: 'file', downloadable: true });
  localUrl = src;
});

function directMediaUrl(raw) {
  let u;
  try { u = new URL(raw.trim()); } catch { throw new Error('Ingresá una URL HTTPS válida.'); }
  if (u.protocol !== 'https:' || u.username || u.password) throw new Error('Ingresá una URL HTTPS sin credenciales.');
  const host = u.hostname.toLowerCase();
  if (/(^|\.)(youtube\.com|youtu\.be|googlevideo\.com|youtube-nocookie\.com|ytimg\.com|netflix\.com|nflxvideo\.net|spotify\.com|scdn\.co|disneyplus\.com|hulu\.com|primevideo\.com|tiktok\.com|instagram\.com|facebook\.com|fbcdn\.net)$/.test(host)) {
    throw new Error('Los servicios de video deben abrirse en su fuente original; ingresá un archivo directo autorizado.');
  }
  if (!/\.(mp4|m4v|webm|m3u8|mov)$/i.test(u.pathname)) throw new Error('La URL debe apuntar al archivo .mp4, .m4v, .webm, .mov o .m3u8, no a una página.');
  return u.href;
}
$('#direct-form').addEventListener('submit', e => {
  e.preventDefault();
  const message = $('#source-message');
  if (!$('#direct-rights').checked) { message.textContent = 'Confirmá que es una fuente autorizada.'; return; }
  try {
    const src = directMediaUrl($('#direct-url').value);
    const path = new URL(src).pathname;
    const type = /\.m3u8$/i.test(path) ? 'hls' : /\.webm$/i.test(path) ? 'webm' : 'mp4';
    if (type !== $('#direct-type').value) throw new Error('El formato elegido no coincide con el archivo.');
    message.textContent = '';
    openPlayer({ title: 'Video directo autorizado', src, type, desc: 'Fuente directa elegida por vos. El contenido se reproduce en el navegador.' });
  } catch (err) { message.textContent = err.message; }
});
// Official YouTube iframe integration. The media element and direct-media resolver
// above remain separate; never extract or proxy a YouTube media URL.
function youtubeId(raw) { return typeof raw === 'string' && /^[A-Za-z0-9_-]{11}$/.test(raw) ? raw : null; }
function youtubeLink(id, embed = false) {
  if (!youtubeId(id)) throw new Error('Identificador de video inválido.');
  if (!embed) return 'https://www.youtube.com/watch?v=' + id;
  const u = new URL('https://www.youtube-nocookie.com/embed/' + id);
  u.search = new URLSearchParams({playsinline:'1', controls:'1', autoplay:'0', enablejsapi:'0'});
  return u.href;
}
function clearYoutubeFrame() {
  youtubeFrame.replaceChildren();
  youtubeFrame.hidden = true;
}
function openYoutube(item) {
  const id = youtubeId(item?.id);
  if (!id) return;
  if (currentItem) closePlayer(false);
  if (currentYoutube) closeYoutube(false);
  currentYoutube = { id, title: String(item.title || 'Video de YouTube'), author: String(item.author || 'YouTube') };
  $('#youtube-title').textContent = currentYoutube.title;
  $('#youtube-description').textContent = currentYoutube.author;
  $('#youtube-source').href = youtubeLink(id);
  $('#youtube-rights').checked = false;
  $('#youtube-load').disabled = true;
  $('#youtube-load').textContent = 'Mostrar reproductor';
  $('#youtube-status').textContent = 'El reproductor es de YouTube. Puede mostrar anuncios.';
  clearYoutubeFrame();
  libraryView.classList.add('hidden'); youtubeView.classList.remove('hidden');
  $('#youtube-back').focus();
}
function closeYoutube(doFocus = true) {
  currentYoutube = null;
  clearYoutubeFrame();
  $('#youtube-source').removeAttribute('href');
  $('#youtube-rights').checked = false;
  $('#youtube-load').disabled = true;
  youtubeView.classList.add('hidden'); libraryView.classList.remove('hidden');
  if (doFocus) searchInput.focus();
}
$('#youtube-back').addEventListener('click', () => closeYoutube());
$('#youtube-rights').addEventListener('change', e => {
  const allowed = !!currentYoutube && !!e.target.checked;
  $('#youtube-load').disabled = !allowed;
  if (!allowed) clearYoutubeFrame();
});
$('#youtube-load').addEventListener('click', () => {
  if (!currentYoutube || !$('#youtube-rights').checked) return;
  clearYoutubeFrame();
  const iframe = document.createElement('iframe');
  iframe.src = youtubeLink(currentYoutube.id, true);
  iframe.title = 'Reproductor de YouTube: ' + currentYoutube.title;
  iframe.allow = 'encrypted-media; picture-in-picture; fullscreen';
  iframe.allowFullscreen = true;
  iframe.referrerPolicy = 'strict-origin-when-cross-origin';
  youtubeFrame.append(iframe);
  youtubeFrame.hidden = false;
  $('#youtube-load').textContent = 'Volver a cargar reproductor';
  $('#youtube-status').textContent = 'Usá los controles del reproductor. Si el video no se puede insertar, abrilo en YouTube. Puede mostrar anuncios.';
});
window.addEventListener('pagehide', () => {
  if (currentItem) closePlayer(false);
  if (currentYoutube) closeYoutube(false);
});
render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
