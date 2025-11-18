/**
 * 性能监控 Hook
 * 提供全面的性能监控和分析功能
 */

import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { useErrorHandler } from './useErrorHandler'

export interface PerformanceMetric {
  name: string
  value: number
  unit: 'ms' | 'bytes' | 'count' | 'percentage'
  timestamp: number
  category: 'render' | 'network' | 'memory' | 'interaction' | 'custom'
  threshold?: number
  isViolation?: boolean
}

export interface PerformanceReport {
  timestamp: number
  metrics: PerformanceMetric[]
  summary: {
    totalMetrics: number
    violations: number
    averageRenderTime: number
    averageNetworkTime: number
    memoryUsage: MemoryInfo
    performanceScore: number // 0-100
  }
  recommendations: string[]
}

export interface PerformanceMonitorConfig {
  // 监控配置
  enableRenderMonitoring?: boolean
  enableNetworkMonitoring?: boolean
  enableMemoryMonitoring?: boolean
  enableInteractionMonitoring?: boolean
  enableCustomMetrics?: boolean

  // 采样配置
  sampleRate?: number // 0-1，采样率
  maxMetrics?: number // 最大存储指标数量

  // 阈值配置
  renderThreshold?: number // ms
  networkThreshold?: number // ms
  memoryThreshold?: number // MB
  interactionThreshold?: number // ms

  // 报告配置
  enableAutoReport?: boolean
  reportInterval?: number // ms
  reportCallback?: (report: PerformanceReport) => void

  // 调试配置
  enableDebugLogging?: boolean
  persistMetrics?: boolean
  storageKey?: string
}

export interface MemoryInfo {
  usedJSHeapSize: number
  totalJSHeapSize: number
  jsHeapSizeLimit: number
  usagePercentage: number
}

