// Validación de semillas: `npm run validate:seeds [cuántas] [primera]` (200 desde la 1 por defecto).
import { spawnSync } from 'node:child_process';

const count = Number(process.argv[2] ?? 200);
const from = Number(process.argv[3] ?? 1);
const result = spawnSync(
  process.execPath,
  ['node_modules/vitest/vitest.mjs', 'run', 'tests/seeds.test.ts', '--disableConsoleIntercept'],
  { stdio: 'inherit', env: { ...process.env, SEEDS: String(count), FROM: String(from) } },
);
process.exit(result.status ?? 1);
