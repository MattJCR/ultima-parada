/**
 * English (US) catalog. It has exactly the keys of the Spanish source (`../es`); the type
 * `Catalog` makes the compiler flag a missing or extra key. Rules: keep every `{variable}`, give
 * lists the same number of variants in the same order, and keep the on-screen text about as long
 * as the Spanish (the pixel font is fixed-width and the panels are not resized).
 */
import type { Catalog } from '../catalogs';
import { access } from './access';
import { bench } from './bench';
import { boards } from './boards';
import { control } from './control';
import { drawn } from './drawn';
import { haunt } from './haunt';
import { interact } from './interact';
import { journal } from './journal';
import { lore } from './lore';
import { minigame } from './minigame';
import { names } from './names';
import { press } from './press';
import { programmes } from './programmes';
import { props } from './props';
import { radio } from './radio';
import { rooms } from './rooms';
import { signs } from './signs';
import { threads } from './threads';
import { ui } from './ui';

export const en: Catalog = {
  ...access,
  ...bench,
  ...boards,
  ...control,
  ...drawn,
  ...haunt,
  ...interact,
  ...journal,
  ...lore,
  ...minigame,
  ...names,
  ...press,
  ...programmes,
  ...props,
  ...radio,
  ...rooms,
  ...signs,
  ...threads,
  ...ui,
};
