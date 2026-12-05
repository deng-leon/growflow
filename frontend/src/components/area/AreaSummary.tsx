import React, { useMemo } from "react";
import { Box, Chip, Stack, Typography } from "@mui/material";
import { LightMode, NightsStay, Sensors } from "@mui/icons-material";
import { GrowArea, Plant } from "../../types/models";
import { useAreaActuatorBindings, useAreaSensorReadings } from "../../hooks/useAreas";
import { resolveAreaTargets } from "../../utils/plantEnvironment";
import { resolveReadings } from "../../utils/areaReadings";
import { targetContext } from "../../utils/targetContext";
import MiniMetrics from "./MiniMetrics";
import { lightPlan } from "./GlanceCards";

const AreaSummary: React.FC<{ area: GrowArea; plants: Plant[] }> = ({ area, plants }) => {
  const readings = useAreaSensorReadings(area.id);
  const actuators = useAreaActuatorBindings(area.id);
  const { groups, targets } = useMemo(() => resolveAreaTargets(plants), [plants]);
  const values = resolveReadings(readings.data, area.leafOffsetC ?? -2);
  const light = actuators.data?.find((b) => b.role === "light");
  const plan = lightPlan(light?.lightOnTime ?? null, light?.lightOffTime ?? null);
  const ctx = targetContext(targets, light, values.temperature.value, area.leafOffsetC ?? -2);
  const lightKnown = light && (light.state === "on" || light.state === "off");

  return (
    <Stack spacing={1.5} sx={{ mt: 1.75 }}>
      {groups.length > 0 && (
        <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
          {groups.map((g) => <Chip key={g.key} size="small" label={`${g.name}${groups.length > 1 || g.plants.length > 1 ? ` · ${g.plants.length}` : ""}`} />)}
        </Stack>
      )}
      {values.connected ? (
        <MiniMetrics readings={values} targets={ctx.active} />
      ) : (
        <Stack direction="row" spacing={1} alignItems="center" sx={{ color: "text.secondary" }}>
          <Sensors fontSize="small" />
          <Typography variant="body2">Connect a temperature and humidity sensor to see live climate here.</Typography>
        </Stack>
      )}
      {lightKnown && (
        <Stack direction="row" spacing={0.75} alignItems="center" sx={{ color: "text.secondary" }}>
          {light!.state === "on" ? <LightMode sx={{ fontSize: 16, color: "warning.main" }} /> : <NightsStay sx={{ fontSize: 16 }} />}
          <Typography variant="caption">
            Light {light!.state}{plan ? ` · ${plan.nextLabel.toLowerCase()}` : ""}
          </Typography>
        </Stack>
      )}
      <Box />
    </Stack>
  );
};

export default AreaSummary;
