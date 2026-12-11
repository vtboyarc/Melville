// Tileable close-range surfaces. Highlights, pits and veins are drawn into
// the stone once at load so the street grid still uses one paving mesh.
import * as THREE from 'three';

function stoneCanvas() {
  const canvas = document.createElement('canvas');
  canvas.height = canvas.width = 256;
  return canvas.getContext('2d');
}

function finishStone(ctx, grit) {
  const { width, height } = ctx.canvas;
  const image = ctx.getImageData(0, 0, width, height);
  let seed = 1891;
  for (let i = 0; i < image.data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const grain = ((seed >>> 24) / 255 - 0.5) * grit;
    for (let c = 0; c < 3; c++) image.data[i + c] += grain;
  }
  ctx.putImageData(image, 0, 0);
  const tex = new THREE.CanvasTexture(ctx.canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

export function graniteSetts() {
  const ctx = stoneCanvas();
  ctx.fillStyle = '#766f61';
  ctx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 16; row++) {
    // Each course has an irregular run of stones. The last joint is
    // shared with the first so the pattern continues across mesh seams.
    const offset = (row % 2) * 16 + Math.random() * 4;
    const phase = Math.random() * 6;
    const joint = col => Math.sin(phase + (col & 7) * Math.PI / 4) * 5;
    for (let col = 0; col < 8; col++) {
      const shade = 0.88 + Math.random() * 0.21;
      const warm = Math.random() * 14 - 6;
      const x = col * 32 + offset + joint(col);
      const y = row * 16;
      const w = 32 + joint(col + 1) - joint(col);
      const stone = [174 + warm, 169, 152 - warm].map(v => Math.round(v * shade));
      for (const wrap of [-256, 0, 256]) {
        if (x + wrap > 256 || x + w + wrap < 0) continue;
        ctx.save();
        ctx.translate(x + wrap, y);
        ctx.fillStyle = `rgb(${stone.join(',')})`;
        ctx.beginPath();
        ctx.moveTo(3.7, 0.9);
        ctx.lineTo(w - 3.6, 1.4);
        ctx.lineTo(w - 0.5, 3.9);
        ctx.lineTo(w - 1.8, 13.4);
        ctx.lineTo(w - 4.7, 15.2);
        ctx.lineTo(3.1, 14.8);
        ctx.lineTo(0.9, 11.5);
        ctx.lineTo(1.0, 3.6);
        ctx.closePath();
        ctx.fill();
        ctx.clip();
        const crown = ctx.createLinearGradient(0, 0, 1.6, 16);
        crown.addColorStop(0, 'rgba(255,250,222,0.36)');
        crown.addColorStop(0.22, 'rgba(255,250,232,0.11)');
        crown.addColorStop(0.66, 'rgba(65,58,47,0.02)');
        crown.addColorStop(1, 'rgba(52,49,43,0.42)');
        ctx.fillStyle = crown;
        ctx.fillRect(0, 0, w, 16);
        ctx.restore();
      }
    }
  }
  return finishStone(ctx, 24);
}

export function bluestoneFlags() {
  const ctx = stoneCanvas();
  ctx.fillStyle = '#757a74';
  ctx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 3; row++) {
    const h = 256 / 3;
    for (let col = -1; col < 2; col++) {
      const n = row * 2 + ((col + 2) % 2);
      const x = col * 128 + (row % 2) * 64, y = row * h;
      const tone = Math.round(6 * Math.sin(n * 7.8));
      ctx.fillStyle = `rgb(${152 + tone},${157 + tone},${152 + tone})`;
      ctx.fillRect(x + 1.1, y + 1.3, 126.4, h - 2.1);
      ctx.fillStyle = 'rgba(234,232,205,.24)';
      ctx.fillRect(x + 2, y + 2, 123, 1.4);
      // A few cleft planes run through each flag. Keep them below the
      // contrast of the joints so the sidewalk stays quiet at a distance.
      ctx.strokeStyle = 'rgba(80,88,86,.13)';
      for (let vein = 0; vein < 3; vein++) {
        const v = 10 + vein * 19, u = 15 + n * 3;
        ctx.beginPath();
        ctx.moveTo(x + u, y + v);
        ctx.lineTo(x + u + 23, y + v - 2);
        ctx.lineTo(x + u + 38, y + v - 5);
        ctx.stroke();
      }
    }
  }
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = 'rgba(227,224,200,.15)';
    ctx.fillRect(Math.random() * 250, Math.random() * 250, 4.5, 1.1);
  }
  return finishStone(ctx, 15);
}

// The local photographs load independently of startup. Keep a usable tile
// even if a file can't be fetched, and reuse the texture for bump mapping.
export function surfaceTile(name, fallback) {
  let tile = fallback;
  if (typeof fallback === 'string') {
    const patch = document.createElement('canvas');
    patch.width = patch.height = 1;
    const ctx = patch.getContext('2d');
    ctx.fillStyle = fallback;
    ctx.fillRect(0, 0, 1, 1);
    tile = new THREE.CanvasTexture(patch);
  }
  tile.wrapS = tile.wrapT = THREE.RepeatWrapping;
  tile.colorSpace = THREE.SRGBColorSpace;
  tile.anisotropy = 4;
  const img = new Image();
  img.onload = () => {
    // The placeholder may already have immutable GPU storage of another size.
    tile.dispose();
    tile.image = img;
    tile.needsUpdate = true;
  };
  img.src = new URL(`../assets/materials/${name}.webp`, import.meta.url).href;
  return tile;
}

