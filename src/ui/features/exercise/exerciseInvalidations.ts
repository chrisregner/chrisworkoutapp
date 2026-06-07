import type { QueryClient } from '@tanstack/react-query'
import { exerciseKeys } from './exerciseKeys'
import { progressionKeys } from '../progression/progressionKeys'
import { programKeys } from '../program/programKeys'

function invalidateExerciseGraph(qc: QueryClient) {
  void qc.invalidateQueries({ queryKey: exerciseKeys.all })
  // Progressions and programs cache rich nested ExerciseDef references.
  void qc.invalidateQueries({ queryKey: progressionKeys.all })
  void qc.invalidateQueries({ queryKey: programKeys.all })
}

export function invalidateExerciseAfterWrite(qc: QueryClient) {
  invalidateExerciseGraph(qc)
}

export function invalidateExerciseAfterDelete(qc: QueryClient, id: string) {
  invalidateExerciseGraph(qc)
  void qc.removeQueries({ queryKey: exerciseKeys.detail(id) })
  // FK progressions.exercise_id is ON DELETE CASCADE (schema.ts:86).
  // DB wipes rows; evict dependent caches so no phantom rows appear.
  void qc.removeQueries({ queryKey: progressionKeys.byExercise(id) })
  void qc.removeQueries({ queryKey: progressionKeys.details() })
}
