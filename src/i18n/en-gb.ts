/**
 * British English catalog: the American one (`./en`) with only what changes — spelling (colour,
 * neighbours, manoeuvring), vocabulary (torch, mobile, mum, rucksack, spanners) and the odd idiom.
 * Anything not listed here is inherited, so a fix to the American text reaches both; if a British
 * text needs to differ later, add the key below. Same rules as the other catalogs (same keys,
 * same `{variables}`, lists with the same variants): `Catalog` and `tests/i18n.test.ts` check it.
 */
import type { Catalog } from './catalogs';
import { en } from './en';

const gb: Partial<Catalog> = {
  'item.battery.description':
    "Recharges the torch. It costs a few minutes of light you can't spare.",
  'item.crank.description': 'A manoeuvring crank. Some control panel on this level is missing it.',
  'haunt.lookPhone': 'Look at the mobile',
  'wake.lines': [
    "You wake up on the bench. You don't remember falling asleep.",
    'The same bench. The same hour.',
    "Again. The marks on the wall weren't this close together.",
    'The bench is still warm, as if someone had just got up.',
    'The bench remembers your posture.',
    "You dreamt of a train that wouldn't stop.",
    'The hand you write with aches.',
    'For a moment you thought you were home.',
    'You hear doors closing. There is no train.',
  ],
  'toast.crankTaken': 'A manoeuvring crank',
  'toast.energized': 'You feel energised',
  'toast.flashlightFull': 'The torch is already full',
  'status.flashlight': 'Torch: {percent}%',
  'status.energized': 'energised',
  'journal.control.stations.text':
    "It's at {station}. The panel wants the stations of a line in order. The order is learnt by travelling: the journal map draws it as you go.",
  'minigame.switches.help': 'Light all nine: each key flips its neighbours',
  'name.Centro Cívico': 'Civic Centre',
  'rummage.toolbench': [
    'Open-ended spanners, a file and filings',
    'The one tool for the panel is missing',
  ],
  'prop.say.no_hay_linea': 'No dialling tone',
  'hint.controls':
    'Click to play · {move} move · {run} run · {crouch} crouch · {interact} interact · {flashlight} torch · {battery} battery · {flare} flare · {inventory} inventory · {journal} journal · {watch} watch',
  'hint.controlsDebug':
    'Click to play · {move} move · {run} run · {crouch} crouch · {interact} interact · {flashlight} torch · {battery} battery · {flare} flare · {inventory} inventory · {journal} journal · {watch} watch · F1 debug',
  'action.flashlight': 'Torch',
  'inventory.flashlight': 'Torch',
};

/** Lo que cambia en las notas, documentos y programas, palabra por palabra (son demasiados para copiarlos). */
const SPELLING: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bgray\b/g, 'grey'],
  [/\bGray\b/g, 'Grey'],
  [/\bcolor(s?)\b/g, 'colour$1'],
  [/\bneighbor(s?|hood)\b/g, 'neighbour$1'],
  [/\btravel(ed|ing|er|ers)\b/g, 'travell$1'],
  [/\bTraveler\b/g, 'Traveller'],
  [/\brecogniz(e|ed)\b/g, 'recognis$1'],
  [/\bwoolen\b/g, 'woollen'],
  [/\bmustache\b/g, 'moustache'],
  [/\bhonor(ed|s?)\b/g, 'honour$1'],
  [/\bfavor(s?)\b/g, 'favour$1'],
  [/\blearned\b/g, 'learnt'],
  [/\bdreamed\b/g, 'dreamt'],
  [/\bmom\b/g, 'mum'],
  [/\bMom\b/g, 'Mum'],
  [/\bflashlight\b/g, 'torch'],
  [/\bbackpack\b/g, 'rucksack'],
  [/\bapartment\b/g, 'flat'],
  [/\bthe truck\b/g, 'the lorry'],
  [/\bphone charger\b/g, 'mobile charger'],
  [/\b([Dd])ead phone\b/g, '$1ead mobile'],
  [/\bPhone\b/g, 'Mobile'],
];

const british = (text: string): string =>
  SPELLING.reduce((out, [from, to]) => out.replace(from, to), text);

const documents = Object.fromEntries(
  Object.entries(en)
    .filter(([key]) => key.startsWith('lore.') || key.startsWith('programme.'))
    .map(([key, text]) => [key, Array.isArray(text) ? text.map(british) : british(text as string)]),
) as Partial<Catalog>;

export const enGb: Catalog = { ...en, ...documents, ...gb } as Catalog;
