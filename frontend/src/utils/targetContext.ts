import { AreaActuatorBinding, PhaseEnvTargets } from "../types/models";
import { maxHumidityForDewMargin } from "./vpd";

export type GuardPhase = "night" | "transition" | null;

// Mirrors the controller (backend/src/utils/phaseUtils.ts) so the UI shows exactly what is enforced.
export const DEW_MARGIN_C = 3;
export const DEW_LEAD_MINUTES = 60;
export const DEW_TAIL_MINUTES = 30;

const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

export const applyNightTargets = (t: PhaseEnvTargets): PhaseEnvTargets => ({
  ...t,
  tempMin: t.nightTempMin ?? t.tempMin,
  tempMax: t.nightTempMax ?? t.tempMax,
  humidityMin: t.nightHumidityMin ?? t.humidityMin,
  humidityMax: t.nightHumidityMax ?? t.humidityMax,
  vpdMin: null,
  vpdMax: null,
});

export const hasNightTargets = (t: PhaseEnvTargets | null) =>
  !!t && (t.nightTempMin != null || t.nightHumidityMax != null || t.nightHumidityMin != null || t.nightTempMax != null);

export interface TargetContext {
  day: PhaseEnvTargets | null;
  active: PhaseEnvTargets | null;
  guard: GuardPhase;
  dewCap: number | null;
  capped: boolean;
}

export const guardPhaseFor = (light: AreaActuatorBinding | undefined, now = new Date()): GuardPhase => {
  const minute = now.getHours() * 60 + now.getMinutes();
  const window = light?.lightOnTime && light?.lightOffTime ? { start: minutesOf(light.lightOnTime), end: minutesOf(light.lightOffTime) } : null;
  const inside = window
    ? (window.start === window.end ? true : window.start < window.end ? minute >= window.start && minute < window.end : minute >= window.start || minute < window.end)
    : null;
  const state = light?.state;
  if (state === "off" || (state !== "on" && inside === false)) return "night";
  if (!window || window.start === window.end) return null;
  const untilOff = (((window.end - minute) % 1440) + 1440) % 1440;
  const sinceOn = (((minute - window.start) % 1440) + 1440) % 1440;
  return untilOff <= DEW_LEAD_MINUTES || sinceOn <= DEW_TAIL_MINUTES ? "transition" : null;
};

export const targetContext = (day: PhaseEnvTargets | null, light: AreaActuatorBinding | undefined, temperature: number | null, leafOffsetC: number, now = new Date()): TargetContext => {
  const guard = day ? guardPhaseFor(light, now) : null;
  const base = day && guard === "night" ? applyNightTargets(day) : day;
  const dewCap = guard && day && temperature !== null ? maxHumidityForDewMargin(temperature, day.nightTempMin ?? day.tempMin ?? temperature, leafOffsetC, DEW_MARGIN_C) : null;
  const capped = !!base && dewCap !== null && base.humidityMax != null && dewCap < base.humidityMax;
  const active = base && capped ? { ...base, humidityMax: dewCap, humidityMin: base.humidityMin != null ? Math.min(base.humidityMin, dewCap as number) : null } : base;
  return { day, active, guard, dewCap, capped };
};
