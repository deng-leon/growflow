import React, { useMemo, useState } from "react";
import {
  Alert, Autocomplete, Box, Button, Chip, Divider, FormControl, InputLabel, MenuItem, Paper, Popover, Select,
  Slider, Stack, Switch, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography, ButtonBase, alpha,
} from "@mui/material";
import { Add, DeleteOutline, Link, PanTool, AutoMode, Sensors, Tune } from "@mui/icons-material";
import { useQuery } from "@tanstack/react-query";
import { apiService, HAEntity } from "../../services/api";
import {
  useArea, useAreaActuatorBindings, useAreaSensorBindings, useAreaSensorReadings, useControllerStatus,
  useDeleteAreaActuatorBinding, useDeleteAreaSensorBinding, useSetAreaActuatorBinding, useSetAreaActuatorManual,
  useSetAreaActuatorOverride, useSetAreaSensorBinding, useUpdateArea,
} from "../../hooks/useAreas";
import { AreaActuatorBinding, AreaActuatorRole, AreaSensorRole } from "../../types/models";
import { ACTUATOR_ICONS, ACTUATOR_LABELS, entityLabel, METRIC_ICONS } from "./areaIcons";

const ACTUATOR_ROLES: AreaActuatorRole[] = ["light", "dehumidifier", "humidifier", "ventilation", "fan"];
const SENSOR_ROLES: { role: AreaSensorRole; label: string; unit: string }[] = [
  { role: "temperature", label: "Temperature", unit: "°C" },
  { role: "humidity", label: "Humidity", unit: "%" },
  { role: "vpd", label: "VPD (optional)", unit: "kPa" },
];
const DURATIONS = [
  { value: "", label: "Until I switch back" },
  { value: "30", label: "30 minutes" },
  { value: "120", label: "2 hours" },
  { value: "480", label: "8 hours" },
];

const pad = (n: number) => String(n).padStart(2, "0");
const addHours = (time: string, hours: number) => {
  const [h, m] = time.split(":").map(Number);
  const total = (h * 60 + m + hours * 60) % 1440;
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
};

const hoursBetween = (on: string, off: string) => {
  const m = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  return ((((m(off) - m(on)) % 1440) + 1440) % 1440) / 60 || 24;
};

const LightSchedule: React.FC<{ binding: AreaActuatorBinding; save: (data: Partial<AreaActuatorBinding>) => void }> = ({ binding, save }) => {
  const scheduled = !!(binding.lightOnTime && binding.lightOffTime);
  const on = binding.lightOnTime ?? "06:00";
  const saved = scheduled ? hoursBetween(binding.lightOnTime!, binding.lightOffTime!) : 12;
  const [hours, setHours] = useState(saved);
  React.useEffect(() => setHours(saved), [saved]);
  const off = addHours(on, hours);
  return (
    <Stack spacing={1.25}>
      <TextField key={`on-${binding.lightOnTime}`} size="small" fullWidth type="time" label="Lights turn on at" InputLabelProps={{ shrink: true }} defaultValue={scheduled ? on : ""}
        onBlur={(e) => e.target.value && e.target.value !== binding.lightOnTime && save({ lightOnTime: e.target.value, lightOffTime: addHours(e.target.value, hours) })} />
      <Box sx={{ px: 0.5 }}>
        <Stack direction="row" justifyContent="space-between">
          <Typography variant="caption" color="text.secondary">Light per day</Typography>
          <Typography variant="caption" fontWeight={700}>{hours} h light · {24 - hours} h dark</Typography>
        </Stack>
        <Slider size="small" min={1} max={24} step={1} value={hours} marks={[{ value: 12 }, { value: 18 }]} onChange={(_, v) => setHours(v as number)}
          onChangeCommitted={(_, v) => save({ lightOnTime: on, lightOffTime: addHours(on, v as number) })} />
      </Box>
      <Typography variant="body2" color={scheduled ? "text.primary" : "text.secondary"}>
        {scheduled ? `On ${on} → Off ${off}` : "Pick a start time to schedule the light."}
      </Typography>
    </Stack>
  );
};

