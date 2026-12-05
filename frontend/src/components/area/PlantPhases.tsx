import React, { useState } from "react";
import {
  Alert, Box, Button, Chip, Divider, IconButton, LinearProgress, ListItemIcon, ListItemText, ListSubheader,
  Menu, MenuItem, Paper, Snackbar, Stack, Tooltip, Typography,
} from "@mui/material";
import {
  ArrowForward, CallSplit, Check, FastForward, MoreVert, OpenInNew, WarningAmber,
} from "@mui/icons-material";
import { useNavigate } from "react-router-dom";
import { GrowArea } from "../../types/models";
import { AreaPhaseGroup, evaluatePlantHappiness } from "../../utils/plantEnvironment";
import { usePhaseSplits, useSplitPlantPhase, useTransitionPlantPhase } from "../../hooks/usePlants";

type Entry = AreaPhaseGroup["plants"][number];

const targetSummary = (g: AreaPhaseGroup) => {
  const t = g.targets;
  const band = (a: number | null, b: number | null, unit: string) => (a != null && b != null ? `${a}–${b}${unit}` : null);
  return [band(t.tempMin, t.tempMax, " °C"), band(t.humidityMin, t.humidityMax, " % RH"), band(t.vpdMin, t.vpdMax, " kPa")].filter(Boolean).join("  ·  ");
};

const nextPhaseOf = (entry: Entry) => {
  const phases = [...entry.plant.phases].sort((a, b) => a.sortOrder - b.sortOrder);
  const idx = phases.findIndex((p) => p.id === entry.phase.id);
  return idx >= 0 ? phases[idx + 1] : undefined;
};

const PlantRow: React.FC<{ entry: Entry; area: GrowArea; busy: boolean; onMenu: (el: HTMLElement, entry: Entry) => void; onAdvance: (entry: Entry) => void }> = ({ entry, area, busy, onMenu, onAdvance }) => {
  const navigate = useNavigate();
  const { plant, phase, timeline } = entry;
  const info = timeline.flatTimeline.find((item) => item.isCurrent);
  const next = nextPhaseOf(entry);
  const ready = timeline.canAdvanceToNextPhase();
  const happiness = evaluatePlantHappiness(plant, area);
  const flagged = happiness.overall === "unhappy" || happiness.overall === "mostly-happy";
  return (
    <Stack direction="row" alignItems="center" spacing={1.5} sx={{ py: 1 }}>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Stack direction="row" alignItems="center" spacing={0.75}>
          <Typography
            component="button" onClick={() => navigate(`/plant/${plant.id}`)}
            sx={{ all: "unset", cursor: "pointer", fontWeight: 600, "&:hover": { textDecoration: "underline" }, "&:focus-visible": { outline: "2px solid", outlineColor: "primary.main", borderRadius: 0.5 } }}
          >{plant.name}</Typography>
          {flagged && (
            <Tooltip title={happiness.summary}>
              <WarningAmber sx={{ fontSize: 16, color: happiness.overall === "unhappy" ? "error.main" : "warning.main" }} />
            </Tooltip>
          )}
        </Stack>
        <Typography variant="caption" color="text.secondary" noWrap component="div">
          {plant.strain?.name ?? "No strain"} · day {info?.daysElapsed ?? 0} of {phase.durationMin}–{phase.durationMax}
        </Typography>
        <LinearProgress variant="determinate" value={Math.min(100, info?.progressPercentage ?? 0)} color={info?.isOverdue ? "warning" : "primary"}
          sx={{ mt: 0.5, height: 4, borderRadius: 2, maxWidth: 220 }} />
      </Box>
      {next && (
        <Tooltip title={ready ? `Start ${next.name}` : `Minimum ${phase.durationMin} days not reached yet — you can still advance`}>
          <span>
            <Button size="small" variant={ready ? "contained" : "outlined"} color={ready ? "primary" : "inherit"} disabled={busy}
              endIcon={<ArrowForward />} onClick={() => onAdvance(entry)} sx={{ whiteSpace: "nowrap" }}>
              {next.name}
            </Button>
          </span>
        </Tooltip>
      )}
      <IconButton size="small" aria-label={`More for ${plant.name}`} onClick={(e) => onMenu(e.currentTarget, entry)}><MoreVert /></IconButton>
    </Stack>
  );
};

