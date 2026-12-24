'use strict';

const MEDIA = [
  {
    id: 'sample-mp4',
    title: 'Sample MP4 Video',
    desc: 'Authorized direct MP4 source for local playback testing.',
    src: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
    type: 'mp4',
    poster: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/images/BigBuckBunny.jpg',
    duration: '59:58'
  },
  {
    id: 'sample-hls',
    title: 'Sample HLS Stream',
    desc: 'Authorized direct HLS (M3U8) source. Native HLS support required.',
    src: 'https://bitdash-a.akamaihd.net/content/sintel/sintel.m3u8',
    type: 'hls',
    poster: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a4/Sintel_poster.png/320px-Sintel_poster.png',
    duration: '14:49'
  }
];

const FAV_KEY = 'medialocal_favorites';

const endpoint = () => new URL($('#endpoint').value.trim());

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

const headerStatus = $('#status');
const searchInput = $('#search');
const clearBtn = $('#clear-search');
const searchBtn = $('#search-btn');
const grid = $('#grid');
const empty = $('#empty');
const libraryCount = $('#library-count');
const libraryView = $('#library-view');
const playerView = $('#player-view');
const backBtn = $('#back');
const video = $('#video');
const hlsNotice = $('#hls-notice');
const titleEl = $('#title');
const descEl = $('#desc');
const favBtn = $('#fav-btn');
const dlBtn = $('#dl-btn');
const tpl = $('#item-tpl');

let favorites = new Set(loadFavorites());
let currentItem = null;
let hls = null;
let fallbackUsed = false;

