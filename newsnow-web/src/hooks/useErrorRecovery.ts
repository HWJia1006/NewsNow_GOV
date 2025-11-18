/**
 * React Hook for Error Recovery
 * 提供React组件中使用的错误恢复功能
 */

import { useState, useCallback, useEffect, useRef } from 'react'
import { errorRecoveryManager, createErrorRecovery, withRetry, ErrorRecoveryOptions, RecoveryContext } from '../utils/errorRecovery'
import { useErrorHandler } from './useErrorHandler'

export interface UseErrorRecoveryOptions extends ErrorRecoveryOptions {
  // 组件特定的恢复选项
  componentName?: string
  enableAutoRecovery?: boolean
  recoveryStrategies?: string[] // 启用的恢复策略ID列表
}

export interface RecoveryState {
  isRecovering: boolean
  recoveryAttempts: number
  lastError: Error | null
  recoveryStrategy: string | null
  recoveryStartTime: number | null
}

/**
 * 错误恢复Hook
 */
export function useErrorRecovery(options: UseErrorRecoveryOptions = {}) {
  const {
    componentName,
    enableAutoRecovery = true,
    recoveryStrategies = [],
    maxRetries = 3,
    retryDelay = 1000,
    exponentialBackoff = true,
    onRetry,
    onRecoverySuccess,
    onRecoveryFailed
  } = options

  const { reportError } = useErrorHandler()
  const [recoveryState, setRecoveryState] = useState<RecoveryState>({
    isRecovering: false,
    recoveryAttempts: 0,
    lastError: null,
    recoveryStrategy: null,
    recoveryStartTime: null
  })

  const recoveryInstanceRef = useRef(createErrorRecovery({
    maxRetries,
    retryDelay,
    exponentialBackoff,
    onRetry: (error, attempt) => {
      setRecoveryState(prev => ({
        ...prev,
        recoveryAttempts: attempt,
        lastError: error
      }))
      onRetry?.(error, attempt)
    },
    onRecoverySuccess: (error, attempts) => {
      setRecoveryState({
        isRecovering: false,
        recoveryAttempts: attempts,
        lastError: error,
        recoveryStrategy: 'success',
        recoveryStartTime: null
      })
      onRecoverySuccess?.(error, attempts)
    },
    onRecoveryFailed: (error, attempts) => {
      setRecoveryState({
        isRecovering: false,
        recoveryAttempts: attempts,
        lastError: error,
        recoveryStrategy: 'failed',
        recoveryStartTime: null
      })
      onRecoveryFailed?.(error, attempts)
    }
  }))

  /**
   * 尝试恢复错误
   */
  const attemptRecovery = useCallback(async (error: Error, context?: Partial<RecoveryContext>) => {
    if (!enableAutoRecovery) {
      return false
    }

    const fullContext: RecoveryContext = {
      componentName: componentName || 'UnknownComponent',
      ...context
    }

    setRecoveryState({
      isRecovering: true,
      recoveryAttempts: 0,
      lastError: error,
      recoveryStrategy: null,
      recoveryStartTime: Date.now()
    })

    try {
      const success = await recoveryInstanceRef.current.attemptRecovery(error, fullContext)
      return success
    } catch (recoveryError) {
      console.warn('Error recovery failed:', recoveryError)
      setRecoveryState(prev => ({
        ...prev,
        isRecovering: false,
        recoveryStrategy: 'failed'
      }))
      return false
    }
  }, [enableAutoRecovery, componentName])

  /**
   * 手动触发恢复
   */
  const manualRecovery = useCallback(async () => {
    if (!recoveryState.lastError) {
      return false
    }

    return await attemptRecovery(recoveryState.lastError, {
      operation: 'manual_recovery',
      retryCount: recoveryState.recoveryAttempts
    })
  }, [recoveryState.lastError, recoveryState.recoveryAttempts, attemptRecovery])

  /**
   * 重置恢复状态
   */
  const resetRecovery = useCallback(() => {
    setRecoveryState({
      isRecovering: false,
      recoveryAttempts: 0,
      lastError: null,
      recoveryStrategy: null,
      recoveryStartTime: null
    })
  }, [])

  /**
   * 包装异步函数以添加自动重试功能
   */
  const wrapAsync = useCallback(<T extends any[], R>(
    asyncFn: (...args: T) => Promise<R>,
    context?: Partial<RecoveryContext>
  ) => {
    return withRetry(asyncFn, {
      ...options,
      context: {
        componentName: componentName || 'UnknownComponent',
        ...context
      },
      onRetry: (error, attempt) => {
        setRecoveryState(prev => ({
          ...prev,
          isRecovering: true,
          recoveryAttempts: attempt,
          lastError: error,
          recoveryStartTime: Date.now()
        }))
        onRetry?.(error, attempt)
      },
      onRecoverySuccess: (error, attempts) => {
        setRecoveryState({
          isRecovering: false,
          recoveryAttempts: attempts,
          lastError: error,
          recoveryStrategy: 'success',
          recoveryStartTime: null
        })
        onRecoverySuccess?.(error, attempts)
      },
      onRecoveryFailed: (error, attempts) => {
        setRecoveryState({
          isRecovering: false,
          recoveryAttempts: attempts,
          lastError: error,
          recoveryStrategy: 'failed',
          recoveryStartTime: null
        })
        onRecoveryFailed?.(error, attempts)
      }
    })
  }, [options, componentName, onRetry, onRecoverySuccess, onRecoveryFailed])

  /**
   * 包装事件处理器
   */
  const wrapEventHandler = useCallback((
    handler: (...args: any[]) => any,
    context?: Partial<RecoveryContext>
  ) => {
    return async (...args: any[]) => {
      try {
        return await handler(...args)
      } catch (error) {
        const errorObj = error instanceof Error ? error : new Error(String(error))

        // 报告错误
        reportError(errorObj, 'medium')

        // 尝试恢复
        await attemptRecovery(errorObj, {
          operation: context?.operation || 'event_handler',
          ...context
        })

        throw error
      }
    }
  }, [reportError, attemptRecovery])

  /**
   * 清除恢复历史
   */
  const clearRecoveryHistory = useCallback(() => {
    recoveryInstanceRef.current.clearHistory()
    resetRecovery()
  }, [resetRecovery])

  // 组件卸载时清理
  useEffect(() => {
    return () => {
      // 清理组件特定的恢复状态
    }
  }, [])

  return {
    // 状态
    recoveryState,
    isRecovering: recoveryState.isRecovering,
    recoveryAttempts: recoveryState.recoveryAttempts,
    lastError: recoveryState.lastError,

    // 方法
    attemptRecovery,
    manualRecovery,
    resetRecovery,
    clearRecoveryHistory,

    // 包装器
    wrapAsync,
    wrapEventHandler,

    // 统计信息
    getRecoveryStats: recoveryInstanceRef.current.getStats
  }
}

