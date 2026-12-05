import { describe, expect, test } from "vitest";
import { applyNightTargets, guardPhaseFor, targetContext } from "./targetContext";

const day = { vpdMin: 1.2, vpdMax: 1.5, tempMin: 21, tempMax: 26, humidityMin: 45, humidityMax: 55, lightOnHours: 12,
  nightTempMin: 18, nightTempMax: 22 };
const light = (state: string) => ({ state, lightOnTime: "06:00", lightOffTime: "18:00" }) as any;
const at = (h: number, m = 0) => new Date(2026, 0, 1, h, m);

describe("target context", () => {
  test("night keeps only the night temperature band", () => {
    expect(applyNightTargets(day)).toMatchObject({ tempMin: 18, tempMax: 22, humidityMin: null, humidityMax: null, vpdMin: null, vpdMax: null });
  });

  test("guards the hour before lights-off, the half hour after lights-on, and the night", () => {
    expect(guardPhaseFor(light("on"), at(12))).toBeNull();
    expect(guardPhaseFor(light("on"), at(17, 20))).toBe("transition");
    expect(guardPhaseFor(light("on"), at(6, 10))).toBe("transition");
    expect(guardPhaseFor(light("off"), at(22))).toBe("night");
  });

  test("at night the dew limit is the only humidity target", () => {
    const ctx = targetContext(day, light("off"), 22, -2);
    expect(ctx.active).toMatchObject({ tempMin: 18, tempMax: 22, humidityMin: null, vpdMin: null });
    expect(ctx.active?.humidityMax).toBeCloseTo(56.6, 0);
    expect(ctx.capped).toBe(true);
  });

  test("by day the dew cap only applies when it is tighter than the target", () => {
    const loose = targetContext({ ...day, humidityMax: 80 }, light("on"), 22, -2, at(17, 30));
    expect(loose.capped).toBe(true);
    expect(loose.active?.humidityMax).toBeCloseTo(56.6, 0);
    expect(targetContext(day, light("on"), 22, -2, at(17, 30)).capped).toBe(false);
  });
});
