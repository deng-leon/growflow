import { PHASE_PRESETS, PhaseTemplate, PhaseEnvTargets, AreaPhaseSettings, pickEnvTargets } from '../types/phase';
import { prisma } from '../database';

export interface PlantPhaseCreateInput extends PhaseEnvTargets {
  name: string;
  sortOrder: number;
  durationMin: number;
  durationMax: number;
  startDate: Date | null;
  isActive: boolean;
  isCompleted: boolean;
  notes: string | null;
}

export interface PlantPhaseDb {
  id: number;
  startDate: Date | null;
  isActive: boolean;
}

export const resolveAreaPhaseSettings = (
  phaseTargets: Partial<PhaseEnvTargets>,
  areaSettings?: Partial<AreaPhaseSettings> | null,
): PhaseEnvTargets => ({
  vpdMin: areaSettings?.vpdMin ?? phaseTargets.vpdMin ?? null,
  vpdMax: areaSettings?.vpdMax ?? phaseTargets.vpdMax ?? null,
  tempMin: areaSettings?.tempMin ?? phaseTargets.tempMin ?? null,
  tempMax: areaSettings?.tempMax ?? phaseTargets.tempMax ?? null,
  humidityMin: areaSettings?.humidityMin ?? phaseTargets.humidityMin ?? null,
  humidityMax: areaSettings?.humidityMax ?? phaseTargets.humidityMax ?? null,
  lightOnHours: phaseTargets.lightOnHours ?? null,
  nightTempMin: phaseTargets.nightTempMin ?? null,
  nightTempMax: phaseTargets.nightTempMax ?? null,
  nightHumidityMin: phaseTargets.nightHumidityMin ?? null,
  nightHumidityMax: phaseTargets.nightHumidityMax ?? null,
});

const dimensions = [['vpdMin', 'vpdMax'], ['tempMin', 'tempMax'], ['humidityMin', 'humidityMax'], ['nightTempMin', 'nightTempMax'], ['nightHumidityMin', 'nightHumidityMax']] as const;

// Several plants in different phases share one climate: intersect their bands. If a dimension's
// bands don't overlap, the most disease-sensitive plant (lowest humidity ceiling) decides it.
export const combinePhaseTargets = (targets: PhaseEnvTargets[]): PhaseEnvTargets | null => {
  if (!targets.length) return null;
  if (targets.length === 1) return targets[0];
  const strictest = targets.reduce((a, b) => (b.humidityMax ?? Infinity) < (a.humidityMax ?? Infinity) ? b : a);
  const result: PhaseEnvTargets = { ...strictest };
  for (const [minKey, maxKey] of dimensions) {
    const mins = targets.map((t) => t[minKey]).filter((v): v is number => v != null);
    const maxs = targets.map((t) => t[maxKey]).filter((v): v is number => v != null);
    const min = mins.length ? Math.max(...mins) : null;
    const max = maxs.length ? Math.min(...maxs) : null;
    if (min !== null && max !== null && min > max) continue;
    result[minKey] = min;
    result[maxKey] = max;
  }
  return result;
};

// Lights-off view of a phase's targets: night temperature and humidity replace the daytime ones, and VPD is not
// enforced (stomata are mostly closed, so RH and the dew point matter more).
export const applyNightTargets = (t: PhaseEnvTargets): PhaseEnvTargets => ({
  ...t,
  tempMin: t.nightTempMin ?? t.tempMin,
  tempMax: t.nightTempMax ?? t.tempMax,
  humidityMin: t.nightHumidityMin ?? t.humidityMin,
  humidityMax: t.nightHumidityMax ?? t.humidityMax,
  vpdMin: null,
  vpdMax: null,
});

export interface DewGuardInput {
  minuteOfDay: number;
  window: { start: number; end: number } | null;
  lightState?: string;
  leadMinutes: number;
  tailMinutes: number;
}

// "night": lights off. "transition": shortly before lights-off (the temperature is about to fall) or after lights-on.
export const dewGuardPhase = ({ minuteOfDay, window, lightState, leadMinutes, tailMinutes }: DewGuardInput): 'night' | 'transition' | null => {
  const inside = window
    ? (window.start === window.end ? true
      : window.start < window.end ? minuteOfDay >= window.start && minuteOfDay < window.end
        : minuteOfDay >= window.start || minuteOfDay < window.end)
    : null;
  const lightsOff = lightState === 'off' || (lightState !== 'on' && inside === false);
  if (lightsOff) return 'night';
  if (!window || window.start === window.end) return null;
  const untilOff = (((window.end - minuteOfDay) % 1440) + 1440) % 1440;
  const sinceOn = (((minuteOfDay - window.start) % 1440) + 1440) % 1440;
  return untilOff <= leadMinutes || sinceOn <= tailMinutes ? 'transition' : null;
};

