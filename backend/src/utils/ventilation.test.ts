import { absoluteHumidity, nextVentilationSpeed, ventilationDemand, ventilationLoad } from './ventilation';

describe('ventilation demand', () => {
  test('calculates absolute humidity in grams per cubic metre', () => {
    expect(absoluteHumidity(25, 50)).toBeCloseTo(11.51, 1);
  });

  test('uses a cooler room to ventilate a hot tent without staging humidification', () => {
    expect(ventilationDemand({
      tentTemperature: 30, tentHumidity: 55, temperatureMin: 22, temperatureMax: 28,
      humidityMin: 45, humidityMax: 65, roomTemperature: 20, roomHumidity: 50,
    })).toMatchObject({ canHelp: true, speedPercent: 50 });
  });

  test('rejects ventilation when room air cannot fix a humid tent', () => {
    expect(ventilationDemand({
      tentTemperature: 25, tentHumidity: 80, temperatureMin: 22, temperatureMax: 28,
      humidityMin: 45, humidityMax: 65, roomTemperature: 25, roomHumidity: 80,
    }).canHelp).toBe(false);
  });

  test('chooses the furthest helped variable in a conflict', () => {
    expect(ventilationDemand({
      tentTemperature: 30, tentHumidity: 80, temperatureMin: 22, temperatureMax: 28,
      humidityMin: 45, humidityMax: 65, roomTemperature: 20, roomHumidity: 40,
    }).reason).toContain('humidity');
  });
});

describe('ventilation speed control', () => {
  const band = { temperatureMin: 20, temperatureMax: 26, humidityMin: 45, humidityMax: 60, roomTemperature: 21, roomHumidity: 35 };

  test('holds when the climate sits at the band centre', () => {
    const load = ventilationLoad({ tentTemperature: 23, tentHumidity: 52.5, ...band });
    expect(load?.error).toBe(0);
    expect(nextVentilationSpeed({ speed: 40, load: load!.error, dtSeconds: 15, ratePerMin: 1.5, minSpeedPercent: 25 })).toBe(40);
  });

  test('backs off when a too-dry tent would be dried further', () => {
    const load = ventilationLoad({ tentTemperature: 23, tentHumidity: 47, ...band });
    expect(load!.error).toBeLessThan(0);
  });

  test('turns off only once the speed has decayed well below the minimum', () => {
    expect(nextVentilationSpeed({ speed: 14, load: -1, dtSeconds: 15, ratePerMin: 1.5, minSpeedPercent: 25 })).toBe(0);
    expect(nextVentilationSpeed({ speed: 40, load: -1, dtSeconds: 15, ratePerMin: 1.5, minSpeedPercent: 25 })).toBeGreaterThan(30);
  });

  // First-order humidity model with 2 min transport delay and a 1 min sensor lag; dry room air at 35 % RH.
  const simulate = (law: (rh: number, speed: number) => number) => {
    let rh = 66;
    let speed = 0;
    const pending: number[] = Array(8).fill(0);
    let measured = rh;
    const trace: number[] = [];
    const commands: number[] = [];
    let last = 0;
    for (let tick = 0; tick < 480; tick++) {
      speed = law(measured, speed);
      if (Math.abs(speed - last) >= 5) { commands.push(tick); last = speed; }
      pending.push(speed);
      const applied = pending.shift() as number;
      rh += 0.25 * (2.5 - 0.45 * (applied / 100) * (rh - 35) * 1.0);
      measured += (rh - measured) * 0.25;
      if (tick >= 240) trace.push(rh);
    }
    return { swing: Math.max(...trace) - Math.min(...trace), changes: commands.filter((t) => t >= 240).length };
  };

  test('settles in the band with far less swing than the memoryless proportional law', () => {
    const input = (rh: number) => ({ tentTemperature: 23, tentHumidity: rh, ...band });
    const old = simulate((rh) => ventilationDemand({ ...input(rh), minSpeedPercent: 25 }).speedPercent);
    const next = simulate((rh, speed) => nextVentilationSpeed({
      speed, load: ventilationLoad(input(rh))!.error, dtSeconds: 15, ratePerMin: 1.5, minSpeedPercent: 25,
      floor: ventilationDemand({ ...input(rh), minSpeedPercent: 25 }).speedPercent * 0.6,
    }));
    expect(old.swing).toBeGreaterThan(3);
    expect(next.swing).toBeLessThan(old.swing / 3);
    expect(next.swing).toBeLessThan(3);
    expect(next.changes).toBeLessThan(old.changes);
  });
});
