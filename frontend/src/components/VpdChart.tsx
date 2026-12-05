import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Box, Chip, IconButton, Stack, Tooltip, Typography, useTheme } from "@mui/material";
import { InfoOutlined } from "@mui/icons-material";
import { AreaSensorReading, PhaseEnvTargets } from "../types/models";
import { riskLimits } from "../utils/climateRisk";
import { calculateVPD, classifyVPD, relativeHumidityForVPD, VPD_ZONE_COLORS } from "../utils/vpd";

const TEMP_MIN = 15;
const TEMP_MAX = 35;
const RH_MIN = 20;
const RH_MAX = 100;
const PAD = { left: 44, right: 12, top: 12, bottom: 34 };

export interface VpdChartProps {
  leafOffsetC: number;
  targets: PhaseEnvTargets | null;
  night?: NightView | null;
  readings?: AreaSensorReading[];
}

// Lights-off view: only the night temperature band and the dew limit are monitored.
export interface NightView {
  tempMin: number | null;
  tempMax: number | null;
  dewCapAt: (temperatureC: number) => number;
}

const NIGHT_LINE = "#4da3ff";
const NIGHT_SHADE = "#0a1a4a";

const useWidth = () => {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(280, Math.round(entry.contentRect.width))));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
};

const VpdChart: React.FC<VpdChartProps> = ({ leafOffsetC, targets, night, readings = [] }) => {
  const theme = useTheme();
  const [ref, width] = useWidth();
  const height = Math.round(Math.min(380, Math.max(250, width * 0.56)));
  const plotW = width - PAD.left - PAD.right;
  const plotH = height - PAD.top - PAD.bottom;
  const x = (t: number) => PAD.left + ((Math.min(TEMP_MAX, Math.max(TEMP_MIN, t)) - TEMP_MIN) / (TEMP_MAX - TEMP_MIN)) * plotW;
  const y = (rh: number) => PAD.top + ((RH_MAX - Math.min(RH_MAX, Math.max(RH_MIN, rh))) / (RH_MAX - RH_MIN)) * plotH;

  const temperature = readings.find((r) => r.role === "temperature")?.value ?? null;
  const humidity = readings.find((r) => r.role === "humidity")?.value ?? null;
  const liveVpd = temperature != null && humidity != null ? calculateVPD(temperature, humidity, leafOffsetC) : null;

  const limits = [["Temperature", "°C", riskLimits("temperature", targets)], ["Humidity", " % RH", riskLimits("humidity", targets)], ["VPD", " kPa", riskLimits("vpd", targets)]] as const;

  const corridor = night ? null : targets;
  const nightMin = night?.tempMin ?? TEMP_MIN;
  const nightMax = night?.tempMax ?? TEMP_MAX;
  const capPoints = night ? Array.from({ length: 41 }, (_, i) => {
    const t = nightMin + (i / 40) * (nightMax - nightMin);
    return [x(t), y(night.dewCapAt(t))] as const;
  }) : [];

  const cells = useMemo(() => {
    const columns = 24;
    const rows = 18;
    return Array.from({ length: columns * rows }, (_, index) => {
      const column = index % columns;
      const row = Math.floor(index / columns);
      const temp = TEMP_MIN + ((column + 0.5) / columns) * (TEMP_MAX - TEMP_MIN);
      const rh = RH_MAX - ((row + 0.5) / rows) * (RH_MAX - RH_MIN);
      return {
        x: PAD.left + (column / columns) * plotW,
        y: PAD.top + (row / rows) * plotH,
        width: plotW / columns + 0.5,
        height: plotH / rows + 0.5,
        fill: VPD_ZONE_COLORS[classifyVPD(calculateVPD(temp, rh, leafOffsetC))],
      };
    });
  }, [leafOffsetC, plotW, plotH]);

  const contour = (vpd: number) => Array.from({ length: 41 }, (_, i) => {
    const temp = TEMP_MIN + (i / 40) * (TEMP_MAX - TEMP_MIN);
    return `${x(temp)},${y(relativeHumidityForVPD(temp, vpd, leafOffsetC))}`;
  }).join(" ");

  const dotX = x(temperature ?? 25);
  const dotY = y(humidity ?? 60);
  const labelLeft = dotX > PAD.left + plotW * 0.62;
  const axis = theme.palette.text.secondary;

  return (
    <Box>
      <Box ref={ref} sx={{ borderRadius: 1.5, overflow: "hidden", bgcolor: "background.default", border: 1, borderColor: "divider" }}>
        <svg viewBox={`0 0 ${width} ${height}`} width="100%" height={height} role="img"
          aria-label="Temperature and humidity chart with VPD zones and the target VPD corridor" style={{ display: "block" }}>
          {cells.map((cell, index) => <rect key={index} {...cell} opacity={0.82} />)}
          {corridor?.vpdMin != null && <polyline points={contour(corridor.vpdMin)} fill="none" stroke="#fff" strokeWidth={2} strokeDasharray="7 4" />}
          {corridor?.vpdMax != null && <polyline points={contour(corridor.vpdMax)} fill="none" stroke="#fff" strokeWidth={2} strokeDasharray="7 4" />}
          {night && (
            <g>
              <rect x={PAD.left} y={PAD.top} width={Math.max(0, x(nightMin) - PAD.left)} height={plotH} fill={NIGHT_SHADE} fillOpacity={0.62} />
              <rect x={x(nightMax)} y={PAD.top} width={Math.max(0, PAD.left + plotW - x(nightMax))} height={plotH} fill={NIGHT_SHADE} fillOpacity={0.62} />
              <path d={`M${capPoints.map(([px, py]) => `${px},${py}`).join("L")}L${x(nightMax)},${PAD.top}L${x(nightMin)},${PAD.top}Z`} fill={NIGHT_SHADE} fillOpacity={0.62} />
              <line x1={x(nightMin)} x2={x(nightMin)} y1={PAD.top} y2={PAD.top + plotH} stroke={NIGHT_LINE} strokeWidth={2} />
              <line x1={x(nightMax)} x2={x(nightMax)} y1={PAD.top} y2={PAD.top + plotH} stroke={NIGHT_LINE} strokeWidth={2} />
              <polyline points={capPoints.map(([px, py]) => `${px},${py}`).join(" ")} fill="none" stroke={NIGHT_LINE} strokeWidth={2.5} />
              <text x={x(nightMax) - 6} y={capPoints[capPoints.length - 1][1] - 6} textAnchor="end" fontSize={11} fontWeight={700} fill="#fff" stroke={NIGHT_SHADE} strokeWidth={3} paintOrder="stroke">dew limit</text>
              <text x={x(nightMin) + 5} y={PAD.top + plotH - 6} fontSize={11} fontWeight={700} fill="#fff" stroke={NIGHT_SHADE} strokeWidth={3} paintOrder="stroke">{night.tempMin ?? ""}°C</text>
              <text x={x(nightMax) - 5} y={PAD.top + plotH - 6} textAnchor="end" fontSize={11} fontWeight={700} fill="#fff" stroke={NIGHT_SHADE} strokeWidth={3} paintOrder="stroke">{night.tempMax ?? ""}°C</text>
            </g>
          )}
          {temperature != null && (
            <g>
              <circle cx={dotX} cy={dotY} r={8} fill="#fff" stroke="#111" strokeWidth={2} />
              <circle cx={dotX} cy={dotY} r={2.5} fill="#111" />
              <text x={dotX + (labelLeft ? -13 : 13)} y={dotY + 4} textAnchor={labelLeft ? "end" : "start"} fontSize={12} fontWeight={700}
                fill="#fff" stroke="#111" strokeWidth={3} paintOrder="stroke">{temperature.toFixed(1)}°C · {humidity?.toFixed(0)}%</text>
            </g>
          )}
          {[15, 20, 25, 30, 35].map((t) => <text key={t} x={x(t)} y={height - 12} fill={axis} fontSize={11} textAnchor="middle">{t}°C</text>)}
          {[20, 40, 60, 80, 100].map((rh) => <text key={rh} x={PAD.left - 7} y={y(rh) + 4} fill={axis} fontSize={11} textAnchor="end">{rh}%</text>)}
        </svg>
      </Box>
      <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mt: 1.25 }}>
        <Legend swatch={<Swatch border={night ? NIGHT_LINE : "#fff"} dashed={!night} fill={night ? NIGHT_SHADE : undefined} />} label={night ? "Night: temperature band and dew limit (VPD not enforced)" : corridor?.vpdMin != null ? `Target VPD ${corridor.vpdMin}–${corridor.vpdMax} kPa` : "VPD corridor"} />
        {liveVpd != null && <Chip size="small" variant="outlined" label={`Now ${liveVpd.toFixed(2)} kPa`} />}
        <Tooltip arrow placement="top" title={
          <Box sx={{ p: 0.5 }}>
            <Typography variant="caption" component="div" sx={{ fontWeight: 700, mb: 0.75 }}>Research limits for this phase</Typography>
            {limits.map(([name, unit, l]) => (
              <Typography key={name} variant="caption" component="div" sx={{ mb: 0.75 }}>
                <b>{name} {l.min.value}–{l.max.value}{unit}</b><br />{l.min.why}<br />{l.max.why}
              </Typography>
            ))}
          </Box>
        }>
          <IconButton size="small" aria-label="About the research limits"><InfoOutlined fontSize="small" /></IconButton>
        </Tooltip>
      </Stack>
      <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
        Background: under 0.4 kPa under-transpiration · 0.4–0.8 propagation · 0.8–1.2 vegetative · 1.2–1.6 flowering · over 1.6 danger (leaf {leafOffsetC > 0 ? "+" : ""}{leafOffsetC} °C).
      </Typography>
    </Box>
  );
};

const Legend: React.FC<{ swatch: React.ReactNode; label: string }> = ({ swatch, label }) => (
  <Stack direction="row" spacing={0.75} alignItems="center">
    {swatch}
    <Typography variant="caption" color="text.secondary">{label}</Typography>
  </Stack>
);

const Swatch: React.FC<{ border: string; fill?: string; dashed?: boolean }> = ({ border, fill, dashed }) => (
  <Box sx={{ width: 16, height: 12, borderRadius: 0.5, border: `2px ${dashed ? "dashed" : "solid"} ${border}`, bgcolor: fill ?? "transparent", boxSizing: "border-box",
    filter: border === "#fff" ? "drop-shadow(0 0 1px rgba(0,0,0,0.6))" : undefined }} />
);

export default VpdChart;
