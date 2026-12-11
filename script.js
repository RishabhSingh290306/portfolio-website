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

const gradeChoices = document.querySelector('.grade-choices');
const gradeButtons = [...gradeChoices.querySelectorAll('button')];

function selectGradeStudy(selected) {
  gradeButtons.forEach((button) => {
    const active = button === selected;
    button.setAttribute('aria-pressed', String(active));
    document.getElementById(button.getAttribute('aria-controls')).hidden = !active;
  });
}

gradeButtons.forEach((button) => button.addEventListener('click', () => selectGradeStudy(button)));
selectGradeStudy(gradeButtons[0]);
gradeChoices.hidden = false;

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
const videoStage = dialog.querySelector('.video-stage');
const transport = dialog.querySelector('.video-transport');
const scrubber = transport.querySelector('.video-scrubber');
const moments = transport.querySelector('.video-moments');
const playButton = transport.querySelector('.video-play');
const timeDisplay = transport.querySelector('.video-time');
const muteButton = transport.querySelector('.video-mute');
const volume = transport.querySelector('.video-volume');
const fullscreenButton = transport.querySelector('.video-fullscreen');
const speed = dialog.querySelector('#video-speed');
const title = dialog.querySelector('#video-title');
const closeForm = dialog.querySelector('form');
const error = dialog.querySelector('.video-error');
const externalLink = error.querySelector('a');
const videoLinks = [...document.querySelectorAll('[data-video-id]')];
const keyMoments = new Map([
  ['featured', [5, 55]],
  ['vlog-01', [54, 77]]
]);
let opener;
let pendingStart;
let playerSession = 0;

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
    if (transport.hidden || !Number.isFinite(video.duration)) return;
    scrubber.value = String(video.currentTime);
    const elapsed = formatVideoTime(video.currentTime);
    const duration = formatVideoTime(video.duration);
    scrubber.setAttribute('aria-valuetext', `${elapsed} of ${duration}`);
    timeDisplay.textContent = `${elapsed} / ${duration}`;
  }

  function setupTimeline() {
    if (transport.hidden || !Number.isFinite(video.duration) || video.duration <= 0) return;
    scrubber.max = String(video.duration);
    const markers = [];
    for (const timestamp of keyMoments.get(opener.dataset.videoId)) {
      if (timestamp >= video.duration) continue;
      const position = `${timestamp / video.duration * 100}%`;
      const pin = document.createElement('span');
      pin.className = 'video-moment-pin';
      pin.setAttribute('aria-hidden', 'true');
      pin.style.setProperty('--moment-position', position);
      const button = document.createElement('button');
      const label = formatVideoTime(timestamp);
      button.type = 'button';
      button.className = 'video-moment';
      button.textContent = label;
      button.setAttribute('aria-label', `Jump to ${label}`);
      button.style.setProperty('--moment-position', position);
      button.addEventListener('click', () => { video.currentTime = timestamp; });
      markers.push(pin, button);
    }
    moments.replaceChildren(...markers);
    transport.disabled = false;
    updateTimeline();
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

  function togglePlayback() {
    if (transport.hidden || transport.disabled) return;
    if (video.paused) video.play().catch(() => {});
    else video.pause();
  }

  playButton.addEventListener('click', togglePlayback);
  video.addEventListener('click', togglePlayback);
  for (const event of ['play', 'pause', 'ended']) {
    video.addEventListener(event, () => { playButton.textContent = video.paused || video.ended ? 'Play' : 'Pause'; });
  }

  muteButton.addEventListener('click', () => {
    if (!video.volume) {
      video.volume = 1;
      video.muted = false;
    } else {
      video.muted = !video.muted;
    }
  });
  volume.addEventListener('input', () => {
    video.volume = Number(volume.value);
    video.muted = false;
  });
  video.addEventListener('volumechange', () => {
    const silent = video.muted || !video.volume;
    volume.value = silent ? '0' : String(video.volume);
    muteButton.textContent = silent ? 'Unmute' : 'Mute';
  });

  fullscreenButton.addEventListener('click', () => {
    if (document.fullscreenElement === videoStage) document.exitFullscreen().catch(() => {});
    else if (document.fullscreenEnabled) videoStage.requestFullscreen().catch(() => {});
    else if (video.webkitSupportsFullscreen) video.webkitEnterFullscreen();
  });
  document.addEventListener('fullscreenchange', () => {
    const label = document.fullscreenElement === videoStage ? 'Exit full screen' : 'Enter full screen';
    fullscreenButton.setAttribute('aria-label', label);
    fullscreenButton.title = label;
  });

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
    transport.hidden = !keyMoments.has(link.dataset.videoId);
    transport.disabled = true;
    scrubber.max = '0';
    scrubber.value = '0';
    timeDisplay.textContent = '0:00 / 0:00';
    moments.replaceChildren();
    dialog.classList.remove('is-closing');
    dialog.classList.toggle('is-opening', animateOpening);
    dialog.classList.toggle('is-portrait', link.dataset.format === 'portrait');
    video.controls = transport.hidden && !animateOpening;
    video.poster = link.dataset.poster;
    video.src = link.href;
    video.load();
    if (!dialog.open) dialog.showModal();
    if (startTime !== null) return;

    function beginPlayback() {
      if (session !== playerSession || !dialog.open) return;
      dialog.classList.remove('is-opening');
      video.controls = transport.hidden;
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
    setupTimeline();
    fullscreenButton.hidden = !document.fullscreenEnabled && !video.webkitSupportsFullscreen;
  });

  video.addEventListener('error', () => {
    if (dialog.open) {
      error.hidden = false;
      speed.disabled = true;
      transport.disabled = true;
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
    if (document.fullscreenElement === videoStage) document.exitFullscreen().catch(() => {});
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
