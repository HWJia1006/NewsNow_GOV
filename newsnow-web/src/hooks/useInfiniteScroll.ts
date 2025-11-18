import { useState, useEffect, useCallback, useRef } from 'react'

interface UseInfiniteScrollOptions {
  onLoadMore: () => Promise<void>
  hasMore: boolean
  threshold?: number
  disabled?: boolean
}

export function useInfiniteScroll({
  onLoadMore,
  hasMore,
  threshold = 100,
  disabled = false
}: UseInfiniteScrollOptions) {
  const [isLoading, setIsLoading] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  const handleScroll = useCallback(async () => {
    if (disabled || isLoading || !hasMore) return

    const container = containerRef.current
    if (!container) return

    const { scrollTop, scrollHeight, clientHeight } = container
    const distanceFromBottom = scrollHeight - (scrollTop + clientHeight)

    if (distanceFromBottom <= threshold) {
      setIsLoading(true)
      try {
        await onLoadMore()
      } finally {
        setIsLoading(false)
      }
    }
  }, [disabled, isLoading, hasMore, onLoadMore, threshold])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    container.addEventListener('scroll', handleScroll, { passive: true })
    return () => container.removeEventListener('scroll', handleScroll)
  }, [handleScroll])

  return {
    containerRef,
    isLoading
  }
}