const ApplianceCard: React.FC<{ icon: React.ReactNode; title: string; status: string; detail?: string; tone?: "on" | "off" | "warn" | "empty"; onClick: (el: HTMLElement) => void }> = ({ icon, title, status, detail, tone = "off", onClick }) => (
  <ButtonBase
    onClick={(e) => onClick(e.currentTarget)}
    sx={(theme) => ({
      display: "flex", alignItems: "flex-start", gap: 1.5, p: 1.5, textAlign: "left", justifyContent: "flex-start", borderRadius: 2,
      border: `1px ${tone === "empty" ? "dashed" : "solid"} ${theme.palette.divider}`, bgcolor: "background.paper", transition: "border-color 150ms ease",
      "&:hover": { borderColor: "primary.main" }, "&:focus-visible": { outline: `2px solid ${theme.palette.primary.main}` },
    })}
  >
    <Box sx={(theme) => ({
      width: 40, height: 40, borderRadius: 1.5, display: "grid", placeItems: "center", flexShrink: 0,
      color: tone === "on" ? "primary.main" : tone === "warn" ? "warning.main" : "text.secondary",
      bgcolor: tone === "on" ? alpha(theme.palette.primary.main, 0.15) : tone === "warn" ? alpha(theme.palette.warning.main, 0.15) : "action.hover",
    })}>{icon}</Box>
    <Box sx={{ minWidth: 0, flex: 1 }}>
      <Typography variant="body2" fontWeight={700} noWrap>{title}</Typography>
      <Typography variant="caption" component="div" color={tone === "warn" ? "warning.main" : tone === "on" ? "primary.main" : "text.secondary"} fontWeight={600} noWrap>{status}</Typography>
      {detail && <Typography variant="caption" component="div" color="text.secondary" noWrap>{detail}</Typography>}
    </Box>
  </ButtonBase>
);

const EntityPicker: React.FC<{ label: string; value: string | null; entities: HAEntity[]; onChange: (id: string | null) => void }> = ({ label, value, entities, onChange }) => {
  const current = entities.find((e) => e.entity_id === value) ?? (value ? { entity_id: value, state: "", attributes: {} } : null);
  return (
    <Autocomplete
      size="small" options={entities} value={current} isOptionEqualToValue={(a, b) => a.entity_id === b.entity_id}
      getOptionLabel={(e) => entityLabel(e)} onChange={(_, e) => onChange(e?.entity_id ?? null)}
      renderOption={(props, e) => (
        <li {...props} key={e.entity_id}>
          <Box><Typography variant="body2">{entityLabel(e)}</Typography><Typography variant="caption" color="text.secondary">{e.entity_id}</Typography></Box>
        </li>
      )}
      renderInput={(params) => <TextField {...params} label={label} placeholder="Choose a device" />}
    />
  );
};

const PopoverShell: React.FC<{ anchor: HTMLElement | null; onClose: () => void; icon: React.ReactNode; title: string; children: React.ReactNode }> = ({ anchor, onClose, icon, title, children }) => (
  <Popover open={!!anchor} anchorEl={anchor} onClose={onClose} anchorOrigin={{ vertical: "bottom", horizontal: "left" }} slotProps={{ paper: { sx: { width: 400, maxWidth: "calc(100vw - 24px)", p: 2.5, mt: 0.5 } } }}>
    <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 2.5 }}>
      <Box sx={{ color: "primary.main", display: "flex" }}>{icon}</Box>
      <Typography variant="subtitle1" fontWeight={700}>{title}</Typography>
    </Stack>
    <Stack spacing={2.5}>{children}</Stack>
  </Popover>
);

