import { describe, expect, test } from "vitest";
import { applyNightTargets, guardPhaseFor, targetContext } from "./targetContext";

const day = { vpdMin: 1.2, vpdMax: 1.5, tempMin: 21, tempMax: 26, humidityMin: 45, humidityMax: 55, lightOnHours: 12,
  nightTempMin: 18, nightTempMax: 22, nightHumidityMin: 40, nightHumidityMax: 50 };
const light = (state: string) => ({ state, lightOnTime: "06:00", lightOffTime: "18:00" }) as any;
const at = (h: number, m = 0) => new Date(2026, 0, 1, h, m);

describe("target context", () => {
  test("night replaces temperature and humidity and drops the VPD corridor", () => {
    expect(applyNightTargets(day)).toMatchObject({ tempMax: 22, humidityMax: 50, vpdMin: null, vpdMax: null });
  });

  test("guards the hour before lights-off, the half hour after lights-on, and the night", () => {
    expect(guardPhaseFor(light("on"), at(12))).toBeNull();
    expect(guardPhaseFor(light("on"), at(17, 20))).toBe("transition");
    expect(guardPhaseFor(light("on"), at(6, 10))).toBe("transition");
    expect(guardPhaseFor(light("off"), at(22))).toBe("night");
  });

  test("applies the dew cap only when it is tighter than the target", () => {
    const loose = targetContext({ ...day, nightHumidityMax: 80 }, light("off"), 22, -2);
    expect(loose.capped).toBe(true);
    expect(loose.active?.humidityMax).toBeCloseTo(68.7, 0);
    const strict = targetContext(day, light("off"), 22, -2);
    expect(strict.capped).toBe(false);
    expect(strict.active?.humidityMax).toBe(50);
  });
});
