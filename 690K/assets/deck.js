/* Minimal offline slide engine.
   Keys: → / Space / PageDown / Enter = next · ← / PageUp / Backspace = previous · Home / End
         P = presenter window (notes, timer, next slide) · F = fullscreen · B = blank screen
   URL hash #n jumps to slide n (1-based). Add ?print to lay all slides out for PDF/screenshots.
   Online first: outside tao-he.com the page tries ONLINE_URL and, if it answers 200, shows it in a
   full-screen iframe. Otherwise (offline, 404, timeout) the bundled slides run. ?offline skips the check. */
const ONLINE_URL = 'https://tao-he.com/690K/';

function startDeck() {
  const stage = document.getElementById('stage');
  const slides = Array.from(document.querySelectorAll('.slide'));
  const progress = document.getElementById('progress');
  const pageno = document.getElementById('pageno');
  const printMode = /[?&]print\b/.test(location.search);
  const W = 1600, H = 900;
  let cur = 0;
  let presenter = null;
  const t0 = { start: null };

  // ---- math ----
  if (window.renderMathInElement) {
    renderMathInElement(document.body, {
      delimiters: [{ left: '$$', right: '$$', display: true }, { left: '\\(', right: '\\)', display: false }],
      throwOnError: false, trust: true, strict: false,
    });
  }

  // ---- videos: lazy src, play only on the active slide ----
  document.querySelectorAll('video[data-src]').forEach(v => { v.preload = 'auto'; v.src = v.dataset.src; });

  // ---- stair progress (main slides only; backup slides excluded) ----
  const mainCount = slides.filter(s => !s.classList.contains('backup')).length;
  for (let i = 0; i < mainCount; i++) {
    const step = document.createElement('i');
    step.style.height = (6 + Math.round(30 * i / Math.max(1, mainCount - 1))) + 'px';
    progress.appendChild(step);
  }

  function fit() {
    if (printMode) return;
    const s = Math.min(innerWidth / W, innerHeight / H);
    stage.style.transform = `translate(${(innerWidth - W * s) / 2}px, ${(innerHeight - H * s) / 2}px) scale(${s})`;
  }
  addEventListener('resize', fit);

  function show(n, fromHash) {
    n = Math.max(0, Math.min(slides.length - 1, n));
    slides.forEach((s, i) => s.classList.toggle('active', i === n));
    slides.forEach((s, i) => s.querySelectorAll('video').forEach(v => {
      if (i === n) { try { v.currentTime = 0; } catch (e) {} v.play().catch(() => {}); }
      else v.pause();
    }));
    cur = n;
    const isBackup = slides[n].classList.contains('backup');
    Array.from(progress.children).forEach((el, i) => {
      el.classList.toggle('done', i < n);
      el.classList.toggle('cur', i === n);
    });
    stage.classList.toggle('on-title', n === 0);
    pageno.textContent = isBackup ? `B${n - mainCount + 1}` : `${n + 1} / ${mainCount}`;
    if (!fromHash) history.replaceState(null, '', '#' + (n + 1));
    if (!t0.start && n > 0) t0.start = Date.now();
    syncPresenter();
  }

  function next() { show(cur + 1); }
  function prev() { show(cur - 1); }

  function handleKey(k, e) {
    const stop = () => { if (e) e.preventDefault(); };
    if (['ArrowRight', 'ArrowDown', ' ', 'PageDown', 'Enter', 'n'].includes(k)) { stop(); next(); }
    else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(k)) { stop(); prev(); }
    else if (k === 'Home') show(0);
    else if (k === 'End') show(mainCount - 1);
    else if (k === 'f' || k === 'F') { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); }
    else if (k === 'b' || k === 'B' || k === '.') stage.classList.toggle('blank');
    else if (k === 'p' || k === 'P') openPresenter();
    else if (k === 'r' || k === 'R') { t0.start = Date.now(); syncPresenter(); }
  }
  addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey) return; handleKey(e.key, e); });
  // keys forwarded by an embedding page (the offline bundle showing this deck in an iframe)
  addEventListener('message', e => {
    if (e.source === window.parent && e.data && typeof e.data.deckKey === 'string') handleKey(e.data.deckKey, null);
  });
  stage.addEventListener('click', e => { if (!e.target.closest('video, a')) next(); });
  addEventListener('hashchange', () => show(parseInt(location.hash.slice(1) || '1', 10) - 1, true));

  // ---- presenter window ----
  function notesOf(i) { const a = slides[i] && slides[i].querySelector('aside.notes'); return a ? a.innerHTML.trim() : ''; }
  function openPresenter() {
    presenter = window.open('', 'presenter', 'width=1000,height=720');
    if (!presenter) return;
    presenter.document.write(`<!doctype html><title>Presenter</title><style>
      body{font:22px/1.5 "IBM Plex Sans",Helvetica,Arial,sans-serif;margin:0;background:#0f172a;color:#e2e8f0;display:grid;grid-template-rows:auto 1fr auto;height:100vh}
      header{display:flex;justify-content:space-between;padding:16px 26px;background:#111c33;font-family:Menlo,monospace;font-size:20px}
      #timer{color:#5eead4;font-size:30px} #notes{padding:22px 30px;overflow:auto;font-size:28px;line-height:1.5}
      footer{padding:14px 26px;background:#111c33;color:#94a3b8;font-size:20px} b{color:#fde68a} #notes p{margin:0 0 .5em} .pause{color:#5eead4;margin:0 .35em;font-weight:700}</style>
      <header><span id="pos"></span><span id="timer">00:00</span></header><div id="notes"></div><footer id="next"></footer>`);
    presenter.document.close();
    presenter.addEventListener('keydown', e => { if (['ArrowRight','ArrowLeft','ArrowUp','ArrowDown',' ','PageUp','PageDown'].includes(e.key)) e.preventDefault(); dispatchEvent(new KeyboardEvent('keydown', { key: e.key })); });
    syncPresenter();
  }
  function syncPresenter() {
    if (!presenter || presenter.closed) return;
    const d = presenter.document;
    d.getElementById('pos').textContent = `${cur + 1} / ${slides.length} · ${slides[cur].dataset.title || ''}`;
    d.getElementById('notes').innerHTML = notesOf(cur);
    const nx = slides[cur + 1];
    d.getElementById('next').innerHTML = nx ? `Next → <b>${nx.dataset.title || ''}</b>` : 'End';
  }
  setInterval(() => {
    if (!presenter || presenter.closed) return;
    const s = t0.start ? Math.floor((Date.now() - t0.start) / 1000) : 0;
    presenter.document.getElementById('timer').textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }, 500);

  // ---- print / screenshot mode ----
  if (printMode) {
    document.body.classList.add('print');
    slides.forEach(s => s.classList.add('active'));
    document.querySelectorAll('video').forEach(v => v.pause());
    return;
  }

  fit();
  show(Math.max(0, parseInt(location.hash.slice(1) || '1', 10) - 1), true);
}

