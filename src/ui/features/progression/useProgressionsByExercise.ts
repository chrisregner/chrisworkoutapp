import { useQuery } from '@tanstack/react-query'
import { useDefinitions } from '../../providers/AppServicesProvider'
import { progressionQueries } from './progressionKeys'

export function useProgressionsByExercise(
  exerciseId: string | null,
  options?: { enabled?: boolean },
) {
  const service = useDefinitions()
  const enabled = exerciseId !== null && (options?.enabled ?? true)
  return useQuery({
    ...progressionQueries.byExercise(service, exerciseId ?? '__no-exercise__'),
    enabled,
  })
}
