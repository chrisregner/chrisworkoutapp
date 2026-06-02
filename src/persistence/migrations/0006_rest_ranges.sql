-- Convert legacy scalar rests into fixed RestRange JSONB objects.

DO $$
DECLARE
  invalid_activity_id UUID;
BEGIN
  SELECT id
  INTO invalid_activity_id
  FROM program_activity
  WHERE kind = 'rest'
    AND body ? 'durationSeconds'
    AND CASE jsonb_typeof(body->'durationSeconds')
      WHEN 'number' THEN
        (body->>'durationSeconds')::numeric < 1
        OR (body->>'durationSeconds')::numeric <> trunc((body->>'durationSeconds')::numeric)
      WHEN 'object' THEN false
      ELSE true
    END
  LIMIT 1;

  IF invalid_activity_id IS NOT NULL THEN
    RAISE EXCEPTION 'legacy positional rest durationSeconds must be a positive integer for program activity %', invalid_activity_id;
  END IF;

  SELECT id
  INTO invalid_activity_id
  FROM program_activity
  WHERE kind = 'exercise'
    AND body#>'{fallback,restBetweenSets}' IS NOT NULL
    AND CASE jsonb_typeof(body#>'{fallback,restBetweenSets}')
      WHEN 'number' THEN
        (body#>>'{fallback,restBetweenSets}')::numeric < 1
        OR (body#>>'{fallback,restBetweenSets}')::numeric <> trunc((body#>>'{fallback,restBetweenSets}')::numeric)
      WHEN 'object' THEN false
      ELSE true
    END
  LIMIT 1;

  IF invalid_activity_id IS NOT NULL THEN
    RAISE EXCEPTION 'legacy freestyle fallback restBetweenSets must be a positive integer for program activity %', invalid_activity_id;
  END IF;
END $$;

UPDATE program_activity
SET body = (body - 'durationSeconds')
  || jsonb_build_object(
    'range',
    jsonb_build_object(
      'minSeconds', body->'durationSeconds',
      'defaultSeconds', body->'durationSeconds',
      'maxSeconds', body->'durationSeconds'
    )
  )
WHERE kind = 'rest'
  AND jsonb_typeof(body->'durationSeconds') = 'number';

UPDATE program_activity
SET body = jsonb_set(
  body,
  '{fallback,restBetweenSets}',
  jsonb_build_object(
    'minSeconds', body#>'{fallback,restBetweenSets}',
    'defaultSeconds', body#>'{fallback,restBetweenSets}',
    'maxSeconds', body#>'{fallback,restBetweenSets}'
  )
)
WHERE kind = 'exercise'
  AND jsonb_typeof(body#>'{fallback,restBetweenSets}') = 'number';

DO $$
DECLARE
  progression RECORD;
  legacy_rest_count INTEGER;
  legacy_rest_seconds NUMERIC;
  steps_with_rest INTEGER;
  total_step_count INTEGER;
  cleaned_volume_sets JSONB;
  migrated_body JSONB;
BEGIN
  FOR progression IN SELECT id, body FROM progression_defs LOOP
    IF progression.body->>'kind' = 'linear' THEN
      IF EXISTS (
        SELECT 1
        FROM jsonb_array_elements(progression.body->'volumeSets') AS volume_set
        WHERE volume_set ? 'restBetweenSets'
          AND jsonb_typeof(volume_set->'restBetweenSets') <> 'number'
      ) THEN
        RAISE EXCEPTION 'legacy step-level rest must be numeric for progression %', progression.id;
      END IF;

      IF EXISTS (
        SELECT 1
        FROM jsonb_array_elements(progression.body->'volumeSets') AS volume_set
        WHERE jsonb_typeof(volume_set->'restBetweenSets') = 'number'
          AND (
            (volume_set->>'restBetweenSets')::numeric < 1
            OR (volume_set->>'restBetweenSets')::numeric <> trunc((volume_set->>'restBetweenSets')::numeric)
          )
      ) THEN
        RAISE EXCEPTION 'legacy step-level rest must be a positive integer for progression %', progression.id;
      END IF;

      SELECT count(*), max(rest_seconds)
      INTO legacy_rest_count, legacy_rest_seconds
      FROM (
        SELECT DISTINCT (volume_set->>'restBetweenSets')::numeric AS rest_seconds
        FROM jsonb_array_elements(progression.body->'volumeSets') AS volume_set
        WHERE jsonb_typeof(volume_set->'restBetweenSets') = 'number'
      ) AS legacy_rests;

      IF legacy_rest_count > 1 THEN
        RAISE EXCEPTION 'legacy step-level rests disagree for progression %', progression.id;
      END IF;

      SELECT count(*)
      INTO steps_with_rest
      FROM jsonb_array_elements(progression.body->'volumeSets') AS volume_set
      WHERE jsonb_typeof(volume_set->'restBetweenSets') = 'number';

      SELECT count(*)
      INTO total_step_count
      FROM jsonb_array_elements(progression.body->'volumeSets');

      IF steps_with_rest > 0 AND steps_with_rest < total_step_count THEN
        RAISE EXCEPTION 'mixed step-level rest coverage for progression %', progression.id;
      END IF;

      SELECT COALESCE(
        jsonb_agg(volume_set - 'restBetweenSets' ORDER BY position),
        '[]'::jsonb
      )
      INTO cleaned_volume_sets
      FROM jsonb_array_elements(progression.body->'volumeSets')
        WITH ORDINALITY AS volume_sets(volume_set, position);

      migrated_body := jsonb_set(progression.body, '{volumeSets}', cleaned_volume_sets);
      IF legacy_rest_count = 1 THEN
        migrated_body := jsonb_set(
          migrated_body,
          '{restBetweenSets}',
          jsonb_build_object(
            'minSeconds', legacy_rest_seconds,
            'defaultSeconds', legacy_rest_seconds,
            'maxSeconds', legacy_rest_seconds
          ),
          true
        );
      END IF;

      UPDATE progression_defs SET body = migrated_body WHERE id = progression.id;
    ELSIF progression.body->>'kind' = 'heavyLight' THEN
      IF EXISTS (
        SELECT 1
        FROM jsonb_array_elements(progression.body->'volumeSets') AS pair
        CROSS JOIN LATERAL (VALUES (pair->'heavy'), (pair->'light')) AS sides(side)
        WHERE side ? 'restBetweenSets'
          AND jsonb_typeof(side->'restBetweenSets') <> 'number'
      ) THEN
        RAISE EXCEPTION 'legacy step-level rest must be numeric for progression %', progression.id;
      END IF;

      IF EXISTS (
        SELECT 1
        FROM jsonb_array_elements(progression.body->'volumeSets') AS pair
        CROSS JOIN LATERAL (VALUES (pair->'heavy'), (pair->'light')) AS sides(side)
        WHERE jsonb_typeof(side->'restBetweenSets') = 'number'
          AND (
            (side->>'restBetweenSets')::numeric < 1
            OR (side->>'restBetweenSets')::numeric <> trunc((side->>'restBetweenSets')::numeric)
          )
      ) THEN
        RAISE EXCEPTION 'legacy step-level rest must be a positive integer for progression %', progression.id;
      END IF;

      SELECT count(*), max(rest_seconds)
      INTO legacy_rest_count, legacy_rest_seconds
      FROM (
        SELECT DISTINCT (side->>'restBetweenSets')::numeric AS rest_seconds
        FROM jsonb_array_elements(progression.body->'volumeSets') AS pair
        CROSS JOIN LATERAL (VALUES (pair->'heavy'), (pair->'light')) AS sides(side)
        WHERE jsonb_typeof(side->'restBetweenSets') = 'number'
      ) AS legacy_rests;

      IF legacy_rest_count > 1 THEN
        RAISE EXCEPTION 'legacy step-level rests disagree for progression %', progression.id;
      END IF;

      SELECT count(*)
      INTO steps_with_rest
      FROM jsonb_array_elements(progression.body->'volumeSets') AS pair
      CROSS JOIN LATERAL (VALUES (pair->'heavy'), (pair->'light')) AS sides(side)
      WHERE jsonb_typeof(side->'restBetweenSets') = 'number';

      SELECT count(*)
      INTO total_step_count
      FROM jsonb_array_elements(progression.body->'volumeSets') AS pair
      CROSS JOIN LATERAL (VALUES (pair->'heavy'), (pair->'light')) AS sides(side);

      IF steps_with_rest > 0 AND steps_with_rest < total_step_count THEN
        RAISE EXCEPTION 'mixed step-level rest coverage for progression %', progression.id;
      END IF;

      SELECT COALESCE(
        jsonb_agg(
          jsonb_set(
            jsonb_set(pair, '{heavy}', (pair->'heavy') - 'restBetweenSets'),
            '{light}',
            (pair->'light') - 'restBetweenSets'
          )
          ORDER BY position
        ),
        '[]'::jsonb
      )
      INTO cleaned_volume_sets
      FROM jsonb_array_elements(progression.body->'volumeSets')
        WITH ORDINALITY AS volume_sets(pair, position);

      migrated_body := jsonb_set(progression.body, '{volumeSets}', cleaned_volume_sets);
      IF legacy_rest_count = 1 THEN
        migrated_body := jsonb_set(
          migrated_body,
          '{restBetweenSets}',
          jsonb_build_object(
            'shared',
            jsonb_build_object(
              'minSeconds', legacy_rest_seconds,
              'defaultSeconds', legacy_rest_seconds,
              'maxSeconds', legacy_rest_seconds
            )
          ),
          true
        );
      END IF;

      UPDATE progression_defs SET body = migrated_body WHERE id = progression.id;
    END IF;
  END LOOP;
END $$;
