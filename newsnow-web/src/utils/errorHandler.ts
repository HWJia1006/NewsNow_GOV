/**
 * 全局错误处理器
 * 用于捕获和处理应用中的未处理错误
 */

export interface ErrorReport {
  id: string
  message: string
  stack?: string
  timestamp: number
  url: string
  userAgent: string
  userId?: string
  sessionId: string
  errorType: 'javascript' | 'promise' | 'resource' | 'network' | 'unknown'
  severity: 'low' | 'medium' | 'high' | 'critical'
  context?: Record<string, any>
  componentStack?: string
  source?: string
  line?: number
  column?: number
}

export interface ErrorHandlerContext {
  userId?: string
  sessionId: string
  appVersion: string
  environment: 'development' | 'staging' | 'production'
  enableConsoleLog: boolean
  enableLocalStorage: boolean
  enableRemoteReporting: boolean
  maxStoredErrors: number
  onError?: (error: ErrorReport) => void
}

class GlobalErrorHandler {
  private context: ErrorHandlerContext
  private errorCounts: Map<string, number> = new Map()
  private lastErrors: Map<string, number> = new Map()
  private isInitialized = false

  constructor(context: ErrorHandlerContext) {
    this.context = context
  }

  /**
   * 初始化全局错误处理器
   */
  init() {
    if (this.isInitialized) {
      console.warn('GlobalErrorHandler already initialized')
      return
    }

    // 监听未捕获的JavaScript错误
    window.addEventListener('error', this.handleJavaScriptError.bind(this))

    // 监听未处理的Promise拒绝
    window.addEventListener('unhandledrejection', this.handleUnhandledRejection.bind(this))

    // 监听资源加载错误
    window.addEventListener('error', this.handleResourceError.bind(this), true)

    // 重写console.error以捕获控制台错误
    this.overrideConsoleError()

    this.isInitialized = true

    if (this.context.enableConsoleLog) {
      console.log('✅ GlobalErrorHandler initialized')
    }
  }

  /**
   * 销毁全局错误处理器
   */
  destroy() {
    window.removeEventListener('error', this.handleJavaScriptError.bind(this))
    window.removeEventListener('unhandledrejection', this.handleUnhandledRejection.bind(this))
    window.removeEventListener('error', this.handleResourceError.bind(this), true)

    // 恢复原始console.error
    this.restoreConsoleError()

    this.isInitialized = false

    if (this.context.enableConsoleLog) {
      console.log('🔴 GlobalErrorHandler destroyed')
    }
  }

  /**
   * 处理JavaScript运行时错误
   */
  private handleJavaScriptError(event: ErrorEvent) {
    const errorReport: ErrorReport = {
      id: this.generateErrorId(),
      message: event.message,
      stack: event.error?.stack,
      timestamp: Date.now(),
      url: event.filename || window.location.href,
      userAgent: navigator.userAgent,
      userId: this.context.userId,
      sessionId: this.context.sessionId,
      errorType: 'javascript',
      severity: this.determineSeverity(event.message, event.error),
      source: event.filename,
      line: event.lineno,
      column: event.colno,
      context: this.getErrorContext()
    }

    this.processError(errorReport)
  }

  /**
   * 处理未处理的Promise拒绝
   */
  private handleUnhandledRejection(event: PromiseRejectionEvent) {
    let message = 'Unhandled Promise Rejection'
    let stack: string | undefined

    if (event.reason instanceof Error) {
      message = event.reason.message
      stack = event.reason.stack
    } else if (typeof event.reason === 'string') {
      message = event.reason
    } else {
      message = `Unhandled Promise Rejection: ${String(event.reason)}`
    }

    const errorReport: ErrorReport = {
      id: this.generateErrorId(),
      message,
      stack,
      timestamp: Date.now(),
      url: window.location.href,
      userAgent: navigator.userAgent,
      userId: this.context.userId,
      sessionId: this.context.sessionId,
      errorType: 'promise',
      severity: this.determineSeverity(message, event.reason as Error),
      context: this.getErrorContext()
    }

    this.processError(errorReport)
  }

  /**
   * 处理资源加载错误
   */
  private handleResourceError(event: Event) {
    const target = event.target as HTMLElement
    if (!target || !(target instanceof HTMLImageElement || target instanceof HTMLScriptElement || target instanceof HTMLLinkElement)) {
      return
    }

    const errorReport: ErrorReport = {
      id: this.generateErrorId(),
      message: `Failed to load resource: ${target.tagName} "${target.src || target.href}"`,
      timestamp: Date.now(),
      url: window.location.href,
      userAgent: navigator.userAgent,
      userId: this.context.userId,
      sessionId: this.context.sessionId,
      errorType: 'resource',
      severity: 'medium',
      context: {
        tagName: target.tagName,
        source: target.src || target.href,
        outerHTML: target.outerHTML.substring(0, 200)
      }
    }

    this.processError(errorReport)
  }