export function usePerformanceMonitor(config: PerformanceMonitorConfig = {}) {
  const {
    enableRenderMonitoring = true,
    enableNetworkMonitoring = true,
    enableMemoryMonitoring = true,
    enableInteractionMonitoring = true,
    enableCustomMetrics = true,
    sampleRate = 1,
    maxMetrics = 1000,
    renderThreshold = 16, // 60fps
    networkThreshold = 1000, // 1s
    memoryThreshold = 50, // 50MB
    interactionThreshold = 100, // 100ms
    enableAutoReport = false,
    reportInterval = 60000, // 1min
    reportCallback,
    enableDebugLogging = false,
    persistMetrics = false,
    storageKey = 'performance-metrics'
  } = config

  const { reportPerformanceIssue } = useErrorHandler()
  const [metrics, setMetrics] = useState<PerformanceMetric[]>([])
  const [isMonitoring, setIsMonitoring] = useState(true)
  const [currentReport, setCurrentReport] = useState<PerformanceReport | null>(null)

  const metricsRef = useRef(metrics)
  const renderTimesRef = useRef<number[]>([])
  const networkTimesRef = useRef<number[]>([])
  const interactionTimesRef = useRef<number[]>([])
  const reportIntervalRef = useRef<NodeJS.Timeout>()

  // 更新 metrics ref
  useEffect(() => {
    metricsRef.current = metrics
  }, [metrics])

  // 调试日志
  const debugLog = useCallback((message: string, data?: any) => {
    if (enableDebugLogging) {
      console.log(`[PerformanceMonitor] ${message}`, data)
    }
  }, [enableDebugLogging])

  // 采样判断
  const shouldSample = useCallback(() => {
    return Math.random() < sampleRate
  }, [sampleRate])

  // 添加指标
  const addMetric = useCallback((
    name: string,
    value: number,
    unit: PerformanceMetric['unit'],
    category: PerformanceMetric['category'],
    threshold?: number
  ) => {
    if (!isMonitoring || !shouldSample()) return

    const metric: PerformanceMetric = {
      name,
      value,
      unit,
      timestamp: Date.now(),
      category,
      threshold,
      isViolation: threshold ? value > threshold : undefined
    }

    setMetrics(prev => {
      const newMetrics = [...prev, metric]
      // 限制指标数量
      if (newMetrics.length > maxMetrics) {
        return newMetrics.slice(-maxMetrics)
      }
      return newMetrics
    })

    debugLog(`Metric added: ${name}`, metric)

    // 如果是违规，报告性能问题
    if (metric.isViolation) {
      reportPerformanceIssue(name, value, threshold || 0)
    }

    // 持久化
    if (persistMetrics) {
      try {
        const stored = localStorage.getItem(storageKey)
        const allMetrics = stored ? JSON.parse(stored) : []
        allMetrics.push(metric)

        // 限制存储数量
        if (allMetrics.length > maxMetrics * 2) {
          allMetrics.splice(0, allMetrics.length - maxMetrics * 2)
        }

        localStorage.setItem(storageKey, JSON.stringify(allMetrics))
      } catch (error) {
        console.warn('Failed to persist metrics:', error)
      }
    }
  }, [
    isMonitoring,
    shouldSample,
    maxMetrics,
    persistMetrics,
    storageKey,
    reportPerformanceIssue,
    debugLog
  ])

  // 渲染性能监控
  const measureRender = useCallback((componentName: string, renderFn: () => void) => {
    if (!enableRenderMonitoring || !isMonitoring) {
      renderFn()
      return 0
    }

    const startTime = performance.now()
    renderFn()
    const endTime = performance.now()
    const renderTime = endTime - startTime

    renderTimesRef.current.push(renderTime)
    if (renderTimesRef.current.length > 100) {
      renderTimesRef.current = renderTimesRef.current.slice(-100)
    }

    addMetric(
      `render-${componentName}`,
      renderTime,
      'ms',
      'render',
      renderThreshold
    )

    return renderTime
  }, [enableRenderMonitoring, isMonitoring, renderThreshold, addMetric])

  // 网络性能监控
  const measureNetwork = useCallback(async <T>(
    requestName: string,
    requestFn: () => Promise<T>
  ): Promise<T> => {
    if (!enableNetworkMonitoring || !isMonitoring) {
      return requestFn()
    }

    const startTime = performance.now()
    try {
      const result = await requestFn()
      const endTime = performance.now()
      const networkTime = endTime - startTime

      networkTimesRef.current.push(networkTime)
      if (networkTimesRef.current.length > 100) {
        networkTimesRef.current = networkTimesRef.current.slice(-100)
      }

      addMetric(
        `network-${requestName}`,
        networkTime,
        'ms',
        'network',
        networkThreshold
      )

      return result
    } catch (error) {
      const endTime = performance.now()
      const networkTime = endTime - startTime

      addMetric(
        `network-${requestName}-error`,
        networkTime,
        'ms',
        'network',
        networkThreshold
      )

      throw error
    }
  }, [enableNetworkMonitoring, isMonitoring, networkThreshold, addMetric])

  // 交互性能监控
  const measureInteraction = useCallback(
    (interactionName: string, interactionFn: () => void) => {
      if (!enableInteractionMonitoring || !isMonitoring) {
        interactionFn()
        return 0
      }

      const startTime = performance.now()
      interactionFn()
      const endTime = performance.now()
      const interactionTime = endTime - startTime

      interactionTimesRef.current.push(interactionTime)
      if (interactionTimesRef.current.length > 100) {
        interactionTimesRef.current = interactionTimesRef.current.slice(-100)
      }

      addMetric(
        `interaction-${interactionName}`,
        interactionTime,
        'ms',
        'interaction',
        interactionThreshold
      )

      return interactionTime
    },
    [enableInteractionMonitoring, isMonitoring, interactionThreshold, addMetric]
  )

  // 内存监控
  const measureMemory = useCallback(() => {
    if (!enableMemoryMonitoring || !isMonitoring) return null

    const memory = (performance as any).memory
    if (!memory) return null

    const memoryInfo: MemoryInfo = {
      usedJSHeapSize: memory.usedJSHeapSize,
      totalJSHeapSize: memory.totalJSHeapSize,
      jsHeapSizeLimit: memory.jsHeapSizeLimit,
      usagePercentage: (memory.usedJSHeapSize / memory.jsHeapSizeLimit) * 100
    }

    const memoryMB = memory.usedJSHeapSize / (1024 * 1024)

    addMetric(
      'memory-usage',
      memoryMB,
      'bytes',
      'memory',
      memoryThreshold
    )

    return memoryInfo
  }, [enableMemoryMonitoring, isMonitoring, memoryThreshold, addMetric])

  // 添加自定义指标
  const addCustomMetric = useCallback((
    name: string,
    value: number,
    unit: PerformanceMetric['unit'],
    threshold?: number
  ) => {
    if (!enableCustomMetrics) return

    addMetric(name, value, unit, 'custom', threshold)
  }, [enableCustomMetrics, addMetric])

  // 获取内存信息
  const getMemoryInfo = useCallback((): MemoryInfo | null => {
    const memory = (performance as any).memory
    if (!memory) return null

    return {
      usedJSHeapSize: memory.usedJSHeapSize,
      totalJSHeapSize: memory.totalJSHeapSize,
      jsHeapSizeLimit: memory.jsHeapSizeLimit,
      usagePercentage: (memory.usedJSHeapSize / memory.jsHeapSizeLimit) * 100
    }
  }, [])

  // 计算性能分数
  const calculatePerformanceScore = useCallback((currentMetrics: PerformanceMetric[]) => {
    if (currentMetrics.length === 0) return 100

    let score = 100
    const violations = currentMetrics.filter(m => m.isViolation).length
    const violationRate = violations / currentMetrics.length

    // 违规扣分
    score -= violationRate * 50

    // 性能指标扣分
    const avgRenderTime = renderTimesRef.current.length > 0
      ? renderTimesRef.current.reduce((a, b) => a + b, 0) / renderTimesRef.current.length
      : 0

    const avgNetworkTime = networkTimesRef.current.length > 0
      ? networkTimesRef.current.reduce((a, b) => a + b, 0) / networkTimesRef.current.length
      : 0

    if (avgRenderTime > renderThreshold) {
      score -= (avgRenderTime / renderThreshold - 1) * 20
    }

    if (avgNetworkTime > networkThreshold) {
      score -= (avgNetworkTime / networkThreshold - 1) * 15
    }

    const memoryInfo = getMemoryInfo()
    if (memoryInfo && memoryInfo.usagePercentage > 80) {
      score -= (memoryInfo.usagePercentage - 80) * 0.5
    }

    return Math.max(0, Math.min(100, Math.round(score)))
  }, [renderThreshold, networkThreshold, getMemoryInfo])

  // 生成性能报告
  const generateReport = useCallback((): PerformanceReport => {
    const relevantMetrics = metricsRef.current.slice(-100) // 最近100个指标
    const violations = relevantMetrics.filter(m => m.isViolation).length

    const avgRenderTime = renderTimesRef.current.length > 0
      ? renderTimesRef.current.reduce((a, b) => a + b, 0) / renderTimesRef.current.length
      : 0

    const avgNetworkTime = networkTimesRef.current.length > 0
      ? networkTimesRef.current.reduce((a, b) => a + b, 0) / networkTimesRef.current.length
      : 0

    const memoryInfo = getMemoryInfo() || {
      usedJSHeapSize: 0,
      totalJSHeapSize: 0,
      jsHeapSizeLimit: 0,
      usagePercentage: 0
    }

    const performanceScore = calculatePerformanceScore(relevantMetrics)

    // 生成建议
    const recommendations: string[] = []

    if (avgRenderTime > renderThreshold) {
      recommendations.push(`平均渲染时间 ${avgRenderTime.toFixed(2)}ms 超过阈值 ${renderThreshold}ms，考虑优化组件渲染`)
    }

    if (avgNetworkTime > networkThreshold) {
      recommendations.push(`平均网络请求时间 ${avgNetworkTime.toFixed(2)}ms 超过阈值 ${networkThreshold}ms，考虑优化API响应`)
    }

    if (memoryInfo.usagePercentage > 80) {
      recommendations.push(`内存使用率 ${memoryInfo.usagePercentage.toFixed(1)}% 过高，建议检查内存泄漏`)
    }

    if (violations > relevantMetrics.length * 0.1) {
      recommendations.push(`性能违规率过高 (${((violations / relevantMetrics.length) * 100).toFixed(1)}%)，需要优化性能瓶颈`)
    }

    const report: PerformanceReport = {
      timestamp: Date.now(),
      metrics: relevantMetrics,
      summary: {
        totalMetrics: relevantMetrics.length,
        violations,
        averageRenderTime: avgRenderTime,
        averageNetworkTime: avgNetworkTime,
        memoryUsage: memoryInfo,
        performanceScore
      },
      recommendations
    }

    setCurrentReport(report)
    return report
  }, [calculatePerformanceScore, getMemoryInfo, renderThreshold, networkThreshold])

  // 清除指标
  const clearMetrics = useCallback(() => {
    setMetrics([])
    renderTimesRef.current = []
    networkTimesRef.current = []
    interactionTimesRef.current = []
    setCurrentReport(null)

    if (persistMetrics) {
      localStorage.removeItem(storageKey)
    }

    debugLog('Metrics cleared')
  }, [persistMetrics, storageKey, debugLog])

  // 加载持久化的指标
  useEffect(() => {
    if (persistMetrics) {
      try {
        const stored = localStorage.getItem(storageKey)
        if (stored) {
          const parsedMetrics = JSON.parse(stored)
          setMetrics(parsedMetrics.slice(-maxMetrics))
        }
      } catch (error) {
        console.warn('Failed to load persisted metrics:', error)
      }
    }
  }, [persistMetrics, storageKey, maxMetrics])

  // 自动报告
  useEffect(() => {
    if (enableAutoReport && reportInterval > 0) {
      reportIntervalRef.current = setInterval(() => {
        const report = generateReport()
        reportCallback?.(report)
      }, reportInterval)

      return () => {
        if (reportIntervalRef.current) {
          clearInterval(reportIntervalRef.current)
        }
      }
    }
  }, [enableAutoReport, reportInterval, reportCallback, generateReport])

  // 监控页面可见性变化
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) {
        setIsMonitoring(false)
        debugLog('Monitoring paused (page hidden)')
      } else {
        setIsMonitoring(true)
        debugLog('Monitoring resumed (page visible)')
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [debugLog])

  // 导航时记录性能
  useEffect(() => {
    if ('navigation' in performance) {
      const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming
      if (navigation) {
        addMetric(
          'page-load-time',
          navigation.loadEventEnd - navigation.fetchStart,
          'ms',
          'custom'
        )

        addMetric(
          'dom-content-loaded',
          navigation.domContentLoadedEventEnd - navigation.domContentLoadedEventStart,
          'ms',
          'custom'
        )
      }
    }
  }, [addMetric])

  // 长任务监控
  useEffect(() => {
    if ('PerformanceObserver' in window) {
      const observer = new PerformanceObserver((list) => {
        list.getEntries().forEach((entry) => {
          if (entry.duration > 50) { // 长于50ms的任务
            addMetric(
              'long-task',
              entry.duration,
              'ms',
              'render',
              50
            )
          }
        })
      })

      try {
        observer.observe({ entryTypes: ['longtask'] })
      } catch (e) {
        // 某些浏览器可能不支持 longtask
      }

      return () => observer.disconnect()
    }
  }, [addMetric])

  // 统计信息
  const stats = useMemo(() => {
    const recentMetrics = metrics.slice(-100)
    const violations = recentMetrics.filter(m => m.isViolation).length

    return {
      totalMetrics: metrics.length,
      recentMetrics: recentMetrics.length,
      violations,
      violationRate: recentMetrics.length > 0 ? violations / recentMetrics.length : 0,
      averageRenderTime: renderTimesRef.current.length > 0
        ? renderTimesRef.current.reduce((a, b) => a + b, 0) / renderTimesRef.current.length
        : 0,
      averageNetworkTime: networkTimesRef.current.length > 0
        ? networkTimesRef.current.reduce((a, b) => a + b, 0) / networkTimesRef.current.length
        : 0,
      memoryInfo: getMemoryInfo(),
      isMonitoring
    }
  }, [metrics, getMemoryInfo, isMonitoring])

  return {
    // 状态
    metrics,
    stats,
    isMonitoring,
    currentReport,

    // 测量方法
    measureRender,
    measureNetwork,
    measureInteraction,
    measureMemory,

    // 指标管理
    addCustomMetric,
    clearMetrics,

    // 报告
    generateReport,

    // 控制
    startMonitoring: () => setIsMonitoring(true),
    stopMonitoring: () => setIsMonitoring(false),
    setSamplingRate: (rate: number) => {
      // 动态调整采样率需要在实际实现中完成
    }
  }
}

export default usePerformanceMonitor