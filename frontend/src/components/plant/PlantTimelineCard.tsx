import React, { useMemo, useState } from "react";
import {
  Box, Button, Chip, Divider, IconButton, LinearProgress, ListItemIcon, ListItemText, Menu, MenuItem, Paper, Stack, Tooltip, Typography, alpha,
} from "@mui/material";
import { ArrowForward, CallSplit, Check, MoreVert, Tune, WarningAmber, Replay } from "@mui/icons-material";
import { DatePicker } from "@mui/x-date-pickers/DatePicker";
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider";
import { AdapterDateFns } from "@mui/x-date-pickers/AdapterDateFns";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { Plant } from "@/types/models";
import { apiService } from "@/services/api";
import { DynamicPhaseInfo, createPlantTimeline } from "@/utils/PlantTimeline";
import { formatDaysAsWeeks } from "@/utils/formatDuration";
import { PhaseConfigDialog } from "@/components/timeline/PhaseConfigDialog";
import { usePhaseSplits, useSplitPlantPhase, useTransitionPlantPhase } from "@/hooks/usePlants";

const bands = (p: DynamicPhaseInfo["phase"]) =>
  [
    p.tempMin != null && p.tempMax != null ? `${p.tempMin}–${p.tempMax} °C` : null,
    p.humidityMin != null && p.humidityMax != null ? `${p.humidityMin}–${p.humidityMax} % RH` : null,
    p.vpdMin != null && p.vpdMax != null ? `${p.vpdMin}–${p.vpdMax} kPa` : null,
    p.lightOnHours != null ? `${p.lightOnHours} h light` : null,
  ].filter(Boolean) as string[];

const Marker: React.FC<{ info: DynamicPhaseInfo }> = ({ info }) => (
  <Box sx={(theme) => ({
    width: 26, height: 26, borderRadius: "50%", display: "grid", placeItems: "center", flexShrink: 0, boxSizing: "border-box", zIndex: 1,
    bgcolor: info.isCompleted ? "primary.main" : "background.paper",
    color: info.isCompleted ? "primary.contrastText" : "primary.main",
    border: info.isCurrent ? `2px solid ${theme.palette.primary.main}` : info.isCompleted ? "none" : `2px dashed ${theme.palette.divider}`,
    boxShadow: info.isCurrent ? `0 0 0 4px ${alpha(theme.palette.primary.main, 0.18)}` : "none",
  })}>
    {info.isCompleted ? <Check sx={{ fontSize: 16 }} /> : info.isCurrent ? <Box sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: "primary.main" }} /> : null}
  </Box>
);

