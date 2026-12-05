import React, { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  Alert, Box, Button, Checkbox, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel,
  IconButton, Menu, MenuItem, Paper, Stack, Typography, ListItemIcon,
} from "@mui/material";
import { Delete, Edit, FlashOn, LocalFlorist, MoreVert, SwapHoriz, Lightbulb } from "@mui/icons-material";
import {
  useArea, useUpdateArea, useDeleteArea, useCreateAreaEvent, useUpdateAreaEvent, useDeleteAreaEvent, useFlipArea,
  useAreaSensorReadings, useAreaActuatorBindings,
} from "../hooks/useAreas";
import CreateAreaDialog, { LIGHT_SCHEDULE_PRESETS } from "../components/CreateAreaDialog";
import EnvironmentEventDialog from "../components/EnvironmentEventDialog";
import VpdChart from "../components/VpdChart";
import GlanceCards from "../components/area/GlanceCards";
import PlantPhases from "../components/area/PlantPhases";
import AreaHistoryPanel from "../components/area/AreaHistoryPanel";
import TargetsTable from "../components/area/TargetsTable";
import { dewCapAt, lightWindowOf, targetContext } from "../utils/targetContext";
import Appliances from "../components/area/Appliances";
import { AreaTypeIcon } from "../components/area/areaIcons";
import { AreaEvent, CreateAreaEventRequest, CreateAreaRequest, Plant } from "../types/models";
import { resolveAreaTargets } from "../utils/plantEnvironment";
import { calculateVPD } from "../utils/vpd";

