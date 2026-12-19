import { BROADCASTS, broadcastLines } from './radio';
import {
  PROGRAMMES,
  PROGRAMME_LEVELS,
  programmeLines,
  voiceAt,
  type ProgrammeVoice,
} from './programmes';
import { AVAILABLE_LANGS, getLang, hasKey, stationName, td, type Lang } from '../i18n';
import { Random, subSeed } from '../core/prng';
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
 * español), en su escritura, con sus propias frases; el subtítulo trae la traducción al idioma del
 * jugador (en el JSON, un campo por idioma junto a `es`; si falta, se usa `es`). Desde el
 * Deterioro la megafonía empieza a hablarle al jugador, sea cual sea la estación, en su idioma si
 * el JSON trae sus frases (`addressLang`) y, si no, en español.
 * Funciones puras: qué se dice sale de la semilla de la run y del estado; cómo suena lo decide
 * `audio/pa.ts`.
 */

export type { Lang } from '../i18n';
export { LANGS } from '../i18n';
export type AnnounceKind = 'service' | 'train' | 'hint' | 'strange' | 'address';
export const ANNOUNCE_KINDS: readonly AnnounceKind[] = [
  'service',
  'train',
  'hint',
  'strange',
  'address',
];

/** Una frase hablada: `local` es lo que se oye; `es` y, si las hay, las demás son sus traducciones. */
type Phrase = { local: string; es: string } & Partial<Record<Lang, string>>;
/** Una frase que se dice al jugador en su idioma: `local` (español) y, si las hay, las demás. */
type Said = { local: string } & Partial<Record<Lang, string>>;

/** La traducción de una frase al idioma `lang` (español si aún no la tiene). */
const gloss = (p: Phrase, lang: Lang): string =>
  p[lang] ?? (lang === 'en-gb' ? p.en : undefined) ?? p.es;

/** ¿Es el mismo idioma? El inglés americano y el británico se entienden: no se subtitulan entre sí. */
const sameTongue = (a: Lang, b: Lang): boolean => a.split('-')[0] === b.split('-')[0];

/** Une trozos de una frase: el japonés se escribe sin espacios entre palabras. */
const joinIn = (lang: Lang, ...parts: string[]): string => parts.join(lang === 'ja' ? '' : ' ');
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
const ADDRESS = TEXTS.address as ({ from: number } & Said)[];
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
export const PERSONAL = TEXTS.personal as ({ from: number; when: PlayerFact } & Said)[];
const READ_NOTE: Said = {
  local: TEXTS.readNote,
  ...(TEXTS as { readNoteTr?: Partial<Record<Lang, string>> }).readNoteTr,
};
const NOTE_IDS = [...LORE, ...TRAIN_LORE, ...BENCH_LORE].map((l) => l.id);
/** El título de una nota (o documento) en el idioma `lang`. */
const noteTitle = (id: string, lang: Lang): string => td(`lore.${id}.title`, undefined, lang);

/** El texto de una frase dirigida al jugador en `lang`: el inglés británico hereda el americano. */
const textIn = (what: Said, lang: Lang): string | undefined =>
  what[lang] ?? (lang === 'en-gb' ? what.en : undefined);

/**
 * Lo que se dice al jugador, en el idioma `lang` si el texto lo trae y, si no, en español. Si el
 * inglés británico hereda la frase americana, la lee igualmente la voz británica (clip `en-gb`).
 */
const sayIn = (what: Said, lang: Lang): { lang: Lang; text: string } => {
  const text = lang === 'es' ? undefined : textIn(what, lang);
  return text !== undefined ? { lang, text } : { lang: 'es', text: what.local };
};

/**
 * El idioma en el que la megafonía habla al jugador que juega en `lang`: el suyo si todas las
 * frases dirigidas a él (`address`, `personal`, `readNote`) están traducidas y, si no, español.
 */
export function addressLang(lang: Lang): Lang {
  const all = [...ADDRESS, ...PERSONAL, READ_NOTE];
  return lang === 'es' || all.every((x) => textIn(x, lang) !== undefined) ? lang : 'es';
}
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
  /** Subtítulo en el idioma de la estación y su traducción al del jugador (vacía si ya lo habla). */
  local: string;
  translation: string;
  /** El anuncio miente (destino o llave falsos). */
  lie: boolean;
}

export interface AnnounceContext {
  net: Network;
  station: Station;
  phase: number;
  /** Próximo tren que llega a algún andén de la estación, si lo hay. */
  nextTrain: { line: string; destination: StationId } | null;
  /** Idioma del jugador (el subtítulo traducido va en él). Por defecto, el vigente. */
  lang?: Lang;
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

/**
 * Como `garble`, para el subtítulo traducido. Gasta del `Random` exactamente lo que gastaría el
 * subtítulo español (`ref`: una tirada por letra de ese texto), así que lo que se sortea después no
 * depende del idioma del jugador; las tiradas se reparten por las letras de `text`. Si el español no
 * lleva subtítulo (la estación ya habla español) no gasta nada y usa una serie propia. Gasta lo
 * mismo aunque el subtítulo sea vacío (la estación ya habla el idioma del jugador).
 */
function garbleLike(text: string, ref: string, rng: Random, fraction: number): string {
  if (fraction <= 0) return text;
  const count = [...ref].filter((c) => /\p{L}/u.test(c)).length;
  const draws = Array.from({ length: count }, () => rng.float());
  if (!text) return text;
  const own = count ? null : new Random(subSeed(text.length, text));
  let i = 0;
  return [...text]
    .map((c) => {
      if (!/\p{L}/u.test(c)) return c;
      const r = own ? own.float() : (draws[i++ % count] as number);
      return r < fraction ? '·' : c;
    })
    .join('');
}

/** El subtítulo español de una frase hablada en `lang`: ninguno si ya es español (lo que gastaba el `Random`). */
const spanishGloss = (lang: Lang, text: string): string => (lang === 'es' ? '' : text);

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
  const mine = ctx.lang ?? getLang();
  /** Si la estación habla ya el idioma del jugador no hace falta traducción. */
  const translated = (lang: Lang, text: string): string => (sameTongue(lang, mine) ? '' : text);
  const name = playerName(net.worldSeed);
  const speech = addressLang(mine);
  // Lo dirigido al jugador, en su idioma si lo hay: lo que se oye, con su nombre
  const addressed = <T extends Said>(
    x: T,
  ): { spoken: { lang: Lang; text: string }; spanish: string; x: T } => {
    const spoken = sayIn(x, speech);
    const said = withName(spoken.text, spokenName(spoken.lang, name));
    return { spoken: { lang: spoken.lang, text: said }, spanish: withName(x.local, name), x };
  };
  // `spanish`: lo que se habría dicho en español (para gastar del `Random` lo mismo en cualquier idioma)
  const addressing = (a: { spoken: { lang: Lang; text: string }; spanish: string }): Announcement =>
    make('address', a.spoken.lang, [a.spoken], a.spoken.text, '', false, undefined, '', a.spanish);
  const make = (
    k: AnnounceKind,
    lang: Lang,
    parts: Part[],
    local: string,
    translation: string,
    lied = false,
    fx?: VoiceFx,
    ref = translation,
    localRef = local,
  ): Announcement => ({
    kind: k,
    style,
    lang,
    parts,
    key: local,
    fx,
    local: garbleLike(local, localRef, rng, noise),
    translation: garbleLike(translation, ref, rng, noise),
    lie: lied,
  });

  if (kind === 'address') {
    const spokenOf = (x: Said): string => addressed(x).spoken.text;
    const about = PERSONAL.filter(
      (p) =>
        p.from <= phase && ctx.player?.facts.includes(p.when) && !ctx.recent?.includes(spokenOf(p)),
    );
    // La última nota leída, por su título en el idioma del jugador; se dice en el de la megafonía
    const note = ctx.player?.lastNote;
    const noteId = note ? NOTE_IDS.find((id) => noteTitle(id, mine) === note) : undefined;
    const title = noteId ? noteTitle(noteId, speech) : null;
    const lead = sayIn(READ_NOTE, speech);
    const spoken =
      title !== null ? `${joinIn(speech, lead.text, title)}${speech === 'ja' ? '。' : '.'}` : null;
    const readIt = spoken !== null && !ctx.recent?.includes(spoken);
    if ((about.length || readIt) && rng.chance(PERSONAL_CHANCE)) {
      // La nota leída cuenta como una opción más entre lo que se sabe del jugador
      const i = rng.int(0, about.length - (readIt ? 0 : 1));
      const personal = about[i];
      if (personal) return addressing(addressed(personal));
      const parts: Part[] = [lead, { lang: lead.lang, text: title as string }];
      const spanish = `${READ_NOTE.local} ${noteTitle(noteId as string, 'es')}.`;
      return make('address', lead.lang, parts, spoken as string, '', false, undefined, '', spanish);
    }
    const lines = ADDRESS.filter((a) => a.from <= phase).map(addressed);
    const unheard = lines.filter((l) => !ctx.recent?.includes(l.spoken.text));
    return addressing(pick(rng, unheard.length ? unheard : lines));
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
      translated(texts.lang, joinIn(mine, gloss(pre, mine), stationName(name), gloss(post, mine))),
      lied,
      undefined,
      spanishGloss(texts.lang, `${pre.es} ${name} ${post.es}`),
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
    const meaning = gloss(hint, mine)
      .replace('{n}', `-${station.level + 1}`)
      .replace('{key}', ctx.keyLabels[key] ?? key);
    const spanish = hint.es
      .replace('{n}', `-${station.level + 1}`)
      .replace('{key}', hasKey(`key.${key}`) ? td(`key.${key}`, undefined, 'es') : key);
    return make(
      'hint',
      texts.lang,
      [{ lang: texts.lang, text: hint.local }],
      hint.local,
      translated(texts.lang, meaning),
      lied,
      undefined,
      spanishGloss(texts.lang, spanish),
    );
  }
  if (kind === 'strange') {
    const line = fresh(texts.strange.filter((s) => s.from <= phase));
    const parts = [{ lang: texts.lang, text: line.local }];
    return make(
      kind,
      texts.lang,
      parts,
      line.local,
      translated(texts.lang, gloss(line, mine)),
      false,
      line.fx,
      spanishGloss(texts.lang, line.es),
    );
  }
  const line = fresh(texts.service);
  return make(
    kind,
    texts.lang,
    [{ lang: texts.lang, text: line.local }],
    line.local,
    translated(texts.lang, gloss(line, mine)),
    false,
    undefined,
    spanishGloss(texts.lang, line.es),
  );
}

export type CarAnnounceKind = 'next' | 'service' | 'strange';

/**
 * Aviso de dentro del tren, en el idioma del estilo de la estación donde se subió: la próxima
 * parada (`next`: su nombre), un aviso corriente o uno raro. Dentro no hay pistas ni mentiras.
 */
export function composeCarAnnouncement(
  ctx: { style: StyleId; phase: number; next: string; kind: CarAnnounceKind; lang?: Lang },
  rng: Random,
): Announcement {
  const lang = STYLE_TEXTS[ctx.style].lang;
  const mine = ctx.lang ?? getLang();
  const texts = CAR_TEXTS[lang];
  const noise = ANNOUNCE.garble[ctx.phase] ?? 0;
  const make = (
    kind: AnnounceKind,
    parts: Part[],
    local: string,
    translation: string,
    ref: string,
    fx?: VoiceFx,
  ): Announcement => ({
    kind,
    style: ctx.style,
    lang,
    parts,
    key: local,
    fx,
    local: garble(local, rng, noise),
    translation: garbleLike(sameTongue(lang, mine) ? '' : translation, ref, rng, noise),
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
      joinIn(mine, gloss(texts.next, mine), stationName(ctx.next)),
      spanishGloss(lang, `${texts.next.es} ${ctx.next}`),
    );
  }
  const allowed = texts.strange.filter((s) => s.from <= ctx.phase);
  const line =
    ctx.kind === 'strange' && allowed.length ? pick(rng, allowed) : pick(rng, texts.service);
  const kind = ctx.kind === 'strange' && allowed.length ? 'strange' : 'service';
  const fx = kind === 'strange' && rng.chance(0.5) ? 'slow' : undefined;
  return make(
    kind,
    [{ lang, text: line.local }],
    line.local,
    gloss(line, mine),
    spanishGloss(lang, line.es),
    fx,
  );
}

/**
 * La megafonía llama al jugador por su nombre para que acuda a una sala de la estación
 * (`roomType`), en el idioma de la estación y con la traducción debajo.
 */
export function composeSummons(
  ctx: { style: StyleId; phase: number; name: string; roomType: string; lang?: Lang },
  rng: Random,
): Announcement {
  const lang = STYLE_TEXTS[ctx.style].lang;
  const name = spokenName(lang, ctx.name);
  const call = withName(SUMMONS[lang].call, name);
  const room = SUMMONS[lang].rooms[ctx.roomType] as string;
  const noise = ANNOUNCE.garble[ctx.phase] ?? 0;
  const local = lang === 'ja' ? `${call}${room}` : `${call} ${room}`;
  const mine = ctx.lang ?? getLang();
  const mineTexts = SUMMONS[mine] ?? SUMMONS.es;
  const meaning = joinIn(
    mine,
    withName(mineTexts.call, ctx.name),
    mineTexts.rooms[ctx.roomType] as string,
  );
  const refMeaning = spanishGloss(
    lang,
    `${withName(SUMMONS.es.call, ctx.name)} ${SUMMONS.es.rooms[ctx.roomType] as string}`,
  );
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
    translation: garbleLike(sameTongue(lang, mine) ? '' : meaning, refMeaning, rng, noise),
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

export interface Clip {
  lang: Lang;
  text: string;
  role: VoiceRole;
  /** Se comprime más: los programas largos pesan y suenan por un aparato malo. */
  low?: boolean;
}

/** Con qué voz de cada idioma se dice cada personaje de un programa (ver `tools/gen-announcements.mjs`). */
function programmeRole(lang: Lang, voice: ProgrammeVoice): VoiceRole {
  if (voice === 'other') return 'address';
  // En el inglés americano la principal es de hombre y la segunda de mujer; en el resto, al revés
  const woman = lang === 'en' ? 'alt' : 'main';
  return voice === 'woman' ? woman : woman === 'alt' ? 'main' : 'alt';
}

/**
 * Todos los clips que hacen falta (idioma y texto): las frases de cada estilo, las de dirigirse al
 * jugador y cada nombre de estación en cada idioma. Los usa el generador de clips y las pruebas.
 */
export function requiredClips(): Clip[] {
  const out = new Map<string, Clip>();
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
  // Lo que se dice al jugador: en cada idioma en que se puede jugar, el de sus frases
  for (const lang of new Set(AVAILABLE_LANGS.map(addressLang))) {
    for (const a of ADDRESS)
      for (const name of NAMES.players) {
        const said = sayIn(a, lang);
        add(said.lang, withName(said.text, spokenName(said.lang, name)), 'address');
      }
    for (const a of PERSONAL) {
      const said = sayIn(a, lang);
      add(said.lang, said.text, 'address');
    }
    const lead = sayIn(READ_NOTE, lang);
    add(lead.lang, lead.text, 'address');
    for (const id of NOTE_IDS) add(lang, noteTitle(id, lang), 'address');
  }
  for (const lang of new Set(STYLE_IDS.map((id) => STYLE_TEXTS[id].lang))) {
    const t = SUMMONS[lang];
    for (const name of NAMES.players) add(lang, withName(t.call, spokenName(lang, name)));
    for (const room of Object.values(t.rooms)) add(lang, room);
  }
  // Las radios: cada frase con su voz, en cada idioma con catálogo
  for (const lang of AVAILABLE_LANGS)
    for (const b of BROADCASTS)
      for (const name of NAMES.players)
        for (const line of broadcastLines(b, spokenName(lang, name), lang)) add(lang, line, b.role);
  // Los programas largos, igual: cada línea con la voz de quien la dice
  for (const lang of AVAILABLE_LANGS)
    for (const level of PROGRAMME_LEVELS)
      for (const name of NAMES.players)
        programmeLines(level, spokenName(lang, name), lang).forEach((text, i) => {
          const role = programmeRole(lang, voiceAt(PROGRAMMES[level], i));
          out.set(clipKey(lang, text), { lang, text, role, low: true });
        });
  for (const lang of new Set(STYLE_IDS.map((id) => STYLE_TEXTS[id].lang))) {
    const t = CAR_TEXTS[lang];
    add(lang, t.next.local);
    for (const p of [...t.service, ...t.strange]) add(lang, p.local);
  }
  return [...out.values()];
}
