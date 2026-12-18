/**
 * Catálogo fuente (español): todo lo que lee o escucha el jugador, agrupado por secciones. Las
 * claves llevan prefijo y son planas (`menu.pause`); una variable es `{nombre}` y un plural es
 * `{ one, other }` que se elige con `count`; una lista son variantes que elige la generación.
 */
import { access } from './access';
import { bench } from './bench';
import { control } from './control';
import { drawn } from './drawn';
import { haunt } from './haunt';
import { interact } from './interact';
import { journal } from './journal';
import { lore } from './lore';
import { minigame } from './minigame';
import { names } from './names';
import { props } from './props';
import { radio } from './radio';
import { rooms } from './rooms';
import { signs } from './signs';
import { ui } from './ui';

export const es = {
  ...access,
  ...bench,
  ...control,
  ...drawn,
  ...haunt,
  ...interact,
  ...journal,
  ...lore,
  ...minigame,
  ...names,
  ...props,
  ...radio,
  ...rooms,
  ...signs,
  ...ui,
} as const;
