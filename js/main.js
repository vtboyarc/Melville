import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SITES, EPILOGUE } from './sites.js';
import { audio } from './audio.js';
import { buildWharves } from './wharves.js';
import { harborMirror } from './reflections.js';
import { draftHorse, wagonWheel, houseEntrance } from './street-details.js';
import { graniteSetts, bluestoneFlags, pave, surfaceTile, shadeGround, walkingSurface } from './paving.js';
import { makeShipMaterials } from './ship-materials.js';
import { parkTree, streetLighting, lightGasLamps } from './park-details.js';

/* ============================================================
   Melville's Manhattan — a walkable chart of the author's city
   Parchment-and-ink Manhattan, c. 1880s. North is -z.
   ============================================================ */

const COLORS = {
  islandTop: 0xece2c8,
  islandSide: 0xb3a482,
  outerLand: 0xe2d8bc,
  park: 0xa9b58a,
  parkTree: 0x76885f,
  ink: 0x2b2620,
  red: 0xb23a2c,
  brick: 0x9a6b54,
  gold: 0xd4af37,
  wood: 0x8a6f4d,
  woodDark: 0x6e573b,
  sailcloth: 0xefe9da,
  stone: 0xb8a888,
  iron: 0x4a443c,
  trainGreen: 0x44523f,
};

// Island outline as (x, z) pairs, clockwise from the Battery tip.
const ISLAND = [
  [0, 96], [-14, 90], [-24, 76], [-32, 56], [-37, 34], [-40, 12],
  [-42, -14], [-43, -44], [-44, -78], [-44, -112],
  [44, -112], [42, -84], [39, -58], [35, -28], [30, 0], [25, 26],
  [18, 52], [10, 74], [4, 88],
];

// The harbor end of the chart. The statue stands on Bedloe's Island, off
// the Battery; a boat crosses to it between two landing stages. Each
// landing has its planked `pier`, the `gangway` at its end (the boat can be
// boarded from within three paces of it), the spot where a passenger is
// set `ashore`, and the boat's `berth`.
const LIBERTY = { x: -44, z: 109.5 };
const CASTLE_GARDEN = { x: -13.5, z: 82.5 }; // up the west shore, clear of the view to the statue
const START = { x: -1, z: 91 };               // where the walker steps ashore: the head of the Battery landing
// The deck mesh and walk limits share dimensions. Keep boots just inside
// the rim, leaving the landward end open where the boards meet the quay.
function deck(x, z, len, wide, alongX = true) {
  const dx = (alongX ? len : wide) / 2 - 0.2;
  const dz = (alongX ? wide : len) / 2 - 0.2;
  return { x, z, len, wide, alongX, x0: x - dx, x1: x + dx, z0: z - dz, z1: z + dz, planks: true };
}
const GANSEVOORT = deck(-49, -12, 18, 6);
const EAST_PIER = deck(49, -95, 18, 6);
const LANDINGS = {
  battery: { pier: deck(-1, 98.5, 10, 4, false), gangway: [-1.3, 101.6], ashore: [-1.8, 101.5], berth: [-8.1, 101.5] },
  bedloes: { pier: deck(-32.65, 104, 5.2, 4), gangway: [-32, 104], ashore: [-31.5, 104], berth: [-25.15, 104] },
};

// Walkable rectangles besides the island itself: the two customs piers,
// the two landings, and Bedloe's Island. `planks` are wood underfoot.
const WALK_RECTS = [
  GANSEVOORT, EAST_PIER, LANDINGS.battery.pier, LANDINGS.bedloes.pier,
  { x0: LIBERTY.x - 9.1, x1: LIBERTY.x + 9.1, z0: LIBERTY.z - 8.6, z1: LIBERTY.z + 8.6 }, // Bedloe's Island, inside its seawall
];

const AVENUES = [-36, -24, -12, 0, 12, 24, 36];
const STREETS = [];
for (let z = 12; z >= -104; z -= 8) STREETS.push(z);

const EL_X = 30; // Third Avenue El runs along x = 30, z in [-109, 0]

const CLEAR_CIRCLES = SITES.map((s) => ({ x: s.pos.x, z: s.pos.z, r: 6 }));
CLEAR_CIRCLES.push({ x: 18, z: -88.5, r: 4.5 }); // the house itself
CLEAR_CIRCLES.push({ x: CASTLE_GARDEN.x, z: CASTLE_GARDEN.z, r: 6 });
CLEAR_CIRCLES.push({ x: 19, z: 46, r: 7 });      // bridge approach
CLEAR_CIRCLES.push({ x: 2, z: 48, r: 10 });      // City Hall and its park
CLEAR_CIRCLES.push({ x: -2, z: 37.4, r: 6.5 });  // Federal Hall
CLEAR_CIRCLES.push({ x: 12.5, z: 44, r: 5 });    // Tribune Building
CLEAR_CIRCLES.push({ x: -1.5, z: 57, r: 5 });    // Western Union Building
CLEAR_CIRCLES.push({ x: 19, z: -4, r: 6 });      // Cooper Union
CLEAR_CIRCLES.push({ x: -17, z: -76, r: 7 });    // Fifth Avenue Hotel
const CLEAR_RECTS = [
  { x0: -15.2, x1: 6.5, z0: 80, z1: 96 }, // the Battery green and its walk to the landing
  { x0: -15, x1: 7, z0: -93, z1: -80 },   // Madison Square Garden block
  { x0: -12, x1: 10, z0: -80, z1: -68 },  // Madison Square Park
  { x0: -11, x1: 7, z0: -45, z1: -35 },   // Union Square
];
// Footprints that interrupt the street grid — the landmarks and parks that
// take more than a block. Roads and sidewalks stop at their edges instead
// of running underneath them.
const STREET_CUTS = [
  { x0: -13, x1: 5, z0: -91, z1: -81 },          // Madison Square Garden and its tower
  { x0: -10.5, x1: 8.9, z0: -79.5, z1: -69 },    // Madison Square Park
  { x0: -20.5, x1: -13.5, z0: -78.75, z1: -73.25 }, // Fifth Avenue Hotel
  { x0: 16, x1: 22, z0: -8, z1: 0 },             // Cooper Union
  { x0: -10, x1: 6, z0: -42.8, z1: -37.2 },      // Union Square
];

// The other shores, as slabs of plainer paper: { x0, x1, z0, z1 }. The
// water reads these too, to know where its shallows are.
const OUTER_LAND = {
  jersey: { x0: -162, x1: -66, z0: -132, z1: 48 },
  brooklyn: { x0: 58, x1: 154, z0: -32, z1: 128 },
  bedloes: { x0: LIBERTY.x - 9.5, x1: LIBERTY.x + 9.5, z0: LIBERTY.z - 9, z1: LIBERTY.z + 9 },
  governors: { x0: 26.5, x1: 39.5, z0: 102, z1: 110 },
};

const DOWNTOWN_PATHS = [
  [[2, 88], [-4, 64], [-10, 38], [-13, 12]],   // Broadway
  [[4, 84], [12, 62], [18, 40], [23, 14]],     // Pearl Street
  [[-22, 46], [24, 40]],                       // Wall Street
];

/* ---------------- basic setup ---------------- */

const canvas = document.getElementById('scene');
const renderer = (() => {
  try {
    return new THREE.WebGLRenderer({ canvas, antialias: true });
  } catch (err) {
    window.loadFailed?.('This browser could not start WebGL, which the island needs. Try turning on hardware acceleration, or another browser.');
    throw err;
  }
})();
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;

const scene = new THREE.Scene();
// Watercolour mottling and fine, dry strokes break up the broad lawns.
const grassMat = (() => {
  const [cv, ctx] = canvas2d(256, 256);
  ctx.fillStyle = '#9da47a';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 160; i++) {
    const x = rnd(0, 256), y = rnd(0, 256), r = rnd(8, 35);
    const tint = ctx.createRadialGradient(x, y, 0, x, y, r);
    tint.addColorStop(0, i % 2 ? 'rgba(79,102,76,0.22)' : 'rgba(219,194,135,0.26)');
    tint.addColorStop(1, 'rgba(160,161,124,0)');
    ctx.fillStyle = tint;
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  for (let i = 0; i < 2500; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(45,65,40,0.22)' : 'rgba(244,224,160,0.27)';
    ctx.fillRect(rnd(0, 256), rnd(0, 256), rnd(0.6, 2.5), 0.8);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return new THREE.MeshLambertMaterial({ map: surfaceTile('grass_ground', tex), color: 0xd8ffbf });
})();

// The gradient sky works on its own while the painting loads. Only pay
// for the procedural clouds if the local panorama fails to load.
function makeCloudMap() {
  const w = 1024, h = 256;
  const [cv, ctx] = canvas2d(w, h);
  let seed = 1851;
  for (const [cols, rows, opacity] of [[24, 9, 1], [48, 18, 0.37], [96, 36, 0.25], [192, 72, 0.16]]) {
    const [tile, tc] = canvas2d(cols + 2, rows);
    const pixels = tc.createImageData(cols + 2, rows);
    for (let y = 0; y < rows; y++) {
      for (let x = 1; x <= cols; x++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const n = seed >>> 24, i = (y * (cols + 2) + x) * 4;
        pixels.data.set([n, n, n, 255], i);
      }
      // Wrap the two interpolation neighbours around the panorama's seam.
      const row = y * (cols + 2) * 4;
      pixels.data.copyWithin(row, row + cols * 4, row + cols * 4 + 4);
      pixels.data.copyWithin(row + (cols + 1) * 4, row + 4, row + 8);
    }
    tc.putImageData(pixels, 0, 0);
    ctx.globalAlpha = opacity;
    ctx.drawImage(tile, -w / cols, 0, w + 2 * w / cols, h);
  }
  const field = ctx.getImageData(0, 0, w, h);
  const cloud = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const neighbour = (Math.max(0, y - 4) * w + (x + 3) % w) * 4;
      cloud.data[i] = field.data[i];
      cloud.data[i + 1] = 135 + (field.data[i] - field.data[neighbour]) * 3;
      cloud.data[i + 3] = 255;
    }
  }
  ctx.putImageData(cloud, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

const skyUniforms = {
  clouds: { value: null }, drift: { value: 0 },
  painted: { value: false }, warmth: { value: 0 },
  zenith: { value: new THREE.Color() }, horizon: { value: new THREE.Color() },
  cloudShade: { value: new THREE.Color() }, cloudLight: { value: new THREE.Color() },
};
new THREE.TextureLoader().load(new URL('../assets/harbor-sky.webp', import.meta.url).href, (painting) => {
  painting.wrapS = THREE.RepeatWrapping;
  painting.colorSpace = THREE.SRGBColorSpace;
  skyUniforms.clouds.value = painting;
  skyUniforms.painted.value = true;
}, undefined, () => {
  skyUniforms.clouds.value = makeCloudMap();
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), new THREE.ShaderMaterial({
  uniforms: skyUniforms, side: THREE.BackSide, depthWrite: false,
  vertexShader: `
    varying vec2 skyUv;
    varying float height;
    void main() {
      skyUv = uv;
      height = normalize(position).y;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    }`,
  fragmentShader: `
    uniform sampler2D clouds;
    uniform float drift, warmth;
    uniform bool painted;
    uniform vec3 zenith, horizon, cloudShade, cloudLight;
    varying vec2 skyUv;
    varying float height;
    void main() {
      float altitude = max(height, 0.);
      vec3 air = mix(horizon, zenith, smoothstep(0., 0.87, pow(altitude, 0.69)));
      float band = smoothstep(0.01, 0.13, altitude) * (1. - smoothstep(0.8, 1., altitude));
      vec3 colour;
      if (painted) {
        // Two copies wrap the horizon. The cloud study has an overlapping
        // edge baked into its paper, so neither turn shows a vertical seam.
        vec2 uv = vec2(2. * (skyUv.x + drift), min(altitude / 0.86, 1.));
        vec3 pigment = texture2D(clouds, uv).rgb;
        float cover = smoothstep(0.44, 1.03, pigment.r / max(pigment.b, 0.01));
        vec3 litCloud = mix(cloudShade * 0.79, cloudLight, smoothstep(0.3, 0.85, pigment.r));
        vec3 tinted = mix(air, litCloud, cover);
        colour = mix(air, mix(pigment, tinted, 0.24 + 0.73 * warmth), band);
      } else {
        vec2 cloud = texture2D(clouds, vec2(skyUv.x + drift, sqrt(altitude))).rg;
        vec3 litCloud = mix(cloudShade, cloudLight, smoothstep(0.27, 0.72, cloud.g));
        colour = mix(air, litCloud, smoothstep(0.46, 0.69, cloud.r) * band * 0.86);
      }
      gl_FragColor = vec4(colour, 1.);
      #include <colorspace_fragment>
    }`,
}));
// Opaque streets and buildings prime the depth buffer before the expensive
// water and sky shaders run. The sky stays behind all transparent sprites.
sky.renderOrder = 2;
sky.frustumCulled = false;
scene.add(sky);

const SKY_DAY = [0x6692a7, 0xeedcbb, 0xc0c7c2, 0xfff3d8].map(c => new THREE.Color(c));
const SKY_DUSK = [0x69667f, 0xf0bf88, 0xab8e92, 0xffdcaa].map(c => new THREE.Color(c));
function setSky(warmth) {
  skyUniforms.warmth.value = warmth;
  [skyUniforms.zenith, skyUniforms.horizon, skyUniforms.cloudShade, skyUniforms.cloudLight]
    .forEach((u, i) => u.value.lerpColors(SKY_DAY[i], SKY_DUSK[i], warmth));
}
setSky(0);
const FOG_VIEWS = { street: { near: 22, far: 158 }, chart: { near: 600, far: 1300 } };
scene.fog = new THREE.Fog(0xe1ddd1, FOG_VIEWS.street.near, FOG_VIEWS.street.far);

// Image-based environment so window glass and water pick up reflections.
try {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  try {
    scene.environment = pmrem.fromScene(room, 0.04).texture;
  } finally {
    room.dispose();
    pmrem.dispose();
  }
} catch {
  // reflections are a nicety; the scene works without them
}

const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.4, 1400);
// Third-person follow camera: orbits the player, drag to look around.
// 'chart' view lifts it high over the island like the old map.
const cam = { yaw: 0, height: 5, dist: 11, smoothDist: 11, lastDrag: -10 };
// Chart-view vantage chosen so the full island plus the harbor landmarks
// (z ≈ 122 to -112, x ≈ ±58) fit the 55° frustum even on a portrait phone.
const CHART_CAM_POS = new THREE.Vector3(0, 215, 120);
const CHART_LOOK_AT = new THREE.Vector3(0, 0, 10);
const lookTarget = new THREE.Vector3(START.x, 1.7, START.z); // smoothed camera focus
// The opening view (see `opening`, below) looks past the walker to the
// statue. The camera sits low, so that all of her fits under the top of
// the frame, and a little off her bearing, so that she stands to one side
// of the title and the opening note rather than behind them (by a share
// of the view's width, which on an upright phone is not much).
const OPENING_HEIGHT = 2.1;
const OPENING_YAW = Math.atan2(START.x - LIBERTY.x, START.z - LIBERTY.z)
  - 0.45 * Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect);
const OPENING_CAM = { x: START.x + Math.sin(OPENING_YAW) * cam.dist, z: START.z + Math.cos(OPENING_YAW) * cam.dist };
const occluders = []; // detailed landmark shapes for the camera ray
const buildingCameraBoxes = []; // padded street walls and their projecting awnings

const hemi = new THREE.HemisphereLight(0xdae5ea, 0xc6b59c, 1.32);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffe0ac, 2.6);
// The disc in the sky and the shadow camera follow the same setting sun.
// Leave room behind the chart focus for buildings at the southern tip.
const SUN_DIR_DAY = new THREE.Vector3(-28, 72, 88).normalize();
const SUN_DIR_DUSK = new THREE.Vector3(-28, 25, 88).normalize();
const SUN_DISTANCE = 175;
const SUN_OFFSET = SUN_DIR_DAY.clone().multiplyScalar(SUN_DISTANCE);
sun.position.copy(SUN_OFFSET);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.far = 400;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
sun.shadow.radius = 3;
scene.add(sun);
scene.add(sun.target);

// The sun keeps its bearing at dusk. Only its elevation changes.
const SHADOW_RIGHT = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), SUN_OFFSET).normalize();
const SHADOW_UP = new THREE.Vector3().crossVectors(SUN_OFFSET, SHADOW_RIGHT).normalize();
const CHART_FOCUS = new THREE.Vector3(0, 0, 4); // the middle of everything the chart shows
const shadowFocus = new THREE.Vector3();
const shadowTexel = { x: 1, y: 1 }; // world units per shadow-map texel, along those axes

// Tight shadow frustum at street level for crisp shadows. In chart view it
// is fitted around the whole chart — the island, both piers, the harbor's
// islands and the tallest tower — wherever the walker happens to stand.
function applyShadowFrustum(view) {
  const c = sun.shadow.camera;
  let halfW = 42, halfH = 51;
  if (view === 'chart') {
    halfW = halfH = 0;
    const corner = new THREE.Vector3();
    for (const x of [-66, 66]) for (const y of [0, 40]) for (const z of [-116, 124]) {
      corner.set(x, y, z).sub(CHART_FOCUS);
      halfW = Math.max(halfW, Math.abs(corner.dot(SHADOW_RIGHT)));
      halfH = Math.max(halfH, Math.abs(corner.dot(SHADOW_UP)));
    }
  }
  c.left = -halfW; c.right = halfW; c.top = halfH; c.bottom = -halfH;
  c.updateProjectionMatrix();
  sun.shadow.needsUpdate = true;
  shadowTexel.x = (2 * halfW) / sun.shadow.mapSize.x;
  shadowTexel.y = (2 * halfH) / sun.shadow.mapSize.y;
}
applyShadowFrustum('street');

// Aim the sun. On foot the light follows the walker, but only in whole
// shadow-map texels: moved by fractions, every shadow edge in the street
// would crawl as he walks. From the chart it holds still over the island.
function aimSun(view, px, pz) {
  if (view === 'chart') {
    shadowFocus.copy(CHART_FOCUS);
  } else {
    shadowFocus.set(px, 0, pz);
    const r = shadowFocus.dot(SHADOW_RIGHT), u = shadowFocus.dot(SHADOW_UP);
    shadowFocus
      .addScaledVector(SHADOW_RIGHT, Math.round(r / shadowTexel.x) * shadowTexel.x - r)
      .addScaledVector(SHADOW_UP, Math.round(u / shadowTexel.y) * shadowTexel.y - u);
  }
  sun.target.position.copy(shadowFocus);
  sun.position.copy(shadowFocus).add(SUN_OFFSET);
}

const colliders = []; // axis-aligned boxes {x0,x1,z0,z1}
const roundColliders = []; // and round ones {x,z,r}, for round buildings
const convexColliders = []; // outward-facing edge planes of rotated masonry footprints

/* ---------------- helpers ---------------- */

function pointInPoly(x, z, poly = ISLAND) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

// on a pier's or a landing's planking, rather than on the ground
function onPlanks(x, z) {
  return WALK_RECTS.some((r) => r.planks && x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1);
}

function isWalkable(x, z) {
  if (pointInPoly(x, z)) return true;
  return WALK_RECTS.some((r) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1);
}

function inClearZone(x, z) {
  for (const c of CLEAR_CIRCLES) {
    if ((x - c.x) ** 2 + (z - c.z) ** 2 < c.r * c.r) return true;
  }
  for (const r of CLEAR_RECTS) {
    if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return true;
  }
  if (Math.abs(x - EL_X) < 4 && z < 2 && z > -110) return true;
  return false;
}

function rnd(a, b) { return a + Math.random() * (b - a); }

function canvas2d(w, h) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  return [cv, cv.getContext('2d')];
}

function distToSegment(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const len2 = dx * dx + dz * dz;
  let t = len2 ? ((px - ax) * dx + (pz - az) * dz) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + t * dx, cz = az + t * dz;
  return Math.hypot(px - cx, pz - cz);
}

function nearDowntownPath(x, z, d = 2.8) {
  for (const path of DOWNTOWN_PATHS) {
    for (let i = 0; i < path.length - 1; i++) {
      if (distToSegment(x, z, path[i][0], path[i][1], path[i + 1][0], path[i + 1][1]) < d) return true;
    }
  }
  return false;
}

function addCollider(cx, cz, w, d, pad = 0.7) {
  colliders.push({ pad, x0: cx - w / 2 - pad, x1: cx + w / 2 + pad, z0: cz - d / 2 - pad, z1: cz + d / 2 + pad });
}

function lambert(color, opts = {}) {
  return new THREE.MeshLambertMaterial({ color, ...opts });
}

function box(w, h, d, color, x, y, z, parent = scene, shadow = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lambert(color));
  m.position.set(x, y, z);
  if (shadow) { m.castShadow = true; m.receiveShadow = true; }
  parent.add(m);
  return m;
}

function cylBetween(p1, p2, r, color, parent = scene) {
  const dir = new THREE.Vector3().subVectors(p2, p1);
  const len = dir.length();
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 6), lambert(color));
  mesh.position.copy(p1).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  parent.add(mesh);
  return mesh;
}

// Every canvas label is inked at load, usually before the web font has
// arrived; each keeps its draw routine so it can be inked again afterwards.
const labelRedraws = [];

function makeTextTexture(text, { size = 72, color = 'rgba(43,38,32,0.55)', italic = true } = {}) {
  const [cv, ctx] = canvas2d(1024, 144);
  const draw = () => {
    ctx.clearRect(0, 0, 1024, 144);
    ctx.font = `${italic ? 'italic ' : ''}600 ${size}px 'EB Garamond', Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    if ('letterSpacing' in ctx) ctx.letterSpacing = '14px';
    ctx.fillText(text, 512, 76);
  };
  draw();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  labelRedraws.push({ tex, draw });
  return tex;
}

function waterLabel(text, x, z, rotY = 0, width = 42) {
  const geo = new THREE.PlaneGeometry(width, width * 144 / 1024);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ map: makeTextTexture(text), transparent: true, depthWrite: false });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, 0.25, z);
  mesh.rotation.y = rotY;
  scene.add(mesh);
}

// A pocket-atlas medallion. The parchment numeral stays legible from the
// chart, while the smaller enamel face leaves the site itself visible on foot.
function makeSiteBadge(n) {
  const [cv, ctx] = canvas2d(192, 192);
  let charted = false;
  function draw() {
    ctx.clearRect(0, 0, 192, 192);
    const brass = ctx.createLinearGradient(28, 24, 166, 178);
    brass.addColorStop(0, '#fff0b6');
    brass.addColorStop(0.52, '#c1a16a');
    brass.addColorStop(1, '#826643');
    const enamel = ctx.createLinearGradient(52, 25, 147, 171);
    enamel.addColorStop(0, charted ? '#3b5761' : '#b74736');
    enamel.addColorStop(1, charted ? '#152f3a' : '#7e281e');
    for (const [r, color] of [[89, '#453d31'], [86, brass], [80, enamel]]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(96, 96, r, 0, 2 * Math.PI);
      ctx.fill();
    }
    ctx.lineWidth = 1.7;
    ctx.strokeStyle = '#e5ca93';
    ctx.beginPath();
    ctx.arc(96, 96, 72, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.font = "600 109px 'EB Garamond', Georgia, serif";
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#fff5d8';
    const metrics = ctx.measureText(String(n));
    const baseline = 96 + (metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2;
    ctx.fillText(String(n), 96, baseline);
  }
  draw();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  labelRedraws.push({ tex, draw });
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex }));
  return { sprite, inkBadge() { charted = true; draw(); tex.needsUpdate = true; } };
}

/* ---------------- water & land ---------------- */

// The harbor: a long swell with wind-chop riding on top. The same wave
// runs in the water's vertex shader (so the plane can be fine and wide
// for free) and here in JS, so the ships ride the swell they float on.
// Three terms: the harbor swell, the wind-chop across it, and a fine
// ripple. Crests reach about 0.65 above the mean, which keeps them just
// under the island's top at y = 0. Keep the GLSL below in step with this.
const WATER_Y = -0.75, WATER_Z = -8;
function waveHeight(wx, wz, t) {
  const x = wx, z = wz - WATER_Z; // the plane's local frame
  return WATER_Y +
    Math.sin(x * 0.09 + t * 0.9) * Math.cos(z * 0.07 + t * 0.7) * 0.42 +
    Math.sin(x * 0.23 - t * 1.6) * Math.sin(z * 0.19 + t * 1.2) * 0.16 +
    Math.sin(x * 0.41 + z * 0.37 + t * 2.1) * 0.07;
}
// Shared by the water plane and the narrow patches of disturbed water
// alongside the vessels. p is relative to the water plane's origin.
const waterWaveGLSL = `
  float waterWave(vec2 p, float t) {
    return sin(p.x * 0.09 + t * 0.9) * cos(p.y * 0.07 + t * 0.7) * 0.42
         + sin(p.x * 0.23 - t * 1.6) * sin(p.y * 0.19 + t * 1.2) * 0.16
         + sin(p.x * 0.41 + p.y * 0.37 + t * 2.1) * 0.07;
  }`;
// How far each patch of water lies from the nearest land, baked once into
// a small texture (one texel per 1.5 units, 0 at the shore and 1 from
// SHOAL_REACH outward). The water's shader reads it to pale the shallows
// along every shore.
const SHOAL_REACH = 9;
const shoreField = (() => {
  const X0 = -176, Z0 = -150, STEP = 1.5, W = 236, H = 198;
  // RGBA, though only red is read: a one-channel texture has no format
  // that a WebGL 1 context (which Three.js still falls back to) can upload
  const data = new Uint8Array(W * H * 4).fill(255);
  const slabs = Object.values(OUTER_LAND);
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const x = X0 + (i + 0.5) * STEP, z = Z0 + (j + 0.5) * STEP;
      let d = SHOAL_REACH;
      for (const r of slabs) {
        d = Math.min(d, Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1)));
      }
      // the island's outline is the costly test; skip it far from the island
      if (d > 0 && x > -50 - SHOAL_REACH && x < 50 + SHOAL_REACH && z > -118 - SHOAL_REACH && z < 100 + SHOAL_REACH) {
        d = pointInPoly(x, z) ? 0 : Math.min(d, shoreDistance(x, z));
      }
      data[(j * W + i) * 4] = Math.round(255 * Math.min(1, d / SHOAL_REACH));
    }
  }
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return { tex, origin: new THREE.Vector2(X0, Z0), size: new THREE.Vector2(W * STEP, H * STEP) };
})();

// uSkyTint is the sky the water mirrors where it is seen at a glancing
// angle; it warms with the dusk of the finale (see applyDusk).
const WATER_SKY_DAY = new THREE.Color(0xa7bcc0), WATER_SKY_DUSK = new THREE.Color(0xe6b98a);
// Short waves are small enough to pre-bake. Sample the same seamless
// slope field at two bearings and drift speeds so patches of wind cross
// and break up instead of settling into a grid of equally spaced ripples.
function rippleTexture() {
  const size = 128, heights = new Float32Array(size * size);
  const waves = [[2, 5, 0.32], [1, 8, 0.21], [4, 9, 0.12], [-3, 4, 0.19], [-5, 7, 0.11], [-8, 1, 0.08], [3, 12, 0.04]];
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const x = i * 2 * Math.PI / size, y = j * 2 * Math.PI / size;
      const u = x + 0.24 * Math.sin(y + x) + 0.1 * Math.sin(3 * y);
      const v = y + 0.21 * Math.sin(2 * x - y);
      for (const [a, b, strength] of waves) heights[j * size + i] += strength * Math.sin(a * u + b * v + b);
    }
  }
  const data = new Uint8Array(size * size * 4);
  const at = (x, y) => heights[((y + size) % size) * size + (x + size) % size];
  const channel = n => Math.round(255 * THREE.MathUtils.clamp(0.5 + n * 0.5, 0, 1));
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const k = 4 * (j * size + i);
      data[k] = channel((at(i + 1, j) - at(i - 1, j)) * 2);
      data[k + 1] = channel((at(i, j + 1) - at(i, j - 1)) * 2);
      data[k + 2] = channel(at(i, j));
      data[k + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}
const waterUniforms = {
  uTime: { value: 0 },
  uShore: { value: shoreField.tex },
  uReflection: { value: null },
  uReflectionStrength: { value: 0 },
  uRipples: { value: rippleTexture() },
  uShoreOrigin: { value: shoreField.origin },
  uShoreSize: { value: shoreField.size },
  uShallow: { value: new THREE.Color(0x56837b) },
  uSkyTint: { value: WATER_SKY_DAY.clone() },
};
// Retain a 2.5-unit wave grid wherever the walker and vessels can reach.
// Out toward the horizon the cells broaden, saving two thirds of the water
// triangles without changing the swell beside the landings.
function spreadWaterGrid(value, inner, edge, extent) {
  const extra = Math.max(0, (Math.abs(value) - inner) / (edge - inner));
  return value + Math.sign(value) * (extent - edge) * extra * extra;
}
function makeWaterGrid(columns, rows) {
  const grid = new THREE.PlaneGeometry(260, 330, columns, rows);
  grid.rotateX(-Math.PI / 2);
  const vertices = grid.getAttribute('position');
  for (let i = 0; i < vertices.count; i++) {
    vertices.setX(i, spreadWaterGrid(vertices.getX(i), 85, 130, 340));
    vertices.setZ(i, spreadWaterGrid(vertices.getZ(i), 137, 165, 360));
  }
  // Omit cells buried completely inside a quay. The bounding circle
  // test protects narrow channels, sloping edges and the Battery point.
  const wet = [];
  const slabs = Object.values(OUTER_LAND).filter(r => r !== OUTER_LAND.governors);
  for (let j = 0; j < rows; j++) {
    const z0 = vertices.getZ(j * (columns + 1)) + WATER_Z;
    const z1 = vertices.getZ((j + 1) * (columns + 1)) + WATER_Z;
    for (let i = 0; i < columns; i++) {
      const x0 = vertices.getX(i), x1 = vertices.getX(i + 1);
      if (slabs.some(r => x0 >= r.x0 && x1 <= r.x1 && z0 >= r.z0 && z1 <= r.z1)) continue;
      const x = (x0 + x1) / 2, z = (z0 + z1) / 2;
      if (pointInPoly(x, z) && shoreDistance(x, z) > Math.hypot(x1 - x0, z1 - z0) / 2) continue;
      const a = j * (columns + 1) + i, b = a + columns + 1;
      wet.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  grid.setIndex(wet);
  grid.computeBoundingSphere();
  return grid;
}
const waterMat = new THREE.MeshStandardMaterial({
  color: 0x244a54,
  roughness: 0.21,
  metalness: 0.05,
  envMapIntensity: 0.3, // the room reflection washes the water pale if left strong; the sky tint below does that job
});
waterMat.onBeforeCompile = (shader) => {
  Object.assign(shader.uniforms, waterUniforms);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>
      uniform float uTime;
      uniform vec2 uShoreOrigin;
      uniform vec2 uShoreSize;
      ${waterWaveGLSL}
      varying vec4 vProjected;
      varying float vCrest;
      varying vec2 vWaterXZ;
      varying vec2 vShoreUv;`)
    // Smooth normals from the three wave slopes, independent of the size
    // of each triangle. This also keeps the overhead chart free of facets.
    .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
      vec2 swell = position.xz * vec2(.09, .07) + uTime * vec2(.9, .7);
      vec2 chop = position.xz * vec2(.23, .19) + uTime * vec2(-1.6, 1.2);
      vec2 slope = .42 * vec2(.09, -.07) * vec2(cos(swell.x) * cos(swell.y), sin(swell.x) * sin(swell.y))
                 + .16 * vec2(.23, .19) * vec2(cos(chop.x) * sin(chop.y), sin(chop.x) * cos(chop.y))
                 + .07 * vec2(.41, .37) * cos(dot(position.xz, vec2(.41, .37)) + uTime * 2.1);
      slope *= 1. - smoothstep(35., 115., cameraPosition.y);
      objectNormal = normalize(vec3(-slope.x, 1., -slope.y));`)
    .replace('#include <project_vertex>', `#include <project_vertex>
      vProjected = gl_Position;`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      float wave = waterWave(transformed.xz, uTime);
      transformed.y += wave;
      vCrest = wave / 0.65;
      vWaterXZ = transformed.xz;
      vShoreUv = ((modelMatrix * vec4(transformed, 1.0)).xz - uShoreOrigin) / uShoreSize;`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
      uniform float uTime;
      uniform sampler2D uShore, uReflection;
      uniform float uReflectionStrength;
      uniform sampler2D uRipples;
      uniform vec3 uShallow;
      uniform vec3 uSkyTint;
      varying vec4 vProjected;
      varying float vCrest;
      varying vec2 vWaterXZ;
      varying vec2 vShoreUv;`)
    // the shallows along every shore run paler and greener; crests run
    // paler and troughs deeper, so the swell reads even where the light is
    // flat; and the tallest crests break into a fleck of white
    .replace('#include <color_fragment>', `#include <color_fragment>
      float shoal = 1.0 - texture2D(uShore, vShoreUv).r;
      diffuseColor.rgb = mix(diffuseColor.rgb, uShallow, shoal * shoal * 0.62);
      // Wind combs the crests into short, broken threads. Fade fine detail
      // with viewing distance to keep the bird's-eye chart free of shimmer.
      float detail = 1.0 - smoothstep(36.0, 115.0, length(vViewPosition));
      vec2 windward = mat2(0.8, 0.6, -0.6, 0.8) * vWaterXZ;
      vec3 windA = texture2D(uRipples, vWaterXZ * 0.056 + uTime * vec2(0.007, -0.011)).rgb * 2. - 1.;
      vec3 windB = texture2D(uRipples, windward * 0.187 + uTime * vec2(-0.013, 0.006)).rgb * 2. - 1.;
      float chop = 0.65 * windA.b + 0.35 * windB.b;
      float brokenCrest = smoothstep(0.56, 0.97, chop) * smoothstep(0.24, 0.84, vCrest);
      diffuseColor.rgb *= 0.88 + 0.18 * vCrest + 0.035 * detail * chop;
      // Let the moving surface carry the broken fringe of foam at each quay.
      float wash = smoothstep(.84, 1., shoal) * smoothstep(.06, .72, chop + .24 * vCrest);
      diffuseColor.rgb += vec3(.29, .32, .30) * (wash + .18 * brokenCrest) * detail;`)
    // Cross-ripples turn the reflecting normal in two directions. This
    // breaks sunlight into moving flecks instead of painting stripes on
    // the water. Beyond the near shore only the broad swell remains.
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      vec2 slope = 0.165 * windA.rg + 0.092 * mat2(0.8, -0.6, 0.6, 0.8) * windB.rg;
      normal = normalize(normal + mat3(viewMatrix) * vec3(slope.x, 0., slope.y) * detail);`)
    // seen at a glancing angle water is a mirror: each facet takes on the
    // sky by how far it tilts away from the eye, so the harbor deepens at
    // the walker's feet and silvers toward the horizon
    .replace('#include <opaque_fragment>', `
      float glance = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 4.0);
      outgoingLight = mix(outgoingLight, uSkyTint, glance * (0.61 + 0.25 * chop * detail));
      if (uReflectionStrength > 0.) {
        vec2 screen = .5 + .5 * vProjected.xy / vProjected.w;
        vec2 wobble = vec2(slope.x * .053, chop * .051 + .017 * vCrest + .048 * windB.g);
        vec4 mirror = texture2D(uReflection, screen + wobble * detail);
        float amount = uReflectionStrength * (.18 + .47 * glance) * detail;
        outgoingLight = outgoingLight * (1. - mirror.a * amount) + mirror.rgb * amount;
      }
      #include <opaque_fragment>`);
};
const water = new THREE.Mesh(makeWaterGrid(104, 132), waterMat);
water.renderOrder = 1;
water.position.set(0, WATER_Y, WATER_Z);
water.receiveShadow = true;
scene.add(water);

function extrudeLand(points, topColor, sideColor, depth = 1.8) {
  const shape = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, z)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  geo.rotateX(Math.PI / 2); // shape (x, y) -> world (x, z); extrudes downward
  const mesh = new THREE.Mesh(geo, [lambert(topColor), lambert(sideColor)]);
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

const manhattan = extrudeLand(ISLAND, COLORS.islandTop, COLORS.islandSide);

