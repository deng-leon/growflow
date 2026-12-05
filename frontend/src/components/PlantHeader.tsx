import React, { useMemo } from "react";
import { Box, Button, Chip, IconButton, Stack, Tooltip, Typography } from "@mui/material";
import { Add, Edit, LocalFlorist } from "@mui/icons-material";
import { useNavigate } from "react-router-dom";
import { Plant } from "@/types/models";
import { createPlantTimeline } from "@/utils/PlantTimeline";
import { evaluatePlantHappiness, happinessColor } from "@/utils/plantEnvironment";
import { getLatestPhoto } from "@/utils/plantMedia";
import { AreaTypeIcon } from "./area/areaIcons";

interface PlantHeaderProps {
  plant: Plant;
  onEditClick: () => void;
  onLogClick: () => void;
}

const PlantHeader: React.FC<PlantHeaderProps> = ({ plant, onEditClick, onLogClick }) => {
  const navigate = useNavigate();
  const timeline = useMemo(() => createPlantTimeline(plant.phases || [], plant.events || []), [plant.phases, plant.events]);
  const rows = timeline.flatTimeline;
  const started = rows.find((r) => r.actualDate)?.actualDate;
  const day = started ? Math.max(1, Math.ceil((Date.now() - started.getTime()) / 86400000)) : 0;
  const happiness = useMemo(() => evaluatePlantHappiness(plant, plant.area ?? null), [plant]);
  const photo = getLatestPhoto(plant);

  return (
    <Stack spacing={1}>
      <Stack direction="row" alignItems="center" spacing={1.5}>
        <Box sx={{ width: 56, height: 56, borderRadius: 2, display: "grid", placeItems: "center", color: "primary.main", bgcolor: "action.selected", flexShrink: 0, overflow: "hidden" }}>
          {photo ? <Box component="img" src={photo} alt={plant.name} sx={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <LocalFlorist />}
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Stack direction="row" alignItems="center" spacing={0.5}>
            <Typography variant="h5" noWrap>{plant.name}</Typography>
            <Tooltip title="Edit plant"><IconButton onClick={onEditClick} size="small" aria-label="Edit plant"><Edit fontSize="small" /></IconButton></Tooltip>
          </Stack>
          <Stack direction="row" spacing={0.75} sx={{ mt: 0.5 }} flexWrap="wrap" useFlexGap>
            {plant.strain && <Chip size="small" label={plant.strain.name} />}
            <Chip size="small" variant="outlined" label={plant.sourceType === "clone" ? "Clone" : "Seed"} />
            {plant.area && (
              <Chip size="small" variant="outlined" clickable icon={<AreaTypeIcon type={plant.area.type} />} label={plant.area.name} onClick={() => navigate(`/area/${plant.area!.id}`)} />
            )}
            {happiness.overall !== "unknown" && <Chip size="small" variant="outlined" color={happinessColor(happiness.overall)} label={happiness.summary} />}
          </Stack>
        </Box>
        <Button variant="contained" startIcon={<Add />} onClick={onLogClick} sx={{ whiteSpace: "nowrap" }}>Log entry</Button>
      </Stack>
      {plant.notes && <Typography variant="body2" color="text.secondary">{plant.notes}</Typography>}
      {day > 0 && (
        <Typography variant="caption" color="text.secondary">
          Day {day} of the grow · {rows.filter((r) => r.isCompleted).length} of {rows.length} phases done
        </Typography>
      )}
    </Stack>
  );
};

export default PlantHeader;
