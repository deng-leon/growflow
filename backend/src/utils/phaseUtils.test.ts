import { combinePhaseTargets, resolveAreaPhaseSettings } from './phaseUtils';

describe('resolveAreaPhaseSettings', () => {
  it('lets area settings override phase targets while preserving unset phase targets', () => {
    expect(resolveAreaPhaseSettings(
      {
        tempMin: 24,
        tempMax: 28,
        humidityMin: 55,
        humidityMax: 70,
        vpdMin: 0.8,
        vpdMax: 1.2,
        lightOnHours: 18,
      },
      {
        tempMin: 25,
        tempMax: null,
        humidityMin: null,
        humidityMax: 65,
        vpdMin: null,
        vpdMax: 1.1,
      },
    )).toEqual({
      tempMin: 25,
      tempMax: 28,
      humidityMin: 55,
      humidityMax: 65,
      vpdMin: 0.8,
      vpdMax: 1.1,
      lightOnHours: 18,
    });
  });
});

describe('combinePhaseTargets', () => {
  const t = (o: any) => ({ vpdMin: null, vpdMax: null, tempMin: null, tempMax: null, humidityMin: null, humidityMax: null, lightOnHours: null, ...o });

  test('intersects overlapping bands from plants in different phases', () => {
    const result = combinePhaseTargets([
      t({ vpdMin: 1.0, vpdMax: 1.3, tempMin: 22, tempMax: 26, humidityMin: 50, humidityMax: 60 }),
      t({ vpdMin: 1.2, vpdMax: 1.5, tempMin: 21, tempMax: 26, humidityMin: 45, humidityMax: 55 }),
    ]);
    expect(result).toMatchObject({ vpdMin: 1.2, vpdMax: 1.3, tempMin: 22, tempMax: 26, humidityMin: 50, humidityMax: 55 });
  });

  test('lets the plant with the lowest humidity ceiling decide a dimension without overlap', () => {
    const result = combinePhaseTargets([
      t({ humidityMin: 65, humidityMax: 75 }),
      t({ humidityMin: 40, humidityMax: 50 }),
    ]);
    expect(result).toMatchObject({ humidityMin: 40, humidityMax: 50 });
  });
});
