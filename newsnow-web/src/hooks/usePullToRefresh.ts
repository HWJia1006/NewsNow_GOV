import { useState, useRef, useCallback } from 'react'

interface UsePullToRefreshOptions {
  onRefresh: () => Promise<void>
  threshold?: number
  disabled?: boolean
}

interface PullToRefreshState {
  isPulling: boolean
  pullDistance: number
  shouldRefresh: boolean
}

export function usePullToRefresh({
  onRefresh,
  threshold = 80,
  disabled = false
}: UsePullToRefreshOptions) {
  const [state, setState] = useState<PullToRefreshState>({
    isPulling: false,
    pullDistance: 0,
    shouldRefresh: false
  })

  const startY = useRef<number>(0)
  const currentY = useRef<number>(0)

  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    if (disabled) return

    const touch = e.touches[0]
    startY.current = touch.clientY
    currentY.current = touch.clientY

    setState(prev => ({
      ...prev,
      isPulling: true,
      pullDistance: 0,
      shouldRefresh: false
    }))
  }, [disabled])

  const handleTouchMove = useCallback((e: React.TouchEvent) => {
    if (disabled || !state.isPulling) return

    const touch = e.touches[0]
    currentY.current = touch.clientY

    const deltaY = currentY.current - startY.current
    const pullDistance = Math.max(0, Math.min(deltaY * 0.5, threshold * 1.5))

    setState(prev => ({
      ...prev,
      pullDistance,
      shouldRefresh: pullDistance >= threshold
    }))

    // 防止页面滚动
    if (pullDistance > 0) {
      e.preventDefault()
    }
  }, [disabled, state.isPulling, threshold])

  const handleTouchEnd = useCallback(async () => {
    if (disabled || !state.isPulling) return

    const { shouldRefresh } = state

    setState({
      isPulling: false,
      pullDistance: 0,
      shouldRefresh: false
    })

    if (shouldRefresh) {
      await onRefresh()
    }
  }, [disabled, state.isPulling, state.shouldRefresh, onRefresh])

  return {
    state,
    handlers: {
      onTouchStart: handleTouchStart,
      onTouchMove: handleTouchMove,
      onTouchEnd: handleTouchEnd
    }
  }
}