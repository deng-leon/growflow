import { AreaActuatorBinding, PhaseEnvTargets } from "../types/models";
import { maxHumidityForDewMargin } from "./vpd";

export type GuardPhase = "night" | "transition" | null;

// Mirrors the controller (backend/src/utils/phaseUtils.ts) so the UI shows exactly what is enforced.
export const DEW_MARGIN_C = 3;
export const DEW_LEAD_MINUTES = 60;
export const DEW_TAIL_MINUTES = 30;

const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

// At night only the (night) temperature band is a target: humidity is governed by the dew guard alone
// and VPD is not enforced.
export const applyNightTargets = (t: PhaseEnvTargets): PhaseEnvTargets => ({
  ...t,
  tempMin: t.nightTempMin ?? t.tempMin,
  tempMax: t.nightTempMax ?? t.tempMax,
  humidityMin: null,
  humidityMax: null,
  vpdMin: null,
  vpdMax: null,
});

export const hasNightTargets = (t: PhaseEnvTargets | null) => !!t && (t.nightTempMin != null || t.nightTempMax != null);

export interface LightWindow {
  start: number;
  end: number;
}

export const lightWindowOf = (light: AreaActuatorBinding | undefined): LightWindow | null =>
  light?.lightOnTime && light?.lightOffTime ? { start: minutesOf(light.lightOnTime), end: minutesOf(light.lightOffTime) } : null;

export const insideWindow = (minute: number, window: LightWindow) =>
  window.start === window.end ? true : window.start < window.end ? minute >= window.start && minute < window.end : minute >= window.start || minute < window.end;

export interface TargetContext {
  day: PhaseEnvTargets | null;
  active: PhaseEnvTargets | null;
  guard: GuardPhase;
  dewCap: number | null;
  capped: boolean;
  nightTemp: { min: number | null; max: number | null };
}

export const guardPhaseFor = (light: AreaActuatorBinding | undefined, now = new Date()): GuardPhase => {
  const minute = now.getHours() * 60 + now.getMinutes();
  const window = lightWindowOf(light);
  const inside = window ? insideWindow(minute, window) : null;
  const state = light?.state;
  if (state === "off" || (state !== "on" && inside === false)) return "night";
  if (!window || window.start === window.end) return null;
  const untilOff = (((window.end - minute) % 1440) + 1440) % 1440;
  const sinceOn = (((minute - window.start) % 1440) + 1440) % 1440;
  return untilOff <= DEW_LEAD_MINUTES || sinceOn <= DEW_TAIL_MINUTES ? "transition" : null;
};

// The coldest air the leaf could meet during the guard: the night minimum, else the day minimum.
export const dewCapAt = (temperature: number, day: PhaseEnvTargets, leafOffsetC: number) =>
  maxHumidityForDewMargin(temperature, day.nightTempMin ?? day.tempMin ?? temperature, leafOffsetC, DEW_MARGIN_C);

export const targetContext = (day: PhaseEnvTargets | null, light: AreaActuatorBinding | undefined, temperature: number | null, leafOffsetC: number, now = new Date()): TargetContext => {
  const guard = day ? guardPhaseFor(light, now) : null;
  const nightTemp = { min: day?.nightTempMin ?? day?.tempMin ?? null, max: day?.nightTempMax ?? day?.tempMax ?? null };
  const dewCap = guard && day && temperature !== null ? dewCapAt(temperature, day, leafOffsetC) : null;
  if (!day) return { day, active: null, guard, dewCap, capped: false, nightTemp };
  if (guard === "night") {
    const night = applyNightTargets(day);
    return { day, active: dewCap !== null ? { ...night, humidityMax: dewCap } : night, guard, dewCap, capped: dewCap !== null, nightTemp };
  }
  const capped = dewCap !== null && day.humidityMax != null && dewCap < day.humidityMax;
  const active = capped ? { ...day, humidityMax: dewCap, humidityMin: day.humidityMin != null ? Math.min(day.humidityMin, dewCap as number) : null } : day;
  return { day, active, guard, dewCap, capped, nightTemp };
};
