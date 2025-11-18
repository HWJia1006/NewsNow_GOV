/**
 * React Hook for Global Error Handling
 * 提供React组件中使用的全局错误处理功能
 */

import React, { useCallback, useContext, useEffect, useRef } from 'react'
import { GlobalErrorHandler, ErrorReport, createGlobalErrorHandler, ErrorHandlerContext } from '../utils/errorHandler'

// 创建错误处理上下文
const ErrorHandlerContext = React.createContext<GlobalErrorHandler | null>(null)

export interface UseErrorHandlerOptions {
  // 是否启用错误边界集成
  enableErrorBoundary?: boolean
  // 自定义错误处理回调
  onError?: (error: ErrorReport) => void
  // 错误严重程度过滤
  minSeverity?: 'low' | 'medium' | 'high' | 'critical'
  // 是否启用组件卸载时的清理
  enableCleanup?: boolean
  // 组件特定的上下文信息
  context?: Record<string, any>
}

/**
 * 全局错误处理Hook
 */
export function useErrorHandler(options: UseErrorHandlerOptions = {}) {
  const {
    enableErrorBoundary = false,
    onError,
    minSeverity = 'low',
    enableCleanup = true,
    context: componentContext = {}
  } = options

  const contextErrorHandler = useContext(ErrorHandlerContext)
  const errorHandler = contextErrorHandler || globalErrorHandler
  const componentErrorsRef = useRef<ErrorReport[]>([])

  /**
   * 手动报告错误
   */
  const reportError = useCallback((error: Error | string, severity?: ErrorReport['severity']) => {
    const finalSeverity = severity || 'medium'

    // 如果设置了最小严重程度过滤
    if (getSeverityLevel(finalSeverity) < getSeverityLevel(minSeverity)) {
      return
    }

    const errorContext = {
      componentName: getComponentName(),
      ...componentContext
    }

    errorHandler.reportError(error, errorContext, finalSeverity)
  }, [errorHandler, minSeverity, componentContext])

  /**
   * 报告网络错误
   */
  const reportNetworkError = useCallback((url: string, status?: number, error?: Error) => {
    const message = status
      ? `Network error: ${url} (${status})`
      : `Network error: ${url}`

    const errorContext = {
      componentName: getComponentName(),
      url,
      status,
      networkError: true,
      ...componentContext
    }

    const severity = status && status >= 500 ? 'high' : 'medium'
    errorHandler.reportError(new Error(message), errorContext, severity)
  }, [errorHandler, componentContext])

  /**
   * 报告用户操作错误
   */
  const reportUserError = useCallback((action: string, error?: Error | string) => {
    const message = error instanceof Error ? error.message : String(error || `User action failed: ${action}`)

    const errorContext = {
      componentName: getComponentName(),
      userAction: action,
      userAgent: navigator.userAgent,
      ...componentContext
    }

    errorHandler.reportError(new Error(message), errorContext, 'medium')
  }, [errorHandler, componentContext])

  /**
   * 报告性能问题
   */
  const reportPerformanceIssue = useCallback((metric: string, value: number, threshold: number) => {
    if (value <= threshold) return

    const message = `Performance issue: ${metric} (${value}ms) exceeds threshold (${threshold}ms)`

    const errorContext = {
      componentName: getComponentName(),
      metric,
      value,
      threshold,
      performanceIssue: true,
      ...componentContext
    }

    errorHandler.reportError(new Error(message), errorContext, 'low')
  }, [errorHandler, componentContext])

  /**
   * 报告组件渲染错误
   */
  const reportRenderError = useCallback((error: Error, errorInfo?: any) => {
    const errorContext = {
      componentName: getComponentName(),
      renderError: true,
      errorInfo: errorInfo?.componentStack,
      ...componentContext
    }

    errorHandler.reportError(error, errorContext, 'high')
  }, [errorHandler, componentContext])

  /**
   * 获取组件最近的错误
   */
  const getRecentErrors = useCallback((count = 10) => {
    const allErrors = errorHandler.getStoredErrors()
    const componentErrors = allErrors.filter(error =>
      error.context?.componentName === getComponentName()
    )

    return componentErrors.slice(-count)
  }, [errorHandler])

  /**
   * 清除组件错误
   */
  const clearComponentErrors = useCallback(() => {
    const allErrors = errorHandler.getStoredErrors()
    const filteredErrors = allErrors.filter(error =>
      error.context?.componentName !== getComponentName()
    )

    // 重新存储过滤后的错误
    localStorage.setItem('global-error-logs', JSON.stringify(filteredErrors))
    componentErrorsRef.current = []
  }, [errorHandler])

  /**
   * 获取错误统计
   */
  const getErrorStats = useCallback(() => {
    const allStats = errorHandler.getErrorStats()
    const componentName = getComponentName()

    const componentErrors = errorHandler.getStoredErrors().filter(error =>
      error.context?.componentName === componentName
    )

    return {
      ...allStats,
      component: {
        total: componentErrors.length,
        bySeverity: componentErrors.reduce((acc, error) => {
          acc[error.severity] = (acc[error.severity] || 0) + 1
          return acc
        }, {} as Record<string, number>)
      }
    }
  }, [errorHandler])

  /**
   * 包装异步函数以自动捕获错误
   */
  const wrapAsync = useCallback(<T extends any[], R>(
    asyncFn: (...args: T) => Promise<R>,
    context?: string
  ) => {
    return async (...args: T): Promise<R> => {
      try {
        return await asyncFn(...args)
      } catch (error) {
        const message = context || `Async function error: ${asyncFn.name || 'anonymous'}`
        reportError(error instanceof Error ? error : new Error(String(error)), 'medium')
        throw error
      }
    }
  }, [reportError])

  /**
   * 包装事件处理器以自动捕获错误
   */
  const wrapEventHandler = useCallback((
    handler: (...args: any[]) => any,
    context?: string
  ) => {
    return (...args: any[]) => {
      try {
        return handler(...args)
      } catch (error) {
        const message = context || `Event handler error: ${handler.name || 'anonymous'}`
        reportError(error instanceof Error ? error : new Error(String(error)), 'medium')
      }
    }
  }, [reportError])

  // 组件卸载时清理
  useEffect(() => {
    if (!enableCleanup) return

    return () => {
      // 可以在这里添加组件卸载时的清理逻辑
    }
  }, [enableCleanup])

  // 自定义错误处理回调
  useEffect(() => {
    if (!onError) return

    const customHandler = (error: ErrorReport) => {
      // 只处理本组件的错误
      if (error.context?.componentName === getComponentName()) {
        onError(error)
      }
    }

    // 这里可以注册自定义错误处理器
    // 实际实现中可能需要修改GlobalErrorHandler来支持注册多个处理器

  }, [onError])

  return {
    reportError,
    reportNetworkError,
    reportUserError,
    reportPerformanceIssue,
    reportRenderError,
    getRecentErrors,
    clearComponentErrors,
    getErrorStats,
    wrapAsync,
    wrapEventHandler,
    errorHandler
  }
}

