(() => {
  const host = document.getElementById('method-animation');
  const toggle = document.getElementById('method-toggle');
  let visible = false;
  let playing = true;
  let animation;
  let loading;

  async function load() {
    const response = await fetch(host.dataset.src);
    if (!response.ok) throw new Error('Method artwork unavailable');
    const source = new DOMParser().parseFromString(await response.text(), 'image/svg+xml');
    const svg = document.importNode(source.documentElement, true);
    await Promise.all([...svg.querySelectorAll('image')].map(el => new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = resolve;
      image.onerror = reject;
      image.src = el.getAttribute('href') || el.getAttributeNS('http://www.w3.org/1999/xlink', 'href');
    })));
    host.replaceChildren(svg);
    const rootInverse = svg.getCTM().inverse();
    const point = (el, x, y) => new DOMPoint(x, y).matrixTransform(rootInverse.multiply(el.getCTM()));
    const bounds = el => {
      if (el.dataset.bounds) return el.dataset.bounds.split(',').map(Number);
      const box = el.getBBox();
      const a = point(el, box.x, box.y);
      const b = point(el, box.x + box.width, box.y + box.height);
      return [Math.min(a.x, b.x), Math.min(a.y, b.y), Math.max(a.x, b.x), Math.max(a.y, b.y)];
    };
    const pieces = [...svg.querySelectorAll('[data-piece]')].map(wrapper => {
      const el = wrapper.firstElementChild;
      const box = bounds(el);
      const x = (box[0] + box[2]) / 2;
      let start = x < 345 ? -1 : x < 385 ? .5 : x < 460 ? .9 : x < 503 ? 1.7 : x < 585 ? 2 : x < 640 ? 2.65 : x < 765 ? 3 : x < 797 ? 5.5 : x < 934 ? 5.9 : x < 970 ? 8.9 : 9.2;
      const isImage = el.tagName === 'image' || (el.tagName === 'use' && !el.hasAttribute('data-text'));
      if (isImage && x > 925) start = 9.2;
      // Frames and their borders share the same timing, in original painter order.
      if ((isImage || (el.tagName === 'path' && box[2] - box[0] > 75)) && box[0] >= 627 && box[0] < 700) {
        start = 3 + Math.round((box[0] - 628) / 13.55) * .48;
        wrapper.dataset.frame = 'generate';
      }
      if ((isImage || (el.tagName === 'path' && box[2] - box[0] > 75)) && box[0] >= 796 && box[0] < 860) {
        start = 5.9 + Math.round((box[0] - 797.2) / 13.55) * .65;
        wrapper.dataset.frame = 'track';
      }
      const stroke = el.getAttribute('stroke');
      const fill = el.getAttribute('fill');
      const colored = color => color && !['none', '#231f20', '#808184', '#a54e4d', '#f05a28'].includes(color);
      const track = el.tagName === 'path' && box[0] > 797 && box[2] < 934 && colored(stroke);
      const dot = el.tagName === 'path' && box[0] > 797 && box[2] < 934 && colored(fill) && box[2] - box[0] < 5;
      const item = {wrapper, el, box, start, duration: .45, track, dot, color: track ? stroke : fill};
      if (track) {
        item.length = el.getTotalLength();
        const first = el.getPointAtLength(0);
        item.first = point(el, first.x, first.y);
        const last = el.getPointAtLength(item.length);
        item.last = point(el, last.x, last.y);
        el.style.strokeDasharray = `${item.length} ${item.length}`;
      }
      return item;
    });
    const tracks = pieces.filter(p => p.track);
    const colors = [...new Set(tracks.map(p => p.color))];
    for (const color of colors) {
      const segments = tracks.filter(p => p.color === color).sort((a, b) => a.first.y - b.first.y);
      segments.forEach((p, index) => { p.start = 6.05 + index * .65; p.duration = .65; });
      const endpoints = segments.flatMap(p => [{point: p.first, time: p.start}, {point: p.last, time: p.start + p.duration}]);
      pieces.filter(p => p.dot && p.color === color).forEach(p => {
        const x = (p.box[0] + p.box[2]) / 2;
        const y = (p.box[1] + p.box[3]) / 2;
        const nearest = endpoints.reduce((a, b) => Math.hypot(a.point.x - x, a.point.y - y) < Math.hypot(b.point.x - x, b.point.y - y) ? a : b);
        p.start = nearest.time;
        p.duration = .18;
      });
    }
    const ease = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
    let elapsed = 0;
    let previous = null;
    let request = null;
    function render(time) {
      const fade = 1 - ease((time - 11.25) / .75);
      for (const p of pieces) {
        const progress = ease((time - p.start) / p.duration);
        p.wrapper.style.opacity = p.start < 0 ? 1 : p.track ? (progress > 0 ? fade : 0) : progress * fade;
        if (p.track) p.el.style.strokeDashoffset = p.length * (1 - progress);
      }
      host.dataset.time = time.toFixed(3);
    }
    function tick(now) {
      if (previous !== null) elapsed = (elapsed + (now - previous) / 1000) % 12.5;
      previous = now;
      render(elapsed);
      request = requestAnimationFrame(tick);
    }
    animation = {
      update() {
        if (request !== null) cancelAnimationFrame(request);
        request = null;
        previous = null;
        if (playing && visible && !document.hidden) request = requestAnimationFrame(tick);
      },
      seek(time) { elapsed = time; previous = null; render(time); },
      pieces,
    };
    host.animation = animation;
    render(0);
    toggle.hidden = false;
    animation.update();
  }
  toggle.addEventListener('click', () => {
    playing = !playing;
    toggle.textContent = playing ? 'Pause animation' : 'Play animation';
    animation?.update();
  });
  new IntersectionObserver(entries => {
    visible = entries[0].isIntersecting;
    if (visible && !loading) loading = load().catch(() => { toggle.hidden = true; });
    animation?.update();
  }, {threshold: .1}).observe(host);
  document.addEventListener('visibilitychange', () => animation?.update());
})();