const ActuatorPopover: React.FC<{ areaId: number; role: AreaActuatorRole; binding?: AreaActuatorBinding; dehumidifier?: AreaActuatorBinding; anchor: HTMLElement | null; onClose: () => void; entities: HAEntity[] }> = ({ areaId, role, binding, dehumidifier, anchor, onClose, entities }) => {
  const setBinding = useSetAreaActuatorBinding();
  const deleteBinding = useDeleteAreaActuatorBinding();
  const manual = useSetAreaActuatorManual();
  const override = useSetAreaActuatorOverride();
  const [duration, setDuration] = useState("");
  const Icon = ACTUATOR_ICONS[role];
  const expiryMinutes = duration ? Number(duration) : undefined;
  const save = (data: Partial<AreaActuatorBinding>) => binding && setBinding.mutate({ areaId, role, data: { entityId: binding.entityId, ...data } });
  const pool = entities.filter((e) => /^(switch|light|fan|humidifier|input_boolean)\./.test(e.entity_id) && (role !== "ventilation" || e.entity_id.startsWith("switch.")));
  const fans = entities.filter((e) => e.entity_id.startsWith("fan."));
  const powerSensors = entities.filter((e) => e.entity_id.startsWith("sensor.") && (e.attributes?.device_class === "power" || e.attributes?.unit_of_measurement === "W"));
  const isManual = !!binding?.manual;
  const canAlign = role === "ventilation" && !!dehumidifier?.powerEntityId;
  const power = dehumidifier?.powerEntityId ? Number(entities.find((e) => e.entity_id === dehumidifier.powerEntityId)?.state) : NaN;
  const drying = Number.isFinite(power) && dehumidifier?.state === "on" && power >= (dehumidifier.activePowerW ?? 100);
  return (
    <PopoverShell anchor={anchor} onClose={onClose} icon={<Icon />} title={ACTUATOR_LABELS[role]}>
      <EntityPicker label="Device" value={binding?.entityId ?? null} entities={pool}
        onChange={(id) => { if (id) setBinding.mutate({ areaId, role, data: { entityId: id } }); }} />
      {binding && (
        <>
          <Box>
            <Typography variant="caption" color="text.secondary" fontWeight={700}>Control</Typography>
            <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 0.5 }}>
              <ToggleButtonGroup size="small" exclusive value={isManual ? "manual" : binding.aligned ? "aligned" : "auto"}
                onChange={(_, v) => {
                  if (!v) return;
                  if (v === "manual") { if (binding.aligned) save({ aligned: false }); override.mutate({ areaId, role, enabled: true, expiryMinutes }); return; }
                  if (isManual) override.mutate({ areaId, role, enabled: false });
                  if (role === "ventilation") save({ aligned: v === "aligned" });
                }}>
                <ToggleButton value="auto"><AutoMode fontSize="small" sx={{ mr: 0.5 }} />Automatic</ToggleButton>
                {role === "ventilation" && (
                  <Tooltip title={canAlign ? "Follow the dehumidifier: more air while it dries, less while it rests" : "Connect the dehumidifier and its power sensor to unlock"}>
                    <span><ToggleButton value="aligned" disabled={!canAlign} sx={{ borderRadius: 0 }}><Link fontSize="small" sx={{ mr: 0.5 }} />Aligned</ToggleButton></span>
                  </Tooltip>
                )}
                <ToggleButton value="manual"><PanTool fontSize="small" sx={{ mr: 0.5 }} />Manual</ToggleButton>
              </ToggleButtonGroup>
              {isManual && (
                <Switch checked={binding.state === "on"} onChange={(_, on) => manual.mutate({ areaId, role, on, expiryMinutes })} inputProps={{ "aria-label": "Turn on or off" }} />
              )}
            </Stack>
            {isManual && (
              <FormControl size="small" fullWidth sx={{ mt: 1 }}>
                <InputLabel>Hold manual for</InputLabel>
                <Select label="Hold manual for" value={duration} onChange={(e) => setDuration(e.target.value)}>
                  {DURATIONS.map((d) => <MenuItem key={d.value} value={d.value}>{d.label}</MenuItem>)}
                </Select>
              </FormControl>
            )}
          </Box>
          <Divider />

          {role === "light" && <LightSchedule binding={binding} save={save} />}

          {role === "dehumidifier" && (
            <Box>
              <TextField key={`floor-${binding.floorHumidity}`} size="small" fullWidth type="number" label="Lowest humidity it can reach (%)" defaultValue={binding.floorHumidity ?? ""}
                inputProps={{ min: 0, max: 100, step: 1 }}
                onBlur={(e) => { const raw = e.target.value.trim(); const v = raw === "" ? null : Number(raw); if (v === null || (v >= 0 && v <= 100)) save({ floorHumidity: v }); }} />
              <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
                Set the same value on the dehumidifier itself. Once the tent gets close to it, GrowFlow knows the unit has bottomed out and lets the fan take over.
              </Typography>
              <Stack spacing={1.25} sx={{ mt: 2 }}>
                <EntityPicker label="Power sensor (optional)" value={binding.powerEntityId} entities={powerSensors} onChange={(id) => save({ powerEntityId: id })} />
                {binding.powerEntityId && (
                  <>
                    <TextField key={`active-${binding.activePowerW}`} size="small" type="number" label="Counts as drying above (W)" defaultValue={binding.activePowerW ?? 100} inputProps={{ min: 1, step: 10 }}
                      onBlur={(e) => { const v = Number(e.target.value); if (Number.isFinite(v) && v > 0 && v !== binding.activePowerW) save({ activePowerW: v }); }} />
                    <Typography variant="caption" color="text.secondary">
                      {Number.isFinite(power) ? `Now ${Math.round(power)} W · ${drying ? "drying" : "resting"}. ` : ""}
                      With the power known, the exhaust fan can follow the dehumidifier (Aligned mode on the ventilation card).
                    </Typography>
                  </>
                )}
              </Stack>
            </Box>
          )}

          {(role === "ventilation" || role === "fan") && (
            <Stack spacing={1.5}>
              <EntityPicker label="Speed control (optional)" value={binding.speedEntityId} entities={fans} onChange={(id) => save({ speedEntityId: id })} />
              {binding.speedEntityId && (
                <Box sx={{ px: 0.5 }}>
                  <Typography variant="caption" color="text.secondary">Maximum speed · {binding.maxSpeedPercent}%</Typography>
                  <Slider size="small" min={10} max={100} step={5} value={binding.maxSpeedPercent} valueLabelDisplay="auto"
                    onChangeCommitted={(_, v) => save({ maxSpeedPercent: v as number })} />
                </Box>
              )}
              {role === "ventilation" && binding.aligned && (
                <Stack spacing={1} sx={{ px: 0.5 }}>
                  <Typography variant="caption" color="text.secondary" fontWeight={700}>
                    Aligned with the dehumidifier{Number.isFinite(power) ? ` · now ${drying ? "drying" : "resting"} (${Math.round(power)} W)` : ""}
                  </Typography>
                  <Box>
                    <Typography variant="caption" color="text.secondary">Fan while it dries · {binding.alignHighPercent}%</Typography>
                    <Slider size="small" min={0} max={100} step={5} value={binding.alignHighPercent} valueLabelDisplay="auto" onChangeCommitted={(_, v) => save({ alignHighPercent: v as number })} />
                  </Box>
                  <Box>
                    <Typography variant="caption" color="text.secondary">Fan while it rests · {binding.alignLowPercent}%</Typography>
                    <Slider size="small" min={0} max={100} step={5} value={binding.alignLowPercent} valueLabelDisplay="auto" onChangeCommitted={(_, v) => save({ alignLowPercent: v as number })} />
                  </Box>
                  <Typography variant="caption" color="text.secondary">Percent of the maximum speed above. If the tent runs too hot, ventilation still rises to cool it.</Typography>
                </Stack>
              )}
              {role === "ventilation" && !binding.aligned && (
                <Box>
                  <Typography variant="caption" color="text.secondary" fontWeight={700}>Fresh-air cycle when the climate is fine</Typography>
                  <Stack direction="row" spacing={1} sx={{ mt: 0.75 }}>
                    <TextField key={`von-${binding.ventilationOnMinutes}`} size="small" type="number" label="Run (min)" defaultValue={binding.ventilationOnMinutes ?? ""} inputProps={{ min: 0 }}
                      onBlur={(e) => { const v = e.target.value === "" ? null : Number(e.target.value); if (v !== binding.ventilationOnMinutes) save({ ventilationOnMinutes: v, ventilationOffMinutes: binding.ventilationOffMinutes ?? 10 }); }} />
                    <TextField key={`voff-${binding.ventilationOffMinutes}`} size="small" type="number" label="Rest (min)" defaultValue={binding.ventilationOffMinutes ?? ""} inputProps={{ min: 0 }}
                      onBlur={(e) => { const v = e.target.value === "" ? null : Number(e.target.value); if (v !== binding.ventilationOffMinutes) save({ ventilationOffMinutes: v, ventilationOnMinutes: binding.ventilationOnMinutes ?? 1 }); }} />
                  </Stack>
                </Box>
              )}
              {role === "fan" && (
                <TextField key={`fan-${binding.fanSchedule}`} size="small" label="Runs between" placeholder="08:00-20:00" defaultValue={binding.fanSchedule ?? ""}
                  helperText="Format 08:00-20:00. Empty = fail-safe only." onBlur={(e) => { const v = e.target.value.trim() || null; if (v !== binding.fanSchedule) save({ fanSchedule: v }); }} />
              )}
            </Stack>
          )}

          <Box>
            <Stack direction="row" spacing={1} alignItems="center" justifyContent="space-between">
              <Typography variant="caption" color="text.secondary" fontWeight={700}><Tune sx={{ fontSize: 14, mr: 0.5, verticalAlign: "text-bottom" }} />If Home Assistant is unreachable</Typography>
              <ToggleButtonGroup size="small" exclusive value={binding.failSafe} onChange={(_, v) => v && save({ failSafe: v })}>
                <ToggleButton value="off">Turn off</ToggleButton>
                <ToggleButton value="hold">Hold</ToggleButton>
                <ToggleButton value="on">Turn on</ToggleButton>
              </ToggleButtonGroup>
            </Stack>
          </Box>
          <Button size="small" color="error" startIcon={<DeleteOutline />} onClick={() => { deleteBinding.mutate({ areaId, role }); onClose(); }} sx={{ alignSelf: "flex-start" }}>
            Disconnect {ACTUATOR_LABELS[role].toLowerCase()}
          </Button>
        </>
      )}
    </PopoverShell>
  );
};

