import { useQuery } from '@tanstack/react-query'
import { useDefinitions } from '../../providers/AppServicesProvider'
import { exerciseQueries } from './exerciseKeys'

export function useExerciseDetail(id: string | null) {
  const service = useDefinitions()
  return useQuery({
    ...exerciseQueries.detail(service, id ?? '__no-exercise__'),
    enabled: id !== null,
  })
}
