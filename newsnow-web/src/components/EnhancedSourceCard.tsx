import { useState, useMemo, useCallback } from 'react'
import { motion } from 'framer-motion'
import type { NewsItem } from '../api/news'
import { useDraggable } from '../hooks/useDraggable'
import { useCardRefresh } from '../hooks/useCardRefresh'

interface EnhancedSourceCardProps {
  source: string
  sourceUrl?: string
  sourceIcon?: string
  updateTime?: string
  newsItems: NewsItem[]
  onRefresh?: () => Promise<void> | void
  onRefreshComplete?: () => void
  onFavorite?: () => void
  isFavorite?: boolean
  draggable?: boolean
  enabled?: boolean
  onToggleEnabled?: (enabled: boolean) => void
  // 增强配置
  enableSmartRefresh?: boolean
  refreshInterval?: number
  enableCache?: boolean
  maxRetries?: number
  showRefreshProgress?: boolean
  // 错误处理
  onRetry?: () => void
  maxRetryAttempts?: number
}

export function EnhancedSourceCard({
  source,
  sourceUrl = '#',
  sourceIcon,
  updateTime = '刚刚更新',
  newsItems,
  onRefresh,
  onRefreshComplete,
  onFavorite,
  isFavorite = false,
  draggable = true,
  enabled = true,
  onToggleEnabled,
  enableSmartRefresh = true,
  refreshInterval = 5 * 60 * 1000, // 5分钟
  enableCache = true,
  maxRetries = 3,
  showRefreshProgress = true,
  onRetry,
  maxRetryAttempts = 3
}: EnhancedSourceCardProps) {
  // 卡片刷新管理
  const cardRefresh = useCardRefresh(
    {
      cardId: source,
      enableAutoRefresh: enableSmartRefresh && enabled,
      refreshInterval,
      enableCache,
      maxRetries,
      showProgress: showRefreshProgress,
      retryDelay: 3000
    },
    onRefresh as (() => Promise<void>) | undefined
  )

  // 内部状态
  const [retryCount, setRetryCount] = useState(0)

  // 拖拽功能
  const { elementRef, isDragging } = useDraggable({
    disabled: !draggable,
    onDragStart: (e) => {
      console.log(`开始拖拽 ${source} 卡片`)
    },
    onDragEnd: (e) => {
      console.log(`结束拖拽 ${source} 卡片`)
    }
  })

  // 处理刷新
  const handleRefresh = useCallback(async () => {
    try {
      await cardRefresh.refresh()
      onRefreshComplete?.()
      setRetryCount(0) // 重置重试计数
    } catch (error) {
      console.error(`${source} 刷新失败:`, error)
    }
  }, [cardRefresh, onRefreshComplete, source])

  // 处理重试
  const handleRetry = useCallback(() => {
    if (retryCount < maxRetryAttempts) {
      setRetryCount(prev => prev + 1)
      handleRefresh()
    } else {
      // 超过最大重试次数，调用外部重试处理
      onRetry?.()
      setRetryCount(0)
    }
  }, [retryCount, maxRetryAttempts, handleRefresh, onRetry])

  // 处理启用/禁用
  const handleToggleEnabled = useCallback(() => {
    const newEnabled = !enabled
    cardRefresh.setEnabled(newEnabled)
    onToggleEnabled?.(newEnabled)
  }, [enabled, cardRefresh, onToggleEnabled])

  // 重置错误状态
  const handleResetError = useCallback(() => {
    cardRefresh.resetError()
    setRetryCount(0)
  }, [cardRefresh])

  // 根据信息源名称选择颜色主题
  const getColorTheme = (sourceName: string) => {
    const colorThemes = [
      'sprinkle-blue bg-blue bg-op-40!',
      'sprinkle-red bg-red bg-op-40!',
      'sprinkle-emerald bg-emerald bg-op-40!',
      'sprinkle-indigo bg-indigo bg-op-40!',
      'sprinkle-orange bg-orange bg-op-40!',
      'sprinkle-teal bg-teal bg-op-40!',
      'sprinkle-slate bg-slate bg-op-40!',
      'sprinkle-green bg-green bg-op-40!',
      'sprinkle-gray bg-gray bg-op-40!'
    ]

    const exactMatches: Record<string, string> = {
      '知乎': 'sprinkle-blue bg-blue bg-op-40!',
      '微博': 'sprinkle-red bg-red bg-op-40!',
      'B站': 'sprinkle-emerald bg-emerald bg-op-40!',
      '哔哩哔哩': 'sprinkle-emerald bg-emerald bg-op-40!',
      '抖音': 'sprinkle-indigo bg-indigo bg-op-40!',
      '小红书': 'sprinkle-orange bg-orange bg-op-40!',
      '澎湃新闻': 'sprinkle-teal bg-teal bg-op-40!',
      '澎湃': 'sprinkle-teal bg-teal bg-op-40!',
      '新浪': 'sprinkle-slate bg-slate bg-op-40!',
      '新浪新闻': 'sprinkle-slate bg-slate bg-op-40!',
      '腾讯': 'sprinkle-green bg-green bg-op-40!',
      '腾讯新闻': 'sprinkle-green bg-green bg-op-40!',
      '网易': 'sprinkle-gray bg-gray bg-op-40!',
      '网易新闻': 'sprinkle-gray bg-gray bg-op-40!',
      '掘金': 'sprinkle-blue bg-blue bg-op-40!',
      'CSDN': 'sprinkle-blue bg-blue bg-op-40!',
      'csdn': 'sprinkle-blue bg-blue bg-op-40!',
      'IT之家': 'sprinkle-orange bg-orange bg-op-40!',
      'ithome': 'sprinkle-orange bg-orange bg-op-40!',
      '今日头条': 'sprinkle-red bg-red bg-op-40!',
      'toutiao': 'sprinkle-red bg-red bg-op-40!',
      'test': 'sprinkle-blue bg-blue bg-op-40!',
      'weibo': 'sprinkle-red bg-red bg-op-40!',
      'zhihu': 'sprinkle-blue bg-blue bg-op-40!',
      'tech': 'sprinkle-blue bg-blue bg-op-40!',
      '科技': 'sprinkle-blue bg-blue bg-op-40!'
    }

    if (exactMatches[sourceName]) {
      return exactMatches[sourceName]
    }

    for (const [key, theme] of Object.entries(exactMatches)) {
      if (sourceName.includes(key) || key.includes(sourceName)) {
        return theme
      }
    }

    const hash = sourceName.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0)
    return colorThemes[Math.abs(hash) % colorThemes.length]
  }

  const colorTheme = useMemo(() => {
    const theme = getColorTheme(source)
    console.log(`🎨 [EnhancedSourceCard] 信息源: "${source}" -> 颜色主题: "${theme}"`)
    return theme
  }, [source])

  // 格式化上次刷新时间
  const formatLastRefreshTime = useCallback((timestamp: number) => {
    const now = Date.now()
    const diff = now - timestamp

    if (diff < 30 * 1000) return '刚刚刷新'
    if (diff < 60 * 1000) return '1分钟前刷新'
    if (diff < 5 * 60 * 1000) return `${Math.floor(diff / (60 * 1000))}分钟前刷新`
    if (diff < 60 * 60 * 1000) return `${Math.floor(diff / (60 * 60 * 1000))}小时前刷新`
    return new Date(timestamp).toLocaleString()
  }, [])

  return (
    <motion.div
      ref={elementRef}
      className={`flex flex-col h-500px rounded-2xl p-4 transition-all cursor-default ${colorTheme} ${
        isDragging ? 'cursor-grabbing opacity-80 scale-105' : ''
      } ${draggable ? 'hover:cursor-grab' : ''} ${
        !cardRefresh.enabled ? 'opacity-60 grayscale' : ''
      } ${
        cardRefresh.hasError ? 'border-red-300 dark:border-red-700' : ''
      }`}
      style={{
        transformOrigin: '50% 50%',
        maxHeight: '500px',
        overflow: 'hidden',
        backgroundColor: cardRefresh.hasError
          ? 'rgba(239, 68, 68, 0.1)'
          : 'rgba(59, 130, 246, 0.1)',
        backgroundImage: cardRefresh.hasError
          ? 'radial-gradient(ellipse 80% 80% at 50% -30%, rgba(239, 68, 68, 0.2), transparent)'
          : 'radial-gradient(ellipse 80% 80% at 50% -30%, rgba(59, 130, 246, 0.2), transparent)',
        border: cardRefresh.hasError
          ? '1px solid rgba(239, 68, 68, 0.3)'
          : '1px solid rgba(59, 130, 246, 0.2)'
      }}
      draggable={draggable}
      layout
      layoutId={`enhanced-card-${source}`}
      initial={false}
      animate={false}
    >
      {/* 头部区域 */}
      <div className="flex justify-between mx-2 mt-0 mb-2 items-center flex-shrink-0">
        <div className="flex gap-2 items-center">
          <a
            className="w-8 h-8 rounded-full bg-cover flex-shrink-0"
            target="_blank"
            href={sourceUrl}
            style={sourceIcon ? { backgroundImage: `url("${sourceIcon}")` } : {}}
            title={source}
          >
            {!sourceIcon && (
              <div className="w-full h-full rounded-full bg-gradient-to-br from-blue-400 to-purple-500 flex items-center justify-center text-white text-sm font-bold">
                {source.charAt(0)}
              </div>
            )}
          </a>
          <span className="flex flex-col min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <span className="text-xl font-bold truncate">{source}</span>

              {/* 状态指示器 */}
              {cardRefresh.hasError && (
                <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" title="加载错误"></span>
              )}
              {cardRefresh.isRefreshing && (
                <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" title="正在刷新"></span>
              )}
              {enableSmartRefresh && cardRefresh.enabled && !cardRefresh.isRefreshing && (
                <span className="w-2 h-2 rounded-full bg-green-500" title="智能刷新已启用"></span>
              )}
            </span>

            <span className="text-xs opacity-70">
              {updateTime}
              {cardRefresh.lastRefreshTime > 0 && (
                <span className="ml-1">• {formatLastRefreshTime(cardRefresh.lastRefreshTime)}</span>
              )}
            </span>

            {/* 错误消息 */}
            {cardRefresh.hasError && cardRefresh.errorMessage && (
              <span className="text-xs text-red-500 dark:text-red-400 truncate" title={cardRefresh.errorMessage}>
                {cardRefresh.errorMessage}
              </span>
            )}

            {/* 刷新进度 */}
            {showRefreshProgress && cardRefresh.isRefreshing && cardRefresh.refreshProgress > 0 && (
              <div className="w-full bg-gray-200 rounded-full h-1 mt-1">
                <motion.div
                  className="bg-blue-500 h-1 rounded-full"
                  style={{ width: `${cardRefresh.refreshProgress}%` }}
                  initial={{ width: 0 }}
                  animate={{ width: `${cardRefresh.refreshProgress}%` }}
                  transition={{ duration: 0.3 }}
                />
              </div>
            )}
          </span>
        </div>

        <div className="flex gap-2 text-lg flex-shrink-0">
          {onToggleEnabled && (
            <button
              type="button"
              className={`w-8 h-8 rounded-full bg-base/80 backdrop-blur-sm flex items-center justify-center hover:bg-base transition-all duration-200 ${
                cardRefresh.enabled ? 'text-green-500' : 'text-gray-400'
              }`}
              onClick={handleToggleEnabled}
              title={cardRefresh.enabled ? '禁用信息源' : '启用信息源'}
            >
              <i className={`text-base ${cardRefresh.enabled ? 'i-ph:power-duotone' : 'i-ph:power-bold'}`}></i>
            </button>
          )}

          <button
            type="button"
            className={`w-8 h-8 rounded-full bg-base/80 backdrop-blur-sm flex items-center justify-center hover:bg-base transition-all duration-200 ${
              cardRefresh.isRefreshing ? 'animate-spin' : ''
            }`}
            onClick={handleRefresh}
            disabled={cardRefresh.isRefreshing || !cardRefresh.enabled}
            title="刷新"
          >
            <i className={`text-base ${
              cardRefresh.isRefreshing
                ? 'i-ph:circle-dashed-duotone'
                : 'i-ph:arrow-counter-clockwise-duotone'
            }`}></i>
          </button>

          {cardRefresh.hasError && (
            <button
              type="button"
              className="w-8 h-8 rounded-full bg-base/80 backdrop-blur-sm flex items-center justify-center hover:bg-base transition-all duration-200 text-red-500"
              onClick={handleResetError}
              title="清除错误"
            >
              <i className="i-ph:x-circle-duotone text-base"></i>
            </button>
          )}

          {onFavorite && (
            <button
              type="button"
              className={`w-8 h-8 rounded-full bg-base/80 backdrop-blur-sm flex items-center justify-center hover:bg-base transition-all duration-200 ${
                isFavorite ? 'text-yellow-500' : 'text-current'
              }`}
              onClick={onFavorite}
              title={isFavorite ? '取消收藏' : '收藏'}
            >
              <i className={`text-base ${isFavorite ? 'i-ph:star-fill' : 'i-ph:star-duotone'}`}></i>
            </button>
          )}

          {draggable && (
            <div className="w-8 h-8 rounded-full bg-base/80 backdrop-blur-sm flex items-center justify-center cursor-grab active:cursor-grabbing text-current" title="拖拽">
              <i className="i-ph:dots-six-vertical-duotone text-base"></i>
            </div>
          )}
        </div>
      </div>

      {/* 新闻列表区域 */}
      <div className={`flex-1 overflow-y-auto rounded-2xl bg-base bg-op-70! backdrop-blur-5 ${
        cardRefresh.isRefreshing ? 'animate-pulse' : ''
      } ${!cardRefresh.enabled ? 'pointer-events-none' : ''}`}
        style={{
          scrollbarWidth: 'thin',
          scrollbarColor: 'rgba(0, 0, 0, 0.2) transparent',
          WebkitOverflowScrolling: 'touch',
          overscrollBehavior: 'contain'
        }}
        onTouchStart={(e) => e.stopPropagation()}
        onTouchMove={(e) => {
          const touch = e.touches[0]
          const element = e.currentTarget
          const { scrollTop, scrollHeight, clientHeight } = element
          const isScrollable = scrollHeight > clientHeight

          if (isScrollable) {
            const startY = touch.clientY
            const currentScrollTop = scrollTop

            if ((currentScrollTop <= 0 && touch.clientY > startY) ||
                (currentScrollTop >= scrollHeight - clientHeight && touch.clientY < startY)) {
              return
            }

            e.stopPropagation()
          }
        }}
      >
        <div className="p-2">
          <div className={`transition-opacity-500 ${cardRefresh.isRefreshing ? 'opacity-20' : ''}`}>
            {cardRefresh.hasError ? (
              // 错误状态显示
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <div className="text-4xl mb-2">🚨</div>
                <div className="text-sm text-red-500 dark:text-red-400 mb-2">
                  {cardRefresh.errorMessage || '加载失败'}
                </div>
                <div className="text-xs text-gray-500 mb-3">
                  已重试 {retryCount} / {maxRetryAttempts} 次
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={handleRetry}
                    disabled={!cardRefresh.enabled || retryCount >= maxRetryAttempts}
                    className="px-3 py-1 text-xs bg-red-500 text-white rounded hover:bg-red-600 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
                  >
                    {retryCount >= maxRetryAttempts ? '已达重试上限' : '重试'}
                  </button>
                  <button
                    onClick={handleResetError}
                    className="px-3 py-1 text-xs bg-gray-500 text-white rounded hover:bg-gray-600 transition-colors"
                  >
                    忽略
                  </button>
                </div>
              </div>
            ) : newsItems.length === 0 ? (
              // 空状态显示
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <div className="text-4xl mb-2">📭</div>
                <div className="text-sm text-neutral-500 dark:text-neutral-400">
                  {cardRefresh.enabled ? '暂无新闻' : '信息源已禁用'}
                </div>
                {cardRefresh.enabled && (
                  <button
                    onClick={handleRefresh}
                    disabled={cardRefresh.isRefreshing}
                    className="mt-2 px-3 py-1 text-xs bg-primary text-white rounded hover:bg-primary/90 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
                  >
                    刷新
                  </button>
                )}
              </div>
            ) : (
              // 正常新闻列表
              <ol className="flex flex-col gap-2">
                {newsItems.map((item, index) => (
                  <motion.a
                    key={`${source}-${item.id}-${item.publishTime || index}`}
                    href={item.url}
                    target="_blank"
                    title={item.extra || item.title}
                    className="flex gap-2 items-start relative cursor-pointer [&_*]:cursor-pointer transition-all hover:bg-neutral-400/10 rounded-md pr-1 visited:text-neutral-400 transition-opacity-300 p-1"
                    layoutId={`news-${source}-${item.id}`}
                    whileHover={{ x: 4 }}
                    initial={false}
                    animate={false}
                  >
                    <span className="bg-neutral-400/10 min-w-6 flex justify-center items-center rounded-md text-sm flex-shrink-0 mt-0.5">
                      {index + 1}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="text-base leading-tight mb-1">{item.title}</div>
                      <div className="flex items-center gap-2 text-xs text-neutral-400/80">
                        {item.hotRank && (
                          <span className="truncate">{item.hotRank}</span>
                        )}
                        {item.publishTime && (
                          <span className="truncate flex-shrink-0">{item.publishTime}</span>
                        )}
                      </div>
                    </div>
                  </motion.a>
                ))}
              </ol>
            )}
          </div>
        </div>
      </div>

      {/* 底部状态栏 */}
      {(enableSmartRefresh || cardRefresh.refreshCount > 0) && (
        <div className="mt-2 px-2 py-1 bg-base/50 rounded text-xs text-center">
          {enableSmartRefresh && (
            <span className="text-green-600 dark:text-green-400">
              智能刷新 {cardRefresh.enabled ? '已启用' : '已禁用'}
            </span>
          )}
          {enableSmartRefresh && cardRefresh.refreshCount > 0 && <span className="mx-1">•</span>}
          {cardRefresh.refreshCount > 0 && (
            <span className="text-gray-600 dark:text-gray-400">
              已刷新 {cardRefresh.refreshCount} 次
            </span>
          )}
        </div>
      )}
    </motion.div>
  )
}