// Bake soft contact shading once from the unpadded footprints. One texel
// covers an eighth of a pace, with north at the top. The same map works
// across strips of paving, lawns, the piers and the unpaved ground.
export function shadeGround(materials, rectangles, circles, walker) {
  const atlas = document.createElement('canvas');
  atlas.width = 1024;
  atlas.height = 2048;
  const ctx = atlas.getContext('2d');
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, atlas.width, atlas.height);
  ctx.translate(atlas.width / 2, atlas.height / 2);
  ctx.scale(8, 8);
  ctx.fillStyle = '#403a31';
  for (const [blur, opacity] of [[15, 0.53], [4, 0.86]]) {
    ctx.shadowBlur = blur;
    ctx.shadowColor = `rgba(25,20,15,${opacity})`;
    for (const { x0, x1, z0, z1, pad } of rectangles) {
      ctx.fillRect(x0 + pad, z0 + pad, x1 - x0 - 2 * pad, z1 - z0 - 2 * pad);
    }
    for (const { x, z, r } of circles) {
      ctx.beginPath();
      ctx.arc(x, z, r - 0.35, 0, 2 * Math.PI);
      ctx.fill();
    }
  }
  const shade = new THREE.CanvasTexture(atlas);
  shade.flipY = false;
  for (const mat of materials) {
    mat.onBeforeCompile = shader => {
      shader.uniforms.shade = { value: shade };
      shader.uniforms.walker = { value: walker };
      shader.vertexShader = 'varying vec2 groundXZ;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', `#include <begin_vertex>
        groundXZ = (modelMatrix * vec4(position, 1.)).xz;`);
      shader.fragmentShader = `
        varying vec2 groundXZ;
        uniform sampler2D shade;
        uniform vec3 walker;
      ` + shader.fragmentShader.replace('#include <opaque_fragment>', `
        vec2 delta = (groundXZ - walker.xz) * vec2(1.55, 1.9);
        float contact = max(0., 1. - dot(delta, delta)) * (1. - smoothstep(.2, .9, walker.y));
        float light = texture2D(shade, .5 + groundXZ / vec2(128., 256.)).r;
        outgoingLight *= light * (1. - .62 * contact * contact);
        #include <opaque_fragment>`);
    };
  }
}

// Project the flat lawns, walks and streets into a small height field once.
// Sampling it under the boots avoids a raycast against every kerb per frame.
export function walkingSurface(scene, surfaces) {
  const canvas = document.createElement('canvas');
  const scale = 4;
  canvas.width = 128 * scale;
  canvas.height = 256 * scale;
  const ctx = canvas.getContext('2d');
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.scale(scale, scale);
  ctx.globalCompositeOperation = 'lighten';
  const p = new THREE.Vector3();
  scene.updateMatrixWorld();
  scene.traverse(mesh => {
    if (!mesh.isMesh || !surfaces.includes(mesh.material)) return;
    const { index, attributes: { position } } = mesh.geometry;
    const count = index ? index.count : position.count;
    for (let i = 0; i < count; i += 3) {
      ctx.beginPath();
      for (let j = i; j < i + 3; j++) {
        p.fromBufferAttribute(position, index ? index.getX(j) : j).applyMatrix4(mesh.matrixWorld);
        ctx.lineTo(p.x, p.z);
      }
      ctx.fillStyle = `rgb(${Math.round(p.y * 2000)},0,0)`;
      ctx.fill();
    }
  });
  const { width, height } = canvas;
  const { data } = ctx.getImageData(0, 0, width, height);
  return (x, z) => {
    const i = Math.floor(x * scale + width / 2), j = Math.floor(z * scale + height / 2);
    return data[4 * (i + j * width)] / 2000;
  };
}

// Clip a horizontal PlaneGeometry to the convex shoreline before batching.
// Interpolate the tile coordinates as well, so the last stones in a row
// end at the seawall without stretching or hanging over the water.
export function pave(strips, plane, coast) {
  const { position, uv } = plane.attributes;
  let corners = [0, 2, 3, 1].map(i => [position.getX(i), position.getZ(i), uv.getX(i), uv.getY(i)]);
  let clipped = false;
  for (let i = 0; i < coast.length; i++) {
    const [x, z] = coast[i], [bx, bz] = coast[(i + 1) % coast.length];
    const dx = bx - x, dz = bz - z;
    const inset = 0.08 * Math.hypot(dx, dz);
    const distance = p => dx * (p[1] - z) - dz * (p[0] - x) - inset;
    if (corners.every(p => distance(p) >= 0)) continue;
    const inside = [];
    let prev = corners[corners.length - 1];
    for (const p of corners) {
      const a = distance(prev), b = distance(p);
      if ((a < 0) !== (b < 0)) {
        inside.push(prev.map((value, j) => value + (p[j] - value) * a / (a - b)));
      }
      if (b >= 0) inside.push(p);
      prev = p;
    }
    if (inside.length < 3) return;
    corners = inside;
    clipped = true;
  }
  if (clipped) {
    const y = position.getY(0), indices = [];
    for (let j = 2; j < corners.length; j++) indices.push(0, j - 1, j);
    plane.setIndex(indices);
    plane.setAttribute('position', new THREE.Float32BufferAttribute(corners.flatMap(([x, z]) => [x, y, z]), 3));
    plane.setAttribute('normal', new THREE.Float32BufferAttribute(corners.flatMap(() => [0, 1, 0]), 3));
    plane.setAttribute('uv', new THREE.Float32BufferAttribute(corners.flatMap(p => p.slice(2)), 2));
  }
  strips.push(plane);
}
