import { useState, useCallback, useRef, useEffect } from 'react'
import { useRealtimeManager, type RealtimeSourceState, type RealtimeStats } from './useRealtimeManager'
import { useCacheManagement } from './useCacheManagement'

/**
 * 实时统计配置
 */
export interface RealtimeStatsConfig {
  /** 统计更新间隔（毫秒） */
  updateInterval?: number
  /** 是否启用历史数据记录 */
  enableHistoryTracking?: boolean
  /** 历史数据保留数量 */
  historyRetentionCount?: number
  /** 是否启用性能监控 */
  enablePerformanceMonitoring?: boolean
  /** 是否启用趋势分析 */
  enableTrendAnalysis?: boolean
  /** 趋势分析窗口大小 */
  trendWindow?: number
  /** 是否启用异常检测 */
  enableAnomalyDetection?: boolean
  /** 异常检测阈值 */
  anomalyThreshold?: number
  /** 是否启用预测分析 */
  enablePrediction?: boolean
  /** 预测时间窗口（分钟） */
  predictionWindow?: number
}

/**
 * 性能指标
 */
export interface PerformanceMetrics {
  /** 平均响应时间 */
  avgResponseTime: number
  /** 95分位响应时间 */
  p95ResponseTime: number
  /** 错误率 */
  errorRate: number
  /** 吞吐量（请求/分钟） */
  throughput: number
  /** 并发数 */
  concurrency: number
  /** CPU使用率（模拟） */
  cpuUsage: number
  /** 内存使用率（模拟） */
  memoryUsage: number
}

/**
 * 趋势数据点
 */
export interface TrendDataPoint {
  /** 时间戳 */
  timestamp: number
  /** 值 */
  value: number
  /** 变化率 */
  changeRate: number
  /** 预测值 */
  predicted?: number
  /** 是否异常 */
  isAnomaly?: boolean
}

/**
 * 统计历史记录
 */
export interface StatsHistory {
  /** 时间戳 */
  timestamp: number
  /** 基础统计 */
  stats: RealtimeStats
  /** 性能指标 */
  performance: PerformanceMetrics
  /** 事件计数 */
  events: {
    refreshes: number
    errors: number
    newContent: number
    userInteractions: number
  }
}

/**
 * 异常事件
 */
export interface AnomalyEvent {
  /** ID */
  id: string
  /** 类型 */
  type: 'performance' | 'error_spike' | 'content_drought' | 'source_failure' | 'unusual_activity'
  /** 严重程度 */
  severity: 'low' | 'medium' | 'high' | 'critical'
  /** 描述 */
  description: string
  /** 时间戳 */
  timestamp: number
  /** 相关数据 */
  data: any
  /** 是否已解决 */
  resolved: boolean
  /** 解决时间 */
  resolvedAt?: number
}

/**
 * 预测结果
 */
export interface PredictionResult {
  /** 预测类型 */
  type: 'traffic' | 'errors' | 'content_volume' | 'performance'
  /** 预测时间范围 */
  timeRange: {
    start: number
    end: number
  }
  /** 预测值 */
  predicted: number[]
  /** 置信度 */
  confidence: number
  /** 模型准确性 */
  accuracy: number
}

/**
 * 实时统计Hook
 * 专门用于实时板块的统计分析和性能监控
 */