// ---- boot: online version first, bundled slides as fallback ----
(function boot() {
  const root = document.documentElement;
  const onSite = /(^|\.)tao-he\.com$/i.test(location.hostname);
  const skip = /[?&](offline|print)\b/.test(location.search) || !window.fetch;
  if (onSite || skip) { startDeck(); return; }

  root.classList.add('probing');
  let done = false;
  const offline = () => { if (done) return; done = true; root.classList.remove('probing'); startDeck(); };
  const ctl = window.AbortController ? new AbortController() : null;
  const probeTimer = setTimeout(() => { if (ctl) ctl.abort(); offline(); }, 4000);

  fetch(ONLINE_URL, { mode: 'cors', cache: 'no-store', credentials: 'omit', signal: ctl ? ctl.signal : undefined })
    .then(r => { clearTimeout(probeTimer); if (r.ok && !done) showOnline(); else offline(); })
    .catch(() => { clearTimeout(probeTimer); offline(); });

  function showOnline() {
    const f = document.createElement('iframe');
    f.id = 'online-deck';
    f.title = 'Presentation (online version)';
    f.src = ONLINE_URL + location.hash;
    f.allow = 'autoplay; fullscreen';
    f.allowFullscreen = true;
    // the probe already got HTTP 200, so show the online deck right away; no load timeout,
    // because a slow network must not swap decks in the middle of the talk
    done = true;
    root.classList.remove('probing'); root.classList.add('online');
    f.addEventListener('load', () => { try { f.focus(); } catch (e) {} });
    document.body.appendChild(f);
    // while the outer page has focus, forward slide keys to the embedded deck; F stays local
    addEventListener('keydown', e => {
      if (!root.classList.contains('online') || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'f' || e.key === 'F') {
        document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen();
        return;
      }
      e.preventDefault();
      if (f.contentWindow) f.contentWindow.postMessage({ deckKey: e.key }, '*');
    });
  }
})();