/**
 * 网络错误恢复Hook
 */
export function useNetworkErrorRecovery(options: UseErrorRecoveryOptions = {}) {
  const { attemptRecovery, isRecovering, recoveryAttempts } = useErrorRecovery({
    ...options,
    componentName: 'NetworkComponent'
  })

  const retryNetworkRequest = useCallback(async (requestFn: () => Promise<any>) => {
    try {
      return await requestFn()
    } catch (error) {
      const errorObj = error instanceof Error ? error : new Error(String(error))

      // 尝试网络错误恢复
      const recovered = await attemptRecovery(errorObj, {
        operation: 'network_request',
        networkError: true
      })

      if (recovered) {
        // 恢复成功，重试请求
        return await requestFn()
      } else {
        // 恢复失败，重新抛出错误
        throw errorObj
      }
    }
  }, [attemptRecovery])

  return {
    retryNetworkRequest,
    isRecovering,
    recoveryAttempts
  }
}

/**
 * 数据加载错误恢复Hook
 */
export function useDataLoadRecovery<T>(options: UseErrorRecoveryOptions = {}) {
  const [data, setData] = useState<T | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [loadError, setLoadError] = useState<Error | null>(null)

  const { attemptRecovery, isRecovering, resetRecovery } = useErrorRecovery({
    ...options,
    componentName: 'DataLoadComponent'
  })

  const loadData = useCallback(async (loadFn: () => Promise<T>) => {
    setIsLoading(true)
    setLoadError(null)

    try {
      const result = await loadFn()
      setData(result)
      setIsLoading(false)
      return result
    } catch (error) {
      const errorObj = error instanceof Error ? error : new Error(String(error))
      setLoadError(errorObj)
      setIsLoading(false)

      // 尝试恢复
      const recovered = await attemptRecovery(errorObj, {
        operation: 'data_load',
        dataType: typeof data
      })

      if (recovered) {
        // 恢复成功，重试加载
        return await loadData(loadFn)
      }

      throw errorObj
    }
  }, [attemptRecovery, data])

  const retryLoad = useCallback(async () => {
    if (!loadError) return

    const recovered = await attemptRecovery(loadError, {
      operation: 'manual_data_load_retry'
    })

    if (recovered && loadError) {
      // 这里需要重新执行之前的加载函数
      // 在实际使用中，应该保存原始的loadFn
      resetRecovery()
    }
  }, [loadError, attemptRecovery, resetRecovery])

  return {
    data,
    isLoading,
    loadError,
    isRecovering,
    loadData,
    retryLoad,
    clearError: () => setLoadError(null),
    resetData: () => {
      setData(null)
      setLoadError(null)
      resetRecovery()
    }
  }
}

