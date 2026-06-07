import type { QueryClient } from '@tanstack/react-query'
import { equipmentKeys } from './equipmentKeys'
import { exerciseKeys } from '../exercise/exerciseKeys'
import { progressionKeys } from '../progression/progressionKeys'
import { programKeys } from '../program/programKeys'

function invalidateEquipmentGraph(qc: QueryClient) {
  void qc.invalidateQueries({ queryKey: equipmentKeys.all })
  // Cached domain objects embed rich references: ExerciseDef -> EquipmentDef,
  // ProgressionDef -> ExerciseDef, ProgramDef -> exercise/progression defs.
  void qc.invalidateQueries({ queryKey: exerciseKeys.all })
  void qc.invalidateQueries({ queryKey: progressionKeys.all })
  void qc.invalidateQueries({ queryKey: programKeys.all })
}

export function invalidateEquipmentAfterWrite(qc: QueryClient) {
  invalidateEquipmentGraph(qc)
}

export function invalidateEquipmentAfterDelete(qc: QueryClient, id: string) {
  // FK is ON DELETE RESTRICT (schema.ts:29) — delete fails if any exercise
  // still references this equipment. Successful deletes can still change
  // program/editor option state, so refresh the embedded-object graph broadly.
  invalidateEquipmentGraph(qc)
  void qc.removeQueries({ queryKey: equipmentKeys.detail(id) })
}
