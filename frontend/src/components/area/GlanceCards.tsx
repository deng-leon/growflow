import React from "react";
import { Box, Chip, Paper, Stack, Tooltip, Typography, useTheme, alpha } from "@mui/material";
import { Spa, NightsStay, LightMode, Schedule } from "@mui/icons-material";
import { AreaActuatorBinding, AreaSensorReading, PhaseEnvTargets } from "../../types/models";
import { AreaPhaseGroup, scoreDimension } from "../../utils/plantEnvironment";
import { beyondRisk, RiskMetric, riskLimits } from "../../utils/climateRisk";
import { METRIC_ICONS } from "./areaIcons";
import { calculateVPD } from "../../utils/vpd";

export type Tone = "ok" | "warn" | "error" | "idle";

export const useTone = () => {
  const theme = useTheme();
  return (tone: Tone) => ({
    ok: theme.palette.success.main,
    warn: theme.palette.warning.main,
    error: theme.palette.error.main,
    idle: theme.palette.text.disabled,
  })[tone];
};

const Tile: React.FC<{ icon: React.ReactNode; label: string; tone: Tone; children: React.ReactNode; sx?: object }> = ({ icon, label, tone, children, sx }) => {
  const color = useTone()(tone);
  return (
    <Paper sx={{ p: 1.75, display: "flex", flexDirection: "column", gap: 0.75, minWidth: 0, ...sx }}>
      <Stack direction="row" spacing={1} alignItems="center">
        <Box sx={{ width: 28, height: 28, borderRadius: 1, display: "grid", placeItems: "center", color, bgcolor: alpha(color, 0.14) }}>{icon}</Box>
        <Typography variant="body2" color="text.secondary" fontWeight={600} noWrap>{label}</Typography>
      </Stack>
      {children}
    </Paper>
  );
};

const Value: React.FC<{ value: string; unit?: string }> = ({ value, unit }) => (
  <Typography component="div" sx={{ fontSize: "1.65rem", fontWeight: 700, lineHeight: 1.1, fontVariantNumeric: "tabular-nums" }}>
    {value}
    {unit && <Typography component="span" color="text.secondary" sx={{ fontSize: "0.9rem", fontWeight: 600, ml: 0.5 }}>{unit}</Typography>}
  </Typography>
);

const RangeBar: React.FC<{ value: number | null; min: number | null; max: number | null; tone: Tone }> = ({ value, min, max, tone }) => {
  const color = useTone()(tone);
  if (min == null || max == null || max <= min) return <Box sx={{ height: 6 }} />;
  const span = max - min;
  const lo = min - span * 0.75;
  const hi = max + span * 0.75;
  const pct = (v: number) => `${Math.min(100, Math.max(0, ((v - lo) / (hi - lo)) * 100))}%`;
  return (
    <Box sx={{ position: "relative", height: 6, borderRadius: 3, bgcolor: "action.hover" }} aria-hidden>
      <Box sx={{ position: "absolute", top: 0, bottom: 0, left: pct(min), width: `calc(${pct(max)} - ${pct(min)})`, borderRadius: 3, bgcolor: alpha(color, 0.35) }} />
      {value != null && <Box sx={{ position: "absolute", top: -3, width: 4, height: 12, borderRadius: 2, left: `calc(${pct(value)} - 2px)`, bgcolor: color, boxShadow: 1 }} />}
    </Box>
  );
};

export interface MetricSpec {
  metric: RiskMetric;
  label: string;
  unit: string;
  digits: number;
  min: number | null;
  max: number | null;
  noun: string;
}

export const specFor = (metric: RiskMetric, t: PhaseEnvTargets | null): MetricSpec =>
  metric === "temperature" ? { metric, label: "Temperature", unit: "°C", digits: 1, min: t?.tempMin ?? null, max: t?.tempMax ?? null, noun: "Temp" }
    : metric === "humidity" ? { metric, label: "Humidity", unit: "%", digits: 0, min: t?.humidityMin ?? null, max: t?.humidityMax ?? null, noun: "Humidity" }
      : { metric, label: "VPD", unit: "kPa", digits: 2, min: t?.vpdMin ?? null, max: t?.vpdMax ?? null, noun: "VPD" };

