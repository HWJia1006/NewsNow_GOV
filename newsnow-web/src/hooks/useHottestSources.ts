import { useState, useEffect, useCallback, useRef } from 'react'
import { fetchEnhancedSourceById, type NewsItem } from '../api/news'
import sourcesMeta from '../shared/sources.json'
import type { SourceConfig, SourceState } from './useFocusSources'

function buildHottestConfigsFromMeta(): SourceConfig[] {
  const result: Record<string, SourceConfig> = {}
  Object.entries(sourcesMeta as any).forEach(([id, meta]: any) => {
    const finalId = meta?.redirect || id
    const type = meta?.type
    const disabled = meta?.disable
    if (type === 'hottest' && !disabled) {
      const name = meta?.name || finalId
      const interval = meta?.interval || 5 * 60 * 1000
      const url = meta?.home || undefined
      result[finalId] = { id: finalId, name, category: 'hot', url, enabled: true, refreshInterval: interval }
    }
  })
  return Object.values(result)
}
const DEFAULT_SOURCES: SourceConfig[] = buildHottestConfigsFromMeta()

/**
 * 最热界面Hook - 管理热点信息源
 */
export function useHottestSources(customSources?: SourceConfig[]) {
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
      console.log(`🔥 [useHottestSources] 加载热点信息源: ${source.name} (${source.id})`)

      const response = await fetchEnhancedSourceById(source.id)
      const items = Array.isArray(response.items) ? response.items : []

      if (response.status === 'success' || response.status === 'cache') {
        // 为热点新闻添加热度排名
        const newsWithRank = items.map((item, index) => ({
          ...item,
          hotRank: item.hotRank || (index + 1),
          source: source.name
        }))

        setSourceStates(prev => ({
          ...prev,
          [sourceId]: {
            ...prev[sourceId],
            newsItems: newsWithRank,
            loading: false,
            error: null,
            lastUpdated: Date.now(),
            refreshing: false
          }
        }))

        // 缓存数据到localStorage
        try {
          const cacheKey = `hottest-source-${sourceId}`
          const cacheData = {
            newsItems: newsWithRank,
            timestamp: Date.now()
          }
          localStorage.setItem(cacheKey, JSON.stringify(cacheData))
          console.log(`📦 [useHottestSources] 热点信息源 ${source.name} 数据已缓存`)
        } catch (cacheError) {
          console.warn(`📦 [useHottestSources] 缓存热点信息源 ${source.name} 数据失败:`, cacheError)
        }

        // 记录响应时间
        console.log(`✅ [useHottestSources] ${source.name} 加载成功，响应时间: ${Date.now() - startTime}ms`)

      } else {
        throw new Error(response.message || `获取${source.name}热点数据失败`)
      }
    } catch (err) {
      console.error(`❌ [useHottestSources] 加载热点信息源 ${source.name} 失败:`, err)

      // 尝试从缓存恢复数据
      if (!isRefresh) {
        try {
          const cacheKey = `hottest-source-${sourceId}`
          const cachedData = localStorage.getItem(cacheKey)
          if (cachedData) {
            const { newsItems: cachedNewsItems, timestamp } = JSON.parse(cachedData)
            const cacheAge = Date.now() - timestamp

            // 如果缓存时间在15分钟内，使用缓存数据（热点新闻缓存时间较短）
            if (cacheAge < 15 * 60 * 1000 && cachedNewsItems?.length > 0) {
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
              console.log(`📦 [useHottestSources] 从缓存恢复热点信息源 ${source.name} 数据，缓存年龄:`, Math.round(cacheAge / 1000), '秒')
              return
            }
          }
        } catch (cacheError) {
          console.warn(`📦 [useHottestSources] 从缓存恢复热点信息源 ${source.name} 数据失败:`, cacheError)
        }
      }

      setSourceStates(prev => ({
        ...prev,
        [sourceId]: {
          ...prev[sourceId],
          loading: false,
          error: err instanceof Error ? err.message : `加载${source.name}热点失败`,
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

  // 自动刷新逻辑（热点新闻更新频率较高）
  useEffect(() => {
    const intervals: NodeJS.Timeout[] = []

    Object.entries(sourceStates).forEach(([sourceId, state]) => {
      if (state?.config?.refreshInterval && state.config.refreshInterval > 0) {
        const interval = setInterval(() => {
          if (state?.config?.enabled) {
            console.log(`⏰ [useHottestSources] 自动刷新热点信息源: ${state.config.name}`)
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

  // 获取热点新闻统计
  const getStats = useCallback(() => {
    const activeSources = getActiveSources()
    const totalNews = activeSources.reduce((sum, state) => sum + state.newsItems.length, 0)
    const loadingCount = activeSources.filter(state => state.loading || state.refreshing).length
    const errorCount = activeSources.filter(state => state.error).length

    // 获取最热门的新闻（所有信息源中热度最高的）
    const allNews = activeSources.flatMap(state => state.newsItems)
    const topNews = allNews
      .filter(news => news.hotRank)
      .sort((a, b) => (a.hotRank || 0) - (b.hotRank || 0))
      .slice(0, 5)

    return {
      totalSources: activeSources.length,
      totalNews,
      loadingCount,
      errorCount,
      lastUpdated: Math.max(...activeSources.map(state => state.lastUpdated), 0),
      topNews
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