// Outer shores: New Jersey and Brooklyn, as plainer paper slabs.
function landSlab(r, h, y) {
  const m = box(r.x1 - r.x0, h, r.z1 - r.z0, COLORS.outerLand, (r.x0 + r.x1) / 2, y, (r.z0 + r.z1) / 2, scene, false);
  m.receiveShadow = true;
  return m;
}
const banks = [
  { shore: OUTER_LAND.jersey, face: 1, count: 16 },
  { shore: OUTER_LAND.brooklyn, face: -1, count: 14 },
];
for (const bank of banks) bank.slab = landSlab(bank.shore, 2, -0.9);
// The far western shore continues beyond the edges of the street chart.
// Three low ridges make the harbor horizon visible through the salt haze.
{
  const shore = [[-179,29], [-167,51], [-157,67], [-149,83], [-151,97],
    [-140,116], [-144,136], [-130,151], [-118,169], [-119,191],
    [-107,209], [-99,223], [-93,244], [-80,265]];
  const positions = [], colors = [], indices = [];
  const shades = [0x778b82, 0x84988a, 0x99a69a, 0xa5b0a4].map(c => new THREE.Color(c));
  for (let i = 0; i < shore.length; i++) {
    const [x, z] = shore[i];
    for (let j = 0; j < shades.length; j++) {
      const y = j === 0 ? -1.6 : 2.8 + j * 1.6 + 1.8 * Math.sin(i * 1.4 + j) + 2.1 * Math.cos(i * 0.61 - j);
      positions.push(x - [0, 10, 27, 55][j], y, z);
      colors.push(...shades[j].toArray());
      if (i && j) {
        const n = i * shades.length + j;
        indices.push(n - 5, n - 4, n, n - 5, n, n - 1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  scene.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));
}

waterLabel('HUDSON RIVER', -58, 8, -Math.PI / 2);
waterLabel('EAST RIVER', 50, -42, -Math.PI / 2, 34);
waterLabel('NEW JERSEY', -127, -40, 0, 52);
waterLabel('BROOKLYN', 120, 50, 0, 48);
waterLabel('THE BATTERY', 5, 113, 0, 30); // south of the boat's crossing

/* ---------------- streets ---------------- */

// Belgian blocks with a hand-drawn fallback for the local stone tile.
const cobbleTex = surfaceTile('cobblestone_floor_05', graniteSetts());
const streetMat = new THREE.MeshStandardMaterial({
  map: cobbleTex, roughness: 0.83, envMapIntensity: 0.16,
  bumpMap: cobbleTex, bumpScale: 0.065,
});

function scaleUV(geo, ru, rv) {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * ru, uv.getY(i) * rv);
}

// One strip of paving, laid flat and moved into place. Every strip goes
// into a single merged mesh, so the whole street grid is one draw call.
const streetGeos = [];
function streetPlane(len, wide, cx, y, cz, { alongX = true, rotY = 0 } = {}) {
  const geo = alongX ? new THREE.PlaneGeometry(len, wide) : new THREE.PlaneGeometry(wide, len);
  scaleUV(geo, (alongX ? len : wide) / 2.75, (alongX ? wide : len) / 2.75);
  geo.rotateX(-Math.PI / 2);
  if (rotY) geo.rotateY(rotY);
  geo.translate(cx, y, cz);
  pave(streetGeos, geo, ISLAND);
}

// Split the span [a, b] of a road whose centre line sits at `line` on the
// other axis around every STREET_CUTS rect that straddles that line; stubs
// shorter than three units are dropped rather than left as slivers.
function cutSpan(a, b, line, alongX) {
  let spans = [[a, b]];
  for (const c of STREET_CUTS) {
    const [l0, l1, s0, s1] = alongX ? [c.z0, c.z1, c.x0, c.x1] : [c.x0, c.x1, c.z0, c.z1];
    if (line < l0 || line > l1) continue;
    spans = subtractSpan(spans, s0, s1);
  }
  return spans.filter(([p, q]) => q - p >= 3);
}

// Take the interval [s0, s1] out of a list of [p, q] spans.
function subtractSpan(spans, s0, s1) {
  const next = [];
  for (const [p, q] of spans) {
    if (s1 <= p || s0 >= q) { next.push([p, q]); continue; }
    if (s0 > p) next.push([p, s0]);
    if (s1 < q) next.push([s1, q]);
  }
  return next;
}

const STREET_HALF = 1.1, AVENUE_HALF = 1.4; // half-widths of the roadways
const WALK_W = 0.95;                         // a sidewalk's width
const STREET_WALK = 1.62, AVENUE_WALK = 1.92; // sidewalk centre lines, from the road's
const streetSegs = []; // east-west: { z, x0, x1 }
const aveSegs = [];    // north-south: { x, z0, z1 }
function addStreet(z, x0, x1) {
  streetPlane(x1 - x0, STREET_HALF * 2, (x0 + x1) / 2, 0.06, z);
  streetSegs.push({ z, x0, x1 });
}
function addAvenue(x, z0, z1) {
  streetPlane(z1 - z0, AVENUE_HALF * 2, x, 0.05, (z0 + z1) / 2, { alongX: false });
  aveSegs.push({ x, z0, z1 });
}
for (const z of STREETS) {
  let xmin = Infinity, xmax = -Infinity;
  for (let x = -45; x <= 45; x += 0.5) {
    if (pointInPoly(x, z)) { xmin = Math.min(xmin, x); xmax = Math.max(xmax, x); }
  }
  if (xmax - xmin > 6) {
    for (const [x0, x1] of cutSpan(xmin + 1, xmax - 1, z, true)) addStreet(z, x0, x1);
  }
}
for (const x of AVENUES) {
  let zmin = Infinity, zmax = -Infinity;
  for (let z = -111; z <= 13; z += 0.5) {
    if (pointInPoly(x, z)) { zmin = Math.min(zmin, z); zmax = Math.max(zmax, z); }
  }
  if (zmax - zmin > 6) {
    for (const [z0, z1] of cutSpan(zmin + 1, zmax - 1, x, false)) addAvenue(x, z0, z1);
  }
}
// Third Avenue itself, under the El: the pillars stand in the roadway.
addAvenue(EL_X, -108, -1);

const groundSurfaces = [grassMat, streetMat];

// Bluestone sidewalks flanking every paved street and avenue. They stop at
// each crossing: a street's sidewalk runs up to the avenue's kerb and turns
// the corner there, and the avenue's picks up again on the far side of the
// street — so the roadway is clear through every intersection.
{
  const walkTex = bluestoneFlags();
  const geos = [];
  function walkStrip(a, b, cx, cz, alongX) {
    const len = b - a;
    if (len < 0.3) return;
    const geo = new THREE.PlaneGeometry(alongX ? len : WALK_W, alongX ? WALK_W : len);
    scaleUV(geo, (alongX ? len : WALK_W) / 1.9, (alongX ? WALK_W : len) / 1.9);
    geo.rotateX(-Math.PI / 2);
    geo.translate(alongX ? (a + b) / 2 : cx, 0.085, alongX ? cz : (a + b) / 2);
    pave(geos, geo, ISLAND);
  }
  const streetReach = STREET_WALK + WALK_W / 2; // a street and its sidewalks, from the centre line
  for (const s of streetSegs) {
    let spans = [[s.x0, s.x1]];
    for (const a of aveSegs) {
      if (s.z >= a.z0 - streetReach && s.z <= a.z1 + streetReach) spans = subtractSpan(spans, a.x - AVENUE_HALF, a.x + AVENUE_HALF);
    }
    for (const [p, q] of spans) {
      walkStrip(p, q, 0, s.z - STREET_WALK, true);
      walkStrip(p, q, 0, s.z + STREET_WALK, true);
    }
  }
  for (const a of aveSegs) {
    for (const side of [-AVENUE_WALK, AVENUE_WALK]) {
      const x = a.x + side;
      let spans = [[a.z0, a.z1]];
      for (const s of streetSegs) {
        if (x >= s.x0 && x <= s.x1) spans = subtractSpan(spans, s.z - streetReach, s.z + streetReach);
      }
      for (const [p, q] of spans) walkStrip(p, q, x, 0, false);
    }
  }
  // Third Avenue sits a few paces from its neighbours on either hand; the
  // slivers left between their sidewalks are flagged over, so the El stands
  // on one broad pavement instead of over strips of bare ground.
  {
    const el = aveSegs[aveSegs.length - 1];
    const inner = AVENUE_WALK + WALK_W / 2;
    for (const a of aveSegs) {
      const gap = Math.abs(a.x - el.x) - 2 * inner;
      if (a === el || gap <= 0 || gap > 3) continue;
      const mx = (a.x + el.x) / 2;
      let spans = [[Math.max(a.z0, el.z0), Math.min(a.z1, el.z1)]];
      for (const st of streetSegs) { // the cross streets still run through
        if (mx >= st.x0 && mx <= st.x1) spans = subtractSpan(spans, st.z - STREET_HALF, st.z + STREET_HALF);
      }
      for (const [z0, z1] of spans) {
        const geo = new THREE.PlaneGeometry(gap + 0.1, z1 - z0);
        scaleUV(geo, (gap + 0.1) / 1.9, (z1 - z0) / 1.9);
        geo.rotateX(-Math.PI / 2);
        geo.translate(mx, 0.08, (z0 + z1) / 2);
        pave(geos, geo, ISLAND);
      }
    }
  }
  const mesh = new THREE.Mesh(
    mergeGeometries(geos, false),
    new THREE.MeshLambertMaterial({ map: walkTex })
  );
  mesh.receiveShadow = true;
  scene.add(mesh);
  groundSurfaces.push(mesh.material);
}
for (const path of DOWNTOWN_PATHS) {
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, az] = path[i], [bx, bz] = path[i + 1];
    streetPlane(Math.hypot(bx - ax, bz - az), 2.4, (ax + bx) / 2, 0.07, (az + bz) / 2, { rotY: -Math.atan2(bz - az, bx - ax) });
  }
}
{
  const mesh = new THREE.Mesh(mergeGeometries(streetGeos, false), streetMat);
  mesh.receiveShadow = true;
  scene.add(mesh);
}

/* ---------------- buildings: 1890 New York ----------------
   Brownstone and brick rowhouses with cornices and stoops line the grid;
   cast-iron lofts and older walk-ups crowd downtown; Trinity Church and the
   new gold-domed World Building (1890) mark the skyline. Everything is
   merged into a handful of meshes for performance. */

const FLOOR_H = 3.0;     // one storey
const BAY_W = 2.0;       // one window bay
const TEX_BAYS = 4;      // facade textures hold a 4-bay × 4-floor patch
const TEX_FLOORS = 4;    // so window variation doesn't visibly tile

function makeFacadeMaps(p) {
  const CW = 128 * TEX_BAYS, CH = 160 * TEX_FLOORS;
  const [cv, ctx] = canvas2d(CW, CH);
  const [bv, btx] = canvas2d(CW, CH); // bump/height map
  const [rv, rtx] = canvas2d(CW, CH); // G = roughness, B = metalness

  ctx.fillStyle = p.wall;
  ctx.fillRect(0, 0, CW, CH);
  btx.fillStyle = '#7f7f7f';
  btx.fillRect(0, 0, CW, CH);
  rtx.fillStyle = 'rgb(0,235,0)'; // masonry: rough, non-metal
  rtx.fillRect(0, 0, CW, CH);

  if (p.style === 'brick') {
    // individual bricks vary in tone
    for (let y = 0; y < CH; y += 10) {
      const off = ((y / 10) % 2) * 16;
      for (let x = -16; x < CW; x += 32) {
        if (Math.random() < 0.45) {
          ctx.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,232,205'},${rnd(0.03, 0.1).toFixed(3)})`;
          ctx.fillRect(x + off, y, 32, 10);
        }
      }
    }
    ctx.fillStyle = p.joint;
    btx.fillStyle = '#6a6a6a';
    for (let y = 0; y < CH; y += 10) {
      ctx.fillRect(0, y, CW, 1);
      btx.fillRect(0, y, CW, 1);
      const off = ((y / 10) % 2) * 16;
      for (let x = -16; x < CW; x += 32) {
        ctx.fillRect(x + off, y, 1, 10);
        btx.fillRect(x + off, y, 1, 10);
      }
    }
  } else if (p.style === 'stone') {
    for (let y = 0; y < CH; y += 26) {
      const shift = (y / 26 % 2) * 21;
      for (let x = 0; x < CW; x += 42) {
        const edge = x - shift;
        if (Math.random() < 0.5) {
          ctx.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,240'},${rnd(0.02, 0.06).toFixed(3)})`;
          ctx.fillRect(edge, y, 42, 26);
        }
        ctx.fillStyle = p.joint;
        ctx.fillRect(edge, y, 1.5, 26);
        btx.fillStyle = '#666666';
        btx.fillRect(edge, y, 1.5, 26);
      }
      ctx.fillStyle = p.joint;
      ctx.fillRect(0, y, CW, 1.5);
      btx.fillRect(0, y, CW, 1.5);
    }
  } else if (p.style === 'brownstone') {
    for (let y = 0; y < CH; y += 32) {
      ctx.fillStyle = `rgba(0,0,0,${rnd(0, 0.05).toFixed(3)})`;
      ctx.fillRect(0, y, CW, 32);
    }
    ctx.fillStyle = p.joint;
    btx.fillStyle = '#6e6e6e';
    for (let y = 0; y < CH; y += 32) { ctx.fillRect(0, y, CW, 1.5); btx.fillRect(0, y, CW, 1.5); }
    // party-wall seams between houses in the row
    for (let x = 0; x < CW; x += 128) {
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.fillRect(x, 0, 2, CH);
      btx.fillStyle = '#5a5a5a';
      btx.fillRect(x, 0, 2, CH);
    }
  } else if (p.style === 'castiron') {
    for (let x = 0; x < CW; x += 128) {
      ctx.fillStyle = p.joint;
      ctx.fillRect(x, 0, 9, CH);
      ctx.fillRect(x + 119, 0, 9, CH);
      ctx.fillStyle = 'rgba(255,255,255,0.2)';
      ctx.fillRect(x + 9, 0, 2, CH);
      ctx.fillRect(x + 117, 0, 2, CH);
      btx.fillStyle = '#a8a8a8';
      btx.fillRect(x, 0, 9, CH);
      btx.fillRect(x + 119, 0, 9, CH);
    }
  }

  // Print a fine grain into the coloured stone, beneath all of the glazing.
  // Its own generator keeps weathering independent of the city's layout.
  const [grain, grainCtx] = canvas2d(96, 96);
  const speckle = grainCtx.createImageData(96, 96);
  let grainSeed = 1891;
  for (let i = 0; i < speckle.data.length; i += 4) {
    grainSeed = (Math.imul(grainSeed, 1664525) + 1013904223) >>> 0;
    const dust = grainSeed >>> 24;
    speckle.data[i] = dust;
    speckle.data[i + 1] = dust;
    speckle.data[i + 2] = dust;
    speckle.data[i + 3] = 34;
  }
  grainCtx.putImageData(speckle, 0, 0);
  ctx.fillStyle = ctx.createPattern(grain, 'repeat');
  ctx.fillRect(0, 0, CW, CH);
  // windows, each one slightly different — shades, curtains, glass tone
  for (let f = 0; f < TEX_FLOORS; f++) {
    for (let b = 0; b < TEX_BAYS; b++) {
      const ox = b * 128, oy = f * 160;
      const inset = p.style === 'castiron' ? 24 : 36;
      const wx = ox + inset, wx2 = ox + 128 - inset;
      const wy = oy + 30, wy2 = oy + 126;
      const recess = ctx.createLinearGradient(0, wy - 15, 0, wy + 3);
      recess.addColorStop(0, 'rgba(35,28,22,0)');
      recess.addColorStop(1, 'rgba(35,28,22,0.32)');
      ctx.fillStyle = recess;
      ctx.fillRect(wx - 9, wy - 15, wx2 - wx + 18, 18);
      ctx.fillStyle = p.trim;
      ctx.fillRect(wx - 8, wy - 13, wx2 - wx + 16, 11);  // lintel
      ctx.fillRect(wx - 7, wy2 + 2, wx2 - wx + 14, 9);   // sill
      btx.fillStyle = '#bcbcbc';
      btx.fillRect(wx - 8, wy - 13, wx2 - wx + 16, 11);
      btx.fillRect(wx - 7, wy2 + 2, wx2 - wx + 14, 9);
      // Distinct window heads read from across the street: brick arches,
      // projecting sandstone hoods, and fluted iron uprights.
      const cx = (wx + wx2) / 2;
      if (p.style === 'brick') {
        for (const painter of [ctx, btx]) {
          painter.fillStyle = painter === ctx ? p.trim : '#bcbcbc';
          painter.beginPath();
          painter.moveTo(wx - 8, wy - 7);
          painter.quadraticCurveTo(cx, wy - 39, wx2 + 8, wy - 7);
          painter.closePath();
          painter.fill();
        }
        ctx.strokeStyle = '#766856';
        ctx.lineWidth = 1.4;
        for (let i = -2; i <= 2; i++) {
          const offset = i * 10;
          ctx.beginPath();
          ctx.moveTo(cx + offset, wy - 20 + Math.abs(i) * 2);
          ctx.lineTo(cx + offset * 0.81, wy - 11);
          ctx.stroke();
        }
      } else if (p.style === 'brownstone') {
        ctx.fillStyle = '#92715a';
        ctx.fillRect(wx - 11, wy - 15, wx2 - wx + 22, 4);
        for (const x of [wx - 6, wx2 + 1]) {
          ctx.fillStyle = '#503d35';
          ctx.fillRect(x, wy - 5, 5, 12);
          ctx.fillStyle = '#966e55';
          ctx.fillRect(x, wy - 6, 3, 9);
        }
      } else if (p.style === 'castiron') {
        ctx.fillStyle = '#e3d8b9';
        ctx.fillRect(ox + 13, oy + 16, 3, 114);
        ctx.fillRect(ox + 4, oy + 12, 21, 5);
        ctx.fillRect(ox + 5, oy + 129, 20, 5);
        ctx.fillStyle = '#918d7f';
        ctx.fillRect(ox + 18, oy + 18, 2, 110);
      }
      ctx.fillStyle = 'rgba(44,34,27,0.4)';
      ctx.fillRect(wx - 6, wy2 + 11, wx2 - wx + 12, 3);
      ctx.fillStyle = 'rgba(255,235,196,0.49)';
      ctx.fillRect(wx - 7, wy2 + 2, wx2 - wx + 14, 2);
      ctx.fillStyle = '#2c2824';
      ctx.fillRect(wx - 3, wy - 3, wx2 - wx + 6, wy2 - wy + 6);
      btx.fillStyle = '#2f2f2f';
      btx.fillRect(wx - 3, wy - 3, wx2 - wx + 6, wy2 - wy + 6);
      const hue = Math.round(rnd(-12, 10));
      const glass = ctx.createLinearGradient(0, wy, 0, wy2);
      glass.addColorStop(0, `rgb(${108 + hue},${122 + hue},${134 + hue})`);
      glass.addColorStop(0.5, `rgb(${64 + hue},${76 + hue},${88 + hue})`);
      glass.addColorStop(1, `rgb(${50 + hue},${60 + hue},${72 + hue})`);
      ctx.fillStyle = glass;
      ctx.fillRect(wx, wy, wx2 - wx, wy2 - wy);
      rtx.fillStyle = 'rgb(0,55,120)'; // glass: smooth, reflective
      rtx.fillRect(wx, wy, wx2 - wx, wy2 - wy);
      const v = Math.random();
      if (v < 0.3) { // half-drawn shade
        const drop = rnd(0.2, 0.55);
        ctx.fillStyle = '#cfc3a6';
        ctx.fillRect(wx, wy, wx2 - wx, (wy2 - wy) * drop);
        rtx.fillStyle = 'rgb(0,215,8)';
        rtx.fillRect(wx, wy, wx2 - wx, (wy2 - wy) * drop);
      } else if (v < 0.5) { // parted curtains
        ctx.fillStyle = 'rgba(222,214,192,0.85)';
        for (const [edge, dir] of [[wx, 1], [wx2, -1]]) {
          const width = (wx2 - wx) * dir;
          ctx.beginPath();
          ctx.moveTo(edge, wy);
          ctx.lineTo(edge + width * 0.38, wy);
          ctx.quadraticCurveTo(edge + width * 0.34, wy + 30, edge + width * 0.1, wy + 60);
          ctx.lineTo(edge + width * 0.18, wy2);
          ctx.lineTo(edge, wy2);
          ctx.fill();
        }
      }
      ctx.fillStyle = 'rgba(0,0,0,0.22)'; // shadow under the lintel
      ctx.fillRect(wx, wy, wx2 - wx, 4);
      const midY = (wy + wy2) / 2, midX = (wx + wx2) / 2;
      ctx.fillStyle = '#221f1b';
      ctx.fillRect(wx, midY - 2, wx2 - wx, 4);
      ctx.fillRect(midX - 1, wy, 2, wy2 - wy);
      ctx.fillStyle = 'rgba(255,250,240,0.16)'; // sky glint
      ctx.beginPath();
      ctx.moveTo(wx + 2, wy + 5);
      ctx.lineTo(midX, wy + 5);
      ctx.lineTo(wx + 2, wy + (wy2 - wy) * 0.45);
      ctx.closePath();
      ctx.fill();
      const run = ctx.createLinearGradient(0, wy2 + 11, 0, oy + 159);
      run.addColorStop(0, 'rgba(65,44,23,0.22)');
      run.addColorStop(1, 'rgba(65,44,23,0)');
      ctx.fillStyle = run;
      ctx.fillRect(wx - 3, wy2 + 11, 4, 22);
      ctx.fillRect(wx2 - 2, wy2 + 11, 5, 22);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.07)'; // floor-slab shadow line
    ctx.fillRect(0, f * 160, CW, 5);
  }
  // weathering: soot gathers at the base
  const age = ctx.createLinearGradient(0, 0, 0, CH);
  age.addColorStop(0, 'rgba(255,250,235,0.05)');
  age.addColorStop(0.85, 'rgba(0,0,0,0)');
  age.addColorStop(1, 'rgba(20,16,10,0.16)');
  ctx.fillStyle = age;
  ctx.fillRect(0, 0, CW, CH);

  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  const bump = new THREE.CanvasTexture(bv);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  const rough = new THREE.CanvasTexture(rv);
  rough.wrapS = rough.wrapT = THREE.RepeatWrapping;
  return { map, bump, rough };
}

const FACADES = [
  { style: 'brownstone', wall: '#7a5644', joint: 'rgba(0,0,0,0.13)', trim: '#5e4233' },
  { style: 'brick', wall: '#8f4c3a', joint: 'rgba(0,0,0,0.16)', trim: '#cfc2a4' },
  { style: 'brick', wall: '#a8643f', joint: 'rgba(0,0,0,0.14)', trim: '#d8cbab' },
  { style: 'castiron', wall: '#cfc2a4', joint: 'rgba(0,0,0,0.2)', trim: '#bdb091' },
  { style: 'stone', wall: '#9b9183', joint: 'rgba(0,0,0,0.15)', trim: '#b3a995' },
  // the last two are reserved for landmarks: Stanford White's yellow brick
  // and the white marble of the hotel and City Hall
  { style: 'brick', wall: '#c8a583', joint: 'rgba(0,0,0,0.11)', trim: '#e4d3b2' },
  { style: 'stone', wall: '#d9d2c0', joint: 'rgba(0,0,0,0.09)', trim: '#c9c1ad' },
];
const ROW_FACADES = 5; // how many of the FACADES the ordinary streets draw from
// masonry PBR setup shared by the facades and the ground floors
function masonryMat({ map, bump, rough }) {
  return new THREE.MeshStandardMaterial({
    map,
    bumpMap: bump,
    bumpScale: 0.5,
    roughnessMap: rough,
    metalnessMap: rough,
    roughness: 1,
    metalness: 1,
    envMapIntensity: 1.15,
  });
}
const facadeMats = FACADES.map((p) => masonryMat(makeFacadeMaps(p)));

// Ground floors: paneled doors for the rowhouses, glazed shopfronts with
// painted sign-boards for the commercial streets.
function makeGroundMaps(kind) {
  const CW = 640, CH = 160; // four illustrated frontages and one plain masonry bay
  const [cv, ctx] = canvas2d(CW, CH);
  const [bv, btx] = canvas2d(CW, CH);
  btx.fillStyle = '#7f7f7f';
  btx.fillRect(0, 0, CW, CH);
  const [rv, rtx] = canvas2d(CW, CH); // G = roughness, B = metalness
  rtx.fillStyle = 'rgb(0,235,0)';
  rtx.fillRect(0, 0, CW, CH);

  if (kind === 'row') {
    ctx.fillStyle = '#6e5443'; // rusticated brownstone base
    ctx.fillRect(0, 0, CW, CH);
    for (let y = 0; y < CH; y += 24) {
      ctx.fillStyle = `rgba(0,0,0,${rnd(0.02, 0.08).toFixed(3)})`;
      ctx.fillRect(0, y, CW, 24);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(0, y, CW, 2);
      btx.fillStyle = '#5e5e5e';
      btx.fillRect(0, y, CW, 2);
    }
    for (let b = 0; b < 4; b++) {
      const ox = b * 128;
      if (b % 2 === 0) {
        // paneled front door under a stone hood
        ctx.fillStyle = '#8a7058';
        ctx.fillRect(ox + 36, 18, 56, 12);
        ctx.fillStyle = '#241a12';
        ctx.fillRect(ox + 42, 28, 44, 124);
        ctx.fillStyle = '#3a2a1e';
        ctx.fillRect(ox + 46, 34, 36, 52);
        ctx.fillRect(ox + 46, 94, 36, 52);
        ctx.fillStyle = '#191210';
        ctx.fillRect(ox + 48, 36, 32, 48);
        ctx.fillRect(ox + 48, 96, 32, 48);
        // Carved jambs, a glazed transom and a pair of raised door panels.
        ctx.fillStyle = '#aa8d6b';
        ctx.fillRect(ox + 33, 16, 62, 3);
        ctx.fillRect(ox + 38, 30, 3, 119);
        ctx.fillStyle = '#7b8379';
        ctx.fillRect(ox + 47, 33, 34, 18);
        ctx.strokeStyle = '#a48c6c';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(ox + 64, 51, 13, Math.PI, 2 * Math.PI);
        ctx.moveTo(ox + 64, 51);
        ctx.lineTo(ox + 64, 34);
        ctx.stroke();
        ctx.strokeStyle = '#77583d';
        for (const dx of [47, 66]) {
          ctx.strokeRect(ox + dx, 56, 14, 27);
          ctx.strokeRect(ox + dx, 96, 14, 46);
        }
        ctx.fillStyle = '#c9a857';
        ctx.fillRect(ox + 78, 86, 4, 4); // brass knob
        btx.fillStyle = '#3a3a3a';
        btx.fillRect(ox + 42, 28, 44, 124);
      } else {
        // parlor window
        ctx.fillStyle = '#8a7058';
        ctx.fillRect(ox + 30, 20, 68, 10);
        ctx.fillStyle = '#2c2824';
        ctx.fillRect(ox + 34, 28, 60, 110);
        const glass = ctx.createLinearGradient(0, 28, 0, 138);
        glass.addColorStop(0, '#5d6a76');
        glass.addColorStop(1, '#39434d');
        ctx.fillStyle = glass;
        ctx.fillRect(ox + 38, 32, 52, 102);
        ctx.fillStyle = '#beb399';
        ctx.beginPath();
        ctx.moveTo(ox + 38, 32);
        ctx.lineTo(ox + 58, 32);
        ctx.quadraticCurveTo(ox + 55, 58, ox + 39, 74);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(ox + 90, 32);
        ctx.lineTo(ox + 70, 32);
        ctx.quadraticCurveTo(ox + 73, 58, ox + 89, 74);
        ctx.fill();
        ctx.fillStyle = '#302f2a';
        ctx.fillRect(ox + 63, 32, 2, 100);
        ctx.fillStyle = '#b29a79';
        ctx.fillRect(ox + 28, 139, 72, 3);
        ctx.fillStyle = '#221f1b';
        ctx.fillRect(ox + 38, 81, 52, 4);
        btx.fillStyle = '#2f2f2f';
        btx.fillRect(ox + 34, 28, 60, 110);
        rtx.fillStyle = 'rgb(0,55,120)';
        rtx.fillRect(ox + 38, 32, 52, 102);
      }
    }
  } else {
    // Each bay is a complete shop. A few printed objects behind the plate
    // glass give the frontage depth, even when the walker stands at the sill.
    const shops = [
      { sign: 'BOOKS', paint: '#334b46', stock: ['#895844', '#bf9c63', '#53635a', '#904b3c'] },
      { sign: 'TEAS', paint: '#733e36', stock: ['#b6a16b', '#89553c', '#68785a', '#ba7e5d'] },
      { sign: 'HATS', paint: '#4c4c58', stock: ['#705744', '#473d34', '#a0865e', '#574438'] },
      { sign: 'PRINTS', paint: '#314755', stock: ['#bba27e', '#cbb995', '#af9973', '#c7b497'] },
    ];
    shops.forEach(({ sign, paint, stock }, b) => {
      const ox = b * 128;
      // Use the painted sign's old spacing pattern to vary the wares. This
      // keeps the procedural street layout independent of the new artwork.
      const stockWidths = [];
      for (let x = 14 + Math.random() * 8; x < 108;) {
        const width = rnd(6, 16);
        stockWidths.push(width);
        x += width + rnd(4, 9);
      }
      ctx.save();
      ctx.translate(ox, 0);
      ctx.fillStyle = paint;
      ctx.fillRect(0, 0, 128, CH);
      ctx.strokeStyle = '#b99d69';
      ctx.lineWidth = 1;
      ctx.strokeRect(4.5, 4.5, 119, 27);
      ctx.fillStyle = '#f1dc9e';
      ctx.font = 'bold 22px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText(sign, 64, 26, 98);
      ctx.fillStyle = '#b59d6f';
      ctx.fillRect(0, 34, 128, 2);
      ctx.fillRect(2, 39, 1, 112);
      ctx.fillRect(124, 39, 1, 112);

      const interior = ctx.createLinearGradient(0, 42, 0, 134);
      interior.addColorStop(0, '#414745');
      interior.addColorStop(0.36, '#282f2e');
      interior.addColorStop(1, '#5e4c3e');
      ctx.fillStyle = interior;
      ctx.fillRect(8, 41, 112, 93);
      for (const shelf of [89, 124]) {
        ctx.fillStyle = '#b09163';
        ctx.fillRect(9, shelf, 73, 3);
        ctx.fillStyle = '#332c27';
        ctx.fillRect(9, shelf + 3, 73, 3);
        if (sign === 'BOOKS') {
          for (let i = 0; i < 9; i++) {
            const h = stockWidths[i % stockWidths.length] + 3 + (shelf + i) % 4;
            const x = 12 + i * 7;
            ctx.fillStyle = stock[i % 4];
            ctx.fillRect(x, shelf - h, 6, h);
            ctx.fillStyle = '#cdb388';
            ctx.fillRect(x + 1, shelf - h + 3, 4, 1);
          }
        } else {
          for (let i = 0; i < 3; i++) {
            const x = 13 + 22 * i;
            ctx.fillStyle = stock[(i + Math.floor(stockWidths[i]) + shelf) % 4];
            if (sign === 'TEAS') {
              ctx.fillRect(x + 1, shelf - 16, 15, 16);
              ctx.fillStyle = '#d6bd8c';
              ctx.fillRect(x, shelf - 17, 17, 2);
              ctx.fillRect(x + 3, shelf - 11, 11, 7);
            } else if (sign === 'HATS') {
              ctx.fillRect(x + 4, shelf - 13, 11, 9);
              ctx.beginPath();
              ctx.ellipse(x + 9.5, shelf - 3.5, 10, 3, 0, 0, Math.PI * 2);
              ctx.fill();
            } else {
              ctx.fillRect(x, shelf - 20, 16, 20);
              ctx.fillStyle = '#626e6a';
              ctx.fillRect(x + 2, shelf - 17, 12, 8);
              ctx.fillStyle = '#846d54';
              ctx.fillRect(x + 3, shelf - 6, 9, 1);
            }
          }
        }
      }
      const glass = ctx.createLinearGradient(8, 46, 85, 123);
      glass.addColorStop(0, '#b8c9c55c');
      glass.addColorStop(0.38, '#adbac21c');
      glass.addColorStop(0.39, '#d6d9cd40');
      glass.addColorStop(0.51, '#b3c7c31a');
      glass.addColorStop(1, '#8aafa70b');
      ctx.fillStyle = glass;
      ctx.fillRect(8, 42, 73, 91);
      // A paneled door with a brass pull and separate transom.
      ctx.fillStyle = '#292d2b';
      ctx.fillRect(84, 41, 35, 115);
      ctx.fillStyle = '#838c82';
      ctx.fillRect(87, 44, 29, 11);
      ctx.fillStyle = '#535d57';
      ctx.fillRect(88, 60, 27, 58);
      ctx.strokeStyle = '#968360';
      ctx.strokeRect(88.5, 125.5, 26, 24);
      ctx.fillStyle = '#ceb483';
      ctx.fillRect(110, 108, 2.5, 10);
      ctx.fillStyle = paint;
      ctx.fillRect(7, 57, 74, 3);
      for (const x of [21, 36, 51, 66]) ctx.fillRect(x, 41, 2, 17);
      ctx.strokeStyle = '#ab9268';
      ctx.strokeRect(9.5, 139.5, 70, 12);
      ctx.restore();
      btx.fillStyle = '#414141';
      btx.fillRect(ox + 8, 41, 73, 93);
      btx.fillRect(ox + 84, 41, 35, 115);
      rtx.fillStyle = 'rgb(0,78,56)';
      rtx.fillRect(ox + 8, 42, 73, 91);
      rtx.fillRect(ox + 88, 60, 27, 58);
    });
  }
  // The party walls and rear wall share the unlettered fifth bay.
  ctx.fillStyle = '#9d816c';
  ctx.fillRect(512, 0, 128, CH);
  btx.fillStyle = '#808080';
  btx.fillRect(512, 0, 128, CH);
  for (let y = 0; y < CH; y += 16) {
    ctx.fillStyle = y % 32 ? '#796352' : '#816b59';
    ctx.fillRect(512, y, 128, 1.5);
    btx.fillStyle = '#636363';
    btx.fillRect(512, y, 128, 1.5);
    for (let x = 512 + y % 32; x < CW; x += 32) {
      ctx.fillRect(x, y, 1.5, 16);
      btx.fillRect(x, y, 1.5, 16);
    }
  }
  // Soot under the beltcourse and splash staining at the pavement edge.
  const grime = ctx.createLinearGradient(0, 0, 0, CH);
  grime.addColorStop(0, 'rgba(39,27,21,.46)');
  grime.addColorStop(.12, 'rgba(39,27,21,0)');
  grime.addColorStop(.73, 'rgba(39,27,21,0)');
  grime.addColorStop(1, 'rgba(35,29,23,.53)');
  ctx.fillStyle = grime;
  ctx.fillRect(0, 0, CW, CH);
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  const bump = new THREE.CanvasTexture(bv);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  const rough = new THREE.CanvasTexture(rv);
  rough.wrapS = rough.wrapT = THREE.RepeatWrapping;
  return { map, bump, rough };
}
const groundMats = { row: masonryMat(makeGroundMaps('row')), shop: masonryMat(makeGroundMaps('shop')) };
const groundGeos = { row: [], shop: [] };

