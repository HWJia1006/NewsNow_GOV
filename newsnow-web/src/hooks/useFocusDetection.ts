import { useState, useEffect, useCallback, useRef } from 'react'

/**
 * 窗口焦点检测Hook
 * 检测窗口是否获得焦点，用于控制某些操作
 */
export function useFocusDetection() {
  const [isFocused, setIsFocused] = useState(true)
  const [lastBlurTime, setLastBlurTime] = useState<number | null>(null)
  const [focusCount, setFocusCount] = useState(0)

  // 处理窗口获得焦点
  const handleFocus = useCallback(() => {
    const now = Date.now()
    setIsFocused(true)
    setFocusCount(prev => prev + 1)

    // 计算失去焦点的时长
    if (lastBlurTime) {
      const blurDuration = now - lastBlurTime
      console.log(`Window was blurred for ${blurDuration}ms`)
    }

    setLastBlurTime(null)
  }, [lastBlurTime])

  // 处理窗口失去焦点
  const handleBlur = useCallback(() => {
    setIsFocused(false)
    setLastBlurTime(Date.now())
  }, [])

  useEffect(() => {
    // 初始化焦点状态
    setIsFocused(document.hasFocus())

    // 添加事件监听器
    window.addEventListener('focus', handleFocus)
    window.addEventListener('blur', handleBlur)

    // 清理函数
    return () => {
      window.removeEventListener('focus', handleFocus)
      window.removeEventListener('blur', handleBlur)
    }
  }, [handleFocus, handleBlur])

  // 获取失去焦点的时长
  const getBlurDuration = useCallback(() => {
    if (!lastBlurTime) return 0
    return Date.now() - lastBlurTime
  }, [lastBlurTime])

  // 检查是否应该触发操作（基于焦点变化）
  const shouldTriggerOperation = useCallback((options: {
    minBlurDuration?: number // 最小失去焦点时长（毫秒）
    maxBlurDuration?: number // 最大失去焦点时长（毫秒）
    requireFocus?: boolean // 是否必须获得焦点
  } = {}) => {
    const {
      minBlurDuration = 0,
      maxBlurDuration = 30 * 60 * 1000, // 30分钟
      requireFocus = false
    } = options

    // 如果要求必须获得焦点但当前没有焦点
    if (requireFocus && !isFocused) return false

    // 如果刚刚失去焦点，等待一段时间
    const blurDuration = getBlurDuration()
    if (blurDuration < minBlurDuration) return false

    // 如果失去焦点时间过长，可能用户已经离开
    if (blurDuration > maxBlurDuration) return false

    return true
  }, [isFocused, getBlurDuration])

  return {
    isFocused,
    lastBlurTime,
    blurDuration: getBlurDuration(),
    focusCount,
    shouldTriggerOperation,
  }
}

/**
 * 页面焦点检测Hook（简化版）
 * 只返回焦点状态
 */
export function useSimpleFocus() {
  const [isFocused, setIsFocused] = useState(true)

  useEffect(() => {
    const handleFocus = () => setIsFocused(true)
    const handleBlur = () => setIsFocused(false)

    window.addEventListener('focus', handleFocus)
    window.addEventListener('blur', handleBlur)

    return () => {
      window.removeEventListener('focus', handleFocus)
      window.removeEventListener('blur', handleBlur)
    }
  }, [])

  return isFocused
}

/**
 * 标签页焦点检测Hook
 * 检测当前标签页是否为活动标签页
 */
export function useTabFocus() {
  const [isTabActive, setIsTabActive] = useState(true)
  const [tabInactiveTime, setTabInactiveTime] = useState<number | null>(null)

  const handleVisibilityChange = useCallback(() => {
    const isVisible = document.visibilityState === 'visible'
    setIsTabActive(isVisible)

    if (!isVisible) {
      setTabInactiveTime(Date.now())
    } else {
      setTabInactiveTime(null)
    }
  }, [])

  useEffect(() => {
    // 初始化状态
    setIsTabActive(document.visibilityState === 'visible')

    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange)
  }, [handleVisibilityChange])

  const getTabInactiveDuration = useCallback(() => {
    if (!tabInactiveTime) return 0
    return Date.now() - tabInactiveTime
  }, [tabInactiveTime])

  return {
    isTabActive,
    tabInactiveTime,
    tabInactiveDuration: getTabInactiveDuration(),
  }
}

/**
 * 综合焦点检测Hook
 * 综合窗口焦点和标签页活动状态
 */
export function useComprehensiveFocus() {
  const windowFocus = useFocusDetection()
  const tabFocus = useTabFocus()

  // 页面完全活跃：窗口有焦点且标签页可见
  const isFullyActive = windowFocus.isFocused && tabFocus.isTabActive

  // 页面部分活跃：窗口有焦点或标签页可见
  const isPartiallyActive = windowFocus.isFocused || tabFocus.isTabActive

  // 计算总的非活跃时长
  const getTotalInactiveDuration = useCallback(() => {
    // 这里可以根据具体需求计算更复杂的逻辑
    return Math.max(windowFocus.blurDuration, tabFocus.tabInactiveDuration)
  }, [windowFocus.blurDuration, tabFocus.tabInactiveDuration])

  // 判断是否应该执行某些操作
  const shouldExecute = useCallback((options: {
    requireFullActivity?: boolean
    maxInactiveDuration?: number
  } = {}) => {
    const {
      requireFullActivity = false,
      maxInactiveDuration = 10 * 60 * 1000 // 10分钟
    } = options

    if (requireFullActivity && !isFullyActive) return false

    const totalInactive = getTotalInactiveDuration()
    if (totalInactive > maxInactiveDuration) return false

    return true
  }, [isFullyActive, getTotalInactiveDuration])

  return {
    // 窗口焦点相关
    windowFocused: windowFocus.isFocused,
    windowBlurDuration: windowFocus.blurDuration,
    focusCount: windowFocus.focusCount,

    // 标签页活动相关
    tabActive: tabFocus.isTabActive,
    tabInactiveDuration: tabFocus.tabInactiveDuration,

    // 综合状态
    isFullyActive,
    isPartiallyActive,
    totalInactiveDuration: getTotalInactiveDuration(),
    shouldExecute,
  }
}