function loadFavorites() {
  try {
    const raw = localStorage.getItem(FAV_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

function saveFavorites() {
  try {
    localStorage.setItem(FAV_KEY, JSON.stringify([...favorites]));
  } catch (e) {
    // storage unavailable; favorites are session-only
  }
}

function isOnline() {
  return navigator.onLine !== false;
}

function updateStatus() {
  headerStatus.textContent = isOnline() ? 'Online' : 'Offline (cached)';
}

window.addEventListener('online', updateStatus);
window.addEventListener('offline', updateStatus);
updateStatus();

function escapeHtml(text) {
  const d = document.createElement('div');
  d.textContent = text;
  return d.innerHTML;
}

function render(items, container = grid) {
  container.innerHTML = '';
  if (items.length === 0) {
    empty.hidden = false;
    return;
  }
  empty.hidden = true;
  const frag = document.createDocumentFragment();
  items.forEach((item) => {
    const clone = tpl.content.cloneNode(true);
    const card = clone.querySelector('.card');
    card.dataset.id = item.id;
    card.dataset.src = item.src;
    card.dataset.type = item.type;
    card.dataset.poster = item.poster || '';

    const thumb = clone.querySelector('.thumb');
    thumb.src = item.poster || '';
    thumb.alt = item.title;

    const badge = clone.querySelector('.type-badge');
    badge.textContent = item.type.toUpperCase();

    clone.querySelector('.card-title').textContent = item.title;
    clone.querySelector('.card-meta').textContent = item.duration;

    const favMark = document.createElement('span');
    favMark.className = 'fav-mark';
    favMark.textContent = favorites.has(item.id) ? '★' : '☆';
    favMark.setAttribute('aria-label', favorites.has(item.id) ? 'Favorited' : 'Favorite');
    card.querySelector('.card-body').appendChild(favMark);

    card.addEventListener('click', (e) => {
      if (e.target.closest('.fav-mark')) return;
      if (item.source) { window.open(item.source, '_blank', 'noopener,noreferrer'); return; }
      openPlayer(item);
    });

    favMark.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleFavorite(item.id);
      render(filteredItems());
    });

    frag.appendChild(card);
  });
  container.appendChild(frag);
}

function filteredItems() {
  const q = searchInput.value.trim().toLowerCase();
  return MEDIA.filter((m) => m.title.toLowerCase().includes(q) || m.desc.toLowerCase().includes(q));
}

function renderLibrary() {
  const items = filteredItems();
  render(items, grid);
  libraryCount.textContent = `${items.length} item${items.length !== 1 ? 's' : ''}`;
}

function toggleFavorite(id) {
  if (favorites.has(id)) favorites.delete(id);
  else favorites.add(id);
  saveFavorites();
  renderLibrary();
}

function openPlayer(item) {
  currentItem = item;
  fallbackUsed = false;
  if(hls){hls.destroy();hls=null;}
  video.pause();
  titleEl.textContent = item.title;
  descEl.textContent = item.desc;
  dlBtn.href = item.src;
  dlBtn.download = '';

  video.removeAttribute('src');
  video.load();
  video.poster = item.poster || '';

  const canHLS = typeof video.canPlayType === 'function' && video.canPlayType('application/vnd.apple.mpegurl') !== '';
  hlsNotice.hidden = item.type !== 'hls' || canHLS;

  if (item.type === 'hls' && !canHLS) {
    video.style.display = '';
    if(window.Hls && Hls.isSupported()){ hlsNotice.hidden=true; hls=new Hls(); hls.attachMedia(video); hls.loadSource(item.src); hls.on(Hls.Events.ERROR, (_,d)=>{if(d.fatal) headerStatus.textContent='HLS: '+d.details;}); } else { hlsNotice.hidden=false; }
  } else {
    video.style.display = '';
    video.src = item.src;
    video.load();
  }

  favBtn.textContent = favorites.has(item.id) ? '★ Favorited' : '☆ Favorite';
  libraryView.classList.add('hidden');
  playerView.classList.remove('hidden');
  backBtn.focus();
}

function closePlayer() {
  if(hls){hls.destroy();hls=null;}
  currentItem=null;
  video.pause();
  video.removeAttribute('src');
  video.load();
  playerView.classList.add('hidden');
  libraryView.classList.remove('hidden');
  grid.focus();
}

searchInput.addEventListener('input', renderLibrary);
clearBtn.addEventListener('click', () => {
  searchInput.value = '';
  searchInput.focus();
  renderLibrary();
});
searchBtn.addEventListener('click', searchVideos);
searchInput.addEventListener('keydown', e => { if(e.key === 'Enter') searchVideos(); });

function searchVideos() {
  const q = searchInput.value.trim();
  if (!q) return renderLibrary();
  let base; try { base = endpoint(); if (base.protocol !== 'https:') throw Error(); } catch { headerStatus.textContent = 'Ingresá una instancia HTTPS válida'; return; }
  const url = new URL('/api/v1/search', base); url.search = new URLSearchParams({q,type:'video'}); headerStatus.textContent = 'Buscando…';
  fetch(url, {signal: AbortSignal.timeout(15000)})
    .then((res) => {
      if (!res.ok) throw new Error('Search failed');
      return res.json();
    })
    .then((data) => {
      const list = Array.isArray(data) ? data : (data.videos || []);
      const items = list.map((v) => ({
        id: v.id || v.videoId || '',
        title: v.title || '',
        author: v.author || '',
        src: '',
        source: 'https://www.youtube.com/watch?v=' + encodeURIComponent(v.videoId),
        poster: v.videoThumbnails?.[0]?.url || v.thumbnailUrl || '',
        type: v.liveNow ? 'live' : 'source',
        duration: v.author || '',
        liveNow: !!v.liveNow
      }));
      render(items, grid);
      headerStatus.textContent = `${items.length} resultados`;
      libraryCount.textContent = `${items.length} resultados`;
      empty.hidden = items.length > 0;
    })
    .catch((err) => {
      console.error(err);
      headerStatus.textContent = 'Error de búsqueda: ' + err.message;
      renderLibrary();
    });
}

backBtn.addEventListener('click', closePlayer);

favBtn.addEventListener('click', () => {
  if (!currentItem) return;
  toggleFavorite(currentItem.id);
  favBtn.textContent = favorites.has(currentItem.id) ? '★ Favorited' : '☆ Favorite';
});

$('#tab-library').addEventListener('click', () => {
  $('#tab-library').setAttribute('aria-selected', 'true');
  $('#tab-favorites').setAttribute('aria-selected', 'false');
  libraryView.classList.remove('hidden');
  playerView.classList.add('hidden');
});

$('#tab-favorites').addEventListener('click', () => {
  $('#tab-library').setAttribute('aria-selected', 'false');
  $('#tab-favorites').setAttribute('aria-selected', 'true');
  const favs = MEDIA.filter((m) => favorites.has(m.id));
  render(favs, grid);
  libraryCount.textContent = `${favs.length} favorite${favs.length !== 1 ? 's' : ''}`;
  empty.hidden = favs.length > 0;
  libraryView.classList.remove('hidden');
  playerView.classList.add('hidden');
});

video.addEventListener('error', () => {
  const err = video.error;
  console.error('Video error', err);
  if (!currentItem) return;
  if(currentItem.id === 'sample-mp4' && !fallbackUsed){ fallbackUsed=true; video.src='https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4'; video.load(); descEl.textContent='Fuente alternativa MP4 de prueba'; return; }
  descEl.textContent='Error de reproducción: '+(err?.code ?? '?')+' '+(err?.message || '')+' | '+video.currentSrc;
});

renderLibrary();

// Service worker registration
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch((e) => {
    console.warn('SW registration failed', e);
  });
}
