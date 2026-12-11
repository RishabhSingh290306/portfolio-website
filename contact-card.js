(() => {
  const card = document.querySelector('.contact-card');
  const rotation = card.querySelector('.contact-card-rotation');
  const front = card.querySelector('.contact-card-front');
  const back = card.querySelector('.contact-card-back');
  const flip = card.querySelector('.contact-card-flip');
  const returnButton = card.querySelector('.contact-card-return');
  const stage = card.querySelector('.avatar-stage');
  const interact = stage.querySelector('.avatar-interact');
  const reactionLabel = stage.querySelector('.avatar-reaction');
  const canvas = stage.querySelector('canvas');
  const fallback = stage.querySelector('.avatar-fallback');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const viewerUrl = new URL('assets/three-avatar.min.js', document.currentScript.src);
  const flightLayer = document.createElement('div');
  flightLayer.className = 'avatar-flight';
  flightLayer.setAttribute('aria-hidden', 'true');
  let inView = true;
  let loadingViewer;
  let avatar;
  let pointer;
  let currentReaction;
  let reactionTimer;
  let lastInteraction = -Infinity;
  let keyboardSide = 1;
  let cheekTaps = [];
  let lastTap;
  let tapTimer;
  let grab;
  let returnFlight;
  let clickPointerType;
  let ignoreClick = false;

  function clearReaction() {
    clearTimeout(reactionTimer);
    currentReaction = undefined;
    reactionLabel.textContent = '';
    delete stage.dataset.reaction;
    avatar?.clearReaction();
  }

  function updateActivity() {
    avatar?.setActive(!back.inert && (inView || flightLayer.isConnected) && !document.hidden);
    followPointer();
  }

  if ('IntersectionObserver' in window) {
    const activityObserver = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      updateActivity();
    });
    activityObserver.observe(card);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) finishGrab(false);
    updateActivity();
  });
  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches) resetGaze();
    updateActivity();
  });

  function loadViewer() {
    loadingViewer ??= new Promise((resolve, reject) => {
      const library = document.createElement('script');
      library.src = viewerUrl.href;
      library.onload = resolve;
      library.onerror = reject;
      document.head.append(library);
    }).then(() => {
      avatar = createAvatar(canvas, stage, PortfolioThree, reducedMotion);
      if (flightLayer.isConnected) avatar.setHeld(true);
      if (currentReaction) avatar.react(...currentReaction);
      canvas.hidden = false;
      fallback.hidden = true;
      updateActivity();
    }).catch(() => {
      // Browsers without the 3D renderer keep the full-body image.
    });
  }

  function setFlipped(next) {
    finishGrab(false);
    clearReaction();
    cheekTaps = [];
    front.inert = true;
    back.inert = true;
    front.setAttribute('aria-hidden', 'true');
    back.setAttribute('aria-hidden', 'true');
    card.classList.toggle('is-flipped', next);
    if (next) loadViewer();
    updateActivity();

    const finishFlip = () => {
      front.inert = next;
      back.inert = !next;
      (next ? back : front).removeAttribute('aria-hidden');
      updateActivity();
      (next ? interact : flip).focus({ preventScroll: true });
    };
    const transition = rotation.getAnimations().find((animation) => animation.transitionProperty === 'transform');
    if (transition) transition.finished.then(finishFlip, finishFlip);
    else finishFlip();
  }

  flip.addEventListener('click', () => setFlipped(true));
  returnButton.addEventListener('click', () => setFlipped(false));

  function playReaction(kind, side) {
    const now = performance.now();
    if (back.inert || flightLayer.isConnected || stage.dataset.reaction === 'tumble') return;
    if (kind === 'cheek') {
      cheekTaps = cheekTaps.filter((time) => now - time <= 2600);
      cheekTaps.push(now);
      if (cheekTaps.length === 4) {
        kind = 'tumble';
        cheekTaps = [];
      }
    }
    if (kind !== 'tumble' && now - lastInteraction < 200) return;
    lastInteraction = now;

    clearReaction();
    currentReaction = [kind, side, now];
    stage.dataset.reaction = kind;
    const reactions = { cheek: ['Whoa!', 2050], wave: ['Hey there!', 1820], tumble: ['Oof!', 3600] };
    const [message, duration] = reactions[kind];
    reactionLabel.textContent = message;
    avatar?.react(...currentReaction);
    reactionTimer = setTimeout(clearReaction, duration);
  }

  function clearTap() {
    clearTimeout(tapTimer);
    lastTap = undefined;
    delete interact.dataset.grabReady;
  }

  function moveGrab(x, y) {
    const nextX = Math.max(0, Math.min(innerWidth, x));
    const nextY = Math.max(0, Math.min(innerHeight, y));
    avatar?.swing(nextX - grab.x, nextY - grab.y);
    grab.x = nextX;
    grab.y = nextY;
    const lift = reducedMotion.matches ? 0 : 14;
    flightLayer.style.transform = `translate3d(${nextX - grab.startX}px, ${nextY - grab.startY - lift}px, 0)`;
  }

  function pickUp() {
    if (!grab || grab.picked || back.inert || stage.dataset.reaction === 'tumble') return;
    clearReaction();
    cheekTaps = [];
    const { left, top, width, height } = stage.getBoundingClientRect();
    grab.picked = true;
    Object.assign(flightLayer.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
    document.body.append(flightLayer);
    flightLayer.append(fallback, canvas);
    stage.dataset.carrying = '';
    reactionLabel.textContent = 'Avatar picked up.';
    avatar?.setHeld(true);
    updateActivity();
    moveGrab(grab.x, grab.y);
  }

  function returnAvatar(animate) {
    if (!flightLayer.isConnected) return;
    returnFlight?.cancel();
    returnFlight = undefined;

    function restore() {
      returnFlight?.cancel();
      returnFlight = undefined;
      stage.insertBefore(fallback, interact);
      stage.insertBefore(canvas, interact);
      flightLayer.remove();
      delete stage.dataset.carrying;
      avatar?.setHeld(false);
      updateActivity();
    }

    const target = stage.getBoundingClientRect();
    if (!animate || !inView || reducedMotion.matches) {
      restore();
      return;
    }
    const x = target.left - parseFloat(flightLayer.style.left);
    const y = target.top - parseFloat(flightLayer.style.top);
    const animation = flightLayer.animate([
      { transform: flightLayer.style.transform },
      { transform: `translate3d(${x}px, ${y}px, 0)` }
    ], { duration: 390, easing: 'cubic-bezier(.16,.74,.25,1)', fill: 'forwards' });
    returnFlight = animation;
    animation.finished.then(() => {
      if (returnFlight === animation) restore();
    }, () => {});
  }

  function finishGrab(animate = true) {
    clearTap();
    if (grab) {
      clearTimeout(grab.timer);
      const { id, picked } = grab;
      grab = undefined;
      if (id !== null && interact.hasPointerCapture(id)) interact.releasePointerCapture(id);
      if (picked) {
        ignoreClick = id !== null;
        reactionLabel.textContent = '';
        returnAvatar(animate);
      }
    } else if (!animate) {
      returnAvatar(false);
    }
  }

  interact.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0 || grab || back.inert || flightLayer.isConnected) return;
    ignoreClick = false;
    const { clientX: x, clientY: y, pointerType: type, pointerId: id } = event;
    clickPointerType = type;
    const closeTap = lastTap?.type === type && performance.now() - lastTap.time <= 400
      && Math.hypot(lastTap.x - x, lastTap.y - y) <= 44;
    if (!closeTap || stage.dataset.reaction === 'tumble') {
      clearTap();
      return;
    }
    clearTimeout(tapTimer);
    lastTap = undefined;
    grab = { id, x, y, startX: x, startY: y, timer: setTimeout(pickUp, 170) };
    interact.setPointerCapture(id);
  });
  interact.addEventListener('pointermove', (event) => {
    if (grab?.id !== event.pointerId) return;
    const { clientX: x, clientY: y } = event;
    if (!grab.picked && Math.hypot(x - grab.startX, y - grab.startY) >= 9) pickUp();
    if (grab.picked) moveGrab(x, y);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    interact.addEventListener(type, (event) => {
      if (grab?.id === event.pointerId) finishGrab();
    });
  }
  interact.addEventListener('contextmenu', (event) => {
    if (grab) event.preventDefault();
  });

  interact.addEventListener('click', (event) => {
    if (!event.detail) {
      playReaction('cheek', keyboardSide);
      keyboardSide *= -1;
      return;
    }
    if (ignoreClick || flightLayer.isConnected) return;
    lastTap = { x: event.clientX, y: event.clientY, type: event.pointerType || clickPointerType, time: performance.now() };
    interact.dataset.grabReady = '';
    clearTimeout(tapTimer);
    tapTimer = setTimeout(clearTap, 400);
    const bounds = stage.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width;
    const y = (event.clientY - bounds.top) / bounds.height;
    const split = avatar?.interactionCenter() ?? { x: 0.44, y: 0.40 };
    playReaction(y < split.y ? 'cheek' : 'wave', x < split.x ? -1 : 1);
  });
  interact.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (key === 'g' && !event.repeat && !grab && !flightLayer.isConnected && stage.dataset.reaction !== 'tumble') {
      const bounds = stage.getBoundingClientRect();
      const x = bounds.left + bounds.width / 2;
      const y = bounds.top + bounds.height / 2;
      grab = { id: null, x, y, startX: x, startY: y };
      pickUp();
    } else if (grab?.id === null && grab.picked) {
      const step = { arrowleft: [-28, 0], arrowright: [28, 0], arrowup: [0, -28], arrowdown: [0, 28] }[key];
      if (step) {
        event.preventDefault();
        moveGrab(grab.x + step[0], grab.y + step[1]);
      } else if (key === 'g' && !event.repeat) {
        finishGrab();
      }
    } else if (key === 'w' && !event.repeat) {
      playReaction('wave', 1);
    }
  });
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && grab) finishGrab();
  });

  function followPointer() {
    if (!pointer || back.inert || !inView || document.hidden || reducedMotion.matches || flightLayer.isConnected) return;
    const bounds = stage.getBoundingClientRect();
    const centerX = bounds.left + bounds.width / 2;
    const centerY = bounds.top + bounds.height / 2;
    const dx = pointer.x - centerX;
    const dy = pointer.y - centerY;
    const reachX = Math.max(bounds.width / 2, dx < 0 ? centerX : window.innerWidth - centerX);
    const reachY = Math.max(bounds.height / 2, dy < 0 ? centerY : window.innerHeight - centerY);
    const x = dx / reachX;
    const y = -dy / reachY;
    stage.style.setProperty('--studio-x', `${-x * 4}px`);
    stage.style.setProperty('--studio-y', `${y * 3}px`);
    avatar?.look(x, y);
  }

  function resetGaze() {
    pointer = undefined;
    stage.style.removeProperty('--studio-x');
    stage.style.removeProperty('--studio-y');
    avatar?.lookAway();
  }

  window.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse') return;
    pointer = { x: event.clientX, y: event.clientY };
    followPointer();
  }, { passive: true });
  window.addEventListener('scroll', followPointer, { passive: true });
  window.addEventListener('resize', () => {
    if (flightLayer.isConnected) finishGrab(false);
  });
  document.documentElement.addEventListener('pointerleave', resetGaze);
  window.addEventListener('blur', () => {
    finishGrab(false);
    resetGaze();
  });
  flip.hidden = false;
})();

function createAvatar(canvas, stage, T, motionPreference) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 20);
  camera.position.set(0.24, 1.03, 4.5);
  camera.lookAt(0.24, 0.27, 0);

  scene.add(new T.AmbientLight(0xe2e6ff, 0.95));
  const key = new T.DirectionalLight(0xffdcc0, 2.6);
  const fill = new T.DirectionalLight(0x9fc5ff, 1.75);
  const rim = new T.DirectionalLight(0xffb27e, 2.45);
  key.position.set(-3, 4, 4.5);
  fill.position.set(3, 1.6, 2.8);
  rim.position.set(1, 2, -3);
  scene.add(key, fill, rim);

  const shape = new T.SphereGeometry(1, 24, 16);
  const headShape = new T.SphereGeometry(1, 40, 28);
  const headVertices = headShape.attributes.position;
  for (let index = 0; index < headVertices.count; index++) {
    const height = headVertices.getY(index);
    if (height >= 0) continue;
    headVertices.setX(index, headVertices.getX(index) * (1 + height * 0.24));
    headVertices.setZ(index, headVertices.getZ(index) + height * height * 0.19);
  }
  headShape.computeVertexNormals();
  const skin = new T.MeshStandardMaterial({ color: '#9f6450', roughness: 0.61 });
  const fleece = new T.MeshStandardMaterial({ color: '#232529', roughness: 0.9 });
  const ribbing = new T.MeshStandardMaterial({ color: '#151517', roughness: 0.83 });
  const hair = new T.MeshStandardMaterial({ color: '#241a18', roughness: 0.7 });
  const curlShade = new T.MeshStandardMaterial({ color: '#342621', roughness: 0.62 });
  const white = new T.MeshStandardMaterial({ color: '#ded0c5', roughness: 0.5 });
  const iris = new T.MeshStandardMaterial({ color: '#583b2d', roughness: 0.36 });
  const pupil = new T.MeshStandardMaterial({ color: '#181113', roughness: 0.25 });
  const lips = new T.MeshStandardMaterial({ color: '#743c36', roughness: 0.72 });
  const cord = new T.MeshStandardMaterial({ color: '#676772', roughness: 0.74 });
  const earring = new T.MeshStandardMaterial({ color: '#b9a284', metalness: 0.6, roughness: 0.28 });
  const pants = new T.MeshStandardMaterial({ color: '#4b4944', roughness: 0.88 });
  const pantsSeam = new T.MeshStandardMaterial({ color: '#363530', roughness: 0.9 });
  const sneaker = new T.MeshStandardMaterial({ color: '#c4b4a0', roughness: 0.74 });
  const sneakerTrim = new T.MeshStandardMaterial({ color: '#9b8773', roughness: 0.78 });
  const sole = new T.MeshStandardMaterial({ color: '#e1d6c6', roughness: 0.85 });
  const tread = new T.MeshStandardMaterial({ color: '#2b2724', roughness: 0.93 });

  function oval(parent, material, position, scale, geometry = shape) {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(...position);
    mesh.scale.set(...scale);
    parent.add(mesh);
    return mesh;
  }

  function line(parent, material, points, thickness) {
    const curve = new T.CatmullRomCurve3(points.map((point) => new T.Vector3(...point)));
    const mesh = new T.Mesh(new T.TubeGeometry(curve, 12, thickness, 6, false), material);
    parent.add(mesh);
    return mesh;
  }

  function lathe(profile) {
    return new T.LatheGeometry(profile.map(([radius, height]) => new T.Vector2(radius, height)), 36);
  }

  const rig = new T.Group();
  scene.add(rig);
  const lowerBody = new T.Group();
  rig.add(lowerBody);
  const legs = [];
  const legShape = lathe([
    [0, -0.99], [0.105, -0.99], [0.119, -0.94], [0.132, -0.78], [0.147, -0.64],
    [0.141, -0.51], [0.163, -0.35], [0.19, -0.14], [0.195, 0.02], [0.167, 0.14], [0, 0.15]
  ]);
  const soleShape = lathe([
    [0, -0.046], [0.124, -0.046], [0.148, -0.035], [0.151, -0.01],
    [0.143, 0.015], [0.123, 0.025], [0, 0.025]
  ]);
  const shoeShape = lathe([
    [0, -0.021], [0.12, -0.02], [0.141, 0], [0.14, 0.037],
    [0.125, 0.063], [0.094, 0.088], [0.056, 0.102], [0, 0.107]
  ]);

  for (const side of [-1, 1]) {
    const leg = new T.Group();
    leg.position.set(side * 0.166, 0, -0.036);
    leg.rotation.z = side * 0.074;
    lowerBody.add(leg);
    oval(leg, pants, [0, 0, 0], [1, 1, 0.8], legShape);
    oval(leg, pantsSeam, [0, -0.953, 0], [0.121, 0.045, 0.102]);
    line(leg, pantsSeam, [[side * 0.161, -0.11, 0.067], [side * 0.141, -0.38, 0.064],
      [side * 0.128, -0.61, 0.053], [side * 0.108, -0.92, 0.034]], 0.005);
    line(leg, pantsSeam, [[side * 0.111, -0.519, 0.072], [side * 0.066, -0.541, 0.104],
      [side * 0.019, -0.548, 0.112]], 0.004);

    const shoe = new T.Group();
    shoe.position.set(side * 0.236, -1.039, 0.084);
    shoe.rotation.y = side * 0.12;
    lowerBody.add(shoe);
    leg.attach(shoe);
    legs.push({ side, leg });
    oval(shoe, tread, [0, -0.018, 0.03], [1, 0.55, 1.59], soleShape);
    oval(shoe, sole, [0, 0, 0.033], [1, 0.68, 1.6], soleShape);
    oval(shoe, sneaker, [0, 0.024, 0.034], [1, 1, 1.55], shoeShape);
    oval(shoe, sneakerTrim, [0, 0.074, -0.069], [0.112, 0.07, 0.129]);
    oval(shoe, sneakerTrim, [0, 0.099, 0.026], [0.065, 0.051, 0.115]).rotation.x = -0.35;
    for (const [height, depth] of [[0.151, 0.031], [0.146, 0.063], [0.135, 0.095]]) {
      line(shoe, sole, [[-0.051, height - 0.008, depth], [0, height, depth + 0.003], [0.051, height - 0.008, depth]], 0.005);
    }
  }

  const groundShadows = [[0.66, 0.44, 0.13], [0.51, 0.32, 0.19]].map(([width, depth, opacity]) => {
    const shadow = new T.MeshBasicMaterial({ color: '#070604', transparent: true, opacity, depthWrite: false });
    return { mesh: oval(scene, shadow, [0, -1.102, 0.13], [width, 0.009, depth]), width, depth };
  });

  const body = new T.Group();
  rig.add(body);
  const hoodieShape = lathe([
    [0, 0.03], [0.292, 0.03], [0.33, 0.071], [0.347, 0.17], [0.353, 0.32], [0.371, 0.51],
    [0.388, 0.668], [0.37, 0.752], [0.282, 0.83], [0.19, 0.883], [0, 0.893]
  ]);
  const hemShape = lathe([[0, 0.028], [0.301, 0.028], [0.326, 0.057], [0.342, 0.101], [0.337, 0.129], [0, 0.131]]);
  oval(body, fleece, [0, 0, -0.046], [1, 1, 0.735], hoodieShape);
  oval(body, ribbing, [0, 0, -0.046], [1, 1, 0.75], hemShape);
  oval(body, fleece, [0, 0.88, -0.14], [0.328, 0.214, 0.233]);
  oval(body, ribbing, [0, 0.853, 0.03], [0.215, 0.075, 0.155]);
  oval(body, skin, [0, 0.96, 0.045], [0.14, 0.19, 0.135]);
  line(body, ribbing, [[-0.28, 0.821, 0.105], [-0.153, 0.802, 0.178], [0, 0.774, 0.181], [0.153, 0.802, 0.178], [0.28, 0.821, 0.105]], 0.023);
  line(body, ribbing, [[-0.238, 0.165, 0.146], [-0.194, 0.28, 0.175], [0, 0.31, 0.217],
    [0.194, 0.28, 0.175], [0.238, 0.165, 0.146]], 0.006);
  line(body, ribbing, [[-0.22, 0.152, 0.147], [0, 0.147, 0.206], [0.22, 0.152, 0.147]], 0.005);

  const head = new T.Group();
  head.position.set(0, 0.99, 0.035);
  body.add(head);
  oval(head, skin, [0, 0.24, 0], [0.28, 0.34, 0.24], headShape);
  oval(head, skin, [0.004, 0.263, 0.229], [0.034, 0.057, 0.039]);
  oval(head, skin, [0.007, 0.225, 0.252], [0.047, 0.036, 0.047]);
  const mouth = line(head, lips, [[-0.058, 0.151, 0.23], [0.003, 0.143, 0.24], [0.06, 0.155, 0.232]], 0.0075);
  const surprise = oval(head, pupil, [0.003, 0.147, 0.241], [0.038, 0.025, 0.01]);
  surprise.visible = false;

  const eyeGroups = [-1, 1].map((side) => {
    oval(head, skin, [side * 0.276, 0.227, -0.008], [0.067, 0.085, 0.052]);
    oval(head, lips, [side * 0.3, 0.229, 0.031], [0.024, 0.044, 0.009]);
    line(head, hair, [[side * 0.052, 0.345, 0.223], [side * 0.105, 0.355, 0.218], [side * 0.153, 0.345, 0.192]], 0.009);
    line(body, cord, [[side * 0.091, 0.817, 0.156], [side * 0.109, 0.736, 0.219],
      [side * 0.117, 0.645, 0.229], [side * 0.127, 0.563 - 0.035 * side, 0.226]], 0.007);
    const eye = new T.Group();
    eye.position.set(side * 0.105, 0.294, 0.215);
    head.add(eye);
    oval(eye, white, [0, 0, 0], [0.049, 0.024, 0.021]);
    line(eye, hair, [[-0.044, 0.003, 0.007], [0, 0.022, 0.015], [0.043, 0.005, 0.006]], 0.0045);

    const gaze = new T.Group();
    eye.add(gaze);
    oval(gaze, iris, [0, 0, 0.019], [0.021, 0.022, 0.012]);
    oval(gaze, pupil, [0, 0, 0.028], [0.0115, 0.013, 0.006]);
    oval(gaze, white, [-0.005, 0.007, 0.033], [0.004, 0.004, 0.003]);
    return { eye, gaze };
  });

  const stud = new T.Mesh(new T.TorusGeometry(0.016, 0.006, 8, 16), earring);
  stud.position.set(0.306, 0.18, 0.033);
  head.add(stud);
  oval(head, hair, [-0.012, 0.459, -0.035], [0.297, 0.166, 0.246]);

  for (let curl = 0; curl < 55; curl++) {
    const angle = curl * 2.39996;
    const radius = Math.sqrt(curl / 55);
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const height = 0.44 + 0.148 * Math.sqrt(1 - radius * radius);
    const size = 0.044 + (curl % 9) * 0.004;
    const tuft = oval(head, curl % 5 === 0 ? curlShade : hair,
      [x * 0.255 - 0.009, height, z * 0.219 + 0.01], [size, size * 0.78, size * 0.9]);
    tuft.rotation.z = Math.sin(angle) * 0.63;
  }
  oval(head, hair, [-0.155, 0.432, 0.171], [0.088, 0.06, 0.068]).rotation.z = -0.24;
  oval(head, curlShade, [-0.08, 0.461, 0.198], [0.074, 0.053, 0.064]).rotation.z = 0.35;
  oval(head, hair, [0.113, 0.444, 0.177], [0.08, 0.068, 0.073]).rotation.z = -0.38;

  const shoulder = new T.Vector3(0.32, 0.72, 0);
  const elbow = new T.Vector3();
  const wrist = new T.Vector3();
  const direction = new T.Vector3();
  const cuffStart = new T.Vector3();
  const axis = new T.Vector3();
  const up = new T.Vector3(0, 1, 0);

  function positionSleeve(mesh, start, end, width, overlap) {
    axis.subVectors(end, start);
    mesh.position.copy(start).addScaledVector(axis, 0.5);
    mesh.scale.set(width, axis.length() / 2 + overlap, width);
    mesh.quaternion.setFromUnitVectors(up, axis.normalize());
  }

  const upperSleeveShape = lathe([
    [0, -1], [0.68, -1], [0.92, -0.76], [1, -0.43], [0.94, 0.27], [0.83, 0.78], [0.71, 1], [0, 1]
  ]);
  const lowerSleeveShape = lathe([
    [0, -1], [0.87, -1], [1, -0.74], [0.92, -0.33], [0.77, 0.45], [0.73, 0.91], [0.68, 1], [0, 1]
  ]);
  const cuffShape = lathe([[0, -1], [0.96, -1], [1, -0.8], [0.94, 0.86], [0.89, 1], [0, 1]]);
  const upper = oval(body, fleece, [0, 0, 0], [1, 1, 1], upperSleeveShape);
  const lower = oval(body, fleece, [0, 0, 0], [1, 1, 1], lowerSleeveShape);
  const cuff = oval(body, ribbing, [0, 0, 0], [1, 1, 1], cuffShape);
  const restingUpper = oval(body, fleece, [0, 0, 0], [1, 1, 1], upperSleeveShape);
  const restingLower = oval(body, fleece, [0, 0, 0], [1, 1, 1], lowerSleeveShape);
  const restingCuff = oval(body, ribbing, [0, 0, 0], [1, 1, 1], cuffShape);
  const restingShoulder = new T.Vector3(-0.31, 0.72, 0);
  const restingElbow = new T.Vector3();
  const restingWrist = new T.Vector3();
  const restingCuffStart = new T.Vector3();

  function poseRestingArm(sway) {
    restingElbow.set(-0.448, 0.345, 0.031);
    restingWrist.set(-0.391 + sway, -0.013, 0.11);
    restingCuffStart.copy(restingWrist).lerp(restingElbow, 0.15);
    positionSleeve(restingUpper, restingShoulder, restingElbow, 0.142, 0.06);
    positionSleeve(restingLower, restingElbow, restingCuffStart, 0.113, 0.055);
    positionSleeve(restingCuff, restingCuffStart, restingWrist, 0.079, 0.011);
    restingHand.position.copy(restingWrist);
    restingHand.quaternion.setFromUnitVectors(up, axis);
  }

  const hand = new T.Group();
  body.add(hand);
  const palmShape = lathe([
    [0, -0.037], [0.039, -0.037], [0.043, 0.008], [0.058, 0.042],
    [0.065, 0.091], [0.057, 0.118], [0.035, 0.127], [0, 0.129]
  ]);
  oval(hand, skin, [0, 0, 0], [1, 1, 0.57], palmShape);
  const fingers = [
    [-0.043, 0.101, 0.079, 0.16],
    [-0.014, 0.113, 0.096, 0.06],
    [0.015, 0.111, 0.09, -0.035],
    [0.040, 0.098, 0.071, -0.17]
  ].map(([x, y, length, spread], index) => {
    const joint = new T.Group();
    const tip = new T.Group();
    const width = index === 3 ? 0.013 : 0.0145;
    joint.position.set(x, y, -0.003);
    tip.position.y = length * 0.55;
    hand.add(joint);
    joint.add(tip);
    oval(joint, skin, [0, length * 0.24, 0], [width, length * 0.36, width]);
    oval(tip, skin, [0, length * 0.195, 0], [width * 0.9, length * 0.26, width * 0.9]);
    return { joint, tip, spread };
  });
  const thumb = new T.Group();
  thumb.position.set(-0.048, 0.043, 0.008);
  hand.add(thumb);
  oval(thumb, skin, [0, 0.018, 0], [0.022, 0.031, 0.02]);
  const thumbTip = oval(thumb, skin, [0.002, 0.045, 0.004], [0.016, 0.031, 0.016]);
  thumbTip.rotation.x = 0.24;

  function smooth(start, end, value) {
    const x = Math.max(0, Math.min(1, (value - start) / (end - start)));
    return x * x * (3 - 2 * x);
  }

  function poseArm(lift, sweep) {
    const upperAngle = (-74 + 62 * lift) * Math.PI / 180;
    const foreAngle = (-91 + 171 * lift + 9 * sweep) * Math.PI / 180;
    elbow.set(0.365 * Math.cos(upperAngle), 0.365 * Math.sin(upperAngle), 0.04 + 0.014 * lift).add(shoulder);
    direction.set(Math.cos(foreAngle), Math.sin(foreAngle), 0.17 + 0.07 * lift).normalize();
    wrist.copy(elbow).addScaledVector(direction, 0.388);
    cuffStart.copy(wrist).addScaledVector(direction, -0.068);
    positionSleeve(upper, shoulder, elbow, 0.131, 0.055);
    positionSleeve(lower, elbow, cuffStart, 0.111, 0.045);
    positionSleeve(cuff, cuffStart, wrist, 0.077, 0.011);
    hand.position.copy(wrist);
    hand.quaternion.setFromUnitVectors(up, direction);
    hand.rotateY(0.34 * (1 - lift) - 0.13 * sweep);
    hand.rotateZ(-0.25 * sweep);
    for (const [index, { joint, tip, spread }] of fingers.entries()) {
      const curl = (1 - lift) * (0.42 + index * 0.08);
      joint.rotation.set(curl + Math.max(0, sweep) * 0.075, 0, spread * (0.53 + lift * 0.47));
      tip.rotation.x = curl * 0.74;
    }
    thumb.rotation.set((1 - lift) * 0.37, 0, 0.37 + lift * 0.35);
  }

  poseArm(0, 0);
  const restingHand = hand.clone();
  restingHand.scale.x = -1;
  body.add(restingHand);

  const rubWrist = new T.Vector3();
  const rubElbow = new T.Vector3();
  const rubReach = new T.Vector3();
  const bend = new T.Vector3();
  const handTilt = hand.quaternion.clone();
  const arms = {
    [-1]: { shoulder: restingShoulder, elbow: restingElbow, wrist: restingWrist,
      upper: restingUpper, lower: restingLower, cuff: restingCuff, hand: restingHand },
    1: { shoulder, elbow, wrist, upper, lower, cuff, hand }
  };

  function positionBentArm(arm, side) {
    cuffStart.copy(arm.wrist).lerp(arm.elbow, 0.17);
    positionSleeve(arm.upper, arm.shoulder, arm.elbow, side === 1 ? 0.131 : 0.142, 0.055);
    positionSleeve(arm.lower, arm.elbow, cuffStart, 0.111, 0.045);
    positionSleeve(arm.cuff, cuffStart, arm.wrist, 0.077, 0.011);
    arm.hand.position.copy(arm.wrist);
  }

  function poseCheek(side, amount, rub) {
    const arm = arms[side];
    rubWrist.set(side * (0.23 + 0.008 * rub), 0.071 + 0.022 * rub, 0.221);
    rubWrist.applyQuaternion(head.quaternion).add(head.position);
    rubReach.subVectors(rubWrist, arm.shoulder);
    const distance = rubReach.length();
    rubReach.normalize();
    // Keep the sleeve lengths close to the idle rig while bending the elbow out.
    const upperLength = 0.365;
    const foreLength = 0.388;
    const along = (upperLength ** 2 - foreLength ** 2 + distance ** 2) / (2 * distance);
    bend.set(side, -0.24, 0.52).addScaledVector(rubReach, -bend.dot(rubReach)).normalize();
    rubElbow.copy(arm.shoulder).addScaledVector(rubReach, along);
    rubElbow.addScaledVector(bend, Math.sqrt(Math.max(0, upperLength ** 2 - along ** 2)));

    arm.elbow.lerp(rubElbow, amount);
    arm.wrist.lerp(rubWrist, amount);
    positionBentArm(arm, side);
    direction.set(-side * 0.26, 1, -0.14).applyQuaternion(head.quaternion).normalize();
    handTilt.setFromUnitVectors(up, direction);
    arm.hand.quaternion.slerp(handTilt, amount);
  }

  function positionRig(side, fall, angle, settle, tuck = 0) {
    rig.rotation.set(0, side * (0.73 * fall - 0.18 * tuck), side * angle, 'YXZ');
    // Ease the model back across the studio floor so the full pose stays in frame.
    rig.scale.setScalar(1 - fall * 0.11);
    rig.position.set((0.24 + side * 0.24) * fall - side * 0.09 * tuck,
      -1.102 + 1.102 * Math.cos(angle) + 0.34 * Math.sin(Math.abs(angle)) + 0.12 * fall - settle - 0.09 * tuck,
      -0.68 * fall);

    for (const { mesh, width, depth } of groundShadows) {
      mesh.position.x = rig.position.x - side * fall * 0.18;
      mesh.position.z = rig.position.z + 0.13;
      mesh.scale.x = width + fall * 0.61;
      mesh.scale.z = depth + fall * 0.45;
    }
  }

  function captureTumbleStart() {
    return {
      head: head.quaternion.clone(),
      body: body.quaternion.clone(),
      position: body.position.clone(),
      arms: Object.fromEntries(Object.entries(arms).map(([side, arm]) => [side, {
        elbow: arm.elbow.clone(),
        wrist: arm.wrist.clone(),
        hand: arm.hand.quaternion.clone()
      }]))
    };
  }

  function poseTumble(side, time) {
    const fall = smooth(0.16, 0.94, time) * (1 - smooth(1.98, 3.36, time));
    const lean = smooth(0, 0.24, time) * (1 - smooth(0.24, 0.64, time));
    const settle = smooth(0.82, 0.96, time) * (1 - smooth(0.96, 1.15, time));
    const tuck = smooth(1.67, 2.35, time) * (1 - smooth(2.60, 3.30, time));
    const shake = Math.sin((time - 1.02) * 19) * smooth(1.02, 1.16, time) * (1 - smooth(1.55, 1.73, time));
    positionRig(side, fall, Math.PI / 2 * fall, 0.027 * settle, tuck);

    body.position.set(-side * 0.12 * lean, -0.025 * settle, 0.07 * tuck);
    body.rotation.set(0.08 * fall + 0.32 * tuck, 0.05 * shake, side * (0.26 * lean - 0.20 * tuck));
    body.scale.y = 1;
    head.rotation.set(-0.19 * fall - 0.17 * tuck, 0.26 * shake, side * (0.22 * lean - 0.10 * fall) + 0.13 * shake);

    const carry = tumbleStart ? 1 - smooth(0, 0.26, time) : 0;
    if (carry) {
      head.quaternion.slerp(tumbleStart.head, carry);
      body.quaternion.slerp(tumbleStart.body, carry);
      body.position.lerp(tumbleStart.position, carry);
    }
    lookYaw = head.rotation.y;

    for (const { side: legSide, leg } of legs) {
      const outside = legSide !== side;
      const step = smooth(0.08, 0.38, time) * (1 - smooth(0.44, 0.87, time));
      leg.rotation.x = (outside ? -0.27 : 0.11) * step + (outside ? -0.34 : -0.51) * tuck;
      leg.rotation.z = legSide * (0.074 + (outside ? 0.19 : 0.09) * step + 0.11 * tuck);
    }

    eyeGroups.forEach(({ eye, gaze }) => {
      eye.scale.y = 1 - 0.8 * settle - 0.22 * Math.abs(shake);
      gaze.position.set(0, 0, 0);
    });
    surprise.visible = time > 0.12 && time < 0.86;
    mouth.visible = !surprise.visible;

    poseArm(0, 0);
    poseRestingArm(0);
    const reach = smooth(0.14, 0.55, time) * (1 - smooth(0.65, 1.07, time));
    const press = smooth(1.59, 2.02, time) * (1 - smooth(2.73, 3.28, time));
    for (const armSide of [-1, 1]) {
      const arm = arms[armSide];
      const nearFloor = armSide !== side;
      arm.elbow.x += armSide * (0.15 * reach + 0.06 * press);
      arm.elbow.y += (nearFloor ? 0.07 : 0.22) * reach + 0.05 * press;
      arm.wrist.x += armSide * (nearFloor ? 0.32 : 0.24) * reach;
      arm.wrist.y += (nearFloor ? 0.21 : 0.45) * reach + (nearFloor ? 0.12 : 0.29) * press;
      arm.wrist.z += 0.24 * reach + (nearFloor ? 0.42 : 0.25) * press;
      const previous = tumbleStart?.arms[armSide];
      if (previous && carry) {
        arm.elbow.lerp(previous.elbow, carry);
        arm.wrist.lerp(previous.wrist, carry);
      }
      positionBentArm(arm, armSide);
      arm.hand.quaternion.setFromUnitVectors(up, axis);
      if (previous && carry) arm.hand.quaternion.slerp(previous.hand, carry);
    }
  }

  let active = false;
  let frame;
  let lastRender;
  let waveStarted = performance.now();
  let nextWave = waveStarted + 7900;
  let gaze = null;
  let lookYaw = 0;
  let reaction;
  let tumbleStart;
  let heldSince;
  let gripX = 0;
  let gripY = 0;
  let swingX = 0;
  let swingY = 0;

  function poseHeld(now, delta, still) {
    const elapsed = (now - heldSince) / 1000;
    const lift = still ? 1 : smooth(0, 0.24, elapsed);
    const follow = 1 - Math.exp(-11 * delta);
    swingX += (gripX - swingX) * follow;
    swingY += (gripY - swingY) * follow;
    gripX *= Math.exp(-7 * delta);
    gripY *= Math.exp(-7 * delta);
    const kick = still ? 0 : Math.sin(elapsed * 13) * 0.11 * lift;

    rig.rotation.set(still ? 0 : swingY, 0, still ? 0 : swingX);
    rig.position.y = still ? 0 : 0.05 * lift;
    body.position.set(0, 0, 0);
    body.rotation.set(0, 0, 0);
    body.scale.y = 1;
    head.rotation.set(-0.13 * lift, 0, still ? 0 : -0.48 * swingX);
    eyeGroups.forEach(({ eye, gaze }) => {
      eye.scale.y = 1 + 0.23 * lift;
      gaze.position.set(0, 0, 0);
      gaze.scale.setScalar(1 - 0.15 * lift);
    });
    surprise.visible = true;
    surprise.scale.y = 0.034;
    mouth.visible = false;

    for (const { side, leg } of legs) {
      leg.rotation.x = -0.13 * lift + kick * side;
      leg.rotation.z = side * (0.074 + 0.11 * lift);
    }
    poseArm(0, 0);
    poseRestingArm(0);
    for (const side of [-1, 1]) {
      const arm = arms[side];
      arm.elbow.x += side * 0.16 * lift;
      arm.wrist.x += side * 0.33 * lift;
      arm.wrist.y += 0.20 * lift + 0.25 * kick * side;
      arm.wrist.z += 0.14 * lift;
      positionBentArm(arm, side);
      arm.hand.quaternion.setFromUnitVectors(up, axis);
    }
  }

  function draw(now) {
    const still = motionPreference.matches;
    const time = now / 1000;
    const delta = Math.min((now - (lastRender ?? now - 16)) / 1000, 0.08);
    lastRender = now;
    if (heldSince !== undefined) {
      poseHeld(now, delta, still);
      renderer.render(scene, camera);
      return;
    }
    const reactionTime = reaction ? (now - reaction.started) / 1000 : Infinity;
    if (reaction?.kind === 'tumble') {
      poseTumble(reaction.side, still ? 1.27 : reactionTime);
      renderer.render(scene, camera);
      return;
    }

    positionRig(1, 0, 0, 0);
    for (const { side, leg } of legs) {
      leg.rotation.x = 0;
      leg.rotation.z = side * 0.074;
    }
    if (reactionTime >= (reaction?.kind === 'cheek' ? 2.05 : 1.82)) reaction = undefined;
    const cheek = reaction?.kind === 'cheek';
    const wave = reaction?.kind === 'wave';
    const recoil = cheek && !still
      ? smooth(0, 0.08, reactionTime) * (1 - smooth(0.08, 0.39, reactionTime)) : 0;
    const cheekLift = cheek
      ? still ? 1 : smooth(0.2, 0.62, reactionTime) * (1 - smooth(1.47, 1.99, reactionTime))
      : 0;

    if (still) {
      lookYaw = 0;
      head.rotation.set(0, 0, 0);
      eyeGroups.forEach(({ eye, gaze }) => {
        eye.scale.y = 1;
        gaze.position.set(0, 0, 0);
      });
      body.rotation.set(0, 0, 0);
      body.position.set(0, 0, 0);
      body.scale.y = 1;
      poseArm(wave ? 1 : 0, 0);
      poseRestingArm(0);
    } else {
      if (now >= nextWave) {
        waveStarted = now;
        nextWave = now + 7900;
      }
      const elapsed = wave ? reactionTime : (now - waveStarted) / 1000;
      const lift = cheek ? 0 : smooth(0, 0.38, elapsed) * (1 - smooth(1.23, 1.82, elapsed));
      const sweep = lift * Math.sin(elapsed * Math.PI * 5.7);
      poseArm(lift, sweep);

      const aimX = gaze?.x ?? Math.sin(time * 0.85) * 0.57;
      const aimY = gaze?.y ?? Math.sin(time * 1.1) * 0.24;
      const easing = 1 - Math.exp(-8 * delta);
      const nod = lift * Math.sin(elapsed * Math.PI * 2.2) * 0.07;
      lookYaw += (aimX * 0.47 * (1 - cheekLift) - lookYaw) * easing;
      head.rotation.y = lookYaw;
      head.rotation.x += (-aimY * 0.23 + nod - head.rotation.x) * easing;
      head.rotation.z = -head.rotation.y * 0.13;
      body.rotation.y += (aimX * 0.1 - body.rotation.y) * easing;
      body.rotation.z = Math.sin(time * 1.4) * 0.017 - head.rotation.y * 0.04;
      body.position.x = Math.sin(time * 1.1) * 0.022;
      body.position.y = Math.sin(time * 2.1) * 0.008;
      body.scale.y = 1 + Math.sin(time * 1.7) * 0.006;
      poseRestingArm(Math.sin(time * 2.1) * 0.013);
      const blink = 1 - 0.93 * Math.max(0, 1 - Math.abs(time % 4.6 - 4.4) / 0.09);
      eyeGroups.forEach(({ eye, gaze }, index) => {
        const nearCheek = cheek && index === (reaction.side === 1 ? 1 : 0);
        eye.scale.y = blink * (1 - recoil * 0.81) * (1 - (nearCheek ? cheekLift * 0.52 : 0));
        gaze.position.x += (aimX * 0.009 - gaze.position.x) * easing;
        gaze.position.y += (aimY * 0.004 - gaze.position.y) * easing;
      });
    }
    if (cheek) {
      head.rotation.y -= reaction.side * recoil * 0.62;
      head.rotation.z += reaction.side * (recoil * 0.38 - cheekLift * 0.10);
      body.position.x -= reaction.side * recoil * 0.097;
      body.rotation.z += reaction.side * recoil * 0.15;
      if (cheekLift) {
        const rub = still ? 0 : Math.sin((reactionTime - 0.62) * Math.PI * 5.4);
        poseCheek(reaction.side, cheekLift, rub);
      }
    }
    surprise.visible = recoil > 0.13;
    mouth.visible = !surprise.visible;
    renderer.render(scene, camera);
  }

  function render(now) {
    frame = undefined;
    if (!active) return;
    draw(now);
    if (!motionPreference.matches) frame = requestAnimationFrame(render);
  }

  function resize() {
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    if (!width || !height) return;
    const aspect = width / height;
    const span = Math.max(3.1, 2.2 / aspect);
    camera.top = span / 2;
    camera.bottom = -camera.top;
    camera.right = camera.top * aspect;
    camera.left = -camera.right;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    if (active && frame === undefined) frame = requestAnimationFrame(render);
  }

  const stageResize = new ResizeObserver(resize);
  stageResize.observe(stage);
  resize();
  poseRestingArm(0);
  renderer.render(scene, camera);
  const touchCenter = new T.Vector3();

  return {
    setActive(value) {
      if (value && !active && !reaction) {
        waveStarted = performance.now();
        nextWave = waveStarted + 7900;
      }
      active = value;
      if (value && frame === undefined) frame = requestAnimationFrame(render);
      if (!value && frame !== undefined) {
        cancelAnimationFrame(frame);
        frame = undefined;
      }
    },
    interactionCenter() {
      touchCenter.set(0, 0.94, 0.22).project(camera);
      return { x: (touchCenter.x + 1) / 2, y: (1 - touchCenter.y) / 2 };
    },
    react(kind, side, started) {
      if (kind === 'tumble') tumbleStart = captureTumbleStart();
      reaction = { kind, side, started };
      waveStarted = started - 1820;
      nextWave = started + 7900;
      if (active && frame === undefined) frame = requestAnimationFrame(render);
    },
    clearReaction() {
      reaction = undefined;
      tumbleStart = undefined;
      if (active && frame === undefined) frame = requestAnimationFrame(render);
    },
    setHeld(value) {
      heldSince = value ? performance.now() : undefined;
      gripX = gripY = swingX = swingY = 0;
      for (const { mesh } of groundShadows) mesh.visible = !value;
      if (!value) {
        surprise.scale.y = 0.025;
        eyeGroups.forEach(({ gaze }) => gaze.scale.setScalar(1));
      }
      if (active && frame === undefined) frame = requestAnimationFrame(render);
    },
    swing(dx, dy) {
      gripX = Math.max(-0.36, Math.min(0.36, dx * 0.035));
      gripY = Math.max(-0.19, Math.min(0.19, dy * 0.015));
    },
    look(x, y) { gaze = { x, y }; },
    lookAway() { gaze = null; }
  };
}