const PlantPhases: React.FC<{ area: GrowArea; groups: AreaPhaseGroup[] }> = ({ area, groups }) => {
  const navigate = useNavigate();
  const transition = useTransitionPlantPhase();
  const split = useSplitPlantPhase();
  const splits = usePhaseSplits();
  const [menu, setMenu] = useState<{ el: HTMLElement; entry: Entry } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const busy = transition.isPending || split.isPending;

  const run = async (action: () => Promise<unknown>, message: string) => {
    try {
      await action();
      setNotice(message);
    } catch {
      setNotice("That change could not be saved. Try again.");
    }
  };

  const moveTo = (entry: Entry, phaseId: number, name: string) =>
    run(() => transition.mutateAsync({ plantId: entry.plant.id, phaseId }), `${entry.plant.name} moved to ${name}`);

  const advanceGroup = (g: AreaPhaseGroup) => {
    const moves = g.plants.map((entry) => ({ entry, next: nextPhaseOf(entry) })).filter((m) => m.next);
    return run(() => Promise.all(moves.map((m) => transition.mutateAsync({ plantId: m.entry.plant.id, phaseId: m.next!.id }))),
      `${moves.length} plant${moves.length > 1 ? "s" : ""} moved on`);
  };

  const menuPhases = menu ? [...menu.entry.plant.phases].sort((a, b) => a.sortOrder - b.sortOrder) : [];
  const splitStages = menu ? splits.data?.[menu.entry.phase.name] : undefined;

  if (!groups.length) {
    return (
      <Paper sx={{ p: 2.5, height: "100%" }}>
        <Typography variant="h6" gutterBottom>Plants & phases</Typography>
        <Typography variant="body2" color="text.secondary">
          No plants in this area yet. The area follows the phase of the plants you place here — assign plants from their detail page.
        </Typography>
      </Paper>
    );
  }

  return (
    <Paper sx={{ p: 2.5, height: "100%" }}>
      <Box sx={{ mb: 1.5 }}>
        <Typography variant="h6">Plants & phases</Typography>
        <Typography variant="body2" color="text.secondary">
          The area follows its plants: move a plant to its next phase and targets, chart and controller retune together.
        </Typography>
      </Box>
      <Stack divider={<Divider flexItem />} spacing={0}>
        {groups.map((g) => {
          const canAdvance = g.plants.some((entry) => nextPhaseOf(entry));
          return (
            <Box key={g.key} sx={{ py: 1.5 }}>
              <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap" useFlexGap>
                <Typography variant="subtitle1" fontWeight={700}>{g.name}</Typography>
                <Chip size="small" label={`${g.plants.length} plant${g.plants.length > 1 ? "s" : ""}`} />
                <Typography variant="caption" color="text.secondary" sx={{ flex: 1, minWidth: 160 }}>{targetSummary(g)}</Typography>
                {canAdvance && g.plants.length > 1 && (
                  <Button size="small" startIcon={<FastForward />} disabled={busy} onClick={() => advanceGroup(g)}>Advance all</Button>
                )}
              </Stack>
              <Box sx={{ pl: { sm: 0.5 } }}>
                {g.plants.map((entry) => (
                  <PlantRow key={entry.plant.id} entry={entry} area={area} busy={busy}
                    onMenu={(el, e) => setMenu({ el, entry: e })}
                    onAdvance={(e) => { const next = nextPhaseOf(e); if (next) moveTo(e, next.id, next.name); }} />
                ))}
              </Box>
            </Box>
          );
        })}
      </Stack>

      <Menu anchorEl={menu?.el} open={!!menu} onClose={() => setMenu(null)} slotProps={{ paper: { sx: { minWidth: 230 } } }}>
        <ListSubheader sx={{ lineHeight: "32px", bgcolor: "transparent" }}>Move {menu?.entry.plant.name} to</ListSubheader>
        {menuPhases.map((p) => (
          <MenuItem key={p.id} dense selected={p.id === menu?.entry.phase.id}
            onClick={() => { const m = menu!; setMenu(null); if (p.id !== m.entry.phase.id) moveTo(m.entry, p.id, p.name); }}>
            <ListItemIcon>{p.id === menu?.entry.phase.id ? <Check fontSize="small" /> : null}</ListItemIcon>
            <ListItemText primary={p.name} secondary={`${p.durationMin}–${p.durationMax} days`} />
          </MenuItem>
        ))}
        {splitStages && <Divider />}
        {splitStages && (
          <MenuItem dense disabled={busy} onClick={() => {
            const m = menu!; setMenu(null);
            run(() => split.mutateAsync({ plantId: m.entry.plant.id, phaseId: m.entry.phase.id }), `${m.entry.phase.name} split into ${splitStages.map((s) => s.name).join(", ")}`);
          }}>
            <ListItemIcon><CallSplit fontSize="small" /></ListItemIcon>
            <ListItemText primary="Split into finer stages" secondary={splitStages.map((s) => s.name).join(" → ")} />
          </MenuItem>
        )}
        <Divider />
        <MenuItem dense onClick={() => { const id = menu!.entry.plant.id; setMenu(null); navigate(`/plant/${id}`); }}>
          <ListItemIcon><OpenInNew fontSize="small" /></ListItemIcon>
          <ListItemText primary="Open plant" />
        </MenuItem>
      </Menu>

      <Snackbar open={!!notice} autoHideDuration={4000} onClose={() => setNotice(null)} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        <Alert severity={notice?.startsWith("That") ? "error" : "success"} onClose={() => setNotice(null)} variant="filled">{notice}</Alert>
      </Snackbar>
    </Paper>
  );
};

export default PlantPhases;
