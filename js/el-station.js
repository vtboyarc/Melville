import * as THREE from 'three';

// The reserved strip runs north along Third Avenue. Both stairways stay
// inside it and meet the ends of the platforms, clear of the shopfronts.
export const EL_X = 30;
export const EL_RESERVE = { x0: EL_X - 4, x1: EL_X + 4, z0: -110, z1: 2 };
const offset = 2.87, stationZ = -58, length = 12.5, width = 2.05, top = 6.925;
const north = stationZ - length / 2, south = stationZ + length / 2;
const foot = -38.1, rail = .93, room = rail - .49;
const street = .085, landing = (top + street) / 2;
const flights = [
  { start: foot, end: -43.85, low: street, high: landing },
  { start: -45.85, end: south, low: landing, high: top },
];
const steps = 16;

// Interpolate between tread centres for the boots and the follow camera.
// The same x,z under the upper flight is also a perfectly good street.
export function stationHeight(z) {
  for (const { start, end, low, high } of flights) {
    if (z >= start) return low;
    if (z > end) {
      const t = (start - z) / (start - end);
      return low + (high - low) * Math.min(1, t + .5 / steps);
    }
  }
  return top;
}

// Look downhill from above the steps behind the walker. Ease down to
// street height over the next few paces so the last step never drops
// the camera straight through the stairway.
export function stationCameraFloor(position, elevation, eyeZ) {
  if (elevation) return Math.max(elevation, stationHeight(eyeZ));
  const past = position.z - foot;
  if (past < 0 || past > 5 || eyeZ >= foot) return 0;
  const across = Math.abs(Math.abs(position.x - EL_X) - offset);
  return stationHeight(eyeZ) * (1 - THREE.MathUtils.smoothstep(past, 0, 5)) *
    (1 - THREE.MathUtils.smoothstep(across, room, width));
}

function bounds(x, radius, z0, z1, y0, y1) {
  return new THREE.Box3(new THREE.Vector3(x - radius, y0, z0), new THREE.Vector3(x + radius, y1, z1));
}

function nameboard(canvas2d, text, width, height) {
  const [canvas, ctx] = canvas2d(768, Math.round(768 * height / width));
  const h = canvas.height;
  ctx.fillStyle = '#1b3936';
  ctx.fillRect(0, 0, 768, h);
  ctx.strokeStyle = '#d9b676';
  ctx.lineWidth = 5;
  ctx.strokeRect(8, 8, 752, h - 16);
  ctx.fillStyle = '#fff0c4';
  ctx.font = 'bold 82px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 384, h * .53, 702);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshLambertMaterial({ map }));
}

