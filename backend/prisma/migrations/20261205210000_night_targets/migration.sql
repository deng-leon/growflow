ALTER TABLE "plant_phases" ADD COLUMN "nightTempMin" REAL;
ALTER TABLE "plant_phases" ADD COLUMN "nightTempMax" REAL;
ALTER TABLE "plant_phases" ADD COLUMN "nightHumidityMin" REAL;
ALTER TABLE "plant_phases" ADD COLUMN "nightHumidityMax" REAL;
ALTER TABLE "phase_presets" ADD COLUMN "nightTempMin" REAL;
ALTER TABLE "phase_presets" ADD COLUMN "nightTempMax" REAL;
ALTER TABLE "phase_presets" ADD COLUMN "nightHumidityMin" REAL;
ALTER TABLE "phase_presets" ADD COLUMN "nightHumidityMax" REAL;
