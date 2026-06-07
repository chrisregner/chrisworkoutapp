import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useDefinitions } from '../../providers/AppServicesProvider'
import type { SortOrder } from '../../../app'
import type { ProgressionBodyInput } from '../../../domain'
import { idValue } from '../../boundaries/domainValues'
import { invalidateProgressionAfterWrite } from './progressionInvalidations'

export type SaveProgressionInput = {
  name: string
  exerciseId: string
  body: ProgressionBodyInput
  progressionId?: string
  // Only consulted on the create route; ignored on update because existing
  // progressions manage sort changes through useProgressionSortOrder.
  initialSortOrder?: SortOrder
}

export function useSaveProgression(options?: { onSuccess?: () => void }) {
  const service = useDefinitions()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (vars: SaveProgressionInput) => {
      if (vars.progressionId) {
        return service.updateProgression(vars.progressionId, vars)
      }
      return service.createProgression(vars)
    },
    onSuccess: (progression, vars) => {
      invalidateProgressionAfterWrite(
        queryClient,
        vars.exerciseId,
        vars.progressionId ?? idValue(progression.id),
      )
      options?.onSuccess?.()
    },
  })
}
