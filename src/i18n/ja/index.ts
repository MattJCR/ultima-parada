/**
 * 日本語カタログ。キーはスペイン語の原本 (`../es`) とまったく同じで、型 `Catalog` が
 * 不足や余分をコンパイラに知らせる。決まり:`{変数}` はすべて残す。リストは同じ数の
 * 変種を同じ順で(生成がインデックスで選ぶため)。画面の文は原文と同じくらいの長さに
 * 収める(ドット文字は固定幅で、パネルの大きさは変わらない)。用語集は
 * `docs/TRADUCCIONES.md`。文体は、冷たく、抑えた、暗示的なもの(感嘆符も冗談もなし)。
 * 公式の掲示は「です・ます」、独白は「だ・である」。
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

export const ja: Catalog = {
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
