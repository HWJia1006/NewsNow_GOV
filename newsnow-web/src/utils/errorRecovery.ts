/**
 * 错误恢复机制
 * 提供自动错误恢复和重试功能
 */

export interface RecoveryStrategy {
  id: string
  name: string
  description: string
  canRecover: (error: Error) => boolean
  recover: (error: Error, context?: any) => Promise<boolean>
  maxRetries?: number
  retryDelay?: number
  priority: number // 优先级，数字越大优先级越高
}

export interface RecoveryContext {
  componentName?: string
  operation?: string
  retryCount?: number
  lastError?: Error
  customData?: Record<string, any>
}

export interface ErrorRecoveryOptions {
  enableAutoRetry?: boolean
  maxRetries?: number
  retryDelay?: number
  exponentialBackoff?: boolean
  onRetry?: (error: Error, attempt: number) => void
  onRecoverySuccess?: (error: Error, attempts: number) => void
  onRecoveryFailed?: (error: Error, attempts: number) => void
}

class ErrorRecoveryManager {
  private strategies: Map<string, RecoveryStrategy> = new Map()
  private retryAttempts: Map<string, number> = new Map()
  private recoveryPromises: Map<string, Promise<boolean>> = new Map()

  constructor() {
    this.initializeDefaultStrategies()
  }

  /**
   * 注册恢复策略
   */
  registerStrategy(strategy: RecoveryStrategy) {
    this.strategies.set(strategy.id, strategy)

    // 按优先级排序
    const sortedStrategies = Array.from(this.strategies.values())
      .sort((a, b) => b.priority - a.priority)

    this.strategies.clear()
    sortedStrategies.forEach(s => this.strategies.set(s.id, s))
  }

  /**
   * 移除恢复策略
   */
  unregisterStrategy(strategyId: string) {
    this.strategies.delete(strategyId)
  }

  /**
   * 尝试恢复错误
   */
  async attemptRecovery(
    error: Error,
    context: RecoveryContext = {},
    options: ErrorRecoveryOptions = {}
  ): Promise<boolean> {
    const {
      enableAutoRetry = true,
      maxRetries = 3,
      retryDelay = 1000,
      exponentialBackoff = true,
      onRetry,
      onRecoverySuccess,
      onRecoveryFailed
    } = options

    const errorKey = this.getErrorKey(error, context)
    const currentAttempts = this.retryAttempts.get(errorKey) || 0

    // 如果超过最大重试次数，不再尝试
    if (currentAttempts >= maxRetries) {
      onRecoveryFailed?.(error, currentAttempts)
      return false
    }

    // 查找适用的恢复策略
    const applicableStrategies = Array.from(this.strategies.values())
      .filter(strategy => strategy.canRecover(error))

    if (applicableStrategies.length === 0) {
      onRecoveryFailed?.(error, currentAttempts)
      return false
    }

    // 使用优先级最高的策略
    const strategy = applicableStrategies[0]
    const strategyMaxRetries = strategy.maxRetries || maxRetries

    if (currentAttempts >= strategyMaxRetries) {
      onRecoveryFailed?.(error, currentAttempts)
      return false
    }

    // 更新重试次数
    this.retryAttempts.set(errorKey, currentAttempts + 1)

    // 通知重试
    onRetry?.(error, currentAttempts + 1)

    try {
      // 检查是否已有正在进行的恢复
      if (this.recoveryPromises.has(errorKey)) {
        return await this.recoveryPromises.get(errorKey)!
      }

      // 创建恢复Promise
      const recoveryPromise = this.performRecovery(strategy, error, context, {
        retryDelay: exponentialBackoff
          ? retryDelay * Math.pow(2, currentAttempts)
          : retryDelay
      })

      this.recoveryPromises.set(errorKey, recoveryPromise)

      const success = await recoveryPromise

      if (success) {
        // 恢复成功，清除重试记录
        this.retryAttempts.delete(errorKey)
        onRecoverySuccess?.(error, currentAttempts + 1)
      } else {
        // 恢复失败，如果还有重试机会，自动重试
        if (enableAutoRetry && currentAttempts + 1 < maxRetries) {
          setTimeout(() => {
            this.attemptRecovery(error, context, options)
          }, exponentialBackoff ? retryDelay * Math.pow(2, currentAttempts + 1) : retryDelay)
        } else {
          onRecoveryFailed?.(error, currentAttempts + 1)
        }
      }

      this.recoveryPromises.delete(errorKey)
      return success

    } catch (recoveryError) {
      console.warn('Recovery strategy failed:', recoveryError)
      this.recoveryPromises.delete(errorKey)
      onRecoveryFailed?.(error, currentAttempts + 1)
      return false
    }
  }

