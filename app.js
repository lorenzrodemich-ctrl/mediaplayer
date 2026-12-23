(function generateAppIcon() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const bgGrad = ctx.createLinearGradient(0, 0, 512, 512);
  bgGrad.addColorStop(0, '#0f172a');
  bgGrad.addColorStop(0.5, '#1e1b4b');
  bgGrad.addColorStop(1, '#0284c7');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 512, 512);
  const ringGrad = ctx.createLinearGradient(80, 80, 432, 432);
  ringGrad.addColorStop(0, '#38bdf8');
  ringGrad.addColorStop(1, '#c084fc');
  ctx.strokeStyle = ringGrad;
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.arc(256, 256, 175, 0, Math.PI * 2);
  ctx.stroke();
  ctx.shadowColor = 'rgba(56, 189, 248, 0.7)';
  ctx.shadowBlur = 25;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(212, 168);
  ctx.lineTo(352, 256);
  ctx.lineTo(212, 344);
  ctx.closePath();
  ctx.fill();
  const pngUrl = canvas.toDataURL('image/png');
  document.getElementById('appleIcon').href = pngUrl;
  document.getElementById('favIcon').href = pngUrl;
})();

const media = document.getElementById('media');
const playPauseBtn = document.getElementById('playPauseBtn');
const prevBtn = document.getElementById('prevBtn');
const nextBtn = document.getElementById('nextBtn');
const fullscreenBtn = document.getElementById('fullscreenBtn');
const seekBar = document.getElementById('seekBar');
const volumeBar = document.getElementById('volumeBar');
const currentTimeEl = document.getElementById('currentTime');
const durationEl = document.getElementById('duration');
const trackTitle = document.getElementById('trackTitle');
const fileInput = document.getElementById('fileInput');
const urlInput = document.getElementById('urlInput');
const addUrlBtn = document.getElementById('addUrlBtn');
const playlistEl = document.getElementById('playlist');
const installBtn = document.getElementById('installBtn');
const STORAGE_KEY = 'pwa_mediaplayer_state_v1';
let tracks = [];
let currentIndex = 0;
let deferredPrompt;

function loadState() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || { volume: 1, savedUrls: [], positions: {}, lastTrackName: null };
  } catch {
    return { volume: 1, savedUrls: [], positions: {}, lastTrackName: null };
  }
}

function saveState() {
  const state = loadState();
  state.volume = media.volume;
  state.savedUrls = tracks.filter(t => t.isUrl).map(t => ({ name: t.name, src: t.src }));
  if (tracks[currentIndex]) {
    state.lastTrackName = tracks[currentIndex].name;
    if (media.currentTime > 0 && !isNaN(media.duration)) {
      state.positions[tracks[currentIndex].name] = media.currentTime;
    }
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

const initialState = loadState();
media.volume = initialState.volume;
volumeBar.value = initialState.volume;
tracks = initialState.savedUrls.map(u => ({ name: u.name, src: u.src, isUrl: true }));

if (tracks.length > 0) {
  const lastIdx = tracks.findIndex(t => t.name === initialState.lastTrackName);
  loadTrack(lastIdx >= 0 ? lastIdx : 0, false);
}

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js');

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  installBtn.style.display = 'inline-block';
});

installBtn.addEventListener('click', async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  installBtn.style.display = 'none';
});

