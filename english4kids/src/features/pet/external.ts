import * as THREE from 'three';
import models from '../../data/sketchfab.json';
import type { Rig } from './models';

/** A downloaded Sketchfab model for one pet (written by `npm run sketchfab`). */
export type Downloaded = { file: string; name: string; author: string; authorUrl: string; url: string; license: string; scale?: number; yaw?: number };
const MODELS = models as Record<string, Downloaded>;

export const hasModel = (petId?: string) => !!petId && !!MODELS[petId];

const cache = new Map<string, Promise<THREE.Object3D | null>>();

/** Loads (once) and returns a fresh clone of the pet's model, sized and centred like the built-in pets. */
export async function loadModel(petId: string): Promise<THREE.Object3D | null> {
  const info = MODELS[petId];
  if (!info) return null;
  if (!cache.has(petId)) {
    cache.set(petId, (async () => {
      try {
        const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
          import('three/examples/jsm/loaders/GLTFLoader.js'),
          import('three/examples/jsm/libs/meshopt_decoder.module.js'),
        ]);
        const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
        const gltf = await loader.loadAsync(import.meta.env.BASE_URL + info.file.replace(/^\//, ''));
        return fit(gltf.scene, info);
      } catch {
        return null; // broken or missing file: the built-in procedural pet stays
      }
    })());
  }
  const base = await cache.get(petId)!;
  return base ? base.clone(true) : null;
}

/** Scale to about 2.4 units tall, stand on the ground, centred, turned to face the camera. */
function fit(scene: THREE.Object3D, info: Downloaded) {
  const holder = new THREE.Group();
  holder.add(scene);
  const box = new THREE.Box3().setFromObject(scene);
  const size = box.getSize(new THREE.Vector3());
  const k = (2.4 / Math.max(size.y, 0.0001)) * (info.scale ?? 1);
  scene.scale.setScalar(k);
  box.setFromObject(holder);
  const mid = box.getCenter(new THREE.Vector3());
  scene.position.set(-mid.x, -box.min.y, -mid.z);
  holder.rotation.y = info.yaw ?? 0;
  holder.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) m.castShadow = m.receiveShadow = true;
  });
  const outer = new THREE.Group();
  outer.add(holder);
  return outer;
}

/** Shows the downloaded model instead of the built-in one (the built-in parts stay, hidden, so pose() keeps working). */
export function swapIn(rig: Rig, model: THREE.Object3D) {
  rig.root.children.forEach((c) => { c.visible = false; });
  model.userData.external = true;
  rig.root.add(model);
  rig.external = model;
}

/** Gentle life for a model without a rig: breathing, bouncing when happy, curled up asleep. */
export function animateExternal(model: THREE.Object3D, mood: string, t: number) {
  const lively = mood === 'playing' || mood === 'loved' || mood === 'cheer';
  const sleeping = mood === 'sleeping';
  const breathe = 1 + Math.sin(t * (sleeping ? 1.2 : 2.2)) * 0.015;
  model.position.y = lively ? Math.abs(Math.sin(t * 5)) * 0.18 : 0;
  model.scale.set(1 / Math.sqrt(breathe), breathe, 1 / Math.sqrt(breathe));
  model.rotation.z = sleeping ? Math.sin(t * 0.8) * 0.03 : lively ? Math.sin(t * 5) * 0.06 : 0;
}
