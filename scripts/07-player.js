// PLAYER CONTROLLER
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

const keys = {};
let pointerLocked = false;
let pitchObj = new THREE.Object3D();
let yawObj   = new THREE.Object3D();

yawObj.add(pitchObj);
pitchObj.add(camera);
yawObj.position.set(0, PLAYER_HEIGHT, 8);
scene.add(yawObj);
camera.position.set(0, 0, 0);

// ─────────────────────────────────────────────────────
// PLAYER MOVEMENT + COLLISION
// ─────────────────────────────────────────────────────

const moveDir = new THREE.Vector3();
const clock   = new THREE.Clock();
const PLAYER_COLLISION_RADIUS = 0.32;
const playerCollisionBox = new THREE.Box3();

function clampPlayerToRoom(pos) {
  pos.x = Math.max(-ROOM_W/2 + 0.5, Math.min(ROOM_W/2 - 0.5, pos.x));
  pos.z = Math.max(-ROOM_D/2 + 0.5, Math.min(ROOM_D/2 - 0.5, pos.z));
  return pos;
}

function isFlatFloorDecor(group, box) {
  return group?.userData?.propKind === 'rug' || box.max.y < 0.16;
}

function collidesWithObjectGroup(group, pos, skipFlatFloorDecor = false) {
  if (!group) return false;

  playerCollisionBox.setFromObject(group);
  if (playerCollisionBox.isEmpty()) return false;
  if (skipFlatFloorDecor && isFlatFloorDecor(group, playerCollisionBox)) return false;
  if (playerCollisionBox.min.y > PLAYER_HEIGHT || playerCollisionBox.max.y < 0.2) return false;

  return (
    pos.x > playerCollisionBox.min.x - PLAYER_COLLISION_RADIUS &&
    pos.x < playerCollisionBox.max.x + PLAYER_COLLISION_RADIUS &&
    pos.z > playerCollisionBox.min.z - PLAYER_COLLISION_RADIUS &&
    pos.z < playerCollisionBox.max.z + PLAYER_COLLISION_RADIUS
  );
}

function collidesWithWorldObjects(pos) {
  if (typeof propInstances !== 'undefined' && Array.isArray(propInstances)) {
    for (const { group } of propInstances) {
      if (collidesWithObjectGroup(group, pos, true)) return true;
    }
  }

  if (typeof deskGroup !== 'undefined' && collidesWithObjectGroup(deskGroup, pos)) {
    return true;
  }

  if (typeof shelfGroups !== 'undefined' && Array.isArray(shelfGroups)) {
    for (const shelf of shelfGroups) {
      if (collidesWithObjectGroup(shelf?.group, pos)) return true;
    }
  }

  if (typeof cassetteShelfGroups !== 'undefined' && Array.isArray(cassetteShelfGroups)) {
    for (const shelf of cassetteShelfGroups) {
      if (collidesWithObjectGroup(shelf?.group, pos)) return true;
    }
  }

  return false;
}

function movePlayerWithWorldCollision(delta) {
  const nextX = yawObj.position.clone();
  nextX.x += delta.x;
  clampPlayerToRoom(nextX);
  if (!collidesWithWorldObjects(nextX)) yawObj.position.x = nextX.x;

  const nextZ = yawObj.position.clone();
  nextZ.z += delta.z;
  clampPlayerToRoom(nextZ);
  if (!collidesWithWorldObjects(nextZ)) yawObj.position.z = nextZ.z;

  yawObj.position.y = PLAYER_HEIGHT;
}

function updateMovement(dt) {
  if (bookOpen) {
    if (window.AudioFX) window.AudioFX.setMoving(false, 0);
    return;
  }
  moveDir.set(0, 0, 0);
  if (keys['KeyW']) moveDir.z -= 1;
  if (keys['KeyS']) moveDir.z += 1;
  if (keys['KeyA']) moveDir.x -= 1;
  if (keys['KeyD']) moveDir.x += 1;
  if (window.AudioFX) window.AudioFX.setMoving(moveDir.length() > 0 && pointerLocked && !EDIT_MODE, 1);

  if (EDIT_MODE) {
    if (moveDir.length() > 0) {
      moveDir.normalize().applyEuler(new THREE.Euler(0, yawObj.rotation.y, 0));
      const next = yawObj.position.clone().addScaledVector(moveDir, PLAYER_SPEED * dt);
      clampPlayerToRoom(next);
      yawObj.position.x = next.x;
      yawObj.position.z = next.z;
    }
    if (keys['Space']) yawObj.position.y += PLAYER_SPEED * dt;
    if (keys['ShiftLeft'] || keys['ShiftRight']) yawObj.position.y -= PLAYER_SPEED * dt;
    yawObj.position.y = Math.max(0.35, Math.min(ROOM_H - 0.2, yawObj.position.y));
    return;
  }

  if (moveDir.length() === 0) return;
  moveDir.normalize().applyEuler(new THREE.Euler(0, yawObj.rotation.y, 0));
  movePlayerWithWorldCollision(moveDir.multiplyScalar(PLAYER_SPEED * dt));
}

function setupControls() {
  document.addEventListener('keydown', e => { keys[e.code] = true; });
  document.addEventListener('keyup',   e => { keys[e.code] = false; });

  document.addEventListener('mousemove', e => {
    if (!pointerLocked) return;
    yawObj.rotation.y  -= e.movementX * 0.002;
    pitchObj.rotation.x = Math.max(-Math.PI/2.2, Math.min(Math.PI/2.2, pitchObj.rotation.x - e.movementY * 0.002));
  });

  document.addEventListener('pointerlockchange', () => {
    pointerLocked = document.pointerLockElement === renderer.domElement;
  });

  renderer.domElement.addEventListener('click', () => {
    if (EDIT_MODE) return;
    if (!pointerLocked) renderer.domElement.requestPointerLock();
    else handleClick();
  });

  document.addEventListener('keydown', e => {
    if (e.code === 'KeyE')         handleInteractE();
    if (e.code === 'KeyQ')         returnHeldAny();
    if (e.code === 'Escape' && bookOpen) closeBook();
    if (e.code === 'ArrowRight' && bookOpen) flipPage(1);
    if (e.code === 'ArrowLeft'  && bookOpen) flipPage(-1);
    if (e.code === 'KeyD' && bookOpen) { flipPage(1);  e.stopPropagation(); }
    if (e.code === 'KeyA' && bookOpen) { flipPage(-1); e.stopPropagation(); }
  });

  readmeBackdrop.addEventListener('click', () => { if (bookOpen) closeBook(); });
}

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// INTERACTION SYSTEM
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

const raycaster   = new THREE.Raycaster();
const screenCenter = new THREE.Vector2(0, 0);
let heldBook      = null;
let lookedAtBook  = null;
let heldCassette = null;
let lookedAtCassette = null;

function getBookMeshes() {
  return books.filter(b => !b.isHeld).map(b => b.mesh);
}

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