const SensorsPopover: React.FC<{ areaId: number; anchor: HTMLElement | null; onClose: () => void; entities: HAEntity[] }> = ({ areaId, anchor, onClose, entities }) => {
  const bindings = useAreaSensorBindings(areaId);
  const readings = useAreaSensorReadings(areaId);
  const area = useArea(areaId);
  const setBinding = useSetAreaSensorBinding();
  const deleteBinding = useDeleteAreaSensorBinding();
  const updateArea = useUpdateArea();
  const sensors = entities.filter((e) => e.entity_id.startsWith("sensor."));
  const climate = entities.filter((e) => e.entity_id.startsWith("climate."));
  return (
    <PopoverShell anchor={anchor} onClose={onClose} icon={<Sensors />} title="Tent sensors">
      {SENSOR_ROLES.map(({ role, label, unit }) => {
        const binding = bindings.data?.find((b) => b.role === role);
        const reading = readings.data?.find((r) => r.role === role);
        return (
          <Stack key={role} direction="row" spacing={1} alignItems="flex-start">
            <Box sx={{ flex: 1 }}>
              <EntityPicker label={label} value={binding?.entityId ?? null} entities={sensors}
                onChange={(id) => id ? setBinding.mutate({ areaId, role, entityId: id }) : binding && deleteBinding.mutate({ areaId, role })} />
            </Box>
            {reading && <Chip size="small" sx={{ mt: 0.75 }} color={reading.stale ? "warning" : "success"} label={reading.stale ? "Stale" : `${reading.value ?? "—"} ${unit}`} />}
          </Stack>
        );
      })}
      <Divider />
      <EntityPicker label="Room climate (for smarter ventilation)" value={area.data?.roomClimateEntityId ?? null} entities={climate}
        onChange={(id) => updateArea.mutate({ id: areaId, data: { roomClimateEntityId: id } })} />
      <Box>
        <TextField key={`leaf-${area.data?.leafOffsetC}`} size="small" fullWidth type="number" label="Leaf temperature offset (°C)" defaultValue={area.data?.leafOffsetC ?? -2}
          inputProps={{ step: 0.5 }} onBlur={(e) => { const v = Number(e.target.value); if (Number.isFinite(v) && v !== area.data?.leafOffsetC) updateArea.mutate({ id: areaId, data: { leafOffsetC: v } }); }} />
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
          Leaves run cooler than the air. This offset is used in every VPD calculation; −2 °C is a good start.
        </Typography>
      </Box>
    </PopoverShell>
  );
};