export function useRealtimeStats(config: RealtimeStatsConfig = {}) {
  const {
    updateInterval = 5000, // 5秒
    enableHistoryTracking = true,
    historyRetentionCount = 100,
    enablePerformanceMonitoring = true,
    enableTrendAnalysis = true,
    trendWindow = 20,
    enableAnomalyDetection = true,
    anomalyThreshold = 2.0, // 2个标准差
    enablePrediction = true,
    predictionWindow = 30 // 30分钟
  } = config

  // 实时管理器
  const realtimeManager = useRealtimeManager()

  // 缓存管理
  const cache = useCacheManagement('realtime_stats')

  // 状态管理
  const [currentStats, setCurrentStats] = useState<RealtimeStats>({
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

  const [performance, setPerformance] = useState<PerformanceMetrics>({
    avgResponseTime: 0,
    p95ResponseTime: 0,
    errorRate: 0,
    throughput: 0,
    concurrency: 0,
    cpuUsage: 0,
    memoryUsage: 0
  })

  const [history, setHistory] = useState<StatsHistory[]>([])
  const [trends, setTrends] = useState<Record<string, TrendDataPoint[]>>({})
  const [anomalies, setAnomalies] = useState<AnomalyEvent[]>([])
  const [predictions, setPredictions] = useState<PredictionResult[]>([])

  // 引用管理
  const historyRef = useRef<StatsHistory[]>([])
  const performanceRef = useRef<PerformanceMetrics[]>([])
  const trendDataRef = useRef<Record<string, number[]>>({})
  const eventCountersRef = useRef({
    refreshes: 0,
    errors: 0,
    newContent: 0,
    userInteractions: 0
  })
  const updateTimerRef = useRef<NodeJS.Timeout>()

  // 日志记录
  const log = useCallback((message: string, data?: any) => {
    if (enablePerformanceMonitoring) {
      console.log(`[RealtimeStats] ${new Date().toISOString()} - ${message}`, data)
    }
  }, [enablePerformanceMonitoring])

  // 计算性能指标
  const calculatePerformanceMetrics = useCallback((): PerformanceMetrics => {
    const sourceStates = realtimeManager.getAllSourceStates()
    const activeStates = Object.values(sourceStates).filter(state => state.source.enabled)

    // 收集响应时间数据
    const responseTimes = activeStates.map(state => state.avgRefreshTime).filter(time => time > 0)
    const avgResponseTime = responseTimes.length > 0
      ? responseTimes.reduce((sum, time) => sum + time, 0) / responseTimes.length
      : 0

    // 计算95分位响应时间
    const sortedTimes = [...responseTimes].sort((a, b) => a - b)
    const p95Index = Math.floor(sortedTimes.length * 0.95)
    const p95ResponseTime = sortedTimes[p95Index] || 0

    // 计算错误率
    const errorSources = activeStates.filter(state => state.error !== null).length
    const errorRate = activeStates.length > 0 ? errorSources / activeStates.length : 0

    // 计算吞吐量（基于历史刷新次数）
    const recentHistory = historyRef.current.slice(-6) // 最近30秒的数据
    const totalRefreshes = recentHistory.reduce((sum, record) => sum + record.events.refreshes, 0)
    const throughput = totalRefreshes * 2 // 每分钟请求数

    // 计算并发数
    const concurrency = activeStates.filter(state => state.refreshing || state.loading).length

    // 模拟CPU和内存使用率
    const cpuUsage = Math.min(100, Math.max(0, 50 + Math.random() * 30 - (errorRate * 20)))
    const memoryUsage = Math.min(100, Math.max(0, 40 + (activeStates.length * 5) + Math.random() * 20))

    return {
      avgResponseTime: Math.round(avgResponseTime),
      p95ResponseTime: Math.round(p95ResponseTime),
      errorRate: Math.round(errorRate * 100) / 100,
      throughput: Math.round(throughput),
      concurrency,
      cpuUsage: Math.round(cpuUsage),
      memoryUsage: Math.round(memoryUsage)
    }
  }, [realtimeManager])

  // 更新趋势数据
  const updateTrends = useCallback(() => {
    if (!enableTrendAnalysis) return

    const metrics = [
      'totalNews',
      'avgHealthScore',
      'avgUpdateLatency',
      'errorRate',
      'throughput',
      'avgResponseTime'
    ]

    metrics.forEach(metric => {
      if (!trendDataRef.current[metric]) {
        trendDataRef.current[metric] = []
      }

      let value: number
      switch (metric) {
        case 'totalNews':
          value = currentStats.totalNews
          break
        case 'avgHealthScore':
          value = currentStats.avgHealthScore
          break
        case 'avgUpdateLatency':
          value = currentStats.avgUpdateLatency
          break
        case 'errorRate':
          value = performance.errorRate
          break
        case 'throughput':
          value = performance.throughput
          break
        case 'avgResponseTime':
          value = performance.avgResponseTime
          break
        default:
          value = 0
      }

      trendDataRef.current[metric].push(value)
      if (trendDataRef.current[metric].length > trendWindow) {
        trendDataRef.current[metric].shift()
      }

      // 生成趋势数据点
      const dataPoints: TrendDataPoint[] = trendDataRef.current[metric].map((val, index) => {
        const changeRate = index > 0
          ? (val - trendDataRef.current[metric][index - 1]) / Math.max(1, trendDataRef.current[metric][index - 1])
          : 0

        return {
          timestamp: Date.now() - (trendDataRef.current[metric].length - index - 1) * updateInterval,
          value: val,
          changeRate: Math.round(changeRate * 100) / 100
        }
      })

      setTrends(prev => ({
        ...prev,
        [metric]: dataPoints
      }))
    })
  }, [currentStats, performance, enableTrendAnalysis, trendWindow, updateInterval])

  // 异常检测
  const detectAnomalies = useCallback(() => {
    if (!enableAnomalyDetection || historyRef.current.length < 10) return

    const newAnomalies: AnomalyEvent[] = []

    // 检测性能异常
    const recentPerformance = performanceRef.current.slice(-10)
    if (recentPerformance.length >= 5) {
      const avgResponseTimes = recentPerformance.map(p => p.avgResponseTime)
      const mean = avgResponseTimes.reduce((sum, time) => sum + time, 0) / avgResponseTimes.length
      const variance = avgResponseTimes.reduce((sum, time) => sum + Math.pow(time - mean, 2), 0) / avgResponseTimes.length
      const stdDev = Math.sqrt(variance)

      const latest = avgResponseTimes[avgResponseTimes.length - 1]
      if (Math.abs(latest - mean) > stdDev * anomalyThreshold) {
        newAnomalies.push({
          id: `perf-${Date.now()}`,
          type: 'performance',
          severity: latest > mean + stdDev * anomalyThreshold ? 'high' : 'medium',
          description: `响应时间异常: ${Math.round(latest)}ms (平均: ${Math.round(mean)}ms)`,
          timestamp: Date.now(),
          data: { current: latest, average: mean, stdDev },
          resolved: false
        })
      }
    }

    // 检测错误率异常
    const recentErrorRates = historyRef.current.slice(-10).map(h => h.performance.errorRate)
    if (recentErrorRates.length >= 5) {
      const avgErrorRate = recentErrorRates.reduce((sum, rate) => sum + rate, 0) / recentErrorRates.length
      if (performance.errorRate > avgErrorRate * 2 && performance.errorRate > 0.1) {
        newAnomalies.push({
          id: `error-${Date.now()}`,
          type: 'error_spike',
          severity: performance.errorRate > 0.5 ? 'critical' : 'high',
          description: `错误率异常: ${Math.round(performance.errorRate * 100)}%`,
          timestamp: Date.now(),
          data: { current: performance.errorRate, average: avgErrorRate },
          resolved: false
        })
      }
    }

    // 检测内容干旱
    const recentContentCounts = historyRef.current.slice(-10).map(h => h.stats.totalNews)
    if (recentContentCounts.length >= 5) {
      const avgContent = recentContentCounts.reduce((sum, count) => sum + count, 0) / recentContentCounts.length
      if (currentStats.totalNews < avgContent * 0.3 && avgContent > 10) {
        newAnomalies.push({
          id: `content-${Date.now()}`,
          type: 'content_drought',
          severity: 'medium',
          description: `内容数量异常少: ${currentStats.totalNews} (平均: ${Math.round(avgContent)})`,
          timestamp: Date.now(),
          data: { current: currentStats.totalNews, average: avgContent },
          resolved: false
        })
      }
    }

    // 检测源故障
    const sourceStates = realtimeManager.getAllSourceStates()
    const failedSources = Object.values(sourceStates).filter(state =>
      state.source.enabled && state.consecutiveErrors >= 3
    )

    if (failedSources.length > 0) {
      newAnomalies.push({
        id: `source-${Date.now()}`,
        type: 'source_failure',
        severity: failedSources.length > 2 ? 'high' : 'medium',
        description: `${failedSources.length} 个源连续失败`,
        timestamp: Date.now(),
        data: { failedSources: failedSources.map(s => s.source.name) },
        resolved: false
      })
    }

    if (newAnomalies.length > 0) {
      setAnomalies(prev => [...prev.slice(-20), ...newAnomalies]) // 保留最近20个异常
      log('检测到异常', { anomalies: newAnomalies.length })
    }
  }, [
    currentStats,
    performance,
    enableAnomalyDetection,
    anomalyThreshold,
    realtimeManager,
    log
  ])

  // 生成预测
  const generatePredictions = useCallback(() => {
    if (!enablePrediction || historyRef.current.length < 20) return

    const newPredictions: PredictionResult[] = []

    // 预测流量趋势
    const trafficHistory = historyRef.current.slice(-20).map(h => h.stats.totalNews)
    if (trafficHistory.length >= 10) {
      const prediction = simpleLinearRegression(trafficHistory, predictionWindow)
      newPredictions.push({
        type: 'traffic',
        timeRange: {
          start: Date.now(),
          end: Date.now() + predictionWindow * 60 * 1000
        },
        predicted: prediction,
        confidence: 0.75,
        accuracy: 0.8
      })
    }

    // 预测错误率趋势
    const errorHistory = historyRef.current.slice(-20).map(h => h.performance.errorRate)
    if (errorHistory.length >= 10) {
      const prediction = simpleLinearRegression(errorHistory, predictionWindow)
      newPredictions.push({
        type: 'errors',
        timeRange: {
          start: Date.now(),
          end: Date.now() + predictionWindow * 60 * 1000
        },
        predicted: prediction,
        confidence: 0.65,
        accuracy: 0.7
      })
    }

    // 预测性能趋势
    const performanceHistory = historyRef.current.slice(-20).map(h => h.performance.avgResponseTime)
    if (performanceHistory.length >= 10) {
      const prediction = simpleLinearRegression(performanceHistory, predictionWindow)
      newPredictions.push({
        type: 'performance',
        timeRange: {
          start: Date.now(),
          end: Date.now() + predictionWindow * 60 * 1000
        },
        predicted: prediction,
        confidence: 0.7,
        accuracy: 0.75
      })
    }

    setPredictions(newPredictions)
    log('生成预测', { predictions: newPredictions.length })
  }, [enablePrediction, predictionWindow, log])

  // 简单线性回归预测
  const simpleLinearRegression = useCallback((data: number[], steps: number): number[] => {
    if (data.length < 2) return Array(steps).fill(data[0] || 0)

    const n = data.length
    const x = Array.from({ length: n }, (_, i) => i)
    const y = data

    // 计算回归系数
    const sumX = x.reduce((sum, val) => sum + val, 0)
    const sumY = y.reduce((sum, val) => sum + val, 0)
    const sumXY = x.reduce((sum, val, i) => sum + val * y[i], 0)
    const sumXX = x.reduce((sum, val) => sum + val * val, 0)

    const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX)
    const intercept = (sumY - slope * sumX) / n

    // 生成预测
    const predictions: number[] = []
    for (let i = 1; i <= steps; i++) {
      const predicted = slope * (n + i - 1) + intercept
      predictions.push(Math.max(0, predicted)) // 确保预测值非负
    }

    return predictions
  }, [])

  // 更新统计
  const updateStats = useCallback(() => {
    // 获取最新统计
    const stats = realtimeManager.globalStats
    setCurrentStats(stats)

    // 计算性能指标
    const newPerformance = calculatePerformanceMetrics()
    setPerformance(newPerformance)

    // 记录性能历史
    if (enablePerformanceMonitoring) {
      performanceRef.current.push(newPerformance)
      if (performanceRef.current.length > historyRetentionCount) {
        performanceRef.current.shift()
      }
    }

    // 记录历史
    if (enableHistoryTracking) {
      const historyRecord: StatsHistory = {
        timestamp: Date.now(),
        stats,
        performance: newPerformance,
        events: { ...eventCountersRef.current }
      }

      historyRef.current.push(historyRecord)
      if (historyRef.current.length > historyRetentionCount) {
        historyRef.current.shift()
      }

      setHistory([...historyRef.current])

      // 缓存历史数据
      cache.set('stats_history', historyRef.current, { ttl: 24 * 60 * 60 * 1000 }) // 24小时
    }

    // 更新趋势
    updateTrends()

    // 异常检测
    detectAnomalies()

    // 定期生成预测（每分钟一次）
    if (Date.now() % (60 * 1000) < updateInterval) {
      generatePredictions()
    }

    log('统计更新完成', {
      sources: stats.totalSources,
      news: stats.totalNews,
      errors: stats.errorSources,
      performance: newPerformance.avgResponseTime
    })
  }, [
    realtimeManager,
    calculatePerformanceMetrics,
    enableHistoryTracking,
    historyRetentionCount,
    enablePerformanceMonitoring,
    updateTrends,
    detectAnomalies,
    generatePredictions,
    updateInterval,
    cache,
    log
  ])

  // 记录事件
  const recordEvent = useCallback((type: 'refresh' | 'error' | 'new_content' | 'user_interaction') => {
    switch (type) {
      case 'refresh':
        eventCountersRef.current.refreshes++
        break
      case 'error':
        eventCountersRef.current.errors++
        break
      case 'new_content':
        eventCountersRef.current.newContent++
        break
      case 'user_interaction':
        eventCountersRef.current.userInteractions++
        break
    }
  }, [])

  // 标记异常为已解决
  const resolveAnomaly = useCallback((anomalyId: string) => {
    setAnomalies(prev => prev.map(anomaly =>
      anomaly.id === anomalyId
        ? { ...anomaly, resolved: true, resolvedAt: Date.now() }
        : anomaly
    ))
    log('解决异常', { anomalyId })
  }, [log])

  // 清理历史数据
  const clearHistory = useCallback(() => {
    historyRef.current = []
    performanceRef.current = []
    setHistory([])
    log('清理历史数据')
  }, [log])

  // 重置事件计数器
  const resetEventCounters = useCallback(() => {
    eventCountersRef.current = {
      refreshes: 0,
      errors: 0,
      newContent: 0,
      userInteractions: 0
    }
    log('重置事件计数器')
  }, [log])

  // 获取统计摘要
  const getStatsSummary = useCallback(() => {
    const recentHistory = historyRef.current.slice(-10)

    return {
      current: currentStats,
      performance,
      recent: {
        avgNews: recentHistory.length > 0
          ? Math.round(recentHistory.reduce((sum, h) => sum + h.stats.totalNews, 0) / recentHistory.length)
          : 0,
        avgResponseTime: recentHistory.length > 0
          ? Math.round(recentHistory.reduce((sum, h) => sum + h.performance.avgResponseTime, 0) / recentHistory.length)
          : 0,
        totalEvents: {
          refreshes: eventCountersRef.current.refreshes,
          errors: eventCountersRef.current.errors,
          newContent: eventCountersRef.current.newContent,
          userInteractions: eventCountersRef.current.userInteractions
        }
      },
      anomalies: {
        total: anomalies.length,
        unresolved: anomalies.filter(a => !a.resolved).length,
        critical: anomalies.filter(a => a.severity === 'critical' && !a.resolved).length
      }
    }
  }, [currentStats, performance, anomalies])

  // 导出统计数据
  const exportStats = useCallback(() => {
    const exportData = {
      timestamp: Date.now(),
      summary: getStatsSummary(),
      history: historyRef.current,
      trends,
      anomalies: anomalies.slice(-50), // 最近50个异常
      predictions: predictions.slice(-10), // 最近10个预测
      config
    }

    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `realtime-stats-${new Date().toISOString().split('T')[0]}.json`
    a.click()
    URL.revokeObjectURL(url)

    log('导出统计数据', { size: JSON.stringify(exportData).length })
  }, [getStatsSummary, history, trends, anomalies, predictions, config, log])

  // 设置定时更新
  useEffect(() => {
    updateStats() // 立即更新一次

    updateTimerRef.current = setInterval(() => {
      updateStats()
    }, updateInterval)

    return () => {
      if (updateTimerRef.current) {
        clearInterval(updateTimerRef.current)
      }
    }
  }, [updateInterval, updateStats])

  // 从缓存加载历史数据
  useEffect(() => {
    const cachedHistory = cache.get('stats_history')
    if (cachedHistory && Array.isArray(cachedHistory)) {
      historyRef.current = cachedHistory
      setHistory(cachedHistory)
      log('从缓存加载历史数据', { count: cachedHistory.length })
    }
  }, [cache, log])

  return {
    // 当前状态
    currentStats,
    performance,
    history,
    trends,
    anomalies,
    predictions,

    // 操作方法
    updateStats,
    recordEvent,
    resolveAnomaly,
    clearHistory,
    resetEventCounters,

    // 查询方法
    getStatsSummary,
    exportStats,

    // 配置
    config: {
      updateInterval,
      enableHistoryTracking,
      historyRetentionCount,
      enablePerformanceMonitoring,
      enableTrendAnalysis,
      trendWindow,
      enableAnomalyDetection,
      anomalyThreshold,
      enablePrediction,
      predictionWindow
    },

    // 内部系统
    realtimeManager,
    cache
  }
}

/**
 * 简化版实时统计Hook
 */
export function useSimpleRealtimeStats() {
  return useRealtimeStats({
    updateInterval: 10000,
    enableHistoryTracking: false,
    enablePerformanceMonitoring: true,
    enableTrendAnalysis: false,
    enableAnomalyDetection: false,
    enablePrediction: false
  })
}