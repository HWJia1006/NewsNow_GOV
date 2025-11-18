import { useState, useEffect, useCallback, useRef } from 'react'
import { fetchEnhancedSourceById, type NewsItem } from '../api/news'
import sourcesMeta from '../shared/sources.json'

// 定义信息源配置
export interface SourceConfig {
  id: string
  name: string
  category: string // API category参数
  url?: string
  icon?: string
  enabled: boolean
  refreshInterval?: number // 自动刷新间隔（毫秒）
}

// 定义信息源状态
export interface SourceState {
  config: SourceConfig
  newsItems: NewsItem[]
  loading: boolean
  error: string | null
  lastUpdated: number
  refreshing: boolean
}

function buildConfigsFromIds(ids: string[]): SourceConfig[] {
  return ids.map((id) => {
    const meta = (sourcesMeta as any)[id] || {}
    const name = meta?.name || id
    const interval = meta?.interval || 10 * 60 * 1000
    const url = meta?.home || undefined
    const type = meta?.type || 'focus'
    return { id, name, category: type, url, enabled: true, refreshInterval: interval }
  })
}

function getFollowedSourceIds(): string[] {
  try {
    const raw = localStorage.getItem('newsnow-following-sources')
    if (!raw) return []
    const ids = JSON.parse(raw)
    return Array.isArray(ids) ? ids : []
  } catch {
    return []
  }
}

/**
 * 关注界面Hook - 管理多个独立的信息源
 */