// striped canvas awnings
function makeAwningMat(c1, c2) {
  const [cv, ctx] = canvas2d(64, 64);
  for (let x = 0; x < 64; x += 16) {
    ctx.fillStyle = c1;
    ctx.fillRect(x, 0, 8, 64);
    ctx.fillStyle = c2;
    ctx.fillRect(x + 8, 0, 8, 64);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return new THREE.MeshLambertMaterial({ map: tex });
}
const awnMats = [makeAwningMat('#9c3a2e', '#e3d7b9'), makeAwningMat('#41584a', '#e3d7b9')];
const awnGeos = [[], []];
const facadeGeos = FACADES.map(() => []);
const trimGeos = [];  // cornices, chimneys, stoops — one dark material
const tankGeos = [];  // rooftop water tanks
const ROOF_TONES = [0x57514a, 0x7f7466, 0x6b6a66]; // tar, tin, slate
const roofGeos = ROOF_TONES.map(() => []);

// Scale a box's UVs so the texture shows `bays` bays wide and `floors`
// floors high; faces order is +x, -x, +y, -y, +z, -z (4 verts each).
function uvBox(geo, baysW, baysD, floors) {
  const uv = geo.attributes.uv;
  const reps = [
    [baysD / TEX_BAYS, floors / TEX_FLOORS],
    [baysD / TEX_BAYS, floors / TEX_FLOORS],
    [0.01, 0.01], [0.01, 0.01],
    [baysW / TEX_BAYS, floors / TEX_FLOORS],
    [baysW / TEX_BAYS, floors / TEX_FLOORS],
  ];
  for (let f = 0; f < 6; f++) {
    for (let v = 4 * f; v < 4 * f + 4; v++) {
      uv.setXY(v, uv.getX(v) * reps[f][0], uv.getY(v) * reps[f][1]);
    }
  }
  return geo;
}

// On a box the sides are +x, -x, +y, -y, +z, -z. Map the entrance
// only to its street wall; inset the sampling bounds to exclude adjacent art.
const FRONT_SIDE = { east: 0, west: 1, south: 4, north: 5 };
function groundFloorBox(w, d, kind, face, bay) {
  const geo = new THREE.BoxGeometry(w, FLOOR_H, d);
  const uv = geo.attributes.uv;
  const frontSpan = face === 'east' || face === 'west' ? d : w;
  const frontBays = kind === 'row' && frontSpan >= 3.1 ? 2 : 1;
  for (let i = 0; i < uv.count; i++) {
    const entrance = Math.floor(i / 4) === FRONT_SIDE[face];
    const first = entrance ? bay : 4, count = entrance ? frontBays : 1;
    uv.setX(i, (first + 0.012 + uv.getX(i) * (count - 0.024)) / 5);
  }
  return geo;
}

function facadeBox(x, z, w, d, floors, yBase = 0) {
  const h = floors * FLOOR_H;
  const geo = uvBox(
    new THREE.BoxGeometry(w, h, d),
    Math.max(1, Math.round(w / BAY_W)),
    Math.max(1, Math.round(d / BAY_W)),
    floors
  );
  geo.translate(x, yBase + h / 2, z);
  return geo;
}

function canStand(x, z, w, d) {
  const corners = [
    [x - w / 2, z - d / 2], [x + w / 2, z - d / 2],
    [x - w / 2, z + d / 2], [x + w / 2, z + d / 2],
  ];
  if (!corners.every(([cx, cz]) => pointInPoly(cx, cz))) return false;
  if (corners.some(([cx, cz]) => inClearZone(cx, cz)) || inClearZone(x, z)) return false;
  if (z > 13 && (nearDowntownPath(x, z) || corners.some(([cx, cz]) => nearDowntownPath(cx, cz)))) return false;
  return true;
}

function addBuilding(x, z, w, d, floors, pi, { stoop = false, tank = 'auto', ground = 'row', face = 'south' } = {}) {
  if (!canStand(x, z, w, d)) return false;
  const h = floors * FLOOR_H;
  // Room for the chase camera's near plane when its centreline grazes a
  // facade. These boxes replace triangle queries against every city block.
  buildingCameraBoxes.push(new THREE.Box3(
    new THREE.Vector3(x - w / 2 - 0.46, -0.5, z - d / 2 - 0.46),
    new THREE.Vector3(x + w / 2 + 0.46, h + 0.6, z + d / 2 + 0.46)
  ));
  const baysW = Math.max(1, Math.round(w / BAY_W));
  // street level: door bays or a glazed shopfront
  const lot = Math.abs(Math.round(x * 17 + z * 31));
  const shop = ground === 'shop';
  const firstBay = shop ? lot % TEX_BAYS : (lot % 2) * 2;
  const gGeo = groundFloorBox(w, d, ground, face, firstBay);
  gGeo.translate(x, FLOOR_H / 2, z);
  groundGeos[ground].push(gGeo);
  // upper floors
  if (floors > 1) {
    facadeGeos[pi].push(facadeBox(x, z, w, d, floors - 1, FLOOR_H));
    const belt = new THREE.BoxGeometry(w + 0.24, 0.22, d + 0.24); // beltcourse
    belt.translate(x, FLOOR_H + 0.04, z);
    trimGeos.push(belt);
  }
  const angle = { north: Math.PI, south: 0, east: Math.PI / 2, west: -Math.PI / 2 }[face];
  const sideEntrance = face === 'east' || face === 'west';
  const frontage = sideEntrance ? d : w;
  const wall = (sideEntrance ? w : d) / 2;
  // Local x runs across the entrance and local z points out to the street.
  const facingBox = (batch, width, height, depth, across, y, out, slope = 0) => {
    const geo = new THREE.BoxGeometry(width, height, depth);
    geo.rotateX(slope);
    geo.translate(across, y, wall + out);
    geo.rotateY(angle);
    geo.translate(x, 0, z);
    batch.push(geo);
    return geo;
  };
  const trimBox = (width, height, depth, cx, cy, cz) => {
    const geo = new THREE.BoxGeometry(width, height, depth);
    geo.translate(cx, cy, cz);
    trimGeos.push(geo);
  };
  // The striped canvas ends in a vertical valance, below the shop sign.
  if (shop && Math.random() < 0.5) {
    const span = Math.min(frontage - 0.25, 3.5);
    const cloth = awnGeos[Math.random() < 0.5 ? 0 : 1];
    const awning = facingBox(cloth, span, 0.07, 1.05, 0, 2.35, 0.42, 0.42);
    awning.computeBoundingBox();
    buildingCameraBoxes.push(awning.boundingBox.clone().expandByVector(new THREE.Vector3(0.24, 0.06, 0.24)));
    facingBox(cloth, span, 0.17, 0.04, 0, 2.07, 0.9);
  }
  // Fire balconies run along the street face above the shop or stoop.
  if (z > 13 && frontage >= 3 && lot % 5 === 0 && floors >= 3) {
    const span = Math.min(frontage - 0.65, 2.6);
    for (let floor = 1; floor < floors; floor++) {
      const y = floor * FLOOR_H + 0.55;
      facingBox(trimGeos, span, 0.09, 0.63, 0, y, 0.31);
      facingBox(trimGeos, span, 0.055, 0.055, 0, y + 0.67, 0.61);
      for (let post = 0; post <= 6; post++) {
        facingBox(trimGeos, 0.035, 0.66, 0.035, span * (post / 6 - 0.5), y + 0.34, 0.61);
      }
      if (floor < floors - 1) {
        const ladderX = span * 0.28;
        for (const dx of [-0.17, 0.17]) facingBox(trimGeos, 0.04, FLOOR_H, 0.04, ladderX + dx, y + FLOOR_H / 2, 0.61);
        for (let rung = 1; rung < 8; rung++) facingBox(trimGeos, 0.34, 0.035, 0.04, ladderX, y + rung * FLOOR_H / 8, 0.61);
      }
    }
  }
  // heavy Italianate cornice, and above it the roof itself — tar, tin or
  // slate — so the city reads as a roofscape from the chart
  trimBox(w + 0.17, 0.25, d + 0.17, x, h - 0.11, z);
  trimBox(w + 0.48, 0.2, d + 0.48, x, h + 0.19, z);
  if (lot % 3 === 0) {
    for (let i = 0; i < baysW * 2; i++) {
      facingBox(trimGeos, 0.13, 0.3, 0.22, frontage * ((i + 0.5) / (baysW * 2) - 0.5), h - 0.05, 0.12);
    }
  }
  const roof = new THREE.BoxGeometry(w - 0.2, 0.16, d - 0.2);
  roof.translate(x, h + 0.34, z);
  roofGeos[Math.floor(Math.random() * roofGeos.length)].push(roof);
  // chimneys
  const nCh = Math.floor(Math.random() * 3);
  for (let c = 0; c < nCh; c++) {
    const chimneyX = x + (Math.random() - 0.5) * (w - 0.8);
    const chimneyZ = z + (Math.random() - 0.5) * (d - 0.8);
    const height = 0.68 + (lot % 4) * 0.14;
    trimBox(0.38, height, 0.38, chimneyX, h + 0.4 + height / 2, chimneyZ);
    trimBox(0.49, 0.12, 0.49, chimneyX, h + 0.4 + height, chimneyZ);
  }
  // high stoop on the street side
  if (stoop && Math.random() < 0.55) {
    const front = face === 'north' ? -1 : 1;
    const sx = x - front * w / 4, sz = z + (d / 2 + 0.42) * front;
    for (let step = 0; step < 3; step++) {
      const height = 0.6 - step * 0.2;
      trimBox(1.1, height, 0.3, sx, height / 2, sz + (step - 1) * 0.3 * front);
    }
    addCollider(sx, sz, 1.1, 0.9, 0.05); // it reaches out past the housefront's own collider
  }
  // wooden water tank on the taller blocks
  if ((tank === 'auto' && floors >= 3 && Math.random() < 0.15) || tank === true) {
    const tx = x + (Math.random() - 0.5) * (w - 1.6), tz = z + (Math.random() - 0.5) * (d - 1.6);
    const base = new THREE.BoxGeometry(1.5, 0.5, 1.5);
    base.translate(tx, h + 0.55, tz);
    trimGeos.push(base);
    const drum = new THREE.CylinderGeometry(0.62, 0.68, 1.2, 9);
    drum.translate(tx, h + 1.4, tz);
    tankGeos.push(drum);
    for (const [radius, y] of [[0.68, 0.98], [0.66, 1.4], [0.645, 1.82]]) {
      const hoop = new THREE.CylinderGeometry(radius, radius, 0.047, 9, 1, true);
      hoop.translate(tx, h + y, tz);
      trimGeos.push(hoop);
    }
    const cap = new THREE.ConeGeometry(0.74, 0.5, 9);
    cap.translate(tx, h + 2.25, tz);
    tankGeos.push(cap);
  }
  addCollider(x, z, w, d, 0.5);
  return true;
}

// A city block is shallow in this compressed chart. Give each lot the
// depth of the block instead of squeezing two back-to-back towers onto it.
const MIN_LOT = 3.1;
const streetLots = [];
const reservedLots = [
  ...CLEAR_RECTS,
  { x0: EL_X - 4, x1: EL_X + 4, z0: -110, z1: 2 },
  { x0: -17.5, x1: -12.5, z0: 34, z1: 45.5 }, // Trinity's nave and steeple
  { x0: 5, x1: 11, z0: 31, z1: 37 }, // Pulitzer's World Building
  { x0: -28, x1: -24, z0: -59, z1: -53 }, // the two parish churches
  { x0: 14, x1: 18, z0: -19, z1: -13 },
];
function addStreetBuilding(x, z, w, d, requestedFloors, pi, options) {
  if (Math.min(w, d) < MIN_LOT) return;
  const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2;
  const overlaps = r => x0 < r.x1 && x1 > r.x0 && z0 < r.z1 && z1 > r.z0;
  if (reservedLots.some(overlaps) || streetLots.some(overlaps)) return;
  if (CLEAR_CIRCLES.some(c => {
    const dx = Math.max(x0 - c.x, 0, c.x - x1);
    const dz = Math.max(z0 - c.z, 0, c.z - z1);
    return dx * dx + dz * dz < c.r * c.r;
  })) return;
  // A dry apron around all four corners leaves room for a cornice, awning
  // and walking space. No portion of a rejected parcel is built separately.
  const shore = Math.min(shoreDistance(x0, z0), shoreDistance(x0, z1),
    shoreDistance(x1, z0), shoreDistance(x1, z1));
  if (shore < 1.2) return;
  const floors = Math.min(requestedFloors, shore < 6 ? 2 : 4,
    Math.floor(3.15 * Math.min(w, d) / FLOOR_H));
  if (addBuilding(x, z, w, d, floors, pi, options)) {
    streetLots.push({ x, z, w, d, floors, x0, x1, z0, z1, face: options.face, ground: options.ground });
  }
}
for (let ai = 0; ai < AVENUES.length - 1; ai++) {
  for (let si = 0; si < STREETS.length - 1; si++) {
    const x0 = AVENUES[ai] + AVENUE_HALF + WALK_W;
    const x1 = AVENUES[ai + 1] - AVENUE_HALF - WALK_W;
    const z0 = STREETS[si + 1] + STREET_HALF + WALK_W;
    const z1 = STREETS[si] - STREET_HALF - WALK_W;
    const passage = 0.16, depth = z1 - z0;
    // Share the available frontage up front. There is never a leftover
    // sliver to cap with several floors at the end of a row.
    const split = x1 - x0 >= MIN_LOT * 2 + passage && Math.random() < 0.82;
    const cut = split ? rnd(x0 + MIN_LOT, x1 - MIN_LOT - passage) : x1;
    const lots = split ? [[x0, cut], [cut + passage, x1]] : [[x0, x1]];
    for (const [left, right] of lots) {
      const face = Math.random() < 0.5 ? 'north' : 'south';
      const shop = Math.random() < 0.48;
      addStreetBuilding((left + right) / 2, (z0 + z1) / 2, right - left, depth,
        3 + Math.floor(Math.random() * 2), Math.floor(Math.random() * ROW_FACADES),
        { face, ground: shop ? 'shop' : 'row', stoop: !shop });
    }
  }
}

// Older walk-ups follow Broadway, Pearl and Wall streets. Their shop doors
// face the road they stand on, including along the diagonal stretches.
for (const path of DOWNTOWN_PATHS) {
  for (let i = 1; i < path.length; i++) {
    const [ax, az] = path[i - 1], [bx, bz] = path[i];
    const length = Math.hypot(bx - ax, bz - az);
    for (const side of [-1, 1]) {
      const nx = side * (az - bz) / length, nz = side * (bx - ax) / length;
      const face = Math.abs(nx) > Math.abs(nz) ? (nx > 0 ? 'west' : 'east') : (nz > 0 ? 'north' : 'south');
      for (let run = 3.5; run < length - 2.5; run += 4.9) {
        const w = rnd(3.2, 4.6), d = rnd(3.2, 4.6);
        const setback = 2.95 + (Math.abs(nx) * w + Math.abs(nz) * d) / 2;
        const x = ax + (bx - ax) * run / length + nx * setback;
        const z = az + (bz - az) * run / length + nz * setback;
        if (z - d / 2 < STREETS[0] + STREET_HALF + WALK_W) continue;
        addStreetBuilding(x, z, w, d, 2 + Math.floor(Math.random() * 3),
          Math.floor(Math.random() * ROW_FACADES), { face, ground: Math.random() < 0.65 ? 'shop' : 'row' });
      }
    }
  }
}

// A windowed landmark block: the facade texture on the upper floors and,
// optionally, a shopfront or rowhouse ground floor. Both meshes occlude the
// camera; the upper one is returned so callers can hang ornament off it.
function landmarkBox(w, floors, d, pi, x, z, { ground = null, yBase = 0, face = 'south' } = {}) {
  let y = yBase, upper = floors;
  if (ground) {
    const g = groundFloorBox(w, d, ground, face, 0);
    g.translate(x, y + FLOOR_H / 2, z);
    const gm = new THREE.Mesh(g, groundMats[ground]);
    gm.castShadow = gm.receiveShadow = true;
    scene.add(gm);
    occluders.push(gm);
    y += FLOOR_H;
    upper -= 1;
  }
  const m = new THREE.Mesh(facadeBox(x, z, w, d, upper, y), facadeMats[pi]);
  m.castShadow = m.receiveShadow = true;
  scene.add(m);
  occluders.push(m);
  return m;
}

// Trinity Church (its spire ruled the skyline until 1890).
{
  const tx = -15, tz = 40;
  const brownstone = 0x6b5240;
  const nave = box(4, 9, 6.5, brownstone, tx, 4.5, tz + 1.5);
  nave.castShadow = true;
  const towerT = box(2.6, 17, 2.6, brownstone, tx, 8.5, tz - 2.6);
  towerT.castShadow = true;
  const spireT = new THREE.Mesh(new THREE.ConeGeometry(1.9, 9, 8), lambert(brownstone));
  spireT.position.set(tx, 21.5, tz - 2.6);
  spireT.castShadow = true;
  scene.add(spireT);
  addCollider(tx, tz, 4.5, 11);
  occluders.push(nave, towerT);
}
// The New York World (Pulitzer) Building, 1890 — its gilded dome brand new.
{
  const wx = 8, wz = 34;
  if (addBuilding(wx, wz, 5, 5, 9, 4, { ground: 'shop', tank: false })) {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.9, 2.2, 12), lambert(0xb59478));
    drum.position.set(wx, 28.5, wz);
    drum.castShadow = true;
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(1.75, 14, 10),
      new THREE.MeshPhongMaterial({ color: COLORS.gold, emissive: 0x4a3a0c, shininess: 90 })
    );
    dome.position.set(wx, 30.4, wz);
    dome.scale.y = 1.25;
    dome.castShadow = true;
    scene.add(drum, dome);
  }
}
// Two parish churches uptown.
for (const [cx, cz] of [[-26, -56], [16, -16]]) {
  if (!canStand(cx, cz, 3.6, 5.5)) continue;
  const body = box(3.6, 7.5, 5.5, 0x8d8474, cx, 3.75, cz);
  body.castShadow = true;
  const sp = new THREE.Mesh(new THREE.ConeGeometry(1.5, 6.5, 4), lambert(0x77705f));
  sp.position.set(cx, 10.7, cz - 1);
  sp.castShadow = true;
  scene.add(sp);
  addCollider(cx, cz, 3.6, 5.5);
  occluders.push(body);
}

/* ---------------- landmarks of Melville's New York ----------------
   Everything here stood within his lifetime (by September 1891). */

const landmarkLabels = [];
const chartLabelsEl = document.getElementById('chart-labels');
// `range` is how far away the name fades in on foot — harbor landmarks
// are visible from the Battery, so theirs reach across the water.
// On foot the name is a sprite in the scene. From the chart's altitude a
// sprite would be shrunk so far that its mipmaps blur the ink into the
// halo, so there each name is set as HTML type pinned over its landmark.
function landmarkLabel(text, x, y, z, range = 34, chart = {}) {
  const cv = document.createElement('canvas');
  const font = `500 84px 'EB Garamond', Georgia, serif`;
  let ctx = cv.getContext('2d');
  ctx.font = font;
  if ('letterSpacing' in ctx) ctx.letterSpacing = '12px';
  // size the canvas to the text (resizing resets context state)
  const w = Math.ceil(Math.max(440, (ctx.measureText(text).width || 960) + 96));
  cv.width = w;
  cv.height = 160;
  ctx = cv.getContext('2d');
  const draw = () => {
    ctx.clearRect(0, 0, w, 160);
    ctx.font = font;
    if ('letterSpacing' in ctx) ctx.letterSpacing = '12px';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 18;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(239,230,208,0.85)';
    ctx.strokeText(text, w / 2, 84);
    ctx.fillStyle = 'rgba(43,38,32,0.95)';
    ctx.fillText(text, w / 2, 84);
  };
  draw();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  labelRedraws.push({ tex, draw });
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  sprite.renderOrder = 5;
  sprite.position.set(x, y, z);
  const sh = 2.03, sw = sh * (w / 160);
  sprite.scale.set(sw, sh, 1);
  scene.add(sprite);
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'chart-label';
  el.textContent = text;
  chartLabelsEl.appendChild(el);
  // chart.dx / chart.dz nudge the label in chart view so the downtown
  // cluster does not pile up; on foot every label sits over its landmark.
  // elW is the HTML label's width, measured the first time the chart shows.
  landmarkLabels.push({ sprite, el, elW: 0, x, y, z, range, cdx: chart.dx || 0, cdz: chart.dz || 0 });
  return { sprite, el };
}

// Every landmark is tappable — in the street or from the chart — and
// opens a short history card. The label (sprite or chart type) and an
// invisible volume around the structure all catch the tap.
const tapTargets = [];
function landmarkInfo(name, year, blurb, x, z, labelY, { range = 34, w = 8, h = 0, d = 8, chart = {} } = {}) {
  const { sprite, el } = landmarkLabel(year ? `${name} · ${year}` : name, x, labelY, z, range, chart);
  const info = { name, year, blurb };
  sprite.userData.landmark = info;
  tapTargets.push(sprite);
  el.addEventListener('click', () => { if (!state.modal) openLandmarkCard(info); });
  releasePointerFocus(el);
  const hitH = h || labelY;
  const hit = new THREE.Mesh(new THREE.BoxGeometry(w, hitH, d), new THREE.MeshBasicMaterial());
  hit.visible = false; // never drawn; the raycaster still finds hidden meshes
  hit.position.set(x, hitH / 2, z);
  hit.userData.landmark = info;
  scene.add(hit);
  tapTargets.push(hit);
}

// Coursed sandstone wraps the curved fronts of the old harbor forts.
// The small, deep gun ports and the landing depot's tall windows give
// their round walls quite different faces from across the water.
function fortWall(radius, height, depot = false) {
  const bays = 16, width = 1024;
  const [canvas, ctx] = canvas2d(width, 256);
  ctx.scale(width / (bays * 128), 1);
  const stones = depot
    ? ['#a77758', '#ad8063', '#b18466', '#a57a5c', '#ad7c5d']
    : ['#a48770', '#ad8c73', '#9f806b', '#ae9179', '#ac8670'];
  ctx.fillStyle = depot ? '#765a4d' : '#736256';
  ctx.fillRect(0, 0, bays * 128, 256);
  for (let row = 0; row < 16; row++) {
    for (let col = -1; col < bays * 4; col++) {
      const x = col * 32 + (row % 2) * 16;
      ctx.fillStyle = stones[(row * 7 + (col + 16) % 16 * 3) % stones.length];
      ctx.fillRect(x + 1, row * 16 + 1, 31, 15);
    }
  }
  for (let bay = 0; bay < bays; bay++) {
    const x = bay * 128 + 64;
    for (const y of depot ? [120] : [56, 134, 209]) {
      const gateway = bay === 3 && (depot || y === 209);
      const r = gateway ? 41 : depot ? 28 : 18;
      const h = gateway ? 256 - y : depot ? 79 : 19;
      ctx.beginPath();
      ctx.arc(x, y, r, Math.PI, 2 * Math.PI);
      ctx.lineTo(x + r, y + h);
      ctx.lineTo(x - r, y + h);
      ctx.closePath();
      ctx.fillStyle = depot ? '#35494a' : '#423b36';
      ctx.fill();
      ctx.strokeStyle = depot ? '#dac2a0' : '#ceb397';
      ctx.lineWidth = depot ? 6 : 4;
      ctx.stroke();
      if (gateway) {
        ctx.fillStyle = '#423a30';
        ctx.fillRect(x - r + 3, y + 4, r * 2 - 6, h);
        ctx.fillStyle = '#8a7560';
        ctx.fillRect(x - 1, y + 4, 2, h);
      } else if (depot) {
        ctx.fillStyle = '#bdad92';
        ctx.fillRect(x - 2, y - r, 4, h + r);
        ctx.fillRect(x - r, y, 2 * r, 4);
        ctx.fillRect(x - r, y + 35, 2 * r, 4);
      }
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.anisotropy = 4;
  return new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, height, 32, 1, true),
    new THREE.MeshLambertMaterial({ map })
  );
}

// The Statue of Liberty (1886) — five years old, her copper still brown.
{
  const lx = LIBERTY.x, lz = LIBERTY.z;
  const island = landSlab(OUTER_LAND.bedloes, 1.6, -0.8);
  island.material = manhattan.material[0];
  scaleUV(island.geometry, 3.8, 3.6);
  // the star-shaped ramparts of Fort Wood
  const starPts = [];
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    const rad = i % 2 === 0 ? 6 : 4;
    starPts.push(new THREE.Vector2(Math.cos(a) * rad, Math.sin(a) * rad));
  }
  const starGeo = new THREE.ExtrudeGeometry(new THREE.Shape(starPts), { depth: 2.2, bevelEnabled: false });
  starGeo.rotateX(Math.PI / 2);
  const star = new THREE.Mesh(starGeo, lambert(0xa39782));
  star.position.set(lx, 2.2, lz);
  star.castShadow = star.receiveShadow = true;
  scene.add(star);
  roundColliders.push({ x: lx, z: lz, r: 6.4 }); // the walk goes round the ramparts
  parkGreen(new THREE.CircleGeometry(8.3, 28), lx, lz); // on a collar of lawn
  // The observation gallery is recessed between two projecting cornices.
  box(5.7, 1.3, 5.7, 0xa89c85, lx, 2.85, lz);
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(2.9, 3.7, 6.1, 4), lambert(0xbcad96));
  ped.rotation.y = Math.PI / 4;
  ped.position.set(lx, 6.55, lz);
  ped.castShadow = true;
  scene.add(ped);
  occluders.push(star, ped);
  box(5.55, 0.3, 5.55, 0xd1c2a9, lx, 3.65, lz);
  box(5.0, 0.35, 5.0, 0xd1c2a9, lx, 9.55, lz);
  box(3.85, 1.55, 3.85, 0x655f53, lx, 10.42, lz);
  for (const side of [-1, 1]) {
    for (const offset of [-1.98, -0.66, 0.66, 1.98]) {
      box(0.38, 1.5, 0.38, 0xc2b6a0, lx + offset, 10.43, lz + side * 1.98);
      if (Math.abs(offset) < 1) {
        box(0.38, 1.5, 0.38, 0xc2b6a0, lx + side * 1.98, 10.43, lz + offset);
      }
    }
  }
  box(4.9, 0.45, 4.9, 0xd1c2a9, lx, 11.36, lz);
  box(4.42, 0.32, 4.42, 0xa89d86, lx, 11.7, lz);
  box(4.05, 1.3, 4.05, 0xb7a88f, lx, 12.5, lz);

  // Model the copper sheet as a folded surface. The ridges spiral over the
  // hip and straighten out toward the hem where the heavy fabric drops.
  const fig = new THREE.Group();
  const copper = new THREE.MeshStandardMaterial({ color: 0x88654e, roughness: 0.69, metalness: 0.32, envMapIntensity: 0.8 });
  const part = (geo, x, y, z, rx = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, copper);
    m.position.set(x, y, z);
    m.rotation.set(rx, 0, rz);
    m.castShadow = true;
    fig.add(m);
    return m;
  };
  const outline = [
    [0.05, 1.95], [0.24, 2.02], [1.1, 1.94], [3.2, 1.8],
    [5.3, 1.57], [6.6, 1.48], [7.7, 1.25], [8.2, 1.16],
    [9.25, 1.38], [10.4, 1.48], [10.95, 1.25], [11.23, 0.8],
  ];
  const robe = new THREE.LatheGeometry(outline.map(([y, r]) => new THREE.Vector2(r, y)), 72);
  const vertices = robe.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i);
    const a = Math.atan2(x, z);
    const fold = Math.cos(12 * a + y * (0.18 + 0.05 * y));
    const shoulder = Math.max(0, (y - 7) / 4.3);
    vertices.setXYZ(i, x * (1 + 0.085 * fold) - 0.16 * Math.sin(y / 3),
      y + shoulder * (0.32 * Math.sin(a) + 0.15 * Math.cos(2 * a)),
      z * (0.81 + 0.075 * fold) + 0.27 * Math.sin(y / 5));
  }
  robe.computeVertexNormals();
  part(robe, 0, 0, 0);
  // The mantle hangs in nested catenary folds over the front of the gown.
  for (let i = 0; i < 4; i++) {
    const a = new THREE.Vector3(-1.12 + i * 0.06, 10.95 - i * 0.42, 0.64);
    const b = new THREE.Vector3(0.34, 8.72 - i * 0.56, 1.36);
    const c = new THREE.Vector3(1.23, 8.94 - i * 0.4, 0.48);
    const fold = new THREE.QuadraticBezierCurve3(a, b, c);
    part(new THREE.TubeGeometry(fold, 12, 0.14 - i * 0.012, 5, false), 0, 0, 0);
  }
  const head = part(new THREE.SphereGeometry(0.76, 14, 12), 0.05, 12.16, 0.18);
  head.scale.set(0.97, 1.24, 0.94);
  part(new THREE.CylinderGeometry(0.4, 0.53, 0.91, 10), 0.02, 11.43, 0.18);
  const nose = part(new THREE.ConeGeometry(0.23, 0.59, 5), 0.05, 12.1, 0.85, 0.19);
  nose.scale.z = 1.28;
  for (const side of [-1, 1]) {
    const brow = part(new THREE.SphereGeometry(0.22, 7, 5), 0.05 + side * 0.27, 12.32, 0.78, 0, side * 0.09);
    brow.scale.set(1.04, 0.38, 0.62);
  }
  const hair = part(new THREE.SphereGeometry(0.79, 16, 10), 0.04, 12.31, -0.02);
  hair.scale.set(1, 1.12, 0.87);
  const band = part(new THREE.CylinderGeometry(0.79, 0.82, 0.25, 18), 0.05, 12.62, 0.14, -0.12);
  band.scale.z = 0.96;
  for (let i = 0; i < 7; i++) {
    const a = (i / 6 - 0.5) * Math.PI * 1.56;
    const dir = new THREE.Vector3(Math.sin(a), 0.53 + 0.15 * Math.cos(a), Math.cos(a)).normalize();
    const ray = part(new THREE.ConeGeometry(0.17, 1.24, 6),
      0.05 + Math.sin(a) * 0.67 + dir.x * 0.55, 12.66 + dir.y * 0.55,
      0.14 + Math.cos(a) * 0.64 + dir.z * 0.55);
    ray.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  }
  // The bent left arm gathers the tablet against her side. The right arm
  // emerges from an open sleeve and ends in the lantern's flared balcony.
  part(new THREE.CylinderGeometry(0.44, 0.57, 2.2, 10), 1.25, 9.95, 0.37, 0.24, 0.23);
  part(new THREE.CylinderGeometry(0.31, 0.43, 1.83, 10), 1.58, 9.64, 0.96, 0.71, -0.24);
  const tablet = part(new THREE.BoxGeometry(1.25, 2.63, 0.44), 1.48, 10.45, 1.04, -0.18, -0.3);
  tablet.rotation.y = -0.35;
  const hand = part(new THREE.SphereGeometry(0.34, 10, 8), 1.58, 10.08, 1.47);
  hand.scale.set(0.85, 1.24, 0.77);
  part(new THREE.CylinderGeometry(0.8, 0.52, 1.72, 12), -1.15, 11.15, 0.3, 0.17, 0.41);
  part(new THREE.CylinderGeometry(0.31, 0.46, 4.55, 12), -1.94, 13.76, 0.85, 0.18, 0.22);
  part(new THREE.SphereGeometry(0.38, 10, 8), -2.43, 15.92, 1.26);
  part(new THREE.CylinderGeometry(0.2, 0.16, 1.34, 10), -2.47, 15.97, 1.25);
  part(new THREE.CylinderGeometry(0.65, 0.23, 0.48, 14), -2.47, 16.64, 1.25);
  const balcony = part(new THREE.TorusGeometry(0.61, 0.065, 6, 18), -2.47, 17.12, 1.25, Math.PI / 2);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    part(new THREE.CylinderGeometry(0.045, 0.045, 0.33, 5),
      balcony.position.x + 0.6 * Math.cos(a), 17, balcony.position.z + 0.6 * Math.sin(a));
  }
  const flame = new THREE.LatheGeometry([
    new THREE.Vector2(0.16, 0), new THREE.Vector2(0.4, 0.27), new THREE.Vector2(0.38, 0.65),
    new THREE.Vector2(0.21, 1.06), new THREE.Vector2(0, 1.54),
  ], 12);
  for (let i = 0; i < flame.attributes.position.count; i++) {
    const y = flame.attributes.position.getY(i);
    flame.attributes.position.setX(i, flame.attributes.position.getX(i) + 0.27 * y * y - 0.15 * y);
  }
  flame.computeVertexNormals();
  const lamp = new THREE.Mesh(flame, new THREE.MeshStandardMaterial({
    color: 0xedb964, roughness: 0.45, metalness: 0.4, emissive: 0x6e380d,
  }));
  lamp.position.set(-2.47, 16.88, 1.25);
  fig.add(lamp);
  fig.position.set(lx, 13.15, lz);
  fig.rotation.y = Math.PI / 4; // facing the harbor mouth
  scene.add(fig);
  landmarkInfo('Statue of Liberty', 1886,
    `Bartholdi's colossus was dedicated on October 28, 1886, when Melville was
     67 — in his day her copper still gleamed brown, not green; the patina came
     decades later. The old sailor's harbor of square-riggers now had a new
     light at its gate.`,
    lx, lz, 33.5, { range: 70, w: 12, h: 31, d: 12 });
}

// Governors Island with round Castle Williams (1811).
{
  const shore = extrudeLand([
    [26.2, 104], [27.4, 101.7], [30.5, 100.6], [34.5, 101.6],
    [37.7, 102.1], [39.5, 104.6], [39.1, 108.1], [36.4, 109.9],
    [31.8, 110.3], [28.1, 109.3], [26.3, 107.1],
  ], 0xadb094, 0xa3967f);
  shore.position.y = 0.2;
  tree(36.4, 106.7, 0.52);
  tree(37.6, 104.9, 0.64);
  const fort = fortWall(3.95, 4.15);
  fort.position.set(31, 2.275, 105);
  fort.castShadow = true;
  scene.add(fort);
  const rim = new THREE.Mesh(new THREE.RingGeometry(2.7, 4.04, 32), lambert(0xada28b));
  rim.rotation.x = -Math.PI / 2;
  rim.position.set(31, 4.35, 105);
  const court = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 2.7, 4.15, 32, 1, true), lambert(0x826c59, { side: THREE.BackSide }));
  court.position.copy(fort.position);
  scene.add(rim, court);
  const parapet = new THREE.Mesh(new THREE.LatheGeometry([
    new THREE.Vector2(3.95, 0), new THREE.Vector2(3.99, 0.25),
    new THREE.Vector2(3.78, 0.25), new THREE.Vector2(3.78, 0),
  ], 32), lambert(0x9c8a73));
  parapet.position.set(31, 4.35, 105);
  scene.add(parapet);
  landmarkInfo('Governors Island', 1811,
    `Round Castle Williams (1811) guarded the harbor from Governors Island,
     an army post throughout Melville's lifetime, across the Buttermilk
     Channel from Brooklyn. With Castle Clinton at the Battery it formed the
     harbor's old stone defenses.`,
    33, 106, 10, { range: 58, w: 13, h: 8, d: 8 });
}

// City Hall (1812) in its park.
{
  // its lawn lies between the hall's front and Wall Street, short of
  // Federal Hall's steps on the far side of the street
  parkGreen(new THREE.CircleGeometry(2.2, 20).scale(2.3, 1, 1), 3, 46.6);
  tree(0.4, 46.4, 0.8);
  tree(6, 46.9, 0.9);
  landmarkBox(10, 3, 6, 6, 2, 52); // marble, three tall storeys
  box(10.6, 0.6, 6.6, 0xc7bda5, 2, 9.3, 52);
  box(3.6, 3, 3.6, 0xded6c2, 2, 10.8, 52); // attic pavilion
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.4, 2.2, 10), lambert(0xd5ccb6));
  drum.position.set(2, 13.4, 52);
  const cupola = new THREE.Mesh(new THREE.SphereGeometry(1.3, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), lambert(0xb3a479));
  cupola.position.set(2, 14.5, 52);
  scene.add(drum, cupola);
  addCollider(2, 52, 10, 6);
  landmarkInfo('City Hall', 1812,
    `The marble French-Renaissance City Hall opened in 1812, seven years
     before Melville was born downtown by the Battery, on Pearl Street. In 1865
     Lincoln lay in state under its rotunda while the city he had carried
     filed past.`,
    2, 52, 18, { w: 10, h: 16, d: 6 });
}

// Federal Hall (1842), Washington's statue (1883) on its steps.
{
  const fx = -2, fz = 37.2; // the foot of its steps meets Wall Street's kerb
  box(8, 1.8, 6.4, 0xcfc8b4, fx, 0.9, fz);                 // plinth
  box(8.4, 1.2, 2.2, 0xc2bba6, fx, 0.6, fz + 3.9);         // steps
  const cella = box(7.6, 5.6, 4.4, 0xcfc8b4, fx, 4.6, fz - 0.8);
  cella.castShadow = true;
  for (let i = -2; i <= 2; i++) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 5, 8), lambert(0xd8d1bd));
    col.position.set(fx + i * 1.5, 4.3, fz + 1.7);
    col.castShadow = true;
    scene.add(col);
  }
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.25, 2.2, 4), lambert(0xcfc8b4));
  ped.rotation.y = Math.PI / 4;
  ped.position.set(fx, 2.9, fz + 4);
  const gw = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.48, 2.1, 7), lambert(0x3a4138));
  gw.position.set(fx, 5.05, fz + 4);
  const gwHead = new THREE.Mesh(new THREE.SphereGeometry(0.29, 8, 6), lambert(0x3a4138));
  gwHead.position.set(fx, 6.35, fz + 4);
  scene.add(ped, gw, gwHead);
  // pediment
  const shape = new THREE.Shape([
    new THREE.Vector2(-4.1, 0), new THREE.Vector2(4.1, 0), new THREE.Vector2(0, 1.9),
  ]);
  const pedi = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 1.3, bevelEnabled: false }), lambert(0xd8d1bd));
  pedi.position.set(fx, 6.8, fz + 0.6);
  pedi.castShadow = true;
  scene.add(pedi);
  addCollider(fx, fz, 8, 6.4);
  addCollider(fx, fz + 3.9, 8.4, 2.2, 0.3); // the steps, and Washington on them
  occluders.push(cella);
  landmarkInfo('Federal Hall', 1842,
    `On this Wall Street corner Washington took the first presidential oath
     in 1789; J. Q. A. Ward's bronze of him was set on the steps in 1883.
     The Greek Revival building itself served as the Custom House until
     1862 — the very service in which Melville later spent nineteen years —
     and then as the Sub-Treasury, its vaults full of gold.`,
    fx, fz, 12, { w: 8.4, h: 9.5, d: 7, chart: { dz: 2 } });
}

