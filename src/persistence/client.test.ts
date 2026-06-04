import { describe, it, expect } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { runMigrations } from './client'

// Simulates a DB that pre-dates this migration system: contains the original
// hand-written schema (or at least the tables forward migrations need to touch)
// but has no `schema_version` rows. Forward migrations 1+ should apply cleanly
// on top of it; migration 0 should be detected as already-present and stamped
// without re-running.
const CREATE_PREEXISTING = `
  CREATE TABLE equipment_defs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    is_combinable BOOLEAN NOT NULL,
    unit TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE TABLE exercise_defs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    quantifier_type TEXT NOT NULL,
    quantifier_rule JSONB NOT NULL,
    resistance_equipment_id UUID REFERENCES equipment_defs(id) ON DELETE RESTRICT,
    should_combine_resistance BOOLEAN,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE TABLE progression_defs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    exercise_id UUID NOT NULL REFERENCES exercise_defs(id) ON DELETE CASCADE,
    body_kind TEXT NOT NULL,
    body JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
`

const VERSION_5_ROWS = [
  { version: 0, name: 'init' },
  { version: 1, name: 'rename_progression_body_quantities' },
  { version: 2, name: 'view_state_and_planned_axes' },
  { version: 3, name: 'remarkable_cammi' },
  { version: 4, name: 'drop_quantifier_rule_and_selected_pieces' },
  { version: 5, name: 'program' },
]

async function makeVersion5Db(): Promise<PGlite> {
  const db = new PGlite()
  await db.waitReady
  await db.exec(`
    CREATE TABLE schema_version (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE equipment_defs (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name TEXT NOT NULL,
      is_combinable BOOLEAN NOT NULL,
      unit TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE exercise_defs (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name TEXT NOT NULL,
      description TEXT,
      quantifier_type TEXT NOT NULL,
      resistance_equipment_id UUID REFERENCES equipment_defs(id) ON DELETE RESTRICT,
      should_combine_resistance BOOLEAN,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE progression_defs (
      id UUID PRIMARY KEY,
      body JSONB NOT NULL
    );
    CREATE TABLE program_activity (
      id UUID PRIMARY KEY,
      kind TEXT NOT NULL,
      body JSONB NOT NULL
    );
  `)
  for (const row of VERSION_5_ROWS) {
    await db.query(
      'INSERT INTO schema_version (version, name) VALUES ($1, $2)',
      [row.version, row.name],
    )
  }
  return db
}