export const metricState = (spec: MetricSpec, value: number | null, stale: boolean, targets: PhaseEnvTargets | null): { tone: Tone; status: string; why?: string } => {
  const score = scoreDimension(value, spec.min, spec.max, spec.unit, spec.noun);
  const danger = beyondRisk(spec.metric, value, targets);
  const tone: Tone = value == null || stale ? "idle" : danger || score.severity === "error" ? "error" : score.severity === "warn" ? "warn" : spec.min == null && spec.max == null ? "idle" : "ok";
  const limits = riskLimits(spec.metric, targets);
  const unit = spec.unit === "kPa" ? " kPa" : spec.unit;
  const f = (n: number) => String(+n.toFixed(spec.digits === 0 ? 0 : spec.digits));
  const band = spec.min != null && spec.max != null ? `${f(spec.min)}–${f(spec.max)} ${spec.unit}`
    : spec.max != null ? `≤ ${f(spec.max)} ${spec.unit}` : spec.min != null ? `≥ ${f(spec.min)} ${spec.unit}` : null;
  const status = value == null ? "No reading"
    : stale ? "Sensor not updating"
      : danger ? (danger === "high" ? `Above the ${limits.max.value}${unit} safety limit` : `Below the ${limits.min.value}${unit} safety limit`)
        : band == null ? "No target for this phase"
          : score.status === "ok" ? `In range · ${band}`
            : `${score.status === "high" ? "Above" : "Below"} ${band}`;
  return { tone, status, why: danger ? (danger === "high" ? limits.max.why : limits.min.why) : undefined };
};

const MetricTile: React.FC<{ spec: MetricSpec; value: number | null; stale: boolean; targets: PhaseEnvTargets | null; night?: boolean }> = ({ spec, value, stale, targets, night }) => {
  const Icon = METRIC_ICONS[spec.metric];
  const state = metricState(spec, value, stale, targets);
  const { tone, why } = state;
  const status = night && spec.metric === "vpd" && spec.min == null && value != null ? "Not enforced at night"
    : night && spec.metric === "humidity" ? state.status.replace("In range", "Within dew limit").replace(/^(Above|Below)/, "Over dew limit:").replace("Over dew limit: ≤", "Over dew limit ≤") : state.status;
  return (
    <Tile icon={<Icon fontSize="small" />} label={spec.label} tone={tone}>
      <Value value={value == null ? "—" : value.toFixed(spec.digits)} unit={value == null ? undefined : spec.unit} />
      <RangeBar value={stale ? null : value} min={spec.min} max={spec.max} tone={tone} />
      <Tooltip title={why ?? ""} disableHoverListener={!why} arrow>
        <Typography variant="caption" color={tone === "idle" || tone === "ok" ? "text.secondary" : `${tone === "error" ? "error" : "warning"}.main`} noWrap>{status}</Typography>
      </Tooltip>
    </Tile>
  );
};

const minutesOf = (time: string) => {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
};

