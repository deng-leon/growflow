import React from "react";
import type { SvgIconProps } from "@mui/material";
import {
  Air, AutoAwesome, Cabin, Cloud, Cyclone, DoorSliding, Inventory2, LightMode, MeetingRoom, Opacity,
  Sensors, Thermostat, WaterDrop, WbSunny, Construction, EventNote, Science, Tune,
} from "@mui/icons-material";
import { AreaActuatorRole, AreaEventType, AreaType } from "../../types/models";

const AREA_TYPE_ICONS: Record<AreaType, React.ElementType> = {
  tent: Cabin,
  room: MeetingRoom,
  outdoor: WbSunny,
  closet: DoorSliding,
  custom: Inventory2,
};

export const AreaTypeIcon: React.FC<{ type?: AreaType | string } & SvgIconProps> = ({ type, ...props }) => {
  const Icon = AREA_TYPE_ICONS[type as AreaType] ?? Inventory2;
  return <Icon {...props} />;
};

export const ACTUATOR_ICONS: Record<AreaActuatorRole, React.ElementType> = {
  light: LightMode,
  humidifier: Opacity,
  dehumidifier: WaterDrop,
  ventilation: Air,
  fan: Cyclone,
};

export const ACTUATOR_LABELS: Record<AreaActuatorRole, string> = {
  light: "Light",
  humidifier: "Humidifier",
  dehumidifier: "Dehumidifier",
  ventilation: "Exhaust ventilation",
  fan: "Circulation fan",
};

export const METRIC_ICONS = { temperature: Thermostat, humidity: WaterDrop, vpd: Cloud, sensors: Sensors } as const;

export const AREA_EVENT_ICONS: Record<AreaEventType, React.ElementType> = {
  light_schedule: LightMode,
  environment: Thermostat,
  equipment: Construction,
  note: EventNote,
} as Record<AreaEventType, React.ElementType>;

export const FALLBACK_ICONS = { auto: AutoAwesome, science: Science, tune: Tune };

// "switch.grow_light_socket_1" → readable fallback when HA has no friendly name.
export const entityLabel = (entity: { entity_id: string; attributes?: Record<string, unknown> } | undefined, fallbackId?: string): string => {
  const friendly = entity?.attributes?.friendly_name;
  if (typeof friendly === "string" && friendly.trim()) return friendly;
  const id = entity?.entity_id ?? fallbackId ?? "";
  return id.split(".").slice(1).join(".").replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) || id;
};
