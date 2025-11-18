import { useState, useCallback, useRef, useEffect } from 'react'
import { useRefreshManager } from './useRefreshManager'
import { useCacheManagement } from './useCacheManagement'

/**
 * 卡片刷新状态
 */
export interface CardRefreshState {
  /** 是否正在刷新 */
  isRefreshing: boolean
  /** 是否有错误 */
  hasError: boolean
  /** 错误消息 */
  errorMessage: string | null
  /** 上次刷新时间 */
  lastRefreshTime: number
  /** 刷新次数 */
  refreshCount: number
  /** 是否已启用 */
  enabled: boolean
  /** 是否可以刷新 */
  canRefresh: boolean
  /** 刷新进度 (0-100) */
  refreshProgress: number
}

/**
 * 卡片刷新配置
 */
export interface CardRefreshConfig {
  /** 卡片ID/标识 */
  cardId: string
  /** 是否启用自动刷新 */
  enableAutoRefresh?: boolean
  /** 刷新间隔（毫秒） */
  refreshInterval?: number
  /** 刷新超时时间（毫秒） */
  refreshTimeout?: number
  /** 最大重试次数 */
  maxRetries?: number
  /** 是否启用缓存 */
  enableCache?: boolean
  /** 缓存TTL（毫秒） */
  cacheTTL?: number
  /** 是否启用进度指示 */
  showProgress?: boolean
  /** 错误重试延迟（毫秒） */
  retryDelay?: number
}

/**
 * 卡片刷新事件
 */
export interface CardRefreshEvent {
  id: string
  cardId: string
  type: 'refresh_start' | 'refresh_success' | 'refresh_error' | 'retry' | 'timeout'
  timestamp: number
  data?: any
  error?: Error
}

/**
 * 卡片刷新Hook
 * 提供卡片级别的刷新状态管理
 */
