import * as THREE from 'three';
import type { Stage } from '../../../shared/model';
import type { Mood } from './Dragon';

/** The parts of a pet that move, so one animation can drive every species. */
export interface Rig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  headY: number;
  bodyY: number;
  headR: number;
  eyeY: number;
  tail?: THREE.Object3D;
  tongue?: THREE.Object3D;
  ears: THREE.Object3D[];
  wings: THREE.Object3D[];
  arms: THREE.Object3D[];
  eyes: THREE.Group;
  shut: THREE.Group;
  smile: THREE.Object3D;
  frown: THREE.Object3D;
  open: THREE.Object3D;
  egg?: THREE.Object3D;
  /** pink hearts that replace the eyes when the pet feels loved */
  hearts: THREE.Group;
  /** things that appear for a moment: a bed for sleeping, a cookie for eating, a ball for playing */
  bed: THREE.Group;
  treat: THREE.Group;
  ball: THREE.Mesh;
  /** a downloaded model standing in for the built-in one */
  external?: THREE.Object3D;
  /** the angle a pet rests at: four-legged pets stand turned a little, so that you see their side */
  yaw0?: number;
  /** height of the cookie at the mouth */
  treatY?: number;
  /** how big the pet stands compared with the usual (tall animals are made smaller to fit) */
  size?: number;
}

/* ---------- materials ---------- */

/** Fine hair-like noise that makes the fur catch the light. Shared by every pet. */
let furTexture: THREE.CanvasTexture | undefined;
function furMap() {
  if (furTexture) return furTexture;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#808080';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const len = 5 + Math.random() * 9;
    const a = Math.PI / 2 + (Math.random() - 0.5) * 0.9;
    const v = Math.random() > 0.5 ? 175 : 70;
    g.strokeStyle = `rgb(${v} ${v} ${v})`;
    g.globalAlpha = 0.35;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    g.stroke();
  }
  furTexture = new THREE.CanvasTexture(c);
  furTexture.wrapS = furTexture.wrapT = THREE.RepeatWrapping;
  furTexture.repeat.set(3, 3);
  return furTexture;
}

/** Rows of overlapping scales, for a bumpy reptile skin. */
let scaleTexture: THREE.CanvasTexture | undefined;
function scaleMap() {
  if (scaleTexture) return scaleTexture;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#404040';
  g.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 16; row++) {
    for (let col = 0; col < 16; col++) {
      const x = col * 16 + (row % 2 ? 8 : 0);
      const y = row * 14;
      const grad = g.createRadialGradient(x, y, 1, x, y, 11);
      grad.addColorStop(0, '#f0f0f0');
      grad.addColorStop(1, '#303030');
      g.fillStyle = grad;
      g.beginPath();
      g.arc(x, y, 10, 0, Math.PI * 2);
      g.fill();
    }
  }
  scaleTexture = new THREE.CanvasTexture(c);
  scaleTexture.wrapS = scaleTexture.wrapT = THREE.RepeatWrapping;
  scaleTexture.repeat.set(6, 6);
  return scaleTexture;
}
const lighter = (color: string, by: number) => new THREE.Color(color).lerp(new THREE.Color('#ffffff'), by);
/** Soft fur: a rough surface with a velvety glow at the edges. */
const fur = (color: string, bump = 0.7) => {
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.92, sheen: 0.6, sheenRoughness: 0.5, sheenColor: lighter(color, 0.35), bumpMap: furMap(), bumpScale: bump });
  m.userData.fur = true;
  return m;
};

