import type { QueryClient } from '@tanstack/react-query'
import { progressionKeys } from './progressionKeys'
import { programKeys } from '../program/programKeys'

export function invalidateProgressionAfterWrite(
  qc: QueryClient,
  exerciseId: string,
  progressionId?: string,
) {
  void qc.invalidateQueries({ queryKey: progressionKeys.byExercise(exerciseId) })
  if (progressionId) {
    void qc.invalidateQueries({ queryKey: progressionKeys.detail(progressionId) })
  }
  // ProgramDef embeds progression definitions; badges/editor selections derive
  // from progression kind and must refresh under staleTime: Infinity.
  void qc.invalidateQueries({ queryKey: programKeys.all })
}

export function invalidateProgressionAfterDelete(
  qc: QueryClient,
  exerciseId: string,
  progressionId: string,
) {
  void qc.invalidateQueries({ queryKey: progressionKeys.byExercise(exerciseId) })
  void qc.invalidateQueries({ queryKey: programKeys.all })
  void qc.removeQueries({ queryKey: progressionKeys.detail(progressionId) })
  void qc.removeQueries({ queryKey: progressionKeys.viewState(progressionId) })
}

/**
 * View state lives under its own key; saving/refreshing it should NOT invalidate
 * the domain progression list (and vice-versa). Keep this surgical.
 */
export function invalidateProgressionViewStateAfterWrite(qc: QueryClient, progressionId: string) {
  void qc.invalidateQueries({ queryKey: progressionKeys.viewState(progressionId) })
}
