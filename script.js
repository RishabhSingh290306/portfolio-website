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

const header = document.querySelector('.site-header');
const navigation = [...header.querySelectorAll('.main-nav a')].map((link) => ({
  link,
  section: document.getElementById(link.hash.slice(1))
}));
const progress = header.querySelector('.page-progress');
let navigationFrame;

function updateNavigation() {
  navigationFrame = undefined;
  const headerHeight = header.offsetHeight;
  const scrollRange = document.documentElement.scrollHeight - window.innerHeight;
  const progressValue = scrollRange > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollRange)) : 0;
  const readingLine = headerHeight + Math.min(130, window.innerHeight * 0.2);
  const active = progressValue >= 0.995
    ? navigation.at(-1)
    : navigation.findLast(({ section }) => section.getBoundingClientRect().top <= readingLine);

  document.documentElement.style.setProperty('--header-height', `${headerHeight}px`);
  progress.style.transform = `scaleX(${progressValue})`;
  navigation.forEach((item) => {
    if (item === active) item.link.setAttribute('aria-current', 'location');
    else item.link.removeAttribute('aria-current');
  });
}

function scheduleNavigation() {
  navigationFrame ??= requestAnimationFrame(updateNavigation);
}

window.addEventListener('scroll', scheduleNavigation, { passive: true });
window.addEventListener('resize', scheduleNavigation);
if ('ResizeObserver' in window) {
  const navigationResize = new ResizeObserver(scheduleNavigation);
  navigationResize.observe(header);
  navigationResize.observe(document.querySelector('main'));
}
updateNavigation();

function initVerticalCarousel(carousel) {
  const track = carousel.querySelector('.vertical-track');
  const cards = [...track.children];
  if (cards.length < 2) return;
  const controls = carousel.querySelector('.vertical-controls');
  const previous = controls.querySelector('.vertical-previous');
  const next = controls.querySelector('.vertical-next');
  const position = controls.querySelector('.vertical-progress span');
  let drag;
  let suppressClick = false;

  const end = () => Math.max(0, track.scrollWidth - track.clientWidth);
  const stops = () => cards.map((card) => Math.min(end(), card.offsetLeft - cards[0].offsetLeft));

  function updateControls() {
    const max = end();
    const progress = max > 0 ? Math.max(0, Math.min(1, track.scrollLeft / max)) : 0;
    controls.hidden = max < 2;
    previous.disabled = track.scrollLeft < 2;
    next.disabled = track.scrollLeft >= max - 2;
    position.style.transform = `scaleX(${progress})`;
  }

  function goTo(left) {
    track.scrollTo({ left, behavior: motion.matches ? 'smooth' : 'auto' });
  }

  function move(direction) {
    const left = track.scrollLeft;
    const target = direction < 0
      ? stops().findLast((stop) => stop < left - 2) ?? 0
      : stops().find((stop) => stop > left + 2) ?? end();
    goTo(target);
  }

  previous.addEventListener('click', () => move(-1));
  next.addEventListener('click', () => move(1));
  track.addEventListener('scroll', updateControls, { passive: true });
  track.addEventListener('keydown', (event) => {
    if (event.target !== track) return;
    switch (event.key) {
      case 'ArrowLeft': move(-1); break;
      case 'ArrowRight': move(1); break;
      case 'Home': goTo(0); break;
      case 'End': goTo(end()); break;
      default: return;
    }
    event.preventDefault();
  });

  track.addEventListener('dragstart', (event) => event.preventDefault());
  track.addEventListener('pointerdown', (event) => {
    suppressClick = false;
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    drag = { id: event.pointerId, origin: event.clientX, start: track.scrollLeft, active: false };
  });
  track.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    const distance = event.clientX - drag.origin;
    if (!drag.active) {
      if (Math.abs(distance) < 7) return;
      drag.active = true;
      track.classList.add('is-dragging');
      track.setPointerCapture(event.pointerId);
    }
    track.scrollLeft = drag.start - distance;
  });

  function finishDrag(event) {
    if (!drag || event.pointerId !== drag.id) return;
    const dragged = drag.active;
    drag = undefined;
    if (!dragged) return;
    const left = track.scrollLeft;
    const closest = stops().reduce((best, stop) => Math.abs(stop - left) < Math.abs(best - left) ? stop : best);
    track.classList.remove('is-dragging');
    suppressClick = event.type === 'pointerup';
    goTo(closest);
  }

  track.addEventListener('pointerup', finishDrag);
  track.addEventListener('pointercancel', finishDrag);
  track.addEventListener('lostpointercapture', finishDrag);
  track.addEventListener('pointerleave', () => {
    if (!drag?.active) drag = undefined;
  });
  track.addEventListener('click', (event) => {
    if (!suppressClick || event.detail === 0) return;
    event.preventDefault();
    event.stopPropagation();
    suppressClick = false;
  }, { capture: true });

  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(updateControls);
    observer.observe(track);
  } else {
    window.addEventListener('resize', updateControls);
  }
  updateControls();
}

