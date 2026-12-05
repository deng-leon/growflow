import { PhaseEnvTargets } from "../types/models";

export type RiskMetric = "temperature" | "humidity" | "vpd";

export interface RiskLimit {
  value: number;
  why: string;
}

export interface RiskLimits {
  min: RiskLimit;
  max: RiskLimit;
}

// Hard limits from cultivation research, independent of phase. They only widen when a phase's own
// target band reaches past them (seedlings, curing), so a limit never cuts through the target zone.
const BASE = {
  temperature: {
    min: { value: 18, why: "Below ~18 °C metabolism and nutrient uptake slow, and cool nights push the canopy under its dew point." },
    max: { value: 28, why: "Above ~28 °C monoterpenes evaporate, spider mites multiply fastest (27–30 °C) and growth stalls." },
  },
  humidity: {
    min: { value: 35, why: "Below ~35 % RH stomata close and spider mites thrive in the dry air." },
    max: { value: 60, why: "Above ~60 % RH dense buds are at risk of botrytis (bud rot) and powdery mildew." },
  },
  vpd: {
    min: { value: 0.4, why: "Under 0.4 kPa plants barely transpire, leaves stay wet and mould takes hold." },
    max: { value: 1.6, why: "Over 1.6 kPa plants close their stomata and stop growing to avoid drying out." },
  },
} as const;

export const riskLimits = (metric: RiskMetric, targets?: Partial<PhaseEnvTargets> | null): RiskLimits => {
  const base = BASE[metric];
  const [lo, hi] = metric === "temperature"
    ? [targets?.tempMin, targets?.tempMax]
    : metric === "humidity" ? [targets?.humidityMin, targets?.humidityMax] : [targets?.vpdMin, targets?.vpdMax];
  const margin = metric === "temperature" ? 2 : metric === "humidity" ? 5 : 0.2;
  return {
    min: { ...base.min, value: lo != null ? Math.min(base.min.value, round(lo - margin)) : base.min.value },
    max: { ...base.max, value: hi != null ? Math.max(base.max.value, round(hi + margin)) : base.max.value },
  };
};

const round = (value: number) => Math.round(value * 100) / 100;

export const beyondRisk = (metric: RiskMetric, value: number | null, targets?: Partial<PhaseEnvTargets> | null): "low" | "high" | null => {
  if (value == null) return null;
  const limits = riskLimits(metric, targets);
  return value < limits.min.value ? "low" : value > limits.max.value ? "high" : null;
};