type Open = { key: string; el: HTMLElement } | null;

const Appliances: React.FC<{ areaId: number }> = ({ areaId }) => {
  const bindings = useAreaActuatorBindings(areaId);
  const sensorBindings = useAreaSensorBindings(areaId);
  const readings = useAreaSensorReadings(areaId);
  const controller = useControllerStatus();
  const entities = useQuery({ queryKey: ["ha", "entities"], queryFn: () => apiService.getHAEntities(), refetchInterval: 15_000 });
  const [open, setOpen] = useState<Open>(null);
  const byRole = useMemo(() => new Map((bindings.data ?? []).map((b) => [b.role, b])), [bindings.data]);
  const all = entities.data ?? [];
  const label = (id?: string) => (id ? entityLabel(all.find((e) => e.entity_id === id), id) : "");
  const close = () => setOpen(null);
  const sensorCount = sensorBindings.data?.length ?? 0;
  const live = readings.data?.filter((r) => ["temperature", "humidity", "vpd"].includes(r.role) && !r.stale).length ?? 0;
  const TempIcon = METRIC_ICONS.sensors;

  return (
    <Paper sx={{ p: 2.5 }}>
      <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1.5 }} flexWrap="wrap" useFlexGap>
        <Typography variant="h6" sx={{ flex: 1 }}>Sensors & appliances</Typography>
        <Chip size="small" color={controller.data?.running ? "success" : "default"} variant="outlined"
          label={controller.data?.running ? "Automation running" : "Automation paused"} />
      </Stack>
      {!controller.data?.running && (
        <Alert severity="info" sx={{ mb: 1.5 }}>Automation is off. Turn on “Controller enabled” in the add-on configuration so GrowFlow can switch appliances.</Alert>
      )}
      <Box sx={{ display: "grid", gap: 1.25, gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))" }}>
        <ApplianceCard icon={<TempIcon />} title="Tent sensors" tone={sensorCount ? (live ? "on" : "warn") : "empty"}
          status={sensorCount ? `${live} of ${sensorCount} reporting` : "Not connected"} detail={sensorCount ? "Temperature, humidity, VPD and room climate" : "Connect temperature and humidity sensors"} onClick={(el) => setOpen({ key: "sensors", el })} />
        {ACTUATOR_ROLES.map((role) => {
          const b = byRole.get(role);
          const Icon = ACTUATOR_ICONS[role];
          const unavailable = b && b.state !== "on" && b.state !== "off";
          return (
            <ApplianceCard key={role} icon={b ? <Icon /> : <Add />} title={ACTUATOR_LABELS[role]}
              tone={!b ? "empty" : unavailable ? "warn" : b.state === "on" ? "on" : "off"}
              status={!b ? "Not connected" : `${unavailable ? "Unavailable" : b.state === "on" ? "On" : "Off"} · ${b.manual ? "Manual" : b.aligned ? "Aligned" : "Automatic"}${b.speedPercent != null ? ` · ${b.speedPercent}%` : ""}`}
              detail={!b ? "Connect a device to automate it" : label(b.entityId)}
              onClick={(el) => setOpen({ key: role, el })} />
          );
        })}
      </Box>
      <SensorsPopover areaId={areaId} anchor={open?.key === "sensors" ? open.el : null} onClose={close} entities={all} />
      {ACTUATOR_ROLES.map((role) => (
        <ActuatorPopover key={role} areaId={areaId} role={role} binding={byRole.get(role)} dehumidifier={byRole.get("dehumidifier")} anchor={open?.key === role ? open.el : null} onClose={close} entities={all} />
      ))}
    </Paper>
  );
};

export default Appliances;
