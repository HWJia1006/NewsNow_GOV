import { useState, useCallback, useRef, useEffect } from 'react'
import { useRefreshManager } from './useRefreshManager'
import { useContentGuarantee } from './useContentGuarantee'
import { useCacheManagement } from './useCacheManagement'
import type { NewsItem } from './useContentDeduplication'

/**
 * 实时源配置
 */
export interface RealtimeSource {
  /** 源ID */
  id: string
  /** 源名称 */
  name: string
  /** 源URL */
  url: string
  /** 源分类 */
  category: string
  /** 是否启用 */
  enabled: boolean
  /** 刷新间隔（毫秒） */
  refreshInterval: number
  /** 优先级 */
  priority: number
  /** 最大文章数 */
  maxArticles?: number
  /** 源类型 */
  type: 'social' | 'news' | 'forum' | 'video' | 'other'
  /** 自定义配置 */
  customConfig?: Record<string, any>
}

/**
 * 实时源状态
 */
export interface RealtimeSourceState {
  /** 源配置 */
  source: RealtimeSource
  /** 新闻项目 */
  newsItems: NewsItem[]
  /** 是否正在加载 */
  loading: boolean
  /** 是否正在刷新 */
  refreshing: boolean
  /** 错误信息 */
  error: string | null
  /** 最后更新时间 */
  lastUpdated: number
  /** 刷新次数 */
  refreshCount: number
  /** 平均刷新时间 */
  avgRefreshTime: number
  /** 连接失败次数 */
  consecutiveErrors: number
  /** 源健康度评分 (0-100) */
  healthScore: number
}

/**
 * 实时管理器配置
 */
export interface RealtimeManagerConfig {
  /** 最大并发源数量 */
  maxConcurrentSources?: number
  /** 是否启用内容保证 */
  enableContentGuarantee?: boolean
  /** 是否启用智能刷新 */
  enableSmartRefresh?: boolean
  /** 缓存TTL */
  cacheTTL?: number
  /** 最大重试次数 */
  maxRetries?: number
  /** 健康检查间隔 */
  healthCheckInterval?: number
  /** 是否启用性能监控 */
  enablePerformanceMonitoring?: boolean
  /** 源超时时间 */
  sourceTimeout?: number
}

/**
 * 实时统计信息
 */
export interface RealtimeStats {
  /** 总源数 */
  totalSources: number
  /** 活跃源数 */
  activeSources: number
  /** 总新闻数 */
  totalNews: number
  /** 更新中源数 */
  updatingSources: number
  /** 错误源数 */
  errorSources: number
  /** 平均健康度 */
  avgHealthScore: number
  /** 平均更新延迟 */
  avgUpdateLatency: number
  /** 总刷新次数 */
  totalRefreshes: number
  /** 成功刷新率 */
  successRate: number
  /** 最新的新闻 */
  latestNews: NewsItem[]
  /** 热门源 */
  topSources: Array<{
    source: RealtimeSource
    newsCount: number
    healthScore: number
  }>
}

/**
 * 实时管理器Hook
 * 专门用于管理实时板块的核心逻辑
 */
