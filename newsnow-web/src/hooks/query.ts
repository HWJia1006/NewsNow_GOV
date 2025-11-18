import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import type { SourceID, SourceResponse } from '../shared/types'
import { fetchBatchSources } from '../api/news'

export function useUpdateQuery() {
  const queryClient = useQueryClient()
  return useCallback(async (...sources: SourceID[]) => {
    await queryClient.refetchQueries({
      predicate: (query) => {
        const key = query.queryKey as [string, SourceID]
        const type = key?.[0]
        const id = key?.[1]
        return type === 'source' && sources.includes(id)
      },
    })
  }, [queryClient])
}

export const cacheSources = new Map<SourceID, SourceResponse>()
export let lastEntireIds: SourceID[] = []

export function useEntireQuery(items: SourceID[]) {
  const update = useUpdateQuery()
  useQuery({
    queryKey: ['entire', [...items].sort()],
    queryFn: async ({ queryKey }) => {
      const sources = queryKey[1] as SourceID[]
      if (!sources || sources.length === 0) return null
      lastEntireIds = sources
      const res: SourceResponse[] | undefined = await fetchBatchSources(sources)
      if (res?.length) {
        const changed: SourceID[] = []
        res.forEach((v) => {
          const id = v.id
          const prev = cacheSources.get(id)
          const prevTs = typeof prev?.updatedTime === 'string' ? new Date(prev.updatedTime).getTime() : (prev?.updatedTime as number | undefined)
          const nextTs = typeof v.updatedTime === 'string' ? new Date(v.updatedTime).getTime() : (v.updatedTime as number | undefined)
          if (!prev || !prevTs || !nextTs || prevTs !== nextTs) {
            changed.push(id)
            cacheSources.set(id, v)
          }
        })
        if (changed.length > 0) await update(...changed)
        const map = Object.fromEntries(res.map(r => [r.id, r])) as Record<string, SourceResponse>
        return map
      }
      return null
    },
    staleTime: 1000 * 60 * 3,
    retry: false,
    refetchOnMount: false,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
  })
}
