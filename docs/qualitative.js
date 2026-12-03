(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const groups = window.GTM_QUALITATIVE.groups;
  const params = new URLSearchParams(location.search);
  let group = groups.find(g => g.id === params.get('qualitative')) || groups[0];
  let pageIndex = Math.max(0, Math.min(group.pages.length - 1, (parseInt(params.get('sheet'), 10) || 1) - 1));
  const selector = $('#qualitative-page');
  function render() {
    const sheet = group.pages[pageIndex];
    $('#qualitative-benchmark-title').textContent = group.label;
    $('#qualitative-count').textContent = `${group.count} shape pairs · ${group.pages.length} comparison sheets`;
    $('#qualitative-benchmarks').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.qualitative === group.id)));
    selector.replaceChildren();
    group.pages.forEach((p, index) => {
      const option = document.createElement('option');
      option.value = index;
      option.textContent = `${index + 1} of ${group.pages.length} · ${p.pairs.length} pairs`;
      selector.append(option);
    });
    selector.value = pageIndex;
    const image = $('#qualitative-image');
    image.width = sheet.width; image.height = sheet.height;
    image.alt = `${group.label}. Columns: ${sheet.columns.join(', ')}. Shape pairs: ${sheet.pairs.map(p => p.name.replaceAll('_', ' ')).join('; ')}.`;
    image.src = sheet.image;
    image.srcset = `${sheet.image} ${sheet.width}w, ${sheet.full} ${sheet.fullSize[0]}w`;
    image.sizes = '(max-width: 600px) calc(100vw - 40px), (max-width: 1400px) calc(100vw - 64px), 1336px';
    for (const id of ['#qualitative-full', '#qualitative-image-link']) $(id).href = sheet.full;
    $('#qualitative-image-link').setAttribute('aria-label', `Open ${group.label} comparison sheet ${pageIndex + 1} at full resolution`);
    $('#qualitative-caption').textContent = `Sheet ${pageIndex + 1} of ${group.pages.length} · ${sheet.columns.join(' · ')}`;
    $('#qualitative-previous').disabled = pageIndex === 0;
    $('#qualitative-next').disabled = pageIndex === group.pages.length - 1;
  }
  function updateURL() {
    const url = new URL(location.href);
    url.searchParams.set('qualitative', group.id);
    url.searchParams.set('sheet', pageIndex + 1);
    history.replaceState(null, '', url);
  }
  for (const g of groups) {
    const button = document.createElement('button');
    button.type = 'button'; button.dataset.qualitative = g.id; button.textContent = g.label;
    button.addEventListener('click', () => {group = g; pageIndex = 0; render(); updateURL();});
    $('#qualitative-benchmarks').append(button);
  }
  selector.addEventListener('change', () => {pageIndex = Number(selector.value); render(); updateURL();});
  $('#qualitative-previous').addEventListener('click', () => {if (pageIndex > 0) {pageIndex--; render(); updateURL();}});
  $('#qualitative-next').addEventListener('click', () => {if (pageIndex < group.pages.length - 1) {pageIndex++; render(); updateURL();}});
  render();
})();