// The Tribune Building (1875) — tall brick, clock tower over Park Row.
{
  const tx = 12.5, tz = 44;
  landmarkBox(5, 6, 5, 1, tx, tz, { ground: 'shop', face: 'north' }); // red brick, six storeys
  box(5.5, 0.6, 5.5, 0x5e3026, tx, 18.3, tz);
  landmarkBox(2.8, 2, 2.8, 1, tx, tz, { yBase: 18.6 }); // the clock tower
  const clock = new THREE.Mesh(new THREE.CircleGeometry(0.7, 14), new THREE.MeshBasicMaterial({ color: 0xefe6d0 }));
  clock.position.set(tx, 23.8, tz + 1.42);
  scene.add(clock);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(2.2, 3.2, 4), lambert(0x4a3a30));
  cap.rotation.y = Math.PI / 4;
  cap.position.set(tx, 26.2, tz);
  cap.castShadow = true;
  scene.add(cap);
  addCollider(tx, tz, 5, 5);
  landmarkInfo('Tribune Building', 1875,
    `Richard Morris Hunt's brick clock tower for Horace Greeley's New-York
     Tribune was one of the first elevator towers in the world — at 260 feet
     it loomed over Newspaper Row, where every great daily watched City Hall
     across the park.`,
    tx, tz, 31, { w: 5.5, h: 29, d: 5.5, chart: { dx: 8 } });
}

// The Western Union Telegraph Building (1875) on lower Broadway.
{
  const wx = -1.5, wz = 57;
  landmarkBox(5.5, 5, 5, 4, wx, wz, { ground: 'shop', face: 'west' }); // granite, five storeys
  box(6, 0.6, 5.5, 0x53453a, wx, 15.3, wz);
  const mansard = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 3.2, 3.4, 4), lambert(0x3f3630));
  mansard.rotation.y = Math.PI / 4;
  mansard.position.set(wx, 17.3, wz);
  mansard.castShadow = true;
  scene.add(mansard);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.6, 5), lambert(0x33302c));
  pole.position.set(wx, 20.8, wz);
  scene.add(pole);
  addCollider(wx, wz, 5.5, 5);
  landmarkInfo('Western Union Building', 1875,
    `George B. Post's ten-storey telegraph palace on Broadway was, with the
     Tribune, the city's first true skyscraper. Every day at noon a time-ball
     dropped from its mast so the harbor's ships — and the customs men on
     the piers — could set their chronometers.`,
    wx, wz, 24.5, { w: 6, h: 22, d: 5.5, chart: { dx: -6, dz: 4 } });
}

// Cooper Union (1859), in whose Great Hall Lincoln spoke in 1860.
{
  const cx = 19, cz = -4;
  landmarkBox(6, 4, 8, 0, cx, cz); // brownstone, four storeys
  box(6.5, 0.7, 8.5, 0x52382b, cx, 12.35, cz);
  for (let i = -1; i <= 1; i++) { // round-arched bays hinted with piers
    box(0.6, 11.5, 0.35, 0x7d5a46, cx + i * 2, 5.75, cz + 4.05, scene, false);
  }
  addCollider(cx, cz, 6, 8);
  landmarkInfo('Cooper Union', 1859,
    `Peter Cooper's free college of art and science, brownstone over an
     iron frame. In its Great Hall in February 1860 an Illinois lawyer named
     Lincoln gave the speech — “right makes might” — that carried him toward
     the presidency.`,
    cx, cz, 16.5, { w: 6.5, h: 13.5, d: 8.5 });
}

// Union Square (1839), with the equestrian Washington of 1856.
{
  parkGreen(new THREE.PlaneGeometry(16, 5.6), -2, -40); // fills its block; 14th and 17th run past
  for (let i = 0; i < 7; i++) {
    const tx2 = -9 + Math.random() * 14, tz2 = -42.4 + Math.random() * 4.8;
    if (Math.hypot(tx2 + 2, tz2 + 40) > 2.6) tree(tx2, tz2, 0.7 + Math.random() * 0.5);
  }
  const bronze = lambert(0x3a4138);
  box(3, 2.2, 2, 0xb9ad97, -2, 1.2, -40); // pedestal
  const washington = draftHorse(true);
  washington.position.set(-2, 2.3, -40);
  scene.add(washington);
  const rider = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 1.05, 7), bronze);
  rider.position.set(-2, 4.35, -40.12);
  const riderHead = new THREE.Mesh(new THREE.SphereGeometry(0.18, 7, 6), bronze);
  riderHead.position.set(-2, 5.0, -40.12);
  for (const side of [-1, 1]) {
    box(.16, .79, .21, 0x3a4138, -2 + side * .36, 3.76, -40.03).rotation.x = -.2;
    box(.13, .13, .82, 0x3a4138, -2 + side * .2, 4.53, -39.75).rotation.x = side * .35;
  }
  scene.add(rider, riderHead);
  addCollider(-2, -40, 3, 2);
  landmarkInfo('Union Square', 1839,
    `The first of the great squares on Melville's walks uptown. Henry Kirke
     Brown's equestrian Washington (1856) — the city's oldest outdoor
     statue — marks where New Yorkers met the general on Evacuation Day,
     1783.`,
    -2, -40, 9, { w: 6, h: 6.5, d: 5 });
}

// The Fifth Avenue Hotel (1859), white marble, facing Madison Square.
{
  const hx = -17, hz = -76;
  landmarkBox(7, 5, 5.5, 6, hx, hz, { ground: 'shop', face: 'east' }); // white marble over an arcaded base
  box(7.5, 0.7, 6, 0xcdc4ab, hx, 15.35, hz);
  box(7.1, 0.4, 5.7, 0xb9ad97, hx, 3.2, hz);   // beltcourse
  const flag = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3, 5), lambert(0x33302c));
  flag.position.set(hx + 2.6, 17.2, hz + 1.8);
  scene.add(flag);
  addCollider(hx, hz, 7, 5.5);
  landmarkInfo('Fifth Avenue Hotel', 1859,
    `Amos Eno's white-marble palace on Madison Square — mocked as “Eno's
     Folly,” then the most celebrated hotel in America, with the first
     passenger elevator in any hotel. Princes, presidents, and the
     Republican bosses of the Gilded Age held court a block from Melville's
     front door.`,
    hx, hz, 20, { w: 7.5, h: 17, d: 6, chart: { dx: -6 } });
}

// Info for the landmarks that were already on the island.
landmarkInfo('Trinity Church', 1846,
  `Richard Upjohn's brownstone Gothic spire was the tallest thing in New
   York for most of Melville's life — mariners steered by it, and its bells
   rang over Wall Street. Alexander Hamilton lies in its churchyard.`,
  -15, 40, 28, { w: 7, h: 26, d: 12, chart: { dx: -4 } });
landmarkInfo('Brooklyn Bridge', 1883,
  `The Roeblings' “eighth wonder” opened in May 1883, its towers taller
   than anything but Trinity's spire. The old sailor saw the age of sail
   framed in steel cable — ships passed beneath a roadway in the sky.`,
  45.5, 52.2, 25, { w: 55, h: 23, d: 17 });
landmarkInfo('Castle Garden', null,
  `Built as a fort before the War of 1812, then the concert hall where all
   New York heard Jenny Lind in 1850, and from 1855 to 1890 the landing
   depot where eight million immigrants first touched America.`,
  CASTLE_GARDEN.x, CASTLE_GARDEN.z, 9.5, { w: 9, h: 7, d: 9 });
landmarkInfo('Madison Square Garden', 1890,
  `Stanford White's colossal amphitheater of yellow brick and terra cotta
   opened in 1890, its arcaded tower the second-tallest thing in the city.
   Saint-Gaudens's gilded Diana was hoisted to its top in 1891 — see site
   No. 5 for her story.`,
  2, -84, 41, { w: 14, h: 37, d: 12 });
landmarkInfo('The World Building', 1890,
  `Joseph Pulitzer's gold-domed tower on Park Row — at 309 feet the
   tallest building in New York when it opened in 1890, the year before
   Melville died. From its dome you could see forty miles of the harbor
   he had sailed out of as a boy.`,
  8, 34, 35.5, { w: 6, h: 33, d: 6 });

// Merge and add the city.
const trimMat = lambert(0x4a4039);
const tankMat = lambert(0x8a6f4d);
facadeGeos.forEach((geos, i) => {
  if (!geos.length) return;
  const mesh = new THREE.Mesh(mergeGeometries(geos, false), facadeMats[i]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);
});
for (const k of ['row', 'shop']) {
  if (!groundGeos[k].length) continue;
  const mesh = new THREE.Mesh(mergeGeometries(groundGeos[k], false), groundMats[k]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);
}
awnGeos.forEach((geos, i) => {
  if (!geos.length) return;
  const mesh = new THREE.Mesh(mergeGeometries(geos, false), awnMats[i]);
  mesh.castShadow = true;
  scene.add(mesh);
});
if (trimGeos.length) {
  const mesh = new THREE.Mesh(mergeGeometries(trimGeos, false), trimMat);
  mesh.castShadow = true;
  scene.add(mesh);
}
if (tankGeos.length) {
  const mesh = new THREE.Mesh(mergeGeometries(tankGeos, false), tankMat);
  mesh.castShadow = true;
  scene.add(mesh);
}
roofGeos.forEach((geos, i) => {
  if (!geos.length) return;
  const mesh = new THREE.Mesh(mergeGeometries(geos, false), lambert(ROOF_TONES[i]));
  mesh.receiveShadow = true;
  scene.add(mesh);
});

/* ---------------- gas lamps ---------------- */
const lamps = [];
{
  const lampSpots = [];
  for (const x of AVENUES) {
    for (let z = -104; z <= 8; z += 16) {
      lampSpots.push([x + 1.7, z + 4], [x - 1.7, z - 4]);
    }
  }
  for (const [lx, lz] of lampSpots) {
    if (!pointInPoly(lx, lz) || inClearZone(lx, lz)) continue;
    if (Math.random() < 0.5) continue;
    lamps.push([lx, lz]);
    addCollider(lx, lz, 0.2, 0.2, 0.14);
  }

}

/* ---------------- street life ---------------- */

const wanderers = [];
function makeFigure(lady) {
  const g = new THREE.Group();
  // The fractional part of the wardrobe draw provides a separate skin tone.
  const draw = Math.random() * 5, style = Math.floor(draw);
  const palette = lady
    ? [0x773e50, 0x315c60, 0x4e5270, 0x965e45, 0x4f6247]
    : [0x374852, 0x634737, 0x4b5547, 0x515069, 0x674a40];
  const coat = palette[style], trim = [0xb78b63, 0xd8b58c, 0xb3aba2, 0xe0c396, 0xbb9c78][style];
  const skin = [0xd3a383, 0x9e6c50, 0xdfb597, 0xb58063][Math.floor((draw - style) * 4)];
  const dark = 0x3b3934, hair = [0x594334, 0x3d302a, 0x78604b, 0x4e3830, 0x705546][style];
  function part(geo, color, x, y, z) {
    const mesh = new THREE.Mesh(geo, lambert(color));
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    g.add(mesh);
    return mesh;
  }
  function oval(color, x, y, z, rx, ry, rz) {
    const mesh = part(new THREE.SphereGeometry(1, 8, 6), color, x, y, z);
    mesh.scale.set(rx, ry, rz);
    return mesh;
  }
  function cloth(profile, color, z, depth) {
    const points = profile.map(([r, y]) => new THREE.Vector2(r, y));
    const mesh = part(new THREE.LatheGeometry(points, 10), color, 0, 0, z);
    mesh.scale.z = depth;
    return mesh;
  }
  function limb(color, from, to, top, bottom) {
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
    const axis = a.clone().sub(b);
    const mesh = part(new THREE.CylinderGeometry(top, bottom, axis.length(), 7), color,
      (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize());
  }

  const shoulder = lady ? 2.23 : 2.45, head = shoulder + 0.43;
  for (const side of [-1, 1]) {
    const x = side * 0.185, step = side * 0.13;
    limb(dark, [x, 1.36, 0], [x, 0.76, step], 0.165, 0.135);
    limb(dark, [x, 0.78, step], [x, 0.19, step * 1.7], 0.134, 0.105);
    oval(0x3b302b, x, 0.14, step * 1.7 + 0.09, 0.14, 0.13, 0.245);
  }
  if (lady) {
    // A gathered walking skirt with a contrasting hem, a rear bustle
    // and a fitted jacket above the high waist.
    cloth([[0, 0.22], [0.68, 0.22], [0.69, 0.33], [0.55, 0.79],
      [0.44, 1.24], [0.31, 1.59]], coat, -0.045, 0.87);
    cloth([[0.667, 0.36], [0.649, 0.42]], trim, -0.045, 0.88);
    const bustle = oval(coat, 0, 1.17, -0.25, 0.43, 0.44, 0.22);
    bustle.rotation.x = -0.23;
    cloth([[0.44, 1.42], [0.31, 1.57], [0.30, 1.69], [0.41, 2.08],
      [0.40, 2.20], [0.17, 2.33]], coat, 0, 0.72);
    cloth([[0.318, 1.57], [0.314, 1.66]], trim, 0, 0.75);
  } else {
    cloth([[0.48, 1.06], [0.50, 1.17], [0.36, 1.72], [0.40, 2.17],
      [0.47, 2.39], [0.41, 2.49], [0.19, 2.58]], coat, 0, 0.72);
    // A cream shirt front, a cravat and a pair of folded lapels.
    function panel(color, points) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
      const [a, b, c] = points;
      const facing = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      geo.setIndex(facing >= 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]);
      geo.computeVertexNormals();
      part(geo, color, 0, 0, 0);
    }
    panel(0xddd1b9, [[-0.15, 2.52, 0.307], [-0.105, 2.38, 0.355],
      [0.105, 2.38, 0.355], [0.15, 2.52, 0.307]]);
    panel(0xddd1b9, [[-0.105, 2.38, 0.355], [-0.01, 2.12, 0.31],
      [0.01, 2.12, 0.31], [0.105, 2.38, 0.355]]);
    panel(0x784643, [[-0.044, 2.48, 0.335], [-0.025, 2.37, 0.366],
      [0.026, 2.37, 0.366], [0.044, 2.48, 0.335]]);
    for (const side of [-1, 1]) {
      panel(dark, [[side * 0.21, 2.53, 0.218], [side * 0.29, 2.43, 0.28],
        [side * 0.195, 2.36, 0.323], [side * 0.04, 2.09, 0.30]]);
    }
  }
  limb(skin, [0, head - 0.2, 0], [0, shoulder + 0.04, 0], 0.12, 0.13);
  cloth([[0.18, shoulder + 0.045], [0.15, shoulder + 0.155]], 0xe3d7c1, 0, 0.88);
  oval(lady ? trim : 0x884c42, 0, shoulder + 0.07, 0.13, 0.105, 0.078, 0.06);
  for (const side of [-1, 1]) {
    const stride = side * 0.17;
    const elbow = [side * 0.47, shoulder - 0.46, -stride];
    const wrist = [side * 0.45, shoulder - 0.76, 0.09 - stride];
    oval(coat, side * 0.355, shoulder - 0.08, 0, lady ? 0.19 : 0.155, 0.20, 0.16);
    limb(coat, [side * 0.37, shoulder - 0.06, 0], elbow, 0.148, 0.115);
    limb(coat, elbow, wrist, 0.115, 0.089);
    oval(skin, wrist[0], wrist[1] - 0.055, wrist[2], 0.09, 0.125, 0.087);
  }

  oval(skin, 0, head, 0.014, 0.25, 0.31, 0.235);
  oval(hair, 0, head + 0.045, -0.105, 0.254, 0.29, 0.174);
  oval(skin, 0, head - 0.006, 0.228, 0.049, 0.072, 0.048);
  oval(0x986951, 0, head - 0.117, 0.226, 0.045, 0.009, 0.01);
  for (const side of [-1, 1]) {
    oval(hair, side * 0.098, head + 0.069, 0.217, 0.021, 0.018, 0.016);
  }
  if (lady) {
    oval(hair, 0, head - 0.015, -0.264, 0.16, 0.162, 0.14);
    const brim = oval(trim, 0, head + 0.213, -0.035, 0.39, 0.062, 0.365);
    brim.rotation.x = -0.14;
    oval(coat, 0, head + 0.283, -0.082, 0.255, 0.177, 0.255);
    const feather = oval(trim, 0.18, head + 0.342, -0.10, 0.06, 0.18, 0.042);
    feather.rotation.z = -0.89;
  } else {
    cloth([[0, head + 0.206], [0.397, head + 0.206], [0.405, head + 0.252], [0, head + 0.252]],
      dark, -0.012, 0.94);
    if (style % 2 === 0) {
      cloth([[0.268, head + 0.247], [0.257, head + 0.60], [0, head + 0.60]], dark, -0.012, 0.94);
    } else {
      oval(dark, 0, head + 0.29, -0.012, 0.27, 0.23, 0.25);
    }
    cloth([[0.274, head + 0.265], [0.272, head + 0.33]], coat, -0.012, 0.95);
  }
  g.scale.setScalar(0.52);
  g.userData.wardrobe = { lady, coat, skin, dark };
  scene.add(g);
  return g;
}
{
  const usable = aveSegs.filter((a) => a.z1 - a.z0 > 30);
  for (let i = 0; i < 9 && usable.length; i++) {
    const a = usable[Math.floor(Math.random() * usable.length)];
    // along the kerb: the housefronts' colliders reach out over the
    // sidewalk itself, and a figure set walking there is stopped at the
    // first wall and never gets anywhere
    const lane = Math.random() < 0.5 ? -1.15 : 1.15;
    wanderers.push({
      g: makeFigure(Math.random() < 0.4),
      x: a.x + lane,
      z0: a.z0 + 3,
      z1: a.z1 - 3,
      z: rnd(a.z0 + 3, a.z1 - 3),
      dir: Math.random() < 0.5 ? 1 : -1,
      speed: rnd(1.1, 2.3),
      ph: Math.random() * 6,
    });
  }
}

// Across several blocks a pedestrian is only a few pixels wide. Match
// the hat, coat and gait with a light silhouette at that distance.
function pedestrianLOD(figure) {
  const { lady, coat, skin, dark } = figure.userData.wardrobe;
  const far = new THREE.Group();
  for (const side of [-1, 1]) box(.25, 1.25, .32, dark, side * .18, .625, side * .14, far);
  const hem = lady ? .22 : 1.06, shoulder = lady ? 2.23 : 2.45;
  const cloth = new THREE.Mesh(new THREE.CylinderGeometry(.43, lady ? .7 : .52, shoulder - hem, 7), lambert(coat));
  cloth.position.y = (hem + shoulder) / 2;
  cloth.castShadow = true;
  far.add(cloth);
  box(.54, .63, .52, skin, 0, shoulder + .39, 0, far);
  box(.9, .14, .9, dark, 0, shoulder + .68, 0, far);
  box(.65, .34, .66, dark, 0, shoulder + .89, 0, far);
  far.scale.copy(figure.scale);
  bake(far);
  const lod = new THREE.LOD();
  lod.addLevel(figure, 0);
  lod.addLevel(far, 46, 0.1);
  scene.add(lod);
  return lod;
}

// Parked delivery wagons, horses dozing in their traces.
function wagon(x, z) {
  const g = new THREE.Group();
  const bed = box(1.5, 0.45, 3.1, 0x6e5234, 0, 1.05, 0, g);
  bed.castShadow = true;
  box(1.5, 0.55, 0.16, 0x5d4429, 0, 1.55, 1.45, g);  // seat back
  box(1.4, 0.12, 0.6, 0x5d4429, 0, 1.4, 1.1, g);     // bench
  for (const [wx, wz, r] of [[-0.84, -1.0, 0.58], [0.84, -1.0, 0.58], [-0.84, 1.15, 0.45], [0.84, 1.15, 0.45]]) {
    g.add(wagonWheel(wx, wz, r, box));
  }
  for (const sx of [-.5, .5]) {
    box(.085, .085, 2.43, 0x5d4429, sx, 1.04, 2.72, g); // shafts
    box(.09, .34, 2.95, 0x89613b, sx * 1.43, 1.36, 0, g);
  }
  for (const wz of [-1, 1.15]) box(1.7, .095, .11, 0x484239, 0, wz < 0 ? .58 : .45, wz, g);
  box(.64, .59, .82, 0xaa845b, -.27, 1.53, -.71, g);
  box(.55, .47, .72, 0x947047, .33, 1.48, -.51, g);
  const horse = draftHorse();
  horse.position.z = 3.6;
  g.add(horse);
  g.position.set(x, 0.055, z);
  scene.add(g);
  addCollider(x, z, 1.94, 3.12, 0.4);
  addCollider(x, z + 3.32, 1.12, 3.58, 0.4);
  buildingCameraBoxes.push(new THREE.Box3().setFromObject(g).expandByScalar(0.12));
  return g;
}
for (const [wx, wz] of [[-13, -44], [13, -20], [-1, -64]]) {
  if (isWalkable(wx, wz) && isWalkable(wx, wz + 4) && !inClearZone(wx, wz)) wagon(wx, wz);
}

/* ---------------- parks & trees ---------------- */

// a lawn: any flat geometry laid down in park green
function parkGreen(geo, x, z) {
  geo.rotateX(-Math.PI / 2);
  const { position, uv } = geo.attributes;
  for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i) / 6, position.getZ(i) / 6);
  const m = new THREE.Mesh(geo, grassMat);
  m.receiveShadow = true;
  m.position.set(x, 0.1, z);
  scene.add(m);
}

function tree(x, z, s = 1) {
  scene.add(parkTree(x, z, s));
  addCollider(x, z, 0.4 * s, 0.4 * s, 0.25);
}

// Slatted seats with iron end frames, set back from the paths so the
// original promenade and the approach to each marker stay clear.
function parkBench(x, z, angle) {
  const bench = new THREE.Group();
  const timber = 0x795943, iron = 0x364642;
  for (const side of [-0.78, 0.78]) {
    for (const foot of [-0.20, 0.20]) {
      box(0.085, 0.46, 0.09, iron, side, 0.28, foot, bench);
    }
    box(0.1, 0.075, 0.62, iron, side, 0.48, 0, bench);
    const back = box(0.085, 0.64, 0.08, iron, side, 0.77, -0.27, bench);
    back.rotation.x = -0.13;
    box(0.065, 0.065, 0.45, iron, side, 0.77, 0, bench);
    box(0.065, 0.29, 0.065, iron, side, 0.64, 0.17, bench);
  }
  for (const depth of [-0.2, -0.06, 0.08, 0.22]) box(1.88, 0.065, 0.11, timber, 0, 0.52, depth, bench);
  for (const y of [0.78, 0.96]) {
    const slat = box(1.88, 0.14, 0.055, timber, 0, y, -0.22 - (y - 0.78) * 0.13, bench);
    slat.rotation.x = -0.13;
  }
  bench.position.set(x, 0.08, z);
  bench.rotation.y = angle;
  scene.add(bench);
  addCollider(x, z, Math.abs(Math.cos(angle)) * 1.88 + Math.abs(Math.sin(angle)) * 0.6,
    Math.abs(Math.cos(angle)) * 0.6 + Math.abs(Math.sin(angle)) * 1.88, 0.14);
}

// Madison Square Park
{
  parkGreen(new THREE.PlaneGeometry(19.4, 10.4), -0.8, -74.3); // 23rd to 26th, over the cut street
  for (let i = 0; i < 11; i++) {
    const tx = -9.5 + Math.random() * 17.5;
    const tz = -78.6 + Math.random() * 8.6;
    if (Math.hypot(tx - (-4), tz - (-73)) > 3.2) tree(tx, tz, 0.8 + Math.random() * 0.5);
  }
}
// A gravel walk from Broadway divides the planted Battery green on the
// way to the landing. Keep each lawn inside the taper of the shoreline.
{
  function batteryLawn(outline) {
    const shape = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z)));
    const geo = new THREE.ShapeGeometry(shape);
    parkGreen(geo, 0, 0);
  }
  batteryLawn([[-13.5,86], [-8,82], [-2,81], [0.6,83], [-0.6,85], [-2.1,87.5],
    [-2.8,90], [-2.9,93.7], [-7.7,91.6], [-12.6,89.4]]);
  batteryLawn([[0,93.5], [0,90.5], [0.5,88.6], [1.8,85.8], [3.5,83.4], [5.6,83],
    [4.2,86.6], [2.9,88.4], [1.3,92.3]]);
  for (const [x, z, s] of [[-10.5,87.7,1.25], [-6.5,84.4,1.05], [-4.7,90.2,0.95], [3.5,85.1,0.94]]) {
    const inShot = distToSegment(x, z, OPENING_CAM.x, OPENING_CAM.z, LIBERTY.x, LIBERTY.z) < 3;
    if (!inShot) tree(x, z, s);
  }
}
// Benches face the harbor at the Battery and the footways around the parks.
parkBench(-5.8, 91.1, -0.32);
parkBench(-8.1, -70.1, 0);
parkBench(6.8, -70.1, 0);
parkBench(-8.6, -38.2, 0);
for (const [x, z] of [[-3.8, 86.8], [-6.8, -69.7], [5.5, -69.7]]) {
  lamps.push([x, z]);
  addCollider(x, z, 0.28, 0.28, 0.14);
}
// Castle Garden's sandstone walls carried a broad, low roof while it
// served as the landing depot. The last passengers landed here in 1890.
{
  const { x, z } = CASTLE_GARDEN;
  const walls = fortWall(4.38, 3.75, true);
  walls.position.set(x, 1.875, z);
  walls.castShadow = walls.receiveShadow = true;
  scene.add(walls);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(4.57, 1.75, 32), lambert(0x766c60));
  roof.position.set(x, 4.62, z);
  roof.castShadow = true;
  scene.add(roof);
  const eaves = new THREE.Mesh(new THREE.CylinderGeometry(4.58, 4.45, 0.22, 32), lambert(0xc4ac8c));
  eaves.position.set(x, 3.7, z);
  scene.add(eaves);
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.91, 0.94, 0.71, 12), lambert(0x675f51));
  lantern.position.set(x, 5.38, z);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(1.08, 0.55, 12), lambert(0x8c8270));
  cap.position.set(x, 5.99, z);
  scene.add(lantern, cap);
  roundColliders.push({ x, z, r: 5 });
  occluders.push(walls, roof);
}

/* ---------------- landmarks ---------------- */

// Melville's house, 104 E 26th St — brick row house on the north side of
// the street, its stoop stepping down onto the sidewalk.
{
  const hx = 18, hz = -88.5;
  landmarkBox(4.4, 3, 5, 1, hx, hz, { ground: 'row' }); // three storeys of red brick
  addCollider(hx, hz, 4.4, 5);
  box(4.9, 0.6, 5.5, 0x6e4a3a, hx, 9.25, hz); // cornice
  scene.add(houseEntrance(hx - 1.1, hz + 2.5, box, canvas2d));
  addCollider(hx - 1.1, hz + 3.1, 1.98, 1.2, 0.25);
}

// Madison Square Garden (1890) with its tower and the gilded Diana.
let diana;
{
  landmarkBox(17, 4, 9.5, 5, -4, -86.5); // yellow brick and terra cotta
  addCollider(-4, -86.5, 17, 9.5);
  box(17.6, 0.8, 10.1, 0xa9886a, -4, 12.4, -86.5);
  landmarkBox(4.6, 10, 4.6, 5, 2, -84); // the tower
  addCollider(2, -84, 4.6, 4.6);
  box(3.4, 3.2, 3.4, 0xb59478, 2, 31.6, -84); // loggia
  const cap = new THREE.Mesh(new THREE.ConeGeometry(2.2, 3, 8), lambert(0xa9886a));
  cap.position.set(2, 34.8, -84);
  cap.castShadow = true;
  scene.add(cap);
  // Diana, gilded, turning like a weathervane
  diana = new THREE.Group();
  const goldMat = new THREE.MeshPhongMaterial({ color: COLORS.gold, emissive: 0x6b5410, shininess: 100 });
  const bodyD = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 1.7, 6), goldMat);
  bodyD.position.y = 0.85;
  const headD = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 8), goldMat);
  headD.position.y = 1.95;
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.06, 6, 14, Math.PI), goldMat);
  bow.position.set(0.55, 1.25, 0);
  bow.rotation.z = Math.PI / 2;
  const arrow = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.5, 5), goldMat);
  arrow.position.set(0.55, 1.25, 0);
  arrow.rotation.x = Math.PI / 2;
  diana.add(bodyD, headD, bow, arrow);
  diana.position.set(2, 36.3, -84);
  scene.add(diana);
}

// The Third Avenue El: pillars, track, a station, and a little steam train.
// The train shuttles between the two ends of the line: it brakes into each
// terminus, stands a moment, and pulls out again behind its whistle.
let train, trainDir = -1, trainWay = 1, trainHalt = 0;
const TRAIN_NORTH = -99.3, TRAIN_SOUTH = -9.7, TRAIN_SPEED = 9, TRAIN_STAND = 3.5;
{
  const girder = 0x464c46, ironEdge = 0x697269, steel = 0x97998a;
  const railHeight = 6.68;
  const beam = (x1, y1, z1, x2, y2, z2, r, color, parent = scene) =>
    cylBetween(new THREE.Vector3(x1, y1, z1), new THREE.Vector3(x2, y2, z2), r, color, parent);

  // Open iron spans cast stripes of sunlight onto Third Avenue. Keep the
  // columns on their original footing so a walker can pass on either side.
  for (const side of [-1, 1]) {
    const x = EL_X + side * 1.55;
    for (const y of [5.48, 6.29]) box(0.22, 0.17, 109, girder, x, y, -54.5);
    for (let i = 0; i < 44; i++) {
      const z = -109 + i * 109 / 44;
      const rising = i % 2 === 0;
      beam(x, rising ? 5.53 : 6.25, z, x, rising ? 6.25 : 5.53, z + 109 / 44, 0.105, ironEdge);
    }
    box(0.115, 0.17, 109, steel, EL_X + side * 0.79, railHeight - 0.085, -54.5);
  }
  for (let z = -108.75; z < 0; z += 0.95) box(3.5, 0.16, 0.31, COLORS.woodDark, EL_X, 6.43, z);
  for (let z = -108; z <= 0; z += 10) {
    box(0.84, 0.33, 0.85, 0x8b8674, EL_X, 0.16, z);
    box(0.33, 5.25, 0.29, girder, EL_X, 2.96, z);
    for (const side of [-1, 1]) {
      box(0.59, 5.25, 0.12, ironEdge, EL_X, 2.96, z + side * 0.21);
      beam(EL_X, 4.02, z, EL_X + side * 1.62, 5.55, z, 0.14, girder);
    }
    box(3.75, 0.3, 0.62, ironEdge, EL_X, 5.52, z);
    addCollider(EL_X, z, 0.7, 0.7, 0.3);
  }

  // Timber platforms flank the open track. The canopy fascia carries a
  // painted station board, legible from the two sidewalks.
  const [signCanvas, signCtx] = canvas2d(512, 88);
  signCtx.fillStyle = '#253938';
  signCtx.fillRect(0, 0, 512, 88);
  signCtx.strokeStyle = '#caba91';
  signCtx.lineWidth = 3;
  signCtx.strokeRect(5, 5, 502, 78);
  signCtx.fillStyle = '#fff3d4';
  signCtx.font = 'bold 43px Georgia, serif';
  signCtx.textAlign = 'center';
  signCtx.textBaseline = 'middle';
  signCtx.fillText('THIRD AVENUE', 256, 46);
  const signTexture = new THREE.CanvasTexture(signCanvas);
  signTexture.colorSpace = THREE.SRGBColorSpace;
  signTexture.anisotropy = 4;
  const signMat = new THREE.MeshLambertMaterial({ map: signTexture });
  const stationZ = -58;
  for (const side of [-1, 1]) {
    const x = EL_X + side * 2.87, outer = EL_X + side * 3.78;
    box(2.05, 0.35, 12.5, 0x795d44, x, 6.75, stationZ);
    box(0.12, 0.14, 12.5, 0xe1cf9f, EL_X + side * 1.89, 6.93, stationZ);
    box(0.18, 0.27, 12.4, girder, outer, 6.48, stationZ);
    for (const dz of [-4.6, 0, 4.6]) {
      box(2.48, 0.22, 0.26, ironEdge, x - side * 0.14, 6.39, stationZ + dz);
      beam(EL_X + side * 1.55, 5.53, stationZ + dz, outer, 6.46, stationZ + dz, 0.13, girder);
      box(0.21, 2.74, 0.21, 0x53604e, outer, 8.29, stationZ + dz);
      beam(outer, 8.7, stationZ + dz, outer, 9.58, stationZ + dz + 0.95, 0.085, ironEdge);
      beam(outer, 8.7, stationZ + dz, outer, 9.58, stationZ + dz - 0.95, 0.085, ironEdge);
    }
    const roof = box(2.5, 0.17, 11.8, 0x566661, x, 9.7, stationZ);
    roof.rotation.z = side * -0.13;
    box(0.14, 0.25, 11.9, 0xbda981, outer + side * 0.26, 9.46, stationZ);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.9, 0.85), signMat);
    sign.rotation.y = side * Math.PI / 2;
    sign.position.set(outer + side * 0.31, 9.0, stationZ);
    scene.add(sign);
  }
  const stairRun = 5.3, stairFootX = EL_X - 8.15, stepCount = 18;
  for (let i = 0; i < stepCount; i++) {
    const x = stairFootX + stairRun * (i + 0.5) / stepCount;
    box(stairRun / stepCount + 0.025, 0.17, 1.52, 0x9c8162, x, (i + 1) * 6.92 / stepCount - 0.08, -55.2);
  }
  for (const side of [-1, 1]) {
    const z = -55.2 + side * 0.79;
    beam(stairFootX, 0.04, z, stairFootX + stairRun, 6.81, z, 0.14, girder);
    beam(stairFootX, 0.89, z, stairFootX + stairRun, 7.82, z, 0.07, ironEdge);
    for (const t of [0, 0.33, 0.67, 1]) {
      box(0.075, 1.02, 0.075, ironEdge, stairFootX + t * stairRun, 0.47 + t * 6.93, z);
    }
  }
  addCollider(EL_X - 6.4, -55.2, 3.6, 1.8, 0.3);

  // A short tank engine with a cab, saddle tanks, drivers and brass
  // fittings. The stack stays directly under the existing smoke emitter.
  train = new THREE.Group();
  const paint = 0x344943, brass = 0xaf9057, iron = 0x333b39, glazing = 0x9ba99a;
  function drum(radius, length, x, y, z, color, axis) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 12), lambert(color));
    if (axis === 'x') m.rotation.z = Math.PI / 2;
    if (axis === 'z') m.rotation.x = Math.PI / 2;
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    train.add(m);
  }
  function wheels(z, radius) {
    const y = railHeight + radius;
    for (const side of [-1, 1]) {
      drum(radius, 0.16, side * 0.8, y, z, iron, 'x');
      drum(radius * 0.57, 0.03, side * 0.896, y, z, 0x726f61, 'x');
    }
  }
  box(2.03, 0.22, 4.8, iron, 0, 7.43, 6.89, train);
  drum(0.6, 2.65, 0, 8.11, 7.76, iron, 'z');
  drum(0.62, 0.12, 0, 8.11, 9.1, 0x656a62, 'z');
  drum(0.51, 0.08, 0, 8.11, 9.19, iron, 'z');
  drum(0.15, 0.035, 0, 8.11, 9.24, brass, 'z');
  for (const y of [7.96, 8.26]) box(0.24, 0.06, 0.08, 0x77786b, 0.33, y, 9.24, train);
  box(2.06, 0.17, 0.15, 0x815144, 0, 7.38, 9.27, train);
  box(0.26, 0.18, 0.39, iron, 0, 7.24, 9.27, train);
  for (const z of [7.13, 8.04]) drum(0.614, 0.065, 0, 8.11, z, brass, 'z');
  for (const side of [-1, 1]) {
    box(0.36, 0.66, 2.27, paint, side * 0.71, 7.85, 7.3, train);
    box(0.038, 0.05, 2.2, brass, side * 0.906, 8.06, 7.3, train);
  }
  box(1.73, 0.83, 1.55, paint, 0, 7.96, 5.59, train);
  box(1.74, 0.78, 0.12, paint, 0, 8.76, 6.29, train);
  for (const x of [-0.8, 0.8]) {
    for (const z of [4.9, 6.28]) box(0.12, 0.85, 0.11, 0x64563e, x, 8.81, z, train);
    box(0.46, 0.49, 0.04, glazing, x * 0.65, 8.8, 6.36, train);
    box(0.075, 0.075, 1.78, brass, x * 0.92, 8.4, 7.82, train);
  }
  box(2.14, 0.17, 1.9, 0x494c46, 0, 9.28, 5.59, train);
  drum(0.24, 0.48, 0, 8.79, 7.14, brass, 'y');
  drum(0.22, 1.17, 0, 9.23, 8.3, iron, 'y');
  drum(0.32, 0.15, 0, 9.88, 8.3, 0x534f46, 'y');
  drum(0.24, 0.29, 0, 8.87, 8.94, brass, 'z');
  drum(0.178, 0.03, 0, 8.87, 9.1, 0xf8e5a7, 'z');
  for (const z of [5.2, 6.84, 7.89, 8.9]) wheels(z, z > 8.5 ? 0.28 : 0.43);
  for (const side of [-1, 1]) box(0.09, 0.13, 2.72, 0x9c9581, side * 0.96, 7.03, 6.59, train);

  // Paired wood coaches with open end platforms, clerestory roofs and
  // individual sash windows, all baked with the engine as one moving body.
  for (const z of [0.6, -6.07]) {
    box(2.06, 0.19, 6.55, iron, 0, 7.32, z, train);
    for (const dz of [-2.03, -1.4, 1.4, 2.03]) wheels(z + dz, 0.31);
    box(1.98, 1.5, 5.43, paint, 0, 8.14, z, train);
    for (const side of [-1, 1]) {
      box(0.033, 0.06, 5.46, brass, side * 1.002, 8.04, z, train);
      for (let i = 0; i < 7; i++) {
        const wz = z + (i - 3) * 0.73;
        box(0.036, 0.57, 0.58, glazing, side * 1.006, 8.46, wz, train);
        box(0.045, 0.047, 0.6, 0x756643, side * 1.013, 8.53, wz, train);
      }
      for (const dz of [-2.97, 2.97]) {
        box(0.065, 1.49, 0.065, brass, side * 0.92, 8.13, z + dz, train);
      }
    }
    box(2.19, 0.18, 6.34, 0x706b59, 0, 8.97, z, train);
    box(1.25, 0.24, 4.98, 0x53635a, 0, 9.16, z, train);
    box(1.45, 0.105, 5.2, 0xb6a987, 0, 9.33, z, train);
  }
  train.position.set(EL_X, 0, -20);
  train.rotation.y = Math.PI;
  scene.add(train);
}

