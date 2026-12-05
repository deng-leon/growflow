import React, { useMemo } from "react";
import { Box, Chip, CardActionArea, IconButton, LinearProgress, Paper, Stack, Tooltip, Typography } from "@mui/material";
import { DeleteOutline, LocalFlorist, Schedule } from "@mui/icons-material";
import { useNavigate } from "react-router-dom";
import { Plant } from "../../types/models";
import { useAreaActuatorBindings, useAreaSensorReadings } from "../../hooks/useAreas";
import { targetContext } from "../../utils/targetContext";
import { createPlantTimeline } from "../../utils/PlantTimeline";
import { resolveAreaTargets } from "../../utils/plantEnvironment";
import { resolveReadings } from "../../utils/areaReadings";
import { getLatestPhoto } from "../../utils/plantMedia";
import { AreaTypeIcon } from "../area/areaIcons";
import MiniMetrics from "../area/MiniMetrics";

const PlantCard: React.FC<{ plant: Plant; onDelete: (plant: Plant) => void }> = ({ plant, onDelete }) => {
  const navigate = useNavigate();
  const readings = useAreaSensorReadings(plant.areaId ?? undefined);
  const actuators = useAreaActuatorBindings(plant.areaId ?? undefined);
  const timeline = useMemo(() => createPlantTimeline(plant.phases || [], plant.events || []), [plant.phases, plant.events]);
  const { targets } = useMemo(() => resolveAreaTargets([plant]), [plant]);
  const rows = timeline.flatTimeline;
  const info = rows.find((r) => r.isCurrent);
  const started = rows.find((r) => r.actualDate)?.actualDate;
  const day = started ? Math.max(1, Math.ceil((Date.now() - started.getTime()) / 86400000)) : 0;
  const photo = getLatestPhoto(plant);
  const ready = timeline.canAdvanceToNextPhase();
  const values = resolveReadings(readings.data, plant.area?.leafOffsetC ?? -2);
  const ctx = targetContext(targets, actuators.data?.find((b) => b.role === "light"), values.temperature.value, plant.area?.leafOffsetC ?? -2);

  return (
    <Paper sx={{ height: "100%", display: "flex", flexDirection: "column", position: "relative", transition: "border-color 120ms ease", "&:hover": { borderColor: "primary.main" } }}>
      <CardActionArea onClick={() => navigate(`/plant/${plant.id}`)} sx={{ p: 2.25, flex: 1, borderRadius: 0, display: "flex", flexDirection: "column", alignItems: "stretch", justifyContent: "flex-start" }}>
        <Stack direction="row" spacing={1.5} alignItems="center">
          <Box sx={{ width: 48, height: 48, borderRadius: 1.5, bgcolor: "action.selected", color: "primary.main", display: "grid", placeItems: "center", flexShrink: 0, overflow: "hidden" }}>
            {photo ? <Box component="img" src={photo} alt={plant.name} sx={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <LocalFlorist />}
          </Box>
          <Box sx={{ flex: 1, minWidth: 0, pr: 4 }}>
            <Typography variant="h6" noWrap sx={{ lineHeight: 1.2 }}>{plant.name}</Typography>
            <Typography variant="caption" color="text.secondary" noWrap component="div">
              {plant.strain?.name ?? "No strain"} · {plant.sourceType === "clone" ? "Clone" : "Seed"}{day ? ` · day ${day}` : ""}
            </Typography>
          </Box>
        </Stack>

        <Box sx={{ mt: 2 }}>
          <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap" useFlexGap>
            <Typography fontWeight={700}>{info?.phase.name ?? "Not started"}</Typography>
            {ready && <Chip size="small" color="primary" icon={<Schedule />} label="Ready to advance" />}
          </Stack>
          {info && (
            <>
              <LinearProgress variant="determinate" value={Math.min(100, info.progressPercentage)} color={info.isOverdue ? "warning" : "primary"} sx={{ mt: 0.75, height: 5, borderRadius: 3 }} />
              <Typography variant="caption" color="text.secondary">Day {info.daysElapsed} of {info.phase.durationMin}–{info.phase.durationMax}</Typography>
            </>
          )}
        </Box>

        <Box sx={{ mt: 2, flex: 1 }}>
          {plant.areaId && values.connected ? (
            <MiniMetrics readings={values} targets={ctx.active} />
          ) : (
            <Typography variant="body2" color="text.secondary">{plant.areaId ? "No live climate yet." : "Place this plant in an area to see its climate."}</Typography>
          )}
        </Box>

        <Stack direction="row" spacing={0.75} sx={{ mt: 2 }}>
          {plant.area ? <Chip size="small" variant="outlined" icon={<AreaTypeIcon type={plant.area.type} />} label={plant.area.name} /> : <Chip size="small" variant="outlined" label="No area" />}
          {!plant.isActive && <Chip size="small" label="Inactive" />}
        </Stack>
      </CardActionArea>
      <Tooltip title="Delete plant">
        <IconButton size="small" aria-label={`Delete ${plant.name}`} onClick={() => onDelete(plant)} sx={{ position: "absolute", top: 10, right: 10 }}><DeleteOutline fontSize="small" /></IconButton>
      </Tooltip>
    </Paper>
  );
};

export default PlantCard;
