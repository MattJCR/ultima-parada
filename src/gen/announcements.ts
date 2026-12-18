import { BROADCASTS, broadcastLines } from './radio';
import { Random } from '../core/prng';
import { ANNOUNCE } from '../core/tension';
import NAMES from './names.json';
import READINGS from './nameReadings.json';
import TEXTS from './announcementTexts.json';
import { BENCH_LORE, LORE, TRAIN_LORE } from './lore';
import { playerName, withName } from './player';
import { STYLE_IDS, type StyleId } from './styles';
import type { Network, Station, StationId } from './types';

/**
 * Megafonía de las estaciones (GDD: «anuncios con voz distorsionada que dan pistas o mienten»).
 * Cada estilo de estación habla en su idioma (inglés americano o británico, japonés, ruso o
 * español), en su escritura, con sus propias frases; el subtítulo trae la traducción. Desde el
 * Deterioro la megafonía empieza a hablarle al jugador, en español, sea cual sea la estación.
 * Funciones puras: qué se dice sale de la semilla de la run y del estado; cómo suena lo decide
 * `audio/pa.ts`.
 */

export type Lang = 'en' | 'en-gb' | 'es' | 'ja' | 'ru';
export const LANGS: readonly Lang[] = ['en', 'en-gb', 'es', 'ja', 'ru'];
export type AnnounceKind = 'service' | 'train' | 'hint' | 'strange' | 'address';
export const ANNOUNCE_KINDS: readonly AnnounceKind[] = [
  'service',
  'train',
  'hint',
  'strange',
  'address',
];

interface Phrase {
  local: string;
  es: string;
}
/** Efecto de voz de algunos anuncios raros. */
export type VoiceFx = 'slow' | 'echo' | 'stutter';
interface StrangePhrase extends Phrase {
  /** Fase desde la que puede sonar. */
  from: number;
  fx?: VoiceFx;
  /** La dice la segunda voz del idioma. */
  alt?: boolean;
}
interface StyleTexts {
  lang: Lang;
  service: Phrase[];
  strange: StrangePhrase[];
  train: { pre: Phrase; post: Phrase }[];
  hint: Phrase[];
}
const STYLE_TEXTS = TEXTS.styles as unknown as Record<StyleId, StyleTexts>;
const ADDRESS = TEXTS.address as { from: number; local: string }[];
/** Algo que la megafonía sabe del jugador (lo que lleva, lo que ha hecho). */
export type PlayerFact =
  | 'battery'
  | 'flare'
  | 'fuse'
  | 'card_blue'
  | 'lever_l2'
  | 'pass_l4'
  | 'card_red'
  | 'dim'
  | 'drink'
  | 'veteran';
export const PERSONAL = TEXTS.personal as { from: number; when: PlayerFact; local: string }[];
const READ_NOTE: string = TEXTS.readNote;
const NOTE_TITLES = new Set([...LORE, ...TRAIN_LORE, ...BENCH_LORE].map((l) => l.title));
/** De los anuncios al jugador, cuántos hablan de algo suyo cuando hay de qué. */
const PERSONAL_CHANCE = 0.6;

/** Lo que se dice dentro del tren, por idioma. */
interface CarTexts {
  next: Phrase;
  service: Phrase[];
  strange: StrangePhrase[];
}
const CAR_TEXTS = TEXTS.car as unknown as Record<Lang, CarTexts>;
/** La llamada por el nombre, por idioma: a quién se llama y a qué sala debe ir. */
const SUMMONS = TEXTS.summons as Record<Lang, { call: string; rooms: Record<string, string> }>;

/** Los tipos de sala a los que la megafonía puede mandar al jugador. */
export const SUMMONS_ROOMS: readonly string[] = Object.keys(SUMMONS.es.rooms);
const SPOKEN = READINGS as unknown as Partial<Record<Lang, Record<string, string>>>;

/** Cómo dice un nombre de estación la voz de cada idioma (en ruso y japonés, en su escritura). */
export const spokenName = (lang: Lang, name: string): string => SPOKEN[lang]?.[name] ?? name;

export const langOf = (style: StyleId): Lang => STYLE_TEXTS[style].lang;

/** Un trozo hablado: se busca su clip por idioma y texto. */
export interface Part {
  lang: Lang;
  text: string;
}

