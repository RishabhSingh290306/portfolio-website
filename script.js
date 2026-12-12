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

if ('IntersectionObserver' in window) {
  const headingObserver = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      target.classList.toggle('heading-flip-visible', isIntersecting);
    }
  }, { threshold: 0.25 });
  document.querySelectorAll('main :is(h1, h2)').forEach((heading) => headingObserver.observe(heading));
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

document.querySelectorAll('.grade-slider').forEach((slider) => {
  const frame = slider.closest('.grade-frame');
  const updateSplit = () => {
    const before = slider.valueAsNumber;
    frame.style.setProperty('--split', `${before}%`);
    slider.setAttribute('aria-valuetext', `${before}% original, ${100 - before}% color graded`);
  };
  const moveDivider = (event) => {
    const { left, width } = frame.getBoundingClientRect();
    slider.valueAsNumber = Math.round((event.clientX - left) / width * 100);
    updateSplit();
  };
  slider.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    event.preventDefault();
    slider.focus({ preventScroll: true });
    slider.setPointerCapture(event.pointerId);
    moveDivider(event);
  });
  slider.addEventListener('pointermove', (event) => {
    if (slider.hasPointerCapture(event.pointerId)) moveDivider(event);
  });
  slider.addEventListener('input', updateSplit);
  updateSplit();
  slider.hidden = false;
});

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
const scrubber = dialog.querySelector('.video-scrubber');
const playButton = dialog.querySelector('.video-play');
const title = dialog.querySelector('#video-title');
const closeForm = dialog.querySelector('form');
const error = dialog.querySelector('.video-error');
const externalLink = error.querySelector('a');
const videoLinks = [...document.querySelectorAll('[data-video-id]')];
let opener;
let pendingStart;
let playerSession = 0;

function initVerticalPreview(cover) {
  const preview = cover.querySelector('video');
  const threshold = 0.35;
  let inView = false;

  function sync() {
    if (!inView || !motion.matches || document.hidden || dialog.open) {
      preview.pause();
      return;
    }
    if (preview.error || preview.ended || !preview.paused) return;
    if (!preview.hasAttribute('src')) preview.src = preview.dataset.src || cover.href;
    preview.muted = true;
    preview.play().catch(() => {
      // The cover still opens the full video when autoplay is blocked.
    });
  }

  const observer = new IntersectionObserver(([entry]) => {
    const visible = entry.isIntersecting && entry.intersectionRatio >= threshold;
    if (visible && !inView && preview.ended) preview.currentTime = 0;
    inView = visible;
    sync();
  }, { threshold });
  observer.observe(cover);

  preview.addEventListener('playing', () => cover.classList.add('is-previewing'));
  preview.addEventListener('error', () => cover.classList.remove('is-previewing'));
  motion.addEventListener('change', () => {
    if (!motion.matches) cover.classList.remove('is-previewing');
    sync();
  });
  document.addEventListener('visibilitychange', sync);
  dialog.addEventListener('close', sync);
  return sync;
}

const syncVerticalPreviews = 'IntersectionObserver' in window
  ? Array.from(document.querySelectorAll('.vertical-cover'), initVerticalPreview)
  : [];

const verticalTray = document.querySelector('.vertical-tray');
const verticalTrack = verticalTray.querySelector('.vertical-track');
const verticalControls = verticalTray.querySelector('.vertical-controls');
const verticalPrevious = verticalControls.querySelector('.vertical-prev');
const verticalNext = verticalControls.querySelector('.vertical-next');

function updateVerticalTrayControls() {
  const end = verticalTrack.scrollWidth - verticalTrack.clientWidth;
  const canScroll = end > 2;
  verticalControls.hidden = !canScroll;
  verticalTrack.tabIndex = canScroll ? 0 : -1;
  verticalPrevious.setAttribute('aria-disabled', String(verticalTrack.scrollLeft <= 2));
  verticalNext.setAttribute('aria-disabled', String(verticalTrack.scrollLeft >= end - 2));
}

