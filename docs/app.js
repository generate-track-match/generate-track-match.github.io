(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const groups = window.GTM_DATA.groups;
  const params = new URLSearchParams(location.search);
  let group = groups.find(g => g.id === params.get('benchmark')) || groups[0];
  let mode = params.get('view') === 'single' ? 'single' : 'multi';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let playing = !reduced;
  let observer;
  const gallery = $('#gallery');
  const visible = new Set();
  const times = new Map();
  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function updateURL() {
    const url = new URL(location.href);
    url.searchParams.set('benchmark', group.id);
    url.searchParams.set('view', mode);
    history.replaceState(null, '', url);
  }
  function playVisible() {
    gallery.querySelectorAll('video').forEach(v => {
      if (playing && !document.hidden && visible.has(v)) v.play().catch(() => {});
      else v.pause();
    });
    $('#play-toggle').textContent = playing ? 'Pause videos' : 'Play videos';
  }
  function updatePosition() {
    const cards = [...gallery.children];
    const bounds = gallery.getBoundingClientRect();
    const indices = cards.map((c, i) => ({i, r: c.getBoundingClientRect()})).filter(x => x.r.right > bounds.left + 12 && x.r.left < bounds.right - 12).map(x => x.i + 1);
    $('#position').textContent = indices.length ? `Showing ${indices[0]}–${indices[indices.length - 1]} of ${cards.length}` : `${cards.length} pairs`;
    $('#previous').disabled = gallery.scrollLeft < 3;
    $('#next').disabled = gallery.scrollLeft + gallery.clientWidth >= gallery.scrollWidth - 3;
  }
  function rememberTimes() { gallery.querySelectorAll('video').forEach(v => {times.set(v.dataset.id, v.currentTime); v.pause();}); }
  function render(resetScroll = false) {
    rememberTimes();
    const scroll = resetScroll ? 0 : gallery.scrollLeft;
    if (observer) observer.disconnect();
    visible.clear();
    gallery.replaceChildren();
    $('#benchmark-title').textContent = group.label;
    $('#pair-count').textContent = `${group.pairs.length} shape pairs`;
    gallery.setAttribute('aria-label', `${group.label}: ${mode === 'multi' ? 'multi-view' : 'single-view'} videos`);
    document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === mode)));
    document.querySelectorAll('[data-benchmark]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.benchmark === group.id)));
    const pending = group.pairs.filter(p => !p[mode]).length;
    $('#view-note').textContent = mode === 'multi' ? `Nine camera views per pair. Scroll horizontally to explore all ${group.pairs.length} examples.` : pending ? `${pending} single-view depth-trail exports are still being prepared.` : `Original single-view generations of the same ${group.pairs.length} shape pairs. Scroll horizontally to explore.`;
    observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const v = entry.target;
        if (entry.isIntersecting) {
          visible.add(v);
          if (!v.getAttribute('src')) {v.src = v.dataset.src; v.load();}
        } else visible.delete(v);
      }
      playVisible();
    }, {root: null, threshold: .15});
    for (const pair of group.pairs) {
      const card = element('article', 'video-card');
      const frame = element('div', 'video-frame');
      if (pair[mode]) {
        const v = element('video');
        v.controls = true; v.muted = true; v.defaultMuted = true; v.loop = true; v.playsInline = true; v.preload = 'none';
        v.dataset.src = pair[mode]; v.dataset.id = pair.id;
        v.poster = pair[`${mode}Poster`];
        v.setAttribute('aria-label', `${pair.name}, ${mode === 'multi' ? 'nine camera views' : 'single view'}`);
        v.addEventListener('loadedmetadata', () => {const t = times.get(pair.id) || 0; if (Number.isFinite(v.duration)) v.currentTime = Math.min(t, Math.max(0, v.duration - .05));});
        v.addEventListener('error', () => {if (!frame.querySelector('.media-error')) frame.append(element('p', 'media-error', 'The video could not load. Try opening the video directly below.'));});
        frame.append(v); observer.observe(v);
      } else {
        const unavailable = element('div', 'unavailable');
        unavailable.append(element('p', '', 'Single-view trail video is being prepared.'), element('small', '', 'Switch to Multi-view to watch this pair.'));
        frame.append(unavailable);
      }
      card.append(frame, element('h4', '', pair.name), element('p', 'pair-id', pair.shortId));
      if (pair[mode]) {const link = element('a', 'open-link', 'Open video'); link.href = pair[mode]; link.target = '_blank'; link.rel = 'noopener'; card.append(link);}
      gallery.append(card);
    }
    gallery.scrollLeft = scroll;
    updateURL();
    $('#announcement').textContent = `${group.label}, ${mode === 'multi' ? 'multi-view' : 'single-view'}, ${group.pairs.length} pairs.`;
    requestAnimationFrame(updatePosition);
  }
  for (const g of groups) {
    const button = element('button', '', g.label); button.type = 'button'; button.dataset.benchmark = g.id;
    button.addEventListener('click', () => {group = g; render(true);});
    $('#benchmarks').append(button);
  }
  document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => {if (mode !== button.dataset.view) {mode = button.dataset.view; render();}}));
  $('#play-toggle').addEventListener('click', () => {playing = !playing; playVisible();});
  function step(direction) {const card = gallery.firstElementChild; if (!card) return; gallery.scrollBy({left:direction * (card.offsetWidth + parseFloat(getComputedStyle(gallery).gap)), behavior: reduced ? 'instant' : 'smooth'});}
  $('#previous').addEventListener('click', () => step(-1));
  $('#next').addEventListener('click', () => step(1));
  gallery.addEventListener('scroll', updatePosition, {passive:true});
  gallery.addEventListener('keydown', e => {if (e.target === gallery && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {e.preventDefault();step(e.key === 'ArrowRight' ? 1 : -1);}});
  window.addEventListener('resize', updatePosition);
  document.addEventListener('visibilitychange', playVisible);
  render(true);
})();
