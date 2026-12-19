import { clamp, easeIn, lerp } from './math';

/**
 * Duración de una run en segundos: 60 minutos, decidido por el diseñador (el GDD decía 20; con las
 * estaciones de tres plantas y la Sombra no daba tiempo a jugar). Los valores de fases y tensión
 * se afinan jugando.
 */
export const RUN_DURATION = 3600;

/**
 * Tensión 0..1 (GDD, "Oscuridad y dificultad").
 * @param elapsed segundos transcurridos en la run
 * @param level nivel de profundidad 1..5 (-1 a -5)
 */
export function computeTension(elapsed: number, level: number): number {
  const t = clamp(elapsed / RUN_DURATION, 0, 1);
  const depth = clamp((level - 1) / 4, 0, 1);
  return clamp(0.7 * easeIn(t) + 0.3 * depth, 0, 1);
}

/** Parámetros de ambiente derivados de la tensión. Valores de partida a iterar. */
export interface AmbientParams {
  /** Multiplicador de luz ambiente (1 = 100 %). */
  light: number;
  /** Distancia de niebla en metros (20 → 4). */
  fogDistance: number;
  /** Probabilidad por segundo de parpadeo de un fluorescente. */
  flickerChance: number;
  /** La linterna puede fallar a partir de tensión 0,6. */
  flashlightUnstable: boolean;
}

export function ambientFromTension(tension: number): AmbientParams {
  return {
    light: lerp(1, 0.05, tension),
    fogDistance: lerp(20, 4, tension),
    flickerChance: lerp(0, 0.6, tension),
    flashlightUnstable: tension >= 0.6,
  };
}

/**
 * Luz y niebla por fase (tabla «Fases de tiempo» del GDD: 100/75/45/20/5 %; 20/15/11/8/4 m). Cada
 * valor se mantiene durante su fase y pasa al siguiente en los dos minutos alrededor del cambio (el
 * último, en el minuto anterior a la fase Fin). La profundidad oscurece además un poco: en el -5,
 * lo que en la fórmula de tensión del GDD pesan sus 0,3.
 */
export const PHASE_AMBIENT = {
  /** `[segundo de run, luz, niebla en m]` */
  keys: [
    [0, 1, 20],
    [240, 1, 20],
    [360, 0.75, 15],
    [1020, 0.75, 15],
    [1140, 0.45, 11],
    [2340, 0.45, 11],
    [2460, 0.2, 8],
    [3360, 0.2, 8],
    [3420, 0.05, 4],
  ] as const,
  /** Multiplicadores en el nivel más profundo. */
  deepest: { light: 0.72, fog: 0.76 },
} as const;

/** El ambiente en el segundo `elapsed` de la run, en el nivel `level` (1..5). */
export function ambientAt(elapsed: number, level: number): AmbientParams {
  const keys = PHASE_AMBIENT.keys;
  const next = keys.findIndex(([at]) => at >= elapsed);
  const [t1, light1, fog1] = keys[next < 0 ? keys.length - 1 : next]!;
  const [t0, light0, fog0] = keys[next <= 0 ? 0 : next - 1]!;
  const k = next <= 0 ? 1 : clamp((elapsed - t0) / (t1 - t0), 0, 1);
  const depth = clamp((level - 1) / 4, 0, 1);
  const { deepest } = PHASE_AMBIENT;
  /** Como `lerp`, pero en los extremos devuelve el valor exacto (sin decimales sueltos). */
  const mix = (a: number, b: number): number => (k >= 1 ? b : a + (b - a) * k);
  return {
    ...ambientFromTension(computeTension(elapsed, level)),
    light: Math.max(0.05, mix(light0, light1) * lerp(1, deepest.light, depth)),
    fogDistance: Math.max(4, mix(fog0, fog1) * lerp(1, deepest.fog, depth)),
  };
}

/**
 * Trenes (GDD, "Fases de tiempo" y "Trenes"). Valores de partida a iterar en pruebas.
 * Los trayectos en vagón NO cuentan para el reloj de la run (el reloj se para).
 */