function scrollVerticalTray(direction) {
  const [first, second] = verticalTrack.children;
  if (!second) return;
  const step = second.getBoundingClientRect().left - first.getBoundingClientRect().left;
  verticalTrack.scrollBy({ left: direction * step, behavior: motion.matches ? 'smooth' : 'auto' });
}

verticalPrevious.addEventListener('click', () => scrollVerticalTray(-1));
verticalNext.addEventListener('click', () => scrollVerticalTray(1));
verticalTrack.addEventListener('scroll', updateVerticalTrayControls, { passive: true });
verticalTrack.addEventListener('keydown', (event) => {
  if (verticalControls.hidden || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
  event.preventDefault();
  scrollVerticalTray(event.key === 'ArrowLeft' ? -1 : 1);
});
if ('ResizeObserver' in window) {
  const trayResize = new ResizeObserver(updateVerticalTrayControls);
  trayResize.observe(verticalTrack);
} else {
  window.addEventListener('resize', updateVerticalTrayControls);
}
updateVerticalTrayControls();

document.querySelectorAll('[data-poster] img').forEach((image) => {
  const hideUnavailablePoster = () => { image.hidden = true; };
  image.addEventListener('error', hideUnavailablePoster, { once: true });
  if (image.complete && !image.naturalWidth) hideUnavailablePoster();
});

if (typeof dialog.showModal === 'function') {
  function formatVideoTime(seconds) {
    const whole = Math.floor(seconds);
    return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
  }

  function updateTimeline() {
    if (scrubber.disabled) return;
    scrubber.value = String(video.currentTime);
    const elapsed = formatVideoTime(video.currentTime);
    const duration = formatVideoTime(video.duration);
    scrubber.setAttribute('aria-valuetext', `${elapsed} of ${duration}`);
  }

  scrubber.addEventListener('input', () => { video.currentTime = Number(scrubber.value); });
  scrubber.addEventListener('keydown', (event) => {
    const delta = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5 }[event.key];
    if (delta === undefined) return;
    event.preventDefault();
    video.currentTime = Math.max(0, Math.min(video.duration, video.currentTime + delta));
  });
  video.addEventListener('timeupdate', updateTimeline);
  video.addEventListener('seeking', updateTimeline);

  playButton.addEventListener('click', () => {
    if (video.paused) video.play().catch(() => {});
    else video.pause();
  });

  function updatePlayButton() {
    const playing = !video.paused && !video.ended;
    playButton.setAttribute('aria-label', playing ? 'Pause video' : 'Play video');
    playButton.classList.toggle('is-playing', playing);
  }

  for (const event of ['play', 'pause', 'ended', 'emptied']) {
    video.addEventListener(event, updatePlayButton);
  }

  function openPlayer(link, startTime = null) {
    const session = ++playerSession;
    const animateOpening = startTime === null && !dialog.open && motion.matches;
    opener = link;
    pendingStart = startTime;
    title.textContent = link.dataset.title;
    externalLink.href = link.href;
    error.hidden = true;
    playButton.disabled = false;
    scrubber.disabled = true;
    scrubber.max = '0';
    scrubber.value = '0';
    scrubber.removeAttribute('aria-valuetext');
    dialog.classList.remove('is-closing');
    dialog.classList.toggle('is-opening', animateOpening);
    dialog.classList.toggle('is-portrait', link.dataset.format === 'portrait');
    video.poster = link.dataset.poster;
    video.src = link.href;
    video.load();
    if (!dialog.open) dialog.showModal();
    syncVerticalPreviews.forEach((sync) => sync());
    if (startTime !== null) return;

    function beginPlayback() {
      if (session !== playerSession || !dialog.open) return;
      dialog.classList.remove('is-opening');
      if (!video.error && video.paused) video.play().catch(() => {
        // The play control remains available if the browser blocks autoplay.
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
    if (Number.isFinite(video.duration) && video.duration > 0) {
      scrubber.max = String(video.duration);
      scrubber.disabled = false;
      updateTimeline();
    }
  });

  video.addEventListener('error', () => {
    if (dialog.open) {
      error.hidden = false;
      playButton.disabled = true;
      scrubber.disabled = true;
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
