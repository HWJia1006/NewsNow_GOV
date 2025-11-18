import React, { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'

interface ErrorBoundaryState {
  hasError: boolean
  error?: Error
}

interface ErrorBoundaryProps {
  children: React.ReactNode
  fallback?: React.ComponentType<{ error?: Error; retry: () => void }>
}

class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('🚨 [ErrorBoundary] 组件渲染错误:', error, errorInfo)
    // 可以在这里添加错误报告服务
    this.logErrorToService(error, errorInfo)
  }

  logErrorToService = (error: Error, errorInfo: React.ErrorInfo) => {
    // 记录错误到本地存储
    try {
      const errorLog = {
        message: error.message,
        stack: error.stack,
        componentStack: errorInfo.componentStack,
        timestamp: new Date().toISOString(),
        userAgent: navigator.userAgent,
        url: window.location.href
      }

      const existingLogs = JSON.parse(localStorage.getItem('error-logs') || '[]')
      existingLogs.push(errorLog)

      // 只保留最近50个错误
      if (existingLogs.length > 50) {
        existingLogs.splice(0, existingLogs.length - 50)
      }

      localStorage.setItem('error-logs', JSON.stringify(existingLogs))
    } catch (e) {
      console.warn('无法记录错误日志:', e)
    }
  }

  retry = () => {
    this.setState({ hasError: false, error: undefined })
  }

  render() {
    if (this.state.hasError) {
      const FallbackComponent = this.props.fallback || DefaultErrorFallback
      return <FallbackComponent error={this.state.error} retry={this.retry} />
    }

    return this.props.children
  }
}