  /**
   * 执行恢复操作
   */
  private async performRecovery(
    strategy: RecoveryStrategy,
    error: Error,
    context: RecoveryContext,
    options: { retryDelay: number }
  ): Promise<boolean> {
    // 等待重试延迟
    if (options.retryDelay > 0) {
      await this.delay(options.retryDelay)
    }

    return await strategy.recover(error, context)
  }

  /**
   * 获取错误键
   */
  private getErrorKey(error: Error, context: RecoveryContext): string {
    const componentName = context.componentName || 'Unknown'
    const operation = context.operation || 'Unknown'
    const errorMessage = error.message.substring(0, 100)

    return `${componentName}-${operation}-${errorMessage}`
  }

  /**
   * 延迟函数
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms))
  }

  /**
   * 获取重试统计
   */
  getRetryStats() {
    return {
      totalRetries: Array.from(this.retryAttempts.values()).reduce((sum, count) => sum + count, 0),
      activeRecoveries: this.recoveryPromises.size,
      strategiesCount: this.strategies.size,
      retryAttempts: Object.fromEntries(this.retryAttempts)
    }
  }

  /**
   * 清除重试记录
   */
  clearRetryHistory() {
    this.retryAttempts.clear()
    this.recoveryPromises.clear()
  }

  /**
   * 初始化默认恢复策略
   */
  private initializeDefaultStrategies() {
    // 网络错误恢复策略
    this.registerStrategy({
      id: 'network-retry',
      name: '网络重试',
      description: '重试网络请求',
      priority: 10,
      canRecover: (error) => {
        const message = error.message.toLowerCase()
        return message.includes('network') ||
               message.includes('fetch') ||
               message.includes('connection') ||
               error.name === 'TypeError' && message.includes('failed to fetch')
      },
      recover: async (error, context) => {
        // 尝试刷新网络状态
        if (!navigator.onLine) {
          return false
        }

        // 等待网络恢复
        let attempts = 0
        while (!navigator.onLine && attempts < 10) {
          await this.delay(1000)
          attempts++
        }

        return navigator.onLine
      },
      maxRetries: 3,
      retryDelay: 2000
    })

    // 权限错误恢复策略
    this.registerStrategy({
      id: 'permission-retry',
      name: '权限重试',
      description: '重新请求权限',
      priority: 9,
      canRecover: (error) => {
        const message = error.message.toLowerCase()
        return message.includes('permission') ||
               message.includes('unauthorized') ||
               message.includes('403')
      },
      recover: async (error, context) => {
        // 这里可以触发重新登录或权限请求
        console.log('Attempting to resolve permission issue...')

        // 模拟权限恢复流程
        await this.delay(1000)

        // 实际实现中，这里应该：
        // 1. 检查用户登录状态
        // 2. 刷新token
        // 3. 重新请求权限
        return false // 默认返回false，需要实际实现
      },
      maxRetries: 2,
      retryDelay: 1000
    })

    // 资源加载错误恢复策略
    this.registerStrategy({
      id: 'resource-reload',
      name: '资源重载',
      description: '重新加载资源',
      priority: 8,
      canRecover: (error) => {
        const message = error.message.toLowerCase()
        return message.includes('loading') ||
               message.includes('chunk') ||
               message.includes('resource')
      },
      recover: async (error, context) => {
        try {
          // 尝试硬刷新页面
          if (context.customData?.hardRefresh) {
            window.location.reload()
            return true
          }

          // 清除资源缓存并重新加载
          if ('caches' in window) {
            const cacheNames = await caches.keys()
            await Promise.all(
              cacheNames.map(cacheName => caches.delete(cacheName))
            )
          }

          // 延迟后重新加载页面
          setTimeout(() => {
            window.location.reload()
          }, 1000)

          return true
        } catch (e) {
          console.warn('Resource reload failed:', e)
          return false
        }
      },
      maxRetries: 1,
      retryDelay: 500
    })

    // API限流恢复策略
    this.registerStrategy({
      id: 'rate-limit-retry',
      name: '限流重试',
      description: '等待限流恢复',
      priority: 7,
      canRecover: (error) => {
        const message = error.message.toLowerCase()
        return message.includes('rate limit') ||
               message.includes('too many requests') ||
               message.includes('429')
      },
      recover: async (error, context) => {
        // 等待更长的时间让限流恢复
        await this.delay(30000) // 30秒
        return true
      },
      maxRetries: 2,
      retryDelay: 30000
    })

    // 数据解析错误恢复策略
    this.registerStrategy({
      id: 'data-parse-retry',
      name: '数据解析重试',
      description: '重新解析数据',
      priority: 6,
      canRecover: (error) => {
        const message = error.message.toLowerCase()
        return message.includes('json') ||
               message.includes('parse') ||
               message.includes('syntaxerror')
      },
      recover: async (error, context) => {
        // 清除可能损坏的缓存数据
        try {
          const keysToRemove: string[] = []
          for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i)
            if (key && key.includes('cache') || key.includes('data')) {
              keysToRemove.push(key)
            }
          }
          keysToRemove.forEach(key => localStorage.removeItem(key))
          return true
        } catch (e) {
          console.warn('Cache cleanup failed:', e)
          return false
        }
      },
      maxRetries: 1,
      retryDelay: 1000
    })

    // 内存不足恢复策略
    this.registerStrategy({
      id: 'memory-recovery',
      name: '内存恢复',
      description: '清理内存',
      priority: 5,
      canRecover: (error) => {
        const message = error.message.toLowerCase()
        return message.includes('out of memory') ||
               message.includes('allocation failed')
      },
      recover: async (error, context) => {
        try {
          // 清理内存缓存
          if ('gc' in window && typeof (window as any).gc === 'function') {
            (window as any).gc()
          }

          // 清理localStorage中的大数据
          const largeKeys: string[] = []
          for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i)
            if (key) {
              const value = localStorage.getItem(key)
              if (value && value.length > 100000) { // 大于100KB
                largeKeys.push(key)
              }
            }
          }
          largeKeys.forEach(key => localStorage.removeItem(key))

          await this.delay(1000)
          return true
        } catch (e) {
          console.warn('Memory recovery failed:', e)
          return false
        }
      },
      maxRetries: 1,
      retryDelay: 2000
    })
  }
}

