// Ejecuta con Blender sin ventana el script que se le pase (por defecto, el del kit de piezas:
// `public/assets/models/kit.glb`). El resto de argumentos le llegan al script.
// Busca Blender en la variable BLENDER, en el PATH y en la carpeta de instalación de Windows.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

function findBlender() {
  if (process.env.BLENDER) return process.env.BLENDER;
  const root = 'C:/Program Files/Blender Foundation';
  if (existsSync(root)) {
    const versions = readdirSync(root).sort().reverse();
    for (const v of versions) {
      const exe = join(root, v, 'blender.exe');
      if (existsSync(exe)) return exe;
    }
  }
  return 'blender';
}

const [script = 'tools/blender/kit.py', ...args] = process.argv.slice(2);
const result = spawnSync(
  findBlender(),
  ['--background', '--python-exit-code', '1', '--python', script, '--', ...args],
  { stdio: 'inherit' },
);
if (result.error)
  console.error(`No se pudo ejecutar Blender (${result.error.message}). Define BLENDER.`);
process.exit(result.status ?? 1);