describe('runMigrations', () => {
  it('creates the full schema on a fresh DB', async () => {
    const db = new PGlite()
    await db.waitReady
    await runMigrations(db)

    const tables = await db.query<{ table_name: string }>(
      "SELECT table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY table_name",
    )
    expect(tables.rows.map(r => r.table_name)).toEqual([
      'equipment_defs',
      'equipment_pieces',
      'exercise_defs',
      'program_activity',
      'program_day',
      'program_def',
      'program_microcycle',
      'progression_defs',
      'progression_view_state',
      'schema_version',
    ])

    const checks = await db.query<{ conname: string }>(
      "SELECT conname FROM pg_constraint WHERE contype='c' ORDER BY conname",
    )
    const names = checks.rows.map(r => r.conname)
    expect(names).toContain('equipment_defs_unit_chk')
    expect(names).toContain('equipment_pieces_quantity_chk')
    expect(names).toContain('equipment_pieces_resistance_chk')
    expect(names).toContain('exercise_defs_quantifier_type_chk')
    expect(names).toContain('progression_defs_body_kind_chk')
    expect(names).toContain('progression_defs_body_kind_enum_chk')

    const indexes = await db.query<{ indexname: string }>(
      "SELECT indexname FROM pg_indexes WHERE schemaname='public' AND indexname NOT LIKE '%_pkey' ORDER BY indexname",
    )
    expect(indexes.rows.map(r => r.indexname)).toEqual(
      expect.arrayContaining(['equipment_pieces_def_idx', 'progression_defs_exercise_idx']),
    )

    const versions = await db.query<{ version: number }>(
      'SELECT version FROM schema_version ORDER BY version',
    )
    expect(versions.rows).toEqual([{ version: 0 }, { version: 1 }, { version: 2 }, { version: 3 }, { version: 4 }, { version: 5 }, { version: 6 }, { version: 7 }])
  })

  it('is idempotent', async () => {
    const db = new PGlite()
    await db.waitReady
    await runMigrations(db)
    await runMigrations(db)
    const count = await db.query<{ n: number }>(
      'SELECT count(*)::int AS n FROM schema_version',
    )
    expect(count.rows[0].n).toBe(8)
  })

  it('enforces the unit CHECK', async () => {
    const db = new PGlite()
    await db.waitReady
    await runMigrations(db)
    await expect(
      db.query("INSERT INTO equipment_defs (name, is_combinable, unit) VALUES ('x', false, 'oz')"),
    ).rejects.toThrow()
  })

  it('bootstraps existing pre-migration DBs without re-running SQL', async () => {
    const db = new PGlite()
    await db.waitReady
    await db.exec(CREATE_PREEXISTING)
    await runMigrations(db)
    const ver = await db.query<{ version: number }>(
      'SELECT version FROM schema_version ORDER BY version',
    )
    expect(ver.rows).toEqual([{ version: 0 }, { version: 1 }, { version: 2 }, { version: 3 }, { version: 4 }, { version: 5 }, { version: 6 }, { version: 7 }])
  })

  it('migration 7 backfills should_combine_resistance and makes it non-null', async () => {
    const db = new PGlite()
    await db.waitReady
    await db.exec(`
      CREATE TABLE schema_version (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE TABLE equipment_defs (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name TEXT NOT NULL,
        is_combinable BOOLEAN NOT NULL,
        unit TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE TABLE exercise_defs (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name TEXT NOT NULL,
        description TEXT,
        quantifier_type TEXT NOT NULL,
        resistance_equipment_id UUID REFERENCES equipment_defs(id) ON DELETE RESTRICT,
        should_combine_resistance BOOLEAN,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      INSERT INTO schema_version (version, name) VALUES
        (0, 'init'),
        (1, 'rename_progression_body_quantities'),
        (2, 'view_state_and_planned_axes'),
        (3, 'remarkable_cammi'),
        (4, 'drop_quantifier_rule_and_selected_pieces'),
        (5, 'program'),
        (6, 'rest_ranges');
      INSERT INTO exercise_defs (id, name, quantifier_type, should_combine_resistance)
      VALUES ('00000000-0000-4000-8000-000000000001', 'Pushup', 'reps', NULL);
    `)

    await runMigrations(db)

    const row = await db.query<{ should_combine_resistance: boolean }>(
      `SELECT should_combine_resistance FROM exercise_defs WHERE id = '00000000-0000-4000-8000-000000000001'`,
    )
    expect(row.rows).toEqual([{ should_combine_resistance: false }])

    const column = await db.query<{ is_nullable: string }>(`
      SELECT is_nullable
      FROM information_schema.columns
      WHERE table_name = 'exercise_defs'
        AND column_name = 'should_combine_resistance'
    `)
    expect(column.rows[0]!.is_nullable).toBe('NO')
  })

  it('backfills plannedSets/plannedReps for pre-existing linear progression rows', async () => {
    // Simulate a DB that pre-dates the planned-axes domain change: progression
    // rows exist with bodies lacking plannedSets/plannedReps. Migration 2's
    // backfill must derive them as the sorted-unique set of values used by
    // each body's volumeSets.
    const db = new PGlite()
    await db.waitReady
    await db.exec(CREATE_PREEXISTING)
    await db.query(
      `INSERT INTO equipment_defs (id, name, is_combinable, unit)
       VALUES ('00000000-0000-4000-8000-000000000001', 'eq', false, 'kg')`,
    )
    await db.query(
      `INSERT INTO exercise_defs (id, name, quantifier_type, quantifier_rule)
       VALUES ('00000000-0000-4000-8000-000000000002', 'ex', 'reps',
               '{"kind":"min-max","min":1,"max":20}'::jsonb)`,
    )
    // Linear body with two volumeSets: sets ∈ {3,5}, quantifierValue ∈ {5,8}
    await db.query(
      `INSERT INTO progression_defs (id, name, exercise_id, body_kind, body)
       VALUES ('00000000-0000-4000-8000-000000000003', 'p',
               '00000000-0000-4000-8000-000000000002', 'linear',
               '{"kind":"linear","volumeSets":[
                  {"sets":5,"quantifierValue":8,"resistanceSource":[]},
                  {"sets":3,"quantifierValue":5,"resistanceSource":[]}
                ]}'::jsonb)`,
    )

    await runMigrations(db)

    const row = await db.query<{ body: { plannedSets: number[]; plannedReps: number[] } }>(
      `SELECT body FROM progression_defs WHERE id = '00000000-0000-4000-8000-000000000003'`,
    )
    expect(row.rows[0]!.body.plannedSets).toEqual([3, 5])
    expect(row.rows[0]!.body.plannedReps).toEqual([5, 8])
  })

  it('backfills plannedSets/plannedReps for pre-existing heavyLight progression rows', async () => {
    const db = new PGlite()
    await db.waitReady
    await db.exec(CREATE_PREEXISTING)
    await db.query(
      `INSERT INTO equipment_defs (id, name, is_combinable, unit)
       VALUES ('00000000-0000-4000-8000-000000000001', 'eq', false, 'kg')`,
    )
    await db.query(
      `INSERT INTO exercise_defs (id, name, quantifier_type, quantifier_rule)
       VALUES ('00000000-0000-4000-8000-000000000002', 'ex', 'reps',
               '{"kind":"min-max","min":1,"max":20}'::jsonb)`,
    )
    // heavyLight: heavy uses sets=3 reps=3, light uses sets=5 reps=8. Union
    // across both → plannedSets=[3,5], plannedReps=[3,8].
    await db.query(
      `INSERT INTO progression_defs (id, name, exercise_id, body_kind, body)
       VALUES ('00000000-0000-4000-8000-000000000003', 'p',
               '00000000-0000-4000-8000-000000000002', 'heavyLight',
               '{"kind":"heavyLight","volumeSets":[{
                  "heavy":{"sets":3,"quantifierValue":3,"resistanceSource":[]},
                  "light":{"sets":5,"quantifierValue":8,"resistanceSource":[]}
                }]}'::jsonb)`,
    )

    await runMigrations(db)

    const row = await db.query<{ body: { plannedSets: number[]; plannedReps: number[] } }>(
      `SELECT body FROM progression_defs WHERE id = '00000000-0000-4000-8000-000000000003'`,
    )
    expect(row.rows[0]!.body.plannedSets).toEqual([3, 5])
    expect(row.rows[0]!.body.plannedReps).toEqual([3, 8])
  })

  it('migrates positional rest durationSeconds to a fixed range', async () => {
    const db = await makeVersion5Db()
    await db.query(
      `INSERT INTO program_activity (id, kind, body)
       VALUES ('00000000-0000-4000-8000-000000000001', 'rest',
               '{"kind":"rest","durationSeconds":90,"label":"between lifts"}'::jsonb)`,
    )

    await runMigrations(db)

    const row = await db.query<{ body: object }>(
      `SELECT body FROM program_activity WHERE id = '00000000-0000-4000-8000-000000000001'`,
    )
    expect(row.rows[0]!.body).toEqual({
      kind: 'rest',
      label: 'between lifts',
      range: { minSeconds: 90, defaultSeconds: 90, maxSeconds: 90 },
    })
  })

  it('migrates freestyle fallback scalar rest to a fixed range', async () => {
    const db = await makeVersion5Db()
    await db.query(
      `INSERT INTO program_activity (id, kind, body)
       VALUES ('00000000-0000-4000-8000-000000000001', 'exercise',
               '{"kind":"exercise","exerciseId":"00000000-0000-4000-8000-000000000002",
                 "fallback":{"sets":3,"quantifierValue":8,"restBetweenSets":75}}'::jsonb)`,
    )

    await runMigrations(db)

    const row = await db.query<{ body: object }>(
      `SELECT body FROM program_activity WHERE id = '00000000-0000-4000-8000-000000000001'`,
    )
    expect(row.rows[0]!.body).toEqual({
      kind: 'exercise',
      exerciseId: '00000000-0000-4000-8000-000000000002',
      fallback: {
        sets: 3,
        quantifierValue: 8,
        restBetweenSets: { minSeconds: 75, defaultSeconds: 75, maxSeconds: 75 },
      },
    })
  })

  it.each([
    { label: 'malformed string', durationSeconds: 'ninety' },
    { label: 'non-positive number', durationSeconds: 0 },
    { label: 'non-integer number', durationSeconds: 1.5 },
  ])('rejects positional rest $label transactionally', async ({ durationSeconds }) => {
    const db = await makeVersion5Db()
    const body = { kind: 'rest', durationSeconds }
    await db.query(
      `INSERT INTO program_activity (id, kind, body)
       VALUES ('00000000-0000-4000-8000-000000000001', 'rest', $1::jsonb)`,
      [JSON.stringify(body)],
    )

    await expect(runMigrations(db)).rejects.toThrow(
      /legacy positional rest durationSeconds must be a positive integer/,
    )

    const versions = await db.query<{ version: number }>(
      'SELECT version FROM schema_version ORDER BY version',
    )
    expect(versions.rows).toEqual(VERSION_5_ROWS.map(({ version }) => ({ version })))
    const row = await db.query<{ body: object }>(
      `SELECT body FROM program_activity WHERE id = '00000000-0000-4000-8000-000000000001'`,
    )
    expect(row.rows[0]!.body).toEqual(body)
  })

  it.each([
    { label: 'malformed string', restBetweenSets: 'ninety' },
    { label: 'non-positive number', restBetweenSets: 0 },
    { label: 'non-integer number', restBetweenSets: 1.5 },
  ])('rejects freestyle fallback rest $label transactionally', async ({ restBetweenSets }) => {
    const db = await makeVersion5Db()
    const positionalBody = { kind: 'rest', durationSeconds: 90 }
    const freestyleBody = {
      kind: 'exercise',
      exerciseId: '00000000-0000-4000-8000-000000000002',
      fallback: { sets: 3, quantifierValue: 8, restBetweenSets },
    }
    await db.query(
      `INSERT INTO program_activity (id, kind, body)
       VALUES ('00000000-0000-4000-8000-000000000001', 'rest', $1::jsonb),
              ('00000000-0000-4000-8000-000000000002', 'exercise', $2::jsonb)`,
      [JSON.stringify(positionalBody), JSON.stringify(freestyleBody)],
    )

    await expect(runMigrations(db)).rejects.toThrow(
      /legacy freestyle fallback restBetweenSets must be a positive integer/,
    )

    const versions = await db.query<{ version: number }>(
      'SELECT version FROM schema_version ORDER BY version',
    )
    expect(versions.rows).toEqual(VERSION_5_ROWS.map(({ version }) => ({ version })))
    const rows = await db.query<{ body: object }>(
      'SELECT body FROM program_activity ORDER BY id',
    )
    expect(rows.rows.map(row => row.body)).toEqual([positionalBody, freestyleBody])
  })

  it('collapses agreeing linear step rests to a body-level fixed range', async () => {
    const db = await makeVersion5Db()
    await db.query(
      `INSERT INTO progression_defs (id, body)
       VALUES ('00000000-0000-4000-8000-000000000003',
               '{"kind":"linear","plannedSets":[3],"plannedReps":[5,8],"volumeSets":[
                  {"sets":3,"quantifierValue":5,"resistanceSource":[],"restBetweenSets":120},
                  {"sets":3,"quantifierValue":8,"resistanceSource":[],"restBetweenSets":120}
                ]}'::jsonb)`,
    )

    await runMigrations(db)

    const row = await db.query<{ body: object }>(
      `SELECT body FROM progression_defs WHERE id = '00000000-0000-4000-8000-000000000003'`,
    )
    expect(row.rows[0]!.body).toEqual({
      kind: 'linear',
      plannedSets: [3],
      plannedReps: [5, 8],
      restBetweenSets: { minSeconds: 120, defaultSeconds: 120, maxSeconds: 120 },
      volumeSets: [
        { sets: 3, quantifierValue: 5, resistanceSource: [] },
        { sets: 3, quantifierValue: 8, resistanceSource: [] },
      ],
    })
  })

  it('collapses agreeing heavyLight side rests to a shared body-level fixed range', async () => {
    const db = await makeVersion5Db()
    await db.query(
      `INSERT INTO progression_defs (id, body)
       VALUES ('00000000-0000-4000-8000-000000000003',
               '{"kind":"heavyLight","plannedSets":[3,5],"plannedReps":[3,8],"volumeSets":[{
                  "heavy":{"sets":3,"quantifierValue":3,"resistanceSource":[],"restBetweenSets":90},
                  "light":{"sets":5,"quantifierValue":8,"resistanceSource":[],"restBetweenSets":90}
                }]}'::jsonb)`,
    )

    await runMigrations(db)

    const row = await db.query<{ body: object }>(
      `SELECT body FROM progression_defs WHERE id = '00000000-0000-4000-8000-000000000003'`,
    )
    expect(row.rows[0]!.body).toEqual({
      kind: 'heavyLight',
      plannedSets: [3, 5],
      plannedReps: [3, 8],
      restBetweenSets: {
        shared: { minSeconds: 90, defaultSeconds: 90, maxSeconds: 90 },
      },
      volumeSets: [{
        heavy: { sets: 3, quantifierValue: 3, resistanceSource: [] },
        light: { sets: 5, quantifierValue: 8, resistanceSource: [] },
      }],
    })
  })

  it('rejects conflicting legacy progression rests transactionally', async () => {
    const db = await makeVersion5Db()
    await db.query(
      `INSERT INTO program_activity (id, kind, body)
       VALUES ('00000000-0000-4000-8000-000000000001', 'rest',
               '{"kind":"rest","durationSeconds":90}'::jsonb)`,
    )
    await db.query(
      `INSERT INTO progression_defs (id, body)
       VALUES ('00000000-0000-4000-8000-000000000003',
               '{"kind":"linear","plannedSets":[3],"plannedReps":[5,8],"volumeSets":[
                  {"sets":3,"quantifierValue":5,"resistanceSource":[],"restBetweenSets":60},
                  {"sets":3,"quantifierValue":8,"resistanceSource":[],"restBetweenSets":90}
                ]}'::jsonb)`,
    )

    await expect(runMigrations(db)).rejects.toThrow(
      /legacy step-level rests disagree for progression 00000000-0000-4000-8000-000000000003/,
    )

    const versions = await db.query<{ version: number }>(
      'SELECT version FROM schema_version ORDER BY version',
    )
    expect(versions.rows).toEqual(VERSION_5_ROWS.map(({ version }) => ({ version })))
    const row = await db.query<{ body: { volumeSets: object[] } }>(
      `SELECT body FROM progression_defs WHERE id = '00000000-0000-4000-8000-000000000003'`,
    )
    expect(row.rows[0]!.body.volumeSets).toEqual([
      { sets: 3, quantifierValue: 5, resistanceSource: [], restBetweenSets: 60 },
      { sets: 3, quantifierValue: 8, resistanceSource: [], restBetweenSets: 90 },
    ])
    const activity = await db.query<{ body: object }>(
      `SELECT body FROM program_activity WHERE id = '00000000-0000-4000-8000-000000000001'`,
    )
    expect(activity.rows[0]!.body).toEqual({ kind: 'rest', durationSeconds: 90 })
  })

  it('rejects malformed non-numeric legacy progression rest instead of erasing it', async () => {
    const db = await makeVersion5Db()
    await db.query(
      `INSERT INTO progression_defs (id, body)
       VALUES ('00000000-0000-4000-8000-000000000003',
               '{"kind":"linear","plannedSets":[3],"plannedReps":[5],"volumeSets":[
                  {"sets":3,"quantifierValue":5,"resistanceSource":[],"restBetweenSets":"ninety"}
                ]}'::jsonb)`,
    )

    await expect(runMigrations(db)).rejects.toThrow(
      /legacy step-level rest must be numeric for progression 00000000-0000-4000-8000-000000000003/,
    )

    const row = await db.query<{ body: { volumeSets: object[] } }>(
      `SELECT body FROM progression_defs WHERE id = '00000000-0000-4000-8000-000000000003'`,
    )
    expect(row.rows[0]!.body.volumeSets).toEqual([
      { sets: 3, quantifierValue: 5, resistanceSource: [], restBetweenSets: 'ninety' },
    ])
  })

  it.each([
    { label: 'non-positive number', restBetweenSets: 0 },
    { label: 'non-integer number', restBetweenSets: 1.5 },
  ])('rejects linear progression rest $label transactionally', async ({ restBetweenSets }) => {
    const db = await makeVersion5Db()
    const activityBody = { kind: 'rest', durationSeconds: 90 }
    const progressionBody = {
      kind: 'linear',
      plannedSets: [3],
      plannedReps: [5],
      volumeSets: [{ sets: 3, quantifierValue: 5, resistanceSource: [], restBetweenSets }],
    }
    await db.query(
      `INSERT INTO program_activity (id, kind, body)
       VALUES ('00000000-0000-4000-8000-000000000001', 'rest', $1::jsonb)`,
      [JSON.stringify(activityBody)],
    )
    await db.query(
      `INSERT INTO progression_defs (id, body)
       VALUES ('00000000-0000-4000-8000-000000000003', $1::jsonb)`,
      [JSON.stringify(progressionBody)],
    )

    await expect(runMigrations(db)).rejects.toThrow(
      /legacy step-level rest must be a positive integer for progression 00000000-0000-4000-8000-000000000003/,
    )

    const versions = await db.query<{ version: number }>(
      'SELECT version FROM schema_version ORDER BY version',
    )
    expect(versions.rows).toEqual(VERSION_5_ROWS.map(({ version }) => ({ version })))
    const activity = await db.query<{ body: object }>(
      `SELECT body FROM program_activity WHERE id = '00000000-0000-4000-8000-000000000001'`,
    )
    expect(activity.rows[0]!.body).toEqual(activityBody)
    const progression = await db.query<{ body: object }>(
      `SELECT body FROM progression_defs WHERE id = '00000000-0000-4000-8000-000000000003'`,
    )
    expect(progression.rows[0]!.body).toEqual(progressionBody)
  })

  it.each([
    { label: 'non-positive number', restBetweenSets: 0 },
    { label: 'non-integer number', restBetweenSets: 1.5 },
  ])('rejects heavyLight progression rest $label transactionally', async ({ restBetweenSets }) => {
    const db = await makeVersion5Db()
    const activityBody = { kind: 'rest', durationSeconds: 90 }
    const progressionBody = {
      kind: 'heavyLight',
      plannedSets: [3, 5],
      plannedReps: [3, 8],
      volumeSets: [{
        heavy: { sets: 3, quantifierValue: 3, resistanceSource: [], restBetweenSets },
        light: { sets: 5, quantifierValue: 8, resistanceSource: [], restBetweenSets },
      }],
    }
    await db.query(
      `INSERT INTO program_activity (id, kind, body)
       VALUES ('00000000-0000-4000-8000-000000000001', 'rest', $1::jsonb)`,
      [JSON.stringify(activityBody)],
    )
    await db.query(
      `INSERT INTO progression_defs (id, body)
       VALUES ('00000000-0000-4000-8000-000000000003', $1::jsonb)`,
      [JSON.stringify(progressionBody)],
    )

    await expect(runMigrations(db)).rejects.toThrow(
      /legacy step-level rest must be a positive integer for progression 00000000-0000-4000-8000-000000000003/,
    )

    const versions = await db.query<{ version: number }>(
      'SELECT version FROM schema_version ORDER BY version',
    )
    expect(versions.rows).toEqual(VERSION_5_ROWS.map(({ version }) => ({ version })))
    const activity = await db.query<{ body: object }>(
      `SELECT body FROM program_activity WHERE id = '00000000-0000-4000-8000-000000000001'`,
    )
    expect(activity.rows[0]!.body).toEqual(activityBody)
    const progression = await db.query<{ body: object }>(
      `SELECT body FROM progression_defs WHERE id = '00000000-0000-4000-8000-000000000003'`,
    )
    expect(progression.rows[0]!.body).toEqual(progressionBody)
  })

  it('rejects disagreeing heavyLight legacy side rests', async () => {
    const db = await makeVersion5Db()
    await db.query(
      `INSERT INTO progression_defs (id, body)
       VALUES ('00000000-0000-4000-8000-000000000003',
               '{"kind":"heavyLight","plannedSets":[3,5],"plannedReps":[3,8],"volumeSets":[{
                  "heavy":{"sets":3,"quantifierValue":3,"resistanceSource":[],"restBetweenSets":90},
                  "light":{"sets":5,"quantifierValue":8,"resistanceSource":[],"restBetweenSets":120}
                }]}'::jsonb)`,
    )

    await expect(runMigrations(db)).rejects.toThrow(
      /legacy step-level rests disagree for progression 00000000-0000-4000-8000-000000000003/,
    )

    const row = await db.query<{ body: { volumeSets: object[] } }>(
      `SELECT body FROM progression_defs WHERE id = '00000000-0000-4000-8000-000000000003'`,
    )
    expect(row.rows[0]!.body.volumeSets).toEqual([{
      heavy: { sets: 3, quantifierValue: 3, resistanceSource: [], restBetweenSets: 90 },
      light: { sets: 5, quantifierValue: 8, resistanceSource: [], restBetweenSets: 120 },
    }])
  })

  it('leaves heavyLight progression without restBetweenSets when no step-level rests exist', async () => {
    const db = await makeVersion5Db()
    await db.query(
      `INSERT INTO progression_defs (id, body)
       VALUES ('00000000-0000-4000-8000-000000000003',
               '{"kind":"heavyLight","plannedSets":[3,5],"plannedReps":[3,8],"volumeSets":[{
                  "heavy":{"sets":3,"quantifierValue":3,"resistanceSource":[]},
                  "light":{"sets":5,"quantifierValue":8,"resistanceSource":[]}
                }]}'::jsonb)`,
    )

    await runMigrations(db)

    const row = await db.query<{ body: object }>(
      `SELECT body FROM progression_defs WHERE id = '00000000-0000-4000-8000-000000000003'`,
    )
    expect(row.rows[0]!.body).toEqual({
      kind: 'heavyLight',
      plannedSets: [3, 5],
      plannedReps: [3, 8],
      volumeSets: [{
        heavy: { sets: 3, quantifierValue: 3, resistanceSource: [] },
        light: { sets: 5, quantifierValue: 8, resistanceSource: [] },
      }],
    })
  })

  it('rejects linear progression with partial step-level rest coverage', async () => {
    const db = await makeVersion5Db()
    await db.query(
      `INSERT INTO progression_defs (id, body)
       VALUES ('00000000-0000-4000-8000-000000000003',
               '{"kind":"linear","plannedSets":[3],"plannedReps":[5,8],"volumeSets":[
                  {"sets":3,"quantifierValue":5,"resistanceSource":[],"restBetweenSets":90},
                  {"sets":3,"quantifierValue":8,"resistanceSource":[]}
                ]}'::jsonb)`,
    )

    await expect(runMigrations(db)).rejects.toThrow(
      /mixed step-level rest coverage for progression 00000000-0000-4000-8000-000000000003/,
    )

    const row = await db.query<{ body: { volumeSets: object[] } }>(
      `SELECT body FROM progression_defs WHERE id = '00000000-0000-4000-8000-000000000003'`,
    )
    expect(row.rows[0]!.body.volumeSets).toEqual([
      { sets: 3, quantifierValue: 5, resistanceSource: [], restBetweenSets: 90 },
      { sets: 3, quantifierValue: 8, resistanceSource: [] },
    ])
  })

  it('rejects heavyLight progression with partial step-level rest coverage', async () => {
    const db = await makeVersion5Db()
    await db.query(
      `INSERT INTO progression_defs (id, body)
       VALUES ('00000000-0000-4000-8000-000000000003',
               '{"kind":"heavyLight","plannedSets":[3,5],"plannedReps":[3,8],"volumeSets":[
                  {"heavy":{"sets":3,"quantifierValue":3,"resistanceSource":[],"restBetweenSets":90},
                   "light":{"sets":5,"quantifierValue":8,"resistanceSource":[],"restBetweenSets":90}},
                  {"heavy":{"sets":3,"quantifierValue":3,"resistanceSource":[]},
                   "light":{"sets":5,"quantifierValue":8,"resistanceSource":[]}}
                ]}'::jsonb)`,
    )

    await expect(runMigrations(db)).rejects.toThrow(
      /mixed step-level rest coverage for progression 00000000-0000-4000-8000-000000000003/,
    )

    const row = await db.query<{ body: { volumeSets: object[] } }>(
      `SELECT body FROM progression_defs WHERE id = '00000000-0000-4000-8000-000000000003'`,
    )
    expect(row.rows[0]!.body.volumeSets).toEqual([
      { heavy: { sets: 3, quantifierValue: 3, resistanceSource: [], restBetweenSets: 90 }, light: { sets: 5, quantifierValue: 8, resistanceSource: [], restBetweenSets: 90 } },
      { heavy: { sets: 3, quantifierValue: 3, resistanceSource: [] }, light: { sets: 5, quantifierValue: 8, resistanceSource: [] } },
    ])
  })

  it('rejects heavyLight progression where only one side of a pair has step-level rest', async () => {
    const db = await makeVersion5Db()
    await db.query(
      `INSERT INTO progression_defs (id, body)
       VALUES ('00000000-0000-4000-8000-000000000003',
               '{"kind":"heavyLight","plannedSets":[3,5],"plannedReps":[3,8],"volumeSets":[{
                  "heavy":{"sets":3,"quantifierValue":3,"resistanceSource":[],"restBetweenSets":90},
                  "light":{"sets":5,"quantifierValue":8,"resistanceSource":[]}
                }]}'::jsonb)`,
    )

    await expect(runMigrations(db)).rejects.toThrow(
      /mixed step-level rest coverage for progression 00000000-0000-4000-8000-000000000003/,
    )

    const row = await db.query<{ body: { volumeSets: object[] } }>(
      `SELECT body FROM progression_defs WHERE id = '00000000-0000-4000-8000-000000000003'`,
    )
    expect(row.rows[0]!.body.volumeSets).toEqual([{
      heavy: { sets: 3, quantifierValue: 3, resistanceSource: [], restBetweenSets: 90 },
      light: { sets: 5, quantifierValue: 8, resistanceSource: [] },
    }])
  })
})
