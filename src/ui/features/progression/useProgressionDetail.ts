import { useQuery } from '@tanstack/react-query'
import { useDefinitions } from '../../providers/AppServicesProvider'
import { progressionQueries } from './progressionKeys'

export function useProgressionDetail(id: string | null) {
  const service = useDefinitions()
  return useQuery({
    ...progressionQueries.detail(service, id ?? '__no-progression__'),
    enabled: id !== null,
  })
}