// 创建全局恢复管理器实例
export const errorRecoveryManager = new ErrorRecoveryManager()

/**
 * 创建错误恢复Hook
 */
export function createErrorRecovery(options: ErrorRecoveryOptions = {}) {
  return {
    attemptRecovery: (error: Error, context?: RecoveryContext) =>
      errorRecoveryManager.attemptRecovery(error, context, options),

    registerStrategy: (strategy: RecoveryStrategy) =>
      errorRecoveryManager.registerStrategy(strategy),

    unregisterStrategy: (strategyId: string) =>
      errorRecoveryManager.unregisterStrategy(strategyId),

    getStats: () => errorRecoveryManager.getRetryStats(),

    clearHistory: () => errorRecoveryManager.clearRetryHistory()
  }
}

/**
 * 包装异步函数以添加自动重试功能
 */
export function withRetry<T extends any[], R>(
  asyncFn: (...args: T) => Promise<R>,
  options: ErrorRecoveryOptions & { context?: RecoveryContext } = {}
) {
  const { context, ...recoveryOptions } = options

  return async (...args: T): Promise<R> => {
    let lastError: Error | null = null

    const wrappedContext: RecoveryContext = {
      operation: asyncFn.name || 'anonymous',
      ...context
    }

    for (let attempt = 0; attempt <= (options.maxRetries || 3); attempt++) {
      try {
        return await asyncFn(...args)
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error))

        if (attempt < (options.maxRetries || 3)) {
          const recovered = await errorRecoveryManager.attemptRecovery(
            lastError,
            { ...wrappedContext, retryCount: attempt + 1 },
            recoveryOptions
          )

          if (!recovered) {
            break // 恢复失败，不再重试
          }
        }
      }
    }

    throw lastError
  }
}

// 导出类型
export type { RecoveryStrategy, RecoveryContext, ErrorRecoveryOptions }