let bridgeCameraMesh;

// Brooklyn Bridge, 1883. The granite portals open through the towers;
// four suspension cables and the diagonal stays share their saddles.
{
  const bridge = new THREE.Group();
  bridge.position.set(19, 0, 46);
  bridge.rotation.y = -Math.atan2(10, 43);
  scene.add(bridge);
  const length = 55, deckY = 7.6, saddleY = 20.5;
  const west = 11.6, east = 38.1;
  const cameraSolids = [];
  const anchorWalls = new Set();
  bridge.updateMatrixWorld(true);
  // Counterclockwise points in bridge coordinates. Offset the edge planes
  // by the same body clearance used on the city's other masonry.
  function solidFootprint(cx, outline) {
    const points = outline.map(([u, v]) => bridge.localToWorld(new THREE.Vector3(cx + u, 0, v)));
    const planes = points.map((p, i) => {
      const q = points[(i + 1) % points.length];
      const len = Math.hypot(q.x - p.x, q.z - p.z);
      const nx = (q.z - p.z) / len, nz = (p.x - q.x) / len;
      return { nx, nz, limit: nx * p.x + nz * p.z + 0.7 };
    });
    convexColliders.push(planes);
  }
  const granite = 0x9b8e79, coping = 0xc6b9a1, iron = 0x43545a;
  const chunk = (w, h, d, shade, x, y, z) => box(w, h, d, shade, x, y, z, bridge);

  const [stoneCanvas, stoneCtx] = canvas2d(256, 192);
  stoneCtx.fillStyle = '#827864';
  stoneCtx.fillRect(0, 0, 256, 192);
  const blocks = ['#b1a38a', '#ad9f87', '#b7aa93', '#a99d86', '#b9ad98'];
  for (let row = 0; row < 8; row++) {
    for (let col = -1; col < 4; col++) {
      const x = col * 64 + (row % 2) * 32, y = row * 24;
      stoneCtx.fillStyle = blocks[((col + 1) * 7 + row * 3) % blocks.length];
      stoneCtx.fillRect(x + 1, y + 1, 63, 23);
      stoneCtx.fillStyle = '#d2c4a9';
      stoneCtx.fillRect(x + 1, y + 1, 62, 1);
    }
  }
  const stoneMap = new THREE.CanvasTexture(stoneCanvas);
  stoneMap.colorSpace = THREE.SRGBColorSpace;
  stoneMap.wrapS = stoneMap.wrapT = THREE.RepeatWrapping;
  stoneMap.repeat.set(0.2, 0.31);
  stoneMap.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const towerStone = new THREE.MeshLambertMaterial({map: stoneMap});
  // Lay the same-sized courses around the towers and anchorages. UVs
  // follow the bridge's axes; the bed joints share a height datum.
  function mapStoneCourses(geo, baseY = 0) {
    const { position, normal, uv } = geo.attributes;
    for (let i = 0; i < position.count; i++) {
      const across = Math.abs(normal.getX(i)) > 0.7 ? position.getZ(i) : position.getX(i);
      const up = Math.abs(normal.getY(i)) > 0.7 ? position.getZ(i) : position.getY(i) + baseY;
      uv.setXY(i, across, up);
    }
  }

  for (const x of [west, east]) {
    // The pointed ends of each cutwater break up the river around the pier.
    const footprint = new THREE.Shape();
    footprint.moveTo(-1.65, -3.9);
    footprint.lineTo(0, -5.1);
    footprint.lineTo(1.65, -3.9);
    footprint.lineTo(1.65, 3.9);
    footprint.lineTo(0, 5.1);
    footprint.lineTo(-1.65, 3.9);
    footprint.closePath();
    const pierGeo = new THREE.ExtrudeGeometry(footprint, {depth: 3.3, bevelEnabled: false});
    pierGeo.rotateX(-Math.PI / 2);
    const pier = new THREE.Mesh(pierGeo, lambert(0x796e60));
    pier.position.set(x, -1.4, 0);
    pier.castShadow = pier.receiveShadow = true;
    bridge.add(pier);
    cameraSolids.push(pier, chunk(3.12, 0.35, 8.1, coping, x, 2, 0));
    solidFootprint(x, [
      [-1.65, -3.9], [-1.56, -4.05], [0, -5.1], [1.56, -4.05], [1.65, -3.9],
      [1.65, 3.9], [1.56, 4.05], [0, 5.1], [-1.56, 4.05], [-1.65, 3.9],
    ]);

    const face = new THREE.Shape();
    face.moveTo(-3.8, 2); face.lineTo(3.8, 2);
    face.lineTo(3.55, 20); face.lineTo(-3.55, 20); face.closePath();
    for (const z of [-1.72, 1.72]) {
      const arch = new THREE.Path();
      arch.moveTo(z - 1.28, deckY - 0.6);
      arch.lineTo(z - 1.28, 15.6);
      arch.quadraticCurveTo(z - 1.28, 17.02, z, 18.55);
      arch.quadraticCurveTo(z + 1.28, 17.02, z + 1.28, 15.6);
      arch.lineTo(z + 1.28, deckY - 0.6);
      arch.closePath();
      face.holes.push(arch);
    }
    const archGeo = new THREE.ExtrudeGeometry(face, {depth: 2.5, bevelEnabled: false, curveSegments: 6});
    archGeo.rotateY(Math.PI / 2);
    mapStoneCourses(archGeo);
    const portal = new THREE.Mesh(archGeo, towerStone);
    portal.position.x = x - 1.25;
    portal.castShadow = portal.receiveShadow = true;
    bridge.add(portal);
    cameraSolids.push(portal);

    for (const y of [3, 4.25, 5.5, 6.75]) chunk(2.58, 0.13, 7.62, 0xb2a48e, x, y, 0);
    for (const z of [-3.45, 0, 3.45]) {
      chunk(2.65, 10.6, 0.53, 0xac9e88, x, 12.9, z);
      chunk(2.8, 0.36, 0.87, coping, x, 15.6, z);
      chunk(2.84, 0.65, 0.92, granite, x, 20.23, z);
      chunk(3, 0.2, 1.02, coping, x, 20.65, z);
    }
    chunk(2.7, 0.27, 7.24, 0x8d806b, x, 19.42, 0);
    chunk(2.84, 0.32, 7.46, coping, x, 19.77, 0);
  }

  for (const x of [2.1, length - 2.1]) {
    const body = new THREE.Mesh(new THREE.BoxGeometry(4.44, 7.7, 7), towerStone);
    body.position.set(x, 3.56, 0);
    mapStoneCourses(body.geometry, body.position.y);
    body.castShadow = body.receiveShadow = true;
    bridge.add(body);
    anchorWalls.add(body);
    cameraSolids.push(
      body,
      chunk(4.62, 0.32, 7.38, coping, x, 7.21, 0),
      chunk(4.52, 0.22, 7.12, coping, x, 2.2, 0)
    );
    solidFootprint(x, [[-2.26, -3.56], [2.26, -3.56], [2.26, 3.56], [-2.26, 3.56]]);
  }
  for (const end of [0, length]) {
    for (const z of [-3.22, -0.43, 0.43, 3.22]) {
      chunk(0.76, 0.82, 0.54, granite, end, deckY + 0.15, z);
    }
  }
  cameraSolids.push(chunk(length, 0.54, 5.65, iron, length / 2, deckY - 0.23, 0));
  chunk(length, 0.17, 5.48, 0xa9936f, length / 2, deckY + 0.08, 0);
  chunk(length, 0.39, 0.89, 0xb4a07d, length / 2, deckY + 0.29, 0);
  // Only the thick main cables need round geometry. The hangers, diagonal
  // stays and lattice girder braces read as a single fine ink drawing.
  const steelwork = [];
  function strand(x1, y1, z1, x2, y2, z2) {
    steelwork.push(x1, y1, z1, x2, y2, z2);
  }
  for (const side of [-1, 1]) {
    const z = side * 2.77;
    chunk(length, 0.14, 0.14, iron, length / 2, deckY + 0.97, z);
    for (let i = 0; i < 29; i++) {
      const a = length * i / 29, b = length * (i + 1) / 29;
      strand(a, deckY - 0.29, z, b, deckY + 0.92, z);
      strand(a, deckY + 0.92, z, b, deckY - 0.29, z);
    }
    for (const offset of [0.43, 3.22]) {
      const cableZ = side * offset;
      for (const [start, end, y1, y2, sag, bays] of [
        [0, west, deckY + 0.48, saddleY, 1.12, 6],
        [west, east, saddleY, saddleY, 8.2, 14],
        [east, length, saddleY, deckY + 0.48, 1.75, 8],
      ]) {
        const path = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(start, y1, cableZ),
          new THREE.Vector3((start + end) / 2, (y1 + y2) / 2 - 2 * sag, cableZ),
          new THREE.Vector3(end, y2, cableZ)
        );
        const cable = new THREE.Mesh(new THREE.TubeGeometry(path, bays, 0.11, 5, false), lambert(iron));
        bridge.add(cable);
        for (let i = 1; i < bays; i++) {
          const p = path.getPoint(i / bays);
          strand(p.x, p.y, p.z, p.x, deckY + 0.62, p.z);
        }
      }
    }
    for (const x of [west, east]) {
      for (const reach of [3.4, 6.8, 10.2]) {
        strand(x, saddleY, z, x - reach, deckY + 0.94, z);
        strand(x, saddleY, z, x + reach, deckY + 0.94, z);
      }
    }
  }
  const lines = new THREE.BufferGeometry();
  lines.setAttribute('position', new THREE.Float32BufferAttribute(steelwork, 3));
  bridge.add(new THREE.LineSegments(lines, new THREE.LineBasicMaterial({color: 0x586669})));

  // Raycast the actual spans and arch openings. The proxy survives the
  // scene bake without costing a draw call or blocking the ground below.
  bridge.updateMatrixWorld(true);
  const parts = cameraSolids.map(mesh => {
    const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    if (anchorWalls.has(mesh)) {
      const { width, depth } = mesh.geometry.parameters;
      g.scale((width + 0.92) / width, 1, (depth + 0.92) / depth);
    }
    return g.applyMatrix4(mesh.matrixWorld);
  });
  bridgeCameraMesh = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  bridgeCameraMesh.visible = false;
  occluders.push(bridgeCameraMesh);
  for (const g of parts) g.dispose();

}

// Triangulated land already has planar coordinates on top. Map the vertical
// quay faces by distance along the wall so even a diagonal seawall has courses.
{
  const [path, wall] = manhattan.material;
  path.map = surfaceTile('gravel_ground_01', '#e2dabe');
  path.color.set(0xfff7e8);
  wall.map = surfaceTile('large_sandstone_blocks', '#9c9078');
  wall.color.set(0xffffff);
  const { position, normal, uv } = manhattan.geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), z = position.getZ(i);
    if (Math.abs(normal.getY(i)) > 0.5) uv.setXY(i, x / 5, z / 5);
    else uv.setXY(i, (x * normal.getZ(i) - z * normal.getX(i)) / 5, position.getY(i) / 4);
  }
}

/* ---------------- piers & ships ---------------- */

const timber = surfaceTile('old_planks_02', '#947558');
const decking = new THREE.MeshStandardMaterial({
  map: timber, bumpMap: timber, bumpScale: 0.045, roughness: 0.88, envMapIntensity: 0.18,
});

function pier({ x: cx, z: cz, alongX, len, wide }) {
  // Boards run across each deck. The texture includes joints and nail heads.
  const geo = new THREE.BoxGeometry(len, 0.35, wide);
  scaleUV(geo, len / 3.3, wide / 4);
  const boards = new THREE.Mesh(geo, decking);
  boards.position.set(cx, -0.065, cz);
  if (!alongX) boards.rotation.y = Math.PI / 2;
  boards.castShadow = boards.receiveShadow = true;
  scene.add(boards);
  const n = Math.max(2, Math.round(len / 4.5) + 1);
  const along = len / 2 - 0.55, across = wide / 2 - 0.25;
  for (let i = 0; i < n; i++) {
    const t = (-1 + (2 * i) / (n - 1)) * along;
    for (const side of [-across, across]) {
      const x = cx + (alongX ? t : side), z = cz + (alongX ? side : t);
      box(0.42, 1.85, 0.42, COLORS.woodDark, x, -0.55, z, scene, false);
      box(0.46, 0.065, 0.46, 0x48443b, x, 0.27, z, scene, false);
    }
  }
}

function barrels(cx, cz) {
  const staves = new THREE.LatheGeometry([
    [0.40, 0], [0.46, 0.13], [0.50, 0.46], [0.46, 0.80], [0.40, 0.94], [0, 0.94],
  ].map(([r, y]) => new THREE.Vector2(r, y)), 14);
  for (let i = 0; i < 3; i++) {
    const cask = new THREE.Group();
    const barrel = new THREE.Mesh(staves, lambert(i % 2 ? 0x856443 : 0x73563c, { flatShading: true }));
    barrel.castShadow = true;
    cask.add(barrel);
    for (const [y, r] of [[0.14, 0.468], [0.32, 0.49], [0.68, 0.49], [0.82, 0.466]]) {
      const hoop = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.044, 14, 1, true), lambert(0x424641));
      hoop.position.y = y;
      cask.add(hoop);
    }
    // Two abreast and one behind. Leave the centre of the deck clear.
    cask.position.set(cx + (i - 1) * 0.57, 0.12, cz + (i === 1 ? -0.65 : 0.34));
    cask.rotation.y = i * 0.8;
    scene.add(cask);
    addCollider(cask.position.x, cask.position.z, 1, 1, 0.15);
  }
}

// The narrow inspector's office has a paneled door facing back to the
// avenue. Trim, sashes and clapboards sit inside the old pier clearance.
pier(GANSEVOORT);
{
  const office = new THREE.Group();
  office.position.set(-53.5, 0.12, -12);
  const trim = 0xd5c9a8, paint = 0x425b54, sash = 0x374845, glass = 0x859c96;
  function board(w, h, d, color, x, y, z) {
    return box(w, h, d, color, x, y, z, office);
  }
  board(3.6, 2.64, 3, 0xabaa94, 0, 1.32, 0);
  for (let i = 0; i < 17; i++) {
    const tone = [0xa6a38a, 0xb6b39b, 0xaeae97, 0xb3af96][i % 4];
    const course = board(3.61, 0.131, 3.02, tone, 0, 0.12 + i * 0.148, 0);
    course.receiveShadow = true;
  }
  for (const x of [-1.78, 1.78]) {
    for (const z of [-1.48, 1.48]) board(0.11, 2.65, 0.11, trim, x, 1.33, z);
  }
  // Sash windows on both long walls, with a pale reflection in the upper panes.
  for (const side of [-1, 1]) {
    for (const x of [-0.86, 0.83]) {
      board(1.02, 1.24, 0.062, trim, x, 1.48, side * 1.52);
      board(0.81, 1.04, 0.06, glass, x, 1.48, side * 1.567);
      board(0.81, 0.44, 0.035, 0x637f7b, x, 1.2, side * 1.59);
      board(0.045, 1.05, 0.035, sash, x, 1.48, side * 1.61);
      board(0.83, 0.06, 0.035, sash, x, 1.48, side * 1.61);
      board(1.12, 0.09, 0.19, paint, x, 0.88, side * 1.55);
    }
  }
  board(0.08, 2.10, 1.0, trim, 1.82, 1.05, 0);
  board(0.068, 1.99, 0.83, paint, 1.87, 1.0, 0);
  board(0.035, 0.66, 0.59, glass, 1.91, 1.51, 0);
  board(0.035, 0.68, 0.045, sash, 1.93, 1.51, 0);
  board(0.035, 0.045, 0.59, sash, 1.93, 1.51, 0);
  board(0.06, 0.09, 0.05, 0xb7a06d, 1.93, 0.98, -0.29);
  // A solid gable closes the roof ends. Its ridge runs along the pier.
  const end = new THREE.Shape();
  end.moveTo(-1.52, 2.64); end.lineTo(1.52, 2.64); end.lineTo(0, 3.34); end.closePath();
  const gable = new THREE.Mesh(new THREE.ExtrudeGeometry(end, { depth: 3.6, bevelEnabled: false }), lambert(0xa6a38a));
  gable.rotation.y = Math.PI / 2;
  gable.position.x = -1.8;
  office.add(gable);
  for (const side of [-1, 1]) {
    const roof = board(3.98, 0.12, 1.93, 0x52625e, 0, 2.98, side * 0.83);
    roof.rotation.x = side * 0.43;
    board(3.98, 0.10, 0.095, trim, 0, 2.59, side * 1.7);
  }
  board(0.28, 0.85, 0.32, 0x816452, -1.14, 3.33, -0.46);
  board(0.34, 0.09, 0.39, 0x59483e, -1.14, 3.76, -0.46);
  const [cv, ctx] = canvas2d(512, 96);
  ctx.fillStyle = '#354d49'; ctx.fillRect(0, 0, 512, 96);
  ctx.strokeStyle = '#c6b78b'; ctx.lineWidth = 3; ctx.strokeRect(6, 6, 500, 84);
  ctx.fillStyle = '#f3ead3'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = 'bold 54px Georgia, serif'; ctx.fillText('U.S. CUSTOMS', 256, 50);
  const signTex = new THREE.CanvasTexture(cv);
  signTex.colorSpace = THREE.SRGBColorSpace;
  signTex.anisotropy = 4;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 0.44), lambert(0xffffff, { map: signTex }));
  sign.position.set(1.84, 2.41, 0); sign.rotation.y = Math.PI / 2;
  office.add(sign);
  scene.add(office);
  addCollider(-53.5, -12, 3.6, 3, 0.55);
  buildingCameraBoxes.push(new THREE.Box3().setFromObject(office).expandByScalar(0.12));
  barrels(-45, -10.5);
}
// East River pier
pier(EAST_PIER);
barrels(45, -93.5);
// The landing stages of the boat to the statue: one running out from the
// tip of the Battery, one on the near side of Bedloe's Island.
pier(LANDINGS.battery.pier);
pier(LANDINGS.bedloes.pier);

const bobbers = []; // things that ride the water

// A hull seen from above: full in the belly, drawn to a sharp stem and
// narrowed at the transom. `stern` is the transom's width as a fraction of
// the beam; the bow points toward +z. Drawn into a Shape or a Path, so the
// same outline serves for hulls, decks, and the hole in a bulwark.
function hullOutline(path, beam, len, stern) {
  const h = beam / 2, a = -len / 2, b = len / 2;
  path.moveTo(-h * stern, a);
  path.lineTo(h * stern, a);
  path.bezierCurveTo(h * 1.02, a + len * 0.12, h, a + len * 0.3, h, a + len * 0.45);
  path.bezierCurveTo(h, a + len * 0.72, h * 0.55, b - len * 0.1, 0, b);
  path.bezierCurveTo(-h * 0.55, b - len * 0.1, -h, a + len * 0.72, -h, a + len * 0.45);
  path.bezierCurveTo(-h, a + len * 0.3, -h * 1.02, a + len * 0.12, -h * stern, a);
  return path;
}

const shipMats = makeShipMaterials(canvas2d);
function sheer(z, len) {
  const end = 2 * z / len;
  return end * end * (end < 0 ? 0.12 : 0.24);
}

// Carvel-built hull. Each ring follows the waterlines of the next with
// less beam and less overhang toward the keel. The narrow boot stripe
// and cap rail pick out the long sheer even from across the river.
function shipBody(g, beam, len, stern, top, depth, hullColor) {
  const outline = hullOutline(new THREE.Shape(), beam, len, stern).getPoints(9);
  const pos = [], uv = [], colors = [], indices = [];
  const courses = [
    [0, 0.23, 0.88, 0x663f31], [0.28, 0.71, 0.94, 0x86503b],
    [0.33, 0.75, 0.95, 0x86503b], [0.34, 0.755, 0.951, hullColor],
    [0.79, 0.985, 0.99, hullColor], [0.80, 0.996, 0.991, 0xb79a68],
    [0.83, 1, 0.993, 0xb79a68], [0.84, 1, 0.994, hullColor],
    [1, 1, 1, hullColor],
  ];
  for (let j = 0; j < courses.length; j++) {
    const [rise, width, length, tint] = courses[j];
    const color = new THREE.Color(tint);
    let run = 0;
    for (let i = 0; i < outline.length; i++) {
      const pt = outline[i];
      if (i) run += pt.distanceTo(outline[i - 1]);
      pos.push(pt.x * width, top - depth * (1 - rise) + sheer(pt.y, len) * rise, pt.y * length);
      uv.push(run / 4.5, rise);
      colors.push(color.r, color.g, color.b);
      if (i && j) {
        const n = j * outline.length + i, prev = n - outline.length;
        indices.push(prev - 1, n - 1, prev, prev, n - 1, n);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const hull = new THREE.Mesh(geo, shipMats.hull);
  hull.castShadow = hull.receiveShadow = true;
  g.add(hull);
}

// A slab in the shape of a hull, its top face at `top`; with `wall` it is
// only the rim, that thick — a bulwark around the deck.
function hullSlab(beam, len, stern, depth, top, color, parent, wall = 0) {
  const shape = hullOutline(new THREE.Shape(), beam, len, stern);
  if (wall) shape.holes.push(hullOutline(new THREE.Path(), beam - wall * 2, len - wall * 2.4, stern));
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 5 });
  geo.rotateX(Math.PI / 2); // shape (x, y) -> (x, z); the slab hangs down from y = 0
  const positions = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), z = positions.getZ(i);
    positions.setY(i, positions.getY(i) + sheer(z, len));
    if (!wall) uv.setXY(i, x / beam + 0.5, z / len + 0.5);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, wall ? lambert(color) : shipMats.deck);
  m.receiveShadow = true;
  m.position.y = top;
  m.castShadow = true;
  parent.add(m);
  return m;
}

// The hull common to every ship: a dark body, a buff strake along the
// rail, and a holystoned deck inside it. Returns the deck's height.
function shipHull(g, beam, len, stern, hullColor) {
  shipBody(g, beam, len, stern, 1.3, 1.6, hullColor);
  hullSlab(beam + 0.14, len + 0.16, stern, 0.4, 1.62, 0xcdbf9d, g, 0.2); // the rail
  hullSlab(beam - 0.3, len - 0.4, stern, 0.06, 1.36, 0xa89069, g).castShadow = false; // the deck
  return 1.36;
}

const sailMat = shipMats.sail;
// A square sail bellied forward by the wind, hung from its yard.
function squareSail(g, w, h, y, z, belly) {
  const geo = new THREE.PlaneGeometry(w, h, 14, 7);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) / (w / 2);          // -1..1 across the sail
    const drop = 0.5 - pos.getY(i) / h;       // 0 at the yard, 1 at the foot
    // pinned along the yard and at both leeches, fullest two-thirds of the way down
    const pressure = (1 - u * u) * Math.sin(drop * Math.PI * 0.79);
    pos.setX(i, pos.getX(i) * (1 + drop * 0.12));
    pos.setY(i, pos.getY(i) + 0.17 * h * (1 - u * u) * drop * drop);
    pos.setZ(i, pressure * (belly + 0.06 * Math.cos(u * 9)));
  }
  geo.computeVertexNormals();
  const sail = new THREE.Mesh(geo, sailMat);
  sail.position.set(0, y, z);
  sail.castShadow = true;
  g.add(sail);
}

// Fore-and-aft canvas is stretched between three or four spars or stays.
// Divide it into panels so the wind can fill its middle while the edges
// hold to the same points as the rigging.
function canvasPanel(g, pts, mat = sailMat) {
  const flag = mat === pennantMat;
  const geo = new THREE.PlaneGeometry(1, 1, flag ? 7 : 12, flag ? 1 : 8);
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  const [a, b] = pts, c = pts[2], d = pts[3] || c;
  const height = Math.max(...pts.map(p => p[1])) - Math.min(...pts.map(p => p[1]));
  const width = Math.max(...pts.map(p => p[2])) - Math.min(...pts.map(p => p[2]));
  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i), v = uv.getY(i);
    const upperAft = pts.length === 3 && !flag ? b : c;
    const wind = Math.sin(Math.PI * u) * Math.sin(Math.PI * v);
    const stretch = (axis) => THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(a[axis], d[axis], u), THREE.MathUtils.lerp(b[axis], upperAft[axis], u), v);
    pos.setXYZ(i, stretch(0) + wind * Math.min(0.6, width * 0.1), stretch(1), stretch(2));
    if (!flag && pts.length === 3) {
      // Keep the stitched seams parallel up the triangular headsail.
      uv.setXY(i, (pos.getZ(i) - Math.min(a[2], b[2], c[2])) / (width || 1),
        (pos.getY(i) - Math.min(a[1], b[1], c[1])) / (height || 1));
    }
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  g.add(m);
}
const pennantMat = new THREE.MeshLambertMaterial({ color: COLORS.red, emissive: 0x120200, side: THREE.DoubleSide });
// The same clock that moves the sea breathes lightly into the full
// canvas and streams the pennants downwind. No per-sail frame updates.
sailMat.onBeforeCompile = shader => {
  shader.uniforms.uSailTime = waterUniforms.uTime;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nuniform float uSailTime;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      float belly = sin(uv.x * 3.14159) * sin(uv.y * 3.14159);
      transformed += normal * belly * 0.06 * sin(uSailTime * 1.7 + position.y * 0.65);`);
};
pennantMat.onBeforeCompile = shader => {
  shader.uniforms.uSailTime = waterUniforms.uTime;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nuniform float uSailTime;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      transformed.x += 0.16 * uv.x * sin(uSailTime * 3.4 - uv.x * 7.0 + position.y);
      transformed.y += 0.055 * uv.x * sin(uSailTime * 4.2 - uv.x * 6.0);`);
};

// Shrouds reach a spread of deadeyes at the rail. Ratlines only span
// the lower mast, where they would actually serve as a ladder.
function shrouds(g, z, deck, height, beam) {
  for (const side of [-1, 1]) {
    const spread = 0.84, x = side * beam;
    const top = new THREE.Vector3(0, deck + height, z);
    for (const dz of [-spread, 0, spread]) {
      cylBetween(new THREE.Vector3(x, deck + 0.24, z + dz), top, 0.026, 0x514638, g);
    }
    for (let k = 1; k <= 8; k++) {
      const t = k / 11, rungX = x * (1 - t), dy = deck + 0.24 + (height - 0.24) * t;
      const span = spread * (1 - t);
      cylBetween(new THREE.Vector3(rungX, dy, z - span), new THREE.Vector3(rungX, dy, z + span),
        0.021, 0x6d5c48, g);
    }
  }
}

function deckFittings(g, deck) {
  // A battened cargo hatch and coils of line, visible as the walker
  // looks down from either customs pier.
  box(1.74, 0.22, 2.38, 0x68513d, 0, deck + 0.13, 0.7, g);
  for (let i = 0; i < 6; i++) {
    box(1.58, 0.06, 0.33, i % 2 ? 0xa78a64 : 0xb39871, 0, deck + 0.26, -0.28 + i * 0.39, g, false);
  }
  for (const side of [-1, 1]) {
    for (let j = 0; j < 3; j++) {
      const rope = new THREE.Mesh(new THREE.TorusGeometry(0.21 + 0.062 * j, 0.042, 4, 14),
        lambert(0xa99473));
      rope.rotation.x = Math.PI / 2;
      rope.position.set(side * 0.76, deck + 0.13, 4.1);
      g.add(rope);
    }
    // The windlass and its two iron standards sit just abaft the stem.
    box(0.14, 0.54, 0.22, 0x403e37, side * 0.55, deck + 0.4, 5.2, g);
  }
  cylBetween(new THREE.Vector3(-0.7, deck + 0.48, 5.2), new THREE.Vector3(0.7, deck + 0.48, 5.2),
    0.18, 0x766046, g);
}

// A brig at sea spreads three suits of square canvas; in port her tops
// remain rigged and the cloth is gasketed along the yards.
function sailShip(x, z, scale = 1, rotY = 0, { furled = false } = {}) {
  const g = new THREE.Group();
  const deck = shipHull(g, 3.2, 14, 0.62, 0x334447);
  g.children.forEach(m => { m.position.z = 0.8; });
  deckFittings(g, deck);
  box(2.2, 0.85, 2.6, 0x68513e, 0, deck + 0.42, -4.3, g);
  box(2.45, 0.14, 2.85, 0xd0c1a2, 0, deck + 0.9, -4.3, g);
  for (let i = -1; i <= 1; i++) box(0.32, 0.31, 0.06, 0x345354, i * 0.59, deck + 0.51, -5.62, g);
  const spar = (p1, p2, r) => { cylBetween(p1, p2, r, COLORS.woodDark, g).castShadow = true; };
  const line = (p1, p2) => cylBetween(p1, p2, 0.026, 0x514638, g);
  const v = (a, b, c) => new THREE.Vector3(a, b, c);
  spar(v(0, 1.75, 7.4), v(0, 3.1, 11.4), 0.11);
  const foreTop = deck + 11.2, mainTop = deck + 12.55;
  for (const [mz, mast] of [[3.1, 11.2], [-1.5, 12.55]]) {
    const cap = deck + mast * 0.58;
    spar(v(0, deck, mz), v(0, cap + 0.2, mz), 0.17);
    spar(v(0, cap - 0.38, mz), v(0, deck + mast, mz), 0.09);
    box(1.16, 0.13, 0.85, 0x715f44, 0, cap, mz, g);
    shrouds(g, mz, deck, mast * 0.58, 1.5);
    // The main carries a little more canvas; its higher truck gives the
    // two masts a recognisable silhouette above the pier roofs.
    const width = mz < 0 ? 1.08 : 1;
    let sheetY = deck + 0.48, sheetX = 1.42;
    for (const [level, span, drop] of [[0.44, 5.4, 0.31], [0.72, 4.3, 0.24], [0.925, 3.1, 0.16]]) {
      const sy = deck + mast * level, w = span * width, h = mast * drop;
      spar(v(-w / 2 - 0.2, sy, mz + 0.18), v(w / 2 + 0.2, sy, mz + 0.18), 0.068);
      if (furled) {
        const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, w, 8).rotateZ(Math.PI / 2), sailMat);
        roll.position.set(0, sy - 0.18, mz + 0.19);
        g.add(roll);
        for (const fraction of [-0.34, 0, 0.34]) {
          const gasket = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.025, 4, 8), lambert(0x7c684c));
          gasket.rotation.y = Math.PI / 2;
          gasket.position.set(w * fraction, sy - 0.18, mz + 0.19);
          g.add(gasket);
        }
      } else {
        squareSail(g, w, h, sy - h / 2 - 0.08, mz + 0.2, 0.22 * h);
      }
      for (const side of [-1, 1]) {
        line(v(side * (w / 2 + 0.1), sy, mz + 0.18), v(0, sy + (deck + mast - sy) * 0.7, mz));
        line(v(side * (furled ? w / 2 : w * 0.56), furled ? sy : sy - h, mz + 0.18),
          v(side * sheetX, sheetY, mz - (level < 0.5 ? 0.95 : 0)));
      }
      sheetY = sy;
      sheetX = w / 2;
    }
  }
  line(v(0, 3.1, 11.2), v(0, foreTop - 0.4, 3.1));
  line(v(0, 2.45, 9.3), v(0, deck + 7.3, 3.1));
  line(v(0, foreTop - 0.3, 3.1), v(0, mainTop - 0.4, -1.5));
  line(v(0, mainTop - 0.25, -1.5), v(0, deck + 0.3, -5.8));
  if (!furled) {
    canvasPanel(g, [[0, 3.18, 10.65], [0, foreTop - 1.4, 3.58], [0.18, deck + 2.9, 5.9]]);
    canvasPanel(g, [[0, 2.58, 8.85], [0, deck + 6.95, 3.42], [0.14, deck + 1.85, 4.55]]);
    canvasPanel(g, [[0, deck + 1.45, -1.9], [0, deck + 6.0, -1.9],
      [0, deck + 7.4, -4.75], [0.4, deck + 1.75, -6.35]]);
  }
  canvasPanel(g, [[0, mainTop, -1.5], [0, mainTop - 0.54, -1.5], [0.1, mainTop - 0.3, -3.25]], pennantMat);
  g.position.set(x, 0, z);
  g.rotation.order = 'YXZ';
  g.rotation.y = rotY;
  g.scale.setScalar(scale);
  g.userData.stern = -6.2;
  scene.add(g);
  bobbers.push({ obj: g, half: 6 * scale, beam: 1.5 * scale });
  return g;
}

// A single-masted coasting sloop rides at anchor in the outer harbor.
// Her long boom and peaked gaff break up the line of square-rigged brigs.
function coastingSloop(x, z, heading) {
  const g = new THREE.Group();
  const deck = shipHull(g, 2.8, 11.8, 0.66, 0x763d31);
  box(1.65, 0.6, 2.3, 0x795d47, 0, deck + 0.34, -2.4, g);
  box(1.83, 0.11, 2.5, 0xd2c3a5, 0, deck + 0.7, -2.4, g);
  const v = (a, b, c) => new THREE.Vector3(a, b, c);
  const spar = (a, b, radius) => cylBetween(a, b, radius, COLORS.woodDark, g);
  spar(v(0, deck, 1.8), v(0, deck + 10.6, 1.8), 0.13);
  spar(v(0, deck + 1.4, 1.7), v(-0.44, deck + 1.68, -5.9), 0.09);
  spar(v(0, deck + 6.9, 1.7), v(-0.4, deck + 9.45, -3.8), 0.09);
  spar(v(0, deck, 4.9), v(0, deck + 1.1, 8.5), 0.09);
  shrouds(g, 1.8, deck, 7.2, 1.25);
  cylBetween(v(0, deck + 10.4, 1.8), v(0, deck + 1.1, 8.5), 0.026, COLORS.ink, g);
  canvasPanel(g, [[0, deck + 1.55, 1.6], [0, deck + 6.82, 1.6],
    [-0.4, deck + 9.32, -3.68], [-0.43, deck + 1.78, -5.64]]);
  canvasPanel(g, [[0, deck + 1.22, 8.18], [0, deck + 9.85, 1.98], [0.14, deck + 1.6, 2.75]]);
  canvasPanel(g, [[0, deck + 10.73, 1.8], [0, deck + 10.22, 1.8], [0.1, deck + 10.43, 0.08]], pennantMat);
  g.position.set(x, 0, z);
  g.rotation.order = 'YXZ';
  g.rotation.y = heading;
  scene.add(g);
  bobbers.push({ obj: g, half: 5.1, beam: 1.35 });
}

