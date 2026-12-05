ALTER TABLE "area_actuator_bindings" ADD COLUMN "lightOnTime" TEXT;
ALTER TABLE "area_actuator_bindings" ADD COLUMN "lightOffTime" TEXT;
ALTER TABLE "area_actuator_bindings" ADD COLUMN "ventilationOnMinutes" INTEGER;
ALTER TABLE "area_actuator_bindings" ADD COLUMN "ventilationOffMinutes" INTEGER;
ALTER TABLE "area_actuator_bindings" ADD COLUMN "fanSchedule" TEXT;

-- Carry existing per-phase schedules over to the appliances: prefer the control phase, else the newest row.
UPDATE "area_actuator_bindings" SET
  "lightOnTime" = (SELECT s."lightOnTime" FROM "area_phase_settings" s
    WHERE s."areaId" = "area_actuator_bindings"."areaId" AND s."lightOnTime" IS NOT NULL AND s."lightOffTime" IS NOT NULL
    ORDER BY (s."phaseName" = (SELECT g."controlPhaseName" FROM "grow_areas" g WHERE g."id" = s."areaId")) DESC, s."updatedAt" DESC LIMIT 1),
  "lightOffTime" = (SELECT s."lightOffTime" FROM "area_phase_settings" s
    WHERE s."areaId" = "area_actuator_bindings"."areaId" AND s."lightOnTime" IS NOT NULL AND s."lightOffTime" IS NOT NULL
    ORDER BY (s."phaseName" = (SELECT g."controlPhaseName" FROM "grow_areas" g WHERE g."id" = s."areaId")) DESC, s."updatedAt" DESC LIMIT 1)
WHERE "role" = 'light';

UPDATE "area_actuator_bindings" SET
  "ventilationOnMinutes" = (SELECT s."ventilationOnMinutes" FROM "area_phase_settings" s
    WHERE s."areaId" = "area_actuator_bindings"."areaId" AND s."ventilationOnMinutes" IS NOT NULL AND s."ventilationOffMinutes" IS NOT NULL
    ORDER BY (s."phaseName" = (SELECT g."controlPhaseName" FROM "grow_areas" g WHERE g."id" = s."areaId")) DESC, s."updatedAt" DESC LIMIT 1),
  "ventilationOffMinutes" = (SELECT s."ventilationOffMinutes" FROM "area_phase_settings" s
    WHERE s."areaId" = "area_actuator_bindings"."areaId" AND s."ventilationOnMinutes" IS NOT NULL AND s."ventilationOffMinutes" IS NOT NULL
    ORDER BY (s."phaseName" = (SELECT g."controlPhaseName" FROM "grow_areas" g WHERE g."id" = s."areaId")) DESC, s."updatedAt" DESC LIMIT 1)
WHERE "role" = 'ventilation';

UPDATE "area_actuator_bindings" SET
  "fanSchedule" = (SELECT s."fanSchedule" FROM "area_phase_settings" s
    WHERE s."areaId" = "area_actuator_bindings"."areaId" AND s."fanSchedule" IS NOT NULL
    ORDER BY (s."phaseName" = (SELECT g."controlPhaseName" FROM "grow_areas" g WHERE g."id" = s."areaId")) DESC, s."updatedAt" DESC LIMIT 1)
WHERE "role" = 'fan';

-- Targets now follow the plants' own phases; the control-phase override only stays for areas without plants.
UPDATE "grow_areas" SET "controlPhaseName" = NULL
WHERE EXISTS (SELECT 1 FROM "plants" p WHERE p."areaId" = "grow_areas"."id" AND p."isActive" = 1);
