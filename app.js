'use strict';
const $ = (sel) => document.querySelector(sel);
// Technical diagnostics; never displayed in the normal catalog.
if ($('#diagnostic-source-template') && new URLSearchParams(location.search).get('diagnostics') === '1') {
  $('#library-view').append($('#diagnostic-source-template').content.cloneNode(true));
}
const media = [{ id: 'demo-silencioso', title: 'Prueba de reproducción sin audio', desc: 'Patrón visual original generado para MediaLocal; no contiene audio. Se sirve desde esta misma página.', src: 'demo/medialocal-test.mp4', type: 'mp4', poster: 'demo/poster.svg', duration: '0:06', downloadable: true }, { id: 'demo-hls-silencioso', title: 'Prueba HLS sin audio', desc: 'Patrón visual propio de 6 segundos, dividido en tres segmentos. No contiene audio ni se conecta a YouTube.', src: 'demo/hls/test.m3u8', type: 'hls', poster: 'demo/poster.svg', duration: '0:06', downloadable: false }];
const FAV_KEY = 'medialocal_favorites';
const FAV_META_KEY = 'medialocal_favorite_videos_v1';
const headerStatus = $('#status'), grid = $('#grid'), empty = $('#empty'), count = $('#library-count');
const searchInput = $('#search'), libraryView = $('#library-view'), playerView = $('#player-view');
const video = $('#video'), playerStatus = $('#player-status'), playBtn = $('#play-toggle'), retryBtn = $('#retry');
const title = $('#title'), desc = $('#desc'), favBtn = $('#fav-btn'), dlBtn = $('#dl-btn');
let favorites = new Set(loadFavorites()), currentItem = null, hls = null, hlsPromise, loadId = 0, searchId = 0, searchController;
let view = 'library', searchItems = null, searchLabel = '', localUrl = null, terminalFailure = false, browseScrollY = 0;
let favoriteVideos = loadFavoriteVideos();
let currentYoutube = null;
let videoFilter = 'all', directOnly = false;
let searchPhase = 'idle', searchMessage = '';
const youtubeView = $('#youtube-view'), youtubeFrame = $('#youtube-frame');

function loadFavorites() {
  try { const value = JSON.parse(localStorage.getItem(FAV_KEY) || '[]'); return Array.isArray(value) ? value : []; }
  catch { return []; }
}
function loadFavoriteVideos() {
  try {
    const rows = JSON.parse(localStorage.getItem(FAV_META_KEY) || '[]');
    const result = new Map();
    if (!Array.isArray(rows)) return result;
    for (const row of rows) {
      const item = searchItem(row); if (item && favorites.has(item.id)) result.set(item.id, item);
    }
    return result;
  } catch { return new Map(); }
}
function saveFavorites() {
  try {
    localStorage.setItem(FAV_KEY, JSON.stringify([...favorites]));
    localStorage.setItem(FAV_META_KEY, JSON.stringify([...favoriteVideos.values()].map(item => ({videoId:item.id,title:item.title,author:item.author,thumbnailUrl:item.poster,duration:item.duration,liveNow:item.live, sourceKind:item.sourceKind, directPlayback:item.directPlayback, sourcePage:item.sourcePage}))));
  } catch {}
}
function toggleFavorite(id, item) {
  if (!id) return;
  if (favorites.has(id)) { favorites.delete(id); favoriteVideos.delete(id); }
  else { favorites.add(id); if (item?.source) favoriteVideos.set(id,item); }
  saveFavorites(); updateFav(); render();
  if (currentYoutube) renderYoutubeRelated();
}
function favoriteState(button,id) {
  const active = !!id && favorites.has(id);
  button.textContent = active ? '★ Favorito' : '☆ Favorito';
  button.setAttribute('aria-pressed',String(active));
}
function updateFav() {
  favBtn.hidden = !currentItem || !currentItem.id || !(currentItem.source || media.some(x => x.id === currentItem.id));
  favoriteState(favBtn,currentItem?.id);
  favoriteState($('#youtube-fav'),currentYoutube?.id);
}
function updateConnection() { headerStatus.textContent = navigator.onLine === false ? 'Sin conexión' : 'Online'; }
window.addEventListener('online', updateConnection);
window.addEventListener('offline', updateConnection);
updateConnection();

