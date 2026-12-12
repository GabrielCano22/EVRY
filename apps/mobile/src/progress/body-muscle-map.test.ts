import { bodyMapParts, muscleShade } from './body-muscle-map';

it('uses bounded relative levels without inventing activity', () => {
  expect(muscleShade(0, 8)).toBe('#4A505A');
  expect(muscleShade(1, 9)).toBe('#245F94');
  expect(muscleShade(4, 9)).toBe('#197CC8');
  expect(muscleShade(9, 9)).toBe('#168DFF');
  expect(muscleShade(Number.NaN, 9)).toBe('#4A505A');
  expect(muscleShade(2, 0)).toBe('#4A505A');
});

it('maps only known primary groups and does not color whole-body or cardio regions', () => {
  expect(bodyMapParts([
    { muscleGroup: 'CHEST', workingSets: 3 },
    { muscleGroup: 'CORE', workingSets: 1 },
    { muscleGroup: 'FULL_BODY', workingSets: 200 },
    { muscleGroup: 'CARDIO', workingSets: 200 },
  ])).toEqual([
    { slug: 'chest', color: '#168DFF' },
    { slug: 'abs', color: '#245F94' },
    { slug: 'obliques', color: '#245F94' },
  ]);
});

it('ignores invalid values and combines duplicate groups deterministically', () => {
  expect(bodyMapParts([
    { muscleGroup: 'BACK', workingSets: 1 },
    { muscleGroup: 'BACK', workingSets: 2 },
    { muscleGroup: 'CHEST', workingSets: Number.NaN },
    { muscleGroup: 'BICEPS', workingSets: -1 },
    { muscleGroup: '__proto__' as 'CHEST', workingSets: 4 },
  ])).toEqual([{ slug: 'upper-back', color: '#168DFF' }, { slug: 'lower-back', color: '#168DFF' }]);
});

it('uses increasing live intensity without fading one muscle when another gains more series', () => {
  const at = (count: number, other = 1) =>
    bodyMapParts([{ muscleGroup: 'CHEST', workingSets: count }, { muscleGroup: 'BACK', workingSets: other }], 'live')
      .find((part) => part.slug === 'chest')?.color;
  const blue = (color?: string) => Number.parseInt((color ?? '').slice(-2), 16);
  expect(at(0)).toBeUndefined();
  expect(blue(at(1))).toBeGreaterThan(blue('#4A505A'));
  expect(blue(at(2))).toBeGreaterThan(blue(at(1)));
  expect(blue(at(3))).toBeGreaterThan(blue(at(2)));
  expect(at(2, 12)).toBe(at(2, 1));
  expect(at(6)).toBe('#168DFF');
  expect(at(8)).toBe(at(6));
});