export function buildStation(box, canvas2d, addCollider, timber, cameraBoxes) {
  const railway = new THREE.Group(), distantStation = new THREE.Group();
  // A train can pass on either heading. Keep the camera clear of the
  // loading gauge, and below the deck when the walker is at street level.
  cameraBoxes.push(bounds(EL_X, 1.66, -109, 0, 5.26, 10));
  const floor = new THREE.MeshLambertMaterial({ map: timber, color: 0xf2ddc9 });
  const iron = 0x344b46, edge = 0x596b5b, brass = 0xc2a16a, wood = 0x765339;
  // Sample consecutive strips of the same weathered timber as the piers.
  function planks(x, y, z, run, thickness, span, index, parent) {
    const geo = new THREE.BoxGeometry(run, thickness, span);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, (uv.getX(i) + index) * run / 3.3, uv.getY(i) * span / 4);
    }
    const piece = new THREE.Mesh(geo, floor);
    piece.rotation.y = Math.PI / 2;
    piece.position.set(x, y, z);
    piece.castShadow = piece.receiveShadow = true;
    parent.add(piece);
  }
  const boards = nameboard(canvas2d, 'THIRD AVENUE', 4.9, .85);
  const gates = nameboard(canvas2d, 'ELEVATED RAILWAY', 2.16, .46);
  const platforms = [];

  for (const side of [-1, 1]) {
    const x = EL_X + side * offset, outer = x + side * rail;
    const stairs = new THREE.Group(), roof = new THREE.Group(), portal = new THREE.Group();
    railway.add(stairs, roof, portal);
    platforms.push({ x, stairs, roof, portal });
    cameraBoxes.push(bounds(x, width / 2, north, south, 6.29, top));

    // The last board is level with the deck. A lighter strip marks the
    // track edge, a guardrail closes the outside and the far end.
    planks(x, top - .175, stationZ, length, .35, width, 0, railway);
    box(.12, .075, length, 0xe1cf9f, x - side * .96, top, stationZ, railway);
    box(.18, .27, length, iron, outer, top - .47, stationZ, railway);
    for (const y of [.42, 1.09]) {
      box(.07, .07, length, iron, outer, top + y, stationZ, railway);
      box(width, .07, .07, iron, x, top + y, north, railway);
    }
    for (let i = 0; i < 10; i++) {
      box(.07, 1.12, .07, iron, outer, top + .56, north + i * length / 10, railway);
    }
    for (const dx of [0, -side * rail]) box(.07, 1.12, .07, iron, x + dx, top + .56, north, railway);

    // Cantilever brackets tie the platforms to the two open girders.
    for (const dz of [-4.6, 0, 4.6]) {
      const z = stationZ + dz;
      box(2.48, .22, .26, edge, x - side * .14, 6.39, z, railway);
      box(2.43, .18, .18, iron, EL_X + side * 2.67, 5.98, z, railway).rotation.z = side * .38;
      box(.17, 2.74, .17, iron, outer, 8.29, z, roof);
      box(2.34, .13, .15, edge, x, 9.48, z, roof).rotation.z = -side * .13;
      box(1.27, .1, .13, iron, outer - side * .46, 8.98, z, roof).rotation.z = -side * .77;
      for (const dir of [-1, 1]) {
        box(.12, .12, 1.27, edge, outer, 9.11, z + dir * .46, roof).rotation.x = -dir * .75;
      }
    }
    box(2.5, .17, 11.8, 0x566661, x, 9.7, stationZ, roof).rotation.z = -side * .13;
    box(.14, .25, 11.9, 0xbda981, outer + side * .26, 9.46, stationZ, roof);
    // Brackets and a painted cornice finish the projecting awning.
    for (const dir of [-1, 1]) {
      const end = stationZ + dir * 5.86;
      box(2.54, .16, .14, brass, x, 9.62, end, roof).rotation.z = -side * .13;
    }
    const board = boards.clone();
    board.rotation.y = side * Math.PI / 2;
    board.position.set(outer + side * .34, 9, stationZ);
    roof.add(board);

    // Two flights of timber treads on iron stringers, with the intermediate
    // landing above the cross street. Its supports stand beyond the kerb.
    for (const { start, end, low, high } of flights) {
      const run = start - end, rise = high - low, depth = run / steps;
      for (let i = 0; i < steps; i++) {
        const y = low + (i + 1) * rise / steps, z = start - i * depth;
        planks(x, y - rise / steps / 2, z - depth / 2, depth, rise / steps, 1.8, i, stairs);
        box(1.8, .025, .035, brass, x, y - .013, z + .016, stairs);
      }
      for (const dx of [-rail, rail]) {
        const beam = (w, h, offset, color) => {
          const part = box(w, h, Math.hypot(rise, run), color,
            x + dx, (high + low) / 2 + offset, (start + end) / 2, stairs);
          part.rotation.x = Math.atan2(rise, run);
        };
        beam(.15, .28, .01, iron);
        beam(.18, .055, .15, edge);
        beam(.05, .05, .5, edge);
        beam(.095, .095, 1.18, wood);
        for (let i = 0; i <= steps; i++) {
          const w = i % 4 ? .035 : .085;
          box(w, 1.1, w, iron, x + dx, low + i * rise / steps + .62, start - i * depth, stairs);
        }
      }
    }
    const a = flights[0].end, b = flights[1].start;
    planks(x, landing - .115, (a + b) / 2, a - b, .23, width, 0, stairs);
    for (const dx of [-rail, rail]) {
      const px = x + dx;
      box(.1, .095, a - b, wood, px, landing + 1.18, (a + b) / 2, stairs);
      box(.06, .05, a - b, edge, px, landing + .5, (a + b) / 2, stairs);
      box(.16, .3, a - b, iron, px, landing - .15, (a + b) / 2, stairs);
      box(.18, landing, .18, iron, px, landing / 2, b, stairs);
      box(.12, .12, 1.12, edge, px, landing - .49, b + .46, stairs).rotation.x = -.56;
      box(.32, .32, .33, 0x948b79, px, .19, b, stairs);
      addCollider(px, b, .32, .33, .36);

      // Cast-iron portal, brass collars and a painted entrance board.
      box(.15, 3.45, .15, iron, px, 1.79, foot, portal);
      box(.23, .45, .23, edge, px, .29, foot, portal);
      for (const y of [.52, 2.75, 3.49]) box(.21, .065, .21, brass, px, y, foot, portal);
      box(.09, .61, .09, edge, px - Math.sign(dx) * .21, 2.73, foot, portal).rotation.z = Math.sign(dx) * .76;
      box(.13, .13, .13, iron, px, 3.59, foot, portal).rotation.y = Math.PI / 4;
      addCollider(px, foot, .23, .23, .37);
    }
    box(2.21, .52, .18, iron, x, 3.16, foot, portal);
    const gate = gates.clone();
    gate.position.set(x, 3.16, foot + .095);
    portal.add(gate);

    // Only the lower run lacks headroom. Leave the entire street at z=-44
    // open below the landing, including for the other pedestrians.
    const stop = flights[0].end + 1;
    addCollider(x, (stop + foot) / 2, width, foot - stop - .7, .35);

    // At chart scale one mesh carries both stair and platform silhouettes.
    box(width, .35, length, wood, x, top - .175, stationZ, distantStation);
    box(2.5, .2, 11.8, 0x566661, x, 9.7, stationZ, distantStation).rotation.z = -side * .13;
    for (const dz of [-4.6, 0, 4.6]) box(.17, 2.74, .17, iron, outer, 8.29, stationZ + dz, distantStation);
    box(width, .23, a - b, wood, x, landing - .115, (a + b) / 2, distantStation);
    for (const { start, end, low, high } of flights) {
      const run = start - end, rise = high - low;
      box(width, .26, Math.hypot(run, rise), wood, x, (low + high) / 2,
        (start + end) / 2, distantStation).rotation.x = Math.atan2(rise, run);
    }
    for (const dx of [-rail, rail]) {
      box(.18, landing, .18, iron, x + dx, landing / 2, b, distantStation);
      box(.15, 3.45, .15, iron, x + dx, 1.79, foot, distantStation);
    }
    box(2.21, .52, .18, iron, x, 3.16, foot, distantStation);
  }
  return { railway, distantStation, platforms };
}