function channelInitial(item) {
  return [...String(item.author || 'MediaLocal').trim()][0]?.toUpperCase() || 'M';
}
function favoriteItems() {
  return [...media.filter(m => favorites.has(m.id)), ...[...favoriteVideos.values()].filter(m => favorites.has(m.id))];
}
function render() {
  const isFav = view === 'favorites', isSearch = !isFav && searchItems !== null;
  const allItems = isFav ? favoriteItems() : searchItems ?? media;
  const items = !isSearch || videoFilter === 'all' ? allItems : allItems.filter(item => videoFilter === 'live' ? item.live : !item.live);
  const explore = $('#explore'), filters = $('#video-filters');
  $('#direct-mode')?.setAttribute('aria-pressed', String(directOnly));
  if (explore) {
    explore.hidden = isFav;
    explore.querySelectorAll('[data-topic]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.topic === (isSearch ? searchLabel : ''))));
  }
  if (filters) {
    filters.hidden = !isSearch || searchPhase !== 'ready';
    filters.querySelectorAll('[data-filter]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.filter === videoFilter)));
  }
  $('#library-heading').textContent = isFav ? 'Favoritos' : isSearch ? 'Resultados de búsqueda' : 'Inicio';
  $('#library-context').textContent = isFav ? 'Videos que guardaste para ver más tarde.' : isSearch ? (directOnly ? 'Fuentes directas para “' : 'Resultados para “') + searchLabel + '”' : 'Buscá por título o canal, o elegí un tema para explorar.';
  if ($('#source-panel')) $('#source-panel').hidden = isFav || isSearch;
  grid.setAttribute('aria-busy', String(isSearch && searchPhase === 'loading'));
  grid.replaceChildren();
  empty.hidden = items.length > 0;
  empty.textContent = isFav ? 'Todavía no guardaste videos. Tocá la estrella de un video para agregarlo.' : isSearch ? (videoFilter === 'all' ? (directOnly ? 'No hay fuentes directas autorizadas para esta búsqueda.' : 'No encontramos videos para esta búsqueda.') : 'No hay videos de este tipo en los resultados.') : 'No hay videos en esta vista.';
  if (isSearch && (searchPhase === 'loading' || searchPhase === 'error')) empty.textContent = searchMessage;
  count.textContent = isSearch && searchPhase === 'loading' ? 'Buscando…' : items.length + (isFav ? ' favoritos' : isSearch ? ' resultados' : ' videos');
  items.forEach(item => {
    const card = $('#item-tpl').content.cloneNode(true);
    const button = card.querySelector('.card-open'), img = card.querySelector('.thumb'), mark = card.querySelector('.fav-mark');
    if (item.poster) { img.src = item.poster; img.addEventListener('error', () => { img.hidden=true; }, {once:true}); } else img.hidden = true;
    img.alt = '';
    card.querySelector('.type-badge').textContent = item.directPlayback ? 'REPRODUCTOR PROPIO' : item.source ? 'YouTube integrado' : item.type.toUpperCase();
    const duration = card.querySelector('.duration-badge');
    duration.hidden = !item.duration && !item.live;
    duration.textContent = item.live ? 'EN VIVO' : item.duration || '';
    duration.classList.toggle('live',!!item.live);
    card.querySelector('.channel-avatar').textContent = channelInitial(item);
    card.querySelector('.card-title').textContent = item.title;
    card.querySelector('.card-meta').textContent = item.source ? item.author : 'MediaLocal · Archivo propio';
    button.setAttribute('aria-label', item.source ? 'Ver aquí: ' + item.title : 'Reproducir: ' + item.title);
    button.addEventListener('click', () => {
      if (item.source) openSearchVideo(item);
      else openPlayer(item);
    });
    mark.hidden = false;
    mark.textContent = favorites.has(item.id) ? '★' : '☆';
    mark.setAttribute('aria-label', (favorites.has(item.id) ? 'Quitar favorito: ' : 'Agregar favorito: ') + item.title);
    mark.setAttribute('aria-pressed',String(favorites.has(item.id)));
    mark.addEventListener('click', () => toggleFavorite(item.id,item));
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
$('#brand-home').addEventListener('click', () => { clearSearch(); window.scrollTo(0,0); });
$('#tab-library').addEventListener('click', () => { clearSearch(); window.scrollTo(0,0); });
$('#tab-favorites').addEventListener('click', () => { setView('favorites'); window.scrollTo(0,0); });

function safeThumbnail(raw) {
  try { const u = new URL(raw); return u.protocol === 'https:' ? u.href : ''; } catch { return ''; }
}
function videoDuration(value) {
  const seconds = Number(value);
  if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 604800) return '';
  const n = Math.floor(seconds), m = Math.floor(n/60), sec = String(n%60).padStart(2,'0');
  return m >= 60 ? Math.floor(m/60) + ':' + String(m%60).padStart(2,'0') + ':' + sec : m + ':' + sec;
}
function openSearchVideo(item) {
  if (item.directPlayback) {
    openPlayer({...item, src:item.directPlayback.url, type:item.directPlayback.type, desc:'Fuente directa autorizada · ' + item.author, downloadable:false});
  } else if ((!directOnly || view === 'favorites') && item.sourceKind !== 'direct') openYoutube(item);
}
function searchItem(v) {
  const id = v?.videoId || v?.id;
  const standalone = v?.sourceKind === 'direct';
  if (!youtubeId(id) && !(standalone && /^ml-[a-z0-9-]{1,60}$/.test(id || ''))) return null;
  let directPlayback = null;
  try {
    const url = directMediaUrl(v.directPlayback?.url || '');
    const ext = new URL(url).pathname.toLowerCase();
    const type = ext.endsWith('.m3u8') ? 'hls' : ext.endsWith('.webm') ? 'webm' : 'mp4';
    if (v.directPlayback.type === type) directPlayback = {url,type};
  } catch {}
  if (standalone && !directPlayback) return null;
  const given = typeof v.duration === 'string' && /^\d{1,3}:\d{2}(:\d{2})?$/.test(v.duration) ? v.duration : '';
  return {
    id, directPlayback, title:String(v.title || 'Video de YouTube').slice(0,500), author:String(v.author || 'YouTube').slice(0,250),
    sourcePage:standalone ? safeThumbnail(v.sourcePage) : '', sourceKind:standalone ? 'direct' : 'youtube', source:standalone ? directPlayback.url : youtubeLink(id), poster:safeThumbnail(v.videoThumbnails?.[0]?.url || v.thumbnailUrl),
    duration:videoDuration(v.lengthSeconds || v.durationSeconds || v.duration) || given,
    live:v.liveNow === true || v.isLive === true, type:'source'
  };
}
function renderRelated(panel, items, currentId, open) {
  const list = panel.querySelector('.related-list'); list.replaceChildren();
  const others = items.filter(item => item.id !== currentId).slice(0,20);
  panel.hidden = !others.length;
  for (const item of others) {
    const button = document.createElement('button'); button.type='button'; button.className='related-button';
    button.setAttribute('aria-label','Ver otro video: ' + item.title);
    const thumb = document.createElement('div'); thumb.className='related-thumb'; thumb.textContent='▶';
    if (item.poster) { const img=document.createElement('img'); img.src=item.poster; img.alt=''; img.loading='lazy'; img.addEventListener('error',()=>{img.hidden=true;},{once:true}); thumb.append(img); }
    if (item.duration || item.live) { const badge=document.createElement('span'); badge.className='duration-badge'+(item.live?' live':''); badge.textContent=item.live?'EN VIVO':item.duration; thumb.append(badge); }
    const copy=document.createElement('div'); copy.style.minWidth='0';
    const name=document.createElement('div'); name.className='related-title'; name.textContent=item.title;
    const channel=document.createElement('div'); channel.className='related-channel'; channel.textContent=item.author || 'MediaLocal';
    copy.append(name,channel); button.append(thumb,copy); button.addEventListener('click',()=>open(item)); list.append(button);
  }
}
function renderYoutubeRelated() {
  if (!currentYoutube) return;
  const isFav = view === 'favorites';
  $('#youtube-related-title').textContent = isFav ? 'También en tus favoritos' : 'Más videos de la búsqueda';
  renderRelated($('#youtube-related'),isFav ? favoriteItems().filter(x=>x.source) : searchItems || [],currentYoutube.id,openSearchVideo);
}
function rememberBrowsePosition() { if (!currentItem && !currentYoutube) browseScrollY = window.scrollY; }
function restoreBrowsePosition(doFocus) {
  if (doFocus) { window.scrollTo(0,browseScrollY); searchInput.focus({preventScroll:true}); }
}
const SEARCH_BASE = new URL($('#endpoint').value);
function warmSearch() {
  // A single request on page entry starts the free service if it is asleep.
  // No background polling or paid resources.
  const signal = AbortSignal.timeout ? AbortSignal.timeout(90000) : undefined;
  fetch(new URL('/health', SEARCH_BASE), {cache:'no-store', signal}).catch(() => {});
}
async function searchVideos(e) {
  e.preventDefault();
  const q = searchInput.value.trim();
  if (!q) return clearSearch();
  videoFilter = 'all';
  searchController?.abort();
  const controller = new AbortController(), id = ++searchId;
  searchController = controller;
  searchItems = []; searchLabel = q;
  searchPhase = 'loading'; searchMessage = 'Buscando videos…';
  setView('library');
  headerStatus.textContent = 'Buscando…';
  if (q.length < 2 || q.length > 100) {
    searchPhase = 'error'; searchMessage = 'Escribí entre 2 y 100 caracteres para buscar.';
    headerStatus.textContent = 'Revisá la búsqueda'; searchController = null; render(); return;
  }
  const url = new URL('/api/v1/search', SEARCH_BASE);
  const ownMode = directOnly;
  url.search = new URLSearchParams({q, type:ownMode ? 'direct' : 'video'});
  const timer = setTimeout(() => controller.abort(), 90000);
  const slowTimer = setTimeout(() => {
    if (id === searchId && searchPhase === 'loading') {
      searchMessage = 'El buscador está iniciando o respondiendo lentamente. Esperá un momento…';
      headerStatus.textContent = 'Conectando…'; render();
    }
  }, 8000);
  try {
    let data;
    for (let attempt=0; attempt<2; attempt++) {
      try {
        const res = await fetch(url, {signal:controller.signal});
        if (!res.ok) {
          const err = new Error('HTTP ' + res.status);
          err.retryable = [429,502,503,504].includes(res.status);
          throw err;
        }
        data = await res.json();
        break;
      } catch (err) {
        if (controller.signal.aborted || attempt || !(err.retryable || err instanceof TypeError)) throw err;
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
    }
    if (id !== searchId) return;
    const list = Array.isArray(data) ? data : data?.videos;
    if (!Array.isArray(list)) throw new Error('Respuesta inválida');
    searchItems = [...new Map(list.map(searchItem).filter(item=>item && (!ownMode || item.directPlayback)).map(item=>[item.id,item])).values()];
    searchPhase = 'ready'; searchMessage = '';
    headerStatus.textContent = searchItems.length + ' resultados';
    render();
  } catch(err) {
    if (id !== searchId) return;
    searchPhase = 'error';
    searchMessage = controller.signal.aborted ? 'El buscador tardó demasiado. Tocá la lupa para reintentar.' : 'El servicio de búsqueda no respondió correctamente. Tocá la lupa para reintentar.';
    headerStatus.textContent = 'Error de búsqueda';
    render();
  } finally {
    clearTimeout(timer); clearTimeout(slowTimer);
    if (searchController === controller) searchController = null;
  }
}
function clearSearch() {
  ++searchId; searchController?.abort(); searchController = null; searchItems = null; searchLabel = ''; videoFilter = 'all';
  directOnly = false; searchPhase = 'idle'; searchMessage = ''; searchInput.value = ''; setView('library'); updateConnection(); searchInput.focus();
}
$('#direct-mode')?.addEventListener('click', () => {
  directOnly = !directOnly;
  if (directOnly && !searchInput.value.trim()) searchInput.value = 'Catálogo';
  if (!directOnly && searchInput.value.trim() === 'Catálogo') { clearSearch(); return; }
  searchVideos({preventDefault(){}});
});
$('#search-form').addEventListener('submit', searchVideos);
$('#clear-search').addEventListener('click', clearSearch);
$('#explore')?.addEventListener('click', e => {
  const b = e.target.closest('[data-topic]');
  if (!b) return;
  if (!b.dataset.topic) return clearSearch();
  searchInput.value = b.dataset.topic;
  searchVideos({preventDefault(){}});
});
$('#video-filters')?.addEventListener('click', e => {
  const b = e.target.closest('[data-filter]');
  if (!b || !['all','live','recorded'].includes(b.dataset.filter)) return;
  videoFilter = b.dataset.filter;
  render();
});
$('#menu-toggle')?.addEventListener('click', () => {
  const collapsed = document.body.classList.toggle('nav-collapsed');
  $('#menu-toggle').setAttribute('aria-expanded', String(!collapsed));
});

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
  rememberBrowsePosition();
  if (currentYoutube) closeYoutube(false);
  destroyPlayback();
  currentItem = item;
  title.textContent = item.title;
  desc.textContent = item.desc || '';
  if (item.sourcePage) {
    const credit = document.createElement('a');
    credit.href = item.sourcePage; credit.target = '_blank'; credit.rel = 'noopener noreferrer';
    credit.textContent = 'Ver publicación original ↗';
    desc.append(' · ', credit);
  }
  dlBtn.hidden = !item.downloadable;
  if (item.downloadable) { dlBtn.href = item.src; dlBtn.download = item.filename || 'medialocal-test.mp4'; }
  else dlBtn.removeAttribute('href');
  updateFav();
  libraryView.classList.add('hidden'); playerView.classList.remove('hidden');
  playBtn.textContent = '▶ Reproducir';
  renderRelated($('#player-related'),item.source ? (view === 'favorites' ? favoriteItems() : searchItems || []).filter(x=>x.source && (!directOnly || x.directPlayback)) : media,item.id,item.source ? openSearchVideo : openPlayer);
  window.scrollTo(0,0);
  loadCurrent();
  playBtn.focus({preventScroll:true});
}
function closePlayer(doFocus = true) {
  currentItem = null;
  destroyPlayback();
  dlBtn.removeAttribute('href');
  playerView.classList.add('hidden'); libraryView.classList.remove('hidden');
  restoreBrowsePosition(doFocus);
}
$('#back').addEventListener('click', () => closePlayer());
favBtn.addEventListener('click', () => { if (currentItem?.id) toggleFavorite(currentItem.id,currentItem); });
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

$('#local-file')?.addEventListener('change', e => {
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
$('#direct-form')?.addEventListener('submit', e => {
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
function mountYoutubeFrame() {
  if (!currentYoutube) return;
  clearYoutubeFrame();
  const iframe = document.createElement('iframe');
  iframe.src = youtubeLink(currentYoutube.id, true);
  iframe.title = 'Reproductor de YouTube: ' + currentYoutube.title;
  iframe.allow = 'encrypted-media; picture-in-picture; fullscreen';
  iframe.allowFullscreen = true;
  iframe.referrerPolicy = 'strict-origin-when-cross-origin';
  youtubeFrame.append(iframe);
  youtubeFrame.hidden = false;
  $('#youtube-status').textContent = 'Reproductor oficial de YouTube. Puede mostrar anuncios. Reproducí únicamente contenido autorizado y sin música protegida; si no permite inserción, abrilo en YouTube.';
}
function openYoutube(item) {
  const id = youtubeId(item?.id);
  if (!id) return;
  rememberBrowsePosition();
  if (currentItem) closePlayer(false);
  if (currentYoutube) closeYoutube(false);
  currentYoutube = { ...item, id, title: String(item.title || 'Video de YouTube'), author: String(item.author || 'YouTube') };
  $('#youtube-title').textContent = currentYoutube.title;
  $('#youtube-description').textContent = currentYoutube.author;
  $('#youtube-avatar').textContent = channelInitial(currentYoutube);
  $('#youtube-duration').textContent = currentYoutube.live ? 'En vivo' : (currentYoutube.duration || '');
  updateFav();
  $('#youtube-source').href = youtubeLink(id);
  libraryView.classList.add('hidden'); youtubeView.classList.remove('hidden');
  mountYoutubeFrame(); // User selected a card; official player is ready for its own Play control. Never autoplay.
  renderYoutubeRelated(); window.scrollTo(0,0);
  $('#youtube-back').focus({preventScroll:true});
}
function closeYoutube(doFocus = true) {
  currentYoutube = null;
  clearYoutubeFrame();
  $('#youtube-source').removeAttribute('href');
  youtubeView.classList.add('hidden'); libraryView.classList.remove('hidden');
  restoreBrowsePosition(doFocus);
}
$('#youtube-back').addEventListener('click', () => closeYoutube());
$('#youtube-fav').addEventListener('click', () => { if (currentYoutube) toggleFavorite(currentYoutube.id,currentYoutube); });
window.addEventListener('pagehide', () => {
  if (currentItem) closePlayer(false);
  if (currentYoutube) closeYoutube(false);
});
render();
warmSearch();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