export const TRAINS = {
  /** Primera llegada a cada andén (s de run). */
  firstArrival: [15, 30] as const,
  /**
   * Segundos entre llegadas a un andén, por fase: Calma, Inquietud, Deterioro, Colapso, Fin. Más largos
   * que en la tabla del GDD: perder un tren tiene que costar (1–3 min). Más largos aún y quien
   * conoce el juego deja de poder terminarlo en una run (`npm run measure:runs`).
   */
  gaps: [
    [65, 85],
    [90, 115],
    [120, 150],
    [60, 180], // irregulares
    [60, 90], // (en la fase Fin solo pasa `lastTrain`)
  ] as const,
  /** Inicio de cada fase (s de run): 0–8, 8–18, 18–40, 40–57, 57–60 min. */
  phaseStarts: [0, 300, 1080, 2400, 3420] as const,
  /**
   * La fase «Fin» trae un solo tren por andén, el último (GDD): cuántos segundos después de empezar la
   * fase llega (mín, máx) y lo que deja como poco desde que se va el anterior.
   */
  lastTrain: { after: [10, 40] as const, margin: 8 },
  /** El tren entra, espera con las puertas abiertas y sale (s). Suma < al hueco mínimo entre trenes. */
  arriveSeconds: 8,
  dwellSeconds: 18,
  departSeconds: 11,
  /** Cada tramo en vagón, de una parada a la siguiente (s). */
  tripSeconds: [20, 60] as const,
  /** Atajos entre niveles: qué llegadas al andén de origen son directas (índice `first`, luego cada `every`). */
  express: { first: 0, every: 2 },
  /**
   * Con las agujas accionadas (palanca maestra del nivel), qué parte de los trenes que acaban en un
   * intercambiador siguen un tramo más por otra línea.
   */
  detour: 0.5,
  /** El vagón frena y espera con las puertas abiertas en cada parada (s). */
  brakeSeconds: 3,
  carDwellSeconds: 15,
  /** Probabilidad de que el panel de destino mienta o esté roto, por fase. */
  sign: [
    { fake: 0.05, broken: 0.05 },
    { fake: 0.1, broken: 0.1 },
    { fake: 0.2, broken: 0.15 },
    { fake: 0.35, broken: 0.2 },
    { fake: 0.4, broken: 0.2 },
  ] as const,
  /** Coches de cada tren (mín, máx): el primero para en el andén y el resto queda en el túnel. */
  cars: [3, 6] as const,
  /** Vagón más largo de lo normal y con luz roja (anomalías de vagón). */
  longCarChance: 0.12,
  redLightChance: [0.03, 0.06, 0.1, 0.18, 0.25] as const,
};

/** Fase de la run 0..4 (Calma, Inquietud, Deterioro, Colapso, Fin) según el reloj. */
export function runPhase(elapsed: number): number {
  let phase = 0;
  TRAINS.phaseStarts.forEach((start, i) => {
    if (elapsed >= start) phase = i;
  });
  return phase;
}

/** Hasta dónde se oye cada cosa que hace el jugador (m) y cada cuántos metros suena un paso. */
export const NOISE = {
  radius: { walk: 6, run: 16, door: 12 },
  stride: 0.9,
} as const;

/**
 * Anomalías de mundo por estación (puerta que antes no estaba, frase en la pared, zona sin luz,
 * pasillo que se repite). Se sortean al entrar en la estación con la fase de ese momento y no
 * cambian delante del jugador: lo que aparece tarde lo hace cuando ya está lejos. Valores de partida.
 */
export const WORLD_ANOMALIES = {
  /** Cuántas anomalías por estación: pesos para 0, 1, 2 y 3, por fase. */
  count: [
    [1, 0, 0, 0],
    [0.55, 0.35, 0.1, 0],
    [0.25, 0.4, 0.25, 0.1],
    [0.1, 0.3, 0.4, 0.2],
    [0.05, 0.2, 0.4, 0.35],
  ] as const,
  /** Pesos por tipo: puerta, frase, apagón, bucle de pasillo. */
  kinds: [
    [0, 0, 0, 0],
    [3, 2, 0, 0],
    [3, 3, 2, 2],
    [2, 3, 3, 3],
    [2, 4, 3, 3],
  ] as const,
  /** Cuántas puertas y pintadas no están al principio («antes no estaba»). */
  lateChance: { door: 0.6, writing: 0.4 },
  /** Cuántas veces te devuelve un pasillo que se repite antes de dejarte pasar. */
  loopMax: 3,
} as const;

/**
 * Señalética y anomalías de cartel (GDD: «Señalética como herramienta», «Anomalías»). Valores de
 * partida a iterar en pruebas. Todas las tablas van por fase (Calma, Inquietud, Deterioro, Colapso, Fin).
 */
