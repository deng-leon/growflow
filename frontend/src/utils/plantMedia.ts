import { Plant } from "../types/models";
import { getPhotoUrl } from "../services/api";

export const getLatestPhoto = (plant: Plant): string | null => {
  const sorted = [...(plant.events || [])].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  for (const e of sorted) if (e.data?.photos?.length) return getPhotoUrl(e.data.photos[0]);
  return null;
};
