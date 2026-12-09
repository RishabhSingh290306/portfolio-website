(() => {
  const card = document.querySelector('.contact-card');
  const rotation = card.querySelector('.contact-card-rotation');
  const front = card.querySelector('.contact-card-front');
  const back = card.querySelector('.contact-card-back');
  const flip = card.querySelector('.contact-card-flip');
  const returnButton = card.querySelector('.contact-card-return');
  const chatToggle = card.querySelector('.avatar-chat-toggle');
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
  let pointer;
  let speaking = false;
  const chat = initAvatarChat(document.querySelector('.avatar-chat'), chatToggle, {
    onReply(wave) {
      avatar?.react();
      if (wave) {
        if (avatar) avatar.wave();
        else waveFallback();
      }
    },
    onVoice(active) {
      speaking = active;
      avatar?.speak(active);
    }
  });

  function updateActivity() {
    avatar?.setActive(flipped && !back.inert && inView && !document.hidden);
    followPointer();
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
      avatar.speak(speaking);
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
      chat.close();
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
  function followPointer() {
    if (!pointer || !flipped || back.inert || !inView || document.hidden || reducedMotion.matches) return;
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
  document.documentElement.addEventListener('pointerleave', resetGaze);
  window.addEventListener('blur', resetGaze);
  stage.addEventListener('click', () => {
    if (avatar) avatar.wave();
    else waveFallback();
    status.textContent = '';
    requestAnimationFrame(() => {
      status.textContent = reducedMotion.matches ? 'The avatar says hello.' : 'The avatar waves back.';
    });
  });
  flip.hidden = false;
})();

function createAvatar(canvas, stage, T, motionPreference) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 20);
  camera.position.set(0.29, 1.36, 4.5);
  camera.lookAt(0.29, 0.92, 0);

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

  const body = new T.Group();
  scene.add(body);
  oval(body, fleece, [0, 0.25, -0.05], [0.455, 0.72, 0.3]);
  oval(body, fleece, [0, 0.88, -0.14], [0.328, 0.214, 0.233]);
  oval(body, ribbing, [0, 0.853, 0.03], [0.215, 0.075, 0.155]);
  oval(body, skin, [0, 0.96, 0.045], [0.14, 0.19, 0.135]);
  line(body, ribbing, [[-0.28, 0.821, 0.105], [-0.153, 0.802, 0.178], [0, 0.774, 0.181], [0.153, 0.802, 0.178], [0.28, 0.821, 0.105]], 0.023);
  line(body, ribbing, [[-0.24, 0.26, 0.208], [-0.188, 0.35, 0.226], [0, 0.365, 0.247], [0.188, 0.35, 0.226], [0.24, 0.26, 0.208]], 0.008);

  const head = new T.Group();
  head.position.set(0, 0.99, 0.035);
  body.add(head);
  oval(head, skin, [0, 0.24, 0], [0.28, 0.34, 0.24], headShape);
  oval(head, skin, [0.004, 0.263, 0.229], [0.034, 0.057, 0.039]);
  oval(head, skin, [0.007, 0.225, 0.252], [0.047, 0.036, 0.047]);
  const smile = line(head, lips, [[-0.058, 0.151, 0.23], [0.003, 0.143, 0.24], [0.06, 0.155, 0.232]], 0.0075);
  const mouth = oval(head, lips, [0.003, 0.149, 0.239], [0.044, 0.014, 0.009]);
  mouth.visible = false;

  const eyeGroups = [-1, 1].map((side) => {
    oval(head, skin, [side * 0.276, 0.227, -0.008], [0.067, 0.085, 0.052]);
    oval(head, lips, [side * 0.3, 0.229, 0.031], [0.024, 0.044, 0.009]);
    line(head, hair, [[side * 0.052, 0.345, 0.223], [side * 0.105, 0.355, 0.218], [side * 0.153, 0.345, 0.192]], 0.009);
    line(body, cord, [[side * 0.091, 0.84, 0.26], [side * 0.123, 0.72, 0.265], [side * 0.138, 0.61, 0.253]], 0.009);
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

  const upper = oval(body, fleece, [0, 0, 0], [1, 1, 1]);
  const lower = oval(body, fleece, [0, 0, 0], [1, 1, 1]);
  const cuff = oval(body, ribbing, [0, 0, 0], [1, 1, 1]);
  const restingUpper = oval(body, fleece, [0, 0, 0], [1, 1, 1]);
  const restingLower = oval(body, fleece, [0, 0, 0], [1, 1, 1]);
  const restingHand = oval(body, skin, [0, 0, 0], [0.054, 0.075, 0.048]);
  const restingShoulder = new T.Vector3(-0.31, 0.72, 0);
  const restingElbow = new T.Vector3();
  const restingWrist = new T.Vector3();

  function poseRestingArm(gesture, sway) {
    restingElbow.set(-0.47 - 0.045 * gesture, 0.32 + 0.03 * gesture, 0.03);
    restingWrist.set(-0.4 - 0.24 * gesture + sway, 0.08 + 0.33 * gesture, 0.13 + 0.07 * gesture);
    positionSleeve(restingUpper, restingShoulder, restingElbow, 0.142, 0.06);
    positionSleeve(restingLower, restingElbow, restingWrist, 0.112, 0.055);
    restingHand.position.copy(restingWrist).addScaledVector(axis, 0.052);
    restingHand.quaternion.setFromUnitVectors(up, axis);
  }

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
  let responseStarted = -10000;
  let talking = false;

  function draw(now) {
    const still = motionPreference.matches;
    const time = now / 1000;
    const delta = Math.min((now - (lastRender ?? now - 16)) / 1000, 0.08);
    lastRender = now;

    if (still) {
      head.rotation.set(0, 0, 0);
      eyeGroups.forEach(({ eye, gaze }) => {
        eye.scale.y = 1;
        gaze.position.set(0, 0, 0);
      });
      body.rotation.set(0, 0, 0);
      body.position.set(0, 0, 0);
      body.scale.y = 1;
      smile.visible = true;
      mouth.visible = false;
      poseArm(raised ? 1 : 0, 0);
      poseRestingArm(0, 0);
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
      const reactionTime = (now - responseStarted) / 1000;
      const reaction = smooth(0, 0.18, reactionTime) * (1 - smooth(0.5, 1.25, reactionTime));
      const nod = lift * Math.sin(elapsed * Math.PI * 2.2) * 0.07
        + reaction * Math.sin(reactionTime * Math.PI * 4) * 0.19;
      head.rotation.y += (aimX * 0.47 - head.rotation.y) * easing;
      head.rotation.x += (-aimY * 0.23 + nod - head.rotation.x) * easing;
      head.rotation.z = -head.rotation.y * 0.13;
      body.rotation.y += (aimX * 0.1 - body.rotation.y) * easing;
      body.rotation.z = Math.sin(time * 1.4) * 0.017 - head.rotation.y * 0.04;
      body.position.x = Math.sin(time * 1.1) * 0.022;
      body.position.y = Math.sin(time * 2.1) * 0.008;
      body.scale.y = 1 + Math.sin(time * 1.7) * 0.006;
      poseRestingArm(Math.max(reaction, talking ? 0.3 + 0.14 * Math.sin(time * 5) : 0), Math.sin(time * 2.1) * 0.013);
      smile.visible = !talking;
      mouth.visible = talking;
      mouth.scale.y = 0.008 + 0.017 * Math.abs(Math.sin(time * 14 + Math.sin(time * 5)));
      const blink = 1 - 0.93 * Math.max(0, 1 - Math.abs(time % 4.6 - 4.4) / 0.09);
      eyeGroups.forEach(({ eye, gaze }) => {
        eye.scale.y = blink;
        gaze.position.x += (aimX * 0.009 - gaze.position.x) * easing;
        gaze.position.y += (aimY * 0.004 - gaze.position.y) * easing;
      });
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
    const span = Math.max(2.07, 2.17 / aspect);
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
  poseRestingArm(0, 0);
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
    react() { responseStarted = performance.now(); },
    speak(value) { talking = value; },
    wave() {
      waveStarted = performance.now();
      nextWave = waveStarted + 7900;
      raised = !raised;
      if (active && frame === undefined) frame = requestAnimationFrame(render);
    }
  };
}