/** `summons`: la llamada por tu nombre; no se sortea con las demás (ver `composeSummons`). */
export interface Announcement {
  kind: AnnounceKind | 'summons';
  style: StyleId;
  /** Idioma de la voz (el de la estación; en español si habla al jugador). */
  lang: Lang;
  /** Lo que se oye, en orden. */
  parts: Part[];
  /** La frase sorteada sin desgastar: para no repetirla enseguida. */
  key: string;
  fx?: VoiceFx;
  /** Subtítulo en el idioma de la estación y su traducción (vacía si ya es español). */
  local: string;
  es: string;
  /** El anuncio miente (destino o llave falsos). */
  lie: boolean;
}

export interface AnnounceContext {
  net: Network;
  station: Station;
  phase: number;
  /** Próximo tren que llega a algún andén de la estación, si lo hay. */
  nextTrain: { line: string; destination: StationId } | null;
  /** Nombre de cada llave de progresión (para las pistas). */
  keyLabels: Readonly<Record<string, string>>;
  /** Frases dichas hace poco (`Announcement.key`): se evitan mientras queden otras. */
  recent?: readonly string[];
  /** Lo que se sabe del jugador, para los anuncios que hablan de él. */
  player?: {
    facts: readonly PlayerFact[];
    /** Título de la última nota que ha leído, si alguna. */
    lastNote: string | null;
  };
}

/** Pierde letras (las cambia por «·») en una fracción fija del texto: la megafonía se corta. */
function garble(text: string, rng: Random, fraction: number): string {
  if (fraction <= 0) return text;
  return [...text].map((c) => (/\p{L}/u.test(c) && rng.float() < fraction ? '·' : c)).join('');
}

const pick = <T>(rng: Random, list: readonly T[]): T => list[rng.int(0, list.length - 1)] as T;

function pickWeighted(rng: Random, weights: readonly number[]): number {
  const total = weights.reduce((a, b) => a + b, 0);
  if (total <= 0) return 0;
  let r = rng.float() * total;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i] as number;
    if (r < 0) return i;
  }
  return weights.length - 1;
}

/**
 * Compone el anuncio de este momento. Si el tipo sorteado no se puede dar (no hay tren a la vista,
 * no hay candado en este nivel) cae a un aviso de servicio.
 */
export function composeAnnouncement(ctx: AnnounceContext, rng: Random): Announcement {
  const { net, station, phase } = ctx;
  const style = station.style;
  const texts = STYLE_TEXTS[style];
  const weights = ANNOUNCE.kinds[phase] ?? ANNOUNCE.kinds[0];
  let kind = ANNOUNCE_KINDS[pickWeighted(rng, weights)] as AnnounceKind;
  const lock = net.locks.find((l) => l.level === station.level);
  if (kind === 'train' && !ctx.nextTrain) kind = 'service';
  if (kind === 'hint' && !lock) kind = 'service';
  const fresh = <T extends { local: string }>(list: readonly T[]): T => {
    const unheard = list.filter((x) => !ctx.recent?.includes(x.local));
    return pick(rng, unheard.length ? unheard : list);
  };
  const lie = ANNOUNCE.lie[phase] ?? 0;
  const noise = ANNOUNCE.garble[phase] ?? 0;
  const name = playerName(net.worldSeed);
  const address = ADDRESS.map((a) => ({ from: a.from, local: withName(a.local, name) }));
  const make = (
    k: AnnounceKind,
    lang: Lang,
    parts: Part[],
    local: string,
    es: string,
    lied = false,
    fx?: VoiceFx,
  ): Announcement => ({
    kind: k,
    style,
    lang,
    parts,
    key: local,
    fx,
    local: garble(local, rng, noise),
    es: garble(es, rng, noise),
    lie: lied,
  });

  if (kind === 'address') {
    const about = PERSONAL.filter(
      (p) =>
        p.from <= phase && ctx.player?.facts.includes(p.when) && !ctx.recent?.includes(p.local),
    );
    const note = ctx.player?.lastNote;
    const title = note && NOTE_TITLES.has(note) ? note : null;
    const spoken = title ? `${READ_NOTE} ${title}.` : null;
    const readIt = spoken !== null && !ctx.recent?.includes(spoken);
    if ((about.length || readIt) && rng.chance(PERSONAL_CHANCE)) {
      // La nota leída cuenta como una opción más entre lo que se sabe del jugador
      const i = rng.int(0, about.length - (readIt ? 0 : 1));
      const personal = about[i];
      if (personal)
        return make('address', 'es', [{ lang: 'es', text: personal.local }], personal.local, '');
      const parts: Part[] = [
        { lang: 'es', text: READ_NOTE },
        { lang: 'es', text: title as string },
      ];
      return make('address', 'es', parts, spoken as string, '');
    }
    const line = fresh(address.filter((a) => a.from <= phase));
    return make('address', 'es', [{ lang: 'es', text: line.local }], line.local, '');
  }
  if (kind === 'train' && ctx.nextTrain) {
    const lied = rng.chance(lie);
    let dest = ctx.nextTrain.destination;
    if (lied) {
      const others = net.stations.filter((s) => s.id !== dest && s.id !== station.id);
      dest = pick(rng, others).id;
    }
    const name = net.stations.find((s) => s.id === dest)?.name ?? '?';
    const said = spokenName(texts.lang, name);
    const { pre, post } = pick(rng, texts.train);
    return make(
      'train',
      texts.lang,
      [
        { lang: texts.lang, text: pre.local },
        { lang: texts.lang, text: said },
        { lang: texts.lang, text: post.local },
      ],
      texts.lang === 'ja'
        ? `${pre.local}${said}${post.local}`
        : `${pre.local} ${said} ${post.local}`,
      texts.lang === 'es' ? '' : `${pre.es} ${name} ${post.es}`,
      lied,
    );
  }
  if (kind === 'hint' && lock) {
    const lied = rng.chance(lie);
    const keys = Object.keys(ctx.keyLabels);
    const key = lied
      ? pick(
          rng,
          keys.filter((k) => k !== lock.key),
        )
      : lock.key;
    const hint = fresh(texts.hint);
    const gloss = hint.es
      .replace('{n}', `-${station.level + 1}`)
      .replace('{key}', ctx.keyLabels[key] ?? key);
    return make(
      'hint',
      texts.lang,
      [{ lang: texts.lang, text: hint.local }],
      hint.local,
      gloss,
      lied,
    );
  }
  if (kind === 'strange') {
    const line = fresh(texts.strange.filter((s) => s.from <= phase));
    const parts = [{ lang: texts.lang, text: line.local }];
    return make(kind, texts.lang, parts, line.local, line.es, false, line.fx);
  }
  const line = fresh(texts.service);
  return make(kind, texts.lang, [{ lang: texts.lang, text: line.local }], line.local, line.es);
}

export type CarAnnounceKind = 'next' | 'service' | 'strange';

/**
 * Aviso de dentro del tren, en el idioma del estilo de la estación donde se subió: la próxima
 * parada (`next`: su nombre), un aviso corriente o uno raro. Dentro no hay pistas ni mentiras.
 */
export function composeCarAnnouncement(
  ctx: { style: StyleId; phase: number; next: string; kind: CarAnnounceKind },
  rng: Random,
): Announcement {
  const lang = STYLE_TEXTS[ctx.style].lang;
  const texts = CAR_TEXTS[lang];
  const noise = ANNOUNCE.garble[ctx.phase] ?? 0;
  const make = (
    kind: AnnounceKind,
    parts: Part[],
    local: string,
    es: string,
    fx?: VoiceFx,
  ): Announcement => ({
    kind,
    style: ctx.style,
    lang,
    parts,
    key: local,
    fx,
    local: garble(local, rng, noise),
    es: lang === 'es' ? '' : garble(es, rng, noise),
    lie: false,
  });
  if (ctx.kind === 'next') {
    const said = spokenName(lang, ctx.next);
    const pre = texts.next.local;
    return make(
      'train',
      [
        { lang, text: pre },
        { lang, text: said },
      ],
      lang === 'ja' ? `${pre}${said}` : `${pre} ${said}`,
      `${texts.next.es} ${ctx.next}`,
    );
  }
  const allowed = texts.strange.filter((s) => s.from <= ctx.phase);
  const line =
    ctx.kind === 'strange' && allowed.length ? pick(rng, allowed) : pick(rng, texts.service);
  const kind = ctx.kind === 'strange' && allowed.length ? 'strange' : 'service';
  const fx = kind === 'strange' && rng.chance(0.5) ? 'slow' : undefined;
  return make(kind, [{ lang, text: line.local }], line.local, line.es, fx);
}

/**
 * La megafonía llama al jugador por su nombre para que acuda a una sala de la estación
 * (`roomType`), en el idioma de la estación y con la traducción debajo.
 */
export function composeSummons(
  ctx: { style: StyleId; phase: number; name: string; roomType: string },
  rng: Random,
): Announcement {
  const lang = STYLE_TEXTS[ctx.style].lang;
  const name = spokenName(lang, ctx.name);
  const call = withName(SUMMONS[lang].call, name);
  const room = SUMMONS[lang].rooms[ctx.roomType] as string;
  const noise = ANNOUNCE.garble[ctx.phase] ?? 0;
  const local = lang === 'ja' ? `${call}${room}` : `${call} ${room}`;
  const es = `${withName(SUMMONS.es.call, ctx.name)} ${SUMMONS.es.rooms[ctx.roomType] as string}`;
  return {
    kind: 'summons',
    style: ctx.style,
    lang,
    parts: [
      { lang, text: call },
      { lang, text: room },
    ],
    key: local,
    local: garble(local, rng, noise),
    es: lang === 'es' ? '' : garble(es, rng, noise),
    lie: false,
  };
}

/** Clave con la que se busca un clip de voz. */
export const clipKey = (lang: Lang, text: string): string => `${lang}|${text}`;

/** Todos los nombres de estación que puede pronunciar la megafonía. */
export function allStationNames(): string[] {
  return [
    ...new Set([...NAMES.anchors, ...NAMES.thematic.flat(), ...Object.values(NAMES.styles).flat()]),
  ];
}

/** Quién dice un clip: la voz principal del idioma, la segunda o la que habla al jugador. */
export type VoiceRole = 'main' | 'alt' | 'address';

/**
 * Todos los clips que hacen falta (idioma y texto): las frases de cada estilo, las de dirigirse al
 * jugador y cada nombre de estación en cada idioma. Los usa el generador de clips y las pruebas.
 */
export function requiredClips(): { lang: Lang; text: string; role: VoiceRole }[] {
  const out = new Map<string, { lang: Lang; text: string; role: VoiceRole }>();
  const add = (lang: Lang, text: string, role: VoiceRole = 'main'): void => {
    out.set(clipKey(lang, text), { lang, text, role });
  };
  for (const id of STYLE_IDS) {
    const t = STYLE_TEXTS[id];
    for (const p of t.service) add(t.lang, p.local);
    for (const p of t.strange) add(t.lang, p.local, p.alt ? 'alt' : 'main');
    for (const p of t.train) {
      add(t.lang, p.pre.local);
      add(t.lang, p.post.local);
    }
    for (const p of t.hint) add(t.lang, p.local, 'alt');
    for (const name of allStationNames()) add(t.lang, spokenName(t.lang, name));
  }
  for (const a of ADDRESS)
    for (const name of NAMES.players) add('es', withName(a.local, name), 'address');
  for (const lang of new Set(STYLE_IDS.map((id) => STYLE_TEXTS[id].lang))) {
    const t = SUMMONS[lang];
    for (const name of NAMES.players) add(lang, withName(t.call, spokenName(lang, name)));
    for (const room of Object.values(t.rooms)) add(lang, room);
  }
  for (const a of PERSONAL) add('es', a.local, 'address');
  // Las radios: cada frase con su voz, y el nombre suelto para las que lo dicen
  for (const b of BROADCASTS)
    for (const name of NAMES.players)
      for (const line of broadcastLines(b, name)) add('es', line, b.role);
  add('es', READ_NOTE, 'address');
  for (const title of NOTE_TITLES) add('es', title, 'address');
  for (const lang of new Set(STYLE_IDS.map((id) => STYLE_TEXTS[id].lang))) {
    const t = CAR_TEXTS[lang];
    add(lang, t.next.local);
    for (const p of [...t.service, ...t.strange]) add(lang, p.local);
  }
  return [...out.values()];
}
