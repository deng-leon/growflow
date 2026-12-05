import { AreaSensorReading } from "../types/models";
import { calculateVPD } from "./vpd";

export interface Reading {
  value: number | null;
  stale: boolean;
}

export interface AreaReadings {
  temperature: Reading;
  humidity: Reading;
  vpd: Reading;
  connected: boolean;
}

// VPD falls back to a calculation from temperature and humidity when no VPD sensor is bound.
export const resolveReadings = (readings: AreaSensorReading[] | undefined, leafOffsetC = -2): AreaReadings => {
  const get = (role: string) => readings?.find((r) => r.role === role);
  const read = (role: string): Reading => ({ value: get(role)?.value ?? null, stale: Boolean(get(role)?.stale) });
  const temperature = read("temperature");
  const humidity = read("humidity");
  const sensor = read("vpd");
  const vpd: Reading = sensor.value != null ? sensor
    : { value: temperature.value != null && humidity.value != null ? calculateVPD(temperature.value, humidity.value, leafOffsetC) : null, stale: temperature.stale || humidity.stale };
  return { temperature, humidity, vpd, connected: temperature.value != null || humidity.value != null };
};