export function useFocusSources(customSources?: SourceConfig[]) {
  const [sources, setSources] = useState<SourceConfig[]>(customSources || [])
  const [sourceStates, setSourceStates] = useState<Record<string, SourceState>>({})
  const [globalRefreshing, setGlobalRefreshing] = useState(false)
  const hasInitialLoadedRef = useRef(false)
  const prevIdsRef = useRef<string[]>([])
  const sourceStatesRef = useRef<Record<string, SourceState>>({})

  useEffect(() => {
    sourceStatesRef.current = sourceStates
  }, [sourceStates])

  // 单个信息源的数据加载函数（需在依赖其的 useEffect 之前定义，避免 TDZ 错误）
  const loadSourceData = useCallback(async (sourceId: string, isRefresh: boolean = false) => {
    const sourceState = sourceStatesRef.current[sourceId]
    if (!sourceState) return

    const source = sourceState.config

    setSourceStates(prev => ({
      ...prev,
      [sourceId]: {
        ...prev[sourceId],
        loading: true,
        error: null,
        refreshing: isRefresh
      }
    }))

    try {
      const response = await fetchEnhancedSourceById(source.id, isRefresh)
      const items = Array.isArray(response.items) ? response.items : []

      if (response.status === 'success' || response.status === 'cache') {
        setSourceStates(prev => ({
          ...prev,
          [sourceId]: {
            ...prev[sourceId],
            newsItems: items,
            loading: false,
            error: null,
            lastUpdated: Date.now(),
            refreshing: false
          }
        }))
        try {
          const cacheKey = `focus-source-${sourceId}`
          const cacheData = { newsItems: items, timestamp: Date.now() }
          localStorage.setItem(cacheKey, JSON.stringify(cacheData))
        } catch { /* ignore cache errors */ }
      } else {
        throw new Error(response.message || `获取${source.name}数据失败`)
      }
    } catch (err) {
      if (!isRefresh) {
        try {
          const cacheKey = `focus-source-${sourceId}`
          const cachedData = localStorage.getItem(cacheKey)
          if (cachedData) {
            const { newsItems: cachedNewsItems, timestamp } = JSON.parse(cachedData)
            const cacheAge = Date.now() - timestamp
            if (cacheAge < 30 * 60 * 1000 && cachedNewsItems?.length > 0) {
              setSourceStates(prev => ({
                ...prev,
                [sourceId]: {
                  ...prev[sourceId],
                  newsItems: cachedNewsItems,
                  loading: false,
                  error: null,
                  lastUpdated: timestamp,
                  refreshing: false
                }
              }))
              return
            }
          }
        } catch { /* ignore cache errors */ }
      }
      setSourceStates(prev => ({
        ...prev,
        [sourceId]: {
          ...prev[sourceId],
          loading: false,
          error: err instanceof Error ? err.message : `加载${source.name}失败`,
          refreshing: false
        }
      }))
    }
  }, [])

  // 初始化关注源列表，并监听收藏变化
  useEffect(() => {
    const syncSourcesFromStorage = () => {
      const ids = getFollowedSourceIds()
      const configs = buildConfigsFromIds(ids)
      setSources(configs)
    }

    syncSourcesFromStorage()
    const handleFavoritesChanged = () => syncSourcesFromStorage()
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'newsnow-following-sources') syncSourcesFromStorage()
    }
    window.addEventListener('newsnow-favorites-changed', handleFavoritesChanged as EventListener)
    window.addEventListener('storage', handleStorage)
    return () => {
      window.removeEventListener('newsnow-favorites-changed', handleFavoritesChanged as EventListener)
      window.removeEventListener('storage', handleStorage)
    }
  }, [])

  // 在源列表变化时合并状态，避免全部重置导致界面抖动
  useEffect(() => {
    setSourceStates(prev => {
      const next: Record<string, SourceState> = {}
      sources.forEach(src => {
        const existing = prev[src.id]
        next[src.id] = existing
          ? { ...existing, config: src }
          : {
              config: src,
              newsItems: [],
              loading: false,
              error: null,
              lastUpdated: 0,
              refreshing: false
            }
      })
      return next
    })

    // 识别新增源并触发首次加载
    const currentIds = sources.map(s => s.id)
    const added = currentIds.filter(id => !prevIdsRef.current.includes(id))
    prevIdsRef.current = currentIds
    added.forEach(id => {
      // 等待状态合并完成后加载，避免找不到初始状态
      setTimeout(() => {
        loadSourceData(id, false)
      }, 0)
    })
  }, [sources, loadSourceData])


  // 刷新单个信息源
  const refreshSource = useCallback(async (sourceId: string) => {
    await loadSourceData(sourceId, true)
  }, [loadSourceData])

  // 刷新所有信息源
  const refreshAllSources = useCallback(async () => {
    setGlobalRefreshing(true)
    const enabledSourceIds = Object.keys(sourceStates).filter(id => Boolean(sourceStates[id]?.config?.enabled))

    try {
      await Promise.all(
        enabledSourceIds.map(sourceId => refreshSource(sourceId))
      )
    } finally {
      setGlobalRefreshing(false)
    }
  }, [sourceStates, refreshSource])

  // 首次加载所有信息源（仅第一次）
  useEffect(() => {
    if (hasInitialLoadedRef.current) return
    const enabledSourceIds = Object.keys(sourceStates).filter(id => Boolean(sourceStates[id]?.config?.enabled))
    if (enabledSourceIds.length > 0) {
      enabledSourceIds.forEach(sourceId => {
        loadSourceData(sourceId, false)
      })
      hasInitialLoadedRef.current = true
    }
  }, [sourceStates, loadSourceData])

  // 自动刷新逻辑（可选）
  useEffect(() => {
    const intervals: NodeJS.Timeout[] = []

    Object.entries(sourceStates).forEach(([sourceId, state]) => {
      if (state?.config?.refreshInterval && state.config.refreshInterval > 0) {
        const interval = setInterval(() => {
          if (state?.config?.enabled) {
            console.log(`⏰ [useFocusSources] 自动刷新信息源: ${state.config.name}`)
            loadSourceData(sourceId, true)
          }
        }, state.config.refreshInterval)

        intervals.push(interval)
      }
    })

    return () => {
      intervals.forEach(interval => clearInterval(interval))
    }
  }, [sourceStates, loadSourceData])

  // 启用/禁用信息源
  const toggleSource = useCallback((sourceId: string, enabled: boolean) => {
    setSources(prev => prev.map(source =>
      source.id === sourceId ? { ...source, enabled } : source
    ))

    setSourceStates(prev => {
      const existing = prev[sourceId]
      if (!existing) return prev
      return {
        ...prev,
        [sourceId]: {
          ...existing,
          config: { ...existing.config, enabled }
        }
      }
    })

    if (enabled && sourceStates[sourceId]) {
      loadSourceData(sourceId, false)
    }
  }, [sourceStates, loadSourceData])

  // 获取活跃的信息源
  const getActiveSources = useCallback(() => {
    return Object.values(sourceStates).filter(state => Boolean(state?.config?.enabled))
  }, [sourceStates])

  // 获取信息源统计
  const getStats = useCallback(() => {
    const activeSources = getActiveSources()
    const totalNews = activeSources.reduce((sum, state) => sum + state.newsItems.length, 0)
    const loadingCount = activeSources.filter(state => state.loading || state.refreshing).length
    const errorCount = activeSources.filter(state => state.error).length

    return {
      totalSources: activeSources.length,
      totalNews,
      loadingCount,
      errorCount,
      lastUpdated: Math.max(...activeSources.map(state => state.lastUpdated), 0)
    }
  }, [getActiveSources])

  return {
    sources,
    sourceStates,
    globalRefreshing,
    refreshSource,
    refreshAllSources,
    toggleSource,
    getActiveSources,
    getStats,
    loadSourceData
  }
}
