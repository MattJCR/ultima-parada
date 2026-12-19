// Genera los clips de voz de la megafonía (public/assets/audio/pa).
//   npm run audio:pa            genera los que falten y borra los que sobren
//   npm run audio:pa -- --force regenera todos
//
// Necesita las voces locales (`npm run setup:tts`, una sola vez) y ffmpeg en el PATH. Qué hay que
// decir lo dice el propio juego (`requiredClips` de src/gen/announcements.ts), así que hay que
// volver a ejecutarlo al cambiar announcementTexts.json, nameReadings.json o names.json.
// Cada idioma lo lee una voz de ese idioma; después el juego lo distorsiona (audio/pa.ts).
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'public', 'assets', 'audio', 'pa');
const force = process.argv.includes('--force');

const venv = join(root, 'tools', '.tts-venv');
const python = join(venv, process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
if (!existsSync(python) || !existsSync(join(venv, 'models', 'kokoro-v1.0.onnx'))) {
  console.error('Faltan las voces locales. Ejecuta antes: npm run setup:tts');
  process.exit(1);
}

// Quién habla en cada idioma: la voz principal, la segunda y la que se dirige al jugador
const kokoro = (voice, speed = 1) => ({ engine: 'kokoro', voice, speed });
const piper = (voice, speed = 1) => ({ engine: 'piper', voice, speed });
const DMITRI = 'ru_RU-dmitri-medium';
const VOICES = {
  en: {
    main: kokoro('am_michael'),
    alt: kokoro('af_heart', 0.95),
    address: kokoro('am_onyx', 0.88),
  },
  'en-gb': {
    main: kokoro('bf_emma', 0.95),
    alt: kokoro('bm_george', 0.92),
    address: kokoro('bm_lewis', 0.88),
  },
  es: {
    main: kokoro('ef_dora', 0.95),
    alt: kokoro('em_alex', 0.92),
    address: kokoro('em_santa', 0.88),
  },
  ja: {
    main: kokoro('jf_alpha', 0.95),
    alt: kokoro('jm_kumo', 0.9),
    address: kokoro('jm_kumo', 0.88),
  },
  ru: { main: piper(DMITRI, 0.95), alt: piper(DMITRI, 0.82) },
};

const { module } = await runnerImport(join(root, 'src', 'gen', 'announcements.ts'), {
  configFile: false,
  root,
});
const wanted = module.requiredClips();

mkdirSync(outDir, { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), 'pa-'));
const manifest = { version: 2, voices: {}, clips: {} };
const jobs = [];
const seen = new Set();
for (const { lang, text, role, low } of wanted) {
  const voice = VOICES[lang]?.[role];
  if (!voice) throw new Error(`Sin voz para ${lang} (${role})`);
  const id = createHash('sha1')
    .update(`${voice.engine}|${voice.voice}|${voice.speed}|${text}`)
    .digest('hex')
    .slice(0, 12);
  const file = `${id}.mp3`;
  manifest.clips[`${lang}|${text}`] = file;
  if (role === 'main') manifest.voices[lang] = voice.voice;
  if (seen.has(id) || (!force && existsSync(join(outDir, file)))) continue;
  seen.add(id);
  jobs.push({ ...voice, lang, text, wav: join(tmp, `${id}.wav`), file, low });
}

if (jobs.length) {
  console.log(`Sintetizando ${jobs.length} clips…`);
  const jobsFile = join(tmp, 'jobs.json');
  writeFileSync(jobsFile, JSON.stringify(jobs));
  execFileSync(python, [join(root, 'tools', 'pa-tts.py'), jobsFile], {
    stdio: 'inherit',
    env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
  });
  // Recorta silencios de los extremos y comprime: mono, 16 kHz, 24 kbps (unos 3 KB por segundo)
  // o 16 kbps en los programas largos
  const trim = 'silenceremove=start_periods=1:start_threshold=-50dB';
  console.log('Comprimiendo…');
  for (const j of jobs) {
    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-loglevel',
        'error',
        '-i',
        j.wav,
        '-af',
        `${trim},areverse,${trim},areverse`,
        '-ac',
        '1',
        '-ar',
        '16000',
        '-c:a',
        'libmp3lame',
        '-b:a',
        // Los programas largos, a 16 kbps: suenan por una radio o una tele vieja
        j.low ? '16k' : '24k',
        join(outDir, j.file),
      ],
      { stdio: 'inherit' },
    );
  }
} else console.log('No falta ningún clip.');

const used = new Set(Object.values(manifest.clips));
let removed = 0;
for (const file of readdirSync(outDir)) {
  if (file.endsWith('.mp3') && !used.has(file)) {
    rmSync(join(outDir, file));
    removed++;
  }
}
writeFileSync(join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 1));
rmSync(tmp, { recursive: true, force: true });
console.log(`Listo: ${used.size} clips en ${outDir} (${removed} antiguos borrados)`);