// A side-wheel steamer of the harbor: black hull, white house, paddle
// boxes amidships, and a tall banded funnel.
function steamShip(x, z, rotY = 0) {
  const g = new THREE.Group();
  const deck = shipHull(g, 3.6, 15, 0.74, 0x2f2d2a);
  const ivory = 0xe6d9b8, trim = 0xae8b57, mahogany = 0x674736;
  // A long saloon below the hurricane deck, with arched transoms and
  // varnished lower panels. Both sides share a single painted elevation.
  box(2.42, 1.46, 7.8, ivory, 0, deck + 0.73, -0.3, g);
  const [elevation, pen] = canvas2d(768, 144);
  pen.fillStyle = '#e5d4af'; pen.fillRect(0, 0, 768, 144);
  pen.fillStyle = '#76523c'; pen.fillRect(0, 103, 768, 41);
  for (let i = 0; i < 12; i++) {
    const x = i * 64 + 32;
    pen.fillStyle = '#825e43'; pen.fillRect(x - 26, 16, 52, 79);
    pen.fillStyle = '#c5a977'; pen.fillRect(x - 24, 18, 48, 75);
    const glass = pen.createLinearGradient(x, 20, x + 15, 91);
    glass.addColorStop(0, '#5c7a7d'); glass.addColorStop(0.5, '#486669');
    glass.addColorStop(0.52, '#40575b'); glass.addColorStop(1, '#2a3840');
    pen.fillStyle = glass;
    pen.beginPath(); pen.moveTo(x - 20, 88); pen.lineTo(x - 20, 36);
    pen.quadraticCurveTo(x, 12, x + 20, 36); pen.lineTo(x + 20, 88); pen.fill();
    pen.fillStyle = '#d2b886'; pen.fillRect(x - 20, 40, 40, 4);
    pen.fillRect(x - 1.5, 24, 3, 64);
    pen.strokeStyle = '#b38c62'; pen.lineWidth = 2;
    pen.strokeRect(x - 24, 110, 48, 25);
  }
  const saloonMap = new THREE.CanvasTexture(elevation);
  saloonMap.colorSpace = THREE.SRGBColorSpace;
  saloonMap.anisotropy = 4;
  const saloonMat = new THREE.MeshLambertMaterial({ map: saloonMap });
  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(7.8, 1.46), saloonMat);
    wall.rotation.y = side * Math.PI / 2;
    wall.position.set(side * 1.219, deck + 0.73, -0.3);
    g.add(wall);
  }
  box(3.16, 0.13, 8.74, mahogany, 0, deck + 1.49, -0.48, g);
  box(3.18, 0.09, 8.78, ivory, 0, deck + 1.6, -0.48, g);
  // Two open galleries across the after end of the boat.
  for (const side of [-1, 1]) {
    for (const z of [-4.59, -3.15, -1.7, 0.15, 1.8, 3.53]) {
      box(0.056, 0.54, 0.056, ivory, side * 1.46, deck + 1.88, z, g, false);
    }
    box(0.08, 0.08, 8.2, mahogany, side * 1.46, deck + 2.16, -0.54, g, false);
    box(0.04, 0.04, 8.2, trim, side * 1.46, deck + 1.92, -0.54, g, false);
    cylBetween(new THREE.Vector3(side * 1.3, deck, -4.59),
      new THREE.Vector3(side * 1.3, deck + 1.49, -4.59), 0.065, ivory, g);
  }
  box(2.93, 0.08, 0.08, mahogany, 0, deck + 2.16, -4.59, g, false);
  const pilotZ = 2.18;
  box(1.66, 1.07, 1.72, mahogany, 0, deck + 2.19, pilotZ, g);
  box(1.7, 0.52, 1.76, 0x405b60, 0, deck + 2.29, pilotZ, g);
  for (const x of [-0.83, -0.29, 0.29, 0.83]) {
    for (const z of [-0.88, 0.88]) {
      box(0.075, 0.55, 0.075, ivory, x, deck + 2.29, pilotZ + z, g, false);
    }
  }
  for (const x of [-0.84, 0.84]) box(0.075, 0.55, 0.075, ivory, x, deck + 2.29, pilotZ, g, false);
  box(1.72, 0.075, 1.81, trim, 0, deck + 2, pilotZ, g);
  box(1.92, 0.14, 1.99, ivory, 0, deck + 2.77, pilotZ, g);
  box(1.8, 0.1, 1.88, 0x604d43, 0, deck + 2.86, pilotZ, g);

  // A painted fan of vents on each paddle guard follows the paddle's arc.
  const [face, brush] = canvas2d(384, 192);
  brush.fillStyle = '#e9dec2'; brush.fillRect(0, 0, 384, 192);
  for (let i = 0; i < 13; i++) {
    const a = Math.PI + (i + 0.5) * Math.PI / 13;
    brush.beginPath();
    brush.arc(192, 192, 149, a - 0.061, a + 0.061);
    brush.arc(192, 192, 55, a + 0.061, a - 0.061, true);
    brush.closePath(); brush.fillStyle = '#405858'; brush.fill();
  }
  for (const radius of [40, 158, 183]) {
    brush.beginPath(); brush.arc(192, 192, radius, Math.PI, Math.PI * 2);
    brush.strokeStyle = '#9c7749'; brush.lineWidth = radius === 40 ? 7 : 5; brush.stroke();
  }
  const guardMap = new THREE.CanvasTexture(face);
  guardMap.colorSpace = THREE.SRGBColorSpace;
  guardMap.anisotropy = 4;
  const guardMat = new THREE.MeshLambertMaterial({ map: guardMap });
  const guardShape = new THREE.Shape();
  guardShape.absarc(0, 0, 1.55, 0, Math.PI, false);
  guardShape.closePath();
  const guardGeo = new THREE.ShapeGeometry(guardShape, 20);
  const guardUV = guardGeo.attributes.uv;
  for (let i = 0; i < guardUV.count; i++) {
    guardUV.setXY(i, guardUV.getX(i) / 3.1 + 0.5, guardUV.getY(i) / 1.55);
  }
  for (const side of [-1, 1]) {
    const boxY = deck - 0.18;
    const housing = new THREE.Mesh(
      new THREE.CylinderGeometry(1.55, 1.55, 0.75, 20, 1, false, 0, Math.PI).rotateZ(Math.PI / 2),
      lambert(ivory)
    );
    housing.position.set(side * 2, boxY, -0.2);
    housing.castShadow = true;
    const guard = new THREE.Mesh(guardGeo, guardMat);
    guard.rotation.y = side * Math.PI / 2;
    guard.position.set(side * 2.383, boxY, -0.2);
    g.add(housing, guard);
    box(0.8, 0.14, 3.39, mahogany, side * 2, boxY, -0.2, g);
    // The low blades can be seen in the slot under the guard.
    for (const z of [-1.27, -0.54, 0.22, 0.95]) {
      box(0.63, 0.4, 0.1, 0x725c49, side * 2, boxY - 0.23, z, g, false);
    }
  }
  const funnelY = deck + 3.15, funnelZ = -1.2;
  const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.54, 3, 16), lambert(0x32393a));
  stack.position.set(0, funnelY, funnelZ);
  stack.castShadow = true;
  g.add(stack);
  for (const [offset, radius, height, color] of [
    [0.85, 0.489, 0.48, COLORS.red], [0.56, 0.493, 0.055, trim],
    [1.14, 0.48, 0.055, trim], [1.48, 0.51, 0.09, 0x282a29],
  ]) {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 16), lambert(color));
    ring.position.set(0, funnelY + offset, funnelZ);
    g.add(ring);
  }
  for (const side of [-1, 1]) {
    for (const z of [-3.6, 0.95]) {
      cylBetween(new THREE.Vector3(side * 0.41, funnelY + 0.58, funnelZ),
        new THREE.Vector3(side * 1.31, deck + 1.68, z), 0.022, COLORS.iron, g);
    }
  }
  cylBetween(new THREE.Vector3(0, deck, 5.2), new THREE.Vector3(0, deck + 4.2, 5.2), 0.07, COLORS.woodDark, g); // jackstaff
  canvasPanel(g, [[0, deck + 4.15, 5.2], [0, deck + 3.6, 5.2], [0, deck + 3.87, 4.0]], pennantMat);
  g.position.set(x, 0, z);
  g.rotation.order = 'YXZ';
  g.rotation.y = rotY;
  g.userData.stern = -7.4;
  g.userData.funnel = { y: funnelY + 1.55, z: funnelZ }; // where the smoke leaves
  scene.add(g);
  bobbers.push({ obj: g, half: 7, beam: 1.8 });
  return g;
}

// A brig at anchor beyond the launch crossing gives the open harbor scale.
sailShip(-91, 148, 0.88, -0.85);
coastingSloop(-45, 130, -1.03);
sailShip(-53, -26.5, 0.9, 0, { furled: true });   // moored at the customs pier
sailShip(52.5, -85.8, 0.85, 0, { furled: true }); // moored at the East River pier
// Ships under way. Each works one reach of water between two marks `a`
// and `b` on one axis: she slows as she nears a mark, comes about, and
// stands back the way she came. The reaches are chosen to keep every hull
// in open water with room to swing. The steamers trail coal smoke.
function drifter(obj, axis, a, b, speed, smokes = false) {
  const dir = Math.sign(b - obj.position[axis]); // she sets out for `b`
  obj.rotation.y = axis === 'z' ? (dir > 0 ? 0 : Math.PI) : dir * Math.PI / 2;
  return { obj, axis, a, b, speed, smokes, mark: b, way: 1, turn: 0, fromYaw: 0 };
}
const drifters = [
  drifter(sailShip(-62, 60, 1), 'z', 78, -150, 3.2),          // beating up the Hudson, past the customs pier
  drifter(steamShip(42.5, 40), 'z', 64, -22, 4, true),        // the East River boat, under the bridge and back
];
const COME_ABOUT = 9; // seconds to swing a hull end for end
function updateDrifters(dt) {
  for (const d of drifters) {
    const p = d.obj.position;
    if (d.turn > 0) {
      d.turn = Math.max(0, d.turn - dt / COME_ABOUT);
      d.obj.rotation.y = d.fromYaw + Math.PI * smoothstep01(1 - d.turn);
      d.way = 0;
      continue;
    }
    const left = Math.abs(d.mark - p[d.axis]);
    // she carries her way until the last few lengths, then loses it
    const goal = Math.min(1, 0.12 + left / 16);
    d.way += (goal - d.way) * Math.min(1, dt * (goal > d.way ? 0.45 : 3));
    const step = d.speed * d.way * dt;
    if (step < left) {
      p[d.axis] += Math.sign(d.mark - p[d.axis]) * step;
    } else { // at the mark: put the helm over
      p[d.axis] = d.mark;
      d.turn = 1;
      d.fromYaw = d.obj.rotation.y;
      d.mark = d.mark === d.b ? d.a : d.b;
    }
  }
}

// The boat to the Statue of Liberty: an open steam launch, built to the
// walker's own scale because he stands in her bow. She lies at whichever
// landing he is at, stern to the stage; boarding her starts the crossing,
// and once she has set him ashore she swings round to be ready to return.
const LAUNCH_DECK = 0.8;
function steamLaunch() {
  const g = new THREE.Group();
  shipBody(g, 2.6, 9, 0.7, 0.75, 1.0, 0x203d38);
  hullSlab(2.74, 9.16, 0.7, 0.32, 0.97, 0xcdbf9d, g, 0.17);                       // the rail
  hullSlab(2.3, 8.6, 0.7, 0.06, LAUNCH_DECK, 0xa89069, g).castShadow = false;     // the deck
  // The little single-ended launch has an exposed engine forward of the
  // awning. A bonnet, sight glass and steam pipe pick it out from the pier.
  const brass = 0xc69c59, engineGreen = 0x35554b, iron = 0x343b39;
  const drum = (upperR, lowerR, height, color, x, y, z) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(upperR, lowerR, height, 16), lambert(color));
    mesh.position.set(x, LAUNCH_DECK + y, z);
    mesh.castShadow = true;
    g.add(mesh);
    return mesh;
  };
  drum(0.49, 0.55, 0.34, iron, 0, 0.17, 0.2);
  drum(0.49, 0.49, 1.03, 0x785345, 0, 0.82, 0.2);
  for (const y of [0.41, 0.82, 1.23]) drum(0.507, 0.507, 0.067, brass, 0, y, 0.2);
  drum(0.27, 0.5, 0.23, iron, 0, 1.45, 0.2);
  drum(0.205, 0.255, 1.97, iron, 0, 2.52, 0.2);
  drum(0.224, 0.235, 0.27, 0xa9533b, 0, 2.96, 0.2);
  drum(0.25, 0.23, 0.1, brass, 0, 3.48, 0.2);
  for (const side of [-1, 1]) {
    drum(0.055, 0.055, 0.63, brass, side * 0.51, 0.85, 0.26);
    for (const y of [0.51, 1.18]) drum(0.085, 0.085, 0.09, iron, side * 0.51, y, 0.26);
  }
  box(0.78, 0.16, 0.68, iron, 0.2, LAUNCH_DECK + 0.13, 1.14, g);
  for (const x of [0, 0.4]) {
    drum(0.135, 0.155, 0.47, engineGreen, x, 0.46, 1.16);
    drum(0.157, 0.157, 0.07, brass, x, 0.73, 1.16);
  }
  const flywheel = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.044, 6, 16), lambert(0x9f5841));
  flywheel.rotation.y = Math.PI / 2;
  flywheel.position.set(0.68, LAUNCH_DECK + 0.36, 1.13);
  g.add(flywheel);
  for (let i = 0; i < 3; i++) {
    const a = Math.PI * i / 3, y = 0.27 * Math.cos(a), z = 0.27 * Math.sin(a);
    cylBetween(new THREE.Vector3(0.68, flywheel.position.y - y, 1.13 - z),
      new THREE.Vector3(0.68, flywheel.position.y + y, 1.13 + z), 0.024, iron, g);
  }
  // The brass supply pipe bends from the boiler bonnet to the engine.
  const pipePath = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.27, 1.32, 0.48), new THREE.Vector3(0.29, 1.39, 0.68),
    new THREE.Vector3(0.29, 1.32, 1.1), new THREE.Vector3(0.29, 0.76, 1.15),
  ]);
  const supplyPipe = new THREE.Mesh(new THREE.TubeGeometry(pipePath, 12, 0.048, 6, false), lambert(brass));
  supplyPipe.position.y = LAUNCH_DECK;
  g.add(supplyPipe);
  // A small steering pedestal sits to port of the passenger's place in
  // the bow, with enough room behind the wheel to stand at the helm.
  drum(0.105, 0.16, 0.83, engineGreen, 0.7, 0.42, 2.22);
  const helm = new THREE.Group();
  helm.position.set(0.7, LAUNCH_DECK + 0.89, 2.22);
  helm.rotation.x = -0.32;
  g.add(helm);
  helm.add(new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.04, 6, 18), lambert(0x825638)));
  for (let i = 0; i < 3; i++) {
    const x = Math.sin(i * Math.PI / 3) * 0.34, y = Math.cos(i * Math.PI / 3) * 0.34;
    cylBetween(new THREE.Vector3(x, y, 0), new THREE.Vector3(-x, -y, 0), 0.028, brass, helm);
  }
  // Alternating strips follow one bowed roof, curved in both profile and
  // at the eaves. The painted destination boards hang below its selvedge.
  const awningMats = [0x914f43, 0xe8d6af].map(color => lambert(color, { side: THREE.DoubleSide }));
  for (let i = 0; i < 9; i++) {
    const cloth = new THREE.PlaneGeometry(2.55, 0.414, 8, 1).rotateX(-Math.PI / 2);
    const pos = cloth.attributes.position;
    for (let j = 0; j < pos.count; j++) {
      const x = pos.getX(j);
      pos.setY(j, 0.24 * (1 - (x / 1.275) ** 2));
    }
    cloth.computeVertexNormals();
    const strip = new THREE.Mesh(cloth, awningMats[i % 2]);
    strip.position.set(0, LAUNCH_DECK + 2.45, -4.16 + i * 0.414);
    strip.castShadow = true;
    g.add(strip);
  }
  const [sign, paint] = canvas2d(384, 56);
  paint.fillStyle = '#193b38';
  paint.fillRect(0, 0, sign.width, sign.height);
  paint.strokeStyle = '#c5ad75';
  paint.lineWidth = 2;
  paint.strokeRect(4, 4, sign.width - 8, sign.height - 8);
  paint.fillStyle = '#fff0cf';
  paint.textBaseline = 'middle';
  paint.textAlign = 'center';
  paint.font = 'bold 32px Georgia, serif';
  paint.fillText('BEDLOE’S ISLAND', 192, 30);
  const boardMap = new THREE.CanvasTexture(sign);
  boardMap.colorSpace = THREE.SRGBColorSpace;
  boardMap.anisotropy = 4;
  const boardMat = new THREE.MeshLambertMaterial({ map: boardMap });
  for (const side of [-1, 1]) {
    const board = new THREE.Mesh(new THREE.PlaneGeometry(3.58, 0.51), boardMat);
    board.rotation.y = side * Math.PI / 2;
    board.position.set(side * 1.2, LAUNCH_DECK + 2.22, -2.5);
    g.add(board);
  }
  for (const sx of [-1.05, 1.05]) {
    const side = Math.sign(sx);
    for (const offset of [-0.14, 0.02, 0.18]) {
      box(0.135, 0.10, 2.9, 0x956747, sx * 0.76 + offset, LAUNCH_DECK + 0.4, -2.38, g);
    }
    box(0.08, 0.19, 2.94, 0x84583d, side * 0.99, LAUNCH_DECK + 0.75, -2.38, g);
    for (const sz of [-3.59, -1.19]) {
      box(0.10, 0.7, 0.10, brass, side * 0.97, LAUNCH_DECK + 0.37, sz, g, false);
      box(0.38, 0.3, 0.10, engineGreen, side * 0.78, LAUNCH_DECK + 0.21, sz, g);
    }
    for (const sz of [-4.12, -0.83]) {
      cylBetween(new THREE.Vector3(sx * 0.88, LAUNCH_DECK, sz),
        new THREE.Vector3(sx, LAUNCH_DECK + 2.52, sz), 0.045, brass, g);
    }
    // Sidelights in brass housings, red to port and green to starboard.
    drum(0.12, 0.12, 0.09, brass, side * 1.02, 2.12, -0.82);
    drum(0.09, 0.09, 0.19, side > 0 ? 0x944638 : 0x396f60, side * 1.02, 2.25, -0.82);
    drum(0.09, 0.14, 0.07, brass, side * 1.02, 2.38, -0.82);
  }
  cylBetween(new THREE.Vector3(0, LAUNCH_DECK, 4), new THREE.Vector3(0, LAUNCH_DECK + 2.6, 4), 0.05, COLORS.woodDark, g); // jackstaff
  canvasPanel(g, [[0, LAUNCH_DECK + 2.55, 4], [0, LAUNCH_DECK + 2.05, 4], [0, LAUNCH_DECK + 2.3, 2.95]], pennantMat);
  g.rotation.order = 'YXZ';
  g.userData.stern = -4.6;
  g.userData.funnel = { y: LAUNCH_DECK + 3.55, z: 0.2 };
  scene.add(g);
  bobbers.push({ obj: g, half: 4.5, beam: 1.3 });
  return g;
}
const LAUNCH_CROSSING = 10; // seconds from one landing to the other
const LAUNCH_SWING = 6;     // and to swing her end for end afterwards
const launch = { obj: steamLaunch(), at: 'battery', dest: 'bedloes', phase: 'moored', u: 0, way: 0, fromYaw: 0, greeted: false };
{
  const [ax, az] = LANDINGS.battery.berth, [bx, bz] = LANDINGS.bedloes.berth;
  launch.obj.position.set(ax, 0, az);
  launch.obj.rotation.y = Math.atan2(bx - ax, bz - az); // bow toward the statue
}
function boardLaunch() {
  if (launch.phase !== 'moored' || state.modal) return;
  launch.phase = 'crossing';
  launch.dest = launch.at === 'battery' ? 'bedloes' : 'battery';
  launch.u = 0;
  state.riding = true;
  vel.x = vel.z = 0;
  audio.play('horn', { freq: 147, gain: 0.2, dur: 1.2 });
}
const _rider = new THREE.Vector3();
function updateLaunch(dt) {
  const L = launch;
  if (L.phase === 'crossing') {
    L.u = Math.min(1, L.u + dt / LAUNCH_CROSSING);
    const [fx, fz] = LANDINGS[L.at].berth, [tx, tz] = LANDINGS[L.dest].berth;
    const e = smoothstep01(L.u);
    L.obj.position.x = fx + (tx - fx) * e;
    L.obj.position.z = fz + (tz - fz) * e;
    L.way = Math.min(1, 6 * L.u * (1 - L.u)); // she gathers way, and loses it coming alongside
    if (L.u >= 1) { // alongside: the passenger steps onto the stage, and she swings
      L.at = L.dest;
      L.phase = 'swinging';
      L.u = 0;
      L.way = 0;
      L.fromYaw = L.obj.rotation.y;
      state.riding = false;
      const [sx, sz] = LANDINGS[L.at].ashore;
      player.position.set(sx, 0, sz);
      if (L.at === 'bedloes' && !L.greeted) {
        L.greeted = true;
        toast('Bedloe’s Island. Walk round the ramparts — tap the statue to read her story. The boat waits at the landing.', 6500);
      }
    }
  } else if (L.phase === 'swinging') {
    L.u = Math.min(1, L.u + dt / LAUNCH_SWING);
    L.obj.rotation.y = L.fromYaw + Math.PI * smoothstep01(L.u);
    if (L.u >= 1) L.phase = 'moored';
  }
  if (state.riding) { // he stands in the bow, and rides the swell with her
    L.obj.updateMatrixWorld();
    player.position.copy(L.obj.localToWorld(_rider.set(0, LAUNCH_DECK, 2.4)));
    player.rotation.y = L.obj.rotation.y;
  }
}

// The whale, off the Battery. Of course there is a whale.
let whale, spout;
{
  whale = new THREE.Group();
  const bodyMat = new THREE.MeshLambertMaterial({ color: 0x39404a, flatShading: true });
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), bodyMat);
  body.scale.set(5.5, 1.5, 2);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.25, 2.6), bodyMat);
  tail.position.set(-5.6, 0.5, 0);
  tail.rotation.y = 0.4;
  const tail2 = tail.clone();
  tail2.rotation.y = -0.4;
  whale.add(body, tail, tail2);
  spout = new THREE.Mesh(
    new THREE.ConeGeometry(0.5, 2.4, 7),
    new THREE.MeshBasicMaterial({ color: 0xf3efe2, transparent: true, opacity: 0.85 })
  );
  spout.position.set(3.6, 2.2, 0);
  whale.add(spout);
  whale.position.set(-34, -0.6, 84);
  whale.rotation.y = -0.5;
  scene.add(whale);
}

// Gulls over the harbor. Wings hinge at the body and the birds spend
// most of their time gliding, the way real gulls do.
const gulls = [];
{
  const bodyMat = lambert(0xe4e1cc);
  const bodyGeo = new THREE.SphereGeometry(1, 7, 5).scale(0.13, 0.12, 0.35);
  // The wrist sweeps forward and the black primaries trail behind it.
  // Wing roots stay at the origin for the existing bank-and-flap motion.
  const wingMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  function wingGeometry(side) {
    const geo = new THREE.BufferGeometry();
    const outline = [[0, 0, 0.15], [0.56, 0.12, 0.19], [0.7, 0.12, 0.1],
      [1.15, 0, -0.19], [0.68, 0.06, -0.12], [0, 0, -0.18]];
    geo.setAttribute('position', new THREE.Float32BufferAttribute(outline.flatMap(([x,y,z]) => [x * side, y, z]), 3));
    const colours = [0xdddcca, 0xdbd9c7, 0x9ba09c, 0x39474a, 0x969d96, 0xb7b9ae];
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colours.flatMap(c => new THREE.Color(c).toArray()), 3));
    const faces = [0, 1, 5, 1, 4, 5, 1, 2, 4, 2, 3, 4];
    geo.setIndex(side < 0 ? faces.reverse() : faces);
    geo.computeVertexNormals();
    return geo;
  }
  const leftWing = wingGeometry(-1), rightWing = wingGeometry(1);
  for (let i = 0; i < 5; i++) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    const w1 = new THREE.Mesh(leftWing, wingMat), w2 = new THREE.Mesh(rightWing, wingMat);
    g.add(body, w1, w2);
    scene.add(g);
    const h = 9 + Math.random() * 6;
    gulls.push({
      g, w1, w2, h,
      y: h,
      r: 12 + Math.random() * 14,
      a: Math.random() * Math.PI * 2,
      s: 0.25 + Math.random() * 0.25,
      p: Math.random() * Math.PI * 2, // flap phase
      flap: 0,
      gliding: Math.random() < 0.5,
      st: 1 + Math.random() * 3, // time until the next glide/flap switch
    });
  }
}

/* ---------------- atmosphere: sun, clouds, coal smoke ---------------- */

// The pale veiled sun of an albumen print — a world-space billboard that
// keeps its bearing as the walker moves and sinks toward the harbor at dusk.
const sunSprite = (() => {
  const [cv, c] = canvas2d(256, 256);
  const g = c.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, 'rgba(255,248,225,1)');
  g.addColorStop(0.075, 'rgba(255,249,228,1)');
  g.addColorStop(0.086, 'rgba(255,237,184,0.62)');
  g.addColorStop(0.35, 'rgba(248,231,190,0.32)');
  g.addColorStop(1, 'rgba(248,231,190,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex, transparent: true, depthWrite: false, fog: false, opacity: 0,
  }));
  sp.scale.setScalar(110);
  sp.renderOrder = -10;
  scene.add(sp);
  return sp;
})();

// A cloud of soft particles in one draw call: coal smoke over the harbor,
// foam churned up behind the ships. Each system has its own tint, size,
// lifetime and drift; `emit` seeds one particle at a point on a prop.
function makeParticles({ count, color, size, alpha, life, drift, jitter }) {
  const N = count;
  const pos = new Float32Array(N * 3);
  const aSize = new Float32Array(N);
  const aAlpha = new Float32Array(N);
  const parts = [];
  for (let i = 0; i < N; i++) {
    parts.push({ age: Infinity, life: 1, x: 0, y: -50, z: 0, vx: 0, vy: 0, vz: 0 });
    pos[i * 3 + 1] = -50;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(aSize, 1));
  geo.setAttribute('aAlpha', new THREE.BufferAttribute(aAlpha, 1));
  const [cv, c] = canvas2d(64, 64);
  const grad = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,0.9)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.4)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = grad;
  c.fillRect(0, 0, 64, 64);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      map: { value: new THREE.CanvasTexture(cv) },
      color: { value: new THREE.Color(color) },
    },
    vertexShader: `
      attribute float aSize;
      attribute float aAlpha;
      varying float vA;
      void main() {
        vA = aAlpha;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = min(aSize * (240.0 / -mv.z), 220.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform sampler2D map;
      uniform vec3 color;
      varying float vA;
      void main() {
        gl_FragColor = vec4(color, texture2D(map, gl_PointCoord).a * vA);
      }`,
    transparent: true,
    depthWrite: false,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false; // particles roam the whole harbor
  scene.add(points);

  const tip = new THREE.Vector3();
  let cursor = 0;
  function emit(obj, lx, ly, lz, vy) {
    tip.set(lx, ly, lz);
    obj.localToWorld(tip);
    const p = parts[cursor];
    cursor = (cursor + 1) % N;
    p.age = 0;
    p.life = life[0] + Math.random() * (life[1] - life[0]);
    p.x = tip.x + (Math.random() - 0.5) * jitter;
    p.y = tip.y;
    p.z = tip.z + (Math.random() - 0.5) * jitter;
    p.vx = drift[0] + Math.random() * (drift[1] - drift[0]);
    p.vy = vy * (0.85 + Math.random() * 0.3);
    p.vz = (Math.random() - 0.5) * 0.3;
  }
  function update(dt) {
    for (let i = 0; i < N; i++) {
      const p = parts[i];
      if (p.age > p.life) { aAlpha[i] = 0; continue; }
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vy *= 1 - dt * 0.25;
      const k = p.age / p.life;
      pos[i * 3] = p.x;
      pos[i * 3 + 1] = p.y;
      pos[i * 3 + 2] = p.z;
      aSize[i] = size[0] + k * (size[1] - size[0]);
      aAlpha[i] = k < 0.12 ? (k / 0.12) * alpha : alpha * (1 - (k - 0.12) / 0.88);
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.aSize.needsUpdate = true;
    geo.attributes.aAlpha.needsUpdate = true;
  }
  return { emit, update };
}
const smoke = makeParticles({
  count: 130, color: 0x6b655c, size: [1.4, 5.6], alpha: 0.4, life: [3.2, 4.6],
  drift: [0.5, 0.9], jitter: 0.3, // downwind, with the clouds
});
const wake = makeParticles({
  count: 160, color: 0xf4f1e6, size: [0.9, 3.4], alpha: 0.5, life: [2.4, 3.8],
  drift: [0, 0], jitter: 1.4, // foam stays where the hull churned it
});
// every smoking prop: emit cadence and the funnel tip in local coordinates
const smokeSources = [
  { obj: train, period: 0.3, tipY: 9.95, tipZ: 8.3, vy: 2.4, t: 0 },
  ...drifters
    .filter((d) => d.smokes)
    .map((d) => ({ obj: d.obj, period: 0.45, tipY: d.obj.userData.funnel.y, tipZ: d.obj.userData.funnel.z, vy: 1.7, t: 0 })),
];
smokeSources.push({ obj: launch.obj, period: 0.6, tipY: launch.obj.userData.funnel.y, tipZ: launch.obj.userData.funnel.z, vy: 1.3, t: 0 });
// every ship under way trails foam from its stern — as much as she has way on
const wakeSources = [...drifters, launch].map((d) => ({ ship: d, obj: d.obj, period: 0.14, tipY: 0.45, tipZ: d.obj.userData.stern, t: 0 }));

// Hulls darken the water beside their waterlines. A ship making way also
// parts the surface at its bow. All vessels share one instanced draw;
// only their headings, positions and speeds need to change each frame.
const waterlines = (() => {
  const geo = new THREE.PlaneGeometry(2, 2, 10, 24);
  geo.rotateX(-Math.PI / 2);
  const speeds = new THREE.InstancedBufferAttribute(new Float32Array(bobbers.length), 1);
  speeds.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('way', speeds);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: waterUniforms.uTime },
    transparent: true, depthWrite: false,
    vertexShader: `
      attribute float way;
      uniform float uTime;
      varying vec2 alongHull;
      varying float speed;
      varying float visibility;
      ${waterWaveGLSL}
      void main() {
        alongHull = vec2(position.x * 2.6, position.z * 1.65 - 0.45);
        speed = way;
        vec4 world = instanceMatrix * vec4(position, 1.);
        world.y = ${WATER_Y} + waterWave(world.xz - vec2(0., ${WATER_Z.toFixed(1)}), uTime) + 0.035;
        vec4 mv = viewMatrix * world;
        visibility = 1. - smoothstep(65., 140., -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float uTime;
      varying vec2 alongHull;
      varying float speed;
      varying float visibility;
      void main() {
        float x = abs(alongHull.x), z = alongHull.y;
        float keel = length(vec2(x * 0.91, (z + 0.04) * 0.96));
        float shade = (1. - smoothstep(0.86, 1.32, keel)) * 0.26;
        float trail = 1. - z;
        float shoulder = 0.12 + 0.66 * trail + 0.32 * sin(clamp(trail, 0., 2.) * 1.55);
        shoulder += 0.055 * sin(19. * z + 2.4 * uTime);
        float ridge = 1. - smoothstep(0.025, 0.19, abs(x - shoulder));
        float streaks = 0.58 + 0.42 * sin(31. * z - uTime * 3.) * cos(13. * x + uTime);
        float foam = speed * ridge * streaks * smoothstep(0.04, 0.48, trail)
                   * (1. - smoothstep(1.6, 3., trail));
        gl_FragColor = vec4(mix(vec3(0.027, 0.070, 0.073), vec3(0.75, 0.80, 0.68), foam),
                            visibility * max(shade, foam * 0.66));
        #include <colorspace_fragment>
      }`,
  });
  const sheet = new THREE.InstancedMesh(geo, mat, bobbers.length);
  sheet.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  sheet.frustumCulled = false;
  scene.add(sheet);
  const pose = new THREE.Object3D();
  const craft = bobbers.map(b => wakeSources.find(source => source.obj === b.obj)?.ship);
  return function updateWaterlines() {
    bobbers.forEach((b, i) => {
      const yaw = b.obj.rotation.y, aft = -0.45 * b.half;
      pose.position.set(b.obj.position.x + Math.sin(yaw) * aft, 0, b.obj.position.z + Math.cos(yaw) * aft);
      pose.rotation.y = yaw;
      pose.scale.set(b.beam * 2.6, 1, b.half * 1.65);
      pose.updateMatrix();
      sheet.setMatrixAt(i, pose.matrix);
      speeds.setX(i, craft[i]?.way || 0);
    });
    sheet.instanceMatrix.needsUpdate = true;
    speeds.needsUpdate = true;
  };
})();

// "The Tide Turns": once the chart is complete the whole island settles
// into a permanent golden hour. warmth runs 0 (day) to 1 (dusk).
let duskW = 0;
let lastSkyW = 0;
const FOG_DAY = new THREE.Color(0xe1ddd1), FOG_DUSK = new THREE.Color(0xdcb27e);
const SUNLIGHT_DAY = new THREE.Color(0xffe0ac), SUNLIGHT_DUSK = new THREE.Color(0xffb070);
const SUNDISC_DAY = new THREE.Color(0xffffff), SUNDISC_DUSK = new THREE.Color(0xffc890);
function applyDusk(w) {
  duskW = w;
  lightGasLamps(w);
  if (Math.abs(w - lastSkyW) > 0.02 || ((w === 0 || w === 1) && w !== lastSkyW)) {
    setSky(w);
    lastSkyW = w;
  }
  scene.fog.color.lerpColors(FOG_DAY, FOG_DUSK, w);
  sun.color.lerpColors(SUNLIGHT_DAY, SUNLIGHT_DUSK, w);
  sun.intensity = 2.6 - 0.5 * w;
  hemi.intensity = 1.32 - 0.24 * w;
  renderer.toneMappingExposure = 1.08 + 0.06 * w;
  SUN_OFFSET.lerpVectors(SUN_DIR_DAY, SUN_DIR_DUSK, w).setLength(SUN_DISTANCE);
  SHADOW_UP.crossVectors(SUN_OFFSET, SHADOW_RIGHT).normalize();
  if (state.view === 'chart') applyShadowFrustum('chart');
  sunSprite.material.color.lerpColors(SUNDISC_DAY, SUNDISC_DUSK, w);
  sunSprite.scale.setScalar(110 * (1 + 0.45 * w));
  waterUniforms.uSkyTint.value.lerpColors(WATER_SKY_DAY, WATER_SKY_DUSK, w);
}

/* ---------------- site markers ---------------- */

const markers = SITES.map((site, i) => {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.93, 2.12, 40),
    new THREE.MeshBasicMaterial({ color: COLORS.red, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.18;
  const pinMat = new THREE.MeshPhongMaterial({ color: COLORS.red, emissive: 0x3a0e08, shininess: 60 });
  const profile = [[0, 0.64], [0.08, 1.03], [0.11, 1.50], [0.23, 1.65],
    [0.25, 1.72], [0.17, 1.82], [0.16, 2.38], [0, 2.45]];
  const pin = new THREE.Mesh(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 12), pinMat);
  pin.castShadow = true;
  const { sprite, inkBadge } = makeSiteBadge(site.num);
  sprite.position.y = 3.15;
  sprite.scale.set(2.25, 2.25, 1);
  g.add(ring, pin, sprite);
  g.position.set(site.pos.x, 0, site.pos.z); // both piers have decks near y 0
  scene.add(g);
  return {
    site,
    shortTitle: site.title.split('—')[0].trim(), // for the visit prompt
    g, pin, ring, sprite, inkBadge, pinMat, phase: i * 1.1, visited: false,
  };
});

/* ---------------- the man himself ---------------- */