  /**
   * 重写console.error以捕获控制台错误
   */
  private originalConsoleError: typeof console.error | null = null

  private overrideConsoleError() {
    if (this.originalConsoleError) return

    this.originalConsoleError = console.error

    console.error = (...args: any[]) => {
      // 调用原始方法
      this.originalConsoleError?.apply(console, args)

      // 创建错误报告
      const message = args.map(arg =>
        typeof arg === 'object' ? JSON.stringify(arg) : String(arg)
      ).join(' ')

      const errorReport: ErrorReport = {
        id: this.generateErrorId(),
        message: `Console Error: ${message}`,
        timestamp: Date.now(),
        url: window.location.href,
        userAgent: navigator.userAgent,
        userId: this.context.userId,
        sessionId: this.context.sessionId,
        errorType: 'javascript',
        severity: 'low',
        context: { args: args.slice(0, 3) } // 只保存前3个参数
      }

      this.processError(errorReport, false) // 控制台错误默认不上报到远程
    }
  }

  private restoreConsoleError() {
    if (this.originalConsoleError) {
      console.error = this.originalConsoleError
      this.originalConsoleError = null
    }
  }

  /**
   * 手动报告错误
   */
  reportError(error: Error | string, context?: Record<string, any>, severity: ErrorReport['severity'] = 'medium') {
    const message = error instanceof Error ? error.message : error
    const stack = error instanceof Error ? error.stack : undefined

    const errorReport: ErrorReport = {
      id: this.generateErrorId(),
      message: `Manual Report: ${message}`,
      stack,
      timestamp: Date.now(),
      url: window.location.href,
      userAgent: navigator.userAgent,
      userId: this.context.userId,
      sessionId: this.context.sessionId,
      errorType: 'javascript',
      severity,
      context: { ...this.getErrorContext(), ...context }
    }

    this.processError(errorReport)
  }

  /**
   * 处理错误报告
   */
  private processError(errorReport: ErrorReport, reportToRemote: boolean = true) {
    // 检查错误频率
    const errorKey = `${errorReport.errorType}-${errorReport.message}`
    const count = this.errorCounts.get(errorKey) || 0
    const lastTime = this.lastErrors.get(errorKey) || 0

    this.errorCounts.set(errorKey, count + 1)
    this.lastErrors.set(errorKey, Date.now())

    // 防止错误轰炸：同一错误在1分钟内只处理一次
    if (Date.now() - lastTime < 60000 && count > 3) {
      return
    }

    // 控制台输出
    if (this.context.enableConsoleLog) {
      this.logErrorToConsole(errorReport)
    }

    // 本地存储
    if (this.context.enableLocalStorage) {
      this.storeError(errorReport)
    }

    // 远程上报
    if (reportToRemote && this.context.enableRemoteReporting) {
      this.reportErrorToRemote(errorReport)
    }

    // 调用自定义错误处理器
    if (this.context.onError) {
      try {
        this.context.onError(errorReport)
      } catch (err) {
        console.warn('Custom error handler failed:', err)
      }
    }
  }

  /**
   * 在控制台记录错误
   */
  private logErrorToConsole(errorReport: ErrorReport) {
    const style = `
      color: #ef4444;
      font-weight: bold;
      font-size: 12px;
      padding: 4px 8px;
      background: #fef2f2;
      border: 1px solid #fecaca;
      border-radius: 4px;
    `

    console.group(`%c🚨 Global Error [${errorReport.errorType}]`, style)
    console.log('Message:', errorReport.message)
    console.log('Timestamp:', new Date(errorReport.timestamp).toISOString())
    console.log('URL:', errorReport.url)
    console.log('Severity:', errorReport.severity)

    if (errorReport.context) {
      console.log('Context:', errorReport.context)
    }

    if (errorReport.stack) {
      console.log('Stack:', errorReport.stack)
    }

    console.groupEnd()
  }

  /**
   * 存储错误到本地
   */
  private storeError(errorReport: ErrorReport) {
    try {
      const storedErrors = this.getStoredErrors()
      storedErrors.push(errorReport)

      // 限制存储的错误数量
      if (storedErrors.length > this.context.maxStoredErrors) {
        storedErrors.splice(0, storedErrors.length - this.context.maxStoredErrors)
      }

      localStorage.setItem('global-error-logs', JSON.stringify(storedErrors))
    } catch (err) {
      console.warn('Failed to store error:', err)
    }
  }

