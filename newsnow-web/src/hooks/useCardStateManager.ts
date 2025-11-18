import { useState, useCallback, useRef, useEffect } from 'react'
import { useVisibility } from './useVisibility'
import { useFocusDetection } from './useFocusDetection'

/**
 * 卡片状态类型
 */
export type CardStateType = 'idle' | 'loading' | 'success' | 'error' | 'disabled' | 'refreshing'

/**
 * 单个卡片状态
 */
export interface CardState {
  id: string
  state: CardStateType
  lastUpdated: number
  errorMessage?: string
  retryCount: number
  isRefreshing: boolean
  refreshProgress: number
  data?: any
  metadata?: Record<string, any>
}

/**
 * 卡片管理配置
 */
export interface CardManagerConfig {
  /** 是否启用全局刷新控制 */
  enableGlobalRefresh?: boolean
  /** 同时刷新的最大卡片数 */
  maxConcurrentRefresh?: number
  /** 自动刷新间隔（毫秒） */
  autoRefreshInterval?: number
  /** 错误重试延迟（毫秒） */
  errorRetryDelay?: number
  /** 最大重试次数 */
  maxRetries?: number
  /** 是否启用批量操作 */
  enableBatchOperations?: boolean
  /** 是否启用状态持久化 */
  enablePersistence?: boolean
}

/**
 * 批量操作结果
 */
export interface BatchOperationResult {
  success: string[]
  failed: string[]
  total: number
}

/**
 * 卡片状态管理Hook
 * 提供多卡片的统一状态管理
 */