/**
 * 错误边界Hook
 */
export function useErrorBoundary() {
  const [error, setError] = React.useState<Error | null>(null)
  const [errorInfo, setErrorInfo] = React.useState<any>(null)

  const resetError = useCallback(() => {
    setError(null)
    setErrorInfo(null)
  }, [])

  const captureError = useCallback((error: Error, errorInfo: any) => {
    setError(error)
    setErrorInfo(errorInfo)
  }, [])

  return {
    error,
    errorInfo,
    hasError: !!error,
    resetError,
    captureError
  }
}

/**
 * 网络错误监控Hook
 */
export function useNetworkErrorMonitor() {
  const { reportNetworkError } = useErrorHandler()

  useEffect(() => {
    // 监听网络状态变化
    const handleOnline = () => {
      console.log('✅ Network connection restored')
    }

    const handleOffline = () => {
      reportNetworkError('Network connection lost', 0)
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [reportNetworkError])

  return {
    isOnline: navigator.onLine,
    reportNetworkError
  }
}

/**
 * 性能监控Hook
 */
export function usePerformanceMonitor() {
  const { reportPerformanceIssue } = useErrorHandler()

  useEffect(() => {
    // 监控长任务
    if ('PerformanceObserver' in window) {
      const observer = new PerformanceObserver((list) => {
        list.getEntries().forEach((entry) => {
          if (entry.duration > 50) { // 长于50ms的任务
            reportPerformanceIssue('long-task', entry.duration, 50)
          }
        })
      })

      try {
        observer.observe({ entryTypes: ['longtask'] })
      } catch (e) {
        // 某些浏览器可能不支持longtask
      }

      return () => observer.disconnect()
    }
  }, [reportPerformanceIssue])

  const measureRenderTime = useCallback((componentName: string, renderFn: () => void) => {
    const startTime = performance.now()
    renderFn()
    const endTime = performance.now()
    const renderTime = endTime - startTime

    if (renderTime > 16) { // 超过一帧的时间(16ms)
      reportPerformanceIssue(`render-${componentName}`, renderTime, 16)
    }

    return renderTime
  }, [reportPerformanceIssue])

  return {
    measureRenderTime
  }
}

// 工具函数
function getSeverityLevel(severity: ErrorReport['severity']): number {
  const levels = { low: 1, medium: 2, high: 3, critical: 4 }
  return levels[severity]
}

function getComponentName(): string {
  // 尝试从调用栈中获取组件名
  try {
    const stack = new Error().stack
    if (stack) {
      const lines = stack.split('\n')
      // 查找React组件调用
      for (const line of lines) {
        if (line.includes('at ') && !line.includes('useErrorHandler')) {
          const match = line.match(/at (\w+)/)
          if (match) {
            return match[1]
          }
        }
      }
    }
  } catch (e) {
    // 忽略错误
  }

  return 'UnknownComponent'
}

// 导出上下文提供者
export function ErrorHandlerProvider({
  children,
  errorHandler
}: {
  children: React.ReactNode
  errorHandler?: GlobalErrorHandler
}) {
  const handler = errorHandler || globalErrorHandler

  return (
    <ErrorHandlerContext.Provider value={handler}>
      {children}
    </ErrorHandlerContext.Provider>
  )
}