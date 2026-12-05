import React, { useState } from "react";
import {
  Box,
  Typography,
  Paper,
  Button,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  CircularProgress,
  Alert,
} from "@mui/material";
import { Add as AddIcon, LocalFlorist } from "@mui/icons-material";
import { usePlants, useCreatePlant, useDeletePlant } from "../hooks/usePlants";
import { Plant, CreatePlantRequest } from "../types/models";
import CreatePlantDialog from "../components/CreatePlantDialog";
import PlantCard from "../components/plant/PlantCard";

const getCurrentPhase = (plant: Plant) => {
  let lastStartedIndex = -1;
  for (let i = 0; i < plant.phases.length; i++) {
    if (plant.phases[i].startDate) lastStartedIndex = i;
  }
  return lastStartedIndex >= 0 ? plant.phases[lastStartedIndex] : null;
};

const PlantsOverview: React.FC = () => {
  const [phaseFilter, setPhaseFilter] = useState("");
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Plant | null>(null);

  const { data: plants = [], isLoading, error, refetch } = usePlants();
  const createMutation = useCreatePlant();
  const deleteMutation = useDeletePlant();

  const uniquePhases = Array.from(new Set(
    plants.map(p => getCurrentPhase(p)?.name).filter((n): n is string => Boolean(n))
  ));

  const filteredPlants = phaseFilter
    ? plants.filter(p => getCurrentPhase(p)?.name === phaseFilter)
    : plants;

  const handleCreate = async (data: CreatePlantRequest) => {
    await createMutation.mutateAsync(data);
    setCreateDialogOpen(false);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await deleteMutation.mutateAsync(deleteTarget.id);
    setDeleteTarget(null);
  };

  if (isLoading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="200px">
        <CircularProgress />
      </Box>
    );
  }

  if (error) {
    return (
      <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => refetch()}>Retry</Button>}>
        Failed to load plants.
      </Alert>
    );
  }

  return (
    <Box>
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 3 }}>
        <Typography variant="h5">Plants</Typography>
        <Box sx={{ display: "flex", gap: 2, alignItems: "center" }}>
          <FormControl size="small" sx={{ minWidth: 140 }}>
            <InputLabel>Phase</InputLabel>
            <Select value={phaseFilter} onChange={e => setPhaseFilter(e.target.value)} label="Phase">
              <MenuItem value="">All Phases</MenuItem>
              {uniquePhases.map(p => <MenuItem key={p} value={p}>{p}</MenuItem>)}
            </Select>
          </FormControl>
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => setCreateDialogOpen(true)}>
            Add plant
          </Button>
        </Box>
      </Box>

      {filteredPlants.length === 0 ? (
        <Paper sx={{ p: 6, textAlign: "center" }}>
          <LocalFlorist sx={{ fontSize: 56, color: "primary.main", mb: 1 }} />
          <Typography variant="h6" gutterBottom>{plants.length === 0 ? "No plants yet" : "No plants in this phase"}</Typography>
          <Typography color="text.secondary" sx={{ mb: 2 }}>{plants.length === 0 ? "Add your first plant to start tracking its growth." : "Pick another phase or clear the filter."}</Typography>
          {plants.length === 0 && <Button variant="contained" startIcon={<AddIcon />} onClick={() => setCreateDialogOpen(true)}>Add plant</Button>}
        </Paper>
      ) : (
        <Box sx={{ display: "grid", gap: 2.5, gridTemplateColumns: "repeat(auto-fill, minmax(290px, 1fr))" }}>
          {filteredPlants.map((plant) => <PlantCard key={plant.id} plant={plant} onDelete={setDeleteTarget} />)}
        </Box>
      )}

      <CreatePlantDialog open={createDialogOpen} onClose={() => setCreateDialogOpen(false)} onSuccess={handleCreate} />

      <Dialog open={!!deleteTarget} onClose={() => setDeleteTarget(null)}>
        <DialogTitle>Delete Plant</DialogTitle>
        <DialogContent>
          <Typography>Delete "{deleteTarget?.name}"? This cannot be undone.</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteTarget(null)}>Cancel</Button>
          <Button onClick={handleDelete} color="error" variant="contained" disabled={deleteMutation.isPending}>
            {deleteMutation.isPending ? "Deleting..." : "Delete"}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default PlantsOverview;
