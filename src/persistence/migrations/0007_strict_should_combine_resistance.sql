UPDATE "exercise_defs"
SET "should_combine_resistance" = false
WHERE "should_combine_resistance" IS NULL;

ALTER TABLE "exercise_defs"
ALTER COLUMN "should_combine_resistance" SET NOT NULL;
