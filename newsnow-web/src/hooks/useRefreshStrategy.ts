import { useCallback, useRef, useEffect } from 'react'
import { useVisibility } from './useVisibility'
import { useFocusDetection } from './useFocusDetection'
import { useCacheManagement } from './useCacheManagement'

/**
 * 刷新策略类型
 */
export type RefreshStrategy = 'manual' | 'focus' | 'visibility' | 'hybrid'

/**
 * 刷新触发条件
 */
export interface RefreshTrigger {
  type: 'manual' | 'auto' | 'focus' | 'visibility' | 'timer'
  timestamp: number
  source?: string
}

/**
 * 刷新配置选项
 */
export interface RefreshOptions {
  strategy?: RefreshStrategy
  enableAutoRefresh?: boolean
  enableFocusRefresh?: boolean
  enableVisibilityRefresh?: boolean
  refreshOnFocus?: boolean
  refreshOnVisible?: boolean
  refreshInterval?: number // 自动刷新间隔（毫秒）
  maxInvisibleDuration?: number // 最大不可见时长（毫秒）
  maxBlurDuration?: number // 最大失焦时长（毫秒）
  debounceDelay?: number // 防抖延迟（毫秒）
}

/**
 * 刷新策略Hook
 * 管理刷新触发条件和策略
 */
export function useRefreshStrategy(options: RefreshOptions = {}) {
  const {
    strategy = 'manual',
    enableAutoRefresh = false,
    enableFocusRefresh = true,
    enableVisibilityRefresh = true,
    refreshOnFocus = true,
    refreshOnVisible = true,
    refreshInterval = 5 * 60 * 1000, // 5分钟
    maxInvisibleDuration = 10 * 60 * 1000, // 10分钟
    maxBlurDuration = 30 * 60 * 1000, // 30分钟
    debounceDelay = 1000 // 1秒防抖
  } = options

  const visibility = useVisibility()
  const focus = useFocusDetection()
  const cache = useCacheManagement('refresh_strategy')

  // 刷新触发历史
  const triggersRef = useRef<RefreshTrigger[]>([])

  // 最后刷新时间
  const lastRefreshRef = useRef<number>(0)

  // 防抖定时器
  const debounceTimerRef = useRef<NodeJS.Timeout>()

  // 手动触发刷新
  const triggerManualRefresh = useCallback((source?: string) => {
    const trigger: RefreshTrigger = {
      type: 'manual',
      timestamp: Date.now(),
      source
    }

    triggersRef.current.push(trigger)
    lastRefreshRef.current = Date.now()

    // 保存刷新历史（最多保存100条）
    if (triggersRef.current.length > 100) {
      triggersRef.current = triggersRef.current.slice(-100)
    }

    cache.set('last_refresh', trigger)
    cache.set('refresh_triggers', triggersRef.current)

    console.log('Manual refresh triggered:', trigger)
    return trigger
  }, [cache])

  // 检查是否应该触发自动刷新
  const shouldTriggerAutoRefresh = useCallback(() => {
    const now = Date.now()

    // 检查距离上次刷新的时间
    const timeSinceLastRefresh = now - lastRefreshRef.current
    if (timeSinceLastRefresh < refreshInterval) {
      return false
    }

    // 检查页面状态
    if (!visibility.visible) {
      // 页面不可见，检查是否超过最大不可见时长
      if (visibility.hiddenDuration > maxInvisibleDuration) {
        return false
      }
    }

    if (!focus.isFocused) {
      // 窗口失去焦点，检查是否超过最大失焦时长
      if (focus.blurDuration > maxBlurDuration) {
        return false
      }
    }

    return true
  }, [
    visibility.visible,
    visibility.hiddenDuration,
    focus.isFocused,
    focus.blurDuration,
    refreshInterval,
    maxInvisibleDuration,
    maxBlurDuration
  ])

  // 自动刷新触发
  const triggerAutoRefresh = useCallback((type: 'focus' | 'visibility' | 'timer' = 'timer') => {
    if (!enableAutoRefresh) return null

    const trigger: RefreshTrigger = {
      type: 'auto',
      timestamp: Date.now(),
      source: type
    }

    // 防抖处理
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current)
    }

    debounceTimerRef.current = setTimeout(() => {
      if (shouldTriggerAutoRefresh()) {
        triggersRef.current.push(trigger)
        lastRefreshRef.current = Date.now()

        cache.set('last_refresh', trigger)
        console.log('Auto refresh triggered:', trigger)
        return trigger
      }
    }, debounceDelay)

    return null
  }, [
    enableAutoRefresh,
    shouldTriggerAutoRefresh,
    debounceDelay,
    cache
  ])

  // 焦点变化时触发刷新
  useEffect(() => {
    if (enableFocusRefresh && refreshOnFocus && focus.isFocused) {
      triggerAutoRefresh('focus')
    }
  }, [
    focus.isFocused,
    enableFocusRefresh,
    refreshOnFocus,
    triggerAutoRefresh
  ])

  // 页面可见性变化时触发刷新
  useEffect(() => {
    if (enableVisibilityRefresh && refreshOnVisible && visibility.visible) {
      triggerAutoRefresh('visibility')
    }
  }, [
    visibility.visible,
    enableVisibilityRefresh,
    refreshOnVisible,
    triggerAutoRefresh
  ])

  // 定时器刷新
  useEffect(() => {
    if (!enableAutoRefresh || refreshInterval <= 0) return

    const interval = setInterval(() => {
      triggerAutoRefresh('timer')
    }, refreshInterval)

    return () => clearInterval(interval)
  }, [enableAutoRefresh, refreshInterval, triggerAutoRefresh])

  // 获取刷新状态
  const getRefreshStatus = useCallback(() => {
    const now = Date.now()
    const timeSinceLastRefresh = now - lastRefreshRef.current

    return {
      lastRefresh: lastRefreshRef.current,
      timeSinceLastRefresh,
      canRefresh: timeSinceLastRefresh >= refreshInterval,
      isPageVisible: visibility.visible,
      isWindowFocused: focus.isFocused,
      triggers: triggersRef.current.slice(-10), // 最近10个触发
      strategy,
      autoRefreshEnabled: enableAutoRefresh,
    }
  }, [
    lastRefreshRef.current,
    visibility.visible,
    focus.isFocused,
    triggersRef.current,
    strategy,
    enableAutoRefresh,
    refreshInterval
  ])

  // 清理防抖定时器
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current)
      }
    }
  }, [])

  return {
    // 触发刷新
    triggerManualRefresh,
    triggerAutoRefresh,

    // 状态信息
    getRefreshStatus,

    // 配置
    strategy,
    options,

    // 原始状态
    visibility,
    focus,
  }
}

