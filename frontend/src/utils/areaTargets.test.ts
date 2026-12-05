import { describe, expect, test } from "vitest";
import { combineTargets, resolveAreaTargets } from "./plantEnvironment";
import { riskLimits } from "./climateRisk";

const t = (o: object) => ({ vpdMin: null, vpdMax: null, tempMin: null, tempMax: null, humidityMin: null, humidityMax: null, lightOnHours: null, ...o });
const plant = (id: number, name: string, sortOrder: number, o: object) => ({
  id, name: `P${id}`, phases: [{ id, plantId: id, sortOrder, name, durationMin: 7, durationMax: 14, startDate: "2026-01-01T00:00:00Z", isActive: true, isCompleted: false, ...t(o) }],
}) as any;

describe("area targets", () => {
  test("intersects bands and falls back to the lowest humidity ceiling without overlap", () => {
    expect(combineTargets([t({ humidityMin: 50, humidityMax: 60 }), t({ humidityMin: 45, humidityMax: 55 })])).toMatchObject({ humidityMin: 50, humidityMax: 55 });
    expect(combineTargets([t({ humidityMin: 65, humidityMax: 75 }), t({ humidityMin: 40, humidityMax: 50 })])).toMatchObject({ humidityMin: 40, humidityMax: 50 });
  });

  test("groups plants by their current phase, earliest first", () => {
    const { groups, targets } = resolveAreaTargets([
      plant(1, "Late Flower", 5, { humidityMin: 40, humidityMax: 50 }),
      plant(2, "Early Flower", 3, { humidityMin: 50, humidityMax: 60 }),
      plant(3, "Early Flower", 3, { humidityMin: 50, humidityMax: 60 }),
    ]);
    expect(groups.map((g) => [g.name, g.plants.length])).toEqual([["Early Flower", 2], ["Late Flower", 1]]);
    expect(targets).toMatchObject({ humidityMin: 50, humidityMax: 50 });
  });
});

describe("research limits", () => {
  test("use the fixed limits for flowering bands", () => {
    const l = riskLimits("humidity", { humidityMin: 40, humidityMax: 55 });
    expect([l.min.value, l.max.value]).toEqual([35, 60]);
  });

  test("widen only when a phase's own band reaches past them", () => {
    expect(riskLimits("humidity", { humidityMin: 70, humidityMax: 85 }).max.value).toBe(90);
    expect(riskLimits("temperature", { tempMin: 22, tempMax: 28 }).max.value).toBe(30);
  });
});