function formatTime(sec) {
  if (isNaN(sec)) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

function updateMediaSession(title) {
  if ('mediaSession' in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({ title, artist: 'PWA Mediaplayer' });
    navigator.mediaSession.setActionHandler('play', () => media.play());
    navigator.mediaSession.setActionHandler('pause', () => media.pause());
    navigator.mediaSession.setActionHandler('previoustrack', () => { if (currentIndex > 0) loadTrack(currentIndex - 1); });
    navigator.mediaSession.setActionHandler('nexttrack', () => { if (currentIndex < tracks.length - 1) loadTrack(currentIndex + 1); });
  }
}

function loadTrack(index, autoPlay = true) {
  if (!tracks.length) return;
  currentIndex = index;
  const track = tracks[currentIndex];
  media.src = track.src;
  trackTitle.textContent = track.name;
  updateMediaSession(track.name);
  renderPlaylist();
  const state = loadState();
  const savedPos = state.positions[track.name];
  media.onloadedmetadata = () => {
    durationEl.textContent = formatTime(media.duration);
    if (savedPos && savedPos < media.duration - 2) media.currentTime = savedPos;
    if (autoPlay) media.play();
  };
  saveState();
}

function addLocalFiles(fileList) {
  const newTracks = Array.from(fileList).map(file => ({ name: file.name, src: URL.createObjectURL(file), isUrl: false }));
  const startIdx = tracks.length;
  tracks = tracks.concat(newTracks);
  loadTrack(startIdx);
}

function renderPlaylist() {
  playlistEl.innerHTML = '';
  tracks.forEach((track, i) => {
    const div = document.createElement('div');
    div.className = 'playlist-item' + (i === currentIndex ? ' active' : '');
    const label = document.createElement('span');
    label.textContent = `${i + 1}. ${track.isUrl ? '🌐 ' : '📁 '}${track.name}`;
    label.style.cssText = 'flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
    label.onclick = () => loadTrack(i);
    const delBtn = document.createElement('button');
    delBtn.className = 'delete-btn';
    delBtn.textContent = '✕';
    delBtn.onclick = (e) => {
      e.stopPropagation();
      tracks.splice(i, 1);
      if (currentIndex >= tracks.length) currentIndex = Math.max(0, tracks.length - 1);
      saveState();
      renderPlaylist();
    };
    div.appendChild(label);
    div.appendChild(delBtn);
    playlistEl.appendChild(div);
  });
}

fileInput.addEventListener('change', (e) => { if (e.target.files.length > 0) addLocalFiles(e.target.files); });
addUrlBtn.addEventListener('click', () => {
  const url = urlInput.value.trim();
  if (!url) return;
  const rawName = url.split('/').pop().split('?')[0];
  const name = rawName ? decodeURIComponent(rawName) : url;
  tracks.push({ name, src: url, isUrl: true });
  urlInput.value = '';
  saveState();
  loadTrack(tracks.length - 1);
});

playPauseBtn.addEventListener('click', () => { if (media.src) media.paused ? media.play() : media.pause(); });
media.addEventListener('play', () => playPauseBtn.textContent = '⏸ Pause');
media.addEventListener('pause', () => { playPauseBtn.textContent = '▶ Abspielen'; saveState(); });

let lastSave = 0;
media.addEventListener('timeupdate', () => {
  seekBar.value = (media.currentTime / media.duration) * 100 || 0;
  currentTimeEl.textContent = formatTime(media.currentTime);
  if (Date.now() - lastSave > 3000) { saveState(); lastSave = Date.now(); }
});

media.addEventListener('ended', () => {
  const state = loadState();
  if (tracks[currentIndex]) delete state.positions[tracks[currentIndex].name];
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  if (currentIndex < tracks.length - 1) loadTrack(currentIndex + 1);
});

seekBar.addEventListener('input', () => { if (media.duration) { media.currentTime = (seekBar.value / 100) * media.duration; saveState(); } });
volumeBar.addEventListener('input', () => { media.volume = volumeBar.value; saveState(); });
prevBtn.addEventListener('click', () => { if (currentIndex > 0) loadTrack(currentIndex - 1); });
nextBtn.addEventListener('click', () => { if (currentIndex < tracks.length - 1) loadTrack(currentIndex + 1); });
fullscreenBtn.addEventListener('click', () => {
  if (media.requestFullscreen) media.requestFullscreen();
  else if (media.webkitEnterFullscreen) media.webkitEnterFullscreen();
});
