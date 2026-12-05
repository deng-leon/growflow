import React from "react";
import { Box, Chip, IconButton, Stack, Tooltip, Typography, alpha } from "@mui/material";
import { InfoOutlined, NightsStay, LightMode, WaterDrop } from "@mui/icons-material";
import { DEW_LEAD_MINUTES, DEW_MARGIN_C, DEW_TAIL_MINUTES, TargetContext, applyNightTargets, hasNightTargets } from "../../utils/targetContext";

const range = (min?: number | null, max?: number | null, unit = "") =>
  min != null && max != null ? `${min}–${max}${unit}` : max != null ? `≤ ${max}${unit}` : min != null ? `≥ ${min}${unit}` : "—";

const Cell: React.FC<{ active?: boolean; head?: boolean; muted?: boolean; children: React.ReactNode }> = ({ active, head, muted, children }) => (
  <Box sx={(theme) => ({
    px: 1.25, py: 0.9, bgcolor: active ? alpha(theme.palette.primary.main, 0.12) : "transparent",
    fontWeight: head || active ? 700 : 500, color: muted ? "text.secondary" : "text.primary", fontSize: "0.875rem",
  })}>{children}</Box>
);

const TargetsTable: React.FC<{ ctx: TargetContext }> = ({ ctx }) => {
  const { day, active, guard, dewCap, capped } = ctx;
  if (!day) return null;
  const night = applyNightTargets(day);
  const hasNight = hasNightTargets(day);
  const isNight = guard === "night";
  const status = isNight ? "Night targets active" : guard === "transition" ? "Day targets · dew guard on (lights changing)" : "Day targets active";

  return (
    <Box sx={{ mt: 2 }}>
      <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 0.75 }}>
        <Typography variant="subtitle2" fontWeight={700}>Targets</Typography>
        <Chip size="small" color={isNight ? "secondary" : "primary"} variant="outlined" icon={isNight ? <NightsStay /> : <LightMode />} label={status} />
        <Tooltip arrow placement="top" title={
          <Box sx={{ p: 0.5 }}>
            <Typography variant="caption" component="div" sx={{ mb: 0.75 }}>
              <b>Why different at night</b><br />
              Lights-off runs 3–6 °C cooler. At night only temperature and the dew guard are monitored: the daytime RH band and VPD corridor are not enforced because the stomata are mostly closed, so the dew point is what matters.
            </Typography>
            <Typography variant="caption" component="div" sx={{ mb: 0.75 }}>
              <b>Why a dew guard</b><br />
              Cooler air holds less water: 26 °C at 60 % RH becomes about 86 % at 20 °C, and condensation on buds feeds bud rot. GrowFlow dries the air before lights-off and keeps the leaf {DEW_MARGIN_C} °C above the dew point.
            </Typography>
            <Typography variant="caption" component="div">Sources: GenetixBay (climate and humidity guides), Vivosun (grow tent guide), Biology Insights (night VPD, bud rot).</Typography>
          </Box>
        }>
          <IconButton size="small" aria-label="Why these targets"><InfoOutlined fontSize="small" /></IconButton>
        </Tooltip>
      </Stack>

      <Box sx={{ display: "grid", gridTemplateColumns: "minmax(90px, 1fr) 1fr 1fr", border: 1, borderColor: "divider", borderRadius: 1.5, overflow: "hidden", "& > *": { borderBottom: 1, borderColor: "divider" }, "& > *:nth-last-child(-n+3)": { borderBottom: 0 } }}>
        <Cell head muted>&nbsp;</Cell>
        <Cell head active={!isNight}>Day</Cell>
        <Cell head active={isNight}>Night</Cell>

        <Cell muted>Temperature</Cell>
        <Cell active={!isNight}>{range(day.tempMin, day.tempMax, " °C")}</Cell>
        <Cell active={isNight}>{range(night.tempMin, night.tempMax, " °C")}</Cell>

        <Cell muted>Humidity</Cell>
        <Cell active={!isNight}>{range(day.humidityMin, day.humidityMax, " %")}</Cell>
        <Cell active={isNight}>{isNight && dewCap !== null ? `dew limit ≤ ${dewCap.toFixed(0)} %` : "dew guard only"}</Cell>

        <Cell muted>VPD</Cell>
        <Cell active={!isNight}>{range(day.vpdMin, day.vpdMax, " kPa")}</Cell>
        <Cell active={isNight} muted>not enforced</Cell>
      </Box>
      {!hasNight && <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>This phase has no separate lights-off temperature, so the day temperature applies at night.</Typography>}

      <Stack direction="row" spacing={1} alignItems="flex-start" sx={{ mt: 1.25, color: guard ? "text.primary" : "text.secondary" }}>
        <WaterDrop sx={{ fontSize: 18, mt: 0.15, color: guard ? "primary.main" : "text.disabled" }} />
        <Typography variant="body2">
          <b>Dew guard</b> keeps the leaf {DEW_MARGIN_C} °C above the dew point, assuming it can fall to the night minimum. It runs {DEW_LEAD_MINUTES} min before lights-off, all night and {DEW_TAIL_MINUTES} min after lights-on.{" "}
          {guard
            ? dewCap !== null
              ? isNight
                ? <>Now active: humidity is kept under <b>{dewCap.toFixed(0)} %</b>, the only humidity rule at night.</>
                : capped
                  ? <>Limiting now: humidity is held to <b>{dewCap.toFixed(0)} %</b>, lower than your target, because the leaf could fall to the night minimum.</>
                  : <>Limit {dewCap.toFixed(0)} %, not limiting now because your {active?.humidityMax} % target is lower.</>
              : "Active now."
            : "Not active right now."}
        </Typography>
      </Stack>
    </Box>
  );
};

export default TargetsTable;
