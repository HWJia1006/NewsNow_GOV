import { useState, useEffect, useCallback } from 'react'

/**
 * 页面可见性检测Hook
 * 用于检测页面是否可见，可用于暂停/恢复某些操作
 */
export function useVisibility() {
  const [visible, setVisible] = useState(true)
  const [hiddenTime, setHiddenTime] = useState<number | null>(null)

  // 检查页面可见性
  const checkVisibility = useCallback(() => {
    const isVisible = document.visibilityState === 'visible'
    setVisible(isVisible)

    if (!isVisible) {
      setHiddenTime(Date.now())
    } else {
      setHiddenTime(null)
    }

    return isVisible
  }, [])

  // 处理可见性变化
  const handleVisibilityChange = useCallback(() => {
    checkVisibility()
  }, [checkVisibility])

  // 处理窗口焦点变化
  const handleFocus = useCallback(() => {
    setVisible(true)
    setHiddenTime(null)
  }, [])

  const handleBlur = useCallback(() => {
    setVisible(false)
    setHiddenTime(Date.now())
  }, [])

  useEffect(() => {
    // 初始化可见性状态
    checkVisibility()

    // 添加事件监听器
    document.addEventListener('visibilitychange', handleVisibilityChange)
    window.addEventListener('focus', handleFocus)
    window.addEventListener('blur', handleBlur)

    // 清理函数
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      window.removeEventListener('focus', handleFocus)
      window.removeEventListener('blur', handleBlur)
    }
  }, [checkVisibility, handleVisibilityChange, handleFocus, handleBlur])

  // 计算页面隐藏时长
  const getHiddenDuration = useCallback(() => {
    if (!hiddenTime) return 0
    return Date.now() - hiddenTime
  }, [hiddenTime])

  return {
    visible,
    hiddenTime,
    hiddenDuration: getHiddenDuration(),
    isPageHidden: document.visibilityState === 'hidden',
    isWindowFocused: document.hasFocus(),
  }
}

/**
 * 页面可见性检测Hook (简化版)
 * 只返回简单的可见性状态
 */
export function useSimpleVisibility() {
  const [visible, setVisible] = useState(true)

  useEffect(() => {
    const handleVisibilityChange = () => {
      setVisible(document.visibilityState === 'visible')
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange)
  }, [])

  return visible
}

/**
 * 页面活跃状态检测Hook
 * 综合页面可见性和窗口焦点状态
 */
export function usePageActive() {
  const visibility = useVisibility()

  return {
    active: visibility.visible && visibility.isWindowFocused,
    visible: visibility.visible,
    focused: visibility.isWindowFocused,
    hiddenDuration: visibility.hiddenDuration,
  }
}

/**
 * 节能模式Hook
 * 页面不活跃时暂停某些操作，返回是否应该执行某些操作的建议
 */
export function usePowerSaving(options: {
  disableOnHidden?: boolean
  disableOnBlur?: boolean
  maxHiddenDuration?: number // 最大隐藏时长（毫秒）
} = {}) {
  const {
    disableOnHidden = true,
    disableOnBlur = false,
    maxHiddenDuration = 5 * 60 * 1000 // 5分钟
  } = options

  const pageActive = usePageActive()

  const shouldExecute = useCallback(() => {
    // 页面活跃时允许执行
    if (pageActive.active) return true

    // 页面不可见时检查配置
    if (disableOnHidden && !pageActive.visible) return false

    // 窗口失去焦点时检查配置
    if (disableOnBlur && !pageActive.focused) return false

    // 页面隐藏时间过长时建议暂停
    if (pageActive.hiddenDuration > maxHiddenDuration) return false

    return true
  }, [pageActive, disableOnHidden, disableOnBlur, maxHiddenDuration])

  return {
    ...pageActive,
    shouldExecute,
    isPowerSaving: !shouldExecute(),
  }
}