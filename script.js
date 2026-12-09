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
const title = dialog.querySelector('#video-title');
const error = dialog.querySelector('.video-error');
const externalLink = error.querySelector('a');
const chapters = dialog.querySelector('.video-chapters');
const shareButton = dialog.querySelector('.share-moment');
const shareField = dialog.querySelector('.share-field');
const shareInput = shareField.querySelector('input');
const shareStatus = dialog.querySelector('.share-status');
const videoLinks = [...document.querySelectorAll('[data-video-id]')];
let opener;
let pendingStart;
let playerSession = 0;

document.querySelectorAll('.hero-image, .project-media img').forEach((image) => {
  const hideUnavailablePoster = () => { image.hidden = true; };
  image.addEventListener('error', hideUnavailablePoster, { once: true });
  if (image.complete && !image.naturalWidth) hideUnavailablePoster();
});

if (typeof dialog.showModal === 'function') {
  function openPlayer(link, startTime = null) {
    const session = ++playerSession;
    const featured = link.dataset.videoId === 'featured';
    const animateOpening = featured && startTime === null && !dialog.open && motion.matches;
    opener = link;
    pendingStart = startTime;
    title.textContent = link.dataset.title;
    externalLink.href = link.href;
    error.hidden = true;
    chapters.hidden = !featured;
    shareButton.disabled = true;
    shareField.hidden = true;
    shareStatus.textContent = '';
    dialog.classList.toggle('is-opening', animateOpening);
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

    const opening = animateOpening && dialog.getAnimations().find((animation) => animation.animationName === 'open-featured-reel');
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
    shareButton.disabled = false;
  });

  video.addEventListener('error', () => {
    if (dialog.open) {
      error.hidden = false;
      chapters.hidden = true;
      shareButton.disabled = true;
    }
  });

  shareButton.addEventListener('click', async () => {
    const seconds = Math.floor(video.currentTime);
    const source = opener;
    const localFile = location.protocol === 'file:';
    const url = new URL(localFile ? source.href : location.href);
    url.hash = localFile ? `t=${seconds}` : new URLSearchParams({ watch: source.dataset.videoId, t: seconds });
    shareInput.value = url.href;
    try {
      await navigator.clipboard.writeText(shareInput.value);
      if (dialog.open && opener === source) {
        shareField.hidden = true;
        shareStatus.textContent = 'Link copied.';
      }
    } catch {
      if (dialog.open && opener === source) {
        shareField.hidden = false;
        shareInput.focus();
        shareInput.select();
      }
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

  chapters.querySelectorAll('[data-seek]').forEach((marker) => {
    marker.addEventListener('click', () => {
      const time = Number(marker.dataset.seek);
      video.currentTime = Number.isFinite(video.duration) ? Math.min(time, video.duration) : time;
    });
  });

  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    playerSession++;
    dialog.classList.remove('is-opening');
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

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = url;
  });
}

const hoverPreview = window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
const formatSeconds = new Intl.NumberFormat('en', { minimumIntegerDigits: 2, maximumFractionDigits: 3 });

document.querySelectorAll('[data-preview-times]').forEach((project) => {
  const times = project.dataset.previewTimes.split(',').map(Number);
  const link = project.querySelector('.project-media');
  const control = project.querySelector('.frame-control');
  const range = control.querySelector('input');
  const output = control.querySelector('output');
  const preview = new Image();
  const cache = new Map();
  const coverIndex = times.length - 1;
  let selectedIndex = coverIndex;
  let activeIndex;

  preview.alt = '';
  preview.hidden = true;
  preview.className = 'project-preview-image';
  link.prepend(preview);
  range.max = coverIndex;
  control.hidden = false;

  async function showFrame(index) {
    if (index === activeIndex) return;
    activeIndex = index;
    const seconds = times[index];
    const timestamp = `${Math.floor(seconds / 60)}:${formatSeconds.format(seconds % 60)}`;
    range.value = index;
    output.value = timestamp;
    range.setAttribute('aria-valuetext', timestamp);
    preview.hidden = true;
    if (index === coverIndex) return;

    if (!cache.has(index)) {
      const url = link.dataset.poster.replace(/\/so_[\d.]+,/, `/so_${seconds},`);
      cache.set(index, loadImage(url).catch(() => null));
    }
    const image = await cache.get(index);
    if (index !== activeIndex) return;
    if (image) {
      preview.src = image.src;
      preview.hidden = false;
    } else {
      output.value = 'Unavailable';
      range.setAttribute('aria-valuetext', `${timestamp}, frame unavailable`);
    }
  }

  range.addEventListener('input', () => {
    selectedIndex = Number(range.value);
    showFrame(selectedIndex);
  });
  link.addEventListener('pointermove', (event) => {
    if (!hoverPreview.matches || event.pointerType !== 'mouse') return;
    const bounds = link.getBoundingClientRect();
    const fraction = (event.clientX - bounds.left) / bounds.width;
    showFrame(Math.max(0, Math.min(coverIndex, Math.floor(fraction * times.length))));
  });
  link.addEventListener('pointerleave', () => showFrame(selectedIndex));
  showFrame(coverIndex);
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
    briefMessage.setCustomValidity('Enter a few details about your project.');
    briefMessage.reportValidity();
    return;
  }
  form.elements.su.value = `Video editing inquiry — ${type}`;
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