initVerticalCarousel(document.querySelector('.vertical-carousel'));

const workflow = document.querySelector('.workflow-timeline');
const tabs = [...workflow.querySelectorAll('[role="tab"]')];

function selectWorkflowTab(selected) {
  tabs.forEach((tab) => {
    const active = tab === selected;
    const panel = document.getElementById(tab.getAttribute('aria-controls'));
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
    panel.hidden = !active;
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', tab.id);
    panel.tabIndex = 0;
  });
}

tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => selectWorkflowTab(tab));
  tab.addEventListener('keydown', (event) => {
    const next = {
      ArrowLeft: (index + tabs.length - 1) % tabs.length,
      ArrowRight: (index + 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1
    }[event.key];
    if (!Number.isInteger(next)) return;
    event.preventDefault();
    selectWorkflowTab(tabs[next]);
    tabs[next].focus();
  });
});
selectWorkflowTab(tabs[0]);
workflow.hidden = false;

const dialog = document.querySelector('.video-dialog');
const video = dialog.querySelector('video');
const speed = dialog.querySelector('#video-speed');
const title = dialog.querySelector('#video-title');
const closeForm = dialog.querySelector('form');
const error = dialog.querySelector('.video-error');
const externalLink = error.querySelector('a');
const videoLinks = [...document.querySelectorAll('[data-video-id]')];
let opener;
let pendingStart;
let playerSession = 0;

document.querySelectorAll('[data-poster] img').forEach((image) => {
  const hideUnavailablePoster = () => { image.hidden = true; };
  image.addEventListener('error', hideUnavailablePoster, { once: true });
  if (image.complete && !image.naturalWidth) hideUnavailablePoster();
});

