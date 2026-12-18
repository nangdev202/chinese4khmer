import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Stage } from '../../../shared/model';
import { Dragon, type Mood } from './Dragon';
import { buildPet, dispose, pose } from './models';

const SIZE = 280;
const TURN = Math.PI * 2;

/**
 * A pet in 3D. Drag sideways to turn it around (it keeps spinning a little, then settles facing front),
 * scroll or pinch-zoom on a computer to come closer. Falls back to the flat drawing without WebGL.
 */
export default function Pet3D({ petId, stage, items, mood }: { petId?: string; stage: Stage; items: string[]; mood: Mood }) {
  const box = useRef<HTMLDivElement>(null);
  const moodRef = useRef(mood);
  moodRef.current = mood;
  const dragged = useRef(false);
  const [failed, setFailed] = useState(false);
  const [hint, setHint] = useState(true);
  const itemKey = items.join(',');

  useEffect(() => {
    const host = box.current;
    if (!host) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    } catch {
      setFailed(true);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(SIZE, SIZE);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const canvas = renderer.domElement;
    canvas.style.touchAction = 'pan-y';
    canvas.style.cursor = 'grab';
    host.appendChild(canvas);

    // soft studio light reflected on the fur, plus a sun that casts the shadows
    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.55;
    scene.add(new THREE.HemisphereLight('#ffffff', '#b9c9a8', 0.7));
    const sun = new THREE.DirectionalLight('#fff1dc', 2.3);
    sun.position.set(1.5, 7, 4.5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 4, bottom: -2, near: 1, far: 20 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 4;
    scene.add(sun);
    const rim = new THREE.DirectionalLight('#bfe0ff', 0.9);
    rim.position.set(-4, 3, -4);
    scene.add(rim);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.ShadowMaterial({ opacity: 0.3 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
    const view = { yaw: 0, vel: 0, dragging: false, lastX: 0, startX: 0, idleAt: performance.now(), zoom: 7.4 };
    const aim = () => {
      camera.position.set(0, 2 + (view.zoom - 7.4) * 0.1, view.zoom);
      camera.lookAt(0, 1.6, 0);
    };
    aim();

    const rig = buildPet(petId ?? 'baby_dragon_01', stage, items);
    scene.add(rig.root);

    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const began = performance.now();
    let frame = 0;
    let before = began;
    const draw = () => {
      const now = performance.now();
      const dt = Math.min(4, (now - before) / 16.7);
      before = now;
      const t = (now - began) / 1000;
      pose(rig, moodRef.current, t);
      let sway = 0;
      if (!view.dragging) {
        view.yaw += view.vel * dt;
        view.vel *= 0.93 ** dt;
        if (Math.abs(view.vel) < 0.002 && now - view.idleAt > 2500) {
          const home = Math.round(view.yaw / TURN) * TURN;
          view.yaw += (home - view.yaw) * (1 - 0.95 ** dt);
          sway = Math.sin(t * 0.6) * 0.3 * (1 - Math.min(1, Math.abs(home - view.yaw)));
        }
      }
      rig.root.rotation.y = view.yaw + sway;
      renderer.render(scene, camera);
      if (!still) frame = requestAnimationFrame(draw);
    };

    const down = (e: PointerEvent) => {
      view.dragging = true;
      view.lastX = view.startX = e.clientX;
      view.vel = 0;
      dragged.current = false;
      canvas.setPointerCapture(e.pointerId);
      canvas.style.cursor = 'grabbing';
    };
    const move = (e: PointerEvent) => {
      if (!view.dragging) return;
      if (Math.abs(e.clientX - view.startX) > 6) dragged.current = true;
      if (dragged.current) {
        const dx = (e.clientX - view.lastX) * 0.012;
        view.yaw += dx;
        view.vel = dx;
        setHint(false);
        if (still) draw();
      }
      view.lastX = e.clientX;
    };
    const up = () => {
      view.dragging = false;
      view.idleAt = performance.now();
      canvas.style.cursor = 'grab';
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      view.zoom = Math.min(9, Math.max(5.2, view.zoom + e.deltaY * 0.003));
      aim();
      if (still) draw();
    };
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', wheel, { passive: false });
    const fade = setTimeout(() => setHint(false), 7000);
    draw();

    return () => {
      clearTimeout(fade);
      cancelAnimationFrame(frame);
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      canvas.removeEventListener('wheel', wheel);
      dispose(rig);
      ground.geometry.dispose();
      (ground.material as THREE.Material).dispose();
      env.dispose();
      pmrem.dispose();
      renderer.dispose();
      canvas.remove();
    };
  }, [petId, stage, itemKey]);

  if (failed) return <Dragon petId={petId} stage={stage} items={items} mood={mood} />;
  return (
    // a drag that turned the pet must not also count as a tap on the button around it
    <div ref={box} className="pet3d" style={{ width: SIZE, height: SIZE }} role="img" aria-label="pet" onClickCapture={(e) => { if (dragged.current) { e.stopPropagation(); dragged.current = false; } }}>
      {hint && <span className="pet3d-hint" aria-hidden>↔ ទាញដើម្បីបង្វិល</span>}
    </div>
  );
}
