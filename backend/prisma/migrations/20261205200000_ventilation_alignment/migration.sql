ALTER TABLE "area_actuator_bindings" ADD COLUMN "powerEntityId" TEXT;
ALTER TABLE "area_actuator_bindings" ADD COLUMN "activePowerW" REAL;
ALTER TABLE "area_actuator_bindings" ADD COLUMN "aligned" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "area_actuator_bindings" ADD COLUMN "alignHighPercent" INTEGER NOT NULL DEFAULT 100;
ALTER TABLE "area_actuator_bindings" ADD COLUMN "alignLowPercent" INTEGER NOT NULL DEFAULT 35;