// Enter only across the first riser, never from under a flight. On the
// stairs and platform, slide along the rails and return by the same route.
export function stationStep(platforms, current, position, nx, nz) {
  if (!current && position.z >= foot && nz < foot) {
    current = platforms.find(p => Math.abs(nx - p.x) <= room);
  }
  if (!current || nz >= foot) return null;
  position.x = THREE.MathUtils.clamp(nx, current.x - room, current.x + room);
  position.z = Math.max(north + .5, nz);
  return current;
}

// Cut away whole foreground pieces only when they block the walker. Keep
// the steps beneath him visible, including when he turns to descend.
export function railView(scene, railway, distantStation, platforms, supports, columnZ) {
  const source = supports.children[0];
  const columns = new THREE.InstancedMesh(source.geometry, source.material, columnZ.length);
  columns.castShadow = columns.receiveShadow = true;
  columns.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  columns.boundingSphere = new THREE.Sphere(new THREE.Vector3(EL_X, 3, -55), 56);
  scene.add(columns);
  const posts = columnZ.map(z => ({
    transform: new THREE.Matrix4().makeTranslation(0, 0, z),
    box: bounds(EL_X, .65, z - .65, z + .65, 0, 5.5),
  }));
  for (const p of platforms) {
    p.cover = bounds(p.x, 1.56, north, south, 8.38, 10.36);
    p.entry = bounds(p.x, 1.4, foot - .14, foot + .14, 0, 4);
    p.run = [];
    for (let z = south; z < foot; z += .5) {
      const y = stationHeight(z);
      p.run.push(bounds(p.x, 1.33, z, Math.min(foot, z + .5), y - .7, y + .96));
    }
    for (const dx of [-rail, rail]) {
      const z = flights[1].start;
      p.run.push(bounds(p.x + dx, .42, z - .42, z + .42, 0, landing));
    }
  }
  const ray = new THREE.Ray(), hit = new THREE.Vector3();
  let distance;
  const blocks = box => ray.intersectBox(box, hit) && ray.origin.distanceToSquared(hit) < distance;
  let restored = false;
  return (eye, position, active, overview) => {
    const range = Math.hypot(eye.x - EL_X, eye.y - 5, eye.z - (north + foot) / 2);
    distantStation.visible = range > (railway.visible ? 45 : 41);
    railway.visible = !distantStation.visible;
    // Outside the longest camera orbit there is no work to do.
    if (Math.abs(position.x - EL_X) > 21 || position.z > 17) overview = true;
    if (overview && restored) return;
    restored = overview;
    ray.origin.copy(position);
    ray.origin.y += 1.48;
    distance = ray.origin.distanceToSquared(eye);
    ray.direction.subVectors(eye, ray.origin).normalize();
    columns.count = 0;
    for (const post of posts) {
      if (overview || !blocks(post.box)) columns.setMatrixAt(columns.count++, post.transform);
    }
    columns.instanceMatrix.needsUpdate = true;
    for (const p of platforms) {
      p.roof.visible = overview || !blocks(p.cover);
      p.stairs.visible = overview || active === p || !p.run.some(blocks);
      p.portal.visible = overview || (p.stairs.visible && !blocks(p.entry));
    }
  };
}
