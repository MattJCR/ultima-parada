/** Las imágenes de `tools/blender/pictures.py`, cargadas una vez y compartidas. */
import * as THREE from 'three';

const images = new Map<string, HTMLImageElement | null>();

/** La imagen ya cargada, o `null` mientras llega (la primera llamada la pide). */
export function loadPicture(name: string): HTMLImageElement | null {
  const known = images.get(name);
  if (known !== undefined) return known;
  images.set(name, null);
  new THREE.ImageLoader().load(
    `${import.meta.env.BASE_URL}assets/textures/pictures/${name}.png`,
    (image) => images.set(name, image),
  );
  return null;
}
