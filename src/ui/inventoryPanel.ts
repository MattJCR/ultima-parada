import type { ItemId } from '../gen/types';

import { keyLabel } from '../core/bindings';
import { t } from '../i18n';

/**
 * Pantalla de inventario (GDD: tecla Tab / Y; no pausa el reloj): las 6 casillas, el llavero
 * aparte y el estado de la linterna. Se navega con A/D y con E se usa lo seleccionado. Solo DOM;
 * los iconos son píxeles a 10×10 ampliados sin suavizar.
 */

export interface InventorySnapshot {
  slots: readonly ItemId[];
  capacity: number;
  /** Nombres de las tarjetas y pases del llavero. */
  keys: readonly string[];
  /** Carga de la linterna, 0..1. */
  flashlight: number;
}

export interface ItemInfo {
  label: string;
  description: string;
  /** Si se puede usar desde esta pantalla. */
  usable: boolean;
}

const CSS = /* css */ `
  #inventory {
    position: fixed; inset: 0; display: none; align-items: center; justify-content: center;
    background: rgba(0,0,0,0.55); pointer-events: none;
    font: calc(var(--px) * 10) / 1.2 Metro, monospace;
  }
  #inventory.on { display: flex; }
  #inventory .box {
    width: min(calc(var(--px) * 240), 92vw); max-height: 94vh; overflow: hidden;
    padding: calc(6 * var(--px)) calc(8 * var(--px)); background: #14120d; border: 2px solid #5a5238;
    color: #cfc6a2; box-shadow: 0 0 0 2px #000, 0 0 40px #000;
  }
  #inventory h2 { margin: 0 0 calc(4 * var(--px)); font: inherit; color: #e8dfae; }
  #inventory .slots { display: grid; grid-template-columns: repeat(3, 1fr); gap: calc(3 * var(--px)); }
  #inventory .slot {
    height: calc(34 * var(--px)); display: flex; flex-direction: column; align-items: center;
    justify-content: center; gap: calc(2 * var(--px)); border: 2px solid #3a3524; background: #0d0c08;
    text-align: center;
  }
  #inventory .slot.sel { border-color: #e8dfae; background: #1d1a10; }
  #inventory .slot.empty { color: #4a4530; }
  #inventory canvas { width: calc(10 * var(--px)); height: calc(10 * var(--px)); image-rendering: pixelated; }
  #inventory .desc { min-height: calc(24 * var(--px)); margin: calc(4 * var(--px)) 0 0; }
  #inventory .row { margin-top: calc(3 * var(--px)); }
  #inventory .row b { font-weight: normal; color: #e8dfae; }
  #inventory .foot { margin-top: calc(4 * var(--px)); color: #7d7656; }
`;

/** Sprites de 10×10: `#` pinta con el color del objeto, `+` con el claro. */
const SPRITES: Record<string, { rows: string[]; color: string; light: string }> = {
  battery: {
    color: '#9a9a8a',
    light: '#e0d27a',
    rows: [
      '...####...',
      '...####...',
      '.########.',
      '.#++++++#.',
      '.#++++++#.',
      '.#++##++#.',
      '.#++++++#.',
      '.#++++++#.',
      '.########.',
      '..........',
    ],
  },
  flare: {
    color: '#a8281a',
    light: '#ffb060',
    rows: [
      '.......++.',
      '......+++.',
      '......##+.',
      '.....##...',
      '....##....',
      '...##.....',
      '..##......',
      '.##.......',
      '##........',
      '..........',
    ],
  },
  fuse: {
    color: '#b87a4a',
    light: '#e8dfae',
    rows: [
      '..........',
      '.##....##.',
      '.##....##.',
      '..######..',
      '..#++++#..',
      '..#++++#..',
      '..#++++#..',
      '..######..',
      '..........',
      '..........',
    ],
  },
  crank: {
    color: '#7a7a82',
    light: '#c8a46a',
    rows: [
      '..........',
      '.++.......',
      '.++.......',
      '..#.......',
      '..######..',
      '.......#..',
      '.......#..',
      '......###.',
      '......#.#.',
      '..........',
    ],
  },
  unknown: {
    color: '#8a8a7a',
    light: '#cfc6a2',
    rows: [
      '..........',
      '...####...',
      '..##++##..',
      '.##....##.',
      '......##..',
      '.....##...',
      '.....##...',
      '..........',
      '.....##...',
      '..........',
    ],
  },
};

