import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { InvariantViolationError } from '../../primitives'
import { makeRestRange } from '..'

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

  it('rejects non-positive values', () => {
    expect(() => makeRestRange({ minSeconds: 0, defaultSeconds: 90, maxSeconds: 120 })).toThrow(
      InvariantViolationError,
    )
    expect(() => makeRestRange({ minSeconds: 60, defaultSeconds: -1, maxSeconds: 120 })).toThrow(
      InvariantViolationError,
    )
    expect(() => makeRestRange({ minSeconds: 60, defaultSeconds: 90, maxSeconds: 0 })).toThrow(
      InvariantViolationError,
    )
  })

  it('rejects non-integer values', () => {
    expect(() => makeRestRange({ minSeconds: 0.5, defaultSeconds: 90, maxSeconds: 120 })).toThrow(
      InvariantViolationError,
    )
    expect(() => makeRestRange({ minSeconds: 60, defaultSeconds: 90.5, maxSeconds: 120 })).toThrow(
      InvariantViolationError,
    )
    expect(() => makeRestRange({ minSeconds: 60, defaultSeconds: 90, maxSeconds: 120.5 })).toThrow(
      InvariantViolationError,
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
