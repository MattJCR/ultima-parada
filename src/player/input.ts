import { activeBindings, type Action } from '../core/bindings';

/** Botones del mando estándar (Gamepad API). */
const padButtons: Partial<Record<Action, number>> = {
  run: 10, // L3
  crouch: 1, // B / Círculo
  interact: 0, // A / Cruz
  flashlight: 5, // RB / R1
  inventory: 3, // Y / Triángulo
  battery: 2, // X / Cuadrado
  flare: 4, // LB / L1
  journal: 8, // Select / View
  watch: 11, // R3
  forward: 12, // cruceta
  back: 13,
  left: 14,
  right: 15,
};

const DEADZONE = 0.18;
/** Start / Options: la pausa del mando (en teclado es Esc, que suelta el ratón). */
const PAUSE_BUTTON = 9;
/** Sensibilidad del ratón al 100 % (rad/px). */
export const MOUSE_SENSITIVITY = 0.0022;
/**
 * Lo más que cuenta un solo evento de ratón (px). Chrome a veces suelta un salto enorme al capturar
 * el puntero (o al volver a la pestaña), y la cámara daría media vuelta de golpe.
 */
const MAX_MOVE = 300;
const limit = (v: number): number => Math.max(-MAX_MOVE, Math.min(MAX_MOVE, v));

export class Input {
  private readonly down = new Set<string>();
  private readonly pressedThisFrame = new Set<Action>();
  private lookDX = 0;
  private lookDY = 0;
  private pointerDX = 0;
  private pointerDY = 0;
  private prevPad = new Set<Action>();
  private prevPause = false;
  private pausePulse = false;
  /** Sensibilidad del ratón (rad/px) y del stick (rad/s). */
  mouseSensitivity = MOUSE_SENSITIVITY;
  padLookSpeed = 2.6;
  invertY = false;

  constructor(
    private readonly element: HTMLElement,
    private readonly bindings: Record<Action, string[]> = activeBindings,
  ) {
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.down.add(e.code);
      for (const a of Object.keys(this.bindings) as Action[]) {
        if (this.bindings[a].includes(e.code)) this.pressedThisFrame.add(a);
      }
      // Jugando, Ctrl es «agacharse»: con D, S, F o E no puede abrir marcadores, guardar ni buscar
      if (e.code === 'Tab' || e.code === 'F1' || (this.locked && (e.ctrlKey || e.metaKey)))
        e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => this.down.clear());
    window.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      const dx = limit(e.movementX);
      const dy = limit(e.movementY);
      this.lookDX += dx;
      this.lookDY += dy;
      this.pointerDX += dx;
      this.pointerDY += dy;
    });
    window.addEventListener('mousedown', (e) => {
      if (this.locked && e.button === 0) this.pressedThisFrame.add('interact');
    });
    element.addEventListener('click', () => {
      if (!this.locked) this.lock();
    });
  }

  get locked(): boolean {
    return document.pointerLockElement === this.element;
  }

  /** Pide capturar el ratón. El navegador puede negarse (recién soltado con Esc): no es un error. */
  lock(): void {
    const request = this.element.requestPointerLock() as unknown as Promise<void> | undefined;
    request?.catch(() => {});
  }

  private pad(): Gamepad | null {
    for (const p of navigator.getGamepads?.() ?? []) if (p?.connected) return p;
    return null;
  }

  isDown(action: Action): boolean {
    if (this.bindings[action].some((c) => this.down.has(c))) return true;
    const p = this.pad();
    const b = padButtons[action];
    return !!(p && b !== undefined && p.buttons[b]?.pressed);
  }

  /** `true` una vez por pulsación. Consumir llamando a `endFrame()` al final de cada frame. */
  wasPressed(action: Action): boolean {
    return this.pressedThisFrame.has(action);
  }

  /** `true` una vez al pulsar Start en el mando. */
  get padPause(): boolean {
    return this.pausePulse;
  }

  /** Eje de movimiento (x = derecha, y = adelante), normalizado a longitud ≤ 1. */
  moveAxis(): { x: number; y: number } {
    let x = (this.isDown('right') ? 1 : 0) - (this.isDown('left') ? 1 : 0);
    let y = (this.isDown('forward') ? 1 : 0) - (this.isDown('back') ? 1 : 0);
    const p = this.pad();
    if (p) {
      const px = p.axes[0] ?? 0;
      const py = -(p.axes[1] ?? 0);
      if (Math.hypot(px, py) > DEADZONE) {
        x += px;
        y += py;
      }
    }
    const len = Math.hypot(x, y);
    return len > 1 ? { x: x / len, y: y / len } : { x, y };
  }

  /** Giro acumulado desde la última llamada (radianes). */
  consumeLook(dt: number): { yaw: number; pitch: number } {
    let yaw = this.lookDX * this.mouseSensitivity;
    let pitch = this.lookDY * this.mouseSensitivity;
    this.lookDX = this.lookDY = 0;
    const p = this.pad();
    if (p) {
      const rx = p.axes[2] ?? 0;
      const ry = p.axes[3] ?? 0;
      if (Math.hypot(rx, ry) > DEADZONE) {
        yaw += rx * this.padLookSpeed * dt;
        pitch += ry * this.padLookSpeed * dt;
      }
    }
    return { yaw, pitch: this.invertY ? -pitch : pitch };
  }

  /**
   * Movimiento del ratón (px) desde la última llamada, para los punteros dibujados de las
   * pantallas. Además descarta el giro acumulado: con una pantalla abierta no se mira alrededor.
   */
  consumePointer(): { dx: number; dy: number } {
    const moved = { dx: this.pointerDX, dy: this.pointerDY };
    this.pointerDX = this.pointerDY = 0;
    this.lookDX = this.lookDY = 0;
    return moved;
  }

  /** Llamar al final de cada frame: limpia pulsaciones y detecta flancos del mando. */
  endFrame(): void {
    this.pressedThisFrame.clear();
    const p = this.pad();
    const now = new Set<Action>();
    if (p) {
      for (const [a, b] of Object.entries(padButtons) as [Action, number][]) {
        if (p.buttons[b]?.pressed) now.add(a);
      }
    }
    for (const a of now) if (!this.prevPad.has(a)) this.pressedThisFrame.add(a);
    this.prevPad = now;
    const pause = !!p?.buttons[PAUSE_BUTTON]?.pressed;
    this.pausePulse = pause && !this.prevPause;
    this.prevPause = pause;
  }
}
