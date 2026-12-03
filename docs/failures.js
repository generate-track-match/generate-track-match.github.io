(() => {
  'use strict';
  const videos = [...document.querySelectorAll('[data-failure-src]')];
  const observer = new IntersectionObserver(entries => {
    for (const {target: video, isIntersecting} of entries) {
      if (isIntersecting && !video.getAttribute('src')) {
        video.src = video.dataset.failureSrc;
        video.load();
      }
      if (!isIntersecting) video.pause();
    }
  }, {rootMargin: '150px 0px'});
  for (const video of videos) {
    observer.observe(video);
    video.addEventListener('error', () => {
      const frame = video.parentElement;
      if (frame.querySelector('.media-error')) return;
      const message = document.createElement('p');
      message.className = 'media-error';
      message.textContent = 'Unable to load this clip. Use Open video below to view it directly.';
      frame.append(message);
    });
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) videos.forEach(video => video.pause());
  });
})();
