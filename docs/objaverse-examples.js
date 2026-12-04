(() => {
  'use strict';
  const pairs = window.GTM_DATA.groups.find(g => g.id === 'objaverse-surface').pairs;
  const host = document.getElementById('objaverse-example');
  const previous = document.getElementById('objaverse-previous');
  const next = document.getElementById('objaverse-next');
  const position = document.getElementById('objaverse-position');
  const requested = new URLSearchParams(location.search).get('objaversePair');
  let index = Math.max(0, pairs.findIndex(pair => pair.id === requested));
  let video;
  let visible = false;
  let manuallyPaused = false;
  const observer = new IntersectionObserver(entries => {
    const entry = entries.find(entry => entry.target === video);
    if (!entry) return;
    visible = entry.isIntersecting;
    updatePlayback();
  }, {threshold: .2});

  function updatePlayback() {
    if (!video) return;
    if (visible && !document.hidden) {
      if (!video.getAttribute('src')) video.src = video.dataset.src;
      if (!manuallyPaused) {
        if (video.ended) {
          index = (index + 1) % pairs.length;
          render(true);
        } else video.play().catch(() => {});
      }
    } else video.pause();
  }
  function node(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }
  function coloredShape(pair, role) {
    const figure = node('figure', `example-panel example-${role}`);
    const label = node('figcaption', '', role === 'source' ? 'Source' : 'Target');
    const link = node('a', 'example-media');
    link.href = pair[`${role}Image`];
    link.target = '_blank';
    link.rel = 'noopener';
    link.setAttribute('aria-label', `Open ${pair.name} colored ${role} at full resolution`);
    const image = node('img');
    image.src = pair[`${role}Image`];
    image.alt = `${pair.name}: ${role === 'source' ? 'source colored using GTM correspondences' : 'target with reference colors'}.`;
    image.width = 1500;
    image.height = 1500;
    image.decoding = 'async';
    link.append(image);
    figure.append(label, link);
    return figure;
  }
  function render(updateURL = false) {
    if (video) {
      observer.unobserve(video);
      const old = video;
      video = null;
      old.pause();
      old.removeAttribute('src');
      old.load();
    }
    visible = false;
    manuallyPaused = false;
    const pair = pairs[index];
    host.dataset.pair = pair.id;
    document.getElementById('objaverse-pair-name').textContent = pair.name;
    const center = node('figure', 'example-panel example-tracking');
    const media = node('div', 'example-media');
    video = node('video');
    video.controls = true;
    video.autoplay = true;
    video.muted = true;
    video.defaultMuted = true;
    video.loop = false;
    video.playsInline = true;
    video.preload = 'none';
    video.poster = pair.singlePoster;
    video.dataset.src = pair.single;
    video.width = 1248;
    video.height = 1248;
    video.setAttribute('aria-label', `${pair.name}: single-view generated video with tracked points`);
    const current = video;
    current.addEventListener('pause', () => {
      if (current === video && visible && !document.hidden && !current.ended) manuallyPaused = true;
    });
    current.addEventListener('play', () => { if (current === video) manuallyPaused = false; });
    current.addEventListener('ended', () => { if (current === video) updatePlayback(); });
    current.addEventListener('error', () => {
      if (current === video && !media.querySelector('.example-error')) {
        const message = node('p', 'example-error');
        const link = node('a', '', 'Open tracking video');
        link.href = pair.single;
        message.append(link);
        media.append(message);
      }
    });
    media.append(current);
    center.append(node('figcaption', '', 'Video + tracking'), media);
    host.replaceChildren(coloredShape(pair, 'source'), center, coloredShape(pair, 'target'));
    previous.disabled = index === 0;
    next.disabled = index === pairs.length - 1;
    position.textContent = `${index + 1} / ${pairs.length}`;
    document.getElementById('objaverse-announcement').textContent = `${pair.name}. Pair ${index + 1} of ${pairs.length}.`;
    observer.observe(current);
    if (updateURL) {
      const url = new URL(location.href);
      url.searchParams.set('objaversePair', pair.id);
      history.replaceState(null, '', url);
    }
  }
  previous.addEventListener('click', () => { if (index > 0) { index--; render(true); } });
  next.addEventListener('click', () => { if (index < pairs.length - 1) { index++; render(true); } });
  document.addEventListener('visibilitychange', updatePlayback);
  render();
})();
