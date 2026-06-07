import { useQuery } from '@tanstack/react-query'
import { useDefinitions } from '../../providers/AppServicesProvider'
import { equipmentQueries } from './equipmentKeys'

export function useEquipmentDetail(id: string | null) {
  const service = useDefinitions()
  return useQuery({
    ...equipmentQueries.detail(service, id ?? '__no-equipment__'),
    enabled: id !== null,
  })
}