export const resolveAreaPhaseSchedule = (
  areaSettings?: Partial<AreaPhaseSettings> | null,
): Pick<AreaPhaseSettings, 'lightOnTime' | 'lightOffTime' | 'ventilationOnMinutes' | 'ventilationOffMinutes' | 'fanSchedule'> => ({
  lightOnTime: areaSettings?.lightOnTime ?? null,
  lightOffTime: areaSettings?.lightOffTime ?? null,
  ventilationOnMinutes: areaSettings?.ventilationOnMinutes ?? null,
  ventilationOffMinutes: areaSettings?.ventilationOffMinutes ?? null,
  fanSchedule: areaSettings?.fanSchedule ?? null,
});

export const getCurrentPhase = (phases: PlantPhaseDb[]): PlantPhaseDb | null => {
  const started = phases
    .filter(p => p.startDate)
    .sort((a, b) => new Date(b.startDate!).getTime() - new Date(a.startDate!).getTime());
  return started[0] || null;
};

// Build a PhaseTemplate from a stored PhasePreset row, merging in defaults for
// any null target fields by falling back to the matching built-in by name.
const templateFromRow = (
  row: { name: string; sortOrder: number; durationMin: number; durationMax: number; description?: string | null } & Partial<PhaseEnvTargets>,
  growType: string,
  sourceType: string,
  fallbackTargets: PhaseEnvTargets,
): PhaseTemplate => {
  const rowTargets = pickEnvTargets(row);
  // Field-wise fallback: stored null → built-in default for that field.
  const targets: PhaseEnvTargets = {
    vpdMin: rowTargets.vpdMin ?? fallbackTargets.vpdMin,
    vpdMax: rowTargets.vpdMax ?? fallbackTargets.vpdMax,
    tempMin: rowTargets.tempMin ?? fallbackTargets.tempMin,
    tempMax: rowTargets.tempMax ?? fallbackTargets.tempMax,
    humidityMin: rowTargets.humidityMin ?? fallbackTargets.humidityMin,
    humidityMax: rowTargets.humidityMax ?? fallbackTargets.humidityMax,
    lightOnHours: rowTargets.lightOnHours ?? fallbackTargets.lightOnHours,
    nightTempMin: rowTargets.nightTempMin ?? fallbackTargets.nightTempMin,
    nightTempMax: rowTargets.nightTempMax ?? fallbackTargets.nightTempMax,
    nightHumidityMin: rowTargets.nightHumidityMin ?? fallbackTargets.nightHumidityMin,
    nightHumidityMax: rowTargets.nightHumidityMax ?? fallbackTargets.nightHumidityMax,
  };
  return {
    name: row.name,
    sortOrder: row.sortOrder,
    growType: growType as PhaseTemplate['growType'],
    sourceType: sourceType as PhaseTemplate['sourceType'],
    durationMin: row.durationMin,
    durationMax: row.durationMax,
    description: row.description ?? undefined,
    ...targets,
  };
};

const findBuiltinTargets = (name: string, growType: string, sourceType: string): PhaseEnvTargets => {
  const builtin = PHASE_PRESETS.find(p => p.name === name && p.growType === growType && p.sourceType === sourceType)
    ?? PHASE_PRESETS.find(p => p.name === name && p.growType === growType)
    ?? PHASE_PRESETS.find(p => p.name === name);
  return pickEnvTargets(builtin ?? {});
};

export const resolvePhasePresets = async (
  growType: string,
  sourceType: string,
  strainId?: number
): Promise<PhaseTemplate[]> => {
  const genericPresets = await prisma.phasePreset.findMany({
    where: { growType, sourceType, strainId: null },
    orderBy: { sortOrder: 'asc' },
  });

  if (strainId) {
    const strainPresets = await prisma.phasePreset.findMany({
      where: { growType, sourceType, strainId },
      orderBy: { sortOrder: 'asc' },
    });

    if (strainPresets.length > 0) {
      const base = genericPresets.length > 0
        ? genericPresets.map(p => templateFromRow(p, growType, sourceType, findBuiltinTargets(p.name, growType, sourceType)))
        : PHASE_PRESETS.filter(p => p.growType === growType && p.sourceType === sourceType);

      const strainMap = new Map(strainPresets.map(p => [p.name, p]));
      return base.map((p, i) => {
        const override = strainMap.get(p.name);
        if (override) {
          // Strain override wins per-field; falls back to base (generic or built-in) per-field.
          return templateFromRow(override, growType, sourceType, pickEnvTargets(p));
        }
        return { ...p, sortOrder: p.sortOrder ?? i };
      });
    }
  }

  if (genericPresets.length > 0) {
    return genericPresets.map(p => templateFromRow(p, growType, sourceType, findBuiltinTargets(p.name, growType, sourceType)));
  }

  return PHASE_PRESETS.filter(p => p.growType === growType && p.sourceType === sourceType);
};

export const createPlantPhases = async (
  growType: string,
  sourceType: string,
  strainId?: number
): Promise<PlantPhaseCreateInput[]> => {
  const templates = await resolvePhasePresets(growType, sourceType, strainId);
  return templates.map((t, i) => ({
    name: t.name,
    sortOrder: t.sortOrder,
    durationMin: t.durationMin,
    durationMax: t.durationMax,
    startDate: i === 0 ? new Date() : null,
    isActive: i === 0,
    isCompleted: false,
    notes: null,
    ...pickEnvTargets(t),
  }));
};
