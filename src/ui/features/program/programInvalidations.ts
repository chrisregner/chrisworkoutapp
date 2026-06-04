import type { QueryClient } from '@tanstack/react-query'
import { programKeys } from './programKeys'

export function invalidateProgramAfterCreate(qc: QueryClient) {
  void qc.invalidateQueries({ queryKey: programKeys.list() })
}

export function invalidateProgramAfterUpdate(qc: QueryClient, id: string) {
  void qc.invalidateQueries({ queryKey: programKeys.list() })
  void qc.invalidateQueries({ queryKey: programKeys.detail(id) })
}

export function invalidateProgramAfterDelete(qc: QueryClient, id: string) {
  void qc.invalidateQueries({ queryKey: programKeys.list() })
  void qc.removeQueries({ queryKey: programKeys.detail(id) })
}
