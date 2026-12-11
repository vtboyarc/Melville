import * as THREE from 'three';

// The delivery horses and the bronze in Union Square share a silhouette.
// A few tapered lower legs and overlapping volumes leave the knees, hocks,
// muzzle and mane readable at walking distance.
export function draftHorse(bronze = false) {
  const g = new THREE.Group();
  const coat = new THREE.MeshLambertMaterial({ color: bronze ? 0x404a41 : 0x74452e });
  const dark = new THREE.MeshLambertMaterial({ color: bronze ? 0x353d38 : 0x302821 });
  const round = new THREE.SphereGeometry(1, 8, 5);
  function part(mat, x, y, z, w, h, d, tilt = 0, shape = round) {
    const m = new THREE.Mesh(shape, mat);
    m.position.set(x, y, z);
    m.rotation.x = tilt;
    m.scale.set(w, h, d);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  }
  part(coat, 0, 1.24, 0, .39, .43, .95);
  part(coat, 0, 1.27, -.58, .4, .45, .46);
  part(coat, 0, 1.61, .65, .28, .67, .34, .49);
  part(dark, 0, 1.82, .45, .12, .57, .13, .69);
  part(dark, 0, .94, -1.01, .105, .63, .12, .19);
  part(coat, 0, 1.93, 1.12, .19, .425, .205, -.7);
  part(dark, 0, 1.705, 1.35, .155, .15, .18, -.7);
  const shin = new THREE.CylinderGeometry(.68, 1, 1, 6);
  for (const side of [-1, 1]) {
    part(dark, side * .1, 2.28, .89, .052, .152, .059, -.18);
    part(dark, side * .175, 2.03, 1.12, .033, .038, .043);
    for (const end of [-1, 1]) {
      const x = side * .223, z = end * .607;
      const step = side * end * .105;
      part(coat, x, .91, z, .144, .46, end < 0 ? .23 : .16, step);
      part(dark, x, .34, z - step * .71, .078, .53, .079, step, shin);
      part(dark, x, .075, z - step + .025, .114, .138, .145, 0, shin);
    }
  }
  if (!bronze) {
    const collar = new THREE.TorusGeometry(.36, .052, 5, 14);
    part(dark, 0, 1.59, .7, .94, 1, 1.19, 1.08, collar);
  }
  return g;
}

export function wagonWheel(x, z, radius, box) {
  const g = new THREE.Group();
  g.position.set(x, radius, z);
  const tire = new THREE.Mesh(new THREE.TorusGeometry(radius - .045, .047, 5, 20),
    new THREE.MeshLambertMaterial({ color: 0x35322e }));
  tire.rotation.y = Math.PI / 2;
  tire.castShadow = tire.receiveShadow = true;
  g.add(tire);
  for (let spoke = 0; spoke < 6; spoke++) {
    box(.052, radius * 1.87, .044, 0x915934, 0, 0, 0, g).rotation.x = spoke * Math.PI / 6;
  }
  box(.26, .17, .17, 0x584333, 0, 0, 0, g);
  return g;
}

export function houseEntrance(x, z, box, canvas2d) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const trim = 0xb79a80, iron = 0x343538;
  const build = (w, h, d, color, dx, y, dz) => box(w, h, d, color, dx, y, dz, g);
  build(1.24, 2.26, .16, 0x193c34, 0, 1.66, .095);
  for (const side of [-1, 1]) {
    build(.15, 2.37, .28, trim, side * .69, 1.69, .12);
    for (const y of [1.08, 1.99]) {
      build(.45, .76, .055, 0x416052, side * .276, y, .19);
      build(.37, .67, .058, 0x284138, side * .276, y, .2);
    }
    // Wrought iron rail and balusters over the four stone treads.
    for (let i = 0; i <= 4; i++) {
      build(.055, .85, .055, iron, side * .84, 1.02 - i * .105, .26 + i * .21);
    }
    build(.082, .084, 1.08, iron, side * .84, 1.24, .68).rotation.x = .464;
    build(.12, .12, .12, 0xa98347, side * .84, 1.04, 1.1);
  }
  for (let i = 0; i < 4; i++) {
    const height = .6 - .135 * i;
    build(1.94, height, .31, 0xa98a73, 0, height / 2, .155 + .3 * i);
    build(1.98, .045, .34, trim, 0, height, .155 + .3 * i);
  }
  build(.095, .15, .125, 0xc29752, .46, 1.52, .25);
  build(1.77, .16, .45, trim, 0, 2.9, .14);
  const [cv, ctx] = canvas2d(256, 64);
  ctx.fillStyle = '#1e302d'; ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#ffe2a0'; ctx.textAlign = 'center';
  ctx.font = 'bold 53px Georgia, serif'; ctx.fillText('104', 128, 50);
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  const number = new THREE.Mesh(new THREE.PlaneGeometry(1.22, .32), new THREE.MeshLambertMaterial({ map }));
  number.position.set(0, 2.614, .197);
  g.add(number);
  return g;
}
