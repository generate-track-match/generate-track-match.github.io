(() => {
  'use strict';
  const dialog = document.createElement('dialog');
  dialog.className = 'comparison-dialog';
  dialog.setAttribute('aria-labelledby', 'comparison-viewer-heading');
  dialog.innerHTML = `
    <div class="comparison-dialog-header">
      <h3 id="comparison-viewer-heading">Enlarged comparison<span class="comparison-debug-name"> · <span id="comparison-viewer-title"></span></span></h3>
      <button type="button" data-viewer-close aria-label="Close enlarged image" autofocus>Close ×</button>
    </div>
    <div class="comparison-dialog-tools">
      <select data-viewer-method aria-label="Comparison method"></select>
      <div class="comparison-zoom-controls">
        <button type="button" data-zoom-out aria-label="Zoom out">−</button>
        <output data-viewer-zoom aria-live="polite">100%</output>
        <button type="button" data-zoom-in aria-label="Zoom in">+</button>
        <button type="button" data-zoom-fit>Fit</button>
      </div>
    </div>
    <div class="comparison-zoom-stage" tabindex="0" role="region" aria-label="Enlarged comparison image. Scroll or pinch to zoom. Drag to pan. Plus and minus keys zoom, arrow keys pan.">
      <img draggable="false" alt="">
    </div>
    <p class="comparison-zoom-hint">Scroll or pinch to zoom · Drag to pan · Esc to close</p>`;
  document.body.append(dialog);
  const $ = selector => dialog.querySelector(selector);
  const stage = $('.comparison-zoom-stage');
  const image = $('img');
  const select = $('[data-viewer-method]');
  let pair, columns, zoom = 1, x = 0, y = 0, size = 1, opener;
  let priorOverflow = '';
  const pointers = new Map();

  function paint() {
    size = Math.max(1, Math.min(stage.clientWidth, stage.clientHeight) * .96);
    const limitX = Math.max(0, (size * zoom - stage.clientWidth) / 2);
    const limitY = Math.max(0, (size * zoom - stage.clientHeight) / 2);
    x = Math.max(-limitX, Math.min(limitX, x));
    y = Math.max(-limitY, Math.min(limitY, y));
    image.style.width = image.style.height = `${size}px`;
    image.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px) scale(${zoom})`;
    stage.classList.toggle('is-zoomed', zoom > 1);
    $('[data-viewer-zoom]').value = `${Math.round(zoom * 100)}%`;
    $('[data-zoom-out]').disabled = zoom <= 1;
    $('[data-zoom-in]').disabled = zoom >= 6;
  }
  function changeZoom(value, anchorX = 0, anchorY = 0) {
    const next = Math.max(1, Math.min(6, value));
    const ratio = next / zoom;
    x = anchorX - (anchorX - x) * ratio;
    y = anchorY - (anchorY - y) * ratio;
    zoom = next; paint();
  }
  function fit() { zoom = 1; x = y = 0; paint(); }
  function showMethod() {
    const i = Number(select.value);
    image.src = pair.images[i];
    image.alt = `${pair.name}: ${columns[i]}`;
    fit();
  }
  window.GTM_COMPARISON_VIEWER = {
    isOpen: () => dialog.open,
    open(currentPair, currentColumns, column) {
      if (dialog.open) return;
      pair = currentPair; columns = currentColumns; opener = document.activeElement;
      $('#comparison-viewer-title').textContent = pair.name;
      select.replaceChildren(...columns.flatMap((label, i) => pair.images[i] ? [new Option(label, i)] : []));
      select.value = column;
      priorOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      dialog.showModal(); showMethod();
    }
  };
  $('[data-viewer-close]').addEventListener('click', () => dialog.close());
  // Native dialog handles Escape, focus trapping, and inert background content.
  dialog.addEventListener('close', () => {
    pointers.clear(); stage.classList.remove('is-dragging');
    document.body.style.overflow = priorOverflow;
    if (opener?.isConnected) opener.focus({preventScroll: true});
  });
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
  });
  select.addEventListener('change', showMethod);
  $('[data-zoom-in]').addEventListener('click', () => changeZoom(zoom * 1.5));
  $('[data-zoom-out]').addEventListener('click', () => changeZoom(zoom / 1.5));
  $('[data-zoom-fit]').addEventListener('click', fit);
  stage.addEventListener('wheel', event => {
    event.preventDefault();
    const box = stage.getBoundingClientRect();
    changeZoom(zoom * Math.exp(-event.deltaY * .002), event.clientX - box.left - box.width / 2, event.clientY - box.top - box.height / 2);
  }, {passive: false});
  stage.addEventListener('dblclick', () => zoom > 1 ? fit() : changeZoom(2));
  stage.addEventListener('keydown', event => {
    if (['+', '='].includes(event.key)) changeZoom(zoom * 1.5);
    else if (event.key === '-') changeZoom(zoom / 1.5);
    else if (event.key === '0' || event.key === 'Home') fit();
    else if (event.key === 'ArrowLeft') {x += 50; paint();}
    else if (event.key === 'ArrowRight') {x -= 50; paint();}
    else if (event.key === 'ArrowUp') {y += 50; paint();}
    else if (event.key === 'ArrowDown') {y -= 50; paint();}
    else return;
    event.preventDefault();
  });
  function gesture() {
    const points = [...pointers.values()].slice(0, 2);
    return {x: (points[0].x + points[1].x) / 2, y: (points[0].y + points[1].y) / 2,
      distance: Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y)};
  }
  stage.addEventListener('pointerdown', event => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    stage.focus({preventScroll: true});
    pointers.set(event.pointerId, {x: event.clientX, y: event.clientY});
    stage.setPointerCapture(event.pointerId); stage.classList.add('is-dragging');
  });
  stage.addEventListener('pointermove', event => {
    const previous = pointers.get(event.pointerId);
    if (!previous) return;
    const before = pointers.size >= 2 ? gesture() : null;
    pointers.set(event.pointerId, {x: event.clientX, y: event.clientY});
    if (before) {
      const after = gesture(), box = stage.getBoundingClientRect();
      x += after.x - before.x; y += after.y - before.y;
      changeZoom(zoom * after.distance / Math.max(1, before.distance), after.x - box.left - box.width / 2, after.y - box.top - box.height / 2);
    } else {x += event.clientX - previous.x; y += event.clientY - previous.y; paint();}
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) stage.addEventListener(type, event => {
    pointers.delete(event.pointerId);
    if (!pointers.size) stage.classList.remove('is-dragging');
  });
  new ResizeObserver(() => {if (dialog.open) paint();}).observe(stage);
})();
