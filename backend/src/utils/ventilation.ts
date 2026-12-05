export interface VentilationDemandInput {
  tentTemperature: number;
  tentHumidity: number;
  temperatureMin?: number | null;
  temperatureMax?: number | null;
  humidityMin?: number | null;
  humidityMax?: number | null;
  roomTemperature?: number | null;
  roomHumidity?: number | null;
  minSpeedPercent?: number;
}

export interface VentilationDemand {
  speedPercent: number;
  canHelp: boolean;
  reason: string;
}

export const absoluteHumidity = (temperatureC: number, relativeHumidity: number): number => {
  if (!Number.isFinite(temperatureC) || !Number.isFinite(relativeHumidity)) return NaN;
  const rh = Math.max(0, Math.min(100, relativeHumidity));
  const saturation = 6.112 * Math.exp((17.67 * temperatureC) / (temperatureC + 243.5));
  return (saturation * rh * 2.1674) / (273.15 + temperatureC);
};

const normalizedOutside = (value: number, min?: number | null, max?: number | null): number => {
  if (!Number.isFinite(value) || min == null || max == null || min > max) return 0;
  const span = Math.max(max - min, 0.01);
  return value < min ? (min - value) / span : value > max ? (value - max) / span : 0;
};

export const ventilationDemand = ({
  tentTemperature,
  tentHumidity,
  temperatureMin,
  temperatureMax,
  humidityMin,
  humidityMax,
  roomTemperature,
  roomHumidity,
  minSpeedPercent = 25,
}: VentilationDemandInput): VentilationDemand => {
  const tempOutside = normalizedOutside(tentTemperature, temperatureMin, temperatureMax);
  const humidityOutside = normalizedOutside(tentHumidity, humidityMin, humidityMax);
  const hasRoom = Number.isFinite(roomTemperature) && Number.isFinite(roomHumidity);
  if (!tempOutside && !humidityOutside) {
    return { speedPercent: 0, canHelp: true, reason: 'within target band' };
  }
  if (!hasRoom) {
    const deviation = Math.max(tempOutside, humidityOutside);
    return {
      speedPercent: Math.min(100, Math.max(minSpeedPercent, minSpeedPercent + deviation * (100 - minSpeedPercent))),
      canHelp: true,
      reason: `ventilation demand ${Math.round(deviation * 100)}% without room sensors`,
    };
  }

  const roomAh = absoluteHumidity(roomTemperature as number, roomHumidity as number);
  const tentAh = absoluteHumidity(tentTemperature, tentHumidity);
  const tempNeedsHelp = tempOutside > 0
    && (tentTemperature > (temperatureMax ?? tentTemperature)
      ? (roomTemperature as number) < tentTemperature
      : (roomTemperature as number) > tentTemperature);
  const humidityNeedsHelp = humidityOutside > 0
    && (tentHumidity > (humidityMax ?? tentHumidity) ? roomAh < tentAh : roomAh > tentAh);
  const tempBlocked = tempOutside === 0 && temperatureMin != null && temperatureMax != null
    && ((roomTemperature as number) < temperatureMin || (roomTemperature as number) > temperatureMax);
  const humidityBlocked = humidityOutside === 0 && humidityMin != null && humidityMax != null
    && ((roomAh < absoluteHumidity(tentTemperature, humidityMin))
      || (roomAh > absoluteHumidity(tentTemperature, humidityMax)));
  const candidates = [
    ...(tempNeedsHelp && !tempBlocked ? [{ deviation: tempOutside, label: 'temperature' }] : []),
    ...(humidityNeedsHelp && !humidityBlocked ? [{ deviation: humidityOutside, label: 'humidity' }] : []),
  ];
  if (!candidates.length) {
    return {
      speedPercent: 0,
      canHelp: false,
      reason: 'ventilation cannot improve the out-of-band variable without worsening another limit',
    };
  }
  candidates.sort((a, b) => b.deviation - a.deviation);
  const winner = candidates[0];
  const speed = Math.min(100, Math.max(minSpeedPercent, minSpeedPercent
    + winner.deviation * (100 - minSpeedPercent)));
  return {
    speedPercent: Math.round(speed),
    canHelp: true,
    reason: `ventilation helps ${winner.label}; normalized deviation ${(winner.deviation * 100).toFixed(1)}%`,
  };
};

export interface VentilationLoad {
  error: number;
  limiting: 'temperature' | 'humidity' | null;
}

const LOAD_DEADBAND = 0.1;

const bandError = (value: number, min?: number | null, max?: number | null): number | null =>
  min == null || max == null || min > max ? null : (value - (min + max) / 2) / Math.max((max - min) / 2, 0.01);

// Positive: ventilation should run harder; negative: back off; 0: hold. Measured from the band centre
// (centre-normalised, band edge = ±1) so the controller settles inside the band instead of bouncing off its edges.
export const ventilationLoad = ({
  tentTemperature, tentHumidity, temperatureMin, temperatureMax, humidityMin, humidityMax, roomTemperature, roomHumidity,
}: VentilationDemandInput): VentilationLoad | null => {
  const hasRoom = Number.isFinite(roomTemperature) && Number.isFinite(roomHumidity);
  const entries: { label: 'temperature' | 'humidity'; error: number }[] = [];
  const contribution = (error: number, helps: boolean) =>
    Math.abs(error) < LOAD_DEADBAND ? 0 : helps ? Math.abs(error) : -(Math.abs(error) + 0.25);

  const tempError = bandError(tentTemperature, temperatureMin, temperatureMax);
  if (tempError !== null) {
    const centre = ((temperatureMin as number) + (temperatureMax as number)) / 2;
    const helps = hasRoom ? (tentTemperature - centre) * (tentTemperature - (roomTemperature as number)) > 0 : tempError > 0;
    entries.push({ label: 'temperature', error: contribution(tempError, helps) });
  }
  const humidityError = bandError(tentHumidity, humidityMin, humidityMax);
  if (humidityError !== null) {
    const tentAh = absoluteHumidity(tentTemperature, tentHumidity);
    const centreAh = absoluteHumidity(tentTemperature, ((humidityMin as number) + (humidityMax as number)) / 2);
    const helps = hasRoom ? (tentAh - centreAh) * (tentAh - absoluteHumidity(roomTemperature as number, roomHumidity as number)) > 0 : humidityError > 0;
    entries.push({ label: 'humidity', error: contribution(humidityError, helps) });
  }
  if (!entries.length) return null;
  const lead = entries.reduce((a, b) => (Math.abs(b.error) > Math.abs(a.error) ? b : a));
  return { error: lead.error, limiting: lead.error === 0 ? null : lead.label };
};

export interface VentilationSpeedInput {
  speed: number;
  load: number;
  dtSeconds: number;
  ratePerMin: number;
  minSpeedPercent: number;
  floor?: number;
}

// Integrating speed controller: speed ramps in proportion to how far the climate is from the band
// centre and holds when it is close. Rising is capped lower than falling is allowed, so it never lunges.
export const nextVentilationSpeed = ({ speed, load, dtSeconds, ratePerMin, minSpeedPercent, floor = 0 }: VentilationSpeedInput): number => {
  const minutes = Math.min(Math.max(dtSeconds, 0), 120) / 60;
  const delta = Math.max(-2 * ratePerMin * minutes, Math.min(2 * ratePerMin * minutes, load * ratePerMin * minutes));
  let next = Math.max(0, Math.min(100, speed + delta));
  if (load > 0) next = Math.max(next, minSpeedPercent, floor);
  if (load < 0 && next < minSpeedPercent * 0.6) next = 0;
  return next;
};
