const motion = window.matchMedia('(prefers-reduced-motion: no-preference)');

if (motion.matches && 'IntersectionObserver' in window) {
  const revealObserver = new IntersectionObserver((entries, observer) => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    }
  }, { threshold: 0.15 });

  document.querySelectorAll('.reveal').forEach((element) => revealObserver.observe(element));
}

const dialog = document.querySelector('.video-dialog');
const video = dialog.querySelector('video');
const title = dialog.querySelector('#video-title');
const error = dialog.querySelector('.video-error');
const externalLink = error.querySelector('a');
let opener;

document.querySelectorAll('.hero-image, .project-media img').forEach((image) => {
  const hideUnavailablePoster = () => { image.hidden = true; };
  image.addEventListener('error', hideUnavailablePoster, { once: true });
  if (image.complete && !image.naturalWidth) hideUnavailablePoster();
});

if (typeof dialog.showModal === 'function') {
  document.querySelectorAll('[data-poster]').forEach((link) => {
    link.addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

      event.preventDefault();
      opener = link;
      title.textContent = link.dataset.title;
      externalLink.href = link.href;
      error.hidden = true;
      video.poster = link.dataset.poster;
      video.src = link.href;
      dialog.showModal();
      video.play().catch(() => {
        // Native controls remain available if the browser blocks autoplay.
      });
    });
  });

  video.addEventListener('error', () => {
    if (dialog.open) error.hidden = false;
  });

  dialog.addEventListener('close', () => {
    video.pause();
    video.removeAttribute('src');
    video.removeAttribute('poster');
    video.load();
    opener?.focus();
  });

  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;

    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom) {
      dialog.close();
    }
  });
}