/**
 * 智能刷新Hook
 * 根据用户活动自动调整刷新策略
 */
export function useSmartRefresh(options: RefreshOptions = {}) {
  const {
    refreshInterval = 5 * 60 * 1000, // 默认5分钟
    adaptiveInterval = true // 启用自适应间隔
  } = options

  const baseStrategy = useRefreshStrategy(options)
  const [adaptiveIntervalMs, setAdaptiveIntervalMs] = useState(refreshInterval)

  // 根据用户活动调整刷新间隔
  useEffect(() => {
    if (!adaptiveInterval) return

    const adjustInterval = () => {
      const status = baseStrategy.getRefreshStatus()

      // 如果用户活跃，使用较短间隔
      if (status.isPageVisible && status.isWindowFocused) {
        setAdaptiveIntervalMs(Math.max(refreshInterval * 0.5, 60 * 1000)) // 最少1分钟
      }
      // 如果用户不活跃，使用较长间隔
      else {
        setAdaptiveIntervalMs(Math.min(refreshInterval * 2, 30 * 60 * 1000)) // 最多30分钟
      }
    }

    adjustInterval()
    const interval = setInterval(adjustInterval, 60000) // 每分钟调整一次

    return () => clearInterval(interval)
  }, [baseStrategy, adaptiveInterval, refreshInterval])

  return {
    ...baseStrategy,
    adaptiveInterval: adaptiveIntervalMs,
  }
}

/**
 * 节能刷新Hook
 * 优化电池使用和性能
 */
export function useEcoRefresh(options: RefreshOptions = {}) {
  const {
    enablePowerSaving = true,
    lowPowerMode = false,
    batteryLevel = null // 电池电量百分比 (0-100)
  } = options

  const baseStrategy = useRefreshStrategy(options)

  // 检查是否应该启用节能模式
  const shouldUsePowerSaving = useCallback(() => {
    if (!enablePowerSaving) return false
    if (lowPowerMode) return true
    if (batteryLevel !== null && batteryLevel < 20) return true
    return false
  }, [enablePowerSaving, lowPowerMode, batteryLevel])

  // 根据节能模式调整刷新策略
  const ecoOptions = useCallback(() => {
    if (shouldUsePowerSaving()) {
      return {
        ...options,
        refreshInterval: options.refreshInterval ? options.refreshInterval * 2 : 10 * 60 * 1000,
        enableAutoRefresh: false,
        maxInvisibleDuration: 5 * 60 * 1000, // 5分钟
        maxBlurDuration: 15 * 60 * 1000, // 15分钟
      }
    }
    return options
  }, [options, shouldUsePowerSaving])

  const isEcoMode = shouldUsePowerSaving()

  return {
    ...baseStrategy,
    isEcoMode,
    ecoOptions: ecoOptions(),
  }
}