import React from "react";
import { Box, Stack, Typography } from "@mui/material";
import { PhaseEnvTargets } from "../../types/models";
import { AreaReadings } from "../../utils/areaReadings";
import { beyondRisk, RiskMetric } from "../../utils/climateRisk";
import { scoreDimension } from "../../utils/plantEnvironment";
import { METRIC_ICONS } from "./areaIcons";
import { specFor, useTone } from "./GlanceCards";

const METRICS: RiskMetric[] = ["temperature", "humidity", "vpd"];

const MiniMetrics: React.FC<{ readings: AreaReadings; targets: PhaseEnvTargets | null }> = ({ readings, targets }) => {
  const toneColor = useTone();
  return (
    <Box sx={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 1 }}>
      {METRICS.map((metric) => {
        const spec = specFor(metric, targets);
        const { value, stale } = readings[metric];
        const score = scoreDimension(value, spec.min, spec.max, spec.unit, spec.noun);
        const danger = beyondRisk(metric, value, targets);
        const tone = value == null || stale ? "idle" : danger || score.severity === "error" ? "error" : score.severity === "warn" ? "warn" : spec.min == null && spec.max == null ? "idle" : "ok";
        const text = value == null ? "No reading" : stale ? "Not updating" : danger ? "Past safe limit" : spec.min == null && spec.max == null ? "" : score.status === "ok" ? "In range" : score.status === "high" ? "Too high" : "Too low";
        const Icon = METRIC_ICONS[metric];
        return (
          <Box key={metric} sx={{ minWidth: 0 }}>
            <Stack direction="row" spacing={0.5} alignItems="center" sx={{ color: "text.secondary" }}>
              <Icon sx={{ fontSize: 14 }} />
              <Typography variant="caption" noWrap>{spec.label}</Typography>
            </Stack>
            <Typography sx={{ fontWeight: 700, fontSize: "1.1rem", lineHeight: 1.25, fontVariantNumeric: "tabular-nums" }}>
              {value == null ? "—" : value.toFixed(spec.digits)}
              {value != null && <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 0.4 }}>{spec.unit}</Typography>}
            </Typography>
            <Typography variant="caption" noWrap component="div" sx={{ color: toneColor(tone), fontWeight: 600 }}>{text}</Typography>
          </Box>
        );
      })}
    </Box>
  );
};

export default MiniMetrics;