const player = new THREE.Group();
const legL = new THREE.Group(), legR = new THREE.Group();
const armL = new THREE.Group(), armR = new THREE.Group();
{
  const navy = 0x303942, lapel = 0x46505a, leather = 0x69452e, brass = 0xbf9956;
  const part = (parent, geometry, color, x, y, z) => {
    const mesh = new THREE.Mesh(geometry, lambert(color));
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const turned = (parent, profile, color, x, y, z, depth) => {
    const outline = profile.map(([radius, height]) => new THREE.Vector2(radius, height));
    const mesh = part(parent, new THREE.LatheGeometry(outline, 16), color, x, y, z);
    mesh.scale.z = depth;
    return mesh;
  };
  const oval = (parent, color, x, y, z, w, h, d) => {
    const mesh = part(parent, new THREE.SphereGeometry(1, 12, 8), color, x, y, z);
    mesh.scale.set(w, h, d);
    return mesh;
  };

  // The frock coat flares below the fitted waist. Its cloth panels follow
  // the surface of the chest so the collar and lapels read from the side.
  turned(player, [[0, 0.72], [0.74, 0.72], [0.73, 0.88], [0.49, 1.7],
    [0.57, 2.16], [0.65, 2.38], [0.48, 2.52], [0.27, 2.57], [0, 2.57]],
    navy, 0, 0, 0, 0.74);
  const cloth = (color, coords) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(coords.flat(), 3));
    const triangles = [];
    for (let i = 1; i < coords.length - 1; i++) triangles.push(0, i, i + 1);
    geometry.setIndex(triangles);
    geometry.computeVertexNormals();
    const mesh = part(player, geometry, color, 0, 0, 0);
    mesh.material.side = THREE.DoubleSide;
  };
  cloth(0xd9c7ac, [[-0.24, 2.52, 0.34], [0.24, 2.52, 0.34],
    [0.17, 2.38, 0.49], [-0.17, 2.38, 0.49]]);
  cloth(0xd9c7ac, [[-0.17, 2.38, 0.49], [0.17, 2.38, 0.49], [0, 2.04, 0.43]]);
  cloth(0x753e38, [[-0.09, 2.48, 0.40], [0.09, 2.48, 0.40],
    [0.045, 2.37, 0.50], [-0.045, 2.37, 0.50]]);
  cloth(0x753e38, [[-0.045, 2.37, 0.50], [0.045, 2.37, 0.50], [0.056, 2.22, 0.475], [0, 2.14, 0.46]]);
  for (const side of [-1, 1]) {
    cloth(lapel, [[side * 0.21, 2.54, 0.34], [side * 0.49, 2.41, 0.345],
      [side * 0.34, 2.34, 0.44], [side * 0.16, 2.38, 0.50]]);
    cloth(lapel, [[side * 0.16, 2.38, 0.50], [side * 0.34, 2.34, 0.44],
      [side * 0.41, 2.31, 0.395], [side * 0.04, 1.86, 0.412]]);
  }
  for (const y of [1.78, 1.53, 1.28]) {
    const z = 0.37 + Math.max(0, 1.7 - y) * 0.21;
    oval(player, brass, 0.055, y, z, 0.035, 0.036, 0.022);
  }
  oval(player, brass, 0.35, 2.17, 0.35, 0.085, 0.101, 0.035);

  // The shoulder strap crosses the back to a worn dispatch bag, visible
  // while the camera follows the walker up a street.
  const strap = [
    [-0.47, 2.47, -0.27, -0.34, 2.48, -0.35],
    [-0.42, 2.38, -0.39, -0.27, 2.42, -0.425],
    [-0.33, 2.28, -0.405, -0.21, 2.34, -0.46],
    [-0.12, 2.02, -0.424, -0.01, 2.11, -0.45],
    [0.17, 1.75, -0.38, 0.27, 1.84, -0.36],
    [0.49, 1.4, -0.29, 0.56, 1.48, -0.23],
  ];
  for (let i = 1; i < strap.length; i++) {
    const a = strap[i - 1], b = strap[i];
    cloth(leather, [a.slice(0, 3), a.slice(3), b.slice(3), b.slice(0, 3)]);
  }
  const bag = part(player, new THREE.BoxGeometry(0.49, 0.5, 0.24), leather, 0.47, 1.27, -0.34);
  bag.rotation.z = 0.08;
  const flap = part(player, new THREE.BoxGeometry(0.51, 0.23, 0.07), 0x855c3b, 0.47, 1.37, -0.47);
  flap.rotation.z = bag.rotation.z;
  part(player, new THREE.BoxGeometry(0.08, 0.1, 0.05), brass, 0.47, 1.28, -0.51);

  oval(player, 0xd2a47e, 0, 2.95, 0, 0.4, 0.47, 0.38);
  oval(player, 0x938a79, 0, 2.96, -0.14, 0.415, 0.43, 0.31);
  turned(player, [[0, -0.37], [0.16, -0.29], [0.32, -0.07], [0.35, 0.13], [0.28, 0.17], [0, 0.17]],
    0xb7af9d, 0, 2.7, 0.24, 0.65);
  oval(player, 0xd2a47e, 0, 2.97, 0.37, 0.10, 0.14, 0.1);
  for (const side of [-1, 1]) {
    oval(player, 0xa89e8e, side * 0.34, 2.91, 0.09, 0.086, 0.21, 0.16);
    oval(player, 0x4d4037, side * 0.15, 3.06, 0.35, 0.04, 0.029, 0.018);
    const whisker = oval(player, 0xa19889, side * 0.11, 2.86, 0.41, 0.16, 0.068, 0.055);
    whisker.rotation.z = -side * 0.22;
  }
  turned(player, [[0, -0.035], [0.52, -0.038], [0.67, 0.015], [0.68, 0.063],
    [0.54, 0.02], [0.46, 0.025], [0.46, 0.13], [0.405, 0.51], [0.35, 0.56], [0, 0.56]],
    0x32302e, 0, 3.29, 0, 0.91);
  turned(player, [[0.467, 0], [0.461, 0.115]], 0x635247, 0, 3.345, 0, 0.91);

  // Preserve the gait's original hip and shoulder pivots. Boots and hands
  // move with their own limbs. Each joint is baked to a single draw call.
  for (const [side, leg, arm] of [[-1, legL, armL], [1, legR, armR]]) {
    leg.position.set(side * 0.24, 0.95, 0);
    turned(leg, [[0.15, -0.83], [0.175, -0.64], [0.195, 0.02]], 0x383b3d, 0, 0, 0, 0.96);
    oval(leg, 0x302b28, 0, -0.83, 0.08, 0.18, 0.115, 0.26);
    arm.position.set(side * 0.60, 2.39, 0);
    turned(arm, [[0.132, -0.84], [0.155, -0.76], [0.173, -0.42], [0.205, -0.12],
      [0.18, 0], [0.08, 0.1], [0, 0.11]], navy, side * 0.045, 0, 0, 1);
    turned(arm, [[0.136, 0], [0.156, 0.07]], lapel, side * 0.045, -0.84, 0, 1);
    oval(arm, 0xc49c7b, side * 0.045, -0.91, 0.008, 0.12, 0.15, 0.115);
    bake(leg);
    bake(arm);
  }
  bake(player);
}
player.add(legL, legR, armL, armR);
player.rotation.order = 'YXZ'; // heading first, so the walking lean stays in his own frame
player.scale.setScalar(0.58); // a man among five-storey buildings
player.position.set(START.x, 0, START.z);
player.rotation.y = Math.PI; // facing north, up the island
scene.add(player);

// The opening view looks past him, out across the harbor to the statue —
// so it is plain from the first frame that she is there, and that the
// landing behind him is the way to her. A moment later the camera swings
// round to the city, unless the walker has already taken charge of it.
cam.height = OPENING_HEIGHT;
cam.yaw = OPENING_YAW;
let opening = 0; // seconds since stepping ashore; -1 once the view is the walker's own

camera.position.set(
  player.position.x + Math.sin(cam.yaw) * cam.dist,
  cam.height,
  player.position.z + Math.cos(cam.yaw) * cam.dist
);
camera.lookAt(player.position);

// Gilded "you are here" marker, shown over Melville in chart view.
const beacon = new THREE.Group();
const beaconMat = new THREE.MeshBasicMaterial({ color: 0xc9a227 });
const beaconCone = new THREE.Mesh(new THREE.ConeGeometry(1.6, 3.6, 4), beaconMat);
beaconCone.geometry.rotateX(Math.PI); // apex down
beaconCone.position.y = 7;
const beaconRing = new THREE.Mesh(
  new THREE.RingGeometry(2.2, 3, 24),
  new THREE.MeshBasicMaterial({ color: 0xc9a227, transparent: true, opacity: 0.75, side: THREE.DoubleSide })
);
beaconRing.rotation.x = -Math.PI / 2;
beaconRing.position.y = 0.3;
beacon.add(beaconCone, beaconRing);
beacon.visible = false;
scene.add(beacon);

/* ---------------- input ---------------- */

const keys = {};
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const fieldGuide = document.getElementById('field-guide');
window.addEventListener('keydown', (e) => {
  if (!state.started || fieldGuide?.open || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
  if (finale) {
    if (e.code !== 'Tab') e.preventDefault();
    skipFinale();
    return;
  }
  if (state.modal) return;
  if (e.code.startsWith('Arrow')) e.preventDefault();
  if (e.repeat) return;
  keys[e.code] = true;
  if (e.code === 'Enter' && e.target.closest?.('button, summary, a')) return;
  if (e.code === 'KeyE' || e.code === 'Enter') tryVisit();
  if (e.code === 'KeyM') toggleView();
});
window.addEventListener('keyup', (e) => { delete keys[e.code]; });

// Touch: left side of the screen is a walk joystick, everywhere else
// (and the mouse on desktop) drags the camera around the player.
const joy = { id: null, ox: 0, oy: 0, dx: 0, dy: 0, tapped: false };
const look = { id: null, lx: 0, ly: 0, sx: 0, sy: 0, tapped: false };
const joyEl = document.getElementById('joystick');
const stickEl = document.getElementById('stick');

function clearInput() {
  for (const code in keys) delete keys[code];
  joy.id = look.id = null;
  joy.dx = joy.dy = 0;
  vel.x = vel.z = 0;
  joyEl.classList.add('hidden');
}
window.addEventListener('blur', clearInput);
document.addEventListener('visibilitychange', () => { if (document.hidden) clearInput(); });
document.addEventListener('focusin', (e) => { if (e.target.closest?.('dialog')) clearInput(); });

function onUi(e) {
  return e.target.closest?.('button, #chart-key, dialog, .overlay, #compass');
}

window.addEventListener('pointerdown', (e) => {
  if (fieldGuide?.open) return;
  if (finale) { skipFinale(); return; }
  if (!state.started || state.modal || onUi(e)) return;
  // a right- or middle-button press is the browser's (its menu, its scroll), not a look-drag
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  // keep receiving the drag even if the pointer leaves the window
  try { e.target.setPointerCapture(e.pointerId); } catch { /* not a capturable target */ }
  const wantsJoy = e.pointerType === 'touch' && e.clientX < window.innerWidth * 0.45;
  if (wantsJoy && joy.id === null) {
    joy.id = e.pointerId;
    joy.ox = e.clientX;
    joy.oy = e.clientY;
    joy.dx = joy.dy = 0;
    joy.tapped = true;
    joyEl.classList.remove('hidden');
    joyEl.style.left = `${e.clientX - 55}px`;
    joyEl.style.top = `${e.clientY - 55}px`;
    stickEl.style.transform = 'translate(0,0)';
  } else if (look.id === null) {
    look.id = e.pointerId;
    look.lx = e.clientX;
    look.ly = e.clientY;
    look.sx = e.clientX; // remembered so a motionless release counts as a tap
    look.sy = e.clientY;
    look.tapped = true;
  }
});
window.addEventListener('pointermove', (e) => {
  if (e.pointerId === joy.id) {
    const dx = e.clientX - joy.ox, dy = e.clientY - joy.oy;
    const len = Math.hypot(dx, dy) || 1;
    if (len >= 8) joy.tapped = false;
    const cl = Math.min(len, 42);
    joy.dx = (dx / len) * (cl / 42);
    joy.dy = (dy / len) * (cl / 42);
    stickEl.style.transform = `translate(${(dx / len) * cl}px, ${(dy / len) * cl}px)`;
  } else if (e.pointerId === look.id) {
    if (Math.hypot(e.clientX - look.sx, e.clientY - look.sy) >= 8) look.tapped = false;
    if (state.view !== 'street') return;
    cam.yaw -= (e.clientX - look.lx) * 0.0055;
    cam.height = Math.min(13, Math.max(1.5, cam.height + (e.clientY - look.ly) * 0.035));
    look.lx = e.clientX;
    look.ly = e.clientY;
    cam.lastDrag = clock.elapsedTime;
  }
});
function endPointer(e) {
  const released = e.type === 'pointerup';
  if (e.pointerId === joy.id) {
    joy.id = null;
    joy.dx = joy.dy = 0;
    joyEl.classList.add('hidden');
    // a motionless touch in the walk zone is a tap, not a walk
    if (released && joy.tapped && Math.hypot(e.clientX - joy.ox, e.clientY - joy.oy) < 8) handleTap(e.clientX, e.clientY);
  }
  if (e.pointerId === look.id) {
    look.id = null;
    if (released && look.tapped && Math.hypot(e.clientX - look.sx, e.clientY - look.sy) < 8) handleTap(e.clientX, e.clientY);
  }
}
window.addEventListener('pointerup', endPointer);
window.addEventListener('pointercancel', endPointer);
window.addEventListener('lostpointercapture', endPointer);
// a mouse wheel brings the camera in close or lets it hang back
window.addEventListener('wheel', (e) => {
  if (!state.started || state.modal || fieldGuide?.open || e.ctrlKey || state.view !== 'street' || onUi(e)) return;
  cam.dist = Math.min(16, Math.max(6, cam.dist + e.deltaY * 0.012));
}, { passive: true });

/* ---------------- UI ---------------- */

const state = { started: false, modal: false, visitedCount: 0, nearSite: null, nearBoat: false, riding: false, epilogueShown: false, view: 'street' };

// The chart remembers: visited sites persist across sessions.
const SAVE_KEY = 'melville-charted-v1';
const save = (() => {
  let s = {};
  try { s = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') || {}; } catch { /* private mode */ }
  const savedIds = Array.isArray(s.charted) ? s.charted : [];
  const charted = SITES.map((site) => site.id).filter((id) => savedIds.includes(id));
  return {
    charted,
    epilogueShown: charted.length === SITES.length && s.epilogueShown === true,
    muted: s.muted === true,
  };
})();
function persistSave() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* private mode */ }
}

const introEl = document.getElementById('intro');
const hudEl = document.getElementById('hud');
const visitBtn = document.getElementById('visit-btn');
const visitLabel = document.getElementById('visit-label');
const toastEl = document.getElementById('toast');
const cardEl = document.getElementById('card');
const cardNum = document.getElementById('card-num');
const cardTitle = document.getElementById('card-title');
const cardDates = document.getElementById('card-dates');
const cardMedia = document.getElementById('card-media');
const cardBody = document.getElementById('card-body');
const cardArtifact = document.getElementById('card-artifact');
const cardCompass = document.getElementById('card-compass');
const epilogueEl = document.getElementById('epilogue');
const progressEl = document.getElementById('progress');
const compassEl = document.getElementById('compass');
const compassArrow = document.getElementById('compass-arrow');

const viewBtn = document.getElementById('view-btn');
function toggleView() {
  state.view = state.view === 'street' ? 'chart' : 'street';
  viewBtn.textContent = state.view === 'street' ? 'Chart View' : 'Street View';
  hudEl.classList.toggle('chart', state.view === 'chart'); // the title steps back from the map
  applyShadowFrustum(state.view);
}
// A mouse or touch click shouldn't leave a HUD button holding focus, or the
// next Enter (meant as "visit") would press it again. Keyboard users who
// tab to a button keep their focus.
function releasePointerFocus(btn) {
  btn.addEventListener('click', (e) => { if (e.detail > 0) btn.blur(); });
}
viewBtn.addEventListener('click', toggleView);
releasePointerFocus(viewBtn);

const keyList = document.getElementById('key-list');
const chartKey = document.getElementById('chart-key');
const compassMode = document.getElementById('compass-mode');
const compassName = document.getElementById('compass-name');
const chartBearing = document.getElementById('chart-bearing');
const keyButtons = new Map();
let destination = null;

function updateKeyRow(marker) {
  const button = keyButtons.get(marker);
  const selected = marker === destination;
  button.setAttribute('aria-pressed', String(selected));
  button.setAttribute('aria-label', `${marker.site.num}. ${marker.site.title}. ${marker.visited ? 'Charted' : 'Uncharted'}. Set compass destination.`);
  button.parentElement.classList.toggle('done', marker.visited);
  button.parentElement.classList.toggle('selected', selected);
}

function toggleDestination(marker) {
  const previous = destination;
  destination = marker === previous ? null : marker;
  if (previous) updateKeyRow(previous);
  if (destination) updateKeyRow(destination);
}

for (const m of [...markers].sort((a, b) => a.site.num - b.site.num)) {
  const li = document.createElement('li');
  li.id = `key-${m.site.id}`;
  const button = document.createElement('button');
  button.type = 'button';
  const [name, address] = m.site.title.split(' — ');
  button.innerHTML = `<span class="knum">${m.site.num}</span><span class="key-place">${name}${address ? `<small>${address}</small>` : ''}</span><span class="key-state" aria-hidden="true"></span>`;
  button.addEventListener('click', (e) => {
    toggleDestination(m);
    if (e.detail > 0 && (window.innerWidth <= 700 || window.innerHeight < 500)) chartKey.open = false;
  });
  releasePointerFocus(button);
  keyButtons.set(m, button);
  li.appendChild(button);
  updateKeyRow(m);
  keyList.appendChild(li);
}

let toastTimer = null;
function toast(msg, ms = 4200) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  toastEl.style.opacity = '1';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.style.opacity = '0';
    toastTimer = setTimeout(() => toastEl.classList.add('hidden'), 500);
  }, ms);
}

// A returning walker is greeted as one — and may tear up the old chart.
if (save.charted.length > 0) {
  const note = document.createElement('p');
  note.className = 'save-note';
  note.textContent = `${save.charted.length} of ${SITES.length} sites already charted · `;
  const reset = document.createElement('button');
  reset.type = 'button';
  reset.className = 'reset-link';
  reset.textContent = 'begin a new chart';
  reset.addEventListener('click', () => {
    // a new chart, but the sound stays the way the walker left it
    try { localStorage.setItem(SAVE_KEY, JSON.stringify({ muted: save.muted })); } catch { /* private mode */ }
    location.reload();
  });
  note.appendChild(reset);
  document.getElementById('start-btn').after(note);
}

// First-time touch players get a moment of ghosted guidance.
let touchHintHide = null;
function showTouchHint() {
  if (!('ontouchstart' in window) || save.charted.length > 0) return;
  const hint = document.getElementById('touch-hint');
  hint.classList.remove('hidden');
  touchHintHide = () => {
    touchHintHide = null;
    hint.style.opacity = '0';
    setTimeout(() => hint.classList.add('hidden'), 600);
  };
  setTimeout(() => { if (touchHintHide) touchHintHide(); }, 6500);
}

document.getElementById('start-btn').addEventListener('click', () => {
  introEl.classList.add('hidden');
  hudEl.classList.remove('hidden');
  state.started = true;
  canvas.focus({ preventScroll: true });
  if (save.charted.length === SITES.length && !save.epilogueShown) {
    state.epilogueShown = true;
    finaleQueued = true; // a reload interrupted the last card or the moving camera
  }
  audio.init(); // the user gesture browsers require before sound
  audio.setMuted(save.muted);
  // phones, upright or sideways, start with the key folded so it doesn't cover the street
  const compact = window.innerWidth <= 700 || window.innerHeight <= 500;
  if (compact) chartKey.open = false;
  toast(save.charted.length > 0
    ? 'Back ashore. The chart remembers what you have already found.'
    : compact ? 'Follow the compass to the six red markers.'
      : 'You step ashore at the Battery. Six red markers wait on the island — the compass points to the nearest. The boat at the landing crosses to the Statue of Liberty.',
    save.charted.length > 0 ? 4200 : 7500);
  showTouchHint();
  // Clear the welcome on the first input, before a visit prompt or the
  // chart needs that space. Keep later landing and epilogue messages.
  function dismissWelcome() {
    window.removeEventListener('pointerdown', dismissWelcome);
    window.removeEventListener('keydown', dismissWelcome);
    if (touchHintHide) touchHintHide();
    clearTimeout(toastTimer);
    toastEl.classList.add('hidden');
  }
  window.addEventListener('pointerdown', dismissWelcome);
  window.addEventListener('keydown', dismissWelcome);
});

const muteBtn = document.getElementById('mute-btn');
function reflectMute() {
  muteBtn.classList.toggle('muted', save.muted);
  muteBtn.setAttribute('aria-label', 'Mute sound');
  muteBtn.setAttribute('aria-pressed', String(save.muted));
  muteBtn.title = save.muted ? 'Sound is off — tap to unmute' : 'Sound is on — tap to mute';
}
muteBtn.addEventListener('click', () => {
  save.muted = !save.muted;
  persistSave();
  audio.setMuted(save.muted);
  reflectMute();
});
releasePointerFocus(muteBtn);
audio.setMuted(save.muted);
reflectMute();

// The one prompt serves both: a site to visit, or the boat to board.
function tryVisit() {
  if (state.modal || state.riding) return;
  if (state.nearBoat) boardLaunch();
  else if (state.nearSite) openCard(state.nearSite);
}
visitBtn.addEventListener('click', tryVisit);

// Tap a red site pin or any landmark — on foot or from the chart — to read about it.
const tapRay = new THREE.Raycaster();
function handleTap(cx, cy) {
  if (!state.started || state.modal) return;
  tapRay.setFromCamera(
    new THREE.Vector2((cx / window.innerWidth) * 2 - 1, -(cy / window.innerHeight) * 2 + 1),
    camera
  );
  let closest = Infinity, marker = null;
  for (const m of markers) {
    const hit = tapRay.intersectObject(m.g, true)[0];
    if (hit && hit.distance < closest) { closest = hit.distance; marker = m; }
  }
  if (marker) { openCard(marker); return; }
  // a label faded out on foot (or set aside for the chart's type) is not
  // there to be tapped; the hidden volumes around the landmarks always are
  const hits = tapRay.intersectObjects(tapTargets, false).filter((h) => !h.object.isSprite || h.object.visible);
  if (hits.length) openLandmarkCard(hits[0].object.userData.landmark);
}

// Ghost-click guard: on touch screens the tap that opens a card is followed
// by a synthetic click at the same spot a moment later. If the close button
// happens to appear under the fingertip, that click would shut the card
// before it could be read — so closes are ignored for an instant after open.
let modalOpenedAt = 0;
function ghostClick() {
  return performance.now() - modalOpenedAt < 350;
}

// Modal-open bookkeeping shared by every card: the ghost-click timestamp,
// the ducked ambience, the page-turn, and the header fields.
function beginCard(num, title, dates) {
  state.modal = true;
  modalOpenedAt = performance.now();
  audio.play('pageTurn');
  cardNum.textContent = num;
  cardTitle.textContent = title;
  cardDates.textContent = dates;
  cardMedia.innerHTML = '';
  cardCompass.hidden = true;
  cardCompass.onclick = null;
}

function showReadingDialog(dialog) {
  dialog.classList.remove('hidden');
  dialog.showModal();
  dialog.querySelector('.card-inner').scrollTop = 0;
}

function hideReadingDialog(dialog) {
  dialog.close();
  dialog.classList.add('hidden');
  if (document.activeElement === document.body) canvas.focus({ preventScroll: true });
}

function openLandmarkCard(info) {
  if (!info) return;
  beginCard('★', info.name, info.year
    ? `${info.year} · a landmark of Melville’s city`
    : 'a landmark of Melville’s city');
  cardBody.innerHTML = `<p>${info.blurb}</p>`;
  cardArtifact.style.display = 'none';
  showReadingDialog(cardEl);
}

// Settle a pin into its final "charted" look (also used after the pop FX).
function settlePin(m) {
  m.inkBadge();
  m.pinMat.color.set(COLORS.ink);
  m.pinMat.emissive.set(0x000000);
  m.ring.material.color.set(COLORS.ink);
  m.ring.material.opacity = 0.4;
  m.ring.scale.setScalar(1);
  m.fxScale = 1;
}

// Chart a site: bookkeeping shared by a live visit and a restored save.
// A live visit keeps the pin red until the card closes, so the player
// actually sees it being inked onto the chart (the FX runs in animate).
let pendingPinFx = null;
const pinFx = [];
const PIN_RED = new THREE.Color(COLORS.red);
const PIN_INK = new THREE.Color(COLORS.ink);
const PIN_EMBER = new THREE.Color(0x3a0e08);
const PIN_BLACK = new THREE.Color(0x000000);
const artifactList = document.getElementById('artifact-list');
const artifactCount = document.getElementById('artifact-count');
const artifactEmpty = document.getElementById('artifact-empty');
function recordArtifact(site) {
  const entry = document.createElement('div');
  const artifact = document.createElement('dt');
  artifact.textContent = site.artifact;
  const location = document.createElement('dd');
  location.textContent = site.title;
  entry.append(artifact, location);
  artifactList.appendChild(entry);
  artifactCount.textContent = `${state.visitedCount} of ${SITES.length}`;
  artifactEmpty.hidden = true;
}

function chartSite(marker, { silent = false } = {}) {
  if (marker.visited) return;
  marker.visited = true;
  state.visitedCount++;
  recordArtifact(marker.site);
  if (destination === marker) destination = null;
  updateKeyRow(marker);
  progressEl.textContent = `${state.visitedCount} of ${SITES.length} sites charted`;
  if (!save.charted.includes(marker.site.id)) {
    save.charted.push(marker.site.id);
    persistSave();
  }
  if (silent) {
    settlePin(marker);
  } else {
    pendingPinFx = marker;
    audio.play('chime');
  }
}

function openCard(marker) {
  const s = marker.site;
  beginCard(s.num, s.title, s.dates);
  if (s.image) {
    const fig = document.createElement('figure');
    fig.className = 'card-figure';
    const img = document.createElement('img');
    img.src = s.image.src;
    img.alt = s.image.alt;
    img.loading = 'lazy';
    img.onerror = () => fig.remove();
    const cap = document.createElement('figcaption');
    cap.textContent = s.image.caption.replace(/\s+/g, ' ').trim();
    fig.append(img, cap);
    cardMedia.appendChild(fig);
  }
  cardBody.innerHTML = s.body.map((p) => `<p>${p}</p>`).join('');
  cardArtifact.style.display = '';
  // The story can be read from anywhere — the chart, or across the street —
  // but a site is charted only on foot, standing at its marker.
  const charting = !marker.visited && !state.riding && state.nearSite === marker;
  cardArtifact.innerHTML = marker.visited
    ? `<b>Collected:</b> ${s.artifact}`
    : charting
      ? `<b>Artifact found:</b> ${s.artifact}`
      : `<b>Uncharted</b> — walk to this marker to collect its artifact.`;
  cardArtifact.classList.toggle('stamped', charting);
  if (state.nearSite !== marker) {
    cardCompass.hidden = false;
    cardCompass.textContent = destination === marker ? 'Clear destination' : 'Set as destination';
    cardCompass.onclick = (event) => {
      if (event.detail > 0 && ghostClick()) return;
      toggleDestination(marker);
      if (window.innerWidth <= 700 || window.innerHeight < 500) chartKey.open = false;
      closeCard();
    };
  }
  showReadingDialog(cardEl);
  if (charting) chartSite(marker);
}

function closeCard() {
  if (cardEl.classList.contains('hidden')) return;
  hideReadingDialog(cardEl);
  state.modal = false;
  if (pendingPinFx) {
    pinFx.push({ m: pendingPinFx, t: 0 });
    audio.play('bell');
    pendingPinFx = null;
  }
  if (state.visitedCount === SITES.length && !state.epilogueShown) {
    state.epilogueShown = true;
    // wait for the sixth pin's pop, so the player sees it inked
    // onto the chart before the camera lifts away
    finaleQueued = true;
  }
}
cardEl.addEventListener('cancel', (e) => { e.preventDefault(); closeCard(); });
document.getElementById('card-close').addEventListener('click', (e) => {
  if (e.detail === 0 || !ghostClick()) closeCard();
});

function showEpilogue() {
  modalOpenedAt = performance.now();
  // persisted only now — a reload during the finale lets it play again
  save.epilogueShown = true;
  persistSave();
  document.getElementById('epilogue-body').innerHTML = EPILOGUE.map((p) => `<p>${p}</p>`).join('');
  showReadingDialog(epilogueEl);
  state.modal = true;
}

/* ---------------- finale: the tide turns ---------------- */

// When the sixth site is charted the camera lifts off the streets,
// crosses the rooftops and the harbor, and settles before the Statue of
// Liberty while the horns answer and the light goes to gold. Any key or
// tap skips it; the dusk it leaves behind is permanent.
let finale = null;
let finaleQueued = false; // armed on the sixth card-close; lifts off once the pin FX has played
const LIBERTY_LOOK = new THREE.Vector3(LIBERTY.x + 1, 15, LIBERTY.z);
function startFinale() {
  if (state.view === 'chart') toggleView();
  if (reducedMotion.matches) {
    applyDusk(1);
    showEpilogue();
    return;
  }
  state.modal = true; // freezes the walker and hides the visit button
  hudEl.classList.add('hidden');
  const p = player.position;
  finale = {
    t: 0,
    dur: 14,
    curve: new THREE.CatmullRomCurve3([
      camera.position.clone(),
      new THREE.Vector3(p.x, 38, p.z + 25),
      new THREE.Vector3(8, 55, 55),
      new THREE.Vector3(-10, 26, 86),
    ]),
    horns: [
      { at: 2, freq: 82, gain: 0.4 },
      { at: 5, freq: 116, gain: 0.28 },
      { at: 8.2, freq: 96, gain: 0.34 },
    ],
    gullsAt: 3.5,
  };
}

function skipFinale() {
  if (!finale || finale.t < 1) return;
  finale.t = finale.dur;
  finale.horns = [];
  finale.gullsAt = 0;
}

function smoothstep01(x) {
  return x * x * (3 - 2 * x);
}

function updateFinale(dt) {
  finale.t += dt;
  applyDusk(Math.min(1, finale.t / 8));
  while (finale.horns.length && finale.t >= finale.horns[0].at) {
    const { freq, gain } = finale.horns.shift();
    audio.play('horn', { freq, gain });
  }
  if (finale.gullsAt && finale.t >= finale.gullsAt) {
    finale.gullsAt = 0;
    audio.play('gull');
  }
  if (finale.t >= finale.dur) {
    finale = null;
    applyDusk(1);
    hudEl.classList.remove('hidden');
    showEpilogue();
  }
}
function closeEpilogue() {
  if (epilogueEl.classList.contains('hidden')) return;
  hideReadingDialog(epilogueEl);
  state.modal = false;
  toast('The island is yours now. Revisit any marker to reread its story.');
}
epilogueEl.addEventListener('cancel', (e) => { e.preventDefault(); closeEpilogue(); });
document.getElementById('epilogue-close').addEventListener('click', (e) => {
  if (e.detail === 0 || !ghostClick()) closeEpilogue();
});

/* ---------------- movement & loop ---------------- */

const SPEED = 7.5;
const vel = { x: 0, z: 0 }; // the walker's eased velocity, as a fraction of SPEED
let needleAngle = 0; // continuous compass-needle angle, radians
let walkPhase = 0;
let lastStepSign = true; // footstep trigger: sign of the leg swing
let visitPulsed = false; // the first visit prompt glows once
let shoreTimer = 0;
let shoreCached = 50; // distance to the nearest stretch of shoreline

function shoreDistance(px, pz) {
  let d = Infinity;
  for (let i = 0; i < ISLAND.length; i++) {
    const [ax, az] = ISLAND[i];
    const [bx, bz] = ISLAND[(i + 1) % ISLAND.length];
    d = Math.min(d, distToSegment(px, pz, ax, az, bx, bz));
  }
  return d;
}

// the El announces its turnarounds, louder the closer you stand
function trainWhistle() {
  if (!state.started) return;
  const d = Math.hypot(player.position.x - EL_X, player.position.z - train.position.z);
  const g = Math.max(0, 1 - d / 140);
  if (g > 0.03) audio.play('whistle', { gain: 0.02 + 0.28 * g * g });
}
const clock = new THREE.Clock();
const camRay = new THREE.Raycaster();
// scratch vectors reused every frame, so the camera path allocates nothing
const _camPos = new THREE.Vector3();
const _lookGoal = new THREE.Vector3();
const _head = new THREE.Vector3();
const _toCam = new THREE.Vector3();

// Limit the target and the eased camera along their actual sightlines.
// Only boxes overlapping this short segment in plan need a ray/box test.
const wallContact = new THREE.Vector3();
const bridgeContacts = [];
function firstBuildingDistance(ray, length) {
  const endX = ray.origin.x + ray.direction.x * length;
  const endZ = ray.origin.z + ray.direction.z * length;
  const left = Math.min(ray.origin.x, endX), right = Math.max(ray.origin.x, endX);
  const top = Math.min(ray.origin.z, endZ), bottom = Math.max(ray.origin.z, endZ);
  let closest = Infinity;
  for (const box of buildingCameraBoxes) {
    if (box.min.x > right || box.max.x < left || box.min.z > bottom || box.max.z < top) continue;
    if (ray.intersectBox(box, wallContact)) {
      const d = ray.origin.distanceTo(wallContact);
      if (d <= length && d < closest) closest = d;
    }
  }
  return closest;
}

function moveInput() {
  let mx = 0, mz = 0;
  if (keys.KeyW || keys.ArrowUp) mz -= 1;
  if (keys.KeyS || keys.ArrowDown) mz += 1;
  if (keys.KeyA || keys.ArrowLeft) mx -= 1;
  if (keys.KeyD || keys.ArrowRight) mx += 1;
  mx += joy.dx;
  mz += joy.dy;
  const len = Math.hypot(mx, mz);
  if (len > 1) { mx /= len; mz /= len; }
  return [mx, mz];
}

// Push a point out of every collider it has strayed into, by the shortest
// way out of each. Two passes: being pushed out of one box can land the
// point just inside a neighbour already checked (an inside corner between
// two stoops, say), and the second pass settles that the same frame.
function collide(px, pz) {
  for (let pass = 0; pass < 2; pass++) {
    let hit = false;
    for (const c of colliders) {
      if (px > c.x0 && px < c.x1 && pz > c.z0 && pz < c.z1) {
        const dxl = px - c.x0, dxr = c.x1 - px, dzl = pz - c.z0, dzr = c.z1 - pz;
        const m = Math.min(dxl, dxr, dzl, dzr);
        if (m === dxl) px = c.x0;
        else if (m === dxr) px = c.x1;
        else if (m === dzl) pz = c.z0;
        else pz = c.z1;
        hit = true;
      }
    }
    for (const c of roundColliders) { // straight out from the centre
      const dx = px - c.x, dz = pz - c.z, d = Math.hypot(dx, dz);
      if (d < c.r) {
        px = d > 1e-6 ? c.x + (dx / d) * c.r : c.x + c.r;
        pz = d > 1e-6 ? c.z + (dz / d) * c.r : c.z;
        hit = true;
      }
    }
    for (const planes of convexColliders) {
      let nearest = null, depth = Infinity;
      for (const plane of planes) {
        const d = plane.limit - plane.nx * px - plane.nz * pz;
        if (d <= 1e-7) { nearest = null; break; }
        if (d < depth) { depth = d; nearest = plane; }
      }
      if (nearest) {
        px += nearest.nx * depth;
        pz += nearest.nz * depth;
        hit = true;
      }
    }
    if (!hit) break;
  }
  return [px, pz];
}

// One step of the walk from (px, pz) by (dx, dz), kept on dry land. Most
// of the shoreline runs at a slant, so a step that would leave the island
// is turned to run along the nearest stretch of shore — the walker slides
// along the seawall instead of stopping dead against it. Failing that
// (a corner of the island, the square edge of a pier) the step is tried
// one axis at a time.
function shoreStep(px, pz, dx, dz) {
  if (isWalkable(px + dx, pz + dz)) return [px + dx, pz + dz];
  if (pointInPoly(px, pz)) {
    let best = Infinity, tx = 0, tz = 0;
    for (let i = 0; i < ISLAND.length; i++) {
      const [ax, az] = ISLAND[i];
      const [bx, bz] = ISLAND[(i + 1) % ISLAND.length];
      const d = distToSegment(px, pz, ax, az, bx, bz);
      if (d < best) {
        best = d;
        const len = Math.hypot(bx - ax, bz - az);
        tx = (bx - ax) / len;
        tz = (bz - az) / len;
      }
    }
    const along = dx * tx + dz * tz;
    if (isWalkable(px + tx * along, pz + tz * along)) return [px + tx * along, pz + tz * along];
  }
  let nx = px + dx, nz = pz + dz;
  if (!isWalkable(nx, pz)) nx = px;
  if (!isWalkable(nx, nz)) nz = pz;
  return [nx, nz];
}

function angleLerp(a, b, t) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

const _fore = new THREE.Vector2(), _beam = new THREE.Vector2();
const _lv = new THREE.Vector3();

// Lay the names over the printed chart, leaving each numbered pin tappable.
// When two names overlap, try nearby lines above and below the landmark.
// A visit prompt can otherwise cover the island names at the foot of
// the chart. Read the fixed controls only when their layout changes.
const controls = [visitBtn, viewBtn, muteBtn, chartKey, compassEl,
  document.getElementById('hud-guide'), document.getElementById('hud-top')];
let controlBounds = [];
if (window.ResizeObserver) {
  const layout = new ResizeObserver(() => {
    controlBounds = controls.map(el => el.getBoundingClientRect()).filter(r => r.width && r.height);
  });
  for (const element of [hudEl, ...controls]) layout.observe(element);
}
const labelBounds = [];
const pinBounds = markers.map(() => ({}));
function reserveChartPins() {
  labelBounds.length = 0;
  labelBounds.push(...controlBounds);
  const focalLength = window.innerHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  markers.forEach((marker, i) => {
    const p = marker.site.pos;
    _lv.set(p.x, marker.sprite.position.y, p.z);
    const radius = Math.min(40, 3 + 6 * focalLength / Math.max(1, camera.position.distanceTo(_lv)));
    _lv.project(camera);
    const x = (1 + _lv.x) * window.innerWidth / 2;
    const y = (1 - _lv.y) * window.innerHeight / 2;
    const bounds = pinBounds[i];
    bounds.left = x - radius; bounds.right = x + radius;
    bounds.top = y - radius; bounds.bottom = y + radius;
    labelBounds.push(bounds);
  });
}

