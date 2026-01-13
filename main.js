const gameDiv = document.getElementById('game');

let scene, camera, renderer, controls;
let world = new Map(); // key -> mesh
let mode = 'build'; // 'build' or 'play'
let playerVelocity = new THREE.Vector3();
let canJump = false;

const blockSize = 1;

init();

function init() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x87ceeb);

  camera = new THREE.PerspectiveCamera(75, 800 / 600, 0.1, 1000);
  camera.position.set(0, 5, 10);

  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(800, 600);
  gameDiv.appendChild(renderer.domElement);

  // Lights
  const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 0.6);
  hemi.position.set(0, 200, 0);
  scene.add(hemi);
  const dir = new THREE.DirectionalLight(0xffffff, 0.8);
  dir.position.set(-100, 200, 100);
  scene.add(dir);

  // Controls
  controls = new THREE.PointerLockControls(camera, document.body);
  scene.add(controls.getObject());

  // Ground
  addBlock(0, 0, 0, 0x8B4513, 20, 1, 20);

  // Event listeners
  document.getElementById('build').addEventListener('click', () => setMode('build'));
  document.getElementById('play').addEventListener('click', () => setMode('play'));
  document.getElementById('clear').addEventListener('click', () => clearWorld());
  document.getElementById('save').addEventListener('click', saveWorld);
  document.getElementById('load').addEventListener('click', loadWorld);

  renderer.domElement.addEventListener('mousedown', onMouseDown);

  const move = { forward: false, backward: false, left: false, right: false };
  const onKeyDown = (e) => {
    switch (e.code) {
      case 'KeyW': move.forward = true; break;
      case 'KeyA': move.left = true; break;
      case 'KeyS': move.backward = true; break;
      case 'KeyD': move.right = true; break;
      case 'Space': if (canJump) { playerVelocity.y += 10; canJump = false; } break;
    }
  };
  const onKeyUp = (e) => {
    switch (e.code) {
      case 'KeyW': move.forward = false; break;
      case 'KeyA': move.left = false; break;
      case 'KeyS': move.backward = false; break;
      case 'KeyD': move.right = false; break;
    }
  };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  // Animation loop
  const clock = new THREE.Clock();
  function animate() {
    requestAnimationFrame(animate);
    const delta = Math.min(clock.getDelta(), 0.1);

    if (mode === 'play') {
      // Movement
      const speed = 8;
      playerVelocity.x -= playerVelocity.x * 10.0 * delta;
      playerVelocity.z -= playerVelocity.z * 10.0 * delta;
      playerVelocity.y -= 20 * delta; // gravity

      const dir = new THREE.Vector3();
      if (move.forward) dir.z -= 1;
      if (move.backward) dir.z += 1;
      if (move.left) dir.x -= 1;
      if (move.right) dir.x += 1;
      dir.normalize();

      const yaw = controls.getObject().rotation.y;
      const moveVec = new THREE.Vector3();
      moveVec.copy(dir).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw).multiplyScalar(speed * delta);

      controls.getObject().position.add(new THREE.Vector3(moveVec.x, 0, moveVec.z));
      controls.getObject().position.y += playerVelocity.y * delta;

      // Ground check
      const downRay = new THREE.Raycaster();
      downRay.set(controls.getObject().position, new THREE.Vector3(0, -1, 0));
      const objs = Array.from(world.values());
      const hits = downRay.intersectObjects(objs);
      if (hits.length > 0) {
        const h = hits[0];
        const distance = h.distance - 0.5;
        if (distance < 0.1) {
          controls.getObject().position.y = Math.round(controls.getObject().position.y - distance);
          playerVelocity.y = 0;
          canJump = true;
        }
      }
    }

    renderer.render(scene, camera);
  }
  animate();
}

function setMode(newMode) {
  mode = newMode;
  if (mode === 'play') {
    controls.lock();
  } else {
    controls.unlock();
  }
}

function onMouseDown(event) {
  if (mode !== 'build') return;
  event.preventDefault();

  const mouse = new THREE.Vector2();
  const rect = renderer.domElement.getBoundingClientRect();
  mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(mouse, camera);
  const objs = Array.from(world.values());
  const intersects = raycaster.intersectObjects(objs);

  if (intersects.length > 0) {
    const inter = intersects[0];
    if (event.button === 0) { // left - place
      const normal = inter.face.normal.clone();
      const pos = inter.point.clone().addScaledVector(normal, 0.5 * blockSize);
      const bx = Math.round(pos.x);
      const by = Math.round(pos.y);
      const bz = Math.round(pos.z);
      addBlock(bx, by, bz, 0x228B22);
    } else if (event.button === 2) { // right - delete
      const m = inter.object;
      const key = m.userData.key;
      removeBlock(key);
    }
  }
}

function addBlock(x, y, z, color, sx = 1, sy = 1, sz = 1) {
  const key = `${x},${y},${z}`;
  if (world.has(key)) return;
  const geom = new THREE.BoxGeometry(sx, sy, sz);
  const mat = new THREE.MeshStandardMaterial({ color });
  const m = new THREE.Mesh(geom, mat);
  m.position.set(x, y, z);
  m.userData.key = key;
  scene.add(m);
  world.set(key, m);
}

function removeBlock(key) {
  const m = world.get(key);
  if (!m) return;
  scene.remove(m);
  if (m.geometry) m.geometry.dispose();
  if (m.material) m.material.dispose();
  world.delete(key);
}

function clearWorld() {
  world.forEach(m => {
    scene.remove(m);
    if (m.geometry) m.geometry.dispose();
    if (m.material) m.material.dispose();
  });
  world.clear();
  // Re-add ground
  addBlock(0, 0, 0, 0x8B4513, 20, 1, 20);
  controls.getObject().position.set(0, 5, 10);
  playerVelocity.set(0, 0, 0);
  canJump = false;
}

function saveWorld() {
  const worldData = Array.from(world.keys()).filter(key => key !== '0,0,0'); // exclude ground
  localStorage.setItem('robloxWorld', JSON.stringify(worldData));
  alert('World saved!');
}

function loadWorld() {
  const data = localStorage.getItem('robloxWorld');
  if (data) {
    clearWorld();
    const keys = JSON.parse(data);
    keys.forEach(key => {
      const [x, y, z] = key.split(',').map(Number);
      addBlock(x, y, z, 0x228B22);
    });
    alert('World loaded!');
  } else {
    alert('No saved world found.');
  }
}