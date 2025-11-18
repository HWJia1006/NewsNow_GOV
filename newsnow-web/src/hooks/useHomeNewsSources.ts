import { useState, useEffect, useCallback, useRef } from 'react'
import { fetchEnhancedSourceById, type NewsItem } from '../api/news'
import sourcesMeta from '../shared/sources.json'
import type { SourceConfig, SourceState } from './useFocusSources'

function buildHomeHottestConfigs(): SourceConfig[] {
  const result: Record<string, SourceConfig> = {}
  Object.entries(sourcesMeta as any).forEach(([id, meta]: any) => {
    const finalId = meta?.redirect || id
    const type = meta?.type
    const disabled = meta?.disable
    if (type === 'hottest' && !disabled) {
      const name = meta?.name || finalId
      const interval = meta?.interval || 5 * 60 * 1000
      const url = meta?.home || undefined
      result[finalId] = { id: finalId, name, category: 'hottest', url, enabled: true, refreshInterval: interval }
    }
  })
  return Object.values(result)
}
const HOME_NEWS_SOURCES: SourceConfig[] = buildHomeHottestConfigs()

/**
 * 主页热门新闻Hook - 管理主页的热门信息源
 */
export function useHomeNewsSources(customSources?: SourceConfig[]) {
  const [sources, setSources] = useState<SourceConfig[]>(customSources || HOME_NEWS_SOURCES)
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
      console.log(`🏠 [useHomeNewsSources] 加载主页热门信息源: ${source.name} (${source.category})`)

      const response = await fetchEnhancedSourceById(source.id, isRefresh)
      const items = Array.isArray(response.items) ? response.items : []
      if (response.status === 'success' || response.status === 'cache') {
        // 为主页新闻添加特色标记
        const newsWithFeatures = items.map((item, index) => ({
          ...item,
          source: source.name,
          hotRank: item.hotRank || (index + 1),
          publishTime: item.publishTime || Date.now(),
          extra: {
            ...item.extra,
            category: source.name,
            homeRank: index + 1,
            featured: index < 5 // 前5条标记为精选
          }
        }))

        setSourceStates(prev => ({
          ...prev,
          [sourceId]: {
            ...prev[sourceId],
            newsItems: newsWithFeatures,
            loading: false,
            error: null,
            lastUpdated: Date.now(),
            refreshing: false
          }
        }))

        // 缓存数据到localStorage
        try {
          const cacheKey = `home-source-${sourceId}`
          const cacheData = {
            newsItems: newsWithFeatures,
            timestamp: Date.now()
          }
          localStorage.setItem(cacheKey, JSON.stringify(cacheData))
          console.log(`📦 [useHomeNewsSources] 主页信息源 ${source.name} 数据已缓存`)
        } catch (cacheError) {
          console.warn(`📦 [useHomeNewsSources] 缓存主页信息源 ${source.name} 数据失败:`, cacheError)
        }

        // 记录响应时间
        console.log(`✅ [useHomeNewsSources] ${source.name} 加载成功，响应时间: ${Date.now() - startTime}ms`)

      } else {
        throw new Error(response.message || `获取${source.name}热门数据失败`)
      }
    } catch (err) {
      console.error(`❌ [useHomeNewsSources] 加载主页信息源 ${source.name} 失败:`, err)

      // 尝试从缓存恢复数据
      if (!isRefresh) {
        try {
          const cacheKey = `home-source-${sourceId}`
          const cachedData = localStorage.getItem(cacheKey)
          if (cachedData) {
            const { newsItems: cachedNewsItems, timestamp } = JSON.parse(cachedData)
            const cacheAge = Date.now() - timestamp

            // 如果缓存时间在20分钟内，使用缓存数据
            if (cacheAge < 20 * 60 * 1000 && cachedNewsItems?.length > 0) {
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
              console.log(`📦 [useHomeNewsSources] 从缓存恢复主页信息源 ${source.name} 数据，缓存年龄:`, Math.round(cacheAge / 1000), '秒')
              return
            }
          }
        } catch (cacheError) {
          console.warn(`📦 [useHomeNewsSources] 从缓存恢复主页信息源 ${source.name} 数据失败:`, cacheError)
        }
      }

      setSourceStates(prev => ({
        ...prev,
        [sourceId]: {
          ...prev[sourceId],
          loading: false,
          error: err instanceof Error ? err.message : `加载${source.name}热门失败`,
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
    const enabledSourceIds = Object.entries(sourceStates)
      .filter(([_, state]) => Boolean(state?.config?.enabled))
      .map(([id]) => id)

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
    const enabledSourceIds = Object.entries(sourceStates)
      .filter(([_, state]) => Boolean(state?.config?.enabled))
      .map(([id]) => id)
    if (enabledSourceIds.length > 0) {
      enabledSourceIds.forEach(sourceId => {
        loadSourceData(sourceId, false)
      })
      hasInitialLoadedRef.current = true
    }
  }, [sourceStates, loadSourceData])

  // 自动刷新逻辑（主页刷新频率适中）
  useEffect(() => {
    const intervals: NodeJS.Timeout[] = []

    Object.entries(sourceStates).forEach(([sourceId, state]) => {
      const refreshInterval = state?.config?.refreshInterval || 0
      if (refreshInterval > 0) {
        const interval = setInterval(() => {
          if (state?.config?.enabled) {
            console.log(`🏠 [useHomeNewsSources] 自动刷新主页信息源: ${state!.config!.name}`)
            loadSourceData(sourceId, true)
          }
        }, refreshInterval)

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
      const current = prev[sourceId]
      if (!current) return prev
      return {
        ...prev,
        [sourceId]: {
          ...current,
          config: { ...current.config, enabled }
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

  // 获取主页新闻统计
  const getStats = useCallback(() => {
    const activeSources = getActiveSources()
    const totalNews = activeSources.reduce((sum, state) => sum + state.newsItems.length, 0)
    const loadingCount = activeSources.filter(state => state.loading || state.refreshing).length
    const errorCount = activeSources.filter(state => state.error).length

    // 获取精选新闻（所有信息源中的精选内容）
    const allNews = activeSources.flatMap(state => state.newsItems)
    const featuredNews = allNews
      .filter(news => news.extra?.featured)
      .sort((a, b) => (a.extra?.homeRank || 0) - (b.extra?.homeRank || 0))
      .slice(0, 12)

    // 获取最新的热门新闻
    const latestHot = allNews
      .filter(news => news.hotRank && news.hotRank <= 10)
      .sort((a, b) => (a.hotRank || 0) - (b.hotRank || 0))
      .slice(0, 8)

    return {
      totalSources: activeSources.length,
      totalNews,
      loadingCount,
      errorCount,
      lastUpdated: Math.max(...activeSources.map(state => state.lastUpdated), 0),
      featuredNews,
      latestHot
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