export const SIGNAGE = {
  /** Probabilidad de que un cartel esté desgastado (le faltan letras). Solo sube: no se «arregla». */
  wearChance: [0, 0.08, 0.25, 0.45, 0.6] as const,
  /** Fracción de letras que le faltan a un cartel desgastado. */
  wearLetters: [0, 0.12, 0.2, 0.3, 0.4] as const,
  /** Probabilidad de que las flechas de un cartel apunten al revés. */
  arrowFlipChance: [0, 0, 0.08, 0.2, 0.3] as const,
  /** Anomalías por estación: pesos para 0, 1, 2 y 3. */
  anomalyCount: [
    [1, 0, 0, 0],
    [0.7, 0.3, 0, 0],
    [0.4, 0.4, 0.2, 0],
    [0.2, 0.3, 0.35, 0.15],
    [0.1, 0.2, 0.4, 0.3],
  ] as const,
  /** Pesos de cada tipo de anomalía de cartel: letras, flecha, nombre, nivel, mensaje. */
  anomalyKinds: [
    [0, 0, 0, 0, 0],
    [3, 1, 0, 0, 0],
    [3, 2, 2, 0, 0],
    [2, 2, 3, 2, 1],
    [1, 2, 3, 2, 3],
  ] as const,
};

/**
 * Sucesos dentro del tren, por fase de la run: probabilidad, en cada tramo, de cada cosa que puede
 * pasar. La figura solo puede salir si el convoy lleva más de un coche.
 */
export const CAR_EVENTS = {
  next: [0.8, 0.8, 0.75, 0.7, 0.6],
  service: [0.5, 0.4, 0.3, 0.2, 0.1],
  strange: [0.1, 0.25, 0.45, 0.6, 0.7],
  flicker: [0.15, 0.3, 0.45, 0.55, 0.65],
  knock: [0.08, 0.2, 0.3, 0.4, 0.45],
  /** Un rastro de alguien que no está (móvil, maleta, huella, respiración). */
  passenger: [0.08, 0.2, 0.3, 0.4, 0.5],
} as const;

/**
 * Megafonía de las estaciones (GDD: «anuncios con voz distorsionada que dan pistas o mienten» y
 * «cada vez más directamente al jugador»). Valores de partida a iterar. Por fase (Calma … Fin).
 */
export const ANNOUNCE = {
  /**
   * Segundos entre anuncios (mín, máx). `null` = sin megafonía. La Calma tiene pocos y corrientes
   * (el primero a los 40–70 s de empezar a jugar): si no, los 5 primeros minutos pasaban sin
   * oírse nada y parecía que la megafonía no existía.
   */
  every: [
    [40, 70],
    [90, 150],
    [60, 110],
    [40, 80],
    [30, 60],
  ] as readonly (readonly [number, number] | null)[],
  /**
   * Pesos por tipo: aviso de servicio, próximo tren, aviso al personal (pista), raro, al jugador.
   * Los raros suenan ya (poco) en la Calma: con las fases de una run de 60 min, si no, no se oía
   * nada extraño hasta el minuto 18.
   */
  kinds: [
    [5, 4, 0, 0.5, 0],
    [4, 3, 1, 1.5, 0],
    [2, 3, 2, 3, 1],
    [1, 2, 2, 3, 3],
    [0, 1, 1, 3, 5],
  ] as const,
  /** Probabilidad de que un anuncio de tren o de pista mienta. */
  lie: [0, 0.05, 0.15, 0.4, 0.6] as const,
  /** Fracción de letras del subtítulo que se pierde (la voz se corta). */
  garble: [0, 0.04, 0.1, 0.18, 0.28] as const,
};

/**
 * Electricidad (ver `gen/power.ts`). `darkChance`: probabilidad, por nivel (-1 a -5), de que una
 * estación que puede quedarse sin corriente empiece la run con el motor parado; `lit`: la fracción
 * de tubos que siguen encendidos mientras tanto. Valores de partida.
 */
export const POWER = {
  /** Probabilidad de que una estación tenga el motor parado, del nivel -1 al -5. */
  darkChance: [0.15, 0.3, 0.45, 0.6, 0.75],
  /** Sin corriente: fracción de tubos que aguanta encendida y cuánto queda de la luz ambiente. */
  lit: 0.12,
  ambient: 0.45,
} as const;

