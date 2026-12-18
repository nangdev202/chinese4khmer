import * as THREE from 'three';
import { hasModel, loadModel, swapIn } from './external';
import { buildPet, dispose, pose, type PoseMood } from './models';
import { prepareRenderer, setupStage } from './stage';

const SIZE = 200;
const done = new Map<string, string>();
const jobs = new Map<string, Promise<string | null>>();
let chain: Promise<unknown> = Promise.resolve();
let pending = 0;
let kit: { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; cleanup: () => void } | undefined;

/** One shared renderer takes every picture, so the phone never holds many WebGL canvases at once. */
function open() {
  if (kit) return kit;
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(2);
  renderer.setSize(SIZE, SIZE, false);
  prepareRenderer(renderer);
  const scene = new THREE.Scene();
  const cleanup = setupStage(renderer, scene);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  camera.position.set(0, 2, 7.2);
  camera.lookAt(0, 1.5, 0);
  kit = { renderer, scene, camera, cleanup };
  return kit;
}
function close() {
  if (!kit) return;
  kit.cleanup();
  kit.renderer.dispose();
  kit = undefined;
}

function shoot(petId: string, mood: PoseMood, model: THREE.Object3D | null): string | null {
  try {
    const { renderer, scene, camera } = open();
    const rig = buildPet(petId, 'MASTER', []);
    scene.add(rig.root);
    if (model) swapIn(rig, model);
    pose(rig, mood, mood === 'cheer' ? 0.6 : 1);
    rig.root.rotation.y = rig.yaw0 ?? (petId === 'bobo_elephant' ? -0.25 : -0.4);
    renderer.render(scene, camera);
    const url = renderer.domElement.toDataURL('image/png');
    scene.remove(rig.root);
    dispose(rig);
    return url;
  } catch {
    return null;
  }
}

/** A still 3D picture of a pet, taken once and kept. Null when the phone cannot draw 3D. */
export function preview(petId: string, mood: PoseMood = 'happy'): Promise<string | null> {
  const key = `${petId}:${mood}`;
  const known = done.get(key);
  if (known) return Promise.resolve(known);
  const running = jobs.get(key);
  if (running) return running;
  pending++;
  // one at a time, with a breath in between so that the screen stays smooth
  const job = chain.then(async () => (hasModel(petId) ? loadModel(petId) : null)).then((model) => new Promise<string | null>((resolve) => setTimeout(() => {
    const url = shoot(petId, mood, model);
    if (url) done.set(key, url);
    resolve(url);
  }, 40))).finally(() => {
    jobs.delete(key);
    if (--pending === 0) close();
  });
  chain = job.catch(() => null);
  jobs.set(key, job);
  return job;
}
