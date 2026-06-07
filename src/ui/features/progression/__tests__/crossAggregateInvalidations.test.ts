import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'
import { invalidateEquipmentAfterWrite } from '../../equipment/equipmentInvalidations'
import { equipmentKeys } from '../../equipment/equipmentKeys'
import { invalidateExerciseAfterWrite } from '../../exercise/exerciseInvalidations'
import { exerciseKeys } from '../../exercise/exerciseKeys'
import { programKeys } from '../../program/programKeys'
import { invalidateProgressionAfterWrite } from '../progressionInvalidations'
import { progressionKeys } from '../progressionKeys'

function queryClientWithCachedGraph() {
  const qc = new QueryClient()
  qc.setQueryData(equipmentKeys.list(), [])
  qc.setQueryData(exerciseKeys.list(), [])
  qc.setQueryData(progressionKeys.byExercise('exercise-1'), [])
  qc.setQueryData(programKeys.list(), [])
  return qc
}

function expectInvalidated(qc: QueryClient, queryKey: readonly unknown[]) {
  expect(qc.getQueryState(queryKey)?.isInvalidated).toBe(true)
}

describe('cross-aggregate invalidations', () => {
  it('equipment writes invalidate embedded exercise, progression, and program caches', () => {
    const qc = queryClientWithCachedGraph()

    invalidateEquipmentAfterWrite(qc)

    expectInvalidated(qc, equipmentKeys.list())
    expectInvalidated(qc, exerciseKeys.list())
    expectInvalidated(qc, progressionKeys.byExercise('exercise-1'))
    expectInvalidated(qc, programKeys.list())
  })

  it('exercise writes invalidate embedded progression and program caches', () => {
    const qc = queryClientWithCachedGraph()

    invalidateExerciseAfterWrite(qc)

    expectInvalidated(qc, exerciseKeys.list())
    expectInvalidated(qc, progressionKeys.byExercise('exercise-1'))
    expectInvalidated(qc, programKeys.list())
  })

  it('progression writes invalidate program caches that embed progression definitions', () => {
    const qc = queryClientWithCachedGraph()

    invalidateProgressionAfterWrite(qc, 'exercise-1', 'progression-1')

    expectInvalidated(qc, progressionKeys.byExercise('exercise-1'))
    expectInvalidated(qc, programKeys.list())
  })
})
