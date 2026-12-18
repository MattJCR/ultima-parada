// Informe de ritmo de la partida: `npm run measure:runs [nº de semillas]` (40 por defecto).
import { spawnSync } from 'node:child_process';

const seeds = Number(process.argv[2] ?? 40);
const result = spawnSync(
  process.execPath,
  ['node_modules/vitest/vitest.mjs', 'run', 'tests/pacing.test.ts', '--disableConsoleIntercept'],
  { stdio: 'inherit', env: { ...process.env, PACING: String(seeds) } },
);
process.exit(result.status ?? 1);