const AreaDetail: React.FC = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const areaId = id ? parseInt(id) : 0;

  const { data: area, isLoading, error } = useArea(areaId);
  const updateArea = useUpdateArea();
  const deleteArea = useDeleteArea();
  const createEvent = useCreateAreaEvent();
  const updateEvent = useUpdateAreaEvent();
  const deleteEvent = useDeleteAreaEvent();
  const flipArea = useFlipArea();
  const sensorReadings = useAreaSensorReadings(areaId);
  const actuators = useAreaActuatorBindings(areaId);

  const [eventDialog, setEventDialog] = useState<{ open: boolean; event: AreaEvent | null }>({ open: false, event: null });
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [menuAnchor, setMenuAnchor] = useState<null | HTMLElement>(null);
  const [flipDialog, setFlipDialog] = useState<{ open: boolean; newSchedule: string }>({ open: false, newSchedule: "12/12" });
  const [transitionPlants, setTransitionPlants] = useState(true);

  const events: AreaEvent[] = useMemo(() => area?.events ?? [], [area?.events]);
  const plants: Plant[] = useMemo(() => area?.plants ?? [], [area?.plants]);
  const { targets, groups } = useMemo(() => resolveAreaTargets(plants), [plants]);
  const fallback = useMemo(() => {
    const data = events.find((e) => e.type === "environment")?.data;
    const temperature = data?.temperature_c ?? null;
    const humidity = data?.humidity_percent ?? null;
    return { temperature, humidity, vpd: temperature != null && humidity != null ? calculateVPD(temperature, humidity) : null };
  }, [events]);

  if (isLoading) return <Box display="flex" justifyContent="center" alignItems="center" minHeight={200}><CircularProgress /></Box>;
  if (error || !area) return <Alert severity="error">Failed to load area.</Alert>;

  const handleDeleteArea = async () => {
    if (!window.confirm(`Delete "${area.name}"? Plants will be unassigned but kept.`)) return;
    await deleteArea.mutateAsync(area.id);
    navigate("/areas");
  };
  const handleFlip = async () => {
    await flipArea.mutateAsync({ areaId: area.id, newSchedule: flipDialog.newSchedule, transitionPlants });
    setFlipDialog({ open: false, newSchedule: "12/12" });
  };

  const isVegSchedule = area.lightSchedule && parseInt(area.lightSchedule.split("/")[0] || "0") >= 16;
  const photoperiodPlants = plants.filter((p) => !p.strain || p.strain.type === "photoperiod");
  const lightBinding = actuators.data?.find((b) => b.role === "light");
  const openEvent = (event: AreaEvent | null) => setEventDialog({ open: true, event });
  const liveTemperature = sensorReadings.data?.find((r) => r.role === "temperature")?.value ?? fallback.temperature;
  const ctx = targetContext(targets, lightBinding, liveTemperature, area.leafOffsetC ?? -2);
  const nightView = ctx.guard === "night" && ctx.day ? { tempMin: ctx.nightTemp.min, tempMax: ctx.nightTemp.max, dewCapAt: (t: number) => dewCapAt(t, ctx.day!, area.leafOffsetC ?? -2) } : null;

  return (
    <Stack spacing={2.5} sx={{ pb: { xs: 10, md: 8 } }}>
      <Stack direction="row" alignItems="center" spacing={1.5}>
        <Box sx={{ width: 48, height: 48, borderRadius: 2, display: "grid", placeItems: "center", color: "primary.main", bgcolor: "action.selected", flexShrink: 0 }}>
          <AreaTypeIcon type={area.type} />
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="h5" noWrap>{area.name}</Typography>
          <Stack direction="row" spacing={0.75} sx={{ mt: 0.5 }} flexWrap="wrap" useFlexGap>
            <Chip size="small" label={area.type} sx={{ textTransform: "capitalize" }} />
            {area.lightSchedule && <Chip size="small" variant="outlined" icon={<Lightbulb />} label={`${area.lightSchedule} light`} />}
            <Chip size="small" variant="outlined" icon={<LocalFlorist />} label={`${plants.length} plant${plants.length === 1 ? "" : "s"}`} />
          </Stack>
        </Box>
        {isVegSchedule && photoperiodPlants.length > 0 && (
          <Button variant="contained" color="warning" startIcon={<FlashOn />} onClick={() => setFlipDialog({ open: true, newSchedule: "12/12" })}>Flip to 12/12</Button>
        )}
        <IconButton onClick={(e) => setMenuAnchor(e.currentTarget)} aria-label="Area options"><MoreVert /></IconButton>
      </Stack>
      {area.description && <Typography variant="body2" color="text.secondary" sx={{ mt: -1 }}>{area.description}</Typography>}

      <GlanceCards groups={groups} targets={ctx.active} night={ctx.guard === "night"} readings={sensorReadings.data} fallback={fallback} lightBinding={lightBinding} lightSchedule={area.lightSchedule} leafOffsetC={area.leafOffsetC ?? -2} />

      <Box sx={{ display: "grid", gap: 2.5, gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "minmax(0, 7fr) minmax(0, 5fr)" }, alignItems: "stretch" }}>
        <Paper sx={{ p: 2.5, height: "100%" }}>
          <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 1.5 }}>
            <Typography variant="h6" sx={{ mr: 1 }}>Climate target</Typography>
            {groups.map((g) => <Chip key={g.key} size="small" variant="outlined" label={g.name} />)}
          </Stack>
          <VpdChart leafOffsetC={area.leafOffsetC ?? -2} targets={ctx.active} night={nightView} readings={sensorReadings.data} />
          <TargetsTable ctx={ctx} />
        </Paper>
        <PlantPhases area={area} groups={groups} />
      </Box>

      <AreaHistoryPanel areaId={area.id} createdAt={area.createdAt} ctx={ctx} lightWindow={lightWindowOf(lightBinding)} leafOffsetC={area.leafOffsetC ?? -2} events={events} onLogEvent={() => openEvent(null)} onEventClick={(e) => openEvent(e)} />
      <Appliances areaId={area.id} />

      <Menu anchorEl={menuAnchor} open={!!menuAnchor} onClose={() => setMenuAnchor(null)}>
        <MenuItem onClick={() => { setMenuAnchor(null); setEditDialogOpen(true); }}><ListItemIcon><Edit fontSize="small" /></ListItemIcon>Edit area</MenuItem>
        <MenuItem onClick={() => { setMenuAnchor(null); setFlipDialog({ open: true, newSchedule: area.lightSchedule === "12/12" ? "18/6" : "12/12" }); }}>
          <ListItemIcon><SwapHoriz fontSize="small" /></ListItemIcon>Change light schedule
        </MenuItem>
        <MenuItem onClick={() => { setMenuAnchor(null); handleDeleteArea(); }} sx={{ color: "error.main" }}>
          <ListItemIcon><Delete fontSize="small" color="error" /></ListItemIcon>Delete area
        </MenuItem>
      </Menu>

      <CreateAreaDialog open={editDialogOpen} area={area} onClose={() => setEditDialogOpen(false)} onSubmit={async (data: CreateAreaRequest) => { await updateArea.mutateAsync({ id: area.id, data }); }} />
      <EnvironmentEventDialog
        open={eventDialog.open} event={eventDialog.event} onClose={() => setEventDialog({ open: false, event: null })}
        onSubmit={async (data: CreateAreaEventRequest) => {
          if (eventDialog.event) await updateEvent.mutateAsync({ areaId: area.id, eventId: eventDialog.event.id, data });
          else await createEvent.mutateAsync({ areaId: area.id, data });
        }}
        onDelete={async (eventId: number) => { await deleteEvent.mutateAsync({ areaId: area.id, eventId }); }}
      />

      {/* Flip Dialog */}
      <Dialog open={flipDialog.open} onClose={() => setFlipDialog({ ...flipDialog, open: false })} maxWidth="sm" fullWidth>
        <DialogTitle>Change Light Schedule</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="textSecondary" sx={{ mb: 2 }}>
            Current: {area.lightSchedule || "not set"}
          </Typography>
          <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", mb: 2 }}>
            {LIGHT_SCHEDULE_PRESETS.map((preset) => (
              <Button
                key={preset}
                size="small"
                variant={flipDialog.newSchedule === preset ? "contained" : "outlined"}
                onClick={() => setFlipDialog({ ...flipDialog, newSchedule: preset })}
              >
                {preset}
              </Button>
            ))}
          </Box>
          {photoperiodPlants.length > 0 && (
            <Box sx={{ mt: 2 }}>
              <FormControlLabel
                control={
                  <Checkbox
                    checked={transitionPlants}
                    onChange={(e) => setTransitionPlants(e.target.checked)}
                  />
                }
                label={`Transition ${photoperiodPlants.length} photoperiod plant(s) to next phase`}
              />
              {transitionPlants && (
                <Alert severity="info" sx={{ mt: 1 }}>
                  All photoperiod plants in this area will advance to their next phase (typically Vegetation → Flowering).
                </Alert>
              )}
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setFlipDialog({ ...flipDialog, open: false })}>Cancel</Button>
          <Button
            variant="contained"
            onClick={handleFlip}
            disabled={!flipDialog.newSchedule || flipArea.isPending}
          >
            Apply
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
};

export default AreaDetail;