function placeChartLabel(L) {
  if (!L.elW) {
    L.elW = L.el.offsetWidth;
    L.elH = L.el.offsetHeight;
  }
  _lv.set(L.x + L.cdx, L.y, L.z + L.cdz).project(camera);
  const vw = window.innerWidth, vh = window.innerHeight;
  const half = L.elW / 2, halfH = L.elH / 2;
  const x = THREE.MathUtils.clamp((_lv.x + 1) * vw / 2, half + 3, vw - half - 3);
  const portrait = vw <= 700 && vh > vw;
  const top = (portrait ? 120 : 3) + halfH;
  const bottom = vh - (portrait ? 59 : 3) - halfH;
  const preferred = THREE.MathUtils.clamp((1 - _lv.y) * vh / 2, top, bottom);
  let y = preferred;
  // A fairly small chart can still fit every name in the downtown cluster.
  for (let i = 0; i < 2 * (bottom - top) / 8; i++) {
    const candidate = preferred + Math.ceil(i / 2) * (i % 2 ? -8 : 8);
    if (candidate < top || candidate > bottom) continue;
    if (!labelBounds.some(r => x + half + 2 > r.left && x - half - 2 < r.right &&
        candidate + halfH + 2 > r.top && candidate - halfH - 2 < r.bottom)) {
      y = candidate;
      break;
    }
  }
  // Keep the rectangles with the labels, avoiding allocations while flying up.
  L.left = x - half; L.right = x + half;
  L.top = y - halfH; L.bottom = y + halfH;
  labelBounds.push(L);
  const transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
  if (L.transform !== transform) L.el.style.transform = L.transform = transform;
}

// The title card is opaque, so nothing behind it needs drawing: a few
// frames are rendered to compile the shaders and upload the textures (so
// stepping ashore does not stutter), and then the loop idles until the
// walk begins.
let warmupFrames = 4;
let lastRender = -Infinity;
let lastShadow = -Infinity;
sun.shadow.autoUpdate = false;
let reflectHarbor;

// Resolution follows the machine. If the frame rate stays poor the canvas
// is drawn at a lower pixel ratio, a step at a time, and as a last resort
// the shadow map is halved; a machine that keeps up is never touched.
// (A display capped at 30 Hz to save power sits above the trigger.)
const perf = { time: 0, frames: 0, grace: 3, ratio: Math.min(window.devicePixelRatio || 1, 2) };
function watchFrameRate(rawDt) {
  // Count sustained slow frames, but keep a single stall or a hidden tab
  // from consuming the entire sampling window.
  if (document.hidden) return;
  rawDt = Math.min(rawDt, 0.25);
  if (perf.grace > 0) { perf.grace -= rawDt; return; }
  perf.time += rawDt;
  perf.frames++;
  if (perf.time < 2.5) return;
  const fps = perf.frames / perf.time;
  perf.time = perf.frames = 0;
  if (fps >= 24) return;
  if (perf.ratio > 1) {
    perf.ratio = Math.max(1, perf.ratio - 0.5);
    renderer.setPixelRatio(perf.ratio);
  } else if (sun.shadow.mapSize.x > 1024) {
    sun.shadow.mapSize.set(1024, 1024);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } // rebuilt at the new size
    applyShadowFrustum(state.view);
  } else if (water.geometry.parameters.widthSegments === 104) {
    // Leave the near-shore swell animated but spend fewer vertices on it.
    // The fine wind ripples are shaded per pixel at either mesh density.
    const detailed = water.geometry;
    water.geometry = makeWaterGrid(64, 84);
    detailed.dispose();
  } else if (perf.ratio > 0.75) {
    // Also help devices that started at one physical pixel per CSS pixel.
    perf.ratio = 0.75;
    renderer.setPixelRatio(perf.ratio);
  }
  perf.grace = 1.5; // let the change settle before judging again
}

function animate() {
  requestAnimationFrame(animate);
  const rawDt = clock.getDelta();
  if (document.hidden) return;
  if (!state.started) {
    if (warmupFrames <= 0) return;
    warmupFrames--;
  } else if (!finale && !state.modal && !fieldGuide.open) {
    watchFrameRate(rawDt);
  }
  const dt = Math.min(rawDt, 0.1);
  const t = clock.elapsedTime;
  const canExplore = state.started && !state.modal && !fieldGuide?.open;
  if (canExplore && state.view === 'street') {
    const orbit = Number(!!keys.KeyJ) - Number(!!keys.KeyL);
    const zoom = Number(!!(keys.Minus || keys.NumpadSubtract)) - Number(!!(keys.Equal || keys.NumpadAdd));
    if (orbit || zoom) {
      cam.yaw += orbit * dt * 1.6;
      cam.dist = THREE.MathUtils.clamp(cam.dist + zoom * dt * 7, 6, 16);
      cam.lastDrag = t;
    }
  }

  // --- player (movement is camera-relative; chart view is north-up) ---
  const effYaw = state.view === 'chart' ? 0 : cam.yaw;
  // the camera's ground-plane basis, shared by movement and the compass
  const fwdX = -Math.sin(effYaw), fwdZ = -Math.cos(effYaw);
  const rightX = Math.cos(effYaw), rightZ = -Math.sin(effYaw);
  // the input is a goal velocity; the walker eases into his stride and
  // takes a short step to stop, rather than snapping between the two
  let goalX = 0, goalZ = 0;
  if (canExplore && !state.riding) {
    const [mx, mz] = moveInput();
    goalX = rightX * mx + fwdX * -mz;
    goalZ = rightZ * mx + fwdZ * -mz;
  }
  const wantsToMove = Math.hypot(goalX, goalZ) > 0.01;
  const ease = 1 - Math.pow(wantsToMove ? 0.0001 : 0.000001, dt);
  vel.x += (goalX - vel.x) * ease;
  vel.z += (goalZ - vel.z) * ease;
  const speed = Math.hypot(vel.x, vel.z);
  let moving = 0;
  if (speed < 0.01) vel.x = vel.z = 0;
  else if (dt > 0) {
    // Keep collision steps small at low frame rates, even when the
    // renderer needs more than 50 ms to finish the previous frame.
    const steps = Math.ceil(dt / 0.05);
    const stride = SPEED * dt / steps;
    const { x, z } = player.position;
    for (let i = 0; i < steps; i++) {
      const next = shoreStep(player.position.x, player.position.z, vel.x * stride, vel.z * stride);
      const [nx, nz] = collide(...next);
      if (isWalkable(nx, nz)) player.position.set(nx, 0, nz);
    }
    // Animate and sound actual travel, including sliding along a wall.
    const travel = Math.hypot(player.position.x - x, player.position.z - z);
    moving = Math.min(speed, travel / (SPEED * dt));
    player.rotation.y = angleLerp(player.rotation.y, Math.atan2(vel.x, vel.z), 1 - Math.pow(0.00001, dt));
  }
  walkPhase += dt * (4 + moving * 7);
  const swing = moving > 0.01 ? 0.62 * Math.min(1, moving * 1.5) : 0;
  legL.rotation.x = Math.sin(walkPhase) * swing;
  legR.rotation.x = -Math.sin(walkPhase) * swing;
  armL.rotation.x = -Math.sin(walkPhase) * swing * 0.7; // arms swing against the legs
  armR.rotation.x = Math.sin(walkPhase) * swing * 0.7;
  legL.position.y = 0.95 + Math.max(0, -Math.cos(walkPhase)) * swing * 0.23;
  legR.position.y = 0.95 + Math.max(0, Math.cos(walkPhase)) * swing * 0.23;
  player.rotation.x = moving * 0.07; // a slight lean into the walk
  const onDeck = onPlanks(player.position.x, player.position.z);
  if (!state.riding) {
    const pavement = onDeck ? 0.11 : groundHeight(player.position.x, player.position.z);
    // Lower the hips as the legs spread. Raising them at full stride lifts
    // both boots clear of the street at the same time.
    const drop = 0.83 * player.scale.y * (1 - Math.cos(legL.rotation.x));
    player.position.y = pavement - drop;
  }
  // each leg-swing crossing is a footfall — planks on the piers, stone ashore
  const stepSign = Math.sin(walkPhase) >= 0;
  if (moving > 0.01 && stepSign !== lastStepSign) {
    audio.play(onDeck ? 'stepWood' : 'step');
  }
  lastStepSign = stepSign;

  // --- camera: street view orbits behind him; chart view frames the whole
  // island from a fixed vantage, like the 1982 map ---
  const chartView = state.view === 'chart';
  if (finaleQueued && pinFx.length === 0 && canExplore) {
    finaleQueued = false;
    startFinale();
  }
  if (finale) {
    updateFinale(dt);
  }
  if (finale) {
    // the long crane shot out to the harbor; settles 3 s before the card
    const u = smoothstep01(Math.min(1, finale.t / (finale.dur - 3)));
    finale.curve.getPoint(u, _camPos);
    const lookK = smoothstep01(Math.min(1, finale.t / 5));
    _lookGoal.set(player.position.x, 1.9, player.position.z).lerp(LIBERTY_LOOK, lookK);
  } else if (chartView) {
    _camPos.copy(CHART_CAM_POS);
    _lookGoal.copy(CHART_LOOK_AT);
    if (camera.aspect < 1) {
      // Leave room above the north end for the two pocket instruments.
      const scale = Math.max(1.12, 0.54 / camera.aspect);
      _camPos.sub(_lookGoal).multiplyScalar(scale);
      _lookGoal.z -= 6;
      _camPos.add(_lookGoal);
    }
  } else {
    if (opening >= 0) {
      opening += dt;
      if (wantsToMove || state.riding || cam.lastDrag >= 0 || reducedMotion.matches) {
        opening = -1; // the walker has taken charge of the view
      } else if (opening > 2.6) {
        const k = 1 - Math.pow(0.3, dt);
        cam.yaw = angleLerp(cam.yaw, 0, k); // round to the city, behind him
        cam.height += (5 - cam.height) * k; // and up to the usual vantage
        if (Math.abs(Math.atan2(Math.sin(cam.yaw), Math.cos(cam.yaw))) < 0.02) { opening = -1; cam.height = 5; }
      }
    }
    // aboard the boat the camera rides astern of her
    if (state.riding && t - cam.lastDrag > 2.2) {
      cam.yaw = angleLerp(cam.yaw, launch.obj.rotation.y + Math.PI, 1 - Math.pow(0.2, dt));
    }
    if (moving > 0.05 && t - cam.lastDrag > 2.2) {
      // The camera swings in behind the walker — but only as far as he is
      // walking away from it or across its view. His heading is steered
      // relative to the camera, so swinging behind a man who is walking
      // toward the lens turns him as it turns, and he circles for ever.
      const away = (vel.x * fwdX + vel.z * fwdZ) / speed; // 1 walking away, -1 straight at the camera
      const follow = smoothstep01(Math.max(0, Math.min(1, (away + 0.85) / 0.85)));
      cam.yaw = angleLerp(cam.yaw, Math.atan2(vel.x, vel.z) + Math.PI, (1 - Math.pow(0.55, dt)) * follow);
    }
    _head.set(player.position.x, 1.9, player.position.z);
    _toCam.set(
      player.position.x + Math.sin(cam.yaw) * cam.dist,
      cam.height,
      player.position.z + Math.cos(cam.yaw) * cam.dist
    ).sub(_head);
    const fullDist = _toCam.length();
    _toCam.normalize();
    camRay.set(_head, _toCam);
    camRay.far = fullDist;
    const blocked = camRay.intersectObjects(occluders, false);
    const firstHit = blocked[0];
    const buildingDistance = firstBuildingDistance(camRay.ray, fullDist);
    const obstruction = Math.min(buildingDistance, firstHit?.distance ?? Infinity);
    let targetDist = Math.min(fullDist, Math.max(2.2, obstruction - 0.5));
    if (obstruction < 3.4 && firstHit?.object === bridgeCameraMesh &&
        firstHit.distance === obstruction && Math.abs(firstHit.face.normal.y) < 0.3) {
      // The shore path runs obliquely along the abutment. Slide the
      // camera along that face rather than losing the view down the quay.
      const normal = firstHit.face.normal;
      const tx = -normal.z, tz = normal.x;
      const along = fullDist * (_toCam.x * tx + _toCam.z * tz);
      const previousSide = tx * (camera.position.x - _head.x) + tz * (camera.position.z - _head.z);
      const side = Math.sign(Math.abs(along) > 0.8 ? along : previousSide) || 1;
      const travel = side * Math.max(3.6, Math.abs(along));
      const inward = (_toCam.x * normal.x + _toCam.z * normal.z) * Math.max(0, obstruction - 0.55);
      _toCam.set(normal.x * inward + tx * travel, _toCam.y * fullDist, normal.z * inward + tz * travel);
      targetDist = _toCam.length();
      _toCam.normalize();
      // The slide can point toward an adjacent facade or the next pier.
      camRay.set(_head, _toCam);
      camRay.far = targetDist;
      const slideHit = camRay.intersectObjects(occluders, false)[0];
      const stop = Math.min(firstBuildingDistance(camRay.ray, targetDist), slideHit?.distance ?? Infinity);
      targetDist = Math.min(targetDist, Math.max(0.1, stop - camera.near));
    } else if (buildingDistance === obstruction && obstruction < 3.4) {
      // With the walker's back to a house there is no room for a normal
      // chase shot. Rise along the face, keeping him in frame.
      const clearance = Math.max(0, obstruction - 0.55);
      _toCam.multiplyScalar(clearance);
      _toCam.y += 3.4 - obstruction;
      targetDist = _toCam.length();
      _toCam.normalize();
    }
    // ease the occlusion pull-in: snap in quickly, recover gently, never pop
    const k = targetDist < cam.smoothDist ? Math.min(1, dt * 14) : Math.min(1, dt * 3);
    cam.smoothDist += (targetDist - cam.smoothDist) * k;
    _camPos.copy(_head).addScaledVector(_toCam, cam.smoothDist);
    // only near the very bottom of the drag range does the view crane up
    // (quadratic, so it eases in) — normal heights behave as before
    const lowness = Math.max(0, 2.8 - cam.height);
    _lookGoal.set(player.position.x, player.position.y + 1.7 + lowness * lowness * 4, player.position.z);
  }
  const camK = 1 - Math.pow(0.0008, dt);
  camera.position.lerp(_camPos, camK);
  if (!chartView && !finale) {
    // An orbit or a sudden turn can put the interpolated camera behind
    // a different corner. Keep it on the walker's side of that surface.
    _toCam.subVectors(camera.position, _head);
    camRay.far = _toCam.length();
    camRay.set(_head, _toCam.normalize());
    bridgeContacts.length = 0;
    camRay.intersectObject(bridgeCameraMesh, false, bridgeContacts);
    const limit = Math.min(firstBuildingDistance(camRay.ray, camRay.far), bridgeContacts[0]?.distance ?? Infinity);
    if (limit < camRay.far) camera.position.copy(_head).addScaledVector(_toCam, Math.max(0, limit - camera.near));
  }
  lookTarget.lerp(_lookGoal, camK);
  camera.lookAt(lookTarget);
  const fv = FOG_VIEWS[state.view];
  scene.fog.near += (fv.near - scene.fog.near) * Math.min(1, dt * 2);
  scene.fog.far += (fv.far - scene.fog.far) * Math.min(1, dt * 2);
  aimSun(state.view, player.position.x, player.position.z);

  sky.position.copy(camera.position);
  skyUniforms.drift.value = (t * 0.00016) % 1;
  sunSprite.position.copy(camera.position).addScaledVector(SUN_OFFSET, 850 / SUN_DISTANCE);
  sunSprite.material.opacity += ((chartView ? 0 : 0.95) - sunSprite.material.opacity) * Math.min(1, dt * 3);

  // --- proximity: one pass finds the nearest site (visit prompt) and the
  // nearest uncharted site (compass target) ---
  let near = null, nearD = 8, target = null, targetD = Infinity;
  for (const m of markers) {
    const d = Math.hypot(player.position.x - m.site.pos.x, player.position.z - m.site.pos.z);
    m.distance = d;
    if (d < nearD) { near = m; nearD = d; }
    if (!m.visited && d < targetD) { target = m; targetD = d; }
  }
  if (destination) {
    target = destination;
    targetD = Math.hypot(player.position.x - target.site.pos.x, player.position.z - target.site.pos.z);
  }
  state.nearSite = near;

  // --- visit prompt, recomputed from proximity + modal state each frame ---
  // the boat can be boarded from the end of whichever landing she lies at
  const [gx, gz] = LANDINGS[launch.at].gangway;
  state.nearBoat = launch.phase === 'moored' && Math.hypot(player.position.x - gx, player.position.z - gz) < 3;
  const promptOn = (state.nearBoat || !!near) && canExplore && !state.riding;
  visitBtn.classList.toggle('hidden', !promptOn);
  if (promptOn) {
    const label = state.nearBoat
      ? (launch.at === 'battery' ? 'Boat to the Statue of Liberty' : 'Boat back to the Battery')
      : `${near.visited ? 'Revisit' : 'Visit'}: ${near.shortTitle}`;
    if (visitLabel.textContent !== label) visitLabel.textContent = label;
    if (!visitPulsed) {
      // the very first prompt glows so nobody walks past it
      visitPulsed = true;
      visitBtn.classList.add('pulse');
      setTimeout(() => visitBtn.classList.remove('pulse'), 4400);
    }
  }
  // The guide needle follows the selected site or the nearest uncharted site
  // relative to the current view — walk the way it points. (In chart view
  // the view is north-up, so it doubles as a map bearing.) The angle is
  // kept continuous and smoothed in JS so the needle never spins the long
  // way around when the target passes behind the camera.
  const guideName = target ? target.shortTitle : 'All six sites charted';
  const paces = Math.round(targetD);
  const guideMode = target
    ? `${destination ? 'Destination' : 'Nearest site'} · ${target === near ? 'Within reach' : paces + (paces === 1 ? ' pace' : ' paces')}`
    : 'Chart complete';
  if (compassMode.textContent !== guideMode) compassMode.textContent = guideMode;
  if (compassName.textContent !== guideName) compassName.textContent = guideName;
  if (target) {
    compassEl.classList.remove('compass-done');
    const title = destination ? 'Points toward your selected site' : 'Points toward the nearest uncharted site';
    if (compassEl.title !== title) compassEl.title = title;
    const dx = target.site.pos.x - player.position.x;
    const dz = target.site.pos.z - player.position.z;
    const rel = Math.atan2(dx * rightX + dz * rightZ, dx * fwdX + dz * fwdZ);
    needleAngle = angleLerp(needleAngle, rel, Math.min(1, dt * 9));
    compassArrow.style.transform = `rotate(${(needleAngle * 180) / Math.PI}deg)`;
    compassArrow.style.opacity = '1';
  } else if (!compassEl.classList.contains('compass-done')) {
    // all six charted: the needle turns gold and idles
    compassEl.classList.add('compass-done');
    compassEl.title = 'All six sites charted';
    compassArrow.style.opacity = '';
    compassArrow.style.transform = '';
  }

  // --- the moment of charting: pin pops and settles to ink, ring ripples ---
  for (let i = pinFx.length - 1; i >= 0; i--) {
    const fx = pinFx[i];
    fx.t += dt;
    const k = Math.min(1, fx.t / 1.2);
    fx.m.fxScale = 1 + Math.sin(Math.min(1, fx.t / 0.5) * Math.PI) * 0.5;
    fx.m.ring.scale.setScalar(1 + k * 2.2);
    fx.m.ring.material.opacity = 0.85 * (1 - k);
    fx.m.pinMat.color.lerpColors(PIN_RED, PIN_INK, k);
    fx.m.pinMat.emissive.lerpColors(PIN_EMBER, PIN_BLACK, k);
    if (k >= 1) {
      settlePin(fx.m);
      pinFx.splice(i, 1);
    }
  }

  // --- markers bob (and swell so they read from the chart view) ---
  for (const m of markers) {
    // Lift the whole pin clear of Melville's hat as he steps into the
    // circle. Keep the ring at street level and chart badges full size.
    const close = chartView ? 0 : 1 - THREE.MathUtils.smoothstep(m.distance, 1.4, 5);
    const size = chartView ? 12 : 2.25 - close * 1.12;
    const rise = close * (camera.aspect < 1 ? 0.15 : 0.42);
    const bob = m.visited || reducedMotion.matches ? 0 : Math.sin(t * 2 + m.phase) * 0.16;
    m.sprite.scale.set(size, size, 1);
    m.sprite.position.y = chartView ? 16 + bob : 3.15 + rise + bob;
    m.pin.scale.setScalar((chartView ? 2.8 : 1 - close * 0.67) * (m.fxScale || 1));
    m.pin.position.y = bob + (m.visited ? 0 : 0.2) + close * 1.93 + rise;
  }

  // --- "you are here" beacon, only meaningful from altitude ---
  beacon.visible = chartView && state.started;
  if (beacon.visible) {
    beacon.position.set(player.position.x, 0, player.position.z);
    beaconCone.position.y = 7 + Math.sin(t * 2.4) * 0.7;
    beaconCone.rotation.y = t;
  }

  // --- landmark labels: always legible from the chart, discreet on foot ---
  // (from the chart the names are HTML type; see placeChartLabel)
  camera.updateMatrixWorld(); // this frame's view, for pinning the chart labels
  if (chartView) reserveChartPins();
  const hideBearing = !chartView || !destination;
  if (chartBearing.hidden !== hideBearing) chartBearing.hidden = hideBearing;
  if (!hideBearing) {
    // A straight compass bearing on the chart. The walker chooses the streets.
    _lv.set(player.position.x, 1, player.position.z).project(camera);
    const x = (_lv.x + 1) * window.innerWidth / 2;
    const y = (1 - _lv.y) * window.innerHeight / 2;
    _lv.set(destination.site.pos.x, 1, destination.site.pos.z).project(camera);
    const dx = (_lv.x + 1) * window.innerWidth / 2 - x;
    const dy = (1 - _lv.y) * window.innerHeight / 2 - y;
    chartBearing.style.width = `${Math.hypot(dx, dy)}px`;
    chartBearing.style.transform = `translate(${x}px, ${y}px) rotate(${Math.atan2(dy, dx)}rad)`;
  }
  for (const L of landmarkLabels) {
    if (chartView) {
      L.sprite.visible = false;
      placeChartLabel(L);
      continue;
    }
    const d = Math.hypot(player.position.x - L.x, player.position.z - L.z);
    const fadeIn = L.range - 16;
    const o = d < fadeIn ? 1 : d > L.range ? 0 : 1 - (d - fadeIn) / 16;
    // On portrait phones the title and compass occupy the upper strip.
    // Fade the whole name at that edge instead of showing half a word.
    let opacity = o;
    if (o > 0 && window.innerWidth <= 700) {
      const top = (1 - _lv.copy(L.sprite.position).project(camera).y) * window.innerHeight / 2;
      opacity *= THREE.MathUtils.smoothstep(top, 108, 126);
    }
    L.sprite.material.opacity = opacity;
    L.sprite.visible = opacity > 0.02;
  }

  // --- street life (pedestrians respect walls like everyone else) ---
  for (const w of wanderers) {
    const nz = w.z + w.dir * w.speed * dt;
    const [cx2, cz2] = collide(w.x, nz);
    const blocked = Math.abs(cz2 - nz) > 1e-4 || Math.abs(cx2 - w.x) > 1e-4;
    if (blocked && !w.hemmed) {
      w.dir *= -1; // blocked by a wagon, a lamp, or a wall — turn back, keep the lane
    } else {
      w.z = nz; // (blocked both ways, he was set down inside something: he walks out of it)
    }
    w.hemmed = blocked;
    if (w.z < w.z0) { w.z = w.z0; w.dir = 1; }
    if (w.z > w.z1) { w.z = w.z1; w.dir = -1; }
    w.g.position.set(w.x, Math.abs(Math.sin(t * 7 + w.ph)) * 0.04, w.z);
    w.g.rotation.y = w.dir > 0 ? 0 : Math.PI;
  }

  // --- water: the swell runs on the GPU; the surf breathes with it ---
  waterUniforms.uTime.value = t;

  // --- moving props: every hull rides the swell, pitching over the crests
  // fore-and-aft and rolling with the chop across the beam ---
  for (const b of bobbers) {
    const p = b.obj.position, yaw = b.obj.rotation.y;
    _fore.set(Math.sin(yaw), Math.cos(yaw));     // local +z (the bow) in world x/z
    _beam.set(Math.cos(yaw), -Math.sin(yaw));    // local +x (starboard)
    const hF = waveHeight(p.x + _fore.x * b.half, p.z + _fore.y * b.half, t);
    const hA = waveHeight(p.x - _fore.x * b.half, p.z - _fore.y * b.half, t);
    const hR = waveHeight(p.x + _beam.x * b.beam, p.z + _beam.y * b.beam, t);
    const hL = waveHeight(p.x - _beam.x * b.beam, p.z - _beam.y * b.beam, t);
    p.y = (hF + hA + hR + hL) / 4 - 0.2; // the waterline a third of the way up the hull
    b.obj.rotation.x = Math.atan2(hF - hA, 2 * b.half) * 0.8;
    b.obj.rotation.z = Math.atan2(hR - hL, 2 * b.beam) * 0.6;
  }
  updateDrifters(dt);
  updateLaunch(dt);
  waterlines();

  if (trainHalt > 0) {
    trainHalt -= dt;
    if (trainHalt <= 0) {
      // the locomotive sits at local +z, so it faces -z (north) when turned about
      trainDir = -trainDir;
      train.rotation.y = trainDir > 0 ? 0 : Math.PI;
      trainWhistle();
    }
  } else {
    const end = trainDir > 0 ? TRAIN_SOUTH : TRAIN_NORTH;
    const left = Math.abs(end - train.position.z);
    const goal = Math.min(1, 0.06 + left / 14); // brakes on over the last few car-lengths
    trainWay += (goal - trainWay) * Math.min(1, dt * (goal > trainWay ? 0.5 : 4));
    const step = TRAIN_SPEED * trainWay * dt;
    if (step < left) {
      train.position.z += trainDir * step;
    } else {
      train.position.z = end;
      trainWay = 0;
      trainHalt = TRAIN_STAND;
    }
  }

  // --- coal smoke from the locomotive and the two moving steamers ---
  for (const s of smokeSources) {
    s.t += dt;
    while (s.t > s.period) { s.t -= s.period; smoke.emit(s.obj, 0, s.tipY, s.tipZ, s.vy); }
  }
  smoke.update(dt);
  for (const s of wakeSources) {
    s.t += dt * s.ship.way;
    while (s.t > s.period) { s.t -= s.period; wake.emit(s.obj, 0, s.tipY, s.tipZ, 0); }
  }
  wake.update(dt);

  diana.rotation.y = t * 0.4;

  whale.position.y = waveHeight(whale.position.x, whale.position.z, t) - 0.15 + Math.sin(t * 0.5) * 0.35;
  const spoutT = (t % 7) / 7;
  spout.visible = spoutT < 0.3;
  if (spout.visible) {
    const s = Math.sin((spoutT / 0.3) * Math.PI);
    spout.scale.set(s, 0.4 + s, s);
    spout.material.opacity = 0.85 * s;
  }

  for (const gl of gulls) {
    gl.a += dt * gl.s;
    // gulls mostly glide; flap comes in bursts, downstroke faster than up
    gl.st -= dt;
    if (gl.st <= 0) {
      gl.gliding = !gl.gliding;
      gl.st = gl.gliding ? 1.6 + Math.random() * 2.6 : 0.9 + Math.random() * 1.6;
      if (!gl.gliding && Math.random() < 0.3) audio.play('gull');
    }
    if (!gl.gliding) gl.p += dt * 10 * (Math.sin(gl.p) > 0 ? 1.5 : 0.75);
    const flapGoal = gl.gliding ? -0.16 : Math.sin(gl.p) * 0.85;
    gl.flap += (flapGoal - gl.flap) * Math.min(1, dt * 12);
    gl.w1.rotation.z = gl.flap;
    gl.w2.rotation.z = -gl.flap;
    // sink on the glide, climb on the burst; the circle itself breathes
    gl.y = Math.max(gl.h - 1.5, Math.min(gl.h + 2, gl.y + (gl.gliding ? -0.35 : 0.55) * dt));
    const r = gl.r + Math.sin(t * 0.13 + gl.r) * 2.5;
    gl.g.position.set(Math.cos(gl.a) * r - 2, gl.y + Math.sin(t + gl.r) * 0.4, 88 + Math.sin(gl.a) * r);
    gl.g.rotation.y = -gl.a;
    gl.g.rotation.z = -0.24; // banked into the turn
  }

  // --- the soundscape follows the walk: surf swells by the shore ---
  shoreTimer -= dt;
  if (shoreTimer <= 0) {
    shoreTimer = 0.25;
    shoreCached = pointInPoly(player.position.x, player.position.z)
      ? shoreDistance(player.position.x, player.position.z)
      : 0; // on a pier, the water is right under the planks
  }
  audio.update(dt, {
    px: player.position.x,
    pz: player.position.z,
    shore: shoreCached,
    rightX, rightZ,
    ducked: (state.modal || fieldGuide.open) && !finale,
  });

  // Keep the harbor, launch and audio running while reading, but draw
  // the obscured scene only ten times a second. Closing draws immediately.
  if ((state.modal || fieldGuide.open) && !finale && t - lastRender < 0.1) return;
  lastRender = t;
  updateLamps(camera.position, lookTarget, chartView);
  // On foot keep the map locked to every stride. While standing still,
  // only distant street traffic, sails and birds move in the shadow pass.
  if (moving || state.riding || finale || t - lastShadow > 1 / 18) {
    sun.shadow.needsUpdate = true;
    lastShadow = t;
  }
  const strength = chartView || sun.shadow.mapSize.x < 2048 ? 0 :
    (1 - THREE.MathUtils.smoothstep(shoreCached, 9, 16)) * (1 - THREE.MathUtils.smoothstep(camera.position.y, 8, 18));
  waterUniforms.uReflectionStrength.value = strength;
  if (strength > 0) waterUniforms.uReflection.value = reflectHarbor(renderer, camera);
  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  for (const label of landmarkLabels) label.elW = 0;
  renderer.setSize(window.innerWidth, window.innerHeight);
});

/* ---------------- one last pass: fewer draw calls ----------------
   Everything above is built the readable way — one mesh, one material per
   box — which leaves several hundred little props each costing a draw
   call, and a second one in the shadow pass. None of the fixed ones ever
   moves, so they are folded together here: every plain single-colour mesh
   under `root` goes into one vertex-coloured mesh per kind of shading and
   shadow, and meshes that share any other material are joined under it.
   Things that move as a body (a ship, the train) are baked within their
   own group, so the group still moves as before. */

function bake(root, skip = new Set()) {
  root.updateMatrixWorld(true);
  const toRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map();
  const bounds = new THREE.Box3();
  (function visit(o) {
    if (o !== root && skip.has(o)) return;
    for (const c of o.children) visit(c);
    if (!o.isMesh || !o.visible || o.children.length || o.renderOrder !== 0) return;
    const m = o.material, g = o.geometry;
    if (Array.isArray(m) || m.transparent || !g.attributes.position || !g.attributes.normal) return;
    const plain = m.isMeshLambertMaterial && !m.map && m.emissive.getHex() === 0;
    // Keep the detailed city furniture in short stretches of the island.
    // Otherwise a single railing in view submits every uptown lamp, stair
    // and bridge fitting, even when the camera is looking out to sea.
    let district = 0;
    if (root === scene) {
      if (!g.boundingBox) g.computeBoundingBox();
      bounds.copy(g.boundingBox).applyMatrix4(o.matrixWorld);
      if (bounds.max.z < -36) district = 1;
      else if (bounds.min.z > 70) district = 2;
      else if (bounds.min.z > 10 && bounds.max.z < 70) district = 3;
    }
    const key = `${plain ? `plain|${m.flatShading}|${m.side}` : m.uuid}|${o.castShadow}|${o.receiveShadow}|${district}`;
    if (!buckets.has(key)) buckets.set(key, { plain, meshes: [] });
    buckets.get(key).meshes.push(o);
  })(root);

  const rel = new THREE.Matrix4();
  for (const { plain, meshes } of buckets.values()) {
    if (meshes.length < 2) continue;
    if (!plain && !meshes.every((o) => o.geometry.attributes.uv)) continue;
    const first = meshes[0];
    const indexed = meshes.some(o => o.geometry.index !== null);
    const geos = meshes.map((o) => {
      const g = o.geometry.clone();
      // Keep shared vertices on turned posts, wheels and trees. Unrolling
      // every triangle repeats the same vertex shader work on fine props.
      if (indexed && !g.index) {
        const count = g.attributes.position.count;
        const Index = count > 65535 ? Uint32Array : Uint16Array;
        const indices = new Index(count);
        for (let i = 0; i < count; i++) indices[i] = i;
        g.setIndex(new THREE.BufferAttribute(indices, 1));
      }
      for (const name of Object.keys(g.attributes)) {
        const needed = name === 'position' || name === 'normal' ||
          (!plain && name === 'uv') || (!plain && o.material.vertexColors && name === 'color');
        if (!needed) g.deleteAttribute(name);
      }
      g.applyMatrix4(rel.multiplyMatrices(toRoot, o.matrixWorld));
      if (plain) {
        const n = g.attributes.position.count, c = o.material.color;
        const col = new Float32Array(n * 3);
        for (let i = 0; i < col.length; i += 3) {
          col[i] = c.r; col[i + 1] = c.g; col[i + 2] = c.b;
        }
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      }
      return g;
    });
    const material = plain
      ? new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: first.material.flatShading, side: first.material.side })
      : first.material;
    const merged = new THREE.Mesh(mergeGeometries(geos, false), material);
    merged.castShadow = first.castShadow;
    merged.receiveShadow = first.receiveShadow;
    for (const o of meshes) {
      let parent = o.parent;
      parent.remove(o);
      o.geometry.dispose();
      // a group emptied by this is only a husk
      while (parent !== root && parent.type === 'Group' && !parent.children.length && !skip.has(parent)) {
        const up = parent.parent;
        up.remove(parent);
        parent = up;
      }
    }
    for (const g of geos) g.dispose();
    root.add(merged);
  }
}
{
  const blocks = buildWharves(scene, banks, box, cylBetween);
  // whatever is animated, or is asked after by name later, is left alone
  const moving = [
    player, beacon, diana, train, whale,
    ...markers.map((m) => m.g), ...gulls.map((gl) => gl.g),
    ...bobbers.map((b) => b.obj), ...wanderers.map((w) => w.g),
  ];
  bake(scene, new Set([...moving, ...occluders]));
  for (const group of [train, diana, whale, ...bobbers.map((b) => b.obj), ...wanderers.map((w) => w.g)]) bake(group);
  for (const w of wanderers) w.g = pedestrianLOD(w.g);
  blocks.push({ x: LIBERTY.x, z: LIBERTY.z, w: 10, d: 10, h: 10 });
  for (const lot of streetLots) blocks.push({ ...lot, h: lot.floors * FLOOR_H });
  reflectHarbor = harborMirror(WATER_Y, blocks, bridgeCameraMesh, bobbers, shipMats);
}

const updateLamps = streetLighting(scene, lamps);
const groundHeight = walkingSurface(scene, groundSurfaces);
shadeGround([...groundSurfaces, manhattan.material[0], decking], colliders, roundColliders, player.position);

// Restore a returning walker's chart before the first frame.
for (const id of save.charted) {
  const m = markers.find((mk) => mk.site.id === id);
  if (m) chartSite(m, { silent: true });
}
if (save.epilogueShown) {
  state.epilogueShown = true;
  applyDusk(1); // the tide turned in an earlier session; the dusk holds
}

// The web font usually lands after the labels were first inked; ink them again.
if (document.fonts) {
  Promise.all([
    document.fonts.load("italic 600 72px 'EB Garamond'"),
    document.fonts.load("500 84px 'EB Garamond'"),
    document.fonts.load("600 64px 'EB Garamond'"),
  ]).catch(() => {}).then(() => document.fonts.ready).then(() => {
    for (const r of labelRedraws) { r.draw(); r.tex.needsUpdate = true; }
    for (const L of landmarkLabels) L.elW = 0; // the chart's type has changed width
  });
}

// The island is built; the gangway can open.
{
  const startBtn = document.getElementById('start-btn');
  startBtn.textContent = save.charted.length > 0 ? 'Return ashore' : 'Go ashore';
  startBtn.disabled = false;
  document.getElementById('load-note').classList.add('hidden'); // in case the slow-load note had appeared
}

animate();
