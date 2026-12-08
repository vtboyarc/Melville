import * as THREE from 'three';

// Each finish is painted once and shared by the entire fleet. The hull
// gets its livery from vertex colours, leaving the grain free to repeat.
export function makeShipMaterials(canvas2d) {
  function texture(canvas, repeat = false) {
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    if (repeat) map.wrapS = THREE.RepeatWrapping;
    return map;
  }

  const [deck, d] = canvas2d(256, 512);
  for (let i = 0; i < 16; i++) {
    const x = i * 16;
    d.fillStyle = ['#b29c79', '#c2aa82', '#bba281', '#ab9270', '#c6b08d'][i % 5];
    d.fillRect(x, 0, 16, 512);
    d.fillStyle = '#635444';
    d.fillRect(x, 0, 1.3, 512);
    for (let y = (i % 4) * 27 - 104; y < 512; y += 104) {
      d.fillRect(x, y, 16, 1.3);
      for (const dx of [3, 12]) {
        d.fillRect(x + dx, y - 3, 1.4, 1.4);
        d.fillRect(x + dx, y + 3, 1.4, 1.4);
      }
    }
    d.fillStyle = 'rgba(83,63,43,0.2)';
    for (let k = 0; k < 34; k++) d.fillRect(x + 2 + Math.random() * 12, Math.random() * 512, 0.7, 4 + Math.random() * 40);
  }

  const [planks, p] = canvas2d(256, 128);
  p.fillStyle = '#f2ece3';
  p.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 7; i++) {
    const y = i * 19;
    p.fillStyle = '#afa89b';
    p.fillRect(0, y, 256, 1.2);
    p.fillRect((i * 61) % 256, y, 1, 19);
    p.fillStyle = '#fffaf1';
    p.fillRect(0, y + 1.2, 256, 1);
  }

  const [cloth, c] = canvas2d(256, 256);
  c.fillStyle = '#eee2be';
  c.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 8; i++) {
    const x = i * 32;
    c.fillStyle = i % 3 === 0 ? 'rgba(141,112,75,.12)' : 'rgba(255,250,224,.16)';
    c.fillRect(x, 0, 32, 256);
    c.fillStyle = '#a79978';
    c.fillRect(x, 0, 1.3, 256);
    c.fillStyle = '#ffefd2';
    c.fillRect(x + 1.4, 0, 1.4, 256);
  }
  c.strokeStyle = '#b6a486';
  c.lineWidth = 4;
  c.strokeRect(2, 2, 252, 252);
  for (const y of [85, 115]) {
    c.fillStyle = 'rgba(130,110,78,.3)';
    c.fillRect(0, y, 256, 2);
    for (let x = 12; x < 256; x += 22) {
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + 2, y + 3, x - 2, y + 9);
      c.lineWidth = 1.3;
      c.strokeStyle = '#827454';
      c.stroke();
    }
  }

  return {
    deck: new THREE.MeshStandardMaterial({ map: texture(deck), roughness: 0.83, envMapIntensity: 0.32 }),
    hull: new THREE.MeshStandardMaterial({ map: texture(planks, true), vertexColors: true, roughness: 0.57, envMapIntensity: 0.4 }),
    sail: new THREE.MeshLambertMaterial({ map: texture(cloth), side: THREE.DoubleSide }),
  };
}