const formatIn = (minutes: number) => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h} h${m ? ` ${m} min` : ""}` : `${m} min`;
};

export const lightPlan = (on: string | null, off: string | null, now = new Date()) => {
  if (!on || !off) return null;
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const start = minutesOf(on);
  const end = minutesOf(off);
  const scheduledOn = start === end ? true : start < end ? nowMin >= start && nowMin < end : nowMin >= start || nowMin < end;
  const target = scheduledOn ? end : start;
  const wait = ((target - nowMin) % 1440 + 1440) % 1440 || 1440;
  const hours = (((end - start) % 1440) + 1440) % 1440 / 60 || 24;
  return { scheduledOn, nextLabel: scheduledOn ? `Off at ${off}` : `On at ${on}`, wait, hours };
};

const LightTile: React.FC<{ binding?: AreaActuatorBinding; schedule?: string }> = ({ binding, schedule }) => {
  const plan = lightPlan(binding?.lightOnTime ?? null, binding?.lightOffTime ?? null);
  const isOn = binding?.state === "on";
  const unknown = !binding || (binding.state !== "on" && binding.state !== "off");
  const mismatch = plan && !unknown && plan.scheduledOn !== isOn;
  const tone: Tone = unknown ? "idle" : mismatch ? "warn" : "ok";
  return (
    <Tile icon={isOn ? <LightMode fontSize="small" /> : <NightsStay fontSize="small" />} label="Light" tone={tone}>
      <Value value={!binding ? "—" : unknown ? "Unavailable" : isOn ? "On" : "Off"} />
      <Box sx={{ height: 6 }} />
      <Typography variant="caption" color={mismatch ? "warning.main" : "text.secondary"}>
        {!binding ? "No light connected"
          : mismatch ? (binding.manual ? "Manual override active" : `Should be ${plan!.scheduledOn ? "on" : "off"} now`)
            : plan ? `${plan.nextLabel} · in ${formatIn(plan.wait)} · ${Math.round(plan.hours * 10) / 10} h light`
              : schedule ? `${schedule} schedule · no times set` : "No schedule set"}
      </Typography>
    </Tile>
  );
};

const PhaseTile: React.FC<{ groups: AreaPhaseGroup[] }> = ({ groups }) => {
  const total = groups.reduce((sum, g) => sum + g.plants.length, 0);
  if (!total) {
    return (
      <Tile icon={<Spa fontSize="small" />} label="Phase" tone="idle" sx={{ gridColumn: { xs: "1 / -1", md: "auto" } }}>
        <Value value="No plants" />
        <Box sx={{ height: 6 }} />
        <Typography variant="caption" color="text.secondary">Assign plants to set this area's phase</Typography>
      </Tile>
    );
  }
  const first = groups[0].plants[0];
  const info = first.timeline.flatTimeline.find((item) => item.isCurrent);
  const ready = groups.some((g) => g.plants.some((p) => p.timeline.canAdvanceToNextPhase()));
  const single = groups.length === 1;
  return (
    <Tile icon={<Spa fontSize="small" />} label="Phase" tone="ok" sx={{ gridColumn: { xs: "1 / -1", md: "auto" } }}>
      <Value value={single ? groups[0].name : `${groups.length} phases`} />
      {single && info ? (
        <Box sx={{ height: 6, borderRadius: 3, bgcolor: "action.hover", overflow: "hidden" }} aria-hidden>
          <Box sx={{ height: "100%", width: `${Math.min(100, info.progressPercentage)}%`, bgcolor: "primary.main", borderRadius: 3 }} />
        </Box>
      ) : <Box sx={{ height: 6 }} />}
      <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap>
        {single ? (
          <Typography variant="caption" color="text.secondary" noWrap>
            {info ? `Day ${info.daysElapsed} of ${first.phase.durationMin}–${first.phase.durationMax}` : ""} · {total} plant{total > 1 ? "s" : ""}
          </Typography>
        ) : groups.map((g) => <Chip key={g.key} size="small" variant="outlined" label={`${g.name} · ${g.plants.length}`} />)}
        {ready && <Chip size="small" color="primary" icon={<Schedule />} label="Ready to advance" />}
      </Stack>
    </Tile>
  );
};

export interface GlanceCardsProps {
  groups: AreaPhaseGroup[];
  targets: PhaseEnvTargets | null;
  readings?: AreaSensorReading[];
  fallback: { temperature: number | null; humidity: number | null; vpd: number | null };
  lightBinding?: AreaActuatorBinding;
  lightSchedule?: string;
  leafOffsetC?: number;
  night?: boolean;
}

const GlanceCards: React.FC<GlanceCardsProps> = ({ groups, targets, readings, fallback, lightBinding, lightSchedule, leafOffsetC = -2, night }) => {
  const reading = (role: RiskMetric) => readings?.find((r) => r.role === role);
  const pick = (role: RiskMetric): { value: number | null; stale: boolean } => {
    const live = reading(role);
    if (role === "vpd" && live?.value == null) {
      const t = pick("temperature");
      const h = pick("humidity");
      return { value: t.value != null && h.value != null ? calculateVPD(t.value, h.value, leafOffsetC) : null, stale: t.stale || h.stale };
    }
    return { value: live?.value ?? fallback[role], stale: Boolean(live?.stale) };
  };
  return (
    <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: { xs: "repeat(2, 1fr)", md: "1.5fr repeat(4, 1fr)" } }}>
      <PhaseTile groups={groups} />
      {(["temperature", "humidity", "vpd"] as RiskMetric[]).map((metric) => {
        const { value, stale } = pick(metric);
        return <MetricTile key={metric} spec={specFor(metric, targets)} value={value} stale={stale} targets={targets} night={night} />;
      })}
      <LightTile binding={lightBinding} schedule={lightSchedule} />
    </Box>
  );
};

export default GlanceCards;
