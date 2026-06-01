# Rest Ranges Design

## Goal

Fully integrate authored rest definitions across progression and program
authoring. Every rest stores an allowed range plus a default. Progression rest
between sets becomes progression-wide rather than step-specific.

Workout execution is out of scope. A future workout session will initially use
the authored default and may expose quick min/max actions or temporary
session-local adjustments.

## Scope

Included:

- A reusable `RestRange` domain primitive.
- Progression-wide rest between sets.
- Heavy/Light shared rest with optional whole-progression side overrides.
- Optional freestyle-slot rest between sets.
- Required positional rest activities between exercises.
- Persistence, migrations, authoring UI, and tests.

Out of scope:

- Workout execution timers.
- Session-local rest adjustment.
- Runtime quick actions for min/max.
- Timer grouping by warmup/main/cooldown.

## Domain Model

Add one reusable domain primitive:

```ts
type RestRange = {
  readonly minSeconds: PositiveInt
  readonly defaultSeconds: PositiveInt
  readonly maxSeconds: PositiveInt
}
```

Its smart constructor accepts plain numbers and enforces:

```ts
minSeconds <= defaultSeconds && defaultSeconds <= maxSeconds
```

All three values must be positive integers.

### Positional Rest

A rest activity between exercises always requires a range:

```ts
type RestPeriod = {
  readonly kind: 'rest'
  readonly range: RestRange
  readonly label?: string
}
```

Heavy/Light variation remains represented by concrete authored days. Inverting
a day copies positional rest activities. The author may then edit the copied
ranges independently.

### Freestyle Slot Rest

A slot without a progression keeps optional rest between sets:

```ts
fallback?: {
  readonly sets: PositiveInt
  readonly quantifierValue: PositiveInt
  readonly restBetweenSets?: RestRange
}
```

### Progression Rest

Remove `restBetweenSets` from `VolumeSet`. Progression steps no longer contain
rest configuration.

Linear progression bodies have one optional progression-wide range:

```ts
type LinearProgressionBody = {
  readonly kind: 'linear'
  readonly restBetweenSets?: RestRange
  // existing fields
}
```

Heavy/Light progression bodies have an optional shared baseline with optional
whole-progression side overrides:

```ts
type HeavyLightRest = {
  readonly shared: RestRange
  readonly heavy?: RestRange
  readonly light?: RestRange
}

type HeavyLightProgressionBody = {
  readonly kind: 'heavyLight'
  readonly restBetweenSets?: HeavyLightRest
  // existing fields
}
```

Overrides cannot exist without `shared`. A missing side override falls back to
`shared`.

## Persistence

Persist `RestRange` objects directly inside the existing JSONB bodies.

Update:

- Progression body persisted types and Zod schemas.
- Program activity persisted types and Zod schemas.
- Mappers in both directions.
- Repository round-trip tests.

The current scalar progression rest support is incomplete: the domain
`VolumeSet` contains `restBetweenSets`, but progression persistence mappers and
validators omit it. This change replaces that partial model rather than
extending it.

## Migration

Add a version-gated SQL migration. Convert every persisted scalar rest:

```ts
90 -> {
  minSeconds: 90,
  defaultSeconds: 90,
  maxSeconds: 90
}
```

Conversions:

- Positional `RestPeriod.durationSeconds` becomes `RestPeriod.range`.
- Freestyle `fallback.restBetweenSets` scalars become fixed ranges.
- Legacy per-step progression rests move to the progression body.

Legacy progression conflict handling:

- No configured step rests: omit progression-wide rest.
- All configured step rests agree: migrate the scalar to a fixed
  progression-wide range.
- Heavy/Light arms or progression steps disagree: fail migration with a clear
  error identifying the progression ID. Do not silently discard values or pick
  one arbitrarily.

The progression persistence omission means normally saved databases are
unlikely to contain legacy per-step rests. The migration still handles them
defensively because JSONB may have been written by earlier development builds
or operator SQL.

## Authoring UI

Create a reusable `RestRangeEditor`.

Visible fields:

- `Min`
- `Default`
- `Max`

Action:

- `Set all from default`

`Set all` copies the current default into min and max. This provides fixed-rest
shorthand while keeping the range visible.

Validation:

- Positive integers only.
- Inline error when `min > default` or `default > max`.
- Domain smart constructors remain the final authority on save.

### Optional Rest

Progression and freestyle rests are optional:

- Initially show `Add rest between sets`.
- Tapping it reveals `RestRangeEditor` and `Remove rest`.
- Newly added optional rests start empty.

### Positional Rest

A positional rest activity always shows `RestRangeEditor` because the activity
cannot exist without a duration.

- Newly added positional rests start at `60 / 60 / 60`.
- Keep the optional label.

### Heavy/Light Progression Rest

Use a compact override flow:

- Show the shared `RestRangeEditor` first.
- Show `+ Heavy override` and `+ Light override`.
- Adding an override copies the current shared range.
- Each revealed override has its own editor and `Remove override`.
- A missing side override inherits shared rest.

## Service Flow

No new service layer is needed.

Existing services continue to:

1. Accept plain input shapes.
2. Resolve referenced definitions.
3. Call smart constructors.
4. Persist trusted domain objects.
5. Re-validate JSONB and rerun smart constructors on reads.

The reusable `RestRange` constructor is called from progression and program
constructors.

## Error Handling

Use existing `InvariantViolationError` conventions.

Expected paths include:

- `restBetweenSets.minSeconds`
- `restBetweenSets.defaultSeconds`
- `restBetweenSets.maxSeconds`
- `restBetweenSets.heavy`
- `activities[n].range`

Migration conflicts identify the affected progression ID and explain that
legacy step-level rests disagree.

## Testing

### Domain

- Accept valid ranges, including fixed ranges.
- Reject non-positive values.
- Reject `min > default` and `default > max`.
- Verify each owner uses the shared constructor.
- Verify Heavy/Light overrides require shared rest.
- Verify side fallback resolution returns an override when present and shared
  rest otherwise.
- Confirm `VolumeSet` no longer accepts per-step rest.

### Persistence

- Round-trip linear progression rest.
- Round-trip Heavy/Light shared rest with zero, one, and two overrides.
- Round-trip positional rest ranges.
- Round-trip freestyle rest ranges.
- Reject corrupted JSONB shapes on read.
- Verify scalar-to-fixed-range migration.
- Verify conflicting legacy progression rests stop migration clearly.

### UI

- Add and remove optional rest.
- Edit min/default/max.
- Use `Set all from default`.
- Show inline invalid-order errors.
- Create and remove Heavy and Light overrides.
- Confirm new overrides copy shared values.
- Reopen saved definitions and display persisted ranges.
- Confirm new positional rest starts at `60 / 60 / 60`.

## Documentation

Update `docs/specs/program-definition.md` to replace scalar and per-step rest
language with progression-wide ranges and Heavy/Light overrides.