/**
 * Megafonía que llama al jugador por su nombre para que acuda a una sala. `every`: segundos entre
 * llamadas (mín, máx); `early`: cuándo cae la primera, en la estación del despertar, antes de que
 * pueda saber cómo se llama; `answer`: cuánto hay para acudir; `chase`: cuánto le persigue la
 * Sombra si acude, y a qué velocidad (andando se va a 2,2 m/s y corriendo a 4).
 */
export const SUMMONS = {
  /** Segundos hasta la primera llamada y entre las siguientes. */
  early: [50, 110] as const,
  every: [240, 420] as const,
  /** Cuánto se tiene para acudir. */
  answer: 100,
  /** Lo que dura la persecución (s), a qué paso va ella (más que andando, menos que corriendo). */
  chase: 22,
  speed: 2.6,
  /** Con esto de por medio (m), la has dejado atrás. */
  escape: 26,
} as const;

/**
 * Bengalas (GDD: alumbran una zona 60 segundos). `sputter`: el tramo final en el que se ahogan;
 * `max`: cuántas pueden arder a la vez.
 */
export const FLARE = { seconds: 60, sputter: 10, max: 2 } as const;

/**
 * Fallos de la linterna. Por tensión (GDD: desde 0,6) y, además, por fase: en «Colapso» y «Fin» falla
 * también en los niveles altos, donde la tensión no llega. Valores de partida.
 */
export const FLASHLIGHT = {
  unstableTension: 0.6,
  /** Tirones breves por segundo, como poco, en cada fase. */
  stutter: [0, 0, 0, 0.18, 0.3] as const,
  /** Cortes largos por segundo en cada fase, y cuánto duran (s). */
  dropout: [0, 0, 0, 1 / 50, 1 / 35] as const,
  dropoutSeconds: [0.8, 1.8] as const,
};

/**
 * Puertas que se cierran solas (ver `systems/doorDrift.ts`). `wait`: cuánto aguanta abierta sin que
 * la mires antes de cerrarse (s, mín y máx), por fase; `null` = no pasa. Valores de partida.
 */
export const DOOR_DRIFT = {
  wait: [null, null, [20, 45], [12, 28], [6, 16]] as readonly (readonly [number, number] | null)[],
  /** Distancia a la que puede pasar (m): ni encima de ti ni donde no se oiga. */
  near: 2.5,
  far: 14,
  /** Coseno del ángulo desde la mirada a partir del cual se considera a la vista. */
  seenDot: 0.45,
  /** Segundos mínimos entre un portazo y el siguiente. */
  rest: 10,
} as const;

/**
 * La Sombra (ver `systems/shadow.ts`): aparece a partir de Deterioro, antes en los niveles
 * profundos (GDD, "Enemigos"). Valores de partida a iterar jugando.
 */
export const SHADOW = {
  /** Fase desde la que puede aparecer (2 = Deterioro, minuto 18). */
  minPhase: 2,
  /** En estos niveles o más abajo, desde `deepMinPhase` (1 = Inquietud, minuto 8). */
  deepLevel: 3,
  deepMinPhase: 1,
  /** Segundos sin aparecer (mín, máx); con la tensión al máximo, la mitad. */
  rest: [30, 60] as const,
  /** Lo mínimo que tarda al entrar en una estación. */
  arrivalGrace: 12,
  /**
   * Esperar el tren la atrae: tras `waitDelay` s seguidos en un andén sin tren al que subir, el
   * tiempo que falta para que aparezca corre `waitRate` veces más deprisa.
   */
  waitDelay: 6,
  waitRate: 2.5,
  /** Segundos sin mirarla hasta que se acerca; con la tensión al máximo, un 40 % menos. */
  step: [3.5, 6] as const,
  /** Cuánto aguanta una aparición sin ser mirada antes de irse sola (s). */
  life: [18, 30] as const,
  /** Segundos mirándola de frente hasta caer: pegada a ti y en lo más lejano. */
  stareNear: 3,
  stareFar: 9,
  /** Cuánto se recupera por segundo sin mirarla (1 = todo). */
  recover: 0.18,
  /** A menos de esta distancia (m) durante `grabSeconds`, te coge. */
  grabDistance: 1.8,
  grabSeconds: 4.5,
  /** Más lejos que esto (m), la pierdes. */
  loseDistance: 24,
  /**
   * El presagio: algo suena donde va a salir y la linterna titubea, `seconds` s antes. Solo avisa
   * de que llega: estando ya aquí y sin mirarla sigue sin notarse. Con `enabled: false`, sin aviso.
   */
  omen: { enabled: true, seconds: [6, 9] as const },
  /** Lo que adelanta su llegada cada ruido (s): una zancada corriendo, un portazo. */
  noise: { walk: 0, run: 0.9, door: 1.5 },
  /** Con algo sonando cerca (un programa largo), el tiempo para que salga corre así de deprisa. */
  noisyRate: 1.35,
} as const;