export function useRealtimeManager(config: RealtimeManagerConfig = {}) {
  const {
    maxConcurrentSources = 6,
    enableContentGuarantee = true,
    enableSmartRefresh = true,
    cacheTTL = 2 * 60 * 1000, // 2分钟，实时内容缓存时间更短
    maxRetries = 3,
    healthCheckInterval = 30 * 1000, // 30秒
    enablePerformanceMonitoring = true,
    sourceTimeout = 10 * 1000 // 10秒
  } = config

  // 状态管理
  const [sources, setSources] = useState<RealtimeSource[]>([])
  const [sourceStates, setSourceStates] = useState<Record<string, RealtimeSourceState>>({})
  const [globalStats, setGlobalStats] = useState<RealtimeStats>({
    totalSources: 0,
    activeSources: 0,
    totalNews: 0,
    updatingSources: 0,
    errorSources: 0,
    avgHealthScore: 0,
    avgUpdateLatency: 0,
    totalRefreshes: 0,
    successRate: 0,
    latestNews: [],
    topSources: []
  })

  // 引用管理
  const sourceStatesRef = useRef<Record<string, RealtimeSourceState>>({})
  const refreshQueueRef = useRef<string[]>([])
  const activeRefreshesRef = useRef<Set<string>>(new Set())
  const performanceDataRef = useRef<Map<string, number[]>>(new Map())

  // 刷新管理器
  const refreshManager = useRefreshManager({
    strategy: 'smart',
    enableAutoRefresh: false,
    enableFocusRefresh: true,
    enableVisibilityRefresh: true,
    refreshOnFocus: true,
    refreshOnVisible: true,
    maxInvisibleDuration: 5 * 60 * 1000, // 5分钟
    maxBlurDuration: 15 * 60 * 1000, // 15分钟
    cacheTTL,
    debounceDelay: 1000, // 1秒防抖，适合实时内容
    throttleDelay: 500, // 500ms节流
    enablePowerSaving: true,
    adaptiveRefresh: true
  })

  // 内容保证系统
  const contentGuarantee = useContentGuarantee({
    enableDeduplication: true,
    enableValidation: true,
    strictMode: false,
    guaranteeMinimum: true,
    minimumCount: 5,
    enableEnhancement: true,
    enableLogging: true,
    maxQueueSize: 500,
    processingTimeout: 3000
  })

  // 缓存管理
  const cache = useCacheManagement('realtime_manager')

  // 日志记录
  const log = useCallback((message: string, data?: any) => {
    if (enablePerformanceMonitoring) {
      console.log(`[RealtimeManager] ${new Date().toISOString()} - ${message}`, data)
    }
  }, [enablePerformanceMonitoring])

  // 注册实时源
  const registerSource = useCallback((source: RealtimeSource) => {
    log('注册实时源', { id: source.id, name: source.name, type: source.type })

    setSources(prev => {
      const existingIndex = prev.findIndex(s => s.id === source.id)
      if (existingIndex >= 0) {
        const updated = [...prev]
        updated[existingIndex] = source
        return updated
      }
      return [...prev, source]
    })

    // 初始化源状态
    const initialState: RealtimeSourceState = {
      source,
      newsItems: [],
      loading: false,
      refreshing: false,
      error: null,
      lastUpdated: 0,
      refreshCount: 0,
      avgRefreshTime: 0,
      consecutiveErrors: 0,
      healthScore: 100
    }

    setSourceStates(prev => ({
      ...prev,
      [source.id]: initialState
    }))

    sourceStatesRef.current[source.id] = initialState
  }, [log])

  // 注销实时源
  const unregisterSource = useCallback((sourceId: string) => {
    log('注销实时源', { sourceId })

    setSources(prev => prev.filter(s => s.id !== sourceId))
    setSourceStates(prev => {
      const { [sourceId]: removed, ...rest } = prev
      return rest
    })
    delete sourceStatesRef.current[sourceId]
  }, [log])

  // 更新源配置
  const updateSourceConfig = useCallback((sourceId: string, updates: Partial<RealtimeSource>) => {
    log('更新源配置', { sourceId, updates })

    setSources(prev => prev.map(source =>
      source.id === sourceId ? { ...source, ...updates } : source
    ))

    setSourceStates(prev => ({
      ...prev,
      [sourceId]: {
        ...prev[sourceId],
        source: { ...prev[sourceId].source, ...updates }
      }
    }))

    if (sourceStatesRef.current[sourceId]) {
      sourceStatesRef.current[sourceId].source = {
        ...sourceStatesRef.current[sourceId].source,
        ...updates
      }
    }
  }, [log])

  // 刷新单个源
  const refreshSource = useCallback(async (sourceId: string): Promise<boolean> => {
    const sourceState = sourceStatesRef.current[sourceId]
    if (!sourceState) {
      log('源不存在', { sourceId })
      return false
    }

    // 检查是否已经在刷新中
    if (activeRefreshesRef.current.has(sourceId)) {
      log('源正在刷新中', { sourceId })
      return false
    }

    // 检查并发限制
    if (activeRefreshesRef.current.size >= maxConcurrentSources) {
      log('达到并发限制，加入队列', { sourceId, activeCount: activeRefreshesRef.current.size })
      refreshQueueRef.current.push(sourceId)
      return false
    }

    activeRefreshesRef.current.add(sourceId)
    const startTime = Date.now()

    log('开始刷新源', { sourceId, sourceName: sourceState.source.name })

    // 更新状态为刷新中
    setSourceStates(prev => ({
      ...prev,
      [sourceId]: {
        ...prev[sourceId],
        refreshing: true,
        error: null
      }
    }))

    try {
      // 这里应该调用实际的数据获取逻辑
      // 现在使用模拟数据
      const mockNewsItems: NewsItem[] = await fetchMockRealtimeData(sourceState.source)

      // 处理内容保证
      let processedNewsItems = mockNewsItems
      if (enableContentGuarantee) {
        await contentGuarantee.addContent(mockNewsItems)
        processedNewsItems = contentGuarantee.getValidContent(sourceState.source.maxArticles || 20)
      }

      // 计算性能指标
      const refreshTime = Date.now() - startTime
      const performanceData = performanceDataRef.current.get(sourceId) || []
      performanceData.push(refreshTime)
      if (performanceData.length > 10) {
        performanceData.shift()
      }
      performanceDataRef.current.set(sourceId, performanceData)

      const avgRefreshTime = performanceData.length > 0
        ? performanceData.reduce((sum, time) => sum + time, 0) / performanceData.length
        : refreshTime

      // 更新源状态
      const newHealthScore = calculateHealthScore({
        avgRefreshTime,
        consecutiveErrors: 0,
        successCount: sourceState.refreshCount + 1,
        dataFreshness: Date.now() - sourceState.lastUpdated
      })

      const updatedState: RealtimeSourceState = {
        ...sourceState,
        newsItems: processedNewsItems,
        refreshing: false,
        error: null,
        lastUpdated: Date.now(),
        refreshCount: sourceState.refreshCount + 1,
        avgRefreshTime: Math.round(avgRefreshTime),
        consecutiveErrors: 0,
        healthScore: newHealthScore
      }

      setSourceStates(prev => ({
        ...prev,
        [sourceId]: updatedState
      }))
      sourceStatesRef.current[sourceId] = updatedState

      // 缓存数据
      cache.set(`source_${sourceId}`, {
        newsItems: processedNewsItems,
        timestamp: Date.now(),
        healthScore: newHealthScore
      }, { ttl: cacheTTL })

      log('源刷新成功', {
        sourceId,
        newsCount: processedNewsItems.length,
        refreshTime,
        healthScore: newHealthScore
      })

      return true

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : '未知错误'
      const refreshTime = Date.now() - startTime

      log('源刷新失败', { sourceId, error: errorMessage, refreshTime })

      // 更新错误状态
      const newConsecutiveErrors = sourceState.consecutiveErrors + 1
      const newHealthScore = calculateHealthScore({
        avgRefreshTime: refreshTime,
        consecutiveErrors: newConsecutiveErrors,
        successCount: sourceState.refreshCount,
        dataFreshness: Date.now() - sourceState.lastUpdated
      })

      const updatedState: RealtimeSourceState = {
        ...sourceState,
        refreshing: false,
        error: errorMessage,
        lastUpdated: Date.now(),
        refreshCount: sourceState.refreshCount + 1,
        avgRefreshTime: refreshTime,
        consecutiveErrors: newConsecutiveErrors,
        healthScore: newHealthScore
      }

      setSourceStates(prev => ({
        ...prev,
        [sourceId]: updatedState
      }))
      sourceStatesRef.current[sourceId] = updatedState

      return false

    } finally {
      activeRefreshesRef.current.delete(sourceId)

      // 处理队列中的下一个源
      if (refreshQueueRef.current.length > 0) {
        const nextSourceId = refreshQueueRef.current.shift()!
        setTimeout(() => refreshSource(nextSourceId), 100)
      }
    }
  }, [
    maxConcurrentSources,
    enableContentGuarantee,
    contentGuarantee,
    cacheTTL,
    cache,
    log
  ])

  // 批量刷新源
  const refreshMultipleSources = useCallback(async (sourceIds: string[]): Promise<number> => {
    log('批量刷新源', { sourceIds, count: sourceIds.length })

    const results = await Promise.allSettled(
      sourceIds.map(sourceId => refreshSource(sourceId))
    )

    const successCount = results.filter(result =>
      result.status === 'fulfilled' && result.value === true
    ).length

    log('批量刷新完成', { successCount, totalCount: sourceIds.length })

    return successCount
  }, [refreshSource, log])

  // 刷新所有活跃源
  const refreshAllActiveSources = useCallback(async (): Promise<number> => {
    const activeSourceIds = Object.entries(sourceStatesRef.current)
      .filter(([_, state]) => state.source.enabled && !state.loading)
      .map(([id, _]) => id)

    if (activeSourceIds.length === 0) {
      log('没有活跃的源需要刷新')
      return 0
    }

    return await refreshMultipleSources(activeSourceIds)
  }, [refreshMultipleSources, log])

  // 计算健康度评分
  const calculateHealthScore = useCallback((metrics: {
    avgRefreshTime: number
    consecutiveErrors: number
    successCount: number
    dataFreshness: number
  }): number => {
    let score = 100

    // 基于刷新时间评分 (0-30分)
    if (metrics.avgRefreshTime > 10000) { // 10秒以上
      score -= 30
    } else if (metrics.avgRefreshTime > 5000) { // 5-10秒
      score -= 20
    } else if (metrics.avgRefreshTime > 2000) { // 2-5秒
      score -= 10
    }

    // 基于连续错误评分 (0-40分)
    if (metrics.consecutiveErrors >= 5) {
      score -= 40
    } else if (metrics.consecutiveErrors >= 3) {
      score -= 25
    } else if (metrics.consecutiveErrors >= 1) {
      score -= 10
    }

    // 基于成功率评分 (0-20分)
    const totalAttempts = metrics.successCount + metrics.consecutiveErrors
    const successRate = totalAttempts > 0 ? metrics.successCount / totalAttempts : 1
    if (successRate < 0.5) {
      score -= 20
    } else if (successRate < 0.8) {
      score -= 10
    }

    // 基于数据新鲜度评分 (0-10分)
    const freshnessMinutes = metrics.dataFreshness / (60 * 1000)
    if (freshnessMinutes > 60) { // 1小时以上
      score -= 10
    } else if (freshnessMinutes > 30) { // 30分钟以上
      score -= 5
    }

    return Math.max(0, Math.min(100, score))
  }, [])

  // 更新全局统计
  const updateGlobalStats = useCallback(() => {
    const states = Object.values(sourceStatesRef.current)
    const activeStates = states.filter(state => state.source.enabled)

    const totalNews = activeStates.reduce((sum, state) => sum + state.newsItems.length, 0)
    const updatingSources = activeStates.filter(state => state.refreshing || state.loading).length
    const errorSources = activeStates.filter(state => state.error !== null).length
    const avgHealthScore = activeStates.length > 0
      ? activeStates.reduce((sum, state) => sum + state.healthScore, 0) / activeStates.length
      : 0

    const totalRefreshes = activeStates.reduce((sum, state) => sum + state.refreshCount, 0)
    const successfulRefreshes = activeStates.reduce((sum, state) =>
      sum + (state.error === null ? state.refreshCount : 0), 0
    )
    const successRate = totalRefreshes > 0 ? successfulRefreshes / totalRefreshes : 1

    // 获取最新新闻
    const allNews = activeStates.flatMap(state => state.newsItems)
    const latestNews = allNews
      .filter(news => news.publishTime)
      .sort((a, b) => (b.publishTime || 0) - (a.publishTime || 0))
      .slice(0, 10)

    // 获取热门源
    const topSources = activeStates
      .map(state => ({
        source: state.source,
        newsCount: state.newsItems.length,
        healthScore: state.healthScore
      }))
      .sort((a, b) => b.healthScore - a.healthScore)
      .slice(0, 5)

    // 计算平均更新延迟
    const avgUpdateLatency = activeStates.length > 0
      ? activeStates.reduce((sum, state) => sum + state.avgRefreshTime, 0) / activeStates.length
      : 0

    const newStats: RealtimeStats = {
      totalSources: states.length,
      activeSources: activeStates.length,
      totalNews,
      updatingSources,
      errorSources,
      avgHealthScore: Math.round(avgHealthScore),
      avgUpdateLatency: Math.round(avgUpdateLatency),
      totalRefreshes,
      successRate: Math.round(successRate * 100) / 100,
      latestNews,
      topSources
    }

    setGlobalStats(newStats)
    cache.set('global_stats', newStats, { ttl: 30 * 1000 }) // 30秒缓存
  }, [cache])

  // 智能刷新调度
  const scheduleSmartRefresh = useCallback(() => {
    if (!enableSmartRefresh) return

    const states = Object.values(sourceStatesRef.current)
    const activeStates = states.filter(state => state.source.enabled)

    // 按优先级和健康度排序
    const sortedStates = activeStates.sort((a, b) => {
      // 优先考虑健康度低的源
      if (a.healthScore < b.healthScore) return -1
      if (a.healthScore > b.healthScore) return 1

      // 然后考虑优先级
      if (a.source.priority !== b.source.priority) {
        return b.source.priority - a.source.priority
      }

      // 最后考虑更新时间
      return a.lastUpdated - b.lastUpdated
    })

    // 选择需要刷新的源
    const now = Date.now()
    const sourcesToRefresh = sortedStates.filter(state => {
      const timeSinceLastUpdate = now - state.lastUpdated
      return timeSinceLastUpdate >= state.source.refreshInterval
    })

    if (sourcesToRefresh.length > 0) {
      log('智能刷新调度', {
        candidates: sourcesToRefresh.length,
        sources: sourcesToRefresh.map(s => ({ id: s.source.id, name: s.source.name }))
      })

      // 限制并发数量
      const limitedSources = sourcesToRefresh.slice(0, maxConcurrentSources)
      limitedSources.forEach(state => {
        refreshSource(state.source.id)
      })
    }
  }, [enableSmartRefresh, maxConcurrentSources, refreshSource, log])

  // 健康检查
  const performHealthCheck = useCallback(() => {
    log('执行健康检查')

    const states = Object.values(sourceStatesRef.current)
    const now = Date.now()

    states.forEach(state => {
      if (!state.source.enabled) return

      const timeSinceLastUpdate = now - state.lastUpdated
      const maxStaleTime = state.source.refreshInterval * 3 // 允许3倍间隔时间

      if (timeSinceLastUpdate > maxStaleTime && !state.refreshing) {
        log('检测到过时源，标记为不健康', {
          sourceId: state.source.id,
          staleTime: Math.round(timeSinceLastUpdate / 1000)
        })

        const healthPenalty = Math.min(50, Math.floor(timeSinceLastUpdate / maxStaleTime) * 10)
        const newHealthScore = Math.max(0, state.healthScore - healthPenalty)

        setSourceStates(prev => ({
          ...prev,
          [state.source.id]: {
            ...prev[state.source.id],
            healthScore: newHealthScore
          }
        }))
        sourceStatesRef.current[state.source.id].healthScore = newHealthScore
      }
    })

    updateGlobalStats()
  }, [log, updateGlobalStats])

  // 获取源状态
  const getSourceState = useCallback((sourceId: string): RealtimeSourceState | null => {
    return sourceStatesRef.current[sourceId] || null
  }, [])

  // 获取所有源状态
  const getAllSourceStates = useCallback((): Record<string, RealtimeSourceState> => {
    return { ...sourceStatesRef.current }
  }, [])

  // 获取源的新闻
  const getSourceNews = useCallback((sourceId: string, limit?: number): NewsItem[] => {
    const state = sourceStatesRef.current[sourceId]
    if (!state) return []

    return limit ? state.newsItems.slice(0, limit) : state.newsItems
  }, [])

  // 启用/禁用源
  const toggleSource = useCallback((sourceId: string, enabled: boolean) => {
    log('切换源状态', { sourceId, enabled })

    updateSourceConfig(sourceId, { enabled })

    if (enabled) {
      // 启用时立即刷新
      setTimeout(() => refreshSource(sourceId), 100)
    }
  }, [updateSourceConfig, refreshSource, log])

  // 清理无效源
  const cleanupInvalidSources = useCallback(() => {
    log('清理无效源')

    const states = Object.values(sourceStatesRef.current)
    const invalidSources = states.filter(state =>
      state.healthScore < 20 || state.consecutiveErrors >= 10
    )

    invalidSources.forEach(state => {
      log('清理无效源', {
        sourceId: state.source.id,
        healthScore: state.healthScore,
        errors: state.consecutiveErrors
      })
      updateSourceConfig(state.source.id, { enabled: false })
    })
  }, [log, updateSourceConfig])

  // 定时任务
  useEffect(() => {
    const intervals: NodeJS.Timeout[] = []

    // 智能刷新调度（每30秒检查一次）
    if (enableSmartRefresh) {
      const smartRefreshInterval = setInterval(scheduleSmartRefresh, 30 * 1000)
      intervals.push(smartRefreshInterval)
    }

    // 健康检查
    const healthCheckTimer = setInterval(performHealthCheck, healthCheckInterval)
    intervals.push(healthCheckTimer)

    // 清理无效源（每5分钟检查一次）
    const cleanupInterval = setInterval(cleanupInvalidSources, 5 * 60 * 1000)
    intervals.push(cleanupInterval)

    return () => {
      intervals.forEach(interval => clearInterval(interval))
    }
  }, [enableSmartRefresh, healthCheckInterval, scheduleSmartRefresh, performHealthCheck, cleanupInvalidSources])

  // 页面可见性和焦点变化时的处理
  useEffect(() => {
    const isVisible = refreshManager.visibility.visible
    const isFocused = refreshManager.focus.isFocused

    if (isVisible && isFocused) {
      // 页面可见且有焦点时，触发智能刷新
      const refreshState = refreshManager.getRefreshState()
      const timeSinceLastRefresh = Date.now() - refreshState.lastRefresh

      if (timeSinceLastRefresh > 60 * 1000) { // 1分钟
        scheduleSmartRefresh()
      }
    }
  }, [refreshManager.visibility.visible, refreshManager.focus.isFocused, scheduleSmartRefresh])

  // 更新统计信息的引用，保持最新值
  const updateGlobalStatsRef = useRef(updateGlobalStats)
  updateGlobalStatsRef.current = updateGlobalStats

  // 更新统计信息
  useEffect(() => {
    const statsInterval = setInterval(() => updateGlobalStatsRef.current(), 10 * 1000) // 每10秒更新一次统计
    return () => clearInterval(statsInterval)
  }, [])

  // 初始化时更新统计
  useEffect(() => {
    updateGlobalStats()
  }, [])

  return {
    // 源管理
    registerSource,
    unregisterSource,
    updateSourceConfig,
    toggleSource,

    // 刷新功能
    refreshSource,
    refreshMultipleSources,
    refreshAllActiveSources,
    scheduleSmartRefresh,

    // 状态查询
    getSourceState,
    getAllSourceStates,
    getSourceNews,

    // 统计信息
    globalStats,
    updateGlobalStats,

    // 维护功能
    performHealthCheck,
    cleanupInvalidSources,

    // 配置
    config: {
      maxConcurrentSources,
      enableContentGuarantee,
      enableSmartRefresh,
      cacheTTL,
      maxRetries,
      healthCheckInterval,
      enablePerformanceMonitoring,
      sourceTimeout
    },

    // 内部系统（用于高级用法）
    refreshManager,
    contentGuarantee,
    cache
  }
}

// 模拟实时数据获取
async function fetchMockRealtimeData(source: RealtimeSource): Promise<NewsItem[]> {
  // 模拟网络延迟
  await new Promise(resolve => setTimeout(resolve, Math.random() * 2000 + 500))

  // 模拟偶尔的失败
  if (Math.random() < 0.1) {
    throw new Error(`网络请求失败: ${source.name}`)
  }

  // 生成模拟数据
  const maxArticles = source.maxArticles || 20
  const newsItems: NewsItem[] = []

  for (let i = 0; i < maxArticles; i++) {
    newsItems.push({
      id: `${source.id}-${Date.now()}-${i}`,
      title: `【${source.name}】实时动态 ${i + 1}`,
      url: `${source.url}/article/${Date.now()}-${i}`,
      source: source.name,
      publishTime: Date.now() - Math.random() * 30 * 60 * 1000, // 30分钟内
      hotRank: i < 5 ? i + 1 : undefined,
      extra: {
        category: source.category,
        type: source.type,
        realtimeRank: i + 1,
        engagement: Math.floor(Math.random() * 10000),
        tags: [source.category, '实时', source.type]
      }
    })
  }

  return newsItems
}