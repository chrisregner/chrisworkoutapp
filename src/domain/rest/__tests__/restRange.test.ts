import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { InvariantViolationError } from '../../primitives'
import { makeHeavyLightRest, makeRestRange, resolveHeavyLightRest } from '..'

describe('makeRestRange', () => {
  it('builds a valid ordered rest range', () => {
    expect(makeRestRange({ minSeconds: 60, defaultSeconds: 90, maxSeconds: 120 })).toEqual({
      minSeconds: 60,
      defaultSeconds: 90,
      maxSeconds: 120,
    })
  })

  it('accepts equal values', () => {
    expect(makeRestRange({ minSeconds: 90, defaultSeconds: 90, maxSeconds: 90 })).toEqual({
      minSeconds: 90,
      defaultSeconds: 90,
      maxSeconds: 90,
    })
  })

  it('rejects non-positive values with contextual field paths', () => {
    expect(() =>
      makeRestRange({ minSeconds: 0, defaultSeconds: 90, maxSeconds: 120 }, 'restBetweenSets'),
    ).toThrow(
      new InvariantViolationError(
        'restBetweenSets.minSeconds',
        'expected integer >= 1, got 0',
      ),
    )
    expect(() =>
      makeRestRange({ minSeconds: 60, defaultSeconds: -1, maxSeconds: 120 }, 'restBetweenSets'),
    ).toThrow(
      new InvariantViolationError(
        'restBetweenSets.defaultSeconds',
        'expected integer >= 1, got -1',
      ),
    )
    expect(() =>
      makeRestRange({ minSeconds: 60, defaultSeconds: 90, maxSeconds: 0 }, 'restBetweenSets'),
    ).toThrow(
      new InvariantViolationError(
        'restBetweenSets.maxSeconds',
        'expected integer >= 1, got 0',
      ),
    )
  })

  it('rejects non-integer values with contextual field paths', () => {
    expect(() =>
      makeRestRange({ minSeconds: 0.5, defaultSeconds: 90, maxSeconds: 120 }, 'restBetweenSets'),
    ).toThrow(
      new InvariantViolationError(
        'restBetweenSets.minSeconds',
        'expected integer >= 1, got 0.5',
      ),
    )
    expect(() =>
      makeRestRange({ minSeconds: 60, defaultSeconds: 90.5, maxSeconds: 120 }, 'restBetweenSets'),
    ).toThrow(
      new InvariantViolationError(
        'restBetweenSets.defaultSeconds',
        'expected integer >= 1, got 90.5',
      ),
    )
    expect(() =>
      makeRestRange({ minSeconds: 60, defaultSeconds: 90, maxSeconds: 120.5 }, 'restBetweenSets'),
    ).toThrow(
      new InvariantViolationError(
        'restBetweenSets.maxSeconds',
        'expected integer >= 1, got 120.5',
      ),
    )
  })

  it('rejects minSeconds greater than defaultSeconds with the minSeconds path', () => {
    expect(() =>
      makeRestRange({ minSeconds: 91, defaultSeconds: 90, maxSeconds: 120 }, 'restBetweenSets'),
    ).toThrow(
      new InvariantViolationError(
        'restBetweenSets.minSeconds',
        'must be <= defaultSeconds',
      ),
    )
  })

  it('rejects defaultSeconds greater than maxSeconds with the defaultSeconds path', () => {
    expect(() =>
      makeRestRange({ minSeconds: 60, defaultSeconds: 121, maxSeconds: 120 }, 'activities[0].range'),
    ).toThrow(
      new InvariantViolationError(
        'activities[0].range.defaultSeconds',
        'must be <= maxSeconds',
      ),
    )
  })

  it('property: any positive ordered integer triple builds unchanged', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 10_000 }),
        fc.integer({ min: 0, max: 10_000 }),
        fc.integer({ min: 0, max: 10_000 }),
        (minSeconds, defaultOffset, maxOffset) => {
          const defaultSeconds = minSeconds + defaultOffset
          const maxSeconds = defaultSeconds + maxOffset
          expect(makeRestRange({ minSeconds, defaultSeconds, maxSeconds })).toEqual({
            minSeconds,
            defaultSeconds,
            maxSeconds,
          })
        },
      ),
    )
  })

  it('property: any positive minSeconds greater than defaultSeconds is rejected', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 10_000 }),
        fc.integer({ min: 1, max: 10_000 }),
        (defaultSeconds, minOffset) => {
          expect(() =>
            makeRestRange({
              minSeconds: defaultSeconds + minOffset,
              defaultSeconds,
              maxSeconds: defaultSeconds,
            }),
          ).toThrow(InvariantViolationError)
        },
      ),
    )
  })

  it('property: any positive defaultSeconds greater than maxSeconds is rejected', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 10_000 }),
        fc.integer({ min: 1, max: 10_000 }),
        (maxSeconds, defaultOffset) => {
          expect(() =>
            makeRestRange({
              minSeconds: maxSeconds,
              defaultSeconds: maxSeconds + defaultOffset,
              maxSeconds,
            }),
          ).toThrow(InvariantViolationError)
        },
      ),
    )
  })
})

describe('makeHeavyLightRest', () => {
  const shared = { minSeconds: 60, defaultSeconds: 90, maxSeconds: 120 }
  const heavy = { minSeconds: 120, defaultSeconds: 150, maxSeconds: 180 }
  const light = { minSeconds: 30, defaultSeconds: 60, maxSeconds: 90 }

  it('builds shared and side-specific ranges', () => {
    expect(makeHeavyLightRest({ shared, heavy })).toEqual({ shared, heavy })
  })

  it('builds a light override', () => {
    expect(makeHeavyLightRest({ shared, light })).toEqual({ shared, light })
  })

  it('rejects invalid side-specific ranges with contextual field paths', () => {
    expect(() =>
      makeHeavyLightRest({ shared, heavy: { minSeconds: 181, defaultSeconds: 180, maxSeconds: 240 } }),
    ).toThrow(
      new InvariantViolationError(
        'restBetweenSets.heavy.minSeconds',
        'must be <= defaultSeconds',
      ),
    )
  })
})

describe('resolveHeavyLightRest', () => {
  const shared = makeRestRange({ minSeconds: 60, defaultSeconds: 90, maxSeconds: 120 })
  const heavy = makeRestRange({ minSeconds: 120, defaultSeconds: 150, maxSeconds: 180 })
  const light = makeRestRange({ minSeconds: 30, defaultSeconds: 60, maxSeconds: 90 })

  it('returns a side-specific override before the shared range', () => {
    expect(resolveHeavyLightRest({ shared, heavy }, 'heavy')).toBe(heavy)
  })

  it('falls back to the shared range', () => {
    expect(resolveHeavyLightRest({ shared, heavy }, 'light')).toBe(shared)
  })

  it('returns a light override before the shared range', () => {
    expect(resolveHeavyLightRest({ shared, light }, 'light')).toBe(light)
  })

  it('returns undefined when rest is absent', () => {
    expect(resolveHeavyLightRest(undefined, 'heavy')).toBeUndefined()
  })
})