const PlantTimelineCard: React.FC<{ plant: Plant }> = ({ plant }) => {
  const queryClient = useQueryClient();
  const transition = useTransitionPlantPhase();
  const split = useSplitPlantPhase();
  const splits = usePhaseSplits();
  const [open, setOpen] = useState<number | null>(null);
  const [menu, setMenu] = useState<{ el: HTMLElement; info: DynamicPhaseInfo } | null>(null);
  const [configOpen, setConfigOpen] = useState(false);

  const timeline = useMemo(() => createPlantTimeline(plant.phases || [], plant.events || []), [plant.phases, plant.events]);
  const rows = timeline.flatTimeline;
  const current = rows.find((r) => r.isCurrent);
  const expanded = open ?? current?.phase.id ?? null;
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["plants"] });
    queryClient.invalidateQueries({ queryKey: ["areas"] });
  };
  const dateMutation = useMutation({
    mutationFn: ({ phaseId, startDate }: { phaseId: number; startDate: string | null }) => apiService.updatePhaseStartDate(plant.id, phaseId, startDate),
    onSuccess: refresh,
  });
  const phasesMutation = useMutation({
    mutationFn: (phases: any[]) => apiService.updatePlantPhases(plant.id, phases),
    onSuccess: () => { refresh(); setConfigOpen(false); },
  });
  const busy = transition.isPending || split.isPending;
  const startedAt = rows.find((r) => r.actualDate)?.actualDate;
  const dayCount = startedAt ? Math.max(1, Math.ceil((Date.now() - startedAt.getTime()) / 86400000)) : 0;
  const nextOf = (info: DynamicPhaseInfo) => rows[rows.findIndex((r) => r.phase.id === info.phase.id) + 1];

  return (
    <LocalizationProvider dateAdapter={AdapterDateFns}>
      <Paper sx={{ p: 2.5, height: "100%" }}>
        <Stack direction="row" alignItems="flex-start" sx={{ mb: 0.5 }}>
          <Box sx={{ flex: 1 }}>
            <Typography variant="h6">Growth timeline</Typography>
            <Typography variant="body2" color="text.secondary">
              {dayCount ? `Day ${dayCount} · ` : ""}{Math.round(timeline.totalProgress)}% of the plan
            </Typography>
          </Box>
          <Tooltip title="Add, remove or reorder phases">
            <IconButton size="small" aria-label="Edit phases" onClick={() => setConfigOpen(true)}><Tune /></IconButton>
          </Tooltip>
        </Stack>
        <LinearProgress variant="determinate" value={timeline.totalProgress} sx={{ mb: 2, height: 6, borderRadius: 3 }} />

        <Box>
          {rows.map((info, i) => {
            const isOpen = expanded === info.phase.id;
            const next = nextOf(info);
            const last = i === rows.length - 1;
            const chips = bands(info.phase);
            return (
              <Box key={info.phase.id} sx={{ display: "flex", gap: 1.5, position: "relative", pb: last ? 0 : 1.5 }}>
                {!last && <Box sx={{ position: "absolute", left: 12, top: 26, bottom: 0, width: 2, bgcolor: info.isCompleted ? "primary.main" : "divider" }} />}
                <Marker info={info} />
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Stack direction="row" alignItems="center" spacing={0.75}>
                    <Box component="button" onClick={() => setOpen(isOpen ? -1 : info.phase.id)}
                      sx={{ all: "unset", flex: 1, minWidth: 0, cursor: "pointer", "&:focus-visible": { outline: "2px solid", outlineColor: "primary.main", borderRadius: 0.5 } }}
                      aria-expanded={isOpen}>
                      <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap" useFlexGap>
                        <Typography fontWeight={info.isCurrent ? 700 : 600} color={info.isFuture ? "text.secondary" : "text.primary"}>{info.phase.name}</Typography>
                        {info.isCurrent && <Chip size="small" color="primary" label={`Day ${info.daysElapsed} of ${info.phase.durationMin}–${info.phase.durationMax}`} />}
                        {info.isCompleted && info.daysElapsed > 0 && <Typography variant="caption" color="text.secondary">{formatDaysAsWeeks(info.daysElapsed)}</Typography>}
                        {info.isFuture && <Typography variant="caption" color="text.secondary">≈ {info.estimatedDate ? format(info.estimatedDate, "d MMM") : "—"} · {info.phase.durationMin}–{info.phase.durationMax} days</Typography>}
                        {info.isOverdue && <Tooltip title="Running longer than planned"><WarningAmber fontSize="small" color="warning" /></Tooltip>}
                      </Stack>
                      {info.actualDate && !isOpen && (
                        <Typography variant="caption" color="text.secondary" component="div">
                          {format(info.actualDate, "d MMM")}{info.isCompleted ? ` → ${format(rows[i + 1]?.actualDate ?? new Date(), "d MMM")}` : " → now"}
                        </Typography>
                      )}
                    </Box>
                    <IconButton size="small" aria-label={`Options for ${info.phase.name}`} onClick={(e) => setMenu({ el: e.currentTarget, info })}><MoreVert fontSize="small" /></IconButton>
                  </Stack>

                  {isOpen && (
                    <Stack spacing={1.25} sx={{ mt: 1 }}>
                      {info.isCurrent && (
                        <LinearProgress variant="determinate" value={Math.min(100, info.progressPercentage)} color={info.isOverdue ? "warning" : "primary"} sx={{ height: 5, borderRadius: 3 }} />
                      )}
                      {chips.length > 0 && (
                        <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
                          {chips.map((c) => <Chip key={c} size="small" variant="outlined" label={c} />)}
                        </Stack>
                      )}
                      <DatePicker
                        format="dd/MM/yy" label="Started" value={info.actualDate}
                        onChange={(date) => {
                          if (date && !timeline.validatePhaseDate(info.phase.id, date).isValid) return;
                          dateMutation.mutate({ phaseId: info.phase.id, startDate: date ? date.toISOString() : null });
                        }}
                        minDate={timeline.getMinDateForPhase(info.phase.id) ?? undefined}
                        maxDate={(() => { const m = timeline.getMaxDateForPhase(info.phase.id); const t = new Date(); return m && m < t ? m : t; })()}
                        slotProps={{ textField: { size: "small", placeholder: "Not started", sx: { maxWidth: 200 } }, actionBar: { actions: ["clear", "today"] } }}
                      />
                      {info.isCurrent && next && (
                        <Button size="small" variant={timeline.canAdvanceToNextPhase() ? "contained" : "outlined"} color={timeline.canAdvanceToNextPhase() ? "primary" : "inherit"}
                          disabled={busy} endIcon={<ArrowForward />} sx={{ alignSelf: "flex-start" }}
                          onClick={() => transition.mutate({ plantId: plant.id, phaseId: next.phase.id })}>
                          Start {next.phase.name}
                        </Button>
                      )}
                      {info.isFuture && (
                        <Button size="small" variant="outlined" disabled={busy} endIcon={<ArrowForward />} sx={{ alignSelf: "flex-start" }}
                          onClick={() => transition.mutate({ plantId: plant.id, phaseId: info.phase.id })}>
                          Start {info.phase.name} now
                        </Button>
                      )}
                    </Stack>
                  )}
                </Box>
              </Box>
            );
          })}
          {rows.length === 0 && <Typography variant="body2" color="text.secondary">No phases yet. Use the settings button to add some.</Typography>}
        </Box>

        <Menu anchorEl={menu?.el} open={!!menu} onClose={() => setMenu(null)}>
          {menu && !menu.info.isCurrent && (
            <MenuItem dense disabled={busy} onClick={() => { const m = menu; setMenu(null); transition.mutate({ plantId: plant.id, phaseId: m.info.phase.id }); }}>
              <ListItemIcon>{menu.info.isCompleted ? <Replay fontSize="small" /> : <ArrowForward fontSize="small" />}</ListItemIcon>
              <ListItemText primary={menu.info.isCompleted ? "Move plant back here" : "Move plant here"} />
            </MenuItem>
          )}
          {menu && splits.data?.[menu.info.phase.name] && !menu.info.isCompleted && (
            <MenuItem dense disabled={busy} onClick={() => { const m = menu; setMenu(null); split.mutate({ plantId: plant.id, phaseId: m.info.phase.id }); }}>
              <ListItemIcon><CallSplit fontSize="small" /></ListItemIcon>
              <ListItemText primary="Split into finer stages" secondary={splits.data[menu.info.phase.name].map((s) => s.name).join(" → ")} />
            </MenuItem>
          )}
          {menu && <Divider />}
          <MenuItem dense onClick={() => { setMenu(null); setConfigOpen(true); }}>
            <ListItemIcon><Tune fontSize="small" /></ListItemIcon>
            <ListItemText primary="Edit all phases…" />
          </MenuItem>
        </Menu>

        <PhaseConfigDialog open={configOpen} phases={plant.phases} plantTimeline={timeline} onClose={() => setConfigOpen(false)}
          onSave={(phases) => phasesMutation.mutate(phases)} isSaving={phasesMutation.isPending} />
      </Paper>
    </LocalizationProvider>
  );
};

export default PlantTimelineCard;
