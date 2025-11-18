import { useCallback } from 'react'
import type { SourceID } from '../shared/types'
import { useUpdateQuery } from './query'

export const refetchSources = new Set<SourceID>()

export function useRefetch() {
  const updateQuery = useUpdateQuery()

  const refresh = useCallback((...sources: SourceID[]) => {
    refetchSources.clear()
    sources.forEach(id => refetchSources.add(id))
    updateQuery(...sources)
  }, [updateQuery])

  return { refresh }
}
