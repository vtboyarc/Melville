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
