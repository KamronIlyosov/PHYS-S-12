// One action for the precomputed simulation. The whole image is a button.
// Native video controls remain available when scripting is disabled.
for (const frame of document.querySelectorAll('[data-flight]')) {
  const video = frame.querySelector('video');
  const button = frame.querySelector('button');
  const label = button.querySelector('[data-label]');
  const progress = frame.querySelector('[data-progress]');
  const fallback = frame.querySelector('[data-fallback]');
  const names = {
    ready: 'Play simulation',
    waiting: 'Loading…',
    playing: 'Pause',
    paused: 'Resume',
    ended: 'Replay'
  };
  function set(mode) {
    frame.dataset.flight = mode;
    label.textContent = names[mode];
    button.setAttribute('aria-label', names[mode] + (mode === 'ready' ? ', 13 seconds' : ''));
  }
  function fallbackLink() {
    button.hidden = true;
    fallback.hidden = false;
    fallback.href = video.currentSrc || video.src;
  }
  function play() {
    if (video.ended) video.currentTime = 0;
    set('waiting');
    video.play().catch(error => {
      if (error.name === 'NotAllowedError' || error.name === 'AbortError') {
        set(video.currentTime > 0 ? 'paused' : 'ready');
      } else fallbackLink();
    });
  }
  video.controls = false;
  button.hidden = false;
  set('ready');
  button.onclick = () => video.paused || video.ended ? play() : video.pause();
  video.addEventListener('playing', () => set('playing'));
  video.addEventListener('pause', () => set(video.ended ? 'ended' : 'paused'));
  video.addEventListener('ended', () => set('ended'));
  video.addEventListener('waiting', () => { if (!video.paused) set('waiting'); });
  video.addEventListener('error', fallbackLink);
  video.addEventListener('timeupdate', () => {
    if (video.duration) progress.style.transform = 'scaleX(' + video.currentTime/video.duration + ')';
  });
  if (video.error) fallbackLink();
  else if (new URLSearchParams(location.search).get('demo') === '1') play();
}
