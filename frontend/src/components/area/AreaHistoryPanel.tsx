import React, { useMemo, useState } from "react";
import {
  Alert, Box, Button, CircularProgress, MenuItem, Paper, Select, Stack, Tab, Tabs, TextField, ToggleButton, ToggleButtonGroup, Tooltip as MuiTooltip, Typography, useTheme,
} from "@mui/material";
import { Add, Schedule } from "@mui/icons-material";
import { formatDistanceToNowStrict } from "date-fns";
import {
  Area, CartesianGrid, ComposedChart, Line, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { useAreaActionLog, useAreaHistory } from "../../hooks/useAreas";
import { ActionLog, AreaEvent, PhaseEnvTargets } from "../../types/models";
import { riskLimits, RiskMetric } from "../../utils/climateRisk";
import { LightWindow, TargetContext, dewCapAt, insideWindow } from "../../utils/targetContext";
import { ACTUATOR_ICONS, ACTUATOR_LABELS, AREA_EVENT_ICONS, METRIC_ICONS } from "./areaIcons";
import { AREA_EVENT_META } from "../EnvironmentEventDialog";

type RangeKey = "6h" | "24h" | "7d" | "30d" | "grow" | "custom";
const RANGES: { value: RangeKey; label: string; hours?: number; buckets: number }[] = [
  { value: "6h", label: "Last 6 hours", hours: 6, buckets: 48 },
  { value: "24h", label: "Last 24 hours", hours: 24, buckets: 72 },
  { value: "7d", label: "Last 7 days", hours: 24 * 7, buckets: 120 },
  { value: "30d", label: "Last 30 days", hours: 24 * 30, buckets: 120 },
  { value: "grow", label: "Whole grow", buckets: 120 },
  { value: "custom", label: "Custom range…", buckets: 120 },
];

const METRICS: { key: RiskMetric; label: string; unit: string; digits: number }[] = [
  { key: "temperature", label: "Temperature", unit: "°C", digits: 1 },
  { key: "humidity", label: "Humidity", unit: "%", digits: 0 },
  { key: "vpd", label: "VPD", unit: " kPa", digits: 2 },
];

const bandOf = (metric: RiskMetric, t: PhaseEnvTargets | null) =>
  metric === "temperature" ? [t?.tempMin, t?.tempMax] : metric === "humidity" ? [t?.humidityMin, t?.humidityMax] : [t?.vpdMin, t?.vpdMax];

export interface Marker { id: number; timestamp: string }

const NIGHT_LINE = "#4da3ff";
const NIGHT_SHADE = "#0a1a4a";

// Day and night stretches inside [from, to] for a daily lights-on window.
const lightIntervals = (from: number, to: number, window: LightWindow) => {
  const day: [number, number][] = [];
  const night: [number, number][] = [];
  if (window.start === window.end) return { day: [[from, to]] as [number, number][], night };
  const first = new Date(from);
  first.setHours(0, 0, 0, 0);
  for (let d = first.getTime() - 86400000; d <= to; d += 86400000) {
    const on = d + window.start * 60000;
    const off = window.start < window.end ? d + window.end * 60000 : d + 86400000 + window.end * 60000;
    const nextOn = on + 86400000;
    for (const [a, b, list] of [[on, off, day], [off, nextOn, night]] as [number, number, [number, number][]][]) {
      const lo = Math.max(a, from);
      const hi = Math.min(b, to);
      if (hi > lo) list.push([lo, hi]);
    }
  }
  return { day, night };
};

const Trends: React.FC<{ areaId: number; createdAt: string; ctx: TargetContext; lightWindow: LightWindow | null; leafOffsetC: number; markers: Marker[]; onMarkerClick: (id: number) => void }> = ({ areaId, createdAt, ctx, lightWindow, leafOffsetC, markers, onMarkerClick }) => {
  const theme = useTheme();
  const [metric, setMetric] = useState<RiskMetric>("vpd");
  const [range, setRange] = useState<RangeKey>("24h");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const spec = METRICS.find((m) => m.key === metric)!;
  const win = useMemo(() => {
    const now = new Date();
    const r = RANGES.find((x) => x.value === range)!;
    const end = range === "custom" && to ? new Date(to) : now;
    const start = range === "custom" && from ? new Date(from) : range === "grow" ? new Date(createdAt) : new Date(end.getTime() - (r.hours ?? 24) * 3600_000);
    return { start, end, buckets: r.buckets };
  }, [range, from, to, createdAt]);
  const history = useAreaHistory(areaId, { from: win.start.toISOString(), to: win.end.toISOString(), buckets: win.buckets });
  const dayTargets = ctx.day;
  const splitByLight = !!lightWindow && !!dayTargets;
  const intervals = useMemo(() => (lightWindow ? lightIntervals(win.start.getTime(), win.end.getTime(), lightWindow) : { day: [], night: [] }),
    [lightWindow, win.start, win.end]);
  const data = (history.data?.buckets ?? []).map((b) => {
    const r = b.readings[metric];
    const time = new Date(b.start).getTime();
    const at = new Date(time);
    const isNight = !!lightWindow && !insideWindow(at.getHours() * 60 + at.getMinutes(), lightWindow);
    const temp = b.readings.temperature?.avg;
    const cap = metric === "humidity" && isNight && dayTargets && temp != null ? dewCapAt(temp, dayTargets, leafOffsetC) : null;
    return { time, avg: r?.avg ?? null, span: r ? [r.min, r.max] : null, cap };
  });
  const hasData = data.some((d) => d.avg !== null);
  const [lo, hi] = bandOf(metric, splitByLight ? dayTargets : ctx.active);
  const nightBand = metric === "temperature" && splitByLight ? ctx.nightTemp : null;
  const limits = riskLimits(metric, ctx.active);
  const values = data.flatMap((d) => (d.avg === null ? [] : [d.avg, ...(d.cap == null ? [] : [d.cap])]));
  const domain: [number, number] = [
    Math.min(limits.min.value, ...(values.length ? [Math.min(...values)] : []), ...(nightBand?.min != null ? [nightBand.min] : [])) - (metric === "vpd" ? 0.1 : 1),
    Math.max(limits.max.value, ...(values.length ? [Math.max(...values)] : []), ...(nightBand?.max != null ? [nightBand.max] : [])) + (metric === "vpd" ? 0.1 : 1),
  ];
  const long = win.end.getTime() - win.start.getTime() > 36 * 3600_000;
  const tick = (t: number) => new Date(t).toLocaleString([], long ? { day: "numeric", month: "short" } : { hour: "2-digit", minute: "2-digit" });
  const inRange = markers.filter((e) => new Date(e.timestamp) >= win.start && new Date(e.timestamp) <= win.end);
  const color = theme.palette.primary.main;
  const risk = theme.palette.error.main;

  return (
    <Box>
      <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap alignItems="center" justifyContent="space-between" sx={{ mb: 1.5 }}>
        <ToggleButtonGroup size="small" exclusive value={metric} onChange={(_, v) => v && setMetric(v)} aria-label="Metric">
          {METRICS.map((m) => {
            const Icon = METRIC_ICONS[m.key];
            return <ToggleButton key={m.key} value={m.key}><Icon fontSize="small" sx={{ mr: 0.5 }} />{m.label}</ToggleButton>;
          })}
        </ToggleButtonGroup>
        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap justifyContent="flex-end">
          {range === "custom" && (
            <>
              <TextField size="small" type="datetime-local" label="From" value={from} onChange={(e) => setFrom(e.target.value)} InputLabelProps={{ shrink: true }} />
              <TextField size="small" type="datetime-local" label="To" value={to} onChange={(e) => setTo(e.target.value)} InputLabelProps={{ shrink: true }} />
            </>
          )}
          <Select size="small" value={range} onChange={(e) => setRange(e.target.value as RangeKey)} inputProps={{ "aria-label": "Time range" }} sx={{ minWidth: 170 }}
            startAdornment={<Schedule fontSize="small" sx={{ mr: 1, color: "text.secondary" }} />}>
            {RANGES.map((r) => <MenuItem key={r.value} value={r.value}>{r.label}</MenuItem>)}
          </Select>
        </Stack>
      </Stack>
      {history.isLoading ? <Box sx={{ display: "grid", placeItems: "center", height: 260 }}><CircularProgress /></Box>
        : history.error ? <Alert severity="error">Couldn't load the sensor history.</Alert>
          : !hasData ? (
            <Box sx={{ textAlign: "center", py: 6 }}>
              <Typography>No {spec.label.toLowerCase()} readings in this range.</Typography>
              <Typography variant="body2" color="text.secondary">Connect a sensor under “Sensors & appliances” and give it a few minutes.</Typography>
            </Box>
          ) : (
            <ResponsiveContainer width="100%" height={270}>
              <ComposedChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid stroke={theme.palette.divider} vertical={false} />
                <XAxis dataKey="time" type="number" scale="time" domain={[win.start.getTime(), win.end.getTime()]} tickFormatter={tick} stroke={theme.palette.text.secondary} fontSize={12} tickLine={false} />
                <YAxis domain={domain} stroke={theme.palette.text.secondary} fontSize={12} width={44} tickLine={false} axisLine={false} tickFormatter={(v) => `${Number(v).toFixed(metric === "vpd" ? 1 : 0)}`} />
                {splitByLight && intervals.night.map(([a, b], i) => <ReferenceArea key={`n${i}`} x1={a} x2={b} fill={NIGHT_SHADE} fillOpacity={0.55} ifOverflow="hidden" />)}
                {lo != null && hi != null && (splitByLight
                  ? intervals.day.map(([a, b], i) => <ReferenceArea key={`d${i}`} x1={a} x2={b} y1={lo} y2={hi} fill={color} fillOpacity={0.14} ifOverflow="extendDomain" />)
                  : <ReferenceArea y1={lo} y2={hi} fill={color} fillOpacity={0.14} ifOverflow="extendDomain" />)}
                {nightBand?.min != null && nightBand?.max != null && intervals.night.map(([a, b], i) => <ReferenceArea key={`nb${i}`} x1={a} x2={b} y1={nightBand.min as number} y2={nightBand.max as number} fill={NIGHT_LINE} fillOpacity={0.28} stroke={NIGHT_LINE} strokeOpacity={0.7} ifOverflow="extendDomain" />)}
                {[limits.min, limits.max].map((l, i) => (
                  <ReferenceLine key={i} y={l.value} stroke={risk} strokeDasharray="5 4" label={{ value: `${l.value}${spec.unit.trim() === "" ? "" : spec.unit}`, fill: risk, fontSize: 11, position: i ? "insideTopRight" : "insideBottomRight" }} />
                ))}
                {inRange.map((e) => <ReferenceLine key={e.id} x={new Date(e.timestamp).getTime()} stroke={theme.palette.warning.main} strokeDasharray="3 3" onClick={() => onMarkerClick(e.id)} style={{ cursor: "pointer" }} />)}
                <Area dataKey="span" stroke="none" fill={color} fillOpacity={0.12} connectNulls isAnimationActive={false} />
                {metric === "humidity" && splitByLight && <Line dataKey="cap" stroke={NIGHT_LINE} strokeWidth={2} strokeDasharray="6 3" dot={false} connectNulls={false} isAnimationActive={false} />}
                <Line dataKey="avg" stroke={color} strokeWidth={2} dot={false} connectNulls isAnimationActive={false} />
                <Tooltip
                  contentStyle={{ background: theme.palette.background.paper, border: `1px solid ${theme.palette.divider}`, borderRadius: 8 }}
                  labelFormatter={(t) => new Date(t as number).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}
                  formatter={(v: unknown, name) => name === "span" && Array.isArray(v) ? [`${(v[0] as number).toFixed(spec.digits)} – ${(v[1] as number).toFixed(spec.digits)}${spec.unit}`, "Range"] : [`${Number(v).toFixed(spec.digits)}${spec.unit}`, "Average"]} />
              </ComposedChart>
            </ResponsiveContainer>
          )}
      <Stack direction="row" spacing={2} sx={{ mt: 0.5 }} flexWrap="wrap" useFlexGap>
        <Typography variant="caption" color="text.secondary"><Box component="span" sx={{ display: "inline-block", width: 10, height: 10, bgcolor: "primary.main", opacity: 0.3, borderRadius: 0.5, mr: 0.5 }} />{splitByLight ? "Day target" : "Target for current phase"}</Typography>
        {splitByLight && <Typography variant="caption" color="text.secondary"><Box component="span" sx={{ display: "inline-block", width: 10, height: 10, bgcolor: NIGHT_SHADE, border: `1px solid ${NIGHT_LINE}`, borderRadius: 0.5, mr: 0.5 }} />Night (lights off){metric === "temperature" ? ": temperature band" : metric === "humidity" ? ": dew limit" : ": not enforced"}</Typography>}
        <Typography variant="caption" color="text.secondary"><Box component="span" sx={{ display: "inline-block", width: 14, borderTop: "2px dashed", borderColor: "error.main", mr: 0.5, verticalAlign: "middle" }} />Research limit</Typography>
        {inRange.length > 0 && <Typography variant="caption" color="text.secondary"><Box component="span" sx={{ display: "inline-block", width: 14, borderTop: "2px dashed", borderColor: "warning.main", mr: 0.5, verticalAlign: "middle" }} />Logged entry (click to open)</Typography>}
      </Stack>
    </Box>
  );
};

type Row = { key: string; at: number; icon: React.ReactNode; title: string; detail?: string; count?: number; event?: AreaEvent };

const reasonText = (log: ActionLog): string | undefined => {
  const r = log.reason ?? "";
  if (log.source === "manual") return "Switched by you";
  if (r === "failsafe") return "Fail-safe: Home Assistant or a sensor was unavailable";
  if (r === "manual-expired") return "Manual override ended";
  if (/light schedule/i.test(r)) return "Following the light schedule";
  if (/stage 1 ventilation/i.test(r)) return "Letting the fan work first";
  if (/dehumidifier assists|bottomed/i.test(r)) return r.split(";")[0];
  if (/ventilation helps humidity/i.test(r)) return "Bringing in drier air";
  if (/ventilation helps temperature/i.test(r)) return "Bringing in cooler air";
  if (/outside target/i.test(r)) return "Humidity outside its target band";
  if (/PID/i.test(r)) return "PID control";
  return r.split(";")[0] || undefined;
};

const buildRows = (logs: ActionLog[], events: AreaEvent[]): Row[] => {
  const rows: Row[] = [];
  const sorted = [...logs].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
  for (const log of sorted) {
    const prev = rows[rows.length - 1];
    const Icon = ACTUATOR_ICONS[log.role];
    const key = `${log.role}-${log.action}-${reasonText(log)}`;
    if (prev && prev.key.startsWith("log:") && prev.key.slice(4) === key && prev.at - +new Date(log.createdAt) < 30 * 60_000) {
      prev.count = (prev.count ?? 1) + 1;
      continue;
    }
    rows.push({ key: `log:${key}`, at: +new Date(log.createdAt), icon: <Icon fontSize="small" />, title: `${ACTUATOR_LABELS[log.role]} turned ${log.action}`, detail: reasonText(log), count: 1 });
  }
  for (const e of events) {
    const Icon = AREA_EVENT_ICONS[e.type];
    rows.push({ key: `event:${e.id}`, at: +new Date(e.timestamp), icon: <Icon fontSize="small" sx={{ color: AREA_EVENT_META[e.type].color }} />, title: e.title, detail: e.notes || undefined, event: e });
  }
  return rows.sort((a, b) => b.at - a.at);
};

const Activity: React.FC<{ areaId: number; events: AreaEvent[]; onEventClick: (e: AreaEvent) => void }> = ({ areaId, events, onEventClick }) => {
  const logs = useAreaActionLog(areaId);
  const [shown, setShown] = useState(8);
  const rows = useMemo(() => buildRows(logs.data ?? [], events), [logs.data, events]);
  if (logs.isLoading) return <Box sx={{ display: "grid", placeItems: "center", py: 4 }}><CircularProgress size={24} /></Box>;
  return (
    <Box>
      {rows.length === 0 ? <Typography variant="body2" color="text.secondary">Nothing yet. When GrowFlow switches an appliance or you add a note, it shows up here.</Typography> : (
        <Stack spacing={0.5}>
          {rows.slice(0, shown).map((r) => (
            <Stack key={r.key + r.at} direction="row" spacing={1.5} alignItems="flex-start" onClick={r.event ? () => onEventClick(r.event!) : undefined}
              sx={{ py: 0.75, px: 1, borderRadius: 1.5, cursor: r.event ? "pointer" : "default", "&:hover": r.event ? { bgcolor: "action.hover" } : undefined }}>
              <Box sx={{ color: "text.secondary", display: "flex", mt: 0.25 }}>{r.icon}</Box>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="body2" fontWeight={600}>{r.title}{r.count && r.count > 1 ? <Typography component="span" variant="caption" color="text.secondary"> · repeated {r.count}×</Typography> : null}</Typography>
                {r.detail && <Typography variant="caption" color="text.secondary" component="div">{r.detail}</Typography>}
              </Box>
              <MuiTooltip title={new Date(r.at).toLocaleString()}>
                <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: "nowrap" }}>{formatDistanceToNowStrict(r.at, { addSuffix: true })}</Typography>
              </MuiTooltip>
            </Stack>
          ))}
          {rows.length > shown && <Button size="small" onClick={() => setShown(shown + 12)} sx={{ alignSelf: "flex-start" }}>Show more</Button>}
        </Stack>
      )}
    </Box>
  );
};