/** Thousands of tiny strands as a see-through pattern, for the fur shells. */
let strandTexture: THREE.CanvasTexture | undefined;
function strandMap() {
  if (strandTexture) return strandTexture;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const img = g.createImageData(128, 128);
  for (let i = 0; i < 128 * 128; i++) {
    const v = Math.pow(Math.random(), 0.7) * 255;
    img.data.set([v, v, v, 255], i * 4);
  }
  g.putImageData(img, 0, 0);
  strandTexture = new THREE.CanvasTexture(c);
  strandTexture.wrapS = strandTexture.wrapT = THREE.RepeatWrapping;
  strandTexture.repeat.set(10, 10);
  return strandTexture;
}
const shellCache = new WeakMap<THREE.Material, THREE.Material[]>();
const SHELLS = 5;
/** Real-looking fur: a few see-through layers wrapped round each furry shape, each a little bigger than the last, so strands stand up from the skin. */
function furShells(rig: Rig) {
  const todo: THREE.Mesh[] = [];
  rig.root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !(m.material as THREE.Material).userData?.fur) return;
    m.geometry.computeBoundingSphere();
    const k = Math.max(m.scale.x, m.scale.y, m.scale.z);
    if (m.geometry.boundingSphere!.radius * k >= 0.2) todo.push(m);
  });
  for (const m of todo) {
    const base = m.material as THREE.MeshPhysicalMaterial;
    let layers = shellCache.get(base);
    if (!layers) {
      layers = [];
      for (let i = 0; i < SHELLS; i++) {
        const t = (i + 1) / SHELLS;
        const sm = new THREE.MeshStandardMaterial({ color: base.color.clone().multiplyScalar(0.62 + 0.38 * t), roughness: 1, alphaMap: strandMap(), alphaTest: 0.1 + 0.72 * t * t });
        const off = (0.045 * t).toFixed(4);
        // push the layer out by `off` measured in the real world, however much the shape is stretched
        sm.onBeforeCompile = (sh) => {
          sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
vec3 sc = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));
transformed += normalize(normal / sc) / sc * ${off};`);
        };
        sm.customProgramCacheKey = () => 'shell' + off;
        layers.push(sm);
      }
      shellCache.set(base, layers);
    }
    for (const sm of layers) {
      const shell = new THREE.Mesh(m.geometry, sm);
      shell.receiveShadow = true;
      m.add(shell);
    }
  }
}
/** Smooth skin or feathers. */
const skin = (color: string, rough = 0.55) => new THREE.MeshPhysicalMaterial({ color, roughness: rough, sheen: 0.15, sheenColor: lighter(color, 0.3) });
/** Wet and shiny: eyes, noses and beaks. */
const gloss = (color: string) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.08 });

/* ---------- shapes ---------- */

const mesh = (g: THREE.BufferGeometry, m: THREE.Material) => {
  const o = new THREE.Mesh(g, m);
  o.castShadow = o.receiveShadow = true;
  return o;
};
const ell = (r: number, sx: number, sy: number, sz: number, m: THREE.Material) => {
  const o = mesh(new THREE.SphereGeometry(r, 36, 28), m);
  o.scale.set(sx, sy, sz);
  return o;
};
/** A cone with its base at the origin, pointing up. */
const spike = (r: number, h: number, m: THREE.Material, seg = 24) => {
  const g = new THREE.ConeGeometry(r, h, seg);
  g.translate(0, h / 2, 0);
  return mesh(g, m);
};
const put = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): T => {
  o.position.set(x, y, z);
  o.rotation.set(rx, ry, rz);
  return o;
};
/** Registers an ear, wing or arm and remembers how it rests. */
const part = (list: THREE.Object3D[], o: THREE.Object3D, side: number) => {
  o.userData = { rx: o.rotation.x, rz: o.rotation.z, side };
  list.push(o);
  return o;
};
/** A pear-shaped body: wider at the bottom, rounded on top. */
function pear(R: number, h: number, taper: number, m: THREE.Material) {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 30; i++) {
    const t = i / 30;
    const a = t * Math.PI;
    pts.push(new THREE.Vector2(Math.max(Math.sin(a) * R * (1 + taper * (1 - t * 2)), 0.0001), -Math.cos(a) * h));
  }
  return mesh(new THREE.LatheGeometry(pts, 48), m);
}
/** A tube that thins from r0 to r1 along a curve; used for tails and whiskers. */
function tube(points: [number, number, number][], r0: number, r1: number, m: THREE.Material, segs = 28) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const g = new THREE.TubeGeometry(curve, segs, 1, 14, false);
  const pos = g.attributes.position!;
  const ring = 15;
  for (let j = 0; j <= segs; j++) {
    const c = curve.getPointAt(j / segs);
    const r = r0 + (r1 - r0) * (j / segs) ** 0.8;
    for (let k = 0; k < ring; k++) {
      const i = j * ring + k;
      pos.setXYZ(i, c.x + (pos.getX(i) - c.x) * r, c.y + (pos.getY(i) - c.y) * r, c.z + (pos.getZ(i) - c.z) * r);
    }
  }
  g.computeVertexNormals();
  const out = new THREE.Group();
  out.add(mesh(g, m));
  const end = curve.getPointAt(1);
  out.add(put(ell(r1, 1, 1, 1, m), end.x, end.y, end.z));
  return out;
}
const whiskers = (rig: Rig, side: number, x: number, y: number, z: number, len = 0.55) => {
  const m = new THREE.MeshStandardMaterial({ color: '#f4f4f4', roughness: 0.6 });
  for (const k of [-1, 0, 1]) {
    const w = tube([[0, 0, 0], [side * len * 0.5, k * 0.04 + 0.03, 0.06], [side * len, k * 0.12 - 0.02, 0.02]], 0.008, 0.003, m, 8);
    w.position.set(x, y + k * 0.045, z);
    rig.head.add(w);
  }
};
const toes = (parent: THREE.Object3D, x: number, y: number, z: number, r: number, m: THREE.Material, n = 3) => {
  for (let i = 0; i < n; i++) parent.add(put(ell(r, 1, 0.8, 1.1, m), x + (i - (n - 1) / 2) * r * 1.5, y, z + r * 0.4 - Math.abs(i - (n - 1) / 2) * r * 0.35));
};

/** A heart you can see from the side, for heart eyes. */
function heart(size: number, m: THREE.Material) {
  const sh = new THREE.Shape();
  sh.moveTo(0, -0.5);
  sh.bezierCurveTo(-0.95, 0.05, -0.55, 0.85, 0, 0.4);
  sh.bezierCurveTo(0.55, 0.85, 0.95, 0.05, 0, -0.5);
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.22, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.07, bevelSegments: 4, curveSegments: 18 });
  g.center();
  g.scale(size, size, size);
  return mesh(g, m);
}
/** The bed, cookie and ball that the moods bring along. */
function props(rig: Rig) {
  const pink = fur('#ffb6d0', 0.4);
  rig.bed.add(put(ell(1.12, 1, 0.16, 1.12, pink), 0, 0.02, 0), put(mesh(new THREE.TorusGeometry(1.02, 0.15, 16, 48), fur('#ff8fb8', 0.5)), 0, 0.12, 0, Math.PI / 2), put(ell(0.5, 1.2, 0.55, 0.8, fur('#ffffff', 0.4)), 0, 0.32, -0.62));
  const cookie = mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.08, 28), skin('#d9a35b', 0.7));
  cookie.rotation.x = Math.PI / 2;
  rig.treat.add(cookie);
  for (const [x, y] of [[-0.07, 0.05], [0.08, 0.08], [0.02, -0.08], [0.1, -0.04]] as const) rig.treat.add(put(ell(0.03, 1, 1, 0.6, skin('#5a3a22', 0.8)), x, y, 0.04));
  rig.treat.position.set(0, 1.2, 0.84);
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const g = c.getContext('2d')!;
  ['#ff5d73', '#ffd23f', '#3fb8ff', '#ffffff', '#7ddc6f', '#ff9f43', '#c58cf0', '#ffffff'].forEach((col, i) => { g.fillStyle = col; g.fillRect(i * 32, 0, 32, 128); });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  rig.ball.material = new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.35, clearcoat: 0.5 });
  rig.ball.position.set(1.05, 0.3, 0.55);
  rig.bed.visible = rig.treat.visible = rig.ball.visible = rig.hearts.visible = false;
}

/* ---------- looks ---------- */

/** The pet moods, plus the cheering that Bobo does on the finish screen. */
export type PoseMood = Mood | 'cheer';

type Look = [body: string, belly: string, iris: string];
const LOOKS: Record<string, Look> = {
  baby_dragon_01: ['#4fa371', '#f0dc98', '#e8a23a'], forest_fox_01: ['#e5772f', '#fbe9d0', '#c9852a'], moon_cat_01: ['#8e909c', '#e9e6ee', '#7fcf6a'],
  happy_dog_01: ['#c28a4d', '#efd3a6', '#5a3a20'], sky_bunny_01: ['#e6dfd6', '#fbf8f3', '#7a4a3a'], pocket_hamster_01: ['#e4a977', '#ffe9cf', '#2a2018'],
  ocean_otter_01: ['#8f6a4c', '#e5c49f', '#3a2a1f'], tiny_turtle_01: ['#8a9f5c', '#e8dfae', '#3a3a1a'], sun_parrot_01: ['#f2c63f', '#fff0a8', '#2a2018'],
  snow_penguin_01: ['#2b3646', '#fafcff', '#3a2a1f'], tiny_panda_01: ['#f5f5f2', '#ffffff', '#3a2a1f'], garden_hedgehog_01: ['#8e6648', '#ecd0a6', '#2a2018'],
  grey_wolf_01: ['#8a94a3', '#e8ecf1', '#d9a21b'], spot_cow_01: ['#f6f6f6', '#ffffff', '#3a2a1f'], pink_pig_01: ['#f6b5c0', '#fbd5db', '#2a2018'],
  cheeky_monkey_01: ['#9a6b43', '#f0d3ae', '#2a2018'], sleepy_koala_01: ['#aab1b9', '#eef1f4', '#2a2018'], lion_cub_01: ['#e8b04a', '#f7dfa8', '#5a3a1a'],
  tiger_cub_01: ['#f0932b', '#fff1dc', '#6fae3a'], tall_giraffe_01: ['#e6b64e', '#f6e2ac', '#3a2a1f'], striped_zebra_01: ['#f4f4f4', '#ffffff', '#2a2018'],
  brown_bear_01: ['#8b5a3c', '#d9b38c', '#2a2018'], forest_deer_01: ['#c48a52', '#fff1dc', '#3a2a1f'], wild_horse_01: ['#7a4a2b', '#d9b38c', '#2a2018'],
  star_unicorn_01: ['#f7edff', '#ffffff', '#8a5fd0'], bobo_elephant: ['#9ccaf0', '#e3f2fc', '#2f4858'],
};
const DARK = '#25282f';
const PINK = '#f29c94';

/** Eyes, cheeks and the mouths for each mood, on the front of a round head. */
function face(rig: Rig, iris: string, o: { spread?: number; y?: number; mouth?: number; cheeks?: boolean; eye?: number; slit?: boolean } = {}) {
  const R = rig.headR;
  const spread = (o.spread ?? 0.36) * R;
  const y = (o.y ?? 0.08) * R;
  const eyeR = R * (o.eye ?? 0.15);
  const z = (x: number, yy: number, r = R) => Math.sqrt(Math.max(0.04, r * r - x * x - yy * yy));
  rig.eyeY = y;
  const ink = gloss('#14161a');
  const irisM = gloss(iris);
  const white = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const blush = new THREE.MeshStandardMaterial({ color: PINK, roughness: 1, transparent: true, opacity: 0.55 });
  for (const s of [-1, 1]) {
    const eye = new THREE.Group();
    eye.add(ell(eyeR, 1, 1.15, 0.7, ink));
    eye.add(put(ell(eyeR * 0.88, 1, 1.05, 0.4, irisM), 0, -eyeR * 0.05, eyeR * 0.42));
    eye.add(put(mesh(new THREE.TorusGeometry(eyeR * 0.84, eyeR * 0.1, 8, 28), skin('#1a1512', 0.6)), 0, -eyeR * 0.05, eyeR * 0.5));
    eye.add(put(mesh(new THREE.TorusGeometry(eyeR * 1.0, eyeR * 0.14, 8, 28), skin('#1a1512', 0.6)), 0, 0, eyeR * 0.08));
    eye.add(put(ell(eyeR * 0.38, o.slit ? 0.32 : 1, o.slit ? 1.9 : 1.1, 0.4, ink), 0, -eyeR * 0.05, eyeR * 0.6));
    eye.add(put(ell(eyeR * 0.3, 1, 1, 0.5, white), eyeR * 0.3, eyeR * 0.38, eyeR * 0.72), put(ell(eyeR * 0.14, 1, 1, 0.5, white), -eyeR * 0.3, -eyeR * 0.35, eyeR * 0.7));
    const ex = s * spread;
    eye.position.set(ex, y, z(ex, y) - eyeR * 0.1);
    eye.lookAt(ex * 1.6, y * 1.2, 5);
    rig.eyes.add(eye);
    rig.hearts.add(put(heart(eyeR * 2.5, gloss('#ff4d79')), ex, y, z(ex, y) + eyeR * 0.6));
    const arc = mesh(new THREE.TorusGeometry(eyeR * 1.05, eyeR * 0.28, 8, 18, Math.PI), skin(DARK, 0.7));
    rig.shut.add(put(arc, ex, y, z(ex, y), 0, 0, Math.PI));
    if (o.cheeks !== false) rig.head.add(put(ell(R * 0.14, 1, 0.7, 0.3, blush), s * R * 0.62, y - R * 0.22, z(R * 0.62, y - R * 0.22) * 0.97, 0, s * 0.7, 0));
  }
  const my = (o.mouth ?? -0.3) * R;
  const mz = z(0, my) * 0.99;
  const line = skin(DARK, 0.8);
  rig.smile = put(mesh(new THREE.TorusGeometry(R * 0.15, R * 0.026, 8, 24, Math.PI), line), 0, my + R * 0.1, mz, 0, 0, Math.PI);
  rig.frown = put(mesh(new THREE.TorusGeometry(R * 0.13, R * 0.026, 8, 24, Math.PI), line), 0, my - R * 0.02, mz);
  rig.open = put(ell(R * 0.11, 1, 1.1, 0.5, new THREE.MeshStandardMaterial({ color: '#6e2634', roughness: 0.4 })), 0, my, mz);
  rig.head.add(rig.eyes, rig.shut, rig.smile, rig.frown, rig.open, rig.hearts);
}

interface Base { headR?: number; bodyR?: number; bodyH?: number; taper?: number; bodyY?: number; headY?: number; headZ?: number; face?: Parameters<typeof face>[2]; arms?: boolean; pawColor?: string; legColor?: string; belly?: boolean; bellyScale?: [number, number, number]; footLen?: number }

/** A pear-shaped body and round head with arms, legs and paws; each species adds the rest. */
function base(petId: string, o: Base = {}): { rig: Rig; look: Look; bellyM: THREE.Material } {
  const look = LOOKS[petId] ?? LOOKS.baby_dragon_01!;
  const [bodyColor, bellyColor, iris] = look;
  const headR = o.headR ?? 0.84;
  const bodyR = o.bodyR ?? 0.68;
  const bodyH = o.bodyH ?? 0.78;
  const bodyY = o.bodyY ?? 0.78;
  const headY = o.headY ?? 1.6;
  const rig: Rig = {
    root: new THREE.Group(), body: new THREE.Group(), head: new THREE.Group(), headY, bodyY, headR, eyeY: 0, ears: [], wings: [], arms: [],
    eyes: new THREE.Group(), shut: new THREE.Group(), smile: new THREE.Group(), frown: new THREE.Group(), open: new THREE.Group(),
    hearts: new THREE.Group(), bed: new THREE.Group(), treat: new THREE.Group(), ball: new THREE.Mesh(new THREE.SphereGeometry(0.3, 32, 24)),
  };
  rig.ball.castShadow = true;
  rig.root.add(rig.body, rig.head, rig.bed, rig.treat, rig.ball);
  props(rig);
  const coat = fur(bodyColor);
  const bellyM = fur(bellyColor, 0.5);
  const pawM = o.pawColor ? fur(o.pawColor) : coat;
  const legM = o.legColor ? fur(o.legColor) : coat;

  rig.body.position.y = bodyY;
  rig.body.add(pear(bodyR, bodyH, o.taper ?? 0.16, coat));
  if (o.belly !== false) {
    const [sx, sy, sz] = o.bellyScale ?? [0.78, 0.8, 0.5];
    const belly = ell(bodyR, sx, sy, sz, bellyM);
    belly.position.set(0, -bodyR * 0.02, bodyR * 0.55);
    rig.body.add(belly);
  }
  const foot = o.footLen ?? 1;
  for (const s of [-1, 1]) {
    rig.body.add(put(ell(0.34, 0.95, 1.1, 1, legM), s * 0.4, -0.38, 0.05));
    const f = new THREE.Group();
    f.add(ell(0.2, 1, 0.62, 1.35 * foot, legM));
    toes(f, 0, -0.02, 0.26 * foot, 0.06, pawM);
    rig.body.add(put(f, s * 0.4, -bodyH + 0.04, 0.2));
    if (o.arms !== false) {
      const a = new THREE.Group();
      const upper = mesh(new THREE.CapsuleGeometry(0.13, 0.36, 8, 16), coat);
      upper.position.y = -0.22;
      const paw = ell(0.15, 1, 0.95, 1.05, pawM);
      paw.position.y = -0.48;
      a.add(upper, paw);
      toes(a, 0, -0.58, 0.1, 0.045, pawM);
      a.position.set(s * (bodyR * 0.88), 0.38, 0.12);
      a.rotation.set(0, 0, s * 0.22);
      rig.body.add(part(rig.arms, a, s));
    }
  }

  rig.head.position.set(0, headY, o.headZ ?? 0);
  rig.head.add(mesh(new THREE.SphereGeometry(headR, 48, 36), coat));
  face(rig, iris, o.face);
  return { rig, look, bellyM };
}

/** An ear: a flattened cone with an inner colour, tilted outward. */
function ear(rig: Rig, side: number, o: { x: number; y: number; z?: number; w: number; h: number; m: THREE.Material; inner?: THREE.Material; tilt?: number; yaw?: number; seg?: number }) {
  const g = new THREE.Group();
  const outer = spike(o.w, o.h, o.m, o.seg ?? 24);
  outer.scale.z = 0.38;
  g.add(outer);
  if (o.inner) {
    const inner = spike(o.w * 0.62, o.h * 0.78, o.inner, o.seg ?? 24);
    inner.scale.z = 0.3;
    inner.position.set(0, o.h * 0.02, o.w * 0.16);
    g.add(inner);
  }
  put(g, side * o.x, o.y, o.z ?? 0, 0, side * (o.yaw ?? 0.25), -side * (o.tilt ?? 0.3));
  rig.head.add(part(rig.ears, g, side));
  return g;
}
const snout = (rig: Rig, m: THREE.Material, noseColor: string, o: { r?: number; len?: number; y?: number; z?: number; nose?: number }) => {
  const R = rig.headR;
  const r = o.r ?? 0.3;
  rig.head.add(put(ell(R * r, 1.05, 0.82, o.len ?? 1.15, m), 0, R * (o.y ?? -0.25), R * (o.z ?? 0.62)));
  rig.head.add(put(ell(R * (o.nose ?? 0.1), 1.25, 0.85, 0.95, gloss(noseColor)), 0, R * (o.y ?? -0.25) + R * 0.1, R * ((o.z ?? 0.62) + r * (o.len ?? 1.15) * 0.92)));
};
/** A flat dark mark lying on a round surface at direction `dir` from the centre, `len` long and `w` wide, tilted by `roll`. */
function band(parent: THREE.Object3D, m: THREE.Material, dir: [number, number, number], radius: number, len: number, w: number, roll = 0) {
  const d = new THREE.Vector3(...dir).normalize();
  const o = ell(w, 1, len / w, 0.4, m);
  o.position.copy(d).multiplyScalar(radius * 0.985);
  o.lookAt(d.clone().multiplyScalar(radius * 2));
  o.rotateZ(roll);
  parent.add(o);
}
const headMesh = (rig: Rig) => rig.head.children[0] as THREE.Mesh;


/* ---------- realistic four-legged build ---------- */

/** A limb from point a to point b that thins from r0 to r1, with round joints. */
function limb(a: [number, number, number], b: [number, number, number], r0: number, r1: number, m: THREE.Material) {
  const A = new THREE.Vector3(...a);
  const B = new THREE.Vector3(...b);
  const out = new THREE.Group();
  const cyl = mesh(new THREE.CylinderGeometry(r0, r1, A.distanceTo(B), 20, 1), m);
  cyl.position.copy(A).add(B).multiplyScalar(0.5);
  cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), A.clone().sub(B).normalize());
  out.add(cyl, put(ell(r0, 1, 1, 1, m), ...a), put(ell(r1, 1, 1, 1, m), ...b));
  return out;
}
/** A flat mark lying on an ellipsoid with radii `rad`, at height y and length z, facing outward on `side`. */
function decal(parent: THREE.Object3D, rad: [number, number, number], m: THREE.Material, side: number, y: number, z: number, w: number, h: number, roll = 0) {
  const [rx, ry, rz] = rad;
  const k = Math.sqrt(Math.max(0.02, 1 - (y / ry) ** 2 - (z / rz) ** 2));
  const x = side * rx * k;
  const n = new THREE.Vector3(x / (rx * rx), y / (ry * ry), z / (rz * rz)).normalize();
  // a copy without fur layers, floating just above the fur, so the mark is not buried
  const flat = (m as THREE.MeshPhysicalMaterial).clone();
  flat.userData = {};
  const o = ell(w, 1, h / w, 0.3, flat);
  o.position.set(x, y, z).addScaledVector(n, 0.04);
  o.lookAt(o.position.clone().add(n));
  o.rotateZ(roll);
  parent.add(o);
}

interface Quad { hs?: number; len?: number; girth?: number; bodyY?: number; headUp?: number; headFwd?: number; neckR?: number; face?: Parameters<typeof face>[2]; legColor?: string; pawColor?: string; legR?: number; foreScale?: number; hind?: number; belly?: boolean; bib?: boolean; bed?: number }
interface Q { rig: Rig; look: Look; coat: THREE.Material; bellyM: THREE.Material; legM: THREE.Material; pawM: THREE.Material; len: number; girth: number; bodyY: number; headUp: number; headFwd: number; rad: [number, number, number]; tail: [number, number, number]; hs: number }

/**
 * An animal that stands on four legs: a long body, a neck and a smaller head (the head keeps the same
 * drawing as before, just scaled down, so the ears, snouts and manes still fit). Seen turned a little, so the side shows.
 */
function quad(petId: string, o: Quad = {}): Q {
  const look = LOOKS[petId] ?? LOOKS.baby_dragon_01!;
  const [bodyColor, bellyColor, iris] = look;
  const R = 0.84;
  const hs = o.hs ?? 0.72;
  const len = o.len ?? 0.95;
  const g = o.girth ?? 1;
  const bodyY = o.bodyY ?? 1.12;
  const headUp = o.headUp ?? 0.55;
  const headFwd = o.headFwd ?? len * 1.02;
  const rig: Rig = {
    root: new THREE.Group(), body: new THREE.Group(), head: new THREE.Group(), headY: bodyY + headUp, bodyY, headR: R, eyeY: 0, ears: [], wings: [], arms: [],
    eyes: new THREE.Group(), shut: new THREE.Group(), smile: new THREE.Group(), frown: new THREE.Group(), open: new THREE.Group(),
    hearts: new THREE.Group(), bed: new THREE.Group(), treat: new THREE.Group(), ball: new THREE.Mesh(new THREE.SphereGeometry(0.3, 32, 24)),
    yaw0: 0.9,
  };
  rig.ball.castShadow = true;
  rig.root.add(rig.body, rig.head, rig.bed, rig.treat, rig.ball);
  props(rig);
  rig.bed.scale.set(1.15, 1, o.bed ?? 1.45);
  rig.treatY = bodyY + headUp - 0.2;
  rig.treat.position.set(0, rig.treatY, headFwd + 0.62);
  rig.ball.position.set(1.15, 0.3, headFwd + 0.2);

  const coat = fur(bodyColor);
  const bellyM = fur(bellyColor, 0.5);
  const legM = o.legColor ? fur(o.legColor) : coat;
  const pawM = o.pawColor ? fur(o.pawColor) : legM;
  const rad: [number, number, number] = [0.5 * g, 0.5 * g, len];

  rig.body.position.y = bodyY;
  rig.body.add(
    ell(1, rad[0], rad[1], rad[2], coat),
    put(ell(0.52 * g, 1, 1.04, 1.05, coat), 0, 0.02, len * 0.5),
    put(ell(0.5 * g, 1.02, 1.02, 1.1, coat), 0, 0.03, -len * 0.5),
  );
  if (o.belly !== false) rig.body.add(put(ell(1, 0.4 * g, 0.3, len * 0.85, bellyM), 0, -0.3, 0.02));
  if (o.bib !== false && o.belly !== false) rig.body.add(put(ell(0.3 * g, 1, 1.25, 0.7, bellyM), 0, 0.02, len * 0.72));
  // the neck rises from the shoulders to the head
  rig.body.add(tube([[0, 0.12, len * 0.38], [0, headUp * 0.55, headFwd * 0.82], [0, headUp - 0.04, headFwd - 0.12]], (o.neckR ?? 0.44) * g, R * hs * 0.82, coat, 16));

  const drop = bodyY - 0.15;
  const lr = o.legR ?? 0.15;
  const fs = o.foreScale ?? 1;
  for (const s of [-1, 1]) {
    // front leg: hangs from the shoulder and swings when the pet waves
    const a = new THREE.Group();
    a.add(limb([0, 0, 0], [0, -drop * 0.42, 0], lr * 1.3 * fs, lr * 1.0 * fs, coat));
    a.add(limb([0, -drop * 0.42, 0], [0, -(drop - 0.09), 0.01], lr * 0.98 * fs, lr * 0.76 * fs, legM));
    a.add(put(ell(lr * 1.18, 1, 0.62, 1.4, pawM), 0, -drop + 0.07, 0.07));
    toes(a, 0, -drop + 0.05, 0.2, lr * 0.32, pawM);
    a.position.set(s * 0.33 * g, -0.15, len * 0.5);
    rig.body.add(part(rig.arms, a, s));
    // hind leg: thigh, then the lower leg bending back at the hock
    const h = o.hind ?? 1;
    const hz = -len * 0.5;
    rig.body.add(put(ell(0.32 * h, 0.9, 1.25, 1.2, coat), s * 0.38 * g, -0.08, hz));
    rig.body.add(limb([s * 0.37 * g, -0.32, hz - 0.02], [s * 0.34 * g, -bodyY + 0.42, hz - 0.2], lr * 1.05, lr * 0.8, coat));
    rig.body.add(limb([s * 0.34 * g, -bodyY + 0.42, hz - 0.2], [s * 0.34 * g, -bodyY + 0.1, hz - 0.08], lr * 0.8, lr * 0.85, legM));
    const f = new THREE.Group();
    f.add(ell(lr * 1.18, 1, 0.62, 1.5, pawM));
    toes(f, 0, -0.01, 0.22, lr * 0.32, pawM);
    rig.body.add(put(f, s * 0.34 * g, -bodyY + 0.07, hz + 0.02));
  }

  rig.head.position.set(0, bodyY + headUp, headFwd);
  rig.head.scale.setScalar(hs);
  rig.head.add(mesh(new THREE.SphereGeometry(R, 48, 36), coat));
  face(rig, iris, o.face);
  return { rig, look, coat, bellyM, legM, pawM, len, girth: g, bodyY, headUp, headFwd, rad, tail: [0, 0.14, -len * 0.92], hs };
}
/** Hangs a tail from the rump: a tube along `pts`, plus anything in `tip`. */
function tailOf(q: Q, pts: [number, number, number][], r0: number, r1: number, m: THREE.Material, tip?: THREE.Object3D, segs = 28) {
  const t = new THREE.Group();
  t.add(tube(pts, r0, r1, m, segs));
  if (tip) t.add(tip);
  t.position.set(...q.tail);
  q.rig.tail = t;
  q.rig.body.add(t);
  return t;
}
/** Dark rings round a leg (zebra, tiger). */
function legRings(q: Q, m: THREE.Material, n: number, r: number) {
  for (const s of [-1, 1]) {
    for (let i = 0; i < n; i++) {
      const y = -q.bodyY + 0.3 + i * (q.bodyY - 0.7) / n;
      for (const z of [-q.len * 0.5 - 0.18, q.len * 0.5]) {
        const ring = mesh(new THREE.TorusGeometry(r, r * 0.22, 8, 20), m);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(s * 0.34 * q.girth, y + (z > 0 ? 0.15 : 0), z);
        q.rig.body.add(ring);
      }
    }
  }
}
/**
 * A long horse-style head instead of the round one: a tapered skull, a soft muzzle with nostrils,
 * a jaw, and eyes set on the sides. Returns the surface point at a place along the face, for markings.
 */
function equineHead(rig: Rig, coat: THREE.Material, pad: THREE.Material, o: { len?: number; skull?: number; muzzle?: number; tilt?: number; eye?: number; stripes?: boolean } = {}) {
  const R = rig.headR;
  const len = o.len ?? 2.7;
  const sk = o.skull ?? 0.64;
  const mz = o.muzzle ?? 0.32;
  const a = o.tilt ?? 0.45;
  const radius = (t: number) => {
    let r = sk + (mz - sk) * Math.pow(Math.min(1, Math.max(0, (t - 0.15) / 0.72)), 0.85) + 0.04 * Math.exp(-(((t - 0.94) / 0.06) ** 2));
    if (t < 0.14) r *= Math.sqrt(Math.max(0, 1 - ((0.14 - t) / 0.14) ** 2));
    if (t > 0.95) r *= Math.sqrt(Math.max(0, 1 - ((t - 0.95) / 0.05) ** 2));
    return Math.max(r * R, 0.0001);
  };
  const N = 110;
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= N; i++) pts.push(new THREE.Vector2(radius(i / N), (-0.55 + (i / N) * len) * R));
  const g = new THREE.LatheGeometry(pts, 48);
  g.rotateX(Math.PI / 2);
  g.scale(0.8, 1.22, 1);
  g.rotateX(a);
  if (o.stripes) {
    // dark bands round the face, plain dark on the nose
    const pos = g.attributes.position!;
    const col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const t = Math.min(1, Math.max(0, ((pos.getZ(i) - pos.getY(i) * Math.tan(a) * 0) / R + 0.55) / len));
      const band = (t * 9) % 1;
      const dark = t > 0.8 ? 0.35 : band < 0.42 && t > 0.08 ? 0.1 : 1;
      col.set([dark, dark, dark], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }
  const hm = headMesh(rig);
  hm.geometry.dispose();
  hm.geometry = g;
  hm.material = coat;
  const d = new THREE.Vector3(0, -Math.sin(a), Math.cos(a));
  const up = new THREE.Vector3(0, Math.cos(a), Math.sin(a));
  const at = (t: number, lift = 0) => d.clone().multiplyScalar((-0.55 + t * len) * R).addScaledVector(up, radius(t) * lift);
  const dark = gloss('#14100e');
  const tip = at(0.97);
  rig.head.add(put(ell(R * mz * 1.02, 0.86, 0.95, 1.0, pad), tip.x, tip.y, tip.z - R * 0.08, a));
  for (const s of [-1, 1]) {
    const n = at(0.985, 0.35);
    rig.head.add(put(ell(R * 0.05, 0.9, 1.5, 0.45, dark), s * R * 0.1, n.y, n.z + R * 0.01, a - 0.5, s * 0.3, s * 0.4));
  }
  // jaw and cheek
  const j = at(0.28, -0.55);
  rig.head.add(put(ell(R * 0.3, 0.8, 0.95, 1.1, coat), 0, j.y + R * 0.05, j.z + R * 0.1, a * 0.6));
  // eyes on the sides of the skull
  const e = at(0.3, 0.4);
  const ex = radius(0.3) * 0.8 * 0.92 + 0.17;
  const place = (grp: THREE.Group, push: number, extra: number) => grp.children.forEach((c, i) => {
    const s = i === 0 ? -1 : 1;
    c.position.set(s * ex * push, e.y, e.z);
    c.rotation.set(0, s * 0.95, extra);
    c.scale.setScalar(1.25);
  });
  place(rig.eyes, 1.0, 0);
  place(rig.hearts, 1.08, 0);
  place(rig.shut, 1.0, Math.PI);
  // the mouth is a small line on the muzzle
  const m = at(0.985, -0.55);
  for (const part of [rig.smile, rig.frown, rig.open]) {
    part.position.set(0, m.y + (part === rig.smile ? R * 0.1 : 0), m.z - R * 0.02);
    part.rotation.x = part === rig.smile ? Math.PI : 0;
    part.scale.multiplyScalar(0.5);
  }
  return { at, d, up, a, radius };
}
/** Pointed ears and a ruff are head things; this puts spines on the back of the body. */
function spines(q: Q, dark: THREE.Material, tip: THREE.Material, n: number) {
  const up = new THREE.Vector3(0, 1, 0);
  const [rx, ry, rz] = q.rad;
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996;
    const y = 0.15 + (i / n) * 0.85;
    const ring = Math.sqrt(1 - y * y);
    const dir = new THREE.Vector3(Math.cos(a) * ring, y, Math.sin(a) * ring);
    if (dir.z > 0.55) continue;
    const p = new THREE.Vector3(dir.x * rx, dir.y * ry, dir.z * rz);
    const nrm = new THREE.Vector3(dir.x / rx, dir.y / ry, dir.z / rz).normalize().add(new THREE.Vector3(0, 0, -0.25)).normalize();
    const sp = new THREE.Group();
    sp.add(spike(0.06, 0.34, dark, 8), put(spike(0.03, 0.12, tip, 8), 0, 0.22, 0));
    sp.position.copy(p.multiplyScalar(0.96));
    sp.quaternion.setFromUnitVectors(up, nrm);
    q.rig.body.add(sp);
  }
}

const QUAD: Record<string, (stage: Stage) => Rig> = {
  forest_fox_01() {
    const q = quad('forest_fox_01', { len: 0.88, girth: 0.84, bodyY: 1.08, headUp: 0.5, hs: 0.62, legR: 0.12, face: { mouth: -0.38, y: 0.12, spread: 0.4, slit: true }, legColor: '#33261f', pawColor: '#241a16', neckR: 0.38 });
    const { rig, look } = q;
    const coat = fur(look[0]);
    const white = fur('#ffffff', 0.5);
    const R = rig.headR;
    for (const s of [-1, 1]) {
      ear(rig, s, { x: 0.5, y: 0.7, w: 0.25, h: 0.58, m: fur('#33261f'), inner: white, tilt: 0.22 });
      rig.head.add(put(ell(R * 0.3, 1, 0.75, 0.6, white), s * R * 0.55, -R * 0.22, R * 0.45, 0, s * 0.7, s * 0.25));
    }
    snout(rig, white, DARK, { r: 0.3, len: 1.4, y: -0.28, z: 0.62 });
    rig.head.add(put(ell(R * 0.3, 1, 0.6, 0.8, coat), 0, -R * 0.02, R * 0.7));
    tailOf(q, [[0, 0, 0], [0, 0.04, -0.5], [0, 0.0, -1.0], [0, -0.15, -1.45]], 0.16, 0.3, coat, put(ell(0.29, 1, 1, 1.3, white), 0, -0.15, -1.55), 24);
    rig.size = 0.9;
    return rig;
  },
  moon_cat_01() {
    const q = quad('moon_cat_01', { len: 0.84, girth: 0.78, bodyY: 1.0, headUp: 0.5, hs: 0.64, legR: 0.11, face: { mouth: -0.4, y: 0.1, spread: 0.4, slit: true }, neckR: 0.36 });
    const { rig, look } = q;
    const coat = fur(look[0]);
    const stripe = fur('#4a4c58');
    const R = rig.headR;
    for (const s of [-1, 1]) {
      ear(rig, s, { x: 0.5, y: 0.7, w: 0.3, h: 0.5, m: coat, inner: skin('#f5a9c6'), tilt: 0.25, seg: 4, yaw: 0.2 });
      whiskers(rig, s, s * R * 0.3, -R * 0.27, R * 0.74);
      rig.head.add(put(ell(R * 0.2, 1, 0.8, 0.7, fur(look[1], 0.4)), s * R * 0.16, -R * 0.3, R * 0.7));
      for (let i = 0; i < 4; i++) decal(q.rig.body, q.rad, stripe, s, 0.28 - i * 0.05, 0.5 - i * 0.3, 0.05, 0.28, s * 0.2);
    }
    for (const x of [-0.14, 0, 0.14]) rig.head.add(put(ell(R * 0.035, 1, 3.5 - Math.abs(x) * 6, 0.4, stripe), x * R, R * 0.66, R * 0.55, -0.9));
    rig.head.add(put(ell(R * 0.075, 1.3, 0.8, 0.9, gloss('#f08aa8')), 0, -R * 0.15, R * 0.93));
    const t = tailOf(q, [[0, 0, 0], [0, 0.05, -0.55], [0, 0.35, -0.95], [0, 0.8, -0.95]], 0.1, 0.08, coat);
    for (const [y, z] of [[0.1, -0.7], [0.38, -0.95], [0.62, -0.95]] as const) t.add(put(mesh(new THREE.TorusGeometry(0.1, 0.035, 8, 16), stripe), 0, y, z, Math.PI / 2 + (y > 0.3 ? 0.3 : 0)));
    rig.size = 0.92;
    return rig;
  },
  happy_dog_01() {
    const q = quad('happy_dog_01', { len: 0.92, girth: 0.9, bodyY: 1.05, headUp: 0.52, hs: 0.66, legR: 0.14, face: { mouth: -0.4, spread: 0.38 }, neckR: 0.42 });
    const { rig, look } = q;
    const coat = fur(look[0]);
    const brown = fur('#7c4d2a');
    const R = rig.headR;
    for (const s of [-1, 1]) {
      const g = new THREE.Group();
      const flap = ell(0.24, 1, 2.0, 0.5, brown);
      flap.position.y = -0.3;
      g.add(flap);
      put(g, s * R * 0.84, R * 0.4, -R * 0.05, 0, 0, s * 0.38);
      rig.head.add(part(rig.ears, g, s));
    }
    snout(rig, fur(look[1], 0.5), DARK, { r: 0.34, len: 1.3, y: -0.26, z: 0.6, nose: 0.12 });
    rig.head.add(put(ell(R * 0.2, 1, 1.15, 0.5, brown), -R * 0.34, R * 0.14, R * 0.7, 0, -0.3, 0.2));
    rig.tongue = put(ell(R * 0.1, 1, 1.5, 0.35, skin('#ee7b8c', 0.4)), 0, -R * 0.5, R * 0.78, 0.3);
    rig.head.add(rig.tongue);
    const collar = mesh(new THREE.TorusGeometry(0.4, 0.05, 12, 36), skin('#d94b4b', 0.5));
    collar.position.set(0, q.headUp * 0.62, q.headFwd * 0.72);
    collar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, q.headUp * 0.9, q.headFwd * 0.55).normalize());
    rig.body.add(collar);
    tailOf(q, [[0, 0, 0], [0, 0.12, -0.35], [0, 0.45, -0.55]], 0.1, 0.06, coat);
    rig.size = 0.98;
    return rig;
  },
  sky_bunny_01() {
    const q = quad('sky_bunny_01', { len: 0.72, girth: 0.86, bodyY: 0.86, headUp: 0.45, hs: 0.68, legR: 0.12, hind: 1.45, foreScale: 0.9, face: { mouth: -0.36, y: 0.1 }, neckR: 0.4, bed: 1.1 });
    const { rig, look } = q;
    const coat = fur(look[0]);
    const R = rig.headR;
    for (const s of [-1, 1]) {
      const g = new THREE.Group();
      g.add(put(ell(0.2, 1, 2.6, 0.5, coat), 0, 0.6, 0), put(ell(0.12, 1, 2.2, 0.4, skin('#f6a7c3', 0.7)), 0, 0.6, 0.06));
      put(g, s * 0.3, R * 0.8, -R * 0.05, 0.05, 0, -s * 0.18);
      rig.head.add(part(rig.ears, g, s));
      whiskers(rig, s, s * R * 0.12, -R * 0.2, R * 0.74, 0.5);
    }
    rig.head.add(put(ell(R * 0.34, 1.1, 0.75, 0.9, fur('#ffffff', 0.5)), 0, -R * 0.3, R * 0.58), put(ell(R * 0.065, 1.3, 0.8, 0.9, gloss('#f08aa8')), 0, -R * 0.14, R * 0.85));
    rig.head.add(put(mesh(new THREE.BoxGeometry(0.075, 0.1, 0.018), skin('#ffffff')), 0, -R * 0.44, R * 0.78));
    tailOf(q, [[0, 0, 0], [0, 0.03, -0.1]], 0.2, 0.22, fur('#ffffff', 1), undefined, 4);
    return rig;
  },
  pocket_hamster_01() {
    const q = quad('pocket_hamster_01', { len: 0.62, girth: 1.0, bodyY: 0.74, headUp: 0.36, hs: 0.8, legR: 0.1, face: { mouth: -0.32, spread: 0.3 }, neckR: 0.5, bed: 0.9 });
    const { rig, look } = q;
    const coat = fur(look[0]);
    const R = rig.headR;
    for (const s of [-1, 1]) {
      const g = new THREE.Group();
      g.add(ell(0.2, 1, 1, 0.5, coat), put(ell(0.12, 1, 1, 0.4, skin('#f6a7a0', 0.7)), 0, 0, 0.06));
      put(g, s * R * 0.62, R * 0.7, -R * 0.05, 0, 0, 0);
      rig.head.add(part(rig.ears, g, s));
      rig.head.add(put(ell(R * 0.34, 1, 0.9, 0.85, fur(look[1], 0.6)), s * R * 0.58, -R * 0.26, R * 0.42, 0, s * 0.3, 0));
      decal(rig.body, q.rad, fur('#b97a4a'), s, 0.2, 0.1, 0.22, 0.4, s * 0.3);
    }
    rig.head.add(put(ell(R * 0.2, 1, 0.55, 0.4, fur('#b97a4a')), 0, R * 0.66, R * 0.5, -0.4), put(ell(R * 0.06, 1.3, 0.8, 0.9, gloss('#f08aa8')), 0, -R * 0.1, R * 0.9));
    rig.head.add(put(mesh(new THREE.BoxGeometry(0.09, 0.11, 0.02), skin('#ffffff')), 0, -R * 0.4, R * 0.85));
    tailOf(q, [[0, 0, 0], [0, 0, -0.06]], 0.09, 0.09, fur('#f2b8a8'), undefined, 4);
    return rig;
  },
  ocean_otter_01() {
    const q = quad('ocean_otter_01', { len: 1.12, girth: 0.76, bodyY: 0.82, headUp: 0.42, hs: 0.66, legR: 0.11, face: { mouth: -0.34, spread: 0.36 }, neckR: 0.4, bed: 1.6 });
    const { rig, look } = q;
    const coat = fur(look[0]);
    const cream = fur(look[1], 0.6);
    const R = rig.headR;
    for (const s of [-1, 1]) {
      const g = new THREE.Group();
      g.add(ell(0.14, 1, 1, 0.6, coat));
      put(g, s * R * 0.66, R * 0.5, -R * 0.05);
      rig.head.add(part(rig.ears, g, s));
      whiskers(rig, s, s * R * 0.22, -R * 0.26, R * 0.8, 0.45);
    }
    rig.head.add(put(ell(R * 0.42, 1.15, 0.78, 0.9, cream), 0, -R * 0.28, R * 0.55), put(ell(R * 0.1, 1.35, 0.85, 0.9, gloss(DARK)), 0, -R * 0.12, R * 0.92));
    tailOf(q, [[0, 0, 0], [0, -0.04, -0.6], [0, -0.1, -1.15], [0, -0.05, -1.55]], 0.26, 0.05, coat, undefined, 24);
    rig.size = 0.82;
    return rig;
  },
  tiny_panda_01() {
    const q = quad('tiny_panda_01', { len: 0.84, girth: 1.12, bodyY: 1.0, headUp: 0.42, hs: 0.66, legR: 0.18, legColor: DARK, pawColor: DARK, face: { mouth: -0.36, cheeks: false, spread: 0.36 }, neckR: 0.55, belly: false, hind: 1.1 });
    const { rig } = q;
    const black = fur(DARK);
    const R = rig.headR;
    for (const s of [-1, 1]) {
      const g = new THREE.Group();
      g.add(ell(0.26, 1, 1, 0.55, black));
      put(g, s * R * 0.62, R * 0.62, -R * 0.05);
      rig.head.add(part(rig.ears, g, s));
      rig.head.add(put(ell(R * 0.2, 0.9, 1.3, 0.3, fur(DARK, 0.4)), s * R * 0.36, R * 0.08, R * 0.7, 0, s * 0.45, s * 0.4));
      decal(rig.body, q.rad, black, s, 0.02, q.len * 0.42, 0.26, 0.8, 0);
    }
    rig.body.add(put(ell(1, 0.56 * q.girth, 0.34, 0.2, black), 0, 0.3, q.len * 0.5));
    rig.head.add(put(ell(R * 0.3, 1.1, 0.8, 1, fur('#ffffff', 0.4)), 0, -R * 0.26, R * 0.62), put(ell(R * 0.1, 1.3, 0.85, 0.9, gloss(DARK)), 0, -R * 0.14, R * 0.9));
    tailOf(q, [[0, 0, 0], [0, 0, -0.08]], 0.14, 0.14, black, undefined, 4);
    return rig;
  },
  garden_hedgehog_01() {
    const q = quad('garden_hedgehog_01', { len: 0.68, girth: 0.95, bodyY: 0.72, headUp: 0.28, headFwd: 0.78, hs: 0.62, legR: 0.09, face: { mouth: -0.34, y: 0.14 }, neckR: 0.5, bed: 0.9 });
    const { rig, look } = q;
    const pale = fur(look[1], 0.5);
    const R = rig.headR;
    headMesh(rig).material = pale;
    const dark = skin('#5e4030', 0.8);
    const tip = skin('#d9b78a', 0.8);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(R * 1.03, 36, 20, 0, Math.PI * 2, 0, Math.PI / 2.3), fur(look[0]));
    cap.rotation.x = -0.5;
    cap.castShadow = true;
    rig.head.add(cap);
    snout(rig, pale, DARK, { r: 0.28, len: 1.5, y: -0.25, z: 0.55, nose: 0.1 });
    for (const s of [-1, 1]) rig.head.add(part(rig.ears, put(ell(0.14, 1, 1, 0.5, pale), s * R * 0.7, R * 0.42, R * 0.05), s));
    spines(q, dark, tip, 190);
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 1.1 - Math.PI * 0.55;
      const dir = new THREE.Vector3(Math.sin(a) * 0.9, 0.55 + Math.cos(a) * 0.4, -0.4).normalize();
      const sp = spike(0.06, 0.34, dark, 8);
      sp.position.copy(dir.clone().multiplyScalar(R * 0.98));
      sp.quaternion.setFromUnitVectors(up, dir);
      rig.head.add(sp);
    }
    return rig;
  },
  grey_wolf_01() {
    const q = quad('grey_wolf_01', { len: 1.0, girth: 0.88, bodyY: 1.18, headUp: 0.52, hs: 0.66, legR: 0.13, face: { mouth: -0.4, y: 0.1, spread: 0.4, slit: true }, legColor: '#5d6673', pawColor: '#454c57', neckR: 0.42 });
    const { rig, look } = q;
    const coat = fur(look[0]);
    const light = fur('#e6e9ee', 0.5);
    const dark = fur('#586170');
    const R = rig.headR;
    for (const s of [-1, 1]) {
      ear(rig, s, { x: 0.5, y: 0.72, w: 0.26, h: 0.62, m: dark, inner: light, tilt: 0.2 });
      for (let i = 0; i < 3; i++) rig.head.add(put(spike(0.12, 0.26, light), s * R * 0.8, -R * (0.12 + i * 0.12), R * (0.12 - i * 0.06), 0, -s * 0.9, -s * (1.5 + i * 0.2)));
    }
    snout(rig, light, DARK, { r: 0.36, len: 1.9, y: -0.3, z: 0.56, nose: 0.12 });
    rig.head.add(put(ell(R * 0.3, 1, 0.8, 0.5, dark), 0, R * 0.45, R * 0.72, -0.5));
    rig.body.add(put(ell(0.4, 1, 0.38, 1.0, dark), 0, 0.3, 0.1, 0.05));
    tailOf(q, [[0, 0, 0], [0, -0.05, -0.5], [0, -0.3, -0.95], [0, -0.7, -1.1]], 0.16, 0.26, coat, put(ell(0.25, 1, 1.2, 1.1, dark), 0, -0.78, -1.12), 24);
    rig.size = 1.08;
    return rig;
  },
  spot_cow_01() {
    const q = quad('spot_cow_01', { len: 1.05, girth: 1.08, bodyY: 1.02, headUp: 0.32, hs: 0.66, legR: 0.15, pawColor: '#3a3a3f', face: { mouth: -0.46, y: 0.1, spread: 0.4 }, neckR: 0.5 });
    const { rig, look } = q;
    const coat = fur(look[0], 0.5);
    const patch = fur('#2f3138', 0.6);
    const pinkM = skin('#f5b3b0', 0.6);
    const R = rig.headR;
    for (const s of [-1, 1]) {
      const g = new THREE.Group();
      g.add(ell(0.3, 1, 0.5, 0.2, coat), put(ell(0.2, 1, 0.45, 0.18, pinkM), 0, 0, 0.08));
      put(g, s * R * 0.92, R * 0.34, -R * 0.06, 0, 0, -s * 0.15);
      rig.head.add(part(rig.ears, g, s));
      rig.head.add(put(spike(0.07, 0.3, skin('#f1e4c3', 0.5)), s * R * 0.4, R * 0.82, 0, 0, 0, -s * 0.35));
      rig.head.add(put(ell(R * 0.04, 1, 1.4, 0.6, gloss(DARK)), s * R * 0.12, -R * 0.26, R * 0.98));
    }
    rig.head.add(put(ell(R * 0.4, 1.15, 0.8, 0.9, pinkM), 0, -R * 0.3, R * 0.58), put(ell(R * 0.3, 1, 1.1, 0.25, patch), -R * 0.4, R * 0.32, R * 0.7, 0, 0.5, 0.3));
    decal(rig.body, q.rad, patch, 1, 0.1, 0.3, 0.3, 0.4, 0.4);
    decal(rig.body, q.rad, patch, 1, -0.12, -0.5, 0.26, 0.36, -0.3);
    decal(rig.body, q.rad, patch, -1, 0.2, -0.25, 0.34, 0.3, 0.2);
    decal(rig.body, q.rad, patch, -1, -0.05, 0.55, 0.22, 0.34, 0.5);
    rig.body.add(put(ell(0.4, 1.1, 0.3, 0.9, patch), 0.1, 0.46, -0.1, 0, 0.3));
    const bell = new THREE.Group();
    bell.add(put(mesh(new THREE.TorusGeometry(0.4, 0.05, 12, 36), skin('#d94b4b', 0.5)), 0, 0, 0), put(ell(0.1, 1, 1.1, 1, new THREE.MeshStandardMaterial({ color: '#ffd24a', metalness: 0.8, roughness: 0.25 })), 0, -0.4, 0.04));
    bell.position.set(0, q.headUp * 0.7, q.headFwd * 0.7);
    bell.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0.3, 1).normalize());
    rig.body.add(bell);
    tailOf(q, [[0, 0, 0], [0, -0.2, -0.12], [0, -0.7, -0.14]], 0.05, 0.035, coat, put(ell(0.1, 1, 1.7, 1, patch), 0, -0.78, -0.14), 12);
    return rig;
  },
  pink_pig_01() {
    const q = quad('pink_pig_01', { len: 0.88, girth: 1.08, bodyY: 0.88, headUp: 0.3, hs: 0.7, legR: 0.13, legColor: '#f08fa1', pawColor: '#e87f94', face: { mouth: -0.56, y: 0.14, spread: 0.4 }, neckR: 0.55, bed: 1.2 });
    const { rig, look } = q;
    const coat = fur(look[0], 0.3);
    const deep = skin('#f29aab', 0.45);
    const R = rig.headR;
    for (const s of [-1, 1]) {
      const g = new THREE.Group();
      g.add(ell(0.36, 1, 1.1, 0.26, coat), put(ell(0.24, 1, 0.9, 0.2, deep), 0, -0.02, 0.07));
      put(g, s * R * 0.66, R * 0.78, R * 0.1, 0.55, s * 0.5, -s * 0.85);
      rig.head.add(part(rig.ears, g, s));
      rig.head.add(put(ell(R * 0.09, 1, 1.5, 0.6, gloss('#9b4a5a')), s * R * 0.09, -R * 0.2, R * 1.065));
    }
    const disc = mesh(new THREE.CylinderGeometry(R * 0.27, R * 0.29, R * 0.22, 36), deep);
    disc.rotation.x = Math.PI / 2;
    disc.position.set(0, -R * 0.2, R * 0.95);
    rig.head.add(disc);
    const curl: [number, number, number][] = [];
    for (let i = 0; i < 16; i++) curl.push([Math.sin(i * 0.8) * (0.07 + i * 0.004), Math.cos(i * 0.8) * (0.07 + i * 0.004), -i * 0.012]);
    tailOf(q, curl, 0.04, 0.025, deep, undefined, 40);
    return rig;
  },
  cheeky_monkey_01() {
    const q = quad('cheeky_monkey_01', { len: 0.8, girth: 0.82, bodyY: 1.12, headUp: 0.62, hs: 0.68, legR: 0.11, foreScale: 1.0, pawColor: '#6e4c30', face: { mouth: -0.5, y: 0.1, spread: 0.32 }, neckR: 0.4 });
    const { rig, look } = q;
    const coat = fur(look[0]);
    const tan = fur(look[1], 0.5);
    const R = rig.headR;
    for (const s of [-1, 1]) {
      const g = new THREE.Group();
      g.add(ell(0.28, 1, 1, 0.5, coat), put(ell(0.19, 1, 1, 0.4, tan), 0, 0, 0.08));
      put(g, s * R * 0.96, R * 0.02, -R * 0.05);
      rig.head.add(part(rig.ears, g, s));
    }
    rig.head.add(put(ell(R * 0.66, 1, 0.82, 0.4, tan), 0, -R * 0.08, R * 0.68), put(ell(R * 0.3, 1.15, 0.8, 0.8, tan), 0, -R * 0.34, R * 0.8), put(ell(R * 0.045, 1, 1.4, 0.6, gloss(DARK)), -R * 0.07, -R * 0.2, R * 0.97), put(ell(R * 0.045, 1, 1.4, 0.6, gloss(DARK)), R * 0.07, -R * 0.2, R * 0.97));
    rig.head.add(put(ell(R * 0.3, 1.3, 0.55, 0.6, fur('#7d5231')), 0, R * 0.9, R * 0.18, -0.4));
    tailOf(q, [[0, 0, 0], [0, -0.2, -0.5], [0.0, -0.1, -1.0], [0.3, 0.25, -1.1], [0.45, 0.55, -0.85]], 0.09, 0.06, coat, undefined, 40);
    rig.size = 0.94;
    return rig;
  },
  sleepy_koala_01() {
    const q = quad('sleepy_koala_01', { len: 0.74, girth: 1.0, bodyY: 0.92, headUp: 0.42, hs: 0.84, legR: 0.12, face: { mouth: -0.52, y: 0.08, spread: 0.3, eye: 0.1 }, neckR: 0.5 });
    const { rig, look } = q;
    const coat = fur(look[0]);
    const fluff = fur('#f4f6f8', 0.8);
    const R = rig.headR;
    for (const s of [-1, 1]) {
      const g = new THREE.Group();
      g.add(ell(0.4, 1, 1, 0.45, coat), put(ell(0.28, 1, 1, 0.4, fluff), 0, 0, 0.1));
      put(g, s * R * 0.72, R * 0.58, -R * 0.02);
      rig.head.add(part(rig.ears, g, s));
      rig.head.add(put(ell(R * 0.24, 1, 0.9, 0.5, fluff), s * R * 0.62, -R * 0.22, R * 0.5, 0, s * 0.5));
    }
    rig.head.add(put(ell(R * 0.16, 1, 1.4, 0.8, gloss('#23262c')), 0, -R * 0.04, R * 0.93), put(ell(R * 0.3, 1.1, 0.8, 0.9, fur('#c9ced4', 0.5)), 0, -R * 0.3, R * 0.6));
    tailOf(q, [[0, 0, 0], [0, 0, -0.06]], 0.16, 0.16, fluff, undefined, 4);
    return rig;
  },
  lion_cub_01() {
    const q = quad('lion_cub_01', { len: 0.95, girth: 0.92, bodyY: 1.05, headUp: 0.5, hs: 0.66, legR: 0.14, pawColor: '#f7dfa8', face: { mouth: -0.42, y: 0.1, spread: 0.36 }, neckR: 0.42 });
    const { rig, look } = q;
    const coat = fur(look[0]);
    const mane = fur('#b8742a', 0.9);
    const maneDark = fur('#8e5420', 0.9);
    const cream = fur(look[1], 0.5);
    const R = rig.headR;
    rig.head.add(put(ell(R * 1.16, 1, 1.1, 0.5, mane), 0, 0, -R * 0.3));
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const t = spike(0.2, 0.36, i % 2 ? mane : maneDark, 12);
      t.position.set(Math.cos(a) * R * 0.98, Math.sin(a) * R * 0.98, -R * 0.2);
      t.rotation.z = a - Math.PI / 2;
      rig.head.add(t);
    }
    rig.body.add(put(ell(0.5, 1, 0.75, 0.75, mane), 0, 0.12, q.len * 0.6));
    for (const s of [-1, 1]) {
      const g = new THREE.Group();
      g.add(ell(0.2, 1, 1, 0.5, coat), put(ell(0.12, 1, 1, 0.4, skin('#f2b9a3', 0.7)), 0, 0, 0.06));
      put(g, s * R * 0.58, R * 0.72, R * 0.05);
      rig.head.add(part(rig.ears, g, s));
      whiskers(rig, s, s * R * 0.2, -R * 0.3, R * 0.8, 0.4);
    }
    snout(rig, cream, '#7a4a3a', { r: 0.3, len: 1.1, y: -0.28, z: 0.62, nose: 0.1 });
    tailOf(q, [[0, 0, 0], [0, -0.1, -0.5], [0, 0.05, -1.0]], 0.1, 0.07, coat, put(ell(0.17, 1, 1.5, 1, maneDark), 0, 0.05, -1.05), 20);
    rig.size = 0.94;
    return rig;
  },
  tiger_cub_01() {
    const q = quad('tiger_cub_01', { len: 0.98, girth: 0.92, bodyY: 1.04, headUp: 0.46, hs: 0.66, legR: 0.14, pawColor: '#fff1dc', face: { mouth: -0.44, y: 0.1, spread: 0.36, slit: true }, neckR: 0.42 });
    const { rig, look } = q;
    const coat = fur(look[0]);
    const black = fur('#22201d', 0.5);
    const cream = fur(look[1], 0.5);
    const R = rig.headR;
    for (const s of [-1, 1]) {
      const g = new THREE.Group();
      g.add(ell(0.27, 1, 1, 0.5, coat), put(ell(0.16, 1, 1, 0.4, cream), 0, 0, 0.08));
      put(g, s * R * 0.66, R * 0.68, -R * 0.04);
      rig.head.add(part(rig.ears, g, s));
      for (let i = 0; i < 3; i++) band(rig.head, black, [s * 1, 0.35 - i * 0.3, 0.45 - i * 0.05], R, R * 0.3, R * 0.05, s * (1.2 - i * 0.2));
      band(rig.head, black, [s * 0.18, 0.95, 0.35], R, R * 0.26, R * 0.05, s * 0.2);
      for (let i = 0; i < 9; i++) for (const y of [0.3, -0.05]) decal(rig.body, q.rad, black, s, y, 0.8 - i * 0.2, 0.06, 0.3, s * 0.15);
    }
    for (let i = 0; i < 6; i++) rig.body.add(put(ell(0.07, 1, 0.45, 0.2, black), 0, 0.5 * Math.sqrt(1 - ((0.75 - i * 0.28) / 0.98) ** 2) - 0.04, 0.75 - i * 0.28));
    band(rig.head, black, [0, 0.95, 0.4], R, R * 0.3, R * 0.05);
    snout(rig, cream, '#e8837a', { r: 0.3, len: 1.05, y: -0.27, z: 0.62, nose: 0.1 });
    legRings(q, black, 1, 0.13);
    const t = tailOf(q, [[0, 0, 0], [0, -0.05, -0.5], [0, 0.1, -1.0]], 0.11, 0.1, coat, put(ell(0.12, 1, 1.4, 1, black), 0, 0.12, -1.05), 20);
    for (const z of [-0.4, -0.7]) t.add(put(mesh(new THREE.TorusGeometry(0.115, 0.03, 8, 16), black), 0, -0.04 + (z < -0.5 ? 0.05 : 0), z, Math.PI / 2 - 0.1));
    rig.size = 0.94;
    return rig;
  },
  tall_giraffe_01() {
    const q = quad('tall_giraffe_01', { len: 0.82, girth: 0.86, bodyY: 1.5, headUp: 1.28, headFwd: 0.95, hs: 0.5, legR: 0.11, pawColor: '#5a3a22', face: { mouth: -0.46, y: 0.08, spread: 0.34, cheeks: false }, neckR: 0.3, hind: 0.8, bed: 1.3 });
    const { rig, look } = q;
    const coat = fur(look[0]);
    const patch = fur('#8a4e1f', 0.6);
    const R = rig.headR;
    for (const s of [-1, 1]) {
      const g = new THREE.Group();
      g.add(ell(0.28, 1, 0.8, 0.4, coat), put(ell(0.16, 1, 0.7, 0.3, skin('#f2b9a3', 0.7)), 0, 0, 0.07));
      put(g, s * R * 0.9, R * 0.42, -R * 0.05, 0, 0, -s * 0.9);
      rig.head.add(part(rig.ears, g, s));
      rig.head.add(put(mesh(new THREE.CylinderGeometry(0.05, 0.065, R * 0.62, 12), coat), s * R * 0.32, R * 0.98, 0, 0, 0, -s * 0.12), put(ell(0.1, 1, 1, 1, patch), s * R * 0.35, R * 1.3, 0));
    }
    equineHead(rig, coat, fur('#f6dca0', 0.5), { len: 2.1, skull: 0.6, muzzle: 0.34, tilt: 0.2 });
    for (const [x, y, z, r] of [[1, 0.1, 0.3, 0.14], [1, -0.1, -0.4, 0.12], [-1, 0.2, -0.1, 0.15], [-1, -0.05, 0.45, 0.11], [1, 0.3, -0.1, 0.1]] as const) decal(rig.body, q.rad, patch, x, y, z, r * 1.5, r * 1.7, 0.3);
    // patches climbing the neck
    for (const [t, x, r] of [[0.2, 0.2, 0.13], [0.4, -0.2, 0.14], [0.55, 0.18, 0.12], [0.72, -0.17, 0.11], [0.35, 0.2, 0.09]] as const) {
      const y = 0.12 + (q.headUp - 0.16) * t;
      const z = q.len * 0.38 + (q.headFwd - 0.12 - q.len * 0.38) * t * t;
      rig.body.add(put(ell(r, 1, 1.1, 0.35, patch), x, y, z + 0.04, 0, x > 0 ? 0.5 : -0.5));
    }
    for (let i = 0; i < 7; i++) rig.body.add(put(spike(0.07, 0.16, fur('#7b4a1f'), 8), 0, 0.14 + i * 0.17 + 0.2, q.len * 0.34 - 0.2 + i * 0.07 * i * 0.2, -0.6));
    tailOf(q, [[0, 0, 0], [0, -0.2, -0.12], [0, -0.75, -0.14]], 0.05, 0.035, coat, put(ell(0.1, 1, 1.5, 1, patch), 0, -0.83, -0.14), 12);
    rig.size = 0.78;
    return rig;
  },
  striped_zebra_01() {
    const q = quad('striped_zebra_01', { len: 1.0, girth: 0.9, bodyY: 1.32, headUp: 0.97, hs: 0.62, legR: 0.1, legColor: '#f0f0f0', pawColor: '#25252a', face: { mouth: -0.46, y: 0.1, spread: 0.36, cheeks: false }, neckR: 0.36, hind: 1.05, bed: 1.5 });
    const { rig, look } = q;
    const coat = fur(look[0], 0.4);
    const black = fur('#1f2026', 0.5);
    const R = rig.headR;
    // striped head: a smooth material tinted by the bands painted on it
    const head = new THREE.MeshPhysicalMaterial({ color: '#f6f6f4', vertexColors: true, roughness: 0.8, sheen: 0.5, sheenRoughness: 0.5, sheenColor: new THREE.Color('#ffffff') });
    equineHead(rig, head, skin('#3b3a40', 0.6), { len: 2.7, skull: 0.55, muzzle: 0.27, tilt: 0.55, stripes: true });
    for (const s of [-1, 1]) {
      ear(rig, s, { x: 0.3, y: 0.62, z: -0.22, w: 0.16, h: 0.46, m: coat, inner: black, tilt: 0.1, yaw: 0.1 });
      for (let i = 0; i < 12; i++) for (const y of [0.33, 0.1, -0.13]) decal(rig.body, q.rad, black, s, y, 0.88 - i * 0.16, 0.05, 0.26, s * (0.45 - i * 0.07));
    }
    for (let i = 0; i < 6; i++) rig.head.add(put(spike(0.07, 0.24, black, 10), 0, R * 0.52, -R * 0.05 + i * 0.0, -0.9));
    for (let i = 0; i < 7; i++) {
      const t = i / 6;
      const sp = spike(0.06, 0.22, black, 8);
      sp.position.set(0, 0.62 + t * (q.headUp - 0.5), q.len * 0.34 + (q.headFwd - 0.5 - q.len * 0.34) * t);
      sp.rotation.x = -0.5;
      rig.body.add(sp);
    }
    legRings(q, black, 3, 0.115);
    tailOf(q, [[0, 0, 0], [0, -0.2, -0.12], [0, -0.7, -0.16]], 0.05, 0.04, coat, put(ell(0.1, 1, 2.0, 1, black), 0, -0.82, -0.16), 12);
    rig.size = 0.98;
    return rig;
  },
  star_unicorn_01() {
    const q = quad('star_unicorn_01', { len: 1.0, girth: 0.9, bodyY: 1.3, headUp: 0.94, hs: 0.6, legR: 0.1, legColor: '#fff6ff', pawColor: '#ffd76a', face: { mouth: -0.34, cheeks: false }, neckR: 0.36, bed: 1.5 });
    const { rig } = q;
    const R = rig.headR;
    const manes = ['#c58cf0', '#f58fc8', '#7fd0f5'].map((c) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.45, sheen: 1, sheenColor: lighter(c, 0.6), iridescence: 0.5 }));
    const gold = new THREE.MeshStandardMaterial({ color: '#ffcf4a', metalness: 0.7, roughness: 0.28 });
    const ring = new THREE.MeshStandardMaterial({ color: '#ff9f1c', metalness: 0.6, roughness: 0.3 });
    const horn = new THREE.Group();
    horn.add(spike(0.12, 0.68, gold, 32));
    for (let i = 0; i < 5; i++) horn.add(put(mesh(new THREE.TorusGeometry(0.105 - i * 0.017, 0.016, 8, 24), ring), 0, 0.1 + i * 0.12, 0, Math.PI / 2 + 0.3 * (i % 2 ? -1 : 1)));
    const h = equineHead(rig, fur('#fffafe', 0.5), skin('#f4c9dc', 0.55), { len: 2.7, skull: 0.55, muzzle: 0.27, tilt: 0.55 });
    const hp = h.at(0.3, 1);
    rig.head.add(put(horn, hp.x, hp.y, hp.z, 0.75));
    for (const s of [-1, 1]) ear(rig, s, { x: 0.3, y: 0.62, z: -0.22, w: 0.14, h: 0.44, m: skin('#fff3ff'), inner: skin('#f6b6d8'), tilt: 0.1, yaw: 0.1 });
    for (let i = 0; i < 6; i++) {
      const lock = tube([[0, 0, 0], [-0.12, -0.2, -0.05], [-0.04, -0.48, -0.1 - i * 0.02]], 0.12, 0.06, manes[i % 3]!);
      lock.position.set(-R * 0.55 + i * 0.03, R * 0.55 - i * 0.2, -R * 0.45);
      rig.head.add(lock);
    }
    const fringe = tube([[0, 0, 0], [0.05, -0.2, 0.14], [0.2, -0.36, 0.2]], 0.2, 0.08, manes[1]!);
    fringe.position.set(-0.08, R * 0.82, R * 0.4);
    rig.head.add(fringe);
    // the mane runs down the neck
    for (let i = 0; i < 7; i++) {
      const t = i / 6;
      const y = 0.55 + t * (q.headUp - 0.5) * 0.9 - 0.2;
      const z = q.len * 0.3 + (q.headFwd - 0.45 - q.len * 0.3) * t;
      const lock = tube([[0, 0, 0], [-0.05, -0.18, -0.12], [-0.02, -0.4, -0.2]], 0.11, 0.05, manes[i % 3]!, 10);
      lock.position.set(0, y + 0.18, z - 0.05);
      rig.body.add(lock);
    }
    tailOf(q, [[0, 0, 0], [0, -0.1, -0.35], [0.1, -0.45, -0.5], [0.0, -0.95, -0.5]], 0.17, 0.08, manes[0]!, tube([[0.04, 0, 0], [0.14, -0.3, -0.35], [0.26, -0.7, -0.4]], 0.12, 0.06, manes[1]!));
    rig.size = 0.98;
    return rig;
  },
};

const SPECIES: Record<string, (stage: Stage) => Rig> = {
  /** Bobo, the baby elephant who guides the lessons (not one of the pets). */
  bobo_elephant() {
    const { rig, look } = base('bobo_elephant', { headR: 0.9, bodyR: 0.66, face: { mouth: -0.55, spread: 0.36, y: 0.14, eye: 0.16 } });
    const coat = fur(look[0], 0.3);
    const inner = skin('#f7b9c8', 0.7);
    const R = rig.headR;
    for (const s of [-1, 1]) {
      const g = new THREE.Group();
      g.add(ell(0.66, 1, 1.12, 0.2, coat), put(ell(0.44, 1, 0.95, 0.18, inner), 0, -0.02, 0.1));
      put(g, s * R * 0.92, R * 0.08, -R * 0.08, 0, s * 0.55, -s * 0.12);
      rig.head.add(part(rig.ears, g, s));
    }
    rig.head.add(tube([[0, -R * 0.02, R * 0.9], [0, -R * 0.5, R * 1.1], [0, -R * 1.0, R * 1.02], [0, -R * 1.22, R * 0.8], [0, -R * 1.1, R * 0.62]], 0.24, 0.13, coat));
    rig.head.add(tube([[-0.06, R * 0.96, 0.05], [0.08, R * 1.18, 0.1], [0.22, R * 1.12, 0.05]], 0.13, 0.06, coat));
    rig.tail = tube([[0, -0.2, -0.6], [0, -0.45, -0.8], [0, -0.75, -0.8]], 0.06, 0.04, coat, 10);
    rig.tail.add(put(ell(0.07, 1, 1.5, 1, fur('#6f9dc4')), 0, -0.82, -0.8));
    rig.body.add(rig.tail);
    return rig;
  },
  baby_dragon_01(stage) {
    const { rig, look, bellyM } = base('baby_dragon_01', { headR: 0.72, headY: 1.5, face: { mouth: -0.34 } });
    const scale = skin(look[0], 0.4);
    // turn the soft fur coat into scaly skin
    const scaly = (hex: string, rough: number) => new THREE.MeshPhysicalMaterial({ color: hex, roughness: rough, bumpMap: scaleMap(), bumpScale: 0.8, clearcoat: 0.25, clearcoatRoughness: 0.5 });
    const skinM = scaly(look[0], 0.5);
    const bellyScale = scaly(look[1], 0.55);
    const c0 = new THREE.Color(look[0]).getHex();
    const c1 = new THREE.Color(look[1]).getHex();
    rig.root.traverse((o) => {
      const m = o as THREE.Mesh;
      const mat = m.material as THREE.MeshPhysicalMaterial | undefined;
      if (!m.isMesh || !mat?.userData?.fur) return;
      const h = mat.color.getHex();
      if (h === c0) m.material = skinM;
      else if (h === c1) m.material = bellyScale;
    });
    const orange = skin('#cfae72', 0.45);
    const R = rig.headR;
    for (const s of [-1, 1]) {
      rig.head.add(put(spike(0.12, 0.5, orange), s * R * 0.42, R * 0.8, -R * 0.05, -0.2, 0, -s * 0.38));
      rig.head.add(put(ell(R * 0.05, 1, 1, 1, gloss(DARK)), s * R * 0.1, -R * 0.12, R * 0.96));
      const wing = new THREE.Group();
      const shape = new THREE.Shape();
      shape.moveTo(0, 0);
      shape.bezierCurveTo(0.5, 0.3, 1.0, 0.45, 1.25, 0.2);
      shape.lineTo(1.0, -0.05);
      shape.quadraticCurveTo(0.95, -0.3, 0.72, -0.38);
      shape.quadraticCurveTo(0.6, -0.55, 0.38, -0.55);
      shape.lineTo(0, -0.3);
      const membrane = mesh(new THREE.ShapeGeometry(shape, 24), new THREE.MeshPhysicalMaterial({ color: '#c9663a', roughness: 0.55, side: THREE.DoubleSide, transparent: true, opacity: 0.95 }));
      wing.add(membrane, put(mesh(new THREE.CapsuleGeometry(0.035, 1.15, 6, 8), orange), 0.6, 0.25, 0, 0, 0, -Math.PI / 2 + 0.22));
      wing.scale.set(0.85 * s, 0.85, 0.85);
      put(wing, s * 0.4, 0.45, -0.35, 0, s * 0.55, 0);
      rig.body.add(part(rig.wings, wing, s));
    }
    rig.head.add(put(ell(R * 0.34, 1.1, 0.78, 1, scale), 0, -R * 0.22, R * 0.66), put(ell(R * 0.34, 1.0, 0.5, 1, bellyM), 0, -R * 0.32, R * 0.7));
    if (stage === 'MASTER') rig.head.add(put(spike(0.12, 0.55, skin('#e0c58a')), 0, R * 0.95, 0));
    rig.tail = tube([[0, -0.35, -0.5], [0.02, -0.32, -0.95], [0.2, -0.1, -1.35], [0.15, 0.25, -1.55]], 0.26, 0.05, scale);
    rig.tail.add(put(spike(0.16, 0.4, orange), 0.15, 0.3, -1.55, -1.2));
    rig.body.add(rig.tail);
    for (let i = 0; i < 6; i++) rig.body.add(put(spike(0.09 - i * 0.008, 0.28 - i * 0.02, orange), 0, 0.85 - i * 0.2, -0.5 - i * 0.03, -0.5));
    for (let i = 0; i < 5; i++) rig.body.add(put(ell(0.62 - i * 0.03, 1, 0.055, 0.2, bellyM), 0, 0.5 - i * 0.2, 0.28));
    return rig;
  },
  tiny_turtle_01() {
    const { rig, look } = base('tiny_turtle_01', { headR: 0.52, headY: 1.12, headZ: 0.7, bodyR: 0.7, bodyH: 0.62, bodyY: 0.62, belly: false, arms: false, face: { mouth: -0.3, spread: 0.36 }, footLen: 0.8 });
    const body = skin(look[0], 0.6);
    const plate = skin('#9c8c50', 0.4);
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.95, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), skin('#6b6a3a', 0.45));
    shell.castShadow = shell.receiveShadow = true;
    shell.scale.set(1.0, 1.18, 1.15);
    shell.position.y = -0.1;
    rig.body.add(shell, put(ell(0.9, 1, 0.22, 1.1, skin(look[1], 0.7)), 0, -0.32, 0));
    const rim = mesh(new THREE.TorusGeometry(0.93, 0.06, 12, 48), skin('#b8a86a', 0.6));
    rim.rotation.x = Math.PI / 2;
    rim.position.y = -0.1;
    rim.scale.set(1, 1.12, 1);
    rig.body.add(rim);
    const hex = (x: number, y: number, z: number, r: number) => {
      const dir = new THREE.Vector3(x, y, z).normalize();
      const h = mesh(new THREE.CylinderGeometry(r, r * 1.05, 0.05, 6), plate);
      h.position.set(x * 0.96, y * 0.93 - 0.1, z * 1.07);
      h.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      rig.body.add(h);
    };
    hex(0, 1, 0, 0.26);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; hex(Math.cos(a) * 0.72, 0.75, Math.sin(a) * 0.72, 0.22); }
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.5; hex(Math.cos(a) * 0.98, 0.28, Math.sin(a) * 0.98, 0.2); }
    headMesh(rig).material = body;
    rig.head.add(put(ell(rig.headR * 0.28, 1.1, 0.6, 0.6, skin('#7f9450', 0.5)), 0, -rig.headR * 0.3, rig.headR * 0.62));
    rig.head.add(put(mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.5, 20), body), 0, -0.4, -0.2, 0.3));
    for (const [x, z] of [[0.62, 0.5], [-0.62, 0.5], [0.62, -0.5], [-0.62, -0.5]] as const) {
      rig.body.add(put(ell(0.22, 1, 0.8, 1.1, body), x, -0.4, z), put(ell(0.07, 1, 0.8, 1, skin('#e8dfae')), x + Math.sign(x) * 0.02, -0.5, z + 0.2));
    }
    rig.tail = put(spike(0.08, 0.28, body), 0, -0.25, -0.98, -Math.PI / 2 - 0.3);
    rig.body.add(rig.tail);
    return rig;
  },
  sun_parrot_01() {
    const { rig } = base('sun_parrot_01', { headR: 0.58, bodyR: 0.56, bodyH: 0.98, bodyY: 0.9, headY: 1.78, taper: 0.1, arms: false, legColor: '#9a8f86', pawColor: '#9a8f86', bellyScale: [0.8, 0.9, 0.5], face: { spread: 0.46, y: 0.12, mouth: -0.45, cheeks: false } });
    const orange = skin('#f59a2a', 0.45);
    const yellow = skin('#fbd23a', 0.45);
    const green = skin('#3f9a4a', 0.45);
    const blue = skin('#2f6fcf', 0.45);
    const R = rig.headR;
    const beak = gloss('#3a3430');
    rig.body.children.forEach((c) => { const m = c as THREE.Mesh; if (m.isMesh) m.material = orange; });
    headMesh(rig).material = yellow;
    // a hooked beak: a deep upper bill curving over a smaller lower one
    rig.head.add(put(ell(R * 0.3, 0.9, 1.2, 1.3, beak), 0, -R * 0.1, R * 0.84, 0.75), put(ell(R * 0.2, 0.9, 0.7, 1.0, gloss('#4a423c')), 0, -R * 0.4, R * 0.8));
    rig.head.add(put(ell(R * 0.28, 1.1, 1.1, 0.4, skin('#ffffff', 0.7)), -R * 0.46, R * 0.0, R * 0.55, 0, -0.7), put(ell(R * 0.28, 1.1, 1.1, 0.4, skin('#ffffff', 0.7)), R * 0.46, R * 0.0, R * 0.55, 0, 0.7));
    for (const s of [-1, 1]) {
      const wing = new THREE.Group();
      wing.add(put(ell(0.2, 1, 2.9, 0.9, green), 0, -0.35, 0), put(ell(0.17, 1, 1.6, 0.8, blue), 0.01 * s, -0.95, -0.05));
      put(wing, s * 0.56, 0.52, -0.08, 0, 0, s * 0.14);
      rig.body.add(part(rig.wings, wing, s));
    }
    rig.tail = new THREE.Group();
    for (const [x, c, l] of [[-0.12, green, 7], [0, blue, 8], [0.12, green, 7]] as const) rig.tail.add(put(ell(0.07, 1, l, 0.25, c), x, -0.95, -0.2 - Math.abs(x) * 0.2, 0.3));
    rig.tail.position.set(0, -0.35, -0.5);
    rig.body.add(rig.tail);
    return rig;
  },
  snow_penguin_01() {
    const { rig, look } = base('snow_penguin_01', { headR: 0.56, headY: 1.9, headZ: 0.04, bodyR: 0.66, bodyH: 1.14, bodyY: 0.98, taper: 0.2, arms: false, pawColor: '#f08a35', legColor: '#f08a35', bellyScale: [0.78, 0.95, 0.5], face: { spread: 0.4, y: 0.1, mouth: -0.4, cheeks: false } });
    const coat = skin(look[0], 0.5);
    const white = skin('#ffffff', 0.5);
    const gold = skin('#f6b43c', 0.45);
    const R = rig.headR;
    // a slim dark head with a long bill and yellow patches behind the cheeks, like a real penguin
    rig.head.add(put(ell(R * 0.5, 1.15, 0.9, 0.5, white), 0, -R * 0.2, R * 0.56));
    rig.head.add(put(ell(R * 0.17, 1, 0.5, 2.0, gloss('#2b2320')), 0, -R * 0.18, R * 0.9));
    rig.head.add(put(ell(R * 0.15, 1, 0.3, 1.9, gloss('#e8742a')), 0, -R * 0.26, R * 0.92));
    for (const s of [-1, 1]) {
      rig.head.add(put(ell(R * 0.22, 0.8, 1.4, 0.35, gold), s * R * 0.74, -R * 0.2, R * 0.08, 0, s * 1.0));
      const fl = new THREE.Group();
      fl.add(put(ell(0.12, 0.8, 4.4, 1.4, coat), 0, -0.5, 0), put(ell(0.1, 0.5, 4.0, 1.2, white), s * 0.04, -0.5, 0.05));
      put(fl, s * 0.78, 0.55, 0, 0, 0, s * 0.18);
      rig.body.add(part(rig.wings, fl, s));
    }
    rig.tail = put(spike(0.12, 0.4, coat), 0, -0.6, -0.72, -2.0);
    rig.body.add(rig.tail);
    return rig;
  },
};

QUAD.brown_bear_01 = () => {
  const q = quad('brown_bear_01', { len: 0.95, girth: 1.1, bodyY: 1.0, headUp: 0.38, hs: 0.72, legR: 0.18, legColor: '#74492d', pawColor: '#4f3220', face: { mouth: -0.44, y: 0.08, spread: 0.36 }, neckR: 0.55, belly: false });
  const { rig, look } = q;
  const coat = fur(look[0]);
  const tan = fur(look[1], 0.5);
  const R = rig.headR;
  for (const s of [-1, 1]) {
    const g = new THREE.Group();
    g.add(ell(0.3, 1, 1, 0.5, coat), put(ell(0.18, 1, 1, 0.4, tan), 0, 0, 0.08));
    put(g, s * R * 0.66, R * 0.68, -R * 0.04);
    rig.head.add(part(rig.ears, g, s));
  }
  snout(rig, tan, '#1c1814', { r: 0.34, len: 1.25, y: -0.27, z: 0.6, nose: 0.12 });
  rig.body.add(put(ell(0.5, 1, 0.8, 0.8, coat), 0, 0.3, q.len * 0.4));
  tailOf(q, [[0, 0, 0], [0, 0, -0.1]], 0.15, 0.15, coat, undefined, 4);
  return rig;
};
QUAD.forest_deer_01 = () => {
  const q = quad('forest_deer_01', { len: 0.88, girth: 0.74, bodyY: 1.38, headUp: 0.82, hs: 0.6, legR: 0.085, pawColor: '#3a2a1f', face: { mouth: -0.46, y: 0.08, spread: 0.34, cheeks: false }, neckR: 0.3, hind: 0.9, bed: 1.4 });
  const { rig, look } = q;
  const coat = fur(look[0]);
  const cream = fur(look[1], 0.5);
  const horn = skin('#6b4a30', 0.6);
  const R = rig.headR;
  const antlers = new THREE.Group();
  rig.head.add(antlers);
  antlers.position.set(0, -R * 0.3, -R * 0.2);
  for (const s of [-1, 1]) {
    ear(rig, s, { x: 0.5, y: 0.5, z: -0.2, w: 0.24, h: 0.5, m: coat, inner: cream, tilt: 1.0, yaw: 0.2 });
    antlers.add(tube([[s * R * 0.3, R * 0.88, 0], [s * R * 0.42, R * 1.28, -R * 0.04], [s * R * 0.7, R * 1.62, -R * 0.06]], 0.06, 0.04, horn, 12));
    antlers.add(tube([[s * R * 0.42, R * 1.28, -R * 0.04], [s * R * 0.22, R * 1.5, -R * 0.02]], 0.045, 0.03, horn, 10));
    antlers.add(tube([[s * R * 0.58, R * 1.5, -R * 0.06], [s * R * 0.9, R * 1.52, -R * 0.06]], 0.04, 0.025, horn, 10));
  }
  for (let i = 0; i < 12; i++) decal(rig.body, q.rad, cream, i % 2 ? 1 : -1, 0.22 - (i % 3) * 0.14, 0.7 - i * 0.12, 0.05, 0.06, 0);
  equineHead(rig, coat, cream, { len: 2.3, skull: 0.56, muzzle: 0.22, tilt: 0.38 });
  tailOf(q, [[0, 0, 0], [0, -0.05, -0.1]], 0.12, 0.14, cream, undefined, 4);
  return rig;
};
QUAD.wild_horse_01 = () => {
  const q = quad('wild_horse_01', { len: 1.04, girth: 0.86, bodyY: 1.38, headUp: 0.98, hs: 0.62, legR: 0.1, pawColor: '#2a1c14', legColor: '#6a3f24', face: { mouth: -0.48, y: 0.12, spread: 0.36, cheeks: false }, neckR: 0.37, bed: 1.5 });
  const { rig, look } = q;
  const coat = fur(look[0]);
  const mane = fur('#2a1c14', 0.9);
  const R = rig.headR;
  const h = equineHead(rig, coat, fur('#8a5a38', 0.5), { len: 2.8, skull: 0.55, muzzle: 0.27, tilt: 0.55 });
  for (const s of [-1, 1]) ear(rig, s, { x: 0.3, y: 0.62, z: -0.22, w: 0.16, h: 0.5, m: coat, inner: mane, tilt: 0.1, yaw: 0.1 });
  const b = h.at(0.5, 0.95);
  rig.head.add(put(ell(R * 0.06, 1, 0.3, 6, fur('#fff1dc', 0.5)), b.x, b.y, b.z, h.a));
  for (let i = 0; i < 4; i++) rig.head.add(put(ell(0.12, 0.9, 1.5, 0.6, mane), (i - 1.5) * 0.04, R * 0.5, R * 0.1 + i * 0.03, 0.9));
  for (let i = 0; i < 8; i++) {
    const t = i / 7;
    const lock = tube([[0, 0, 0], [-0.04, -0.16, -0.1], [-0.02, -0.34, -0.16]], 0.1, 0.05, mane, 10);
    lock.position.set(0, 0.5 + t * (q.headUp - 0.42) + 0.15, q.len * 0.3 + (q.headFwd - 0.5 - q.len * 0.3) * t - 0.02);
    rig.body.add(lock);
  }
  tailOf(q, [[0, 0, 0], [0, -0.25, -0.3], [0, -0.7, -0.4], [0, -1.05, -0.38]], 0.1, 0.18, mane);
  return rig;
};

/** A pet in its stage of life: an egg, then a smaller baby, up to the grown-up. */
export function buildPet(petId: string, stage: Stage, items: string[]): Rig {
  const make = QUAD[petId] ?? SPECIES[petId] ?? SPECIES.baby_dragon_01!;
  if (stage === 'EGG') {
    const [color] = LOOKS[petId] ?? LOOKS.baby_dragon_01!;
    const rig = base(petId).rig;
    rig.body.visible = rig.head.visible = false;
    const egg = new THREE.Group();
    egg.add(ell(0.85, 1, 1.28, 1, new THREE.MeshPhysicalMaterial({ color: lighter(color, 0.55), roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.3 })));
    const spot = new THREE.MeshStandardMaterial({ color, roughness: 0.6 });
    for (const [x, y, z, r] of [[-0.3, 0.2, 0.72, 0.16], [0.35, -0.25, 0.78, 0.2], [0.05, 0.65, 0.6, 0.12], [-0.4, -0.5, 0.7, 0.13], [0.45, 0.3, 0.68, 0.09]] as const) egg.add(put(ell(r, 1, 1, 0.3, spot), x, y, z));
    egg.position.y = 1.1;
    rig.root.add(egg);
    rig.egg = egg;
    return rig;
  }
  const rig = make(stage);
  if (rig.yaw0 !== undefined) furShells(rig);
  rig.root.scale.setScalar({ EGG: 1, BABY: 0.8, TEEN: 0.9, MASTER: 1 }[stage] * (rig.yaw0 === undefined ? 1 : rig.size ?? 1.04));
  dress(rig, items);
  return rig;
}

/** Cool glasses, a flower or a crown, in 3D on the head. */
function dress(rig: Rig, items: string[]) {
  const R = rig.headR;
  if (items.includes('glasses_cool')) {
    const g = new THREE.Group();
    const lens = gloss('#12141a');
    const rim = new THREE.MeshStandardMaterial({ color: '#1b1e25', metalness: 0.6, roughness: 0.3 });
    for (const s of [-1, 1]) {
      g.add(put(mesh(new THREE.CylinderGeometry(R * 0.27, R * 0.27, 0.05, 36), lens), s * R * 0.38, 0, 0, Math.PI / 2));
      g.add(put(mesh(new THREE.TorusGeometry(R * 0.27, 0.025, 10, 36), rim), s * R * 0.38, 0, 0.03));
    }
    g.add(mesh(new THREE.BoxGeometry(R * 0.2, 0.04, 0.04), rim));
    g.position.set(0, rig.eyeY, Math.sqrt(Math.max(0.05, R * R - (R * 0.38) ** 2 - rig.eyeY ** 2)) + 0.05);
    rig.head.add(g);
  }
  if (items.includes('hat_flower')) {
    const f = new THREE.Group();
    const petal = skin('#ff7fb0', 0.5);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      f.add(put(ell(0.11, 1, 1.2, 0.45, petal), Math.cos(a) * 0.15, Math.sin(a) * 0.15, 0));
    }
    f.add(put(ell(0.09, 1, 1, 0.8, skin('#ffd23f', 0.5)), 0, 0, 0.04));
    f.position.set(R * 0.62, R * 0.74, R * 0.3);
    f.rotation.set(-0.3, 0.5, 0);
    rig.head.add(f);
  }
  if (items.includes('hat_crown_gold')) {
    const c = new THREE.Group();
    const goldM = new THREE.MeshStandardMaterial({ color: '#ffc928', metalness: 0.75, roughness: 0.25, side: THREE.DoubleSide });
    c.add(mesh(new THREE.CylinderGeometry(0.3, 0.26, 0.2, 32, 1, true), goldM));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const tipPoint = spike(0.075, 0.22, goldM, 12);
      tipPoint.position.set(Math.cos(a) * 0.28, 0.1, Math.sin(a) * 0.28);
      c.add(tipPoint, put(ell(0.035, 1, 1, 1, gloss(i % 2 ? '#e8384f' : '#3da5ff')), Math.cos(a) * 0.3, 0.02, Math.sin(a) * 0.3));
    }
    c.position.set(0, R * 0.97, 0);
    c.rotation.x = -0.1;
    rig.head.add(c);
  }
}

/** Moves the pet for the given mood. `t` is seconds since it appeared. Turning is done by the caller. */
export function pose(rig: Rig, mood: PoseMood, t: number) {
  const sleeping = mood === 'sleeping';
  const loved = mood === 'loved';
  const shut = sleeping;
  const cheer = mood === 'cheer';
  const lively = mood === 'playing' || loved || cheer;

  if (rig.egg) {
    rig.egg.rotation.z = Math.sin(t * 3) * 0.06;
    rig.egg.position.y = 1.1 + Math.abs(Math.sin(t * 1.5)) * 0.03;
    return;
  }

  rig.eyes.visible = !shut && !loved;
  rig.shut.visible = shut;
  rig.hearts.visible = loved;
  rig.hearts.scale.setScalar(1 + Math.sin(t * 8) * 0.12);
  rig.bed.visible = sleeping;
  rig.treat.visible = mood === 'eating';
  rig.treat.position.y = (rig.treatY ?? 1.2) + Math.sin(t * 12) * 0.03;
  rig.treat.scale.setScalar(1 - Math.abs(Math.sin(t * 3)) * 0.35);
  rig.ball.visible = mood === 'playing';
  rig.ball.position.y = 0.3 + Math.abs(Math.sin(t * 5)) * 0.7;
  rig.ball.rotation.y = t * 3;
  rig.smile.visible = mood === 'happy' || mood === 'playing' || loved || cheer;
  rig.frown.visible = mood === 'sad';
  rig.open.visible = mood === 'eating' || sleeping;
  if (rig.tongue) rig.tongue.visible = rig.smile.visible;
  rig.eyes.scale.y = t % 4.2 > 4.08 ? 0.1 : 1;
  rig.open.scale.set(1, sleeping ? 0.35 : 0.8 + Math.abs(Math.sin(t * 12)) * 0.5, 0.5);

  const jump = mood === 'playing' ? Math.abs(Math.sin(t * 6)) * 0.55 : cheer ? Math.abs(Math.sin(t * 5)) * 0.32 : 0;
  rig.root.position.y = (sleeping ? 0 : Math.sin(t * 2.2) * 0.04) + jump;
  rig.root.rotation.z = loved ? Math.sin(t * 14) * 0.09 : 0;

  const breath = Math.sin(t * (sleeping ? 1.2 : 2.4));
  rig.body.scale.set(1 + breath * 0.02, 1 + breath * 0.04, 1 + breath * 0.02);

  rig.head.rotation.z = sleeping ? 0.18 : Math.sin(t * 0.9) * 0.06;
  rig.head.rotation.x = mood === 'sad' ? 0.22 : mood === 'eating' ? 0.08 + Math.sin(t * 12) * 0.14 : 0;
  rig.head.position.y = rig.headY + (mood === 'sad' ? -0.06 : 0) + (sleeping ? 0.12 : 0);
  rig.body.position.y = rig.bodyY + (sleeping ? 0.12 : 0);

  if (rig.tail) rig.tail.rotation.y = Math.sin(t * (mood === 'sad' ? 1.2 : lively ? 9 : 3)) * 0.4;
  for (const ear of rig.ears) {
    const { rz, side } = ear.userData as { rz: number; side: number };
    ear.rotation.z = rz + Math.sin(t * (lively ? 9 : 3) + side) * (lively ? 0.14 : 0.05) + (mood === 'sad' ? side * 0.3 : 0);
  }
  for (const wing of rig.wings) {
    const { rz, side } = wing.userData as { rz: number; side: number };
    wing.rotation.z = rz + Math.sin(t * (lively ? 16 : 4)) * 0.3 * side;
  }
  for (const arm of rig.arms) {
    const { rx, rz, side } = arm.userData as { rx: number; rz: number; side: number };
    const raise = cheer ? -2.5 + Math.sin(t * 9 + side) * 0.25 : mood === 'eating' ? -1.2 + Math.sin(t * 12) * 0.08 : loved ? -0.9 + Math.sin(t * 10 + side) * 0.25 : mood === 'playing' ? Math.sin(t * 10 + side * 2) * 0.8 : sleeping ? 0 : Math.sin(t * 2 + side) * 0.07;
    arm.rotation.x = rx + raise;
    arm.rotation.z = rz + (mood === 'playing' ? side * 0.4 : 0);
  }
}

/** Frees the graphics memory of a pet that is no longer shown. The shared fur texture stays. */
export function dispose(rig: Rig) {
  // the downloaded model is shared between copies, so it is kept
  if (rig.external) rig.root.remove(rig.external);
  rig.root.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    for (const mat of ([] as THREE.Material[]).concat(m.material ?? [])) {
      (mat as THREE.MeshPhysicalMaterial).map?.dispose();
      mat.dispose();
    }
  });
}
