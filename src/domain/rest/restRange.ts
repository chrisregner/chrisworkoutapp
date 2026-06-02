import { InvariantViolationError, type PositiveInt, positiveInt } from '../primitives'

export type RestRange = {
  readonly minSeconds: PositiveInt
  readonly defaultSeconds: PositiveInt
  readonly maxSeconds: PositiveInt
}

export type RestRangeInput = {
  minSeconds: number
  defaultSeconds: number
  maxSeconds: number
}

export type HeavyLightRest = {
  readonly shared: RestRange
  readonly heavy?: RestRange
  readonly light?: RestRange
}

export type HeavyLightRestInput = {
  shared: RestRangeInput
  heavy?: RestRangeInput
  light?: RestRangeInput
}

function positiveIntAtPath(value: number, path: string): PositiveInt {
  try {
    return positiveInt(value)
  } catch (error) {
    if (error instanceof InvariantViolationError) {
      throw new InvariantViolationError(path, error.reason)
    }
    throw error
  }
}

export function makeRestRange(input: RestRangeInput, path = 'restRange'): RestRange {
  const minSeconds = positiveIntAtPath(input.minSeconds, `${path}.minSeconds`)
  const defaultSeconds = positiveIntAtPath(input.defaultSeconds, `${path}.defaultSeconds`)
  const maxSeconds = positiveIntAtPath(input.maxSeconds, `${path}.maxSeconds`)

  if (minSeconds > defaultSeconds) {
    throw new InvariantViolationError(`${path}.minSeconds`, 'must be <= defaultSeconds')
  }
  if (defaultSeconds > maxSeconds) {
    throw new InvariantViolationError(`${path}.defaultSeconds`, 'must be <= maxSeconds')
  }

  return { minSeconds, defaultSeconds, maxSeconds }
}

export function makeHeavyLightRest(
  input: HeavyLightRestInput,
  path = 'restBetweenSets',
): HeavyLightRest {
  return {
    shared: makeRestRange(input.shared, `${path}.shared`),
    ...(input.heavy !== undefined ? { heavy: makeRestRange(input.heavy, `${path}.heavy`) } : {}),
    ...(input.light !== undefined ? { light: makeRestRange(input.light, `${path}.light`) } : {}),
  }
}

export function resolveHeavyLightRest(
  rest: HeavyLightRest | undefined,
  side: 'heavy' | 'light',
): RestRange | undefined {
  return rest?.[side] ?? rest?.shared
}
