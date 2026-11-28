import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const loader = typeof window !== 'undefined' ? new GLTFLoader() : null;
const cache = new Map<string, Promise<THREE.Group | null>>();

function resolveAssetUrl(url: string): string {
  const clean = url.replace(/^\/+/, '');
  const base = import.meta.env?.BASE_URL ?? './';
  if (!base || base === './') return `./${clean}`;
  return `${base.endsWith('/') ? base : `${base}/`}${clean}`;
}

function loadTemplate(url: string): Promise<THREE.Group | null> {
  if (!loader || typeof window === 'undefined') return Promise.resolve(null);
  const resolved = resolveAssetUrl(url);
  let p = cache.get(resolved);
  if (!p) {
    p = loader
      .loadAsync(resolved)
      .then((gltf) => gltf.scene)
      .catch((err) => {
        console.warn('[glbCache] failed to load', resolved, err);
        return null;
      });
    cache.set(resolved, p);
  }
  return p;
}

export interface GlbAttachOpts {
  hideOnLoad?: THREE.Object3D[];
  yaw?: number;
  scale?: number;
  yOffset?: number;
  noOcc?: boolean;
  castShadow?: boolean;
  receiveShadow?: boolean;
}

export function attachGlbReplacement(parent: THREE.Object3D, url: string, opts: GlbAttachOpts = {}): void {
  if (typeof window === 'undefined') return;
  loadTemplate(url).then((tmpl) => {
    if (!tmpl) return;
    const root = tmpl.clone(true);
    if (opts.yaw) root.rotation.y = opts.yaw;
    if (opts.scale && opts.scale !== 1) root.scale.setScalar(opts.scale);
    if (opts.yOffset) root.position.y = opts.yOffset;
    root.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh) {
        if (opts.castShadow !== false) m.castShadow = true;
        if (opts.receiveShadow !== false) m.receiveShadow = true;
        if (opts.noOcc && m.material) {
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          for (const mt of mats) mt.userData.noOcc = true;
        }
      }
    });
    for (const h of opts.hideOnLoad ?? []) h.visible = false;
    parent.add(root);
  });
}