interface PanelProps {
  areaId: number;
  createdAt: string;
  ctx: TargetContext;
  lightWindow: LightWindow | null;
  leafOffsetC: number;
  events?: AreaEvent[];
  onLogEvent: () => void;
  onEventClick?: (e: AreaEvent) => void;
  markers?: Marker[];
  onMarkerClick?: (id: number) => void;
  showActivity?: boolean;
  logLabel?: string;
}

const AreaHistoryPanel: React.FC<PanelProps> = ({ areaId, createdAt, ctx, lightWindow, leafOffsetC, events = [], onLogEvent, onEventClick = () => undefined, markers, onMarkerClick, showActivity = true, logLabel = "Add note" }) => {
  const [tab, setTab] = useState<"trends" | "activity">("trends");
  const lineMarkers = markers ?? events.filter((e) => e.type !== "environment");
  return (
    <Paper sx={{ p: 2.5 }}>
      <Stack direction="row" alignItems="center" sx={{ mb: 1 }}>
        <Typography variant="h6" sx={{ flex: 1 }}>History</Typography>
        <Button size="small" variant="outlined" startIcon={<Add />} onClick={onLogEvent}>{logLabel}</Button>
      </Stack>
      {showActivity && (
        <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2, minHeight: 36, "& .MuiTab-root": { minHeight: 36, py: 0 } }}>
          <Tab value="trends" label="Trends" />
          <Tab value="activity" label="Activity" />
        </Tabs>
      )}
      {tab === "trends" || !showActivity
        ? <Trends areaId={areaId} createdAt={createdAt} ctx={ctx} lightWindow={lightWindow} leafOffsetC={leafOffsetC} markers={lineMarkers} onMarkerClick={(id) => { const e = events.find((x) => x.id === id); if (onMarkerClick) onMarkerClick(id); else if (e) onEventClick(e); }} />
        : <Activity areaId={areaId} events={events} onEventClick={onEventClick} />}
    </Paper>
  );
};

export default AreaHistoryPanel;