/**
 * 表单提交错误恢复Hook
 */
export function useFormSubmitRecovery<T = any>(options: UseErrorRecoveryOptions = {}) {
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<Error | null>(null)
  const [submitData, setSubmitData] = useState<T | null>(null)

  const { attemptRecovery, isRecovering } = useErrorRecovery({
    ...options,
    componentName: 'FormSubmitComponent'
  })

  const submitForm = useCallback(async (submitFn: (data: T) => Promise<any>, data: T) => {
    setIsSubmitting(true)
    setSubmitError(null)
    setSubmitData(data)

    try {
      const result = await submitFn(data)
      setIsSubmitting(false)
      return result
    } catch (error) {
      const errorObj = error instanceof Error ? error : new Error(String(error))
      setSubmitError(errorObj)
      setIsSubmitting(false)

      // 尝试恢复
      const recovered = await attemptRecovery(errorObj, {
        operation: 'form_submit',
        formData: data
      })

      if (recovered) {
        // 恢复成功，重试提交
        return await submitForm(submitFn, data)
      }

      throw errorObj
    }
  }, [attemptRecovery])

  const retrySubmit = useCallback(async () => {
    if (!submitError || !submitData) return

    // 这里需要重新执行之前的提交函数
    // 在实际使用中，应该保存原始的submitFn
    console.warn('Form submit retry requires the original submit function')
  }, [submitError, submitData])

  return {
    isSubmitting: isSubmitting || isRecovering,
    submitError,
    submitData,
    submitForm,
    retrySubmit,
    clearError: () => setSubmitError(null)
  }
}

/**
 * 错误恢复状态组件Hook
 */
export function useRecoveryUI() {
  const [showRecoveryModal, setShowRecoveryModal] = useState(false)
  const [recoveryMessage, setRecoveryMessage] = useState('')

  const showRecovery = useCallback((message: string) => {
    setRecoveryMessage(message)
    setShowRecoveryModal(true)
  }, [])

  const hideRecovery = useCallback(() => {
    setShowRecoveryModal(false)
    setRecoveryMessage('')
  }, [])

  return {
    showRecovery,
    hideRecovery,
    showRecoveryModal,
    recoveryMessage
  }
}

export default useErrorRecovery