export function useCardRefresh<T = any>(
  config: CardRefreshConfig,
  refreshFn?: () => Promise<T>
) {
  const {
    cardId,
    enableAutoRefresh = false,
    refreshInterval = 5 * 60 * 1000, // 5分钟
    refreshTimeout = 30 * 1000, // 30秒
    maxRetries = 3,
    enableCache = true,
    cacheTTL = 3 * 60 * 1000, // 3分钟
    showProgress = true,
    retryDelay = 5 * 1000 // 5秒
  } = config

  // 刷新管理器
  const refreshManager = useRefreshManager({
    strategy: 'smart',
    enableAutoRefresh: false, // 卡片级别不使用全局自动刷新
    enableFocusRefresh: true,
    enableVisibilityRefresh: true,
    cacheTTL,
    enablePowerSaving: true
  })

  // 缓存管理
  const cache = useCacheManagement<T>(`card_${cardId}`)

  // 状态管理
  const [refreshState, setRefreshState] = useState<CardRefreshState>({
    isRefreshing: false,
    hasError: false,
    errorMessage: null,
    lastRefreshTime: 0,
    refreshCount: 0,
    enabled: true,
    canRefresh: true,
    refreshProgress: 0
  })

  // 重试计数器
  const retryCountRef = useRef(0)

  // 刷新超时定时器
  const timeoutTimerRef = useRef<NodeJS.Timeout>()

  // 进度更新定时器
  const progressTimerRef = useRef<NodeJS.Timeout>()

  // 刷新历史记录
  const refreshHistoryRef = useRef<CardRefreshEvent[]>([])

  // 添加刷新事件到历史记录
  const addRefreshEvent = useCallback((event: Omit<CardRefreshEvent, 'id' | 'timestamp'>) => {
    const refreshEvent: CardRefreshEvent = {
      id: Date.now().toString(),
      timestamp: Date.now(),
      ...event
    }

    refreshHistoryRef.current.push(refreshEvent)

    // 保持最近50条记录
    if (refreshHistoryRef.current.length > 50) {
      refreshHistoryRef.current = refreshHistoryRef.current.slice(-50)
    }

    return refreshEvent
  }, [])

  // 更新进度
  const updateProgress = useCallback((progress: number) => {
    if (showProgress) {
      setRefreshState(prev => ({
        ...prev,
        refreshProgress: Math.max(0, Math.min(100, progress))
      }))
    }
  }, [showProgress])

  // 模拟进度更新（用于长时间操作的视觉反馈）
  const startProgressSimulation = useCallback(() => {
    if (!showProgress) return

    let progress = 0
    updateProgress(0)

    progressTimerRef.current = setInterval(() => {
      progress += Math.random() * 15 // 随机增量
      if (progress >= 90) {
        clearInterval(progressTimerRef.current!)
        progressTimerRef.current = undefined
      }
      updateProgress(progress)
    }, 200)
  }, [showProgress, updateProgress])

  // 停止进度模拟
  const stopProgressSimulation = useCallback(() => {
    if (progressTimerRef.current) {
      clearInterval(progressTimerRef.current)
      progressTimerRef.current = undefined
    }
    updateProgress(100)
  }, [updateProgress])

  // 清理定时器
  const clearTimeouts = useCallback(() => {
    if (timeoutTimerRef.current) {
      clearTimeout(timeoutTimerRef.current)
      timeoutTimerRef.current = undefined
    }
    stopProgressSimulation()
  }, [stopProgressSimulation])

  // 处理刷新成功
  const handleRefreshSuccess = useCallback((data: T) => {
    clearTimeouts()
    retryCountRef.current = 0

    // 更新状态
    setRefreshState(prev => ({
      ...prev,
      isRefreshing: false,
      hasError: false,
      errorMessage: null,
      lastRefreshTime: Date.now(),
      refreshCount: prev.refreshCount + 1,
      refreshProgress: 100
    }))

    // 缓存数据
    if (enableCache) {
      cache.set('data', data, { ttl: cacheTTL })
      cache.set('last_refresh', Date.now())
    }

    // 添加事件记录
    addRefreshEvent({
      cardId,
      type: 'refresh_success',
      data
    })

    // 停止进度动画
    setTimeout(() => {
      updateProgress(0)
    }, 500)

    return data
  }, [clearTimeouts, enableCache, cache, cacheTTL, cardId, addRefreshEvent, updateProgress])

  // 处理刷新错误
  const handleRefreshError = useCallback((error: Error) => {
    clearTimeouts()

    const errorMessage = error.message || '刷新失败'
    const shouldRetry = retryCountRef.current < maxRetries

    // 更新状态
    setRefreshState(prev => ({
      ...prev,
      isRefreshing: false,
      hasError: true,
      errorMessage,
      refreshProgress: 0
    }))

    // 添加事件记录
    addRefreshEvent({
      cardId,
      type: 'refresh_error',
      error
    })

    // 自动重试
    if (shouldRetry && refreshFn) {
      retryCountRef.current++

      addRefreshEvent({
        cardId,
        type: 'retry',
        data: { retryCount: retryCountRef.current }
      })

      setTimeout(() => {
        if (refreshState.enabled) {
          executeRefresh(refreshFn)
        }
      }, retryDelay)
    }

    throw error
  }, [clearTimeouts, maxRetries, cardId, addRefreshEvent, refreshFn, refreshState.enabled, retryDelay])

  // 处理刷新超时
  const handleRefreshTimeout = useCallback(() => {
    clearTimeouts()

    setRefreshState(prev => ({
      ...prev,
      isRefreshing: false,
      hasError: true,
      errorMessage: '刷新超时，请重试',
      refreshProgress: 0
    }))

    addRefreshEvent({
      cardId,
      type: 'timeout'
    })

    throw new Error('刷新超时')
  }, [clearTimeouts, cardId, addRefreshEvent])

  // 执行刷新
  const executeRefresh = useCallback(async (refreshFunction: () => Promise<T>) => {
    if (!refreshState.canRefresh || !refreshState.enabled) {
      throw new Error('卡片当前不可刷新')
    }

    // 更新刷新状态
    setRefreshState(prev => ({
      ...prev,
      isRefreshing: true,
      hasError: false,
      errorMessage: null,
      refreshProgress: 0
    }))

    // 添加开始事件
    addRefreshEvent({
      cardId,
      type: 'refresh_start'
    })

    // 开始进度模拟
    startProgressSimulation()

    // 设置超时
    timeoutTimerRef.current = setTimeout(() => {
      handleRefreshTimeout()
    }, refreshTimeout)

    try {
      const result = await refreshFunction()
      return handleRefreshSuccess(result)
    } catch (error) {
      return handleRefreshError(error as Error)
    }
  }, [refreshState.canRefresh, refreshState.enabled, addRefreshEvent, cardId, startProgressSimulation, refreshTimeout, handleRefreshTimeout, handleRefreshSuccess, handleRefreshError])

  // 手动刷新
  const refresh = useCallback(async () => {
    if (!refreshFn) {
      throw new Error('未提供刷新函数')
    }

    try {
      await refreshManager.refresh(() => executeRefresh(refreshFn), {
        source: `card_${cardId}_manual`,
        metadata: { cardId }
      })
    } catch (error) {
      console.error(`Card ${cardId} refresh failed:`, error)
      throw error
    }
  }, [refreshFn, refreshManager, executeRefresh, cardId])

  // 启用/禁用卡片
  const setEnabled = useCallback((enabled: boolean) => {
    setRefreshState(prev => ({
      ...prev,
      enabled,
      canRefresh: enabled && !prev.isRefreshing
    }))

    // 禁用时清理状态
    if (!enabled) {
      clearTimeouts()
      retryCountRef.current = 0
    }
  }, [clearTimeouts])

  // 重置错误状态
  const resetError = useCallback(() => {
    setRefreshState(prev => ({
      ...prev,
      hasError: false,
      errorMessage: null
    }))
    retryCountRef.current = 0
  }, [])

  // 获取缓存数据
  const getCachedData = useCallback((): T | null => {
    if (!enableCache) return null

    const data = cache.get('data')
    const lastRefresh = cache.get('last_refresh')

    if (data && lastRefresh) {
      // 检查缓存是否过期
      const age = Date.now() - (lastRefresh as number)
      if (age < cacheTTL) {
        return data
      }
    }

    return null
  }, [enableCache, cache, cacheTTL])

  // 获取刷新历史
  const getRefreshHistory = useCallback((limit?: number): CardRefreshEvent[] => {
    const history = refreshHistoryRef.current
    return limit ? history.slice(-limit) : history
  }, [])

  // 自动刷新效果
  useEffect(() => {
    if (!enableAutoRefresh || !refreshFn || !refreshState.enabled) {
      return
    }

    const interval = setInterval(() => {
      // 检查是否需要自动刷新
      const timeSinceLastRefresh = Date.now() - refreshState.lastRefreshTime

      if (timeSinceLastRefresh >= refreshInterval) {
        refresh().catch(error => {
          console.warn(`Auto refresh failed for card ${cardId}:`, error)
        })
      }
    }, refreshInterval)

    return () => clearInterval(interval)
  }, [enableAutoRefresh, refreshFn, refreshState.enabled, refreshState.lastRefreshTime, refreshInterval, refresh, cardId])

  // 组件卸载时清理
  useEffect(() => {
    return () => {
      clearTimeouts()
    }
  }, [clearTimeouts])

  return {
    // 状态
    state: refreshState,

    // 操作方法
    refresh,
    setEnabled,
    resetError,

    // 数据获取
    getCachedData,

    // 历史记录
    getRefreshHistory,

    // 原始状态
    isRefreshing: refreshState.isRefreshing,
    hasError: refreshState.hasError,
    errorMessage: refreshState.errorMessage,
    lastRefreshTime: refreshState.lastRefreshTime,
    refreshCount: refreshState.refreshCount,
    enabled: refreshState.enabled,
    canRefresh: refreshState.canRefresh,
    refreshProgress: refreshState.refreshProgress
  }
}

/**
 * 简化版卡片刷新Hook
 * 用于只需要基础刷新功能的场景
 */
export function useSimpleCardRefresh(cardId: string, refreshFn?: () => Promise<void>) {
  return useCardRefresh(
    {
      cardId,
      enableAutoRefresh: false,
      showProgress: false,
      maxRetries: 1,
      retryDelay: 1000
    },
    refreshFn
  )
}