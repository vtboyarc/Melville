// Industrial waterfront seen across the rivers. Repeat a single masonry
// bay and tint the vertices so all the stores share a material.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function warehouseBrick() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#a39a8d';
  ctx.fillRect(0, 0, 128, 160);
  for (let y = 0; y < 160; y += 5) {
    for (let x = -(y % 10); x < 128; x += 12) {
      const tone = 173 + 22 * Math.sin(x * 7.3 + y * 11.1);
      ctx.fillStyle = `rgb(${tone},${tone - 11},${tone - 18})`;
      ctx.fillRect(x, y, 11.5, 4.3);
    }
  }
  // Brick pilaster, projecting lintel and recessed industrial sash.
  ctx.fillStyle = '#48393277';
  ctx.fillRect(109, 0, 8, 160);
  ctx.fillRect(30, 31, 69, 106);
  ctx.fillStyle = '#e2ddd3';
  ctx.fillRect(27, 23, 74, 10);
  ctx.fillRect(29, 128, 70, 7);
  ctx.fillStyle = '#2e2c2c';
  ctx.fillRect(34, 33, 60, 95);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 5; j++) {
    ctx.fillStyle = ['#798993', '#667582', '#4e606a', '#414b50', '#393e3e'][j];
    ctx.fillRect(39 + 18 * i, 39 + 17 * j, 15, 14);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return new THREE.MeshLambertMaterial({ map, vertexColors: true });
}

// The streets behind the waterfront are map detail, drawn on the land
// itself. Leave the offshore names clear of rooftops in the chart view.
function drawBlocks(slab, face) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#d2c7ad';
  ctx.fillRect(0, 0, 512, 1024);
  if (face < 0) { ctx.translate(512, 0); ctx.scale(-1, 1); }
  ctx.translate(512, 512);
  ctx.rotate(face * 0.065);
  for (let x = -600; x < 50; x += 58) for (let y = -580; y < 570; y += 32) {
    const green = (x + 600 + y + 580) % 47 === 0;
    ctx.fillStyle = green ? '#9caa87' : '#b3a590';
    ctx.fillRect(x, y, 51, 26);
    if (green) continue;
    ctx.fillStyle = '#c6b89e';
    ctx.fillRect(x + 1, y + 1, 49, 24);
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = (x + y + i) % 3 ? '#b7a996' : '#a79886';
      ctx.fillRect(x + i * 10 + 2, y + 2, 8, 8);
      ctx.fillRect(x + i * 10 + 2, y + 16, 8, 8);
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  slab.material.map = map;
  slab.material.color.set(0xffffff);
}

export function buildWharves(scene, banks, box, cylBetween) {
  const brick = warehouseBrick();
  const tints = [0xe9ae91, 0xd7c6aa, 0xad8779, 0xc49b7c, 0xafa8a0];
  const blocks = [];
  for (const { shore, slab, face, count } of banks) {
    drawBlocks(slab, face);
    const quay = face > 0 ? shore.x1 : shore.x0;
    const length = shore.z1 - shore.z0;
    const walls = [];
    function store(inland, z, depth, width, floors, tint) {
      const x = quay - face * inland, height = floors * 2.45;
      // Leave the Brooklyn anchorage and its approach open to the bluff.
      if (face < 0 && inland < 22 && Math.abs(z - 57) < 5 + width / 2) return;
      const geo = new THREE.BoxGeometry(depth, height, width);
      const { uv, normal } = geo.attributes;
      const colors = [];
      const shade = new THREE.Color(tint);
      for (let i = 0; i < uv.count; i++) {
        const span = normal.getX(i) ? width : depth;
        uv.setXY(i, uv.getX(i) * Math.round(span / 2), uv.getY(i) * floors);
        colors.push(shade.r, shade.g, shade.b);
      }
      geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geo.translate(x, height / 2 + 0.1, z);
      walls.push(geo);
      blocks.push({ x, z, w: depth, d: width, h: height });
      const beam = (w, h, d, color, dx, y, dz = 0) =>
        box(w, h, d, color, x + dx, y, z + dz, scene, false);
      beam(depth + 0.35, 0.3, width + 0.35, 0x494745, 0, height + 0.16);
      if (inland < 8) {
        // A loading door under a timber lintel and a raised hoist.
        beam(0.15, 2.3, 1.95, 0x493b31, face * depth / 2, 1.23);
        beam(0.55, 0.2, 2.26, 0x736555, face * depth / 2, 2.47);
        beam(1.9, 0.16, 0.16, 0x423d36, face * (depth / 2 + 0.6), height - 0.3);
      }
      if (floors > 2) {
        const stack = 2.5 + (Math.abs(z) % 4);
        beam(0.82, stack, 0.82, 0x825749, -1, height + stack / 2, width * 0.33);
        beam(1, 0.3, 1, 0x544844, -1, height + stack, width * 0.33);
      }
    }
    for (let i = 0; i < count; i++) {
      const z = shore.z0 + 6 + i * (length - 12) / (count - 1);
      store(4.7, z, 6, i % 3 ? 8 : 6, i % 4 ? 2 : 3, tints[i % 5]);
      if (i % 3 === 1 && !(face < 0 && Math.abs(z - 57) < 12)) {
        const foot = new THREE.Vector3(quay, 0, z - 4.6);
        const mast = foot.clone().setY(7), boom = foot.clone().setY(4.5);
        boom.x += face * 3.2;
        cylBetween(foot, mast, 0.12, 0x604937);
        cylBetween(foot.clone().setY(1.5), boom, 0.11, 0x604937);
        cylBetween(mast, boom, 0.038, 0x3f3933);
        cylBetween(boom, boom.clone().setY(2.3), 0.028, 0x3f3933);
      }
    }
    for (let i = 0; i < count; i++) {
      const z = shore.z0 + (i + 0.5) * length / count;
      store(14, z, 8, 10, 2 + (i * 7 % 4), tints[(i + 2) % 5]);
      store(25, z, 9, 9, 3 + (i * 3 % 5), tints[(i + 1) % 5]);
    }
    scene.add(new THREE.Mesh(mergeGeometries(walls), brick));
    box(0.4, 1.75, length, 0x61554b, quay, -0.73, shore.z0 + length / 2, scene, false);
    for (let z = shore.z0 + 1; z < shore.z1; z += 3) {
      box(0.42, 2, 0.42, 0x423d34, quay + face * 0.29, -0.58, z, scene, false);
    }
  }
  return blocks;
}