function icon(item: ItemId): HTMLCanvasElement {
  const sprite = SPRITES[item] ?? (SPRITES.unknown as (typeof SPRITES)[string]);
  const c = Object.assign(document.createElement('canvas'), { width: 10, height: 10 });
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  sprite.rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.') continue;
      ctx.fillStyle = ch === '+' ? sprite.light : sprite.color;
      ctx.fillRect(x, y, 1, 1);
    }
  });
  return c;
}

export class InventoryPanel {
  private readonly root = document.createElement('div');
  private readonly box = document.createElement('div');
  private open = false;
  private index = 0;
  private signature = '';

  constructor(private readonly info: (item: ItemId) => ItemInfo) {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.append(style);
    this.root.id = 'inventory';
    this.box.className = 'box';
    this.root.append(this.box);
    document.body.append(this.root);
  }

  get isOpen(): boolean {
    return this.open;
  }

  toggle(snapshot: InventorySnapshot): void {
    if (this.open) return this.close();
    this.open = true;
    this.index = 0;
    this.signature = '';
    this.root.classList.add('on');
    this.update(snapshot);
  }

  close(): void {
    this.open = false;
    this.root.classList.remove('on');
  }

  /** Mueve la selección `delta` casillas (cíclico). */
  move(delta: number, capacity: number): void {
    if (!this.open) return;
    this.index = (this.index + delta + capacity) % capacity;
    this.signature = '';
  }

  /** Casilla seleccionada. */
  get selected(): number {
    return this.index;
  }

  /** Redibuja si algo ha cambiado (la linterna se gasta con el reloj en marcha). */
  update(s: InventorySnapshot): void {
    if (!this.open) return;
    const pct = Math.round(s.flashlight * 100);
    const sig = `${this.index}|${s.slots.join(',')}|${s.keys.join(',')}|${pct}`;
    if (sig === this.signature) return;
    this.signature = sig;

    const h = Object.assign(document.createElement('h2'), { textContent: t('inventory.title') });
    const grid = document.createElement('div');
    grid.className = 'slots';
    for (let i = 0; i < s.capacity; i++) {
      const item = s.slots[i];
      const slot = document.createElement('div');
      slot.className = `slot${i === this.index ? ' sel' : ''}${item ? '' : ' empty'}`;
      if (item) {
        slot.append(
          icon(item),
          Object.assign(document.createElement('span'), {
            textContent: this.info(item).label,
          }),
        );
      } else {
        slot.textContent = '—';
      }
      grid.append(slot);
    }

    const picked = s.slots[this.index];
    const info = picked ? this.info(picked) : null;
    const desc = Object.assign(document.createElement('p'), {
      className: 'desc',
      textContent: info?.description ?? '',
    });
    const keys = Object.assign(document.createElement('div'), { className: 'row' });
    keys.append(
      Object.assign(document.createElement('b'), { textContent: t('inventory.keyring') }),
      ': ',
    );
    keys.append(s.keys.length ? s.keys.join(', ') : '—');
    const light = Object.assign(document.createElement('div'), { className: 'row' });
    light.append(
      Object.assign(document.createElement('b'), { textContent: t('inventory.flashlight') }),
      ': ',
    );
    light.append(`${pct} %`);
    const foot = Object.assign(document.createElement('div'), {
      className: 'foot',
      textContent: [
        t('inventory.pick', { keys: `[${keyLabel('left')}]/[${keyLabel('right')}]` }),
        ...(info?.usable ? [t('inventory.use', { key: `[${keyLabel('interact')}]` })] : []),
        t('inventory.battery', { key: `[${keyLabel('battery')}]` }),
        t('inventory.close', { key: `[${keyLabel('inventory')}]` }),
      ].join('  ·  '),
    });
    this.box.replaceChildren(h, grid, desc, keys, light, foot);
  }
}
