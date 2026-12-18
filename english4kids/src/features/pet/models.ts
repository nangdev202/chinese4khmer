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
const lighter = (color: string, by: number) => new THREE.Color(color).lerp(new THREE.Color('#ffffff'), by);
/** Soft fur: a rough surface with a velvety glow at the edges. */
const fur = (color: string, bump = 0.7) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.92, sheen: 0.6, sheenRoughness: 0.5, sheenColor: lighter(color, 0.35), bumpMap: furMap(), bumpScale: bump });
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
  baby_dragon_01: ['#5fbf84', '#f6e3a1', '#e8a23a'], forest_fox_01: ['#e5772f', '#fbe9d0', '#c9852a'], moon_cat_01: ['#8f86c9', '#e2dcff', '#5fcf8f'],
  happy_dog_01: ['#c4894f', '#f0d3a8', '#6b4326'], sky_bunny_01: ['#efbfd0', '#fff2f6', '#7a4a3a'], pocket_hamster_01: ['#e4a977', '#ffe9cf', '#2a2018'],
  ocean_otter_01: ['#8f6a4c', '#e5c49f', '#3a2a1f'], tiny_turtle_01: ['#86c970', '#f1ebb0', '#3a5a2a'], sun_parrot_01: ['#f2c63f', '#fff0a8', '#2a2018'],
  snow_penguin_01: ['#3f5d82', '#fafcff', '#3a2a1f'], tiny_panda_01: ['#f5f5f2', '#ffffff', '#3a2a1f'], garden_hedgehog_01: ['#8e6648', '#ecd0a6', '#2a2018'],
  grey_wolf_01: ['#8a94a3', '#e8ecf1', '#d9a21b'], spot_cow_01: ['#f6f6f6', '#ffffff', '#3a2a1f'], pink_pig_01: ['#f6b5c0', '#fbd5db', '#2a2018'],
  cheeky_monkey_01: ['#9a6b43', '#f0d3ae', '#2a2018'], sleepy_koala_01: ['#aab1b9', '#eef1f4', '#2a2018'], lion_cub_01: ['#e8b04a', '#f7dfa8', '#5a3a1a'],
  tiger_cub_01: ['#f0932b', '#fff1dc', '#6fae3a'], tall_giraffe_01: ['#f0c75a', '#fbeab4', '#3a2a1f'], striped_zebra_01: ['#f4f4f4', '#ffffff', '#2a2018'],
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
  const eyeR = R * (o.eye ?? 0.135);
  const z = (x: number, yy: number, r = R) => Math.sqrt(Math.max(0.04, r * r - x * x - yy * yy));
  rig.eyeY = y;
  const ink = gloss('#14161a');
  const irisM = gloss(iris);
  const white = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const blush = new THREE.MeshStandardMaterial({ color: PINK, roughness: 1, transparent: true, opacity: 0.55 });
  for (const s of [-1, 1]) {
    const eye = new THREE.Group();
    eye.add(ell(eyeR, 1, 1.15, 0.7, ink));
    eye.add(put(ell(eyeR * 0.78, 1, 1.05, 0.4, irisM), 0, -eyeR * 0.05, eyeR * 0.42));
    eye.add(put(ell(eyeR * 0.46, o.slit ? 0.38 : 1, o.slit ? 1.7 : 1.1, 0.4, ink), 0, -eyeR * 0.05, eyeR * 0.6));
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
/** Dark bands wrapped round the body's side (tiger, zebra). */
function body_stripes(rig: Rig, m: THREE.Material, side: number) {
  for (let i = 0; i < 4; i++) band(rig.body, m, [side * 0.9, 0.5 - i * 0.28, 0.3 - i * 0.06], 0.7 - i * 0.02, 0.34, 0.07, side * 0.35);
}
const headMesh = (rig: Rig) => rig.head.children[0] as THREE.Mesh;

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
    const { rig, look, bellyM } = base('baby_dragon_01', { face: { mouth: -0.34 } });
    const scale = skin(look[0], 0.4);
    const orange = skin('#f2a64d', 0.5);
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
      const membrane = mesh(new THREE.ShapeGeometry(shape, 24), new THREE.MeshPhysicalMaterial({ color: '#f2a64d', roughness: 0.5, side: THREE.DoubleSide, transparent: true, opacity: 0.92 }));
      wing.add(membrane, put(mesh(new THREE.CapsuleGeometry(0.035, 1.15, 6, 8), orange), 0.6, 0.25, 0, 0, 0, -Math.PI / 2 + 0.22));
      wing.scale.set(0.85 * s, 0.85, 0.85);
      put(wing, s * 0.4, 0.45, -0.35, 0, s * 0.55, 0);
      rig.body.add(part(rig.wings, wing, s));
    }
    rig.head.add(put(ell(R * 0.34, 1.1, 0.78, 1, scale), 0, -R * 0.22, R * 0.66), put(ell(R * 0.34, 1.0, 0.5, 1, bellyM), 0, -R * 0.32, R * 0.7));
    if (stage === 'MASTER') rig.head.add(put(spike(0.12, 0.55, skin('#f08a7e')), 0, R * 0.95, 0));
    rig.tail = tube([[0, -0.35, -0.5], [0.02, -0.32, -0.95], [0.2, -0.1, -1.35], [0.15, 0.25, -1.55]], 0.26, 0.05, scale);
    rig.tail.add(put(spike(0.16, 0.4, orange), 0.15, 0.3, -1.55, -1.2));
    rig.body.add(rig.tail);
    for (let i = 0; i < 6; i++) rig.body.add(put(spike(0.09 - i * 0.008, 0.28 - i * 0.02, orange), 0, 0.85 - i * 0.2, -0.5 - i * 0.03, -0.5));
    for (let i = 0; i < 5; i++) rig.body.add(put(ell(0.62 - i * 0.03, 1, 0.055, 0.2, bellyM), 0, 0.5 - i * 0.2, 0.28));
    return rig;
  },
  forest_fox_01() {
    const { rig, look } = base('forest_fox_01', { face: { mouth: -0.38, y: 0.12, spread: 0.4 }, legColor: '#3a2a28', pawColor: '#3a2a28', bellyScale: [0.7, 0.85, 0.5] });
    const coat = fur(look[0]);
    const white = fur('#ffffff', 0.5);
        const R = rig.headR;
    for (const s of [-1, 1]) {
      ear(rig, s, { x: 0.5, y: 0.7, w: 0.25, h: 0.58, m: fur('#c25f22'), inner: white, tilt: 0.22 });
      rig.head.add(put(ell(R * 0.3, 1, 0.75, 0.6, white), s * R * 0.55, -R * 0.22, R * 0.45, 0, s * 0.7, s * 0.25));
    }
    snout(rig, white, DARK, { r: 0.3, len: 1.3, y: -0.28, z: 0.62 });
    rig.head.add(put(ell(R * 0.3, 1, 0.6, 0.8, coat), 0, -R * 0.02, R * 0.7));
    rig.tail = new THREE.Group();
    rig.tail.add(tube([[0, 0, 0], [0, 0.1, -0.5], [0.05, 0.45, -1.0], [0, 0.85, -1.1]], 0.2, 0.34, coat), put(ell(0.33, 1, 1.1, 1.1, white), 0, 0.86, -1.1));
    rig.tail.position.set(0, -0.35, -0.45);
    rig.body.add(rig.tail);
    return rig;
  },
  moon_cat_01() {
    const { rig, look } = base('moon_cat_01', { face: { mouth: -0.4, y: 0.1, spread: 0.4 } });
    const coat = fur(look[0]);
    const stripe = fur('#5d54a0');
    const R = rig.headR;
    for (const s of [-1, 1]) {
      ear(rig, s, { x: 0.5, y: 0.7, w: 0.3, h: 0.5, m: coat, inner: skin('#f5a9c6'), tilt: 0.25, seg: 4, yaw: 0.2 });
      whiskers(rig, s, s * R * 0.3, -R * 0.27, R * 0.74);
      rig.head.add(put(ell(R * 0.2, 1, 0.8, 0.7, fur(look[1], 0.4)), s * R * 0.16, -R * 0.3, R * 0.7));
    }
    for (const x of [-0.14, 0, 0.14]) rig.head.add(put(ell(R * 0.035, 1, 3.5 - Math.abs(x) * 6, 0.4, stripe), x * R, R * 0.66, R * 0.55, -0.9));
    rig.head.add(put(ell(R * 0.075, 1.3, 0.8, 0.9, gloss('#f08aa8')), 0, -R * 0.15, R * 0.93));
    rig.tail = tube([[0, -0.4, -0.45], [0, -0.3, -0.95], [0, 0.1, -1.2], [0.05, 0.6, -1.05]], 0.14, 0.1, coat);
    for (const y of [-0.3, 0.1, 0.4]) rig.tail.add(put(mesh(new THREE.TorusGeometry(0.13, 0.04, 8, 16), stripe), 0, y, -1.0 - (y > 0 ? 0.1 : 0), Math.PI / 2));
    rig.body.add(rig.tail);
    return rig;
  },
  happy_dog_01() {
    const { rig, look } = base('happy_dog_01', { face: { mouth: -0.4, spread: 0.38 } });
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
    snout(rig, fur(look[1], 0.5), DARK, { r: 0.34, len: 1.25, y: -0.26, z: 0.6, nose: 0.12 });
    rig.head.add(put(ell(R * 0.2, 1, 1.15, 0.5, brown), -R * 0.34, R * 0.14, R * 0.7, 0, -0.3, 0.2));
    rig.tongue = put(ell(R * 0.1, 1, 1.5, 0.35, skin('#ee7b8c', 0.4)), 0, -R * 0.5, R * 0.78, 0.3);
    rig.head.add(rig.tongue);
    rig.body.add(put(mesh(new THREE.TorusGeometry(0.46, 0.06, 12, 36), skin('#d94b4b', 0.5)), 0, 0.88, 0.06, Math.PI / 2 - 0.2));
    rig.body.add(put(mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.025, 20), new THREE.MeshStandardMaterial({ color: '#ffd24a', metalness: 0.8, roughness: 0.25 })), 0, 0.72, 0.5, Math.PI / 2 - 0.2));
    rig.tail = tube([[0, -0.2, -0.55], [0, 0.05, -0.85], [0, 0.4, -0.9]], 0.1, 0.07, coat);
    rig.body.add(rig.tail);
    return rig;
  },
  sky_bunny_01() {
    const { rig, look } = base('sky_bunny_01', { headR: 0.78, face: { mouth: -0.36, y: 0.1 } });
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
    rig.tail = new THREE.Group();
    rig.tail.add(ell(0.26, 1, 1, 1, fur('#ffffff', 1)));
    rig.tail.position.set(0, -0.15, -0.66);
    rig.body.add(rig.tail);
    return rig;
  },
  pocket_hamster_01() {
    const { rig, look } = base('pocket_hamster_01', { headR: 0.9, bodyR: 0.74, face: { mouth: -0.32, spread: 0.3 } });
    const coat = fur(look[0]);
    const R = rig.headR;
    for (const s of [-1, 1]) {
      const g = new THREE.Group();
      g.add(ell(0.2, 1, 1, 0.5, coat), put(ell(0.12, 1, 1, 0.4, skin('#f6a7a0', 0.7)), 0, 0, 0.06));
      put(g, s * R * 0.62, R * 0.7, -R * 0.05, 0, 0, 0);
      rig.head.add(part(rig.ears, g, s));
      rig.head.add(put(ell(R * 0.34, 1, 0.9, 0.85, fur(look[1], 0.6)), s * R * 0.58, -R * 0.26, R * 0.42, 0, s * 0.3, 0));
    }
    rig.head.add(put(ell(R * 0.2, 1, 0.55, 0.4, fur('#b97a4a')), 0, R * 0.66, R * 0.5, -0.4), put(ell(R * 0.06, 1.3, 0.8, 0.9, gloss('#f08aa8')), 0, -R * 0.1, R * 0.9));
    rig.head.add(put(mesh(new THREE.BoxGeometry(0.09, 0.11, 0.02), skin('#ffffff')), 0, -R * 0.4, R * 0.85));
    rig.body.add(put(ell(0.22, 1, 3.2, 0.3, fur('#b97a4a')), 0, 0.2, -0.62, -0.1));
    rig.tail = ell(0.1, 1, 1, 1, fur('#f2b8a8'));
    rig.tail.position.set(0, -0.3, -0.72);
    rig.body.add(rig.tail);
    return rig;
  },
  ocean_otter_01() {
    const { rig, look } = base('ocean_otter_01', { bodyR: 0.66, bodyH: 0.84, taper: 0.1, face: { mouth: -0.34, spread: 0.36 } });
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
    rig.body.add(put(ell(0.5, 0.8, 0.9, 0.5, cream), 0, 0.05, 0.4));
    rig.tail = tube([[0, -0.45, -0.5], [0, -0.55, -1.0], [0.05, -0.4, -1.5]], 0.24, 0.06, coat);
    rig.body.add(rig.tail);
    return rig;
  },
  tiny_turtle_01() {
    const { rig, look } = base('tiny_turtle_01', { headR: 0.62, headY: 1.2, headZ: 0.62, bodyR: 0.7, bodyH: 0.62, bodyY: 0.62, belly: false, arms: false, face: { mouth: -0.3, spread: 0.36 }, footLen: 0.8 });
    const body = skin(look[0], 0.6);
    const plate = skin('#7bc26d', 0.35);
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.95, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), skin('#4f9d5b', 0.4));
    shell.castShadow = shell.receiveShadow = true;
    shell.scale.set(1.0, 0.95, 1.12);
    shell.position.y = -0.1;
    rig.body.add(shell, put(ell(0.9, 1, 0.22, 1.1, skin(look[1], 0.7)), 0, -0.32, 0));
    const rim = mesh(new THREE.TorusGeometry(0.93, 0.06, 12, 48), skin('#d9d27a', 0.6));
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
    rig.head.add(put(ell(rig.headR * 0.28, 1.1, 0.6, 0.6, skin('#7bb86a', 0.5)), 0, -rig.headR * 0.3, rig.headR * 0.62));
    rig.head.add(put(mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.5, 20), body), 0, -0.4, -0.2, 0.3));
    for (const [x, z] of [[0.62, 0.5], [-0.62, 0.5], [0.62, -0.5], [-0.62, -0.5]] as const) {
      rig.body.add(put(ell(0.22, 1, 0.8, 1.1, body), x, -0.4, z), put(ell(0.07, 1, 0.8, 1, skin('#f1ebb0')), x + Math.sign(x) * 0.02, -0.5, z + 0.2));
    }
    rig.tail = put(spike(0.08, 0.28, body), 0, -0.25, -0.98, -Math.PI / 2 - 0.3);
    rig.body.add(rig.tail);
    return rig;
  },
  sun_parrot_01() {
    const { rig, look } = base('sun_parrot_01', { headR: 0.7, bodyR: 0.62, bodyH: 0.86, headY: 1.72, arms: false, face: { spread: 0.44, y: 0.12, mouth: -0.45, cheeks: false } });
    const red = skin('#ef5f4f', 0.45);
    const blue = skin('#3d8fd1', 0.45);
    const R = rig.headR;
    const beak = gloss('#f08a3e');
    const white = skin('#ffffff', 0.7);
    rig.head.add(put(ell(R * 0.3, 1, 1.1, 1.4, beak), 0, -R * 0.12, R * 0.82, 0.5), put(ell(R * 0.2, 1, 0.8, 1, gloss('#c9692a')), 0, -R * 0.36, R * 0.82));
    rig.head.add(put(ell(R * 0.3, 1.2, 1.1, 0.5, white), -R * 0.42, R * 0.05, R * 0.5, 0, -0.6), put(ell(R * 0.3, 1.2, 1.1, 0.5, white), R * 0.42, R * 0.05, R * 0.5, 0, 0.6));
    for (const k of [-2, -1, 0, 1, 2]) rig.head.add(put(spike(0.06, 0.42 - Math.abs(k) * 0.07, red, 10), k * 0.11, R * 0.88, -R * 0.08 - Math.abs(k) * 0.03, -0.3, 0, -k * 0.28));
    for (const s of [-1, 1]) {
      const wing = new THREE.Group();
      wing.add(put(ell(0.2, 1, 2.6, 0.9, red), 0, -0.3, 0), put(ell(0.17, 1, 2.2, 0.8, blue), 0.01 * s, -0.5, -0.1), put(ell(0.14, 1, 1.6, 0.8, skin('#ffd23f', 0.45)), 0.02 * s, -0.75, -0.2));
      put(wing, s * 0.6, 0.5, -0.05, 0, 0, s * 0.18);
      rig.body.add(part(rig.wings, wing, s));
      const fx = new THREE.Group();
      fx.add(ell(0.11, 1.4, 0.45, 1.5, beak));
      for (const k of [-1, 0, 1]) fx.add(put(ell(0.035, 1, 0.8, 2.2, beak), k * 0.09, 0, 0.1 - Math.abs(k) * 0.04, 0, k * 0.5));
      rig.body.add(put(fx, s * 0.24, -0.84, 0.22));
    }
    rig.tail = new THREE.Group();
    for (const [x, c] of [[-0.14, red], [0, blue], [0.14, red]] as const) rig.tail.add(put(ell(0.1, 1, 5, 0.3, c), x, -0.45, -0.1 - Math.abs(x) * 0.3, 0.45));
    rig.tail.position.set(0, -0.4, -0.5);
    rig.body.add(rig.tail);
    void look;
    return rig;
  },
  snow_penguin_01() {
    const { rig, look } = base('snow_penguin_01', { bodyR: 0.76, bodyH: 0.84, taper: 0.06, arms: false, pawColor: '#f59e42', legColor: '#f59e42', bellyScale: [0.8, 0.9, 0.5], face: { spread: 0.36, y: 0.1, mouth: -0.4, cheeks: false } });
    const coat = skin(look[0], 0.5);
    const white = skin('#ffffff', 0.5);
    const R = rig.headR;
    rig.head.add(put(ell(R * 0.58, 1.2, 0.95, 0.5, white), 0, -R * 0.08, R * 0.55), put(ell(R * 0.2, 1.1, 0.55, 1.5, gloss('#e8742a')), 0, -R * 0.18, R * 0.88), put(ell(R * 0.16, 1.1, 0.4, 1.3, gloss('#f59e42')), 0, -R * 0.3, R * 0.84));
    for (const s of [-1, 1]) {
      rig.head.add(put(ell(R * 0.18, 1, 1.3, 0.35, skin('#ffb74a', 0.5)), s * R * 0.7, -R * 0.1, R * 0.28, 0, s * 0.9));
      const fl = new THREE.Group();
      fl.add(put(ell(0.14, 1, 3.2, 1.2, coat), 0, -0.4, 0), put(ell(0.12, 0.6, 3.4, 1.1, white), s * 0.03, -0.42, 0.06));
      put(fl, s * 0.78, 0.4, 0, 0, 0, s * 0.35);
      rig.body.add(part(rig.wings, fl, s));
    }
    rig.tail = put(spike(0.12, 0.3, coat), 0, -0.45, -0.7, -2.0);
    rig.body.add(rig.tail);
    return rig;
  },
  tiny_panda_01() {
    const { rig } = base('tiny_panda_01', { legColor: DARK, pawColor: DARK, face: { mouth: -0.36, cheeks: false, spread: 0.36 } });
    const black = fur(DARK);
    const R = rig.headR;
    for (const s of [-1, 1]) {
      const g = new THREE.Group();
      g.add(ell(0.26, 1, 1, 0.55, black));
      put(g, s * R * 0.62, R * 0.62, -R * 0.05);
      rig.head.add(part(rig.ears, g, s));
      rig.head.add(put(ell(R * 0.2, 0.9, 1.3, 0.3, fur(DARK, 0.4)), s * R * 0.36, R * 0.08, R * 0.7, 0, s * 0.45, s * 0.4));
    }
    rig.head.add(put(ell(R * 0.3, 1.1, 0.8, 1, fur('#ffffff', 0.4)), 0, -R * 0.26, R * 0.62), put(ell(R * 0.1, 1.3, 0.85, 0.9, gloss(DARK)), 0, -R * 0.14, R * 0.9));
    rig.body.add(put(mesh(new THREE.TorusGeometry(0.62, 0.14, 14, 40, Math.PI * 1.15), black), 0, 0.5, 0, Math.PI / 2 + 0.2, 0, Math.PI * 1.43));
    rig.tail = ell(0.14, 1, 1, 1, black);
    rig.tail.position.set(0, -0.3, -0.68);
    rig.body.add(rig.tail);
    return rig;
  },
  garden_hedgehog_01() {
    const { rig, look } = base('garden_hedgehog_01', { headR: 0.72, headY: 1.5, headZ: 0.14, face: { mouth: -0.34, y: 0.14 }, bellyScale: [0.8, 0.8, 0.5] });
    const pale = fur(look[1], 0.5);
    const R = rig.headR;
    headMesh(rig).material = pale;
    const dark = skin('#5e4030', 0.8);
    const tip = skin('#d9b78a', 0.8);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(R * 1.03, 36, 20, 0, Math.PI * 2, 0, Math.PI / 2.3), fur(look[0]));
    cap.rotation.x = -0.5;
    cap.castShadow = true;
    rig.head.add(cap);
    snout(rig, pale, DARK, { r: 0.28, len: 1.4, y: -0.25, z: 0.55, nose: 0.1 });
    for (const s of [-1, 1]) rig.head.add(part(rig.ears, put(ell(0.14, 1, 1, 0.5, pale), s * R * 0.7, R * 0.42, R * 0.05), s));
    const up = new THREE.Vector3(0, 1, 0);
    const N = 150;
    for (let i = 0; i < N; i++) {
      const y = 1 - (i / (N - 1)) * 1.6;
      const ring = Math.sqrt(Math.max(0, 1 - y * y));
      const a = i * 2.39996;
      const dir = new THREE.Vector3(Math.cos(a) * ring, y, Math.sin(a) * ring);
      if ((dir.z > 0.3 && dir.y < 0.55) || (Math.abs(dir.x) > 0.75 && dir.z > -0.1)) continue;
      const sp = new THREE.Group();
      sp.add(spike(0.07, 0.38, dark, 8), put(spike(0.035, 0.13, tip, 8), 0, 0.25, 0));
      sp.position.copy(dir.clone().multiplyScalar(0.74));
      sp.quaternion.setFromUnitVectors(up, dir.clone().add(new THREE.Vector3(0, 0, -0.15)).normalize());
      rig.body.add(sp);
    }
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
  star_unicorn_01() {
    const { rig } = base('star_unicorn_01', { face: { mouth: -0.34 }, legColor: '#fff6ff', pawColor: '#ffd76a', footLen: 0.9 });
    const R = rig.headR;
    const manes = ['#c58cf0', '#f58fc8', '#7fd0f5'].map((c) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.45, sheen: 1, sheenColor: lighter(c, 0.6), iridescence: 0.5 }));
    const gold = new THREE.MeshStandardMaterial({ color: '#ffcf4a', metalness: 0.7, roughness: 0.28 });
    const ring = new THREE.MeshStandardMaterial({ color: '#ff9f1c', metalness: 0.6, roughness: 0.3 });
    const horn = new THREE.Group();
    horn.add(spike(0.12, 0.68, gold, 32));
    for (let i = 0; i < 5; i++) horn.add(put(mesh(new THREE.TorusGeometry(0.105 - i * 0.017, 0.016, 8, 24), ring), 0, 0.1 + i * 0.12, 0, Math.PI / 2 + 0.3 * (i % 2 ? -1 : 1)));
    rig.head.add(put(horn, 0, R * 0.93, R * 0.28, 0.3));
    for (const s of [-1, 1]) ear(rig, s, { x: 0.5, y: 0.7, w: 0.13, h: 0.4, m: skin('#fff3ff'), inner: skin('#f6b6d8'), tilt: 0.35 });
    for (let i = 0; i < 6; i++) {
      const lock = tube([[0, 0, 0], [-0.12, -0.2, -0.05], [-0.04, -0.48, -0.1 - i * 0.02]], 0.12, 0.06, manes[i % 3]!);
      lock.position.set(-R * 0.55 + i * 0.03, R * 0.55 - i * 0.2, -R * 0.45);
      rig.head.add(lock);
    }
    const fringe = tube([[0, 0, 0], [0.05, -0.2, 0.14], [0.2, -0.36, 0.2]], 0.2, 0.08, manes[1]!);
    fringe.position.set(-0.08, R * 0.82, R * 0.4);
    rig.head.add(fringe);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const side = tube([[0, 0, 0], [s * 0.08, -0.25, 0.02], [s * 0.04, -0.55, 0.05]], 0.13, 0.06, manes[(i + 1) % 3]!);
        side.position.set(s * R * (0.74 - i * 0.04), R * (0.5 - i * 0.22), -R * 0.05);
        rig.head.add(side);
      }
    }
    rig.tail = new THREE.Group();
    rig.tail.add(tube([[0, 0, 0], [0, -0.25, -0.35], [0.15, -0.6, -0.5], [0.05, -0.95, -0.45]], 0.2, 0.08, manes[0]!), tube([[0.05, 0, 0], [0.15, -0.3, -0.4], [0.28, -0.6, -0.4]], 0.14, 0.06, manes[1]!));
    rig.tail.position.set(0, -0.1, -0.55);
    rig.body.add(rig.tail);
    return rig;
  },
  grey_wolf_01() {
    const { rig, look } = base('grey_wolf_01', { face: { mouth: -0.4, y: 0.1, spread: 0.4 }, legColor: '#5d6673', pawColor: '#4a525e', bellyScale: [0.7, 0.85, 0.5] });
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
    rig.body.add(put(ell(0.5, 1, 0.7, 0.3, dark), 0, 0.55, -0.45, -0.4));
    rig.tail = new THREE.Group();
    rig.tail.add(tube([[0, 0, 0], [0, -0.05, -0.5], [0, -0.35, -0.95], [0, -0.75, -1.05]], 0.18, 0.28, coat), put(ell(0.27, 1, 1.2, 1.1, dark), 0, -0.8, -1.05));
    rig.tail.position.set(0, -0.3, -0.45);
    rig.body.add(rig.tail);
    return rig;
  },
  spot_cow_01() {
    const { rig, look } = base('spot_cow_01', { face: { mouth: -0.46, y: 0.1, spread: 0.4 }, pawColor: '#3a3a3f' });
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
    rig.body.add(put(ell(0.3, 1, 1.2, 0.2, patch), 0.66, 0.3, 0.05, 0, Math.PI / 2, 0), put(ell(0.26, 1, 1.3, 0.2, patch), -0.66, -0.15, 0.1, 0, -Math.PI / 2, 0), put(ell(0.34, 1.2, 1, 0.2, patch), 0.1, 0.45, -0.66, 0.2, 0, 0.4));
    rig.body.add(put(mesh(new THREE.TorusGeometry(0.46, 0.06, 12, 36), skin('#d94b4b', 0.5)), 0, 0.88, 0.06, Math.PI / 2 - 0.2), put(ell(0.1, 1, 1.1, 1, new THREE.MeshStandardMaterial({ color: '#ffd24a', metalness: 0.8, roughness: 0.25 })), 0, 0.7, 0.5));
    rig.tail = tube([[0, -0.2, -0.55], [0, -0.5, -0.75], [0, -0.95, -0.75]], 0.05, 0.04, coat, 12);
    rig.tail.add(put(ell(0.1, 1, 1.6, 1, patch), 0, -1.02, -0.75));
    rig.body.add(rig.tail);
    return rig;
  },
  pink_pig_01() {
    const { rig, look } = base('pink_pig_01', { bodyR: 0.74, face: { mouth: -0.56, y: 0.14, spread: 0.4 }, legColor: '#f08fa1', pawColor: '#e87f94' });
    const coat = fur(look[0], 0.3);
    const deep = skin('#f29aab', 0.45);
    const R = rig.headR;
    for (const s of [-1, 1]) {
      // soft ears that flop forward over the sides of the head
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
    for (let i = 0; i < 16; i++) curl.push([Math.sin(i * 0.8) * (0.07 + i * 0.004), -0.15 + Math.cos(i * 0.8) * (0.07 + i * 0.004), -0.62 - i * 0.012]);
    rig.tail = tube(curl, 0.04, 0.025, deep, 40);
    rig.body.add(rig.tail);
    return rig;
  },
  cheeky_monkey_01() {
    const { rig, look } = base('cheeky_monkey_01', { face: { mouth: -0.5, y: 0.1, spread: 0.32 }, pawColor: '#f0d3ae' });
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
    rig.body.add(put(ell(0.5, 0.9, 0.85, 0.4, tan), 0, 0.05, 0.42));
    rig.tail = tube([[0, -0.3, -0.5], [0, -0.6, -1.0], [0.1, -0.35, -1.45], [0.35, 0.0, -1.35], [0.4, 0.3, -1.1]], 0.09, 0.07, coat, 40);
    rig.body.add(rig.tail);
    return rig;
  },
  sleepy_koala_01() {
    const { rig, look } = base('sleepy_koala_01', { headR: 0.9, face: { mouth: -0.52, y: 0.08, spread: 0.3, eye: 0.11 } });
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
    rig.body.add(put(ell(0.55, 1, 0.9, 0.4, fluff), 0, 0.1, 0.4));
    rig.tail = put(ell(0.16, 1, 1, 1, fluff), 0, -0.5, -0.62);
    rig.body.add(rig.tail);
    return rig;
  },
  lion_cub_01() {
    const { rig, look } = base('lion_cub_01', { face: { mouth: -0.42, y: 0.1, spread: 0.36 }, pawColor: '#f7dfa8' });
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
    for (const s of [-1, 1]) {
      const g = new THREE.Group();
      g.add(ell(0.2, 1, 1, 0.5, coat), put(ell(0.12, 1, 1, 0.4, skin('#f2b9a3', 0.7)), 0, 0, 0.06));
      put(g, s * R * 0.58, R * 0.72, R * 0.05);
      rig.head.add(part(rig.ears, g, s));
      whiskers(rig, s, s * R * 0.2, -R * 0.3, R * 0.8, 0.4);
    }
    snout(rig, cream, '#7a4a3a', { r: 0.3, len: 1.1, y: -0.28, z: 0.62, nose: 0.1 });
    rig.tail = tube([[0, -0.3, -0.5], [0, -0.35, -1.0], [0.05, -0.05, -1.3]], 0.1, 0.07, coat, 20);
    rig.tail.add(put(ell(0.17, 1, 1.4, 1, maneDark), 0.05, 0.05, -1.32));
    rig.body.add(rig.tail);
    return rig;
  },
  tiger_cub_01() {
    const { rig, look } = base('tiger_cub_01', { face: { mouth: -0.44, y: 0.1, spread: 0.36 }, pawColor: '#fff1dc' });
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
      body_stripes(rig, black, s);
    }
    band(rig.head, black, [0, 0.95, 0.4], R, R * 0.3, R * 0.05);
    snout(rig, cream, '#e8837a', { r: 0.3, len: 1.05, y: -0.27, z: 0.62, nose: 0.1 });
    rig.tail = tube([[0, -0.3, -0.5], [0, -0.3, -1.0], [0, 0.1, -1.35]], 0.12, 0.1, coat, 20);
    rig.tail.add(put(ell(0.12, 1, 1.4, 1, black), 0, 0.12, -1.37));
    rig.body.add(rig.tail);
    return rig;
  },
  tall_giraffe_01() {
    const { rig, look } = base('tall_giraffe_01', { headR: 0.64, headY: 2.4, face: { mouth: -0.46, y: 0.08, spread: 0.34 }, pawColor: '#8a5a2a' });
    const coat = fur(look[0]);
    const patch = fur('#a8642a', 0.6);
    const R = rig.headR;
    rig.body.add(tube([[0, 0.45, 0.05], [0, 1.0, 0.1], [0, 1.6, 0.14]], 0.36, 0.25, coat, 20));
    for (const [y, z, x, r] of [[0.8, 0.34, 0.14, 0.13], [1.15, 0.3, -0.1, 0.11], [1.45, 0.26, 0.08, 0.09], [0.62, 0.45, -0.2, 0.1]] as const) rig.body.add(put(ell(r, 1, 1, 0.4, patch), x, y, z, -0.1));
    for (const s of [-1, 1]) {
      const g = new THREE.Group();
      g.add(ell(0.28, 1, 0.8, 0.4, coat), put(ell(0.16, 1, 0.7, 0.3, skin('#f2b9a3', 0.7)), 0, 0, 0.07));
      put(g, s * R * 0.9, R * 0.42, -R * 0.05, 0, 0, -s * 0.9);
      rig.head.add(part(rig.ears, g, s));
      rig.head.add(put(mesh(new THREE.CylinderGeometry(0.05, 0.065, R * 0.62, 12), coat), s * R * 0.32, R * 0.98, 0, 0, 0, -s * 0.12), put(ell(0.1, 1, 1, 1, patch), s * R * 0.35, R * 1.3, 0));
    }
    rig.head.add(put(ell(R * 0.34, 1.1, 0.9, 1.1, fur('#f6dca0', 0.5)), 0, -R * 0.3, R * 0.62), put(ell(R * 0.07, 1.4, 0.9, 0.9, gloss('#5a3a2a')), -R * 0.1, -R * 0.14, R * 0.98), put(ell(R * 0.07, 1.4, 0.9, 0.9, gloss('#5a3a2a')), R * 0.1, -R * 0.14, R * 0.98));
    for (const [x, y, z, r] of [[0.5, 0.3, 0.05, 0.2], [-0.45, -0.2, 0.15, 0.16], [0.2, 0.55, -0.6, 0.2]] as const) rig.body.add(put(ell(r, 1, 1.1, 0.3, patch), x > 0 ? 0.64 : -0.64, y, z, 0, x > 0 ? Math.PI / 2 : -Math.PI / 2, 0));
    rig.tail = tube([[0, -0.2, -0.6], [0, -0.5, -0.75], [0, -0.85, -0.75]], 0.05, 0.04, coat, 12);
    rig.tail.add(put(ell(0.1, 1, 1.5, 1, patch), 0, -0.92, -0.75));
    rig.body.add(rig.tail);
    return rig;
  },
  striped_zebra_01() {
    const { rig, look } = base('striped_zebra_01', { face: { mouth: -0.46, y: 0.1, spread: 0.36 }, pawColor: '#2a2a30', legColor: '#f0f0f0' });
    const coat = fur(look[0], 0.4);
    const black = fur('#1f2026', 0.5);
    const grey = skin('#3a3b42', 0.6);
    const R = rig.headR;
    for (const s of [-1, 1]) {
      const e = ear(rig, s, { x: 0.5, y: 0.78, w: 0.2, h: 0.46, m: coat, inner: black, tilt: 0.22 });
      void e;
      for (let i = 0; i < 4; i++) band(rig.head, black, [s * (0.7 + i * 0.05), 0.55 - i * 0.28, 0.55 - i * 0.05], R, R * 0.34, R * 0.05, s * 0.9);
      band(rig.head, black, [s * 0.15, 0.95, 0.35], R, R * 0.3, R * 0.05, s * 0.2);
      body_stripes(rig, black, s);
    }
    for (let i = 0; i < 5; i++) rig.head.add(put(spike(0.09, 0.26, black, 10), 0, R * (0.9 - i * 0.02), R * (0.28 - i * 0.2), -0.4 - i * 0.1));
    rig.head.add(put(ell(R * 0.34, 1.1, 0.85, 1.05, grey), 0, -R * 0.3, R * 0.62), put(ell(R * 0.05, 1.3, 0.9, 0.9, gloss('#111')), -R * 0.1, -R * 0.2, R * 0.93), put(ell(R * 0.05, 1.3, 0.9, 0.9, gloss('#111')), R * 0.1, -R * 0.2, R * 0.93));
    rig.tail = tube([[0, -0.3, -0.5], [0, -0.55, -0.8], [0, -0.9, -0.8]], 0.06, 0.04, coat, 12);
    rig.tail.add(put(ell(0.12, 1, 1.6, 1, black), 0, -1.0, -0.8));
    rig.body.add(rig.tail);
    return rig;
  },
  brown_bear_01() {
    const { rig, look } = base('brown_bear_01', { headR: 0.88, bodyR: 0.72, face: { mouth: -0.44, y: 0.08, spread: 0.36 }, pawColor: '#6b4329' });
    const coat = fur(look[0]);
    const tan = fur(look[1], 0.5);
    const R = rig.headR;
    for (const s of [-1, 1]) {
      const g = new THREE.Group();
      g.add(ell(0.3, 1, 1, 0.5, coat), put(ell(0.18, 1, 1, 0.4, tan), 0, 0, 0.08));
      put(g, s * R * 0.66, R * 0.68, -R * 0.04);
      rig.head.add(part(rig.ears, g, s));
    }
    snout(rig, tan, '#1c1814', { r: 0.34, len: 1.15, y: -0.27, z: 0.6, nose: 0.12 });
    rig.body.add(put(ell(0.55, 1, 0.9, 0.4, fur('#a87a52', 0.6)), 0, 0.1, 0.4));
    rig.tail = ell(0.15, 1, 1, 1, coat);
    rig.tail.position.set(0, -0.3, -0.68);
    rig.body.add(rig.tail);
    return rig;
  },
  forest_deer_01() {
    const { rig, look } = base('forest_deer_01', { headR: 0.78, headY: 1.7, face: { mouth: -0.46, y: 0.08, spread: 0.34 }, pawColor: '#6b4329' });
    const coat = fur(look[0]);
    const cream = fur(look[1], 0.5);
    const horn = skin('#6b4a30', 0.6);
    const R = rig.headR;
    for (const s of [-1, 1]) {
      const e = ear(rig, s, { x: 0.74, y: 0.5, w: 0.26, h: 0.5, m: coat, inner: cream, tilt: 1.15, yaw: 0.2 });
      void e;
      rig.head.add(tube([[s * R * 0.3, R * 0.88, 0], [s * R * 0.42, R * 1.28, -R * 0.04], [s * R * 0.7, R * 1.62, -R * 0.06]], 0.06, 0.04, horn, 12));
      rig.head.add(tube([[s * R * 0.42, R * 1.28, -R * 0.04], [s * R * 0.22, R * 1.5, -R * 0.02]], 0.045, 0.03, horn, 10));
      rig.head.add(tube([[s * R * 0.58, R * 1.5, -R * 0.06], [s * R * 0.9, R * 1.52, -R * 0.06]], 0.04, 0.025, horn, 10));
    }
    for (const [x, y, z] of [[0.4, 0.4, 0.5], [-0.35, 0.1, 0.55], [0.3, -0.15, 0.58], [-0.5, 0.5, 0.35], [0.1, 0.65, 0.3]] as const) band(rig.body, cream, [x, y, z], 0.68, 0.1, 0.06);
    snout(rig, cream, '#2a1c14', { r: 0.28, len: 1.4, y: -0.3, z: 0.6, nose: 0.1 });
    rig.tail = ell(0.14, 1, 1.2, 0.8, cream);
    rig.tail.position.set(0, -0.2, -0.68);
    rig.body.add(rig.tail);
    return rig;
  },
  wild_horse_01() {
    const { rig, look } = base('wild_horse_01', { headR: 0.8, headY: 1.75, face: { mouth: -0.48, y: 0.12, spread: 0.36 }, pawColor: '#2a1c14', legColor: '#6a3f24' });
    const coat = fur(look[0]);
    const mane = fur('#2a1c14', 0.9);
    const blaze = fur('#fff1dc', 0.5);
    const R = rig.headR;
    for (const s of [-1, 1]) {
      ear(rig, s, { x: 0.46, y: 0.8, w: 0.2, h: 0.5, m: coat, inner: mane, tilt: 0.14 });
      rig.head.add(put(ell(R * 0.05, 1, 1.4, 0.6, gloss(DARK)), s * R * 0.1, -R * 0.4, R * 1.0));
    }
    rig.head.add(put(ell(R * 0.36, 0.95, 1.3, 1.05, fur('#a8744c', 0.5)), 0, -R * 0.3, R * 0.66), put(ell(R * 0.09, 0.7, 1.6, 0.3, blaze), 0, R * 0.2, R * 0.93, 0.15));
    for (let i = 0; i < 6; i++) rig.head.add(put(ell(0.2, 0.9, 1.1, 0.7, mane), 0, R * (0.82 - i * 0.2), -R * (0.15 + i * 0.1), -0.3 - i * 0.15));
    for (let i = 0; i < 3; i++) rig.head.add(put(ell(0.17, 1, 1.4, 0.6, mane), 0, R * 0.86, R * 0.4 - i * 0.02, 0.4));
    rig.tail = tube([[0, -0.2, -0.6], [0, -0.55, -0.85], [0, -1.0, -0.85]], 0.12, 0.2, mane, 16);
    rig.body.add(rig.tail);
    return rig;
  },
};

/** A pet in its stage of life: an egg, then a smaller baby, up to the grown-up. */
export function buildPet(petId: string, stage: Stage, items: string[]): Rig {
  const make = SPECIES[petId] ?? SPECIES.baby_dragon_01!;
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
  rig.root.scale.setScalar({ EGG: 1, BABY: 0.8, TEEN: 0.9, MASTER: 1 }[stage]);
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
