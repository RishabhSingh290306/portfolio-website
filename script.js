const motion = window.matchMedia('(prefers-reduced-motion: no-preference)');
const portrait = document.querySelector('.contact-portrait');
const portraitMotion = window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');

portrait.addEventListener('pointermove', (event) => {
  if (!portraitMotion.matches || event.pointerType !== 'mouse') return;
  const bounds = portrait.getBoundingClientRect();
  const x = (event.clientX - bounds.left) / bounds.width - 0.5;
  const y = (event.clientY - bounds.top) / bounds.height - 0.5;
  portrait.style.setProperty('--tilt-x', `${-y * 12}deg`);
  portrait.style.setProperty('--tilt-y', `${x * 14}deg`);
});

portrait.addEventListener('pointerleave', () => {
  portrait.style.removeProperty('--tilt-x');
  portrait.style.removeProperty('--tilt-y');
});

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
const chapters = dialog.querySelector('.video-chapters');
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
      chapters.hidden = !link.closest('.hero');
      video.poster = link.dataset.poster;
      video.src = link.href;
      dialog.showModal();
      video.play().catch(() => {
        // Native controls remain available if the browser blocks autoplay.
      });
    });
  });

  video.addEventListener('error', () => {
    if (dialog.open) {
      error.hidden = false;
      chapters.hidden = true;
    }
  });

  chapters.querySelectorAll('[data-seek]').forEach((marker) => {
    marker.addEventListener('click', () => {
      const time = Number(marker.dataset.seek);
      video.currentTime = Number.isFinite(video.duration) ? Math.min(time, video.duration) : time;
    });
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

const comparison = document.querySelector('.grade-comparison');
const { rawSrc, finalSrc } = comparison.dataset;
if (rawSrc && finalSrc) {
  Promise.all([loadImage(rawSrc), loadImage(finalSrc)]).then(([raw, final]) => {
    const stage = comparison.querySelector('.grade-stage');
    const range = comparison.querySelector('input');
    stage.style.aspectRatio = `${final.naturalWidth} / ${final.naturalHeight}`;
    stage.querySelector('.grade-raw').src = raw.src;
    stage.querySelector('.grade-final').src = final.src;
    range.addEventListener('input', () => {
      const rawPercent = Number(range.value);
      stage.style.setProperty('--raw-share', `${rawPercent}%`);
      range.setAttribute('aria-valuetext', `${rawPercent}% raw, ${100 - rawPercent}% final`);
    });
    comparison.hidden = false;
  }).catch(() => {
    // Keep the comparison hidden until both matching images are available.
  });
}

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
