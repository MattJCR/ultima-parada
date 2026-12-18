import { describe, expect, it } from 'vitest';
import {
  ACTIONS,
  copyBindings,
  defaultBindings,
  keyName,
  rebind,
  type Bindings,
} from '../src/core/bindings';
import { hasProgress, newSave } from '../src/core/save';
import {
  RANGES,
  defaultSettings,
  loadSettings,
  sanitizeSettings,
  stepValue,
  writeSettings,
} from '../src/systems/settings';

function memory(): Storage {
  const data = new Map<string, string>();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
    clear: () => data.clear(),
    key: (i) => [...data.keys()][i] ?? null,
    get length() {
      return data.size;
    },
  };
}

/** Ninguna acción sin tecla y ninguna tecla en dos acciones. */
function expectUsable(b: Bindings): void {
  const all = ACTIONS.flatMap((a) => b[a]);
  expect(new Set(all).size).toBe(all.length);
  for (const a of ACTIONS) expect(b[a].length, a).toBeGreaterThan(0);
}

describe('reasignar teclas', () => {
  it('deja la acción con la tecla nueva y no toca las demás', () => {
    const b = rebind(defaultBindings, 'interact', 'KeyG');
    expect(b.interact).toEqual(['KeyG']);
    expect(b.forward).toEqual(defaultBindings.forward);
    expect(defaultBindings.interact).toEqual(['KeyE']); // no muta la entrada
    expectUsable(b);
  });

  it('si la tecla era de otra acción y la deja vacía, se intercambian', () => {
    const b = rebind(defaultBindings, 'interact', 'KeyF');
    expect(b.interact).toEqual(['KeyF']);
    expect(b.flashlight).toEqual(['KeyE']);
    expectUsable(b);
  });

  it('si la otra acción tenía más teclas, solo pierde esa', () => {
    const b = rebind(defaultBindings, 'interact', 'KeyW');
    expect(b.forward).toEqual(['ArrowUp']);
    expectUsable(b);
  });

  it('Esc y las teclas F no se pueden asignar', () => {
    for (const code of ['Escape', 'F1', 'F11'])
      expect(rebind(defaultBindings, 'run', code)).toEqual(copyBindings(defaultBindings));
  });

  it('cualquier cadena de cambios deja un mapa utilizable', () => {
    const codes = ['KeyW', 'KeyE', 'KeyF', 'Space', 'Tab', 'ShiftLeft', 'ArrowUp'];
    let b = copyBindings(defaultBindings);
    for (let i = 0; i < 300; i++) {
      b = rebind(b, ACTIONS[(i * 7) % ACTIONS.length]!, codes[(i * 5 + 3) % codes.length]!);
      expectUsable(b);
    }
  });

  it('los nombres de tecla se leen', () => {
    expect(['KeyE', 'Digit4', 'ArrowUp', 'ControlLeft', 'Space', 'Tab'].map(keyName)).toEqual([
      'E',
      '4',
      '↑',
      'Ctrl',
      'Espacio',
      'Tab',
    ]);
  });
});

describe('ajustes guardados', () => {
  it('sin nada guardado o con basura salen los de por defecto', () => {
    const storage = memory();
    expect(loadSettings(storage)).toEqual(defaultSettings());
    storage.setItem('ultima-parada:settings', '{roto');
    expect(loadSettings(storage)).toEqual(defaultSettings());
    for (const junk of [null, 3, 'x', [], { video: 7, audio: null }])
      expect(sanitizeSettings(junk)).toEqual(defaultSettings());
  });

  it('se guardan y se recuperan', () => {
    const storage = memory();
    const s = defaultSettings();
    s.video.internalHeight = 360;
    s.video.jitter = false;
    s.audio.master = 0.3;
    s.controls.invertY = true;
    s.controls.bindings = rebind(s.controls.bindings, 'run', 'Space');
    s.access.headBob = false;
    writeSettings(s, storage);
    expect(loadSettings(storage)).toEqual(s);
  });

  it('lo que está fuera de rango se recorta o vuelve a su valor', () => {
    const s = sanitizeSettings({
      video: { internalHeight: 1234, jitter: 'no' },
      audio: { master: 9, hum: -1, distantTrain: NaN },
      controls: { mouseSensitivity: 100, bindings: { run: [], interact: ['Escape'], back: 'x' } },
      access: { minBrightness: 5 },
    });
    expect(s.video.internalHeight).toBe(480);
    expect(s.video.jitter).toBe(true);
    expect(s.audio).toEqual({ master: 1, hum: 0, distantTrain: 1 });
    expect(s.controls.mouseSensitivity).toBe(RANGES.mouseSensitivity.max);
    expect(s.controls.bindings).toEqual(copyBindings(defaultBindings));
    expect(s.access.minBrightness).toBe(RANGES.minBrightness.max);
  });

  it('los pasos no arrastran decimales ni se salen del rango', () => {
    let v = 0;
    for (let i = 0; i < 7; i++) v = stepValue(v, 1, RANGES.volume);
    expect(v).toBe(0.7);
    for (let i = 0; i < 20; i++) v = stepValue(v, 1, RANGES.volume);
    expect(v).toBe(1);
    expect(stepValue(0, -1, RANGES.volume)).toBe(0);
  });
});

describe('¿hay partida que perder?', () => {
  it('una recién creada no, aunque ya haya descubierto la estación de salida', () => {
    const save = newSave(1);
    expect(hasProgress(save)).toBe(false);
    save.discoveredStations.push('s1_0');
    expect(hasProgress(save)).toBe(false);
  });

  it('sí en cuanto hay una run, una llave, una nota o algo de mapa', () => {
    const changes: ((s: ReturnType<typeof newSave>) => void)[] = [
      (s) => (s.runNumber = 1),
      (s) => s.persistentUnlocks.push('key:card_blue'),
      (s) => s.journal.push({ id: 'lore:x', kind: 'note', text: 't', runDiscovered: 1 }),
      (s) => s.travelledLinks.push('down:s1_1>s2_0'),
      (s) => s.discoveredStations.push('s1_0', 's1_1'),
    ];
    for (const change of changes) {
      const save = newSave(1);
      change(save);
      expect(hasProgress(save)).toBe(true);
    }
  });
});
