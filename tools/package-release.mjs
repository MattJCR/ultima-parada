// Empaqueta `dist/` en `release/ultima-parada-<versión>.zip` para subirlo a itch.io como juego HTML5
// (`index.html` en la raíz del zip). No sube nada. Uso: `npm run package` (compila antes).
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateRawSync } from 'node:zlib';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

if (!statSync(join(dist, 'index.html'), { throwIfNoEntry: false })) {
  console.error('No hay dist/index.html: ejecuta `npm run build` antes (o usa `npm run package`).');
  process.exit(1);
}

const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir).sort()) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else files.push(path);
  }
})(dist);

// Formato ZIP mínimo (deflate, sin zip64): cada entrada lleva su cabecera local y un directorio
// central al final. Fecha fija para que el mismo `dist/` dé siempre el mismo zip.
const DOS_TIME = 0;
const DOS_DATE = ((2026 - 1980) << 9) | (1 << 5) | 1;
const chunks = [];
const central = [];
let offset = 0;
const push = (buffer) => {
  chunks.push(buffer);
  offset += buffer.length;
};

for (const path of files) {
  const name = Buffer.from(relative(dist, path).split(sep).join('/'), 'utf8');
  const data = readFileSync(path);
  const packed = deflateRawSync(data, { level: 9 });
  const [method, body] = packed.length < data.length ? [8, packed] : [0, data];
  const crc = crc32(data);

  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4); // versión necesaria
  local.writeUInt16LE(0x0800, 6); // nombres en UTF-8
  local.writeUInt16LE(method, 8);
  local.writeUInt16LE(DOS_TIME, 10);
  local.writeUInt16LE(DOS_DATE, 12);
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(body.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(name.length, 26);

  const entry = Buffer.alloc(46);
  entry.writeUInt32LE(0x02014b50, 0);
  entry.writeUInt16LE(20, 4); // versión con la que se crea
  local.copy(entry, 6, 4, 30); // versión necesaria … longitud del nombre, igual que la local
  entry.writeUInt32LE(offset, 42);
  central.push(Buffer.concat([entry, name]));

  push(local);
  push(name);
  push(body);
}

const start = offset;
for (const entry of central) push(entry);
const end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0);
end.writeUInt16LE(central.length, 8);
end.writeUInt16LE(central.length, 10);
end.writeUInt32LE(offset - start, 12);
end.writeUInt32LE(start, 16);
push(end);

const zip = Buffer.concat(chunks);
const out = join(root, 'release');
mkdirSync(out, { recursive: true });
const target = join(out, `ultima-parada-${version}.zip`);
writeFileSync(target, zip);
const sha = createHash('sha256').update(zip).digest('hex');
console.log(
  `${relative(root, target)}: ${files.length} archivos, ${(zip.length / 1048576).toFixed(1)} MB\nsha256 ${sha}`,
);
