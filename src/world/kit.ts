import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { KIT_PIECES, type PieceName } from './kitSpec';

/**
 * Mallas del kit de piezas (`kit.glb`, generado por `tools/blender/kit.py`). Se cargan una vez al
 * arrancar; cada estación copia las que usa. De la malla solo se usan forma, UV y el color de
 * vértice: el material de cada «ranura» lo pone `kitMaterials.ts` según el estilo de la estación.
 */

export interface KitPart {
  /** Nombre del material en Blender (`metal`, `seat`, `glow`…). */
  slot: string;
  geometry: THREE.BufferGeometry;
}

export type Kit = ReadonlyMap<PieceName, readonly KitPart[]>;

export async function loadKit(
  url = `${import.meta.env.BASE_URL}assets/models/kit.glb`,
): Promise<Kit> {
  const gltf = await new GLTFLoader().loadAsync(url);
  const kit = new Map<PieceName, KitPart[]>();
  for (const name of KIT_PIECES) {
    const node = gltf.scene.getObjectByName(name);
    if (!node) throw new Error(`falta la pieza «${name}» en el kit (npm run art:kit)`);
    const parts: KitPart[] = [];
    node.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const geometry = o.geometry as THREE.BufferGeometry;
      // El exportador glTF invierte la V de las UV; las texturas de canvas van como en Blender
      const uv = geometry.getAttribute('uv') as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
      parts.push({ slot: (o.material as THREE.Material).name, geometry });
    });
    kit.set(name, parts);
  }
  return kit;
}
