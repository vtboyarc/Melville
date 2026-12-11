// Repeated pieces from the parks and promenades. The scene's static mesh
// pass batches their geometry. The leaf clusters all share one cutout map.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function turned(profile, segments, color) {
  const points = profile.map(([r, y]) => new THREE.Vector2(r, y));
  const geometry = new THREE.LatheGeometry(points, segments);
  return new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color }));
}

function makeLeafSpray() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  let seed = 76;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  // Work up from the shaded underside into the younger leaves in the light.
  // Draw overlapping sprays, leaving little windows of sky at their tips.
  const sprigs = [];
  for (let i = 0; i < 102; i++) {
    const angle = random() * Math.PI * 2;
    const radius = Math.sqrt(random());
    sprigs.push({ x: 128 + 99 * radius * Math.cos(angle), y: 133 + 88 * radius * Math.sin(angle) });
  }
  sprigs.sort((a, b) => b.y - a.y);
  for (const { x, y } of sprigs) {
    const length = 12 + random() * 14;
    const angle = Math.atan2(y - 175, x - 128) + (random() - 0.5) * 0.65;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.strokeStyle = '#596245';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-length, 0);
    ctx.quadraticCurveTo(0, 1, length, 0);
    ctx.stroke();
    for (let n = 0; n < 9; n++) {
      const side = n % 2 ? 1 : -1;
      const light = Math.round(31 + (230 - y) * 0.1 + random() * 10);
      ctx.fillStyle = `hsl(${70 + Math.round(random() * 20)} 26% ${light}%)`;
      const u = -length * 0.85 + n * length / 5;
      const tip = side * (5 + random() * 8);
      ctx.beginPath();
      ctx.moveTo(u, 0);
      ctx.quadraticCurveTo(u + 2, tip, u + 13, tip);
      ctx.quadraticCurveTo(u + 9, 0, u, 0);
      ctx.fill();
    }
    ctx.restore();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshLambertMaterial({
    map, alphaTest: 0.35, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide,
  });
}

let leaves;
const sprayGeometry = new THREE.PlaneGeometry(2.0, 1.65);
const wood = new THREE.MeshLambertMaterial({ color: 0x645346 });
function bough(from, to, foot, tip) {
  const dir = new THREE.Vector3().subVectors(to, from);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(tip, foot, dir.length(), 6), wood);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.position.addVectors(from, to).multiplyScalar(0.5);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function parkTree(x, z, scale) {
  leaves ??= makeLeafSpray();
  const tree = new THREE.Group();
  const turn = x * 1.93 + z * 0.74;
  const fork = new THREE.Vector3(0.09 * Math.sin(turn), 1.45, 0.1 * Math.cos(turn));
  tree.add(bough(new THREE.Vector3(), fork, 0.20, 0.13));
  for (let i = 0; i < 7; i++) {
    const a = turn + i * 2.4;
    const reach = i === 6 ? 0.14 : 0.65 + 0.24 * Math.sin(i + turn);
    const tip = new THREE.Vector3(Math.cos(a) * reach, 2.28 + i * 0.16, Math.sin(a) * reach);
    const elbow = tip.clone().multiplyScalar(0.63).setY(1.76 + i * 0.09);
    tree.add(bough(fork, elbow, 0.10, 0.071), bough(elbow, tip, 0.074, 0.022));
    // Two upright sprays and a tilted fan read as a volume both down in
    // the street and from the chart, with no camera-facing billboard.
    for (let j = 0; j < 3; j++) {
      const spray = new THREE.Mesh(sprayGeometry, leaves);
      spray.rotation.order = 'YXZ';
      spray.rotation.set(j === 2 ? -1.0 : (j - 0.5) * 0.38, a + j * 1.1, 0.12 * Math.sin(a));
      spray.position.copy(tip);
      spray.position.y += 0.30;
      spray.castShadow = true;
      tree.add(spray);
    }
  }
  tree.position.set(x, 0, z);
  tree.scale.setScalar(scale);
  return tree;
}

const iron = 0x30403c;
const post = turned([[0.20, 0], [0.20, 0.10], [0.16, 0.13], [0.14, 0.48],
  [0.16, 0.52], [0.16, 0.60], [0.105, 0.64], [0.064, 2.57],
  [0.12, 2.60], [0.12, 2.67], [0.08, 2.70], [0.19, 2.80]], 8, iron);
const cap = turned([[0.25, 3.20], [0.28, 3.24], [0.21, 3.29], [0.08, 3.43],
  [0.045, 3.44], [0.053, 3.49], [0, 3.56]], 4, iron);
const panes = turned([[0.16, 2.78], [0.238, 3.21]], 4, 0xf1e3bd);
panes.material.emissive.setHex(0xffbd63);
panes.material.emissiveIntensity = 0.08;
const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.018, 0.45, 5), post.material);

// Three batches cover every lamp on the island. At distance the shaft
// replaces the full ironwork. Both levels keep their illuminated panes.
export function streetLighting(scene, sites) {
  const parts = [post.geometry, cap.geometry];
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2;
    rail.position.set(Math.sin(a) * 0.20, 3.0, Math.cos(a) * 0.20);
    rail.rotation.set(0.18 * Math.cos(a), 0, -0.18 * Math.sin(a));
    rail.updateMatrix();
    parts.push(rail.geometry.clone().applyMatrix4(rail.matrix));
  }
  const batch = (geometry, material) => {
    const mesh = new THREE.InstancedMesh(geometry, material, sites.length);
    mesh.frustumCulled = false; // membership changes with the camera
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(mesh);
    return mesh;
  };
  const near = batch(mergeGeometries(parts), post.material);
  near.castShadow = true;
  const far = batch(new THREE.CylinderGeometry(.08, .12, 3.37, 4).translate(0, 1.685, 0), post.material);
  const glass = batch(panes.geometry, panes.material);
  const transforms = sites.map(([x, z]) => new THREE.Matrix4().makeRotationY(Math.PI / 4).setPosition(x, 0, z));

  return (eye, focus, chart) => {
    const dx = focus.x - eye.x, dz = focus.z - eye.z;
    const lengthSq = Math.max(.001, dx * dx + dz * dz);
    near.count = far.count = glass.count = 0;
    for (let i = 0; i < sites.length; i++) {
      const x = sites[i][0] - eye.x, z = sites[i][1] - eye.z;
      const d2 = x * x + z * z;
      if (!chart) {
        if (d2 > 120 * 120) continue;
        // When a lantern crosses the chase camera, keep the walker in
        // sight without forcing a camera jump around a slender post.
        const t = (x * dx + z * dz) / lengthSq;
        if (eye.y < 4.5 && d2 < 1.5 * 1.5) continue;
        if (t > 0 && t < 1 && eye.y + (focus.y - eye.y) * t < 3.75 &&
            (x - t * dx) ** 2 + (z - t * dz) ** 2 < .34 ** 2) continue;
      }
      const frame = !chart && d2 < 34 * 34 ? near : far;
      frame.setMatrixAt(frame.count++, transforms[i]);
      glass.setMatrixAt(glass.count++, transforms[i]);
    }
    near.instanceMatrix.needsUpdate = far.instanceMatrix.needsUpdate = glass.instanceMatrix.needsUpdate = true;
  };
}

export function lightGasLamps(warmth) {
  panes.material.emissiveIntensity = 0.08 + warmth * 0.95;
}
