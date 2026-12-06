(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const groups = window.GTM_QUALITATIVE.groups;
  const params = new URLSearchParams(location.search);
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const duration = 6000;
  let group = groups.find(g => g.id === params.get('qualitative')) || groups[0];
  let index = Math.max(0, group.pairs.findIndex(p => p.id === params.get('comparisonPair')));
  const host = $('#comparison-row');
  const previous = $('#qualitative-previous');
  const next = $('#qualitative-next');
  const pause = $('#comparison-pause');
  let paused = reducedMotion.matches;
  let visible = false;
  let transitioning = false;
  let elapsed = 0;
  let lastTick = performance.now();
  let preloaded = [];
  // References used for these methods in the paper bibliography.
  const references = {
    'ULRSSM': ['Cao et al., 2023', 'Unsupervised Learning of Robust Spectral Shape Matching', 'https://arxiv.org/abs/2304.14419'],
    'SSLMSM': ['Cao and Bernard, 2023', 'Self-Supervised Learning for Multimodal Non-Rigid 3D Shape Matching', 'https://arxiv.org/abs/2303.10971'],
    'Diff3F': ['Dutt et al., 2024', 'Diffusion 3D Features (Diff3F): Decorating Untextured Shapes with Distilled Semantic Features', 'https://arxiv.org/abs/2311.17024'],
    'NSR': ['Du et al., 2025', 'Hierarchical Neural Semantic Representation for 3D Semantic Correspondence', 'https://doi.org/10.1145/3757377.3763921'],
    'DiffuMatch': ['Pierson et al., 2025', 'DiffuMatch: Category-Agnostic Spectral Diffusion Priors for Robust Non-rigid Shape Matching', 'https://arxiv.org/abs/2507.23715'],
    'SGMatch': ['Ye et al., 2026', 'SGMatch: Semantic-Guided Non-Rigid Shape Matching with Flow Regularization', 'https://arxiv.org/abs/2603.12937'],
    'GAMMA': ['Liu et al., 2026', 'Geometry-Grounded Articulation and Test-Time Adaptation for Zero-Shot, Scalable Shape Matching in the Wild', 'https://arxiv.org/abs/2606.29167'],
    'Ours + Spec.-ICP': ['Ovsjanikov et al., 2012', 'Functional Maps: A Flexible Representation of Maps Between Shapes', 'https://doi.org/10.1145/2185520.2185526'],
    'Ours + ZoomOut': ['Melzi et al., 2019', 'ZoomOut: Spectral Upsampling for Efficient Shape Correspondence', 'https://arxiv.org/abs/1904.07865']
  };

  function node(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }
  function controls() {
    previous.disabled = next.disabled = transitioning || group.pairs.length < 2;
    $('#qualitative-benchmarks').querySelectorAll('button').forEach(button => {
      button.disabled = transitioning;
      button.setAttribute('aria-pressed', String(button.dataset.qualitative === group.id));
    });
    pause.textContent = paused ? 'Play' : 'Pause';
    pause.setAttribute('aria-label', paused ? 'Play automatic comparisons' : 'Pause automatic comparisons');
    $('#comparison-countdown').textContent = paused ? 'Paused' : `Next in ${Math.ceil((duration - elapsed) / 1000)}s`;
    $('#comparison-progress').value = elapsed / duration;
  }
  function preloadNext() {
    preloaded = group.pairs[(index + 1) % group.pairs.length].images.filter(Boolean).map(src => {
      const image = new Image(); image.src = src; return image;
    });
  }
  async function render(direction = 0, updateURL = false) {
    transitioning = true;
    controls();
    const pair = group.pairs[index];
    const slide = node('div', 'comparison-slide');
    slide.style.setProperty('--comparison-columns', group.columns.length);
    const images = [];
    group.columns.forEach((label, column) => {
      const figure = node('figure', 'comparison-panel');
      const caption = node('figcaption');
      caption.append(node('span', 'comparison-method', label));
      if (references[label]) {
        const [authors, title, url] = references[label];
        const citation = node('a', 'comparison-reference', authors);
        citation.href = url; citation.target = '_blank'; citation.rel = 'noopener';
        citation.title = title;
        citation.setAttribute('aria-label', `${authors}. ${title}. Open paper`);
        caption.append(citation);
      }
      if (!pair.images[column]) {
        const unavailable = node('div', 'comparison-unavailable', 'Not supported');
        unavailable.title = pair.unavailable?.[column] || 'No result available';
        figure.append(caption, unavailable); slide.append(figure);
        return;
      }
      const link = node('button', 'comparison-enlarge');
      link.dataset.column = column;
      link.type = 'button';
      link.setAttribute('aria-label', `Enlarge ${pair.name}: ${label}`);
      link.setAttribute('aria-haspopup', 'dialog');
      link.addEventListener('click', () => {
        if (!transitioning) window.GTM_COMPARISON_VIEWER.open(pair, group.columns, column);
      });
      const image = node('img'); image.src = pair.images[column];
      image.alt = `${pair.name}: ${label}`; image.width = image.height = 800;
      image.decoding = 'async';
      images.push(image); link.append(image); figure.append(caption, link); slide.append(figure);
    });
    // Decode before sliding to avoid an empty frame when a new pair arrives.
    await Promise.allSettled(images.map(image => image.decode()));
    const old = host.firstElementChild;
    $('#qualitative-benchmark-title').textContent = group.label;
    let details = $('#comparison-evaluation');
    if (!details) {
      details = node('details', 'comparison-evaluation'); details.id = 'comparison-evaluation';
      $('#comparison-viewport').after(details);
    }
    details.hidden = !group.evaluation;
    if (details.dataset.group !== group.id) {
      details.replaceChildren(); details.open = false; details.dataset.group = group.id;
      if (group.evaluation) {
        const data = group.evaluation;
        details.append(node('summary', '', 'Errors on these 15 pairs'), node('p', '', data.description));
        const table = node('table'), head = node('thead'), header = node('tr');
        ['Method', 'All 15 pairs', '13 animal pairs'].forEach(text => {const th = node('th', '', text); th.scope = 'col'; header.append(th);});
        head.append(header); table.append(head);
        const body = node('tbody');
        const labels = {ulrssm:'ULRSSM', diff3f:'Diff3F', diffumatch:'DiffuMatch', sgmatch:'SGMatch', gamma:'GAMMA', GTM:'GTM (ours)'};
        data.rows.forEach(row => {
          const tr = node('tr'), label = node('th', '', labels[row.method] || row.method); label.scope = 'row'; tr.append(label);
          [row.all15, row.common13].forEach(value => tr.append(node('td', '', value == null ? 'N/A' : value.toFixed(2)))); body.append(tr);
        });
        table.append(body); details.append(table, node('p', '', data.note));
      }
    }
    $('#comparison-pair-name').textContent = pair.name;
    $('#qualitative-count').textContent = `${index + 1} / ${group.pairs.length}`;
    host.dataset.pair = pair.id;
    host.dataset.benchmark = group.id;
    if (old && direction && !reducedMotion.matches) {
      old.classList.add('comparison-outgoing'); old.inert = true;
      old.setAttribute('aria-hidden', 'true'); host.append(slide);
      const timing = {duration: 260, easing: 'cubic-bezier(.22,.61,.36,1)', fill: 'both'};
      const animations = [
        old.animate([{transform: 'translateX(0)'}, {transform: `translateX(${-direction * 100}%)`}], timing),
        slide.animate([{transform: `translateX(${direction * 100}%)`}, {transform: 'translateX(0)'}], timing)
      ];
      await Promise.allSettled(animations.map(animation => animation.finished));
      old.remove(); animations.forEach(animation => animation.cancel());
    } else host.replaceChildren(slide);
    elapsed = 0; lastTick = performance.now(); transitioning = false;
    controls(); preloadNext();
    $('#comparison-announcement').textContent = `${group.label}. ${pair.name}. Pair ${index + 1} of ${group.pairs.length}.`;
    if (updateURL) {
      const url = new URL(location.href);
      url.searchParams.set('qualitative', group.id);
      url.searchParams.set('comparisonPair', pair.id);
      url.searchParams.delete('sheet'); history.replaceState(null, '', url);
    }
  }
  function move(direction) {
    if (transitioning) return;
    index = (index + direction + group.pairs.length) % group.pairs.length;
    render(direction, true);
  }
  groups.forEach(g => {
    const button = node('button', '', g.label);
    button.type = 'button'; button.dataset.qualitative = g.id;
    button.addEventListener('click', () => {
      if (transitioning || group === g) return;
      group = g; index = 0; render(0, true);
    });
    $('#qualitative-benchmarks').append(button);
  });
  previous.addEventListener('click', () => move(-1));
  next.addEventListener('click', () => move(1));
  pause.addEventListener('click', () => {paused = !paused; lastTick = performance.now(); controls();});
  host.addEventListener('gtm-3d-interaction', () => {paused = true; lastTick = performance.now(); controls();});
  new IntersectionObserver(entries => {
    visible = entries[0].isIntersecting;
    lastTick = performance.now();
  }, {threshold: .2}).observe($('#comparison-viewport'));
  document.addEventListener('visibilitychange', () => {lastTick = performance.now();});
  setInterval(() => {
    const now = performance.now();
    const delta = Math.min(now - lastTick, 250); lastTick = now;
    if (!visible || document.hidden || paused || transitioning || window.GTM_COMPARISON_VIEWER.isOpen()) return;
    elapsed = Math.min(duration, elapsed + delta);
    controls();
    if (elapsed >= duration) move(1);
  }, 100);
  render();
})();
