import { useState, useEffect, useCallback, useRef } from 'react'
import { fetchEnhancedSourceById, type NewsItem } from '../api/news'
import sourcesMeta from '../shared/sources.json'
import type { SourceConfig, SourceState } from './useFocusSources'

function buildRealtimeConfigsFromMeta(): SourceConfig[] {
  const result: Record<string, SourceConfig> = {}
  Object.entries(sourcesMeta as any).forEach(([id, meta]: any) => {
    const finalId = meta?.redirect || id
    const type = meta?.type
    const disabled = meta?.disable
    if (type === 'realtime' && !disabled) {
      const name = meta?.name || finalId
      const interval = meta?.interval || 2 * 60 * 1000
      const url = meta?.home || undefined
      result[finalId] = { id: finalId, name, category: 'realtime', url, enabled: true, refreshInterval: interval }
    }
  })
  return Object.values(result)
}
const DEFAULT_SOURCES: SourceConfig[] = buildRealtimeConfigsFromMeta()

/**
 * 实时界面Hook - 管理实时信息源
 */
export function useRealtimeSources(customSources?: SourceConfig[]) {
  const [sources, setSources] = useState<SourceConfig[]>(customSources || DEFAULT_SOURCES)
  const [sourceStates, setSourceStates] = useState<Record<string, SourceState>>({})
  const [globalRefreshing, setGlobalRefreshing] = useState(false)
  const hasInitialLoadedRef = useRef(false)

  // 初始化所有信息源状态
  useEffect(() => {
    const initialStates: Record<string, SourceState> = {}
    sources.forEach(source => {
      if (source.enabled) {
        initialStates[source.id] = {
          config: source,
          newsItems: [],
          loading: false,
          error: null,
          lastUpdated: 0,
          refreshing: false
        }
      }
    })
    setSourceStates(initialStates)
  }, [sources])

  // 单个信息源的数据加载函数
  const loadSourceData = useCallback(async (sourceId: string, isRefresh: boolean = false) => {
    const sourceState = sourceStates[sourceId]
    if (!sourceState) return

    const source = sourceState.config

    // 更新加载状态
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
      const startTime = Date.now()
      console.log(`⚡ [useRealtimeSources] 加载实时信息源: ${source.name} (${source.id})`)

      const response = await fetchEnhancedSourceById(source.id)
      const items = Array.isArray(response.items) ? response.items : []
      if (response.status === 'success' || response.status === 'cache') {
        // 为实时新闻添加时间戳标记
        const newsWithTimestamp = items.map((item, index) => ({
          ...item,
          source: source.name,
          publishTime: item.publishTime || Date.now(),
          extra: {
            ...item.extra,
            realtimeRank: index + 1 // 实时排名
          }
        }))

        setSourceStates(prev => ({
          ...prev,
          [sourceId]: {
            ...prev[sourceId],
            newsItems: newsWithTimestamp,
            loading: false,
            error: null,
            lastUpdated: Date.now(),
            refreshing: false
          }
        }))

        // 缓存数据到localStorage（实时新闻缓存时间更短）
        try {
          const cacheKey = `realtime-source-${sourceId}`
          const cacheData = {
            newsItems: newsWithTimestamp,
            timestamp: Date.now()
          }
          localStorage.setItem(cacheKey, JSON.stringify(cacheData))
          console.log(`📦 [useRealtimeSources] 实时信息源 ${source.name} 数据已缓存`)
        } catch (cacheError) {
          console.warn(`📦 [useRealtimeSources] 缓存实时信息源 ${source.name} 数据失败:`, cacheError)
        }

        // 记录响应时间
        console.log(`✅ [useRealtimeSources] ${source.name} 加载成功，响应时间: ${Date.now() - startTime}ms`)

      } else {
        throw new Error(response.message || `获取${source.name}实时数据失败`)
      }
    } catch (err) {
      console.error(`❌ [useRealtimeSources] 加载实时信息源 ${source.name} 失败:`, err)

      // 尝试从缓存恢复数据
      if (!isRefresh) {
        try {
          const cacheKey = `realtime-source-${sourceId}`
          const cachedData = localStorage.getItem(cacheKey)
          if (cachedData) {
            const { newsItems: cachedNewsItems, timestamp } = JSON.parse(cachedData)
            const cacheAge = Date.now() - timestamp

            // 如果缓存时间在5分钟内，使用缓存数据（实时新闻缓存时间最短）
            if (cacheAge < 5 * 60 * 1000 && cachedNewsItems?.length > 0) {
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
              console.log(`📦 [useRealtimeSources] 从缓存恢复实时信息源 ${source.name} 数据，缓存年龄:`, Math.round(cacheAge / 1000), '秒')
              return
            }
          }
        } catch (cacheError) {
          console.warn(`📦 [useRealtimeSources] 从缓存恢复实时信息源 ${source.name} 数据失败:`, cacheError)
        }
      }

      setSourceStates(prev => ({
        ...prev,
        [sourceId]: {
          ...prev[sourceId],
          loading: false,
          error: err instanceof Error ? err.message : `加载${source.name}实时失败`,
          refreshing: false
        }
      }))
    }
  }, [sourceStates])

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

  // 初始加载所有信息源（在状态初始化完成后触发一次）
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

  // 自动刷新逻辑（实时新闻更新频率最高）
  useEffect(() => {
    const intervals: NodeJS.Timeout[] = []

    Object.entries(sourceStates).forEach(([sourceId, state]) => {
      if (state?.config?.refreshInterval && state.config.refreshInterval > 0) {
        const interval = setInterval(() => {
          if (state?.config?.enabled) {
            console.log(`⚡ [useRealtimeSources] 自动刷新实时信息源: ${state.config.name}`)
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

  // 获取实时新闻统计
  const getStats = useCallback(() => {
    const activeSources = getActiveSources()
    const totalNews = activeSources.reduce((sum, state) => sum + state.newsItems.length, 0)
    const loadingCount = activeSources.filter(state => state.loading || state.refreshing).length
    const errorCount = activeSources.filter(state => state.error).length

    // 获取最新的实时新闻（所有信息源中最新发布的）
    const allNews = activeSources.flatMap(state => state.newsItems)
    const latestNews = allNews
      .filter(news => news.publishTime)
      .sort((a, b) => (b.publishTime || 0) - (a.publishTime || 0))
      .slice(0, 8)

    // 计算平均更新频率
    const now = Date.now()
    const avgUpdateAge = activeSources.length > 0
      ? activeSources.reduce((sum, state) => sum + (now - state.lastUpdated), 0) / activeSources.length
      : 0

    return {
      totalSources: activeSources.length,
      totalNews,
      loadingCount,
      errorCount,
      lastUpdated: Math.max(...activeSources.map(state => state.lastUpdated), 0),
      latestNews,
      avgUpdateAge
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