if (typeof dialog.showModal === 'function') {
  speed.addEventListener('change', () => {
    const rate = Number(speed.value);
    video.defaultPlaybackRate = rate;
    video.playbackRate = rate;
  });

  video.addEventListener('ratechange', () => {
    const rate = video.playbackRate;
    if (dialog.open && [...speed.options].some((option) => Number(option.value) === rate)) {
      speed.value = String(rate);
      if (video.defaultPlaybackRate !== rate) video.defaultPlaybackRate = rate;
    }
  });

  function openPlayer(link, startTime = null) {
    const session = ++playerSession;
    const animateOpening = startTime === null && !dialog.open && motion.matches;
    opener = link;
    pendingStart = startTime;
    title.textContent = link.dataset.title;
    externalLink.href = link.href;
    error.hidden = true;
    speed.disabled = false;
    dialog.classList.remove('is-closing');
    dialog.classList.toggle('is-opening', animateOpening);
    dialog.classList.toggle('is-portrait', link.dataset.format === 'portrait');
    video.controls = !animateOpening;
    video.poster = link.dataset.poster;
    video.src = link.href;
    video.load();
    if (!dialog.open) dialog.showModal();
    if (startTime !== null) return;

    function beginPlayback() {
      if (session !== playerSession || !dialog.open) return;
      dialog.classList.remove('is-opening');
      video.controls = true;
      if (!video.error && video.paused) video.play().catch(() => {
        // Native controls remain available if the browser blocks autoplay.
      });
    }

    const opening = animateOpening && dialog.getAnimations().find((animation) => animation.animationName === 'open-video-player');
    if (opening) opening.finished.then(beginPlayback, beginPlayback);
    else beginPlayback();
  }

  videoLinks.forEach((link) => {
    link.addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

      event.preventDefault();
      openPlayer(link);
    });
  });

  video.addEventListener('loadedmetadata', () => {
    if (!dialog.open) return;
    if (pendingStart !== null) {
      const lastFrame = Number.isFinite(video.duration) ? Math.max(0, video.duration - 0.05) : pendingStart;
      video.currentTime = Math.min(pendingStart, lastFrame);
      pendingStart = null;
    }
  });

  video.addEventListener('error', () => {
    if (dialog.open) {
      error.hidden = false;
      speed.disabled = true;
    }
  });

  function openSharedMoment() {
    const params = new URLSearchParams(location.hash.slice(1));
    const link = videoLinks.findLast((item) => item.dataset.videoId === params.get('watch'));
    const time = Number(params.get('t'));
    if (link && Number.isFinite(time) && time >= 0) openPlayer(link, time);
  }

  window.addEventListener('hashchange', openSharedMoment);
  openSharedMoment();

  function closePlayer() {
    if (!dialog.open || dialog.classList.contains('is-closing')) return;
    const session = ++playerSession;
    video.pause();
    if (!motion.matches) {
      dialog.close();
      return;
    }

    const { opacity, transform } = getComputedStyle(dialog);
    dialog.style.setProperty('--closing-opacity', opacity);
    dialog.style.setProperty('--closing-transform', transform);
    dialog.style.setProperty('--closing-backdrop-opacity', getComputedStyle(dialog, '::backdrop').opacity);
    dialog.classList.remove('is-opening');
    dialog.classList.add('is-closing');

    function finishClosing() {
      if (dialog.open && session === playerSession) dialog.close();
    }

    const closing = dialog.getAnimations().find((animation) => animation.animationName === 'close-video-player');
    if (closing) closing.finished.then(finishClosing, finishClosing);
    else finishClosing();
  }

  closeForm.addEventListener('submit', (event) => {
    event.preventDefault();
    closePlayer();
  });

  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    closePlayer();
  });

  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    playerSession++;
    dialog.classList.remove('is-opening', 'is-closing');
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
      closePlayer();
    }
  });
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = url;
  });
}

const hoverPreview = window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');

document.querySelectorAll('[data-preview-times]').forEach((project) => {
  const times = project.dataset.previewTimes.split(',').map(Number);
  const link = project.querySelector('.project-media');
  const preview = new Image();
  const cache = new Map();
  const coverIndex = times.length - 1;
  let activeIndex = coverIndex;

  preview.alt = '';
  preview.className = 'project-preview-image';
  link.prepend(preview);

  async function showFrame(index) {
    if (index === activeIndex) return;
    activeIndex = index;
    if (index === coverIndex) {
      preview.classList.remove('is-loaded');
      return;
    }

    if (!cache.has(index)) {
      const url = link.dataset.poster.replace(/\/so_[\d.]+,/, `/so_${times[index]},`);
      cache.set(index, loadImage(url).catch(() => null));
    }
    const image = await cache.get(index);
    if (index !== activeIndex) return;
    if (image) preview.src = image.src;
    preview.classList.toggle('is-loaded', Boolean(image));
  }

  link.addEventListener('pointermove', (event) => {
    if (!hoverPreview.matches || event.pointerType !== 'mouse') return;
    const bounds = link.getBoundingClientRect();
    const fraction = (event.clientX - bounds.left) / bounds.width;
    showFrame(Math.max(0, Math.min(coverIndex, Math.floor(fraction * times.length))));
  });
  link.addEventListener('pointerleave', () => showFrame(coverIndex));
});

const brief = document.querySelector('.project-brief');
const form = brief.querySelector('form');
const briefMessage = form.elements['brief-message'];
briefMessage.addEventListener('input', () => briefMessage.setCustomValidity(''));
form.addEventListener('submit', (event) => {
  const type = form.elements['brief-type'].value;
  const deadline = form.elements['brief-deadline'].value;
  const message = briefMessage.value.trim();
  if (!message) {
    event.preventDefault();
    briefMessage.setCustomValidity('Tell me a little about the edit you have in mind.');
    briefMessage.reportValidity();
    return;
  }
  form.elements.su.value = `New edit inquiry — ${type}`;
  form.elements.body.value = [
    'Hi Rishabh,',
    '',
    `Project type: ${type}`,
    ...(deadline ? [`Target date: ${deadline}`] : []),
    '',
    message
  ].join('\n');
});
brief.hidden = false;