  /**
   * 获取存储的错误
   */
  getStoredErrors(): ErrorReport[] {
    try {
      const stored = localStorage.getItem('global-error-logs')
      return stored ? JSON.parse(stored) : []
    } catch {
      return []
    }
  }

  /**
   * 清除存储的错误
   */
  clearStoredErrors() {
    localStorage.removeItem('global-error-logs')
    this.errorCounts.clear()
    this.lastErrors.clear()
  }

  /**
   * 上报错误到远程服务
   */
  private async reportErrorToRemote(errorReport: ErrorReport) {
    // 在生产环境中，这里可以发送到错误监控服务
    // 例如 Sentry, Bugsnag, 或自定义API
    if (this.context.environment === 'production') {
      try {
        // 示例：发送到自定义错误收集API
        await fetch('/api/errors', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(errorReport)
        })
      } catch (err) {
        console.warn('Failed to report error to remote service:', err)
      }
    }
  }

  /**
   * 生成错误ID
   */
  private generateErrorId(): string {
    return `error_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
  }

  /**
   * 确定错误严重程度
   */
  private determineSeverity(message: string, error?: Error): ErrorReport['severity'] {
    const criticalKeywords = ['chunk', 'loading', 'network', 'fetch', 'unhandled', 'fatal']
    const highKeywords = ['undefined', 'null', 'cannot read', 'typeerror', 'reference']
    const lowKeywords = ['warning', 'deprecated', 'console']

    const lowerMessage = message.toLowerCase()

    if (criticalKeywords.some(keyword => lowerMessage.includes(keyword))) {
      return 'critical'
    }

    if (highKeywords.some(keyword => lowerMessage.includes(keyword))) {
      return 'high'
    }

    if (lowKeywords.some(keyword => lowerMessage.includes(keyword))) {
      return 'low'
    }

    return 'medium'
  }

  /**
   * 获取错误上下文信息
   */
  private getErrorContext(): Record<string, any> {
    return {
      appVersion: this.context.appVersion,
      environment: this.context.environment,
      timestamp: Date.now(),
      viewport: {
        width: window.innerWidth,
        height: window.innerHeight
      },
      location: {
        href: window.location.href,
        pathname: window.location.pathname,
        search: window.location.search,
        hash: window.location.hash
      },
      memory: (performance as any).memory ? {
        usedJSHeapSize: (performance as any).memory.usedJSHeapSize,
        totalJSHeapSize: (performance as any).memory.totalJSHeapSize,
        jsHeapSizeLimit: (performance as any).memory.jsHeapSizeLimit
      } : null
    }
  }

  /**
   * 获取错误统计信息
   */
  getErrorStats() {
    const errors = this.getStoredErrors()
    const last24h = Date.now() - 24 * 60 * 60 * 1000

    return {
      total: errors.length,
      last24h: errors.filter(e => e.timestamp > last24h).length,
      byType: errors.reduce((acc, error) => {
        acc[error.errorType] = (acc[error.errorType] || 0) + 1
        return acc
      }, {} as Record<string, number>),
      bySeverity: errors.reduce((acc, error) => {
        acc[error.severity] = (acc[error.severity] || 0) + 1
        return acc
      }, {} as Record<string, number>),
      topErrors: Object.entries(
        errors.reduce((acc, error) => {
          const key = error.message.substring(0, 100)
          acc[key] = (acc[key] || 0) + 1
          return acc
        }, {} as Record<string, number>)
      )
        .sort(([, a], [, b]) => b - a)
        .slice(0, 10)
        .map(([message, count]) => ({ message, count }))
    }
  }
}

// 创建默认的全局错误处理器实例
export function createGlobalErrorHandler(context: Partial<ErrorHandlerContext> = {}) {
  const defaultContext: ErrorHandlerContext = {
    sessionId: generateSessionId(),
    appVersion: process.env.REACT_APP_VERSION || '1.0.0',
    environment: (process.env.NODE_ENV as any) || 'development',
    enableConsoleLog: true,
    enableLocalStorage: true,
    enableRemoteReporting: false, // 默认关闭远程上报
    maxStoredErrors: 100,
    ...context
  }

  return new GlobalErrorHandler(defaultContext)
}

// 生成会话ID
function generateSessionId(): string {
  return `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
}

// 导出全局实例
export const globalErrorHandler = createGlobalErrorHandler()

// 导出类型
export type { ErrorHandlerContext }