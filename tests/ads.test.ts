import { describe, expect, it } from 'vitest';
import { AD_COPY, MAP_TITLE, adTier } from '../src/world/adCopy';
import { AD_W, CAR_AD_GAP, CAR_AD_W } from '../src/world/adArt';
import { glyphOf } from '../src/world/glyphs';
import { lineWidth } from '../src/world/signFont';

const texts = [
  ...Object.values(AD_COPY).flatMap((tiers) =>
    tiers.flatMap((ads) => ads.flatMap((a) => [a.head, a.foot])),
  ),
  ...Object.values(MAP_TITLE),
];

describe('carteles publicitarios', () => {
  it('todo lo que anuncian tiene letra', () => {
    const missing = new Set(texts.flatMap((t) => [...t].filter((ch) => !glyphOf(ch))));
    expect([...missing]).toEqual([]);
  });

  it('cada frase cabe entera en el cartel', () => {
    expect(texts.filter((t) => lineWidth(t) > AD_W - 2)).toEqual([]);
  });

  it('en el vagón caben las dos seguidas', () => {
    const long = Object.values(AD_COPY)
      .flat(2)
      .filter((a) => lineWidth(a.head) + CAR_AD_GAP + lineWidth(a.foot) > CAR_AD_W - 4);
    expect(long).toEqual([]);
  });

  it('se tuercen con la profundidad', () => {
    expect([1, 2, 3, 4, 5].map(adTier)).toEqual([0, 0, 1, 2, 2]);
  });
});