export function useCardStateManager(config: CardManagerConfig = {}) {
  const {
    enableGlobalRefresh = true,
    maxConcurrentRefresh = 3,
    autoRefreshInterval = 5 * 60 * 1000, // 5分钟
    errorRetryDelay = 5 * 1000, // 5秒
    maxRetries = 3,
    enableBatchOperations = true,
    enablePersistence = true
  } = config

  // 页面可见性和焦点状态
  const visibility = useVisibility()
  const focus = useFocusDetection()

  // 卡片状态映射
  const [cardStates, setCardStates] = useState<Map<string, CardState>>(new Map())

  // 当前正在刷新的卡片集合
  const refreshingCardsRef = useRef<Set<string>>(new Set())

  // 批量操作队列
  const batchQueueRef = useRef<Array<{
    type: 'refresh' | 'enable' | 'disable'
    cardIds: string[]
    resolve: (result: BatchOperationResult) => void
    reject: (error: Error) => void
  }>>([])

  // 获取卡片状态
  const getCardState = useCallback((cardId: string): CardState | undefined => {
    return cardStates.get(cardId)
  }, [cardStates])

  // 获取所有卡片状态
  const getAllCardStates = useCallback((): CardState[] => {
    return Array.from(cardStates.values())
  }, [cardStates])

  // 按状态过滤卡片
  const getCardsByState = useCallback((state: CardStateType): CardState[] => {
    return Array.from(cardStates.values()).filter(card => card.state === state)
  }, [cardStates])

  // 更新卡片状态
  const updateCardState = useCallback((
    cardId: string,
    updates: Partial<CardState>
  ) => {
    setCardStates(prev => {
      const newStates = new Map(prev)
      const currentState = newStates.get(cardId)

      if (currentState) {
        newStates.set(cardId, {
          ...currentState,
          ...updates,
          lastUpdated: Date.now()
        })
      } else {
        newStates.set(cardId, {
          id: cardId,
          state: 'idle',
          lastUpdated: Date.now(),
          retryCount: 0,
          isRefreshing: false,
          refreshProgress: 0,
          ...updates
        })
      }

      // 持久化状态
      if (enablePersistence) {
        try {
          const stateArray = Array.from(newStates.values())
          localStorage.setItem('card_states', JSON.stringify(stateArray))
        } catch (error) {
          console.warn('Failed to persist card states:', error)
        }
      }

      return newStates
    })
  }, [enablePersistence])

  // 设置卡片为刷新中
  const setCardRefreshing = useCallback((cardId: string, isRefreshing: boolean) => {
    if (isRefreshing) {
      refreshingCardsRef.current.add(cardId)
    } else {
      refreshingCardsRef.current.delete(cardId)
    }

    updateCardState(cardId, {
      isRefreshing,
      refreshProgress: isRefreshing ? 0 : 100,
      state: isRefreshing ? 'refreshing' : 'idle'
    })
  }, [updateCardState])

  // 更新刷新进度
  const updateRefreshProgress = useCallback((cardId: string, progress: number) => {
    updateCardState(cardId, {
      refreshProgress: Math.max(0, Math.min(100, progress))
    })
  }, [updateCardState])

  // 处理卡片成功
  const handleCardSuccess = useCallback((
    cardId: string,
    data?: any,
    metadata?: Record<string, any>
  ) => {
    setCardRefreshing(cardId, false)
    updateCardState(cardId, {
      state: 'success',
      data,
      metadata,
      retryCount: 0,
      errorMessage: undefined
    })
  }, [setCardRefreshing, updateCardState])

  // 处理卡片错误
  const handleCardError = useCallback((
    cardId: string,
    error: Error | string
  ) => {
    const errorMessage = typeof error === 'string' ? error : error.message
    const currentState = getCardState(cardId)
    const currentRetryCount = currentState?.retryCount || 0

    setCardRefreshing(cardId, false)

    updateCardState(cardId, {
      state: 'error',
      errorMessage,
      retryCount: currentRetryCount + 1
    })

    // 自动重试逻辑
    if (currentRetryCount < maxRetries) {
      setTimeout(() => {
        refreshCard(cardId)
      }, errorRetryDelay)
    }
  }, [getCardState, setCardRefreshing, updateCardState, maxRetries, errorRetryDelay])

  // 启用/禁用卡片
  const setCardEnabled = useCallback((cardId: string, enabled: boolean) => {
    updateCardState(cardId, {
      state: enabled ? 'idle' : 'disabled'
    })
  }, [updateCardState])

  // 单个卡片刷新
  const refreshCard = useCallback(async (cardId: string, refreshFn?: () => Promise<any>) => {
    const currentState = getCardState(cardId)

    // 检查是否可以刷新
    if (!currentState || currentState.state === 'disabled' || currentState.isRefreshing) {
      return
    }

    // 检查并发刷新限制
    if (refreshingCardsRef.current.size >= maxConcurrentRefresh) {
      console.log(`Card ${cardId} refresh queued due to concurrent limit`)
      return
    }

    // 检查页面状态
    if (!visibility.visible || !focus.isFocused) {
      console.log(`Card ${cardId} refresh skipped due to page state`)
      return
    }

    setCardRefreshing(cardId, true)

    try {
      if (refreshFn) {
        const result = await refreshFn()
        handleCardSuccess(cardId, result)
      } else {
        handleCardSuccess(cardId)
      }
    } catch (error) {
      handleCardError(cardId, error as Error)
    }
  }, [
    getCardState,
    visibility.visible,
    focus.isFocused,
    maxConcurrentRefresh,
    setCardRefreshing,
    handleCardSuccess,
    handleCardError
  ])

  // 批量刷新卡片
  const refreshCards = useCallback(async (
    cardIds: string[],
    refreshFns?: Map<string, () => Promise<any>>
  ): Promise<BatchOperationResult> => {
    if (!enableBatchOperations) {
      throw new Error('Batch operations are disabled')
    }

    const result: BatchOperationResult = {
      success: [],
      failed: [],
      total: cardIds.length
    }

    // 分批处理，避免同时刷新过多卡片
    const batchSize = Math.min(maxConcurrentRefresh, cardIds.length)

    for (let i = 0; i < cardIds.length; i += batchSize) {
      const batch = cardIds.slice(i, i + batchSize)

      const promises = batch.map(async (cardId) => {
        try {
          const refreshFn = refreshFns?.get(cardId)
          await refreshCard(cardId, refreshFn)
          result.success.push(cardId)
        } catch (error) {
          result.failed.push(cardId)
          console.error(`Failed to refresh card ${cardId}:`, error)
        }
      })

      await Promise.all(promises)
    }

    return result
  }, [
    enableBatchOperations,
    maxConcurrentRefresh,
    refreshCard
  ])

  // 批量启用/禁用卡片
  const setCardsEnabled = useCallback((
    cardIds: string[],
    enabled: boolean
  ) => {
    cardIds.forEach(cardId => {
      setCardEnabled(cardId, enabled)
    })
  }, [setCardEnabled])

  // 删除卡片状态
  const removeCard = useCallback((cardId: string) => {
    setCardStates(prev => {
      const newStates = new Map(prev)
      newStates.delete(cardId)
      refreshingCardsRef.current.delete(cardId)
      return newStates
    })
  }, [])

  // 清空所有卡片状态
  const clearAllCards = useCallback(() => {
    setCardStates(new Map())
    refreshingCardsRef.current.clear()
    if (enablePersistence) {
      localStorage.removeItem('card_states')
    }
  }, [enablePersistence])

  // 重置错误状态
  const resetCardErrors = useCallback((cardIds?: string[]) => {
    const idsToReset = cardIds || Array.from(cardStates.keys())
    idsToReset.forEach(cardId => {
      const currentState = cardStates.get(cardId)
      if (currentState && currentState.state === 'error') {
        updateCardState(cardId, {
          state: 'idle',
          errorMessage: undefined,
          retryCount: 0
        })
      }
    })
  }, [cardStates, updateCardState])

  // 自动刷新效果
  useEffect(() => {
    if (!enableGlobalRefresh || !visibility.visible || !focus.isFocused) {
      return
    }

    const interval = setInterval(() => {
      const idleCards = getCardsByState('idle')
      const cardsToRefresh = idleCards.slice(0, maxConcurrentRefresh)

      if (cardsToRefresh.length > 0) {
        refreshCards(cardsToRefresh.map(card => card.id))
      }
    }, autoRefreshInterval)

    return () => clearInterval(interval)
  }, [
    enableGlobalRefresh,
    visibility.visible,
    focus.isFocused,
    getCardsByState,
    maxConcurrentRefresh,
    refreshCards,
    autoRefreshInterval
  ])

  // 页面可见性变化时的处理
  useEffect(() => {
    if (visibility.visible) {
      // 页面变为可见时，检查是否需要刷新卡片
      const errorCards = getCardsByState('error')
      if (errorCards.length > 0) {
        // 重置错误状态并准备重试
        resetCardErrors(errorCards.map(card => card.id))
      }
    }
  }, [visibility.visible, getCardsByState, resetCardErrors])

  // 初始化时从localStorage恢复状态
  useEffect(() => {
    if (enablePersistence) {
      try {
        const savedStates = localStorage.getItem('card_states')
        if (savedStates) {
          const states: CardState[] = JSON.parse(savedStates)
          const stateMap = new Map<string, CardState>()

          states.forEach(state => {
            stateMap.set(state.id, state)
          })

          setCardStates(stateMap)
        }
      } catch (error) {
        console.warn('Failed to load card states from localStorage:', error)
      }
    }
  }, [enablePersistence])

  // 统计信息
  const getStatistics = useCallback(() => {
    const allStates = getAllCardStates()

    return {
      total: allStates.length,
      idle: allStates.filter(s => s.state === 'idle').length,
      loading: allStates.filter(s => s.state === 'loading').length,
      refreshing: allStates.filter(s => s.isRefreshing).length,
      success: allStates.filter(s => s.state === 'success').length,
      error: allStates.filter(s => s.state === 'error').length,
      disabled: allStates.filter(s => s.state === 'disabled').length,
      refreshingNow: refreshingCardsRef.current.size,
      averageRetryCount: allStates.length > 0
        ? allStates.reduce((sum, card) => sum + card.retryCount, 0) / allStates.length
        : 0
    }
  }, [getAllCardStates])

  return {
    // 状态获取
    getCardState,
    getAllCardStates,
    getCardsByState,
    getStatistics,

    // 状态管理
    updateCardState,
    setCardRefreshing,
    updateRefreshProgress,
    setCardEnabled,
    removeCard,
    clearAllCards,
    resetCardErrors,

    // 刷新操作
    refreshCard,
    refreshCards,

    // 批量操作
    setCardsEnabled,

    // 状态检查
    isCardRefreshing: (cardId: string) => refreshingCardsRef.current.has(cardId),
    canRefreshCard: (cardId: string) => {
      const state = getCardState(cardId)
      return !!state &&
             state.state !== 'disabled' &&
             !state.isRefreshing &&
             refreshingCardsRef.current.size < maxConcurrentRefresh
    },

    // 原始状态
    cardStates,
    visibility,
    focus,
    config
  }
}