// 默认的错误回退组件
function DefaultErrorFallback({ error, retry }: { error?: Error; retry: () => void }) {
  const [showDetails, setShowDetails] = useState(false)
  const [isCopying, setIsCopying] = useState(false)

  const handleCopyError = async () => {
    setIsCopying(true)
    try {
      const errorText = `错误信息: ${error?.message || '未知错误'}\n时间: ${new Date().toLocaleString()}\n页面: ${window.location.href}\n\n${error?.stack || '无堆栈信息'}`
      await navigator.clipboard.writeText(errorText)
    } catch (err) {
      console.warn('复制失败:', err)
    } finally {
      setIsCopying(false)
    }
  }

  const handleReloadPage = () => {
    window.location.reload()
  }

  const handleReportError = () => {
    const errorReport = {
      message: error?.message,
      stack: error?.stack,
      url: window.location.href,
      userAgent: navigator.userAgent,
      timestamp: new Date().toISOString()
    }

    // 可以在这里添加错误报告服务
    console.log('错误报告:', errorReport)
    alert('错误报告已生成，您可以将信息发送给开发团队')
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col items-center justify-center p-8 text-center min-h-[200px] max-w-2xl mx-auto"
    >
      <div className="text-6xl mb-4">🚨</div>
      <h3 className="text-xl font-semibold mb-3 text-neutral-800 dark:text-neutral-200">
        哎呀，页面出了点问题
      </h3>
      <p className="text-sm text-neutral-600 dark:text-neutral-400 mb-6 leading-relaxed">
        {error?.message || '组件渲染时发生错误'}
      </p>

      {/* 主要操作按钮 */}
      <div className="flex flex-wrap gap-3 justify-center mb-6">
        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={retry}
          className="px-6 py-2.5 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors text-sm font-medium shadow-sm"
        >
          <i className="i-ph:arrow-clockwise mr-2"></i>
          重试加载
        </motion.button>
        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={handleReloadPage}
          className="px-6 py-2.5 bg-neutral-200 dark:bg-neutral-700 text-neutral-700 dark:text-neutral-300 rounded-lg hover:bg-neutral-300 dark:hover:bg-neutral-600 transition-colors text-sm font-medium shadow-sm"
        >
          <i className="i-ph:arrow-counter-clockwise mr-2"></i>
          刷新页面
        </motion.button>
      </div>

      {/* 详细信息展开/收起 */}
      <motion.button
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        onClick={() => setShowDetails(!showDetails)}
        className="flex items-center gap-2 px-4 py-2 text-sm text-neutral-500 dark:text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-300 transition-colors mb-4"
      >
        <i className={`i-ph:caret-${showDetails ? 'up' : 'down'}-duotone`}></i>
        {showDetails ? '隐藏' : '显示'}详细信息
      </motion.button>

      {/* 详细信息区域 */}
      <AnimatePresence>
        {showDetails && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.3 }}
            className="w-full text-left"
          >
            <div className="bg-neutral-50 dark:bg-neutral-900 rounded-lg border border-neutral-200 dark:border-neutral-700 p-4 mb-4">
              <h4 className="text-sm font-semibold mb-3 text-neutral-700 dark:text-neutral-300">
                错误详情
              </h4>

              <div className="space-y-3 text-xs">
                <div>
                  <span className="font-medium text-neutral-600 dark:text-neutral-400">错误信息：</span>
                  <div className="mt-1 p-2 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded text-red-700 dark:text-red-400 font-mono break-all">
                    {error?.message || '未知错误'}
                  </div>
                </div>

                {error?.stack && (
                  <div>
                    <span className="font-medium text-neutral-600 dark:text-neutral-400">堆栈跟踪：</span>
                    <div className="mt-1 p-2 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded text-neutral-700 dark:text-neutral-300 font-mono text-xs max-h-32 overflow-y-auto">
                      {error.stack}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="font-medium text-neutral-600 dark:text-neutral-400">时间：</span>
                    <span className="text-neutral-700 dark:text-neutral-300 ml-1">
                      {new Date().toLocaleString()}
                    </span>
                  </div>
                  <div>
                    <span className="font-medium text-neutral-600 dark:text-neutral-400">页面：</span>
                    <span className="text-neutral-700 dark:text-neutral-300 ml-1 truncate block">
                      {window.location.href}
                    </span>
                  </div>
                </div>
              </div>

              {/* 操作按钮 */}
              <div className="flex flex-wrap gap-2 mt-4 pt-3 border-t border-neutral-200 dark:border-neutral-700">
                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={handleCopyError}
                  disabled={isCopying}
                  className="flex items-center gap-1 px-3 py-1.5 text-xs bg-blue-500 text-white rounded hover:bg-blue-600 transition-colors disabled:opacity-50"
                >
                  <i className={`i-ph:${isCopying ? 'check' : 'copy'}-duotone`}></i>
                  {isCopying ? '已复制' : '复制错误'}
                </motion.button>
                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={handleReportError}
                  className="flex items-center gap-1 px-3 py-1.5 text-xs bg-orange-500 text-white rounded hover:bg-orange-600 transition-colors"
                >
                  <i className="i-ph:bug-duotone"></i>
                  报告问题
                </motion.button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 用户提示 */}
      <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-4">
        <p>如果问题持续存在，请尝试：</p>
        <ul className="mt-2 space-y-1 text-left max-w-sm mx-auto">
          <li>• 清除浏览器缓存后重试</li>
          <li>• 检查网络连接是否正常</li>
          <li>• 使用其他浏览器访问</li>
          <li>• 联系技术支持</li>
        </ul>
      </div>
    </motion.div>
  )
}

// 用于新闻网格的错误边界组件
export function NewsGridErrorBoundary({ children }: { children: React.ReactNode }) {
  return (
    <ErrorBoundary
      fallback={NewsErrorFallback}
    >
      {children}
    </ErrorBoundary>
  )
}

// 新闻网格专用的错误回退组件
function NewsErrorFallback({ error, retry }: { error?: Error; retry: () => void }) {
  const [showDetails, setShowDetails] = useState(false)
  const [isRetrying, setIsRetrying] = useState(false)

  const handleRetry = async () => {
    setIsRetrying(true)
    try {
      await retry()
    } finally {
      setTimeout(() => setIsRetrying(false), 1000) // 给用户反馈时间
    }
  }

  const handleRefreshPage = () => {
    window.location.reload()
  }

  const handleClearCache = () => {
    // 清除新闻相关的缓存
    try {
      const keysToRemove = []
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i)
        if (key && (key.includes('news-') || key.includes('source-') || key.includes('cache-'))) {
          keysToRemove.push(key)
        }
      }
      keysToRemove.forEach(key => localStorage.removeItem(key))

      // 清除sessionStorage中的新闻缓存
      for (let i = 0; i < sessionStorage.length; i++) {
        const key = sessionStorage.key(i)
        if (key && (key.includes('news-') || key.includes('source-'))) {
          sessionStorage.removeItem(key)
        }
      }

      alert('缓存已清除，页面将自动刷新')
      window.location.reload()
    } catch (err) {
      console.warn('清除缓存失败:', err)
      window.location.reload()
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col items-center justify-center p-8 text-center bg-base/50 backdrop-blur-sm rounded-2xl border border-neutral-200 dark:border-neutral-800 max-w-2xl mx-auto"
    >
      <div className="text-5xl mb-4">📰</div>
      <h3 className="text-xl font-semibold mb-3 text-neutral-800 dark:text-neutral-200">
        新闻加载遇到了问题
      </h3>
      <p className="text-sm text-neutral-600 dark:text-neutral-400 mb-6 leading-relaxed max-w-md">
        {error?.message || '加载新闻内容时遇到问题，请稍后重试'}
      </p>

      {/* 主要操作按钮 */}
      <div className="flex flex-wrap gap-3 justify-center mb-6">
        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={handleRetry}
          disabled={isRetrying}
          className="px-6 py-2.5 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors font-medium shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <i className={`i-ph:${isRetrying ? 'spinner-gap' : 'arrow-clockwise'}-duotone mr-2 ${isRetrying ? 'animate-spin' : ''}`}></i>
          {isRetrying ? '正在重试...' : '重新加载'}
        </motion.button>
        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={handleRefreshPage}
          className="px-6 py-2.5 bg-neutral-200 dark:bg-neutral-700 text-neutral-700 dark:text-neutral-300 rounded-lg hover:bg-neutral-300 dark:hover:bg-neutral-600 transition-colors font-medium shadow-sm"
        >
          <i className="i-ph:arrow-counter-clockwise mr-2"></i>
          刷新页面
        </motion.button>
        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={handleClearCache}
          className="px-6 py-2.5 bg-orange-500 text-white rounded-lg hover:bg-orange-600 transition-colors font-medium shadow-sm"
        >
          <i className="i-ph:trash-duotone mr-2"></i>
          清除缓存
        </motion.button>
      </div>

      {/* 详细信息展开/收起 */}
      <motion.button
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        onClick={() => setShowDetails(!showDetails)}
        className="flex items-center gap-2 px-4 py-2 text-sm text-neutral-500 dark:text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-300 transition-colors mb-4"
      >
        <i className={`i-ph:caret-${showDetails ? 'up' : 'down'}-duotone`}></i>
        {showDetails ? '隐藏' : '显示'}详细信息
      </motion.button>

      {/* 详细信息区域 */}
      <AnimatePresence>
        {showDetails && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.3 }}
            className="w-full text-left"
          >
            <div className="bg-neutral-50 dark:bg-neutral-900 rounded-lg border border-neutral-200 dark:border-neutral-700 p-4">
              <h4 className="text-sm font-semibold mb-3 text-neutral-700 dark:text-neutral-300">
                加载失败详情
              </h4>

              <div className="space-y-3 text-xs">
                <div>
                  <span className="font-medium text-neutral-600 dark:text-neutral-400">错误信息：</span>
                  <div className="mt-1 p-2 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded text-red-700 dark:text-red-400 font-mono break-all">
                    {error?.message || '未知错误'}
                  </div>
                </div>

                {error?.stack && (
                  <div>
                    <span className="font-medium text-neutral-600 dark:text-neutral-400">堆栈跟踪：</span>
                    <div className="mt-1 p-2 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded text-neutral-700 dark:text-neutral-300 font-mono text-xs max-h-32 overflow-y-auto">
                      {error.stack}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="font-medium text-neutral-600 dark:text-neutral-400">时间：</span>
                    <span className="text-neutral-700 dark:text-neutral-300 ml-1">
                      {new Date().toLocaleString()}
                    </span>
                  </div>
                  <div>
                    <span className="font-medium text-neutral-600 dark:text-neutral-400">页面：</span>
                    <span className="text-neutral-700 dark:text-neutral-300 ml-1 truncate block">
                      {window.location.href}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 用户提示 */}
      <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-4">
        <p>新闻加载失败的常见原因：</p>
        <ul className="mt-2 space-y-1 text-left max-w-sm mx-auto">
          <li>• 网络连接不稳定</li>
          <li>• 新闻服务器暂时不可用</li>
          <li>• 数据格式发生变化</li>
          <li>• 浏览器缓存过期</li>
        </ul>
      </div>
    </motion.div>
  )
}

export default ErrorBoundary