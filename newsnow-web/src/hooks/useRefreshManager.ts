import { useCallback, useEffect, useRef } from 'react'
import { useVisibility } from './useVisibility'
import { useFocusDetection } from './useFocusDetection'
import { useRefreshStrategy } from './useRefreshStrategy'
import { useCacheManagement } from './useCacheManagement'

/**
 * 刷新管理器配置
 */
export interface RefreshManagerConfig {
  // 基础配置
  strategy?: 'manual' | 'auto' | 'smart' | 'eco'

  // 自动刷新配置
  enableAutoRefresh?: boolean
  refreshInterval?: number

  // 触发条件
  enableFocusRefresh?: boolean
  enableVisibilityRefresh?: boolean
  refreshOnFocus?: boolean
  refreshOnVisible?: boolean

  // 限制条件
  maxInvisibleDuration?: number
  maxBlurDuration?: number
  maxInactiveDuration?: number

  // 缓存配置
  cacheTTL?: number
  enableCache?: boolean

  // 防抖和节流
  debounceDelay?: number
  throttleDelay?: number

  // 节能模式
  enablePowerSaving?: boolean
  adaptiveRefresh?: boolean
}

/**
 * 刷新事件类型
 */
export interface RefreshEvent {
  id: string
  type: 'manual' | 'auto' | 'focus' | 'visibility' | 'timer' | 'cache_expired'
  timestamp: number
  source?: string
  metadata?: Record<string, any>
}

/**
 * 刷新状态
 */
export interface RefreshState {
  isRefreshing: boolean
  lastRefresh: number
  refreshCount: number
  errorCount: number
  lastError?: Error
  nextRefreshTime?: number
}

/**
 * 统一刷新管理Hook
 */
export function useRefreshManager(config: RefreshManagerConfig = {}) {
  const {
    strategy = 'manual',
    enableAutoRefresh = false,
    refreshInterval = 5 * 60 * 1000, // 5分钟
    enableFocusRefresh = true,
    enableVisibilityRefresh = true,
    refreshOnFocus = true,
    refreshOnVisible = true,
    maxInvisibleDuration = 10 * 60 * 1000, // 10分钟
    maxBlurDuration = 30 * 60 * 1000, // 30分钟
    maxInactiveDuration = 15 * 60 * 1000, // 15分钟
    cacheTTL = 30 * 60 * 1000, // 30分钟
    enableCache = true,
    debounceDelay = 1000,
    throttleDelay = 500,
    enablePowerSaving = false,
    adaptiveRefresh = true
  } = config

  // 基础Hook
  const visibility = useVisibility()
  const focus = useFocusDetection()
  const cache = useCacheManagement('refresh_manager')

  // 刷新策略
  const refreshStrategy = useRefreshStrategy({
    strategy: strategy === 'manual' ? 'manual' : 'hybrid',
    enableAutoRefresh,
    refreshInterval,
    enableFocusRefresh,
    enableVisibilityRefresh,
    refreshOnFocus,
    refreshOnVisible,
    maxInvisibleDuration,
    maxBlurDuration,
    debounceDelay
  })

  // 状态管理
  const refreshStateRef = useRef<RefreshState>({
    isRefreshing: false,
    lastRefresh: 0,
    refreshCount: 0,
    errorCount: 0
  })

  // 刷新历史
  const refreshHistoryRef = useRef<RefreshEvent[]>([])

  // 防抖定时器
  const debounceTimerRef = useRef<NodeJS.Timeout>()
  const throttleTimerRef = useRef<NodeJS.Timeout>()

  // 节流执行刷新
  const throttledRefresh = useCallback((refreshFn: () => Promise<void>) => {
    if (throttleTimerRef.current) return

    throttleTimerRef.current = setTimeout(() => {
      throttleTimerRef.current = undefined
      return refreshFn()
    }, throttleDelay)
  }, [throttleDelay])

  // 检查刷新条件
  const shouldRefresh = useCallback((reason: string = 'manual') => {
    const now = Date.now()
    const state = refreshStateRef.current

    // 防重复刷新
    if (state.isRefreshing) {
      console.log(`Refresh blocked: already refreshing (${reason})`)
      return false
    }

    // 检查时间间隔
    const timeSinceLastRefresh = now - state.lastRefresh
    if (reason !== 'manual' && timeSinceLastRefresh < 1000) {
      console.log(`Refresh blocked: too soon (${reason}, ${timeSinceLastRefresh}ms)`)
      return false
    }

    // 检查页面状态
    if (!visibility.visible) {
      if (visibility.hiddenDuration > maxInvisibleDuration) {
        console.log(`Refresh blocked: page hidden too long (${visibility.hiddenDuration}ms)`)
        return false
      }
    }

    if (!focus.isFocused) {
      if (focus.blurDuration > maxBlurDuration) {
        console.log(`Refresh blocked: window blurred too long (${focus.blurDuration}ms)`)
        return false
      }
    }

    // 节能模式检查
    if (enablePowerSaving) {
      const totalInactive = Math.max(visibility.hiddenDuration, focus.blurDuration)
      if (totalInactive > maxInactiveDuration) {
        console.log(`Refresh blocked: inactive too long (${totalInactive}ms)`)
        return false
      }
    }

    return true
  }, [
    visibility.visible,
    visibility.hiddenDuration,
    focus.isFocused,
    focus.blurDuration,
    maxInvisibleDuration,
    maxBlurDuration,
    maxInactiveDuration,
    enablePowerSaving
  ])

  // 执行刷新
  const executeRefresh = useCallback(async (refreshFn: () => Promise<void>, event: Partial<RefreshEvent>) => {
    if (!shouldRefresh(event.type || 'manual')) {
      return null
    }

    const refreshEvent: RefreshEvent = {
      id: Date.now().toString(),
      type: event.type || 'manual',
      timestamp: Date.now(),
      source: event.source,
      metadata: event.metadata
    }

    // 更新状态
    refreshStateRef.current.isRefreshing = true
    refreshStateRef.current.refreshCount++

    try {
      console.log('Executing refresh:', refreshEvent)
      await refreshFn()

      // 刷新成功
      refreshStateRef.current.lastRefresh = Date.now()
      refreshStateRef.current.errorCount = 0
      refreshStateRef.current.lastError = undefined

      // 记录历史
      refreshHistoryRef.current.push(refreshEvent)
      if (refreshHistoryRef.current.length > 100) {
        refreshHistoryRef.current = refreshHistoryRef.current.slice(-100)
      }

      cache.set('last_refresh', refreshEvent)
      cache.set('refresh_history', refreshHistoryRef.current)

      console.log('Refresh completed:', refreshEvent)
      return refreshEvent

    } catch (error) {
      // 刷新失败
      refreshStateRef.current.errorCount++
      refreshStateRef.current.lastError = error as Error

      console.error('Refresh failed:', error)
      throw error

    } finally {
      // 重置状态
      refreshStateRef.current.isRefreshing = false
    }
  }, [shouldRefresh, cache])

  // 手动刷新
  const refresh = useCallback((refreshFn: () => Promise<void>, options?: {
    source?: string
    metadata?: Record<string, any>
  }) => {
    return throttledRefresh(() =>
      executeRefresh(refreshFn, {
        type: 'manual',
        source: options?.source,
        metadata: options?.metadata
      })
    )
  }, [executeRefresh, throttledRefresh])

  // 自动刷新
  const autoRefresh = useCallback((refreshFn: () => Promise<void>) => {
    return executeRefresh(refreshFn, {
      type: 'auto',
      source: 'auto_refresh'
    })
  }, [executeRefresh])

  // 焦点刷新
  const focusRefresh = useCallback((refreshFn: () => Promise<void>) => {
    return executeRefresh(refreshFn, {
      type: 'focus',
      source: 'focus_change'
    })
  }, [executeRefresh])

  // 可见性刷新
  const visibilityRefresh = useCallback((refreshFn: () => Promise<void>) => {
    return executeRefresh(refreshFn, {
      type: 'visibility',
      source: 'visibility_change'
    })
  }, [executeRefresh])

  // 获取刷新状态
  const getRefreshState = useCallback((): RefreshState => {
    return { ...refreshStateRef.current }
  }, [])

  // 获取刷新历史
  const getRefreshHistory = useCallback((limit?: number): RefreshEvent[] => {
    const history = refreshHistoryRef.current
    return limit ? history.slice(-limit) : history
  }, [])

  // 计算下次刷新时间
  const getNextRefreshTime = useCallback((): number | undefined => {
    if (!enableAutoRefresh) return undefined

    const now = Date.now()
    const lastRefresh = refreshStateRef.current.lastRefresh

    if (lastRefresh === 0) return now + refreshInterval

    let nextTime = lastRefresh + refreshInterval

    // 根据页面状态调整
    if (!visibility.visible || !focus.isFocused) {
      nextTime += Math.min(visibility.hiddenDuration, focus.blurDuration)
    }

    // 节能模式调整
    if (enablePowerSaving) {
      nextTime += Math.max(visibility.hiddenDuration, focus.blurDuration)
    }

    return nextTime
  }, [
    enableAutoRefresh,
    refreshInterval,
    visibility.visible,
    visibility.hiddenDuration,
    focus.isFocused,
    focus.blurDuration,
    enablePowerSaving,
    refreshStateRef.current.lastRefresh
  ])

  // 清理定时器
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current)
      }
      if (throttleTimerRef.current) {
        clearTimeout(throttleTimerRef.current)
      }
    }
  }, [])

  return {
    // 刷新方法
    refresh,
    autoRefresh,
    focusRefresh,
    visibilityRefresh,

    // 状态信息
    getRefreshState,
    getRefreshHistory,
    getNextRefreshTime,

    // 基础状态
    visibility,
    focus,

    // 配置
    config,

    // 原始策略
    refreshStrategy
  }
}