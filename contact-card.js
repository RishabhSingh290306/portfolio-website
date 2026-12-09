(() => {
  const card = document.querySelector('.contact-card');
  const rotation = card.querySelector('.contact-card-rotation');
  const front = card.querySelector('.contact-card-front');
  const back = card.querySelector('.contact-card-back');
  const flip = card.querySelector('.contact-card-flip');
  const returnButton = card.querySelector('.contact-card-return');
  const stage = card.querySelector('.avatar-stage');
  const canvas = stage.querySelector('canvas');
  const fallback = stage.querySelector('.avatar-fallback');
  const stillUrl = fallback.src;
  const status = card.querySelector('.avatar-status');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const viewerUrl = new URL('assets/three-avatar.min.js', document.currentScript.src);
  let flipped = false;
  let inView = true;
  let loadingViewer;
  let avatar;
  let fallbackWaves = 0;

  function updateActivity() {
    avatar?.setActive(flipped && !back.inert && inView && !document.hidden);
  }

  if ('IntersectionObserver' in window) {
    const activityObserver = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      updateActivity();
    });
    activityObserver.observe(card);
  }

  document.addEventListener('visibilitychange', updateActivity);
  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches) fallback.src = stillUrl;
    updateActivity();
  });

  function waveFallback() {
    if (reducedMotion.matches) return;
    const url = new URL('contact-wave.webp', stillUrl);
    url.searchParams.set('wave', ++fallbackWaves);
    fallback.src = url.href;
  }

  function loadViewer() {
    loadingViewer ??= new Promise((resolve, reject) => {
      const library = document.createElement('script');
      library.src = viewerUrl.href;
      library.onload = resolve;
      library.onerror = reject;
      document.head.append(library);
    }).then(() => {
      avatar = createAvatar(canvas, stage, PortfolioThree, reducedMotion);
      canvas.hidden = false;
      fallback.hidden = true;
      updateActivity();
    }).catch(() => {
      if (flipped) waveFallback();
    });
    return loadingViewer;
  }

  function setFlipped(next) {
    flipped = next;
    front.inert = true;
    back.inert = true;
    front.setAttribute('aria-hidden', 'true');
    back.setAttribute('aria-hidden', 'true');
    card.classList.toggle('is-flipped', next);
    if (next) {
      loadViewer();
    } else {
      fallback.src = stillUrl;
    }
    updateActivity();

    const finishFlip = () => {
      front.inert = next;
      back.inert = !next;
      (next ? back : front).removeAttribute('aria-hidden');
      updateActivity();
      (next ? stage : flip).focus({ preventScroll: true });
    };
    const transition = rotation.getAnimations().find((animation) => animation.transitionProperty === 'transform');
    if (transition) transition.finished.then(finishFlip, finishFlip);
    else finishFlip();
  }

  flip.addEventListener('click', () => setFlipped(true));
  returnButton.addEventListener('click', () => setFlipped(false));
  stage.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse') return;
    const bounds = stage.getBoundingClientRect();
    avatar?.look(2 * (event.clientX - bounds.left) / bounds.width - 1,
      1 - 2 * (event.clientY - bounds.top) / bounds.height);
  });
  stage.addEventListener('pointerleave', () => avatar?.lookAway());
  stage.addEventListener('click', () => {
    if (avatar) avatar.wave();
    else waveFallback();
    status.textContent = '';
    requestAnimationFrame(() => {
      status.textContent = reducedMotion.matches ? 'Avatar greeted.' : 'Avatar waving.';
    });
  });
  flip.hidden = false;
})();

function createAvatar(canvas, stage, T, motionPreference) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 20);
  camera.position.set(0.17, 1.35, 4.5);
  camera.lookAt(0.17, 0.89, 0);

  scene.add(new T.AmbientLight(0xffebde, 1.35));
  const key = new T.DirectionalLight(0xffdfc2, 2.55);
  const fill = new T.DirectionalLight(0xc5d6ff, 0.75);
  const rim = new T.DirectionalLight(0xffb27e, 2.35);
  key.position.set(-3, 4, 4);
  fill.position.set(3, 1, 3);
  rim.position.set(1, 2, -3);
  scene.add(key, fill, rim);

  const shape = new T.SphereGeometry(1, 24, 16);
  const skin = new T.MeshStandardMaterial({ color: '#a7694b', roughness: 0.56 });
  const fleece = new T.MeshStandardMaterial({ color: '#222227', roughness: 0.88 });
  const ribbing = new T.MeshStandardMaterial({ color: '#151517', roughness: 0.83 });
  const hair = new T.MeshStandardMaterial({ color: '#241a18', roughness: 0.7 });
  const white = new T.MeshStandardMaterial({ color: '#e6d6cb', roughness: 0.4 });
  const iris = new T.MeshStandardMaterial({ color: '#31221d', roughness: 0.35 });
  const lips = new T.MeshStandardMaterial({ color: '#6c372b', roughness: 0.72 });
  const cord = new T.MeshStandardMaterial({ color: '#727076', roughness: 0.74 });
  const earring = new T.MeshStandardMaterial({ color: '#b9a284', metalness: 0.6, roughness: 0.28 });

  function oval(parent, material, position, scale) {
    const mesh = new T.Mesh(shape, material);
    mesh.position.set(...position);
    mesh.scale.set(...scale);
    parent.add(mesh);
    return mesh;
  }

  function line(parent, material, points, thickness) {
    const curve = new T.CatmullRomCurve3(points.map((point) => new T.Vector3(...point)));
    const mesh = new T.Mesh(new T.TubeGeometry(curve, 12, thickness, 6, false), material);
    parent.add(mesh);
  }

  const body = new T.Group();
  scene.add(body);
  oval(body, fleece, [0, 0.38, -0.04], [0.45, 0.61, 0.3]);
  oval(body, fleece, [0, 0.88, -0.12], [0.34, 0.23, 0.24]);
  oval(body, ribbing, [0, 0.86, 0.065], [0.28, 0.11, 0.21]);
  oval(body, skin, [0, 0.96, 0.045], [0.14, 0.19, 0.135]);

  const head = new T.Group();
  head.position.set(0, 0.99, 0.035);
  body.add(head);
  oval(head, skin, [0, 0.24, 0], [0.28, 0.34, 0.24]);
  oval(head, skin, [0, 0.115, 0.075], [0.207, 0.179, 0.17]);
  oval(head, skin, [0.011, 0.237, 0.26], [0.048, 0.064, 0.059]);
  line(head, lips, [[-0.066, 0.151, 0.236], [0.005, 0.138, 0.249], [0.065, 0.153, 0.236]], 0.011);

  const eyeGroups = [-1, 1].map((side) => {
    oval(head, skin, [side * 0.276, 0.227, -0.008], [0.067, 0.085, 0.052]);
    line(head, hair, [[side * 0.052, 0.355, 0.212], [side * 0.105, 0.366, 0.226], [side * 0.153, 0.352, 0.199]], 0.013);
    line(body, cord, [[side * 0.091, 0.84, 0.26], [side * 0.123, 0.72, 0.265], [side * 0.138, 0.61, 0.253]], 0.009);
    const eye = new T.Group();
    eye.position.set(side * 0.104, 0.296, 0.217);
    head.add(eye);
    oval(eye, white, [0, 0, 0], [0.055, 0.033, 0.024]);
    oval(eye, iris, [0.004, 0, 0.022], [0.026, 0.028, 0.014]);
    return eye;
  });

  const stud = new T.Mesh(new T.TorusGeometry(0.016, 0.006, 8, 16), earring);
  stud.position.set(0.306, 0.18, 0.033);
  head.add(stud);
  oval(head, hair, [-0.012, 0.459, -0.035], [0.297, 0.166, 0.246]);

  for (let curl = 0; curl < 44; curl++) {
    const angle = curl * 2.39996;
    const radius = Math.sqrt(curl / 44);
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const height = 0.44 + 0.148 * Math.sqrt(1 - radius * radius);
    const size = 0.05 + (curl % 9) * 0.004;
    oval(head, hair, [x * 0.254 - 0.009, height, z * 0.211 + 0.01], [size, size * 0.79, size * 0.9]);
  }
  oval(head, hair, [-0.15, 0.438, 0.187], [0.109, 0.076, 0.071]);
  oval(head, hair, [0.126, 0.431, 0.173], [0.091, 0.073, 0.078]);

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

  const upper = oval(body, fleece, [0, 0, 0], [1, 1, 1]);
  const lower = oval(body, fleece, [0, 0, 0], [1, 1, 1]);
  const cuff = oval(body, ribbing, [0, 0, 0], [1, 1, 1]);
  const restingUpper = oval(body, fleece, [0, 0, 0], [1, 1, 1]);
  const restingLower = oval(body, fleece, [0, 0, 0], [1, 1, 1]);
  positionSleeve(restingUpper, new T.Vector3(-0.31, 0.72, 0), new T.Vector3(-0.47, 0.32, 0.03), 0.142, 0.06);
  positionSleeve(restingLower, new T.Vector3(-0.47, 0.32, 0.03), new T.Vector3(-0.4, 0.08, 0.13), 0.112, 0.055);

  const hand = new T.Group();
  body.add(hand);
  oval(hand, skin, [0, 0.081, 0], [0.065, 0.084, 0.031]);
  for (const [x, y, length, angle] of [
    [-0.048, 0.157, 0.055, 0.12], [-0.017, 0.18, 0.063, 0.04],
    [0.017, 0.177, 0.06, -0.06], [0.05, 0.155, 0.052, -0.17]
  ]) {
    oval(hand, skin, [x, y, 0], [0.018, length, 0.02]).rotation.z = angle;
  }
  oval(hand, skin, [-0.064, 0.093, 0.006], [0.024, 0.049, 0.024]).rotation.z = 0.58;

  function smooth(start, end, value) {
    const x = Math.max(0, Math.min(1, (value - start) / (end - start)));
    return x * x * (3 - 2 * x);
  }

  function poseArm(lift, sweep) {
    const upperAngle = (-62 + 50 * lift) * Math.PI / 180;
    const foreAngle = (-73 + 151 * lift + 14 * sweep) * Math.PI / 180;
    elbow.set(0.36 * Math.cos(upperAngle), 0.36 * Math.sin(upperAngle), 0.044).add(shoulder);
    direction.set(Math.cos(foreAngle), Math.sin(foreAngle), 0.22).normalize();
    wrist.copy(elbow).addScaledVector(direction, 0.42);
    cuffStart.copy(wrist).addScaledVector(direction, -0.072);
    positionSleeve(upper, shoulder, elbow, 0.131, 0.055);
    positionSleeve(lower, elbow, cuffStart, 0.111, 0.045);
    positionSleeve(cuff, cuffStart, wrist, 0.079, 0.019);
    hand.position.copy(wrist);
    hand.rotation.z = foreAngle - Math.PI / 2 - sweep * 0.29;
  }

  let active = false;
  let frame;
  let lastRender;
  let waveStarted = performance.now();
  let nextWave = waveStarted + 7900;
  let gaze = null;
  let raised = false;

  function draw(now) {
    const still = motionPreference.matches;
    const time = now / 1000;
    const delta = Math.min((now - (lastRender ?? now - 16)) / 1000, 0.08);
    lastRender = now;

    if (still) {
      head.rotation.set(0, 0, 0);
      eyeGroups.forEach((eye) => { eye.scale.y = 1; });
      body.position.y = 0;
      poseArm(raised ? 1 : 0, 0);
    } else {
      if (now >= nextWave) {
        waveStarted = now;
        nextWave = now + 7900;
      }
      const elapsed = (now - waveStarted) / 1000;
      const lift = smooth(0, 0.38, elapsed) * (1 - smooth(1.23, 1.82, elapsed));
      const sweep = lift * Math.sin(elapsed * Math.PI * 5.7);
      poseArm(lift, sweep);

      const aimX = gaze?.x ?? Math.sin(time * 0.85) * 0.57;
      const aimY = gaze?.y ?? Math.sin(time * 1.1) * 0.24;
      const easing = 1 - Math.exp(-8 * delta);
      head.rotation.y += (aimX * 0.49 - head.rotation.y) * easing;
      head.rotation.x += (-aimY * 0.24 - head.rotation.x) * easing;
      head.rotation.z = -aimX * 0.06;
      body.position.y = Math.sin(time * 2.1) * 0.008;
      const blink = 1 - 0.93 * Math.max(0, 1 - Math.abs(time % 4.6 - 4.4) / 0.09);
      eyeGroups.forEach((eye) => { eye.scale.y = blink; });
    }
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
    const span = Math.max(1.95, 1.98 / aspect);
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
  poseArm(0, 0);
  renderer.render(scene, camera);

  return {
    setActive(value) {
      if (value && !active) {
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
    look(x, y) { gaze = { x, y }; },
    lookAway() { gaze = null; },
    wave() {
      waveStarted = performance.now();
      nextWave = waveStarted + 7900;
      raised = !raised;
      if (active && frame === undefined) frame = requestAnimationFrame(render);
    }
  };
}
