(() => {
  const video = document.getElementById('teaser-video');
  const toggle = document.getElementById('teaser-toggle');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let playing = !reducedMotion.matches;
  let visible = false;
  toggle.hidden = false;
  function updateTeaser() {
    toggle.textContent = playing ? 'Pause animation' : 'Play animation';
    if (playing && visible && !document.hidden) {
      if (!video.getAttribute('src')) video.src = video.dataset.src;
      video.play().catch(() => {
        if (visible && !document.hidden && playing) {
          playing = false;
          toggle.textContent = 'Play animation';
        }
      });
    } else video.pause();
  }
  toggle.addEventListener('click', () => { playing = !playing; updateTeaser(); });
  reducedMotion.addEventListener('change', () => { playing = !reducedMotion.matches; updateTeaser(); });
  new IntersectionObserver(entries => {
    visible = entries[0].isIntersecting;
    updateTeaser();
  }, {threshold: .1}).observe(video);
  document.addEventListener('visibilitychange', updateTeaser);
  video.addEventListener('error', () => { toggle.hidden = true; });
  updateTeaser();

  const button = document.getElementById('copy-citation');
  const code = document.getElementById('bibtex');
  const status = document.getElementById('copy-status');
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(code.textContent);
      button.textContent = 'Copied';
      status.textContent = 'BibTeX copied to clipboard.';
      setTimeout(() => { button.textContent = 'Copy BibTeX'; }, 2000);
    } catch {
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(code);
      selection.removeAllRanges();
      selection.addRange(range);
      status.textContent = 'Citation selected. Press Ctrl+C or Command+C to copy.';
    }
  });
})();
