(() => {
  'use strict';
  document.querySelectorAll('[data-benchmark-group]').forEach(section => {
    const group = window.GTM_DATA.groups.find(g => g.id === section.dataset.benchmarkGroup);
    createGallery(section, group);
  });

  function createGallery(section, group) {
    const pairs = group.pairs;
    const host = section.querySelector('.correspondence-example');
    const previous = section.querySelector('[data-direction="previous"]');
    const next = section.querySelector('[data-direction="next"]');
    const position = section.querySelector('.example-position');
    const queryKey = group.id === 'objaverse-surface' ? 'objaversePair' : `${group.id}Pair`;
    const requested = new URLSearchParams(location.search).get(queryKey);
    let index = Math.max(0, pairs.findIndex(pair => pair.id === requested));
    let video;
    let visible = false;
    let manuallyPaused = false;
    let transitioning = false;
    let upcomingImages = [];
    let preloadedPair;
    const posterSource = pair => `${pair.singlePoster}?v=20261204-all-first-frames`;
    const observer = new IntersectionObserver(entries => {
      const entry = entries.find(entry => entry.target === video);
      if (!entry) return;
      visible = entry.isIntersecting;
      updatePlayback();
    }, {threshold: .2});

    function updatePlayback() {
      if (!video || transitioning) return;
      if (visible && !document.hidden) {
        if (!video.getAttribute('src')) video.src = video.dataset.src;
        if (!manuallyPaused) {
          if (video.ended) {
            move(1, true);
          } else video.play().catch(() => {});
        }
      } else video.pause();
    }
    function updateButtons() {
      previous.disabled = transitioning || index === 0;
      next.disabled = transitioning || index === pairs.length - 1;
    }
    function move(direction, wrap = false) {
      if (transitioning) return;
      const target = wrap ? (index + direction + pairs.length) % pairs.length : index + direction;
      if (target < 0 || target >= pairs.length) return;
      index = target;
      render(true, direction);
    }
    function preloadNextPair() {
      const pair = pairs[(index + 1) % pairs.length];
      if (preloadedPair === pair.id) return;
      preloadedPair = pair.id;
      upcomingImages = [pair.sourceImage, posterSource(pair), pair.targetImage].map(src => {
        const image = new Image();
        image.src = src;
        return image;
      });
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
      image.loading = 'lazy';
      link.append(image);
      figure.append(label, link);
      return figure;
    }
    function render(updateURL = false, direction = 0) {
      const oldSlide = host.firstElementChild;
      const oldVideo = video;
      transitioning = Boolean(direction && oldSlide);
      if (oldVideo) {
        observer.unobserve(oldVideo);
        video = null;
        oldVideo.pause();
      }
      visible = false;
      manuallyPaused = false;
      const pair = pairs[index];
      host.dataset.pair = pair.id;
      section.querySelector('.example-pair-name').textContent = pair.name;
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
      video.poster = posterSource(pair);
      video.dataset.src = pair.single;
      video.width = 1248;
      video.height = 1248;
      video.setAttribute('aria-label', `${pair.name}: ${group.videoDescription || 'single-view generated video with tracked points'}`);
      const current = video;
      current.addEventListener('pause', () => {
        if (current === video && visible && !document.hidden && !current.ended) manuallyPaused = true;
      });
      current.addEventListener('play', () => {
        if (current === video) {
          manuallyPaused = false;
          preloadNextPair();
        }
      });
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
      center.append(node('figcaption', '', group.videoLabel || 'Video + tracking'), media);
      const slide = node('div', 'example-slide');
      slide.append(coloredShape(pair, 'source'), center, coloredShape(pair, 'target'));
      updateButtons();
      position.textContent = `${index + 1} / ${pairs.length}`;
      section.querySelector('.example-announcement').textContent = `${pair.name}. Pair ${index + 1} of ${pairs.length}.`;
      const finish = () => {
        if (oldSlide) oldSlide.remove();
        if (oldVideo) {
          oldVideo.removeAttribute('src');
          oldVideo.load();
        }
        transitioning = false;
        updateButtons();
        observer.observe(current);
      };
      if (transitioning) {
        oldSlide.classList.add('example-slide-outgoing');
        oldSlide.inert = true;
        oldSlide.setAttribute('aria-hidden', 'true');
        host.append(slide);
        const timing = {duration: 260, easing: 'cubic-bezier(.22,.61,.36,1)', fill: 'both'};
        const outgoing = oldSlide.animate([
          {transform: 'translateX(0)'}, {transform: `translateX(${-direction * 100}%)`}
        ], timing);
        const incoming = slide.animate([
          {transform: `translateX(${direction * 100}%)`}, {transform: 'translateX(0)'}
        ], timing);
        Promise.allSettled([outgoing.finished, incoming.finished]).then(() => {
          finish();
          outgoing.cancel();
          incoming.cancel();
        });
      } else {
        host.replaceChildren(slide);
        finish();
      }
      if (updateURL) {
        const url = new URL(location.href);
        url.searchParams.set(queryKey, pair.id);
        history.replaceState(null, '', url);
      }
    }
    previous.addEventListener('click', () => move(-1));
    next.addEventListener('click', () => move(1));
    document.addEventListener('visibilitychange', updatePlayback);
    render();
  }
})();
