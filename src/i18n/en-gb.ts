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
  'lore.l1-o2.text':
    'Inside, a stale loaf and a pencil list: "milk, eggs, call mum". Everything crossed out is crossed out twice.',
  'lore.l1-o3.title': 'Dead mobile',
  'lore.l2-n3.text':
    'Someone has drawn the lines in blue biro and written in the margin: "Line 2 doesn\'t leave from here, it arrives." Underlined twice. In another margin: "Count the transfers. They are always the same."',
  'lore.l2-o3.title': 'Mobile with a cracked screen',
  'lore.l3-n1.text':
    'Damp in tunnels 3 and 4. Drainage pump at its limit. The water coming out is not the same colour as the water going in. It is advised not to drink it and not to look at it for long.',
  'lore.l3-n4.title': 'Note taped to a torch',
  'lore.l3-o2.title': 'Soaked rucksack',
  'lore.l3-o2.text':
    'It weighs as if it held something alive. Inside there is a sandwich, a hat and a torch with no batteries. Everything smells of stagnant water. The torch has a name engraved on it: {name}.',
  'lore.l3-o3.title': 'Dead mobile',
  'lore.l3-o3.text':
    "A half-written message: \"mum, don't be scared, I'm on a train that doesn't stop at any\" — and it cuts off. The recording indicator is still on.",
  'lore.l4-n4.text':
    'THE LAST TRAIN IS NOT THE LAST. Underneath, in another colour: "Neither is the first". Underneath that, an arrow pointing down.',
  'lore.l4-o3.title': 'Dead mobile',
  'lore.l5-n3.text':
    'Dear passenger: thank you for your patience. We have recognised your file. Your journey has been long. Please do not leave the train until we tell you. The exit is the usual one.',
  'lore.l5-n5.text':
    "If you find the exit, don't look back. If you don't find it, look back: someone has been following you for a while with a torch and wants you to give back their cap.",
  'lore.l5-n6.text':
    'Relief: no one. Relief: no one. Relief: you. When you finish reading this page the shift begins. Everything you have learnt up to here is good for the exit and for the opposite.',
  'lore.l5-o3.title': 'Dead mobile',
  'lore.t3-o1.title': 'Mobile with the camera open',
  'lore.bench-n3.text':
    "This is my handwriting. I don't remember writing the other two, but it is my handwriting. If you recognise it as yours, don't keep reading and go down now, before",
  'lore.ex1-foto.text':
    'The empty platform, at the hour of the last train. On the back, in biro: "When I took it there was no one". You have to look at it for a long time to understand why he says so.',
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

export const enGb: Catalog = { ...en, ...gb } as Catalog;
