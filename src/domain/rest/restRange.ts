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

export function makeRestRange(input: RestRangeInput, path = 'restRange'): RestRange {
  const minSeconds = positiveInt(input.minSeconds)
  const defaultSeconds = positiveInt(input.defaultSeconds)
  const maxSeconds = positiveInt(input.maxSeconds)

  if (minSeconds > defaultSeconds) {
    throw new InvariantViolationError(`${path}.minSeconds`, 'must be <= defaultSeconds')
  }
  if (defaultSeconds > maxSeconds) {
    throw new InvariantViolationError(`${path}.defaultSeconds`, 'must be <= maxSeconds')
  }

  return { minSeconds, defaultSeconds, maxSeconds }
}
