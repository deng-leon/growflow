import { applyNightTargets, combinePhaseTargets, dewGuardPhase, resolveAreaPhaseSettings } from './phaseUtils';
import { dewPoint, maxHumidityForDewMargin } from './vpd';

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
      nightTempMin: null,
      nightTempMax: null,
      nightHumidityMin: null,
      nightHumidityMax: null,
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

describe('night targets and dew guard', () => {
  const day = { vpdMin: 1.2, vpdMax: 1.5, tempMin: 21, tempMax: 26, humidityMin: 45, humidityMax: 55, lightOnHours: 12,
    nightTempMin: 18, nightTempMax: 22, nightHumidityMin: 40, nightHumidityMax: 50 };

  test('lights-off targets replace temperature and humidity and drop the VPD corridor', () => {
    expect(applyNightTargets(day)).toMatchObject({ tempMin: 18, tempMax: 22, humidityMin: 40, humidityMax: 50, vpdMin: null, vpdMax: null });
  });

  test('missing night values fall back to the daytime ones', () => {
    expect(applyNightTargets({ ...day, nightTempMin: null, nightHumidityMax: null })).toMatchObject({ tempMin: 21, humidityMax: 55 });
  });

  test('guards the hour before lights-off, the half hour after lights-on and the whole night', () => {
    const window = { start: 6 * 60, end: 18 * 60 };
    const phase = (minute: number, lightState?: string) => dewGuardPhase({ minuteOfDay: minute, window, lightState, leadMinutes: 60, tailMinutes: 30 });
    expect(phase(12 * 60)).toBeNull();
    expect(phase(17 * 60 + 15)).toBe('transition');
    expect(phase(6 * 60 + 10)).toBe('transition');
    expect(phase(22 * 60)).toBe('night');
    expect(phase(12 * 60, 'off')).toBe('night');
  });

  test('caps humidity so the coldest leaf stays 3 °C above the dew point', () => {
    const cap = maxHumidityForDewMargin(22, 21, -2, 3);
    expect(cap).toBeCloseTo(68.7, 0);
    expect(dewPoint(22, cap)).toBeCloseTo(21 - 2 - 3, 0);
    expect(maxHumidityForDewMargin(22, 17, -2, 3)).toBeLessThan(cap);
  });
});