/**
 * Escondites (`world/hideSpots.ts`): taquillas, aseos y camas. Con la linterna apagada y si no te
 * ha visto meterte, se acaba yendo; la primera vez que estaba cerca, antes se asoma.
 */
export const HIDE = {
  /** Si está más cerca que esto (m) cuando te metes, te ha visto: no sirve. */
  sawYou: 3.5,
  /** A menos de esto (m) al esconderte, viene hasta la puerta antes de irse… */
  visitWithin: 12,
  /** …tras `visit` s. A los `lose` s se ha ido. */
  visit: 1.8,
  lose: 6,
  /** Al salir del escondite, lo mínimo que tarda en volver (s). */
  calm: 10,
} as const;

/**
 * Teles abandonadas (`systems/tvs.ts`). Casi todo es estática; cada `every` segundos (mín, máx) se
 * cuela una imagen durante `hold` segundos. Más a menudo y más rato cuanto más abajo. Del nivel
 * `alwaysOn` hacia abajo se encienden aunque la estación no tenga corriente.
 */
export const TVS = {
  every: {
    1: [14, 30],
    2: [11, 24],
    3: [8, 18],
    4: [6, 13],
    5: [3, 9],
  } as Record<number, [number, number]>,
  hold: {
    1: [0.1, 0.35],
    2: [0.15, 0.5],
    3: [0.25, 1],
    4: [0.4, 1.6],
    5: [0.5, 2.6],
  } as Record<number, [number, number]>,
  /** Probabilidad de que, en vez de una imagen, salga un mensaje (desde el nivel -2). */
  text: 0.22,
  alwaysOn: 4,
  /** Desde qué nivel, al acercarse a mirar un montón, todas enseñan lo mismo a la vez. */
  chorusLevel: 3,
  chorusDistance: 5,
  chorusHold: 1.7,
  /** Apagada a mano, tarda esto en volver a encenderse sola (cuando no se la mira). */
  offFor: [4, 9] as [number, number],
} as const;

/**
 * Radios abandonadas (`systems/radios.ts`). Hablan cuando el jugador está a menos de `hearing` m:
 * la primera emisión a los `first` s y luego cada `every`. Apagadas a mano, desde `restartLevel`
 * vuelven solas pasado `offFor`, cuando el jugador se ha alejado `restartAway` m.
 */
export const RADIOS = {
  hearing: 9,
  first: [2, 5] as [number, number],
  every: [16, 34] as [number, number],
  offFor: [8, 18] as [number, number],
  restartLevel: 3,
  restartAway: 4,
} as const;

/**
 * Programas largos (`gen/programmes.ts`): a qué distancia del aparato (m) se empiezan a oír y hasta
 * dónde se siguen oyendo. Entre una cosa y otra, para que un paso atrás no los corte.
 */
export const PROGRAMME = { start: 9, keep: 13 } as const;

/**
 * Cómo se mueve cada tramo de viaje en vagón. La brusquedad va de 0 a 1, y 1 (el techo) es el
 * movimiento que tenían todos antes: nada puede moverse más que eso.
 */
export const RIDE = {
  /** Trayectos suaves, corrientes y bruscos: cuántos hay de cada uno y entre qué brusquedades. */
  kinds: [
    { weight: 4, roughness: [0.15, 0.3] as const },
    { weight: 3.5, roughness: [0.45, 0.65] as const },
    { weight: 2.5, roughness: [0.85, 1] as const },
  ],
  /** Vaivén de la cámara a brusquedad 1: giro (rad) y bote (m). */
  sway: { roll: 0.018, bob: 0.012 },
  /** Segundos en coger velocidad y en frenar, del tramo más suave al más brusco. */
  speedUp: [4.5, 2.5] as const,
  brake: [5.5, 3] as const,
  /** Grados que se abre el campo de visión a toda marcha (sensación de velocidad). */
  speedFov: 6,
};
