import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useProgramAuthoring } from '../../providers/AppServicesProvider'
import { programQueries } from './programKeys'
import {
  invalidateProgramAfterCreate,
  invalidateProgramAfterDelete,
  invalidateProgramAfterUpdate,
} from './programInvalidations'
import type { ProgramServiceInput } from '../../../app'
import type { ProgramDef } from '../../../domain'
import { idValue } from '../../boundaries/domainValues'

export function useProgramList() {
  const service = useProgramAuthoring()
  return useQuery(programQueries.list(service))
}

export function useProgramDetail(id: string | null) {
  const service = useProgramAuthoring()
  return useQuery({
    ...programQueries.detail(service, id ?? '__no-program__'),
    enabled: id !== null,
  })
}

export function useCreateProgram(options?: { onSuccess?: (id: string) => void }) {
  const service = useProgramAuthoring()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: ProgramServiceInput) => service.createProgram(input),
    onSuccess: (program: ProgramDef) => {
      invalidateProgramAfterCreate(queryClient)
      options?.onSuccess?.(idValue(program.id))
    },
  })
}

export function useUpdateProgram(options?: { onSuccess?: () => void }) {
  const service = useProgramAuthoring()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: ProgramServiceInput }) =>
      service.updateProgram(id, input),
    onSuccess: (_, { id }) => {
      invalidateProgramAfterUpdate(queryClient, id)
      options?.onSuccess?.()
    },
  })
}

export function useDeleteProgram(options?: { onSuccess?: () => void }) {
  const service = useProgramAuthoring()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => service.deleteProgram(id),
    onSuccess: (_, id) => {
      invalidateProgramAfterDelete(queryClient, id)
      options?.onSuccess?.()
    },
  })
}
