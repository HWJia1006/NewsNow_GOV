import { motion, AnimatePresence } from 'framer-motion'
import { useState, useEffect, useMemo, useCallback } from 'react'
import { CardWrapper } from '../hooks/card'
import { RefreshButton } from './RefreshButton'
import { HorizontalScrollCards } from './HorizontalScrollCards'
import { NewsGridErrorBoundary } from './ErrorBoundary'
import sourcesMeta from '../shared/sources.json'
import { useRealtimeManager, useRealtimeFeed } from '../hooks'
import { RealtimeFeedCard } from './RealtimeFeedCard'
import { RealtimeStatsPanel } from './RealtimeStatsPanel'
import { usePullToRefresh } from '../hooks/usePullToRefresh'
import { useInfiniteScroll } from '../hooks/useInfiniteScroll'
import { useRefreshManager } from '../hooks/useRefreshManager'
import { useEntireQuery } from '../hooks/query'

// 自定义Hook：检测移动设备
const useIsMobile = () => {
  const [isMobile, setIsMobile] = useState(false)

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 768) // md breakpoint
    }

    checkMobile()
    window.addEventListener('resize', checkMobile)
    return () => window.removeEventListener('resize', checkMobile)
  }, [])

  return isMobile
}

// 自定义Hook：检测触摸设备
const useIsTouchDevice = () => {
  const [isTouch, setIsTouch] = useState(false)

  useEffect(() => {
    const checkTouch = () => {
      setIsTouch('ontouchstart' in window || navigator.maxTouchPoints > 0)
    }

    checkTouch()
  }, [])

  return isTouch
}

interface RealtimeNewsGridProps {
  className?: string
}

export function RealtimeNewsGrid({ className = '' }: RealtimeNewsGridProps) {
  const realtimeIds = useMemo(() => {
    return Object.entries(sourcesMeta as Record<string, any>)
      .filter(([, v]) => v?.type === 'realtime' && !v?.redirect)
      .map(([k]) => k)
  }, [])

  // 创建统一的实时管理器实例，避免重复创建
  const realtimeManager = useRealtimeManager({
    enableContentGuarantee: true,
    enableSmartRefresh: true,
    enablePerformanceMonitoring: true
  })

  // 创建统一的实时流实例，重用realtimeManager
  const realtimeFeed = useRealtimeFeed({
    maxDisplayItems: 20,
    enableAutoScroll: false,
    enableNewContentNotification: true,
    enableSmartSorting: true,
    enableContentFilter: false,
    enableGrouping: false,
    enableAnimations: true
  }, realtimeManager)

  const [showStats, setShowStats] = useState(true)
  const [showLatestNews, setShowLatestNews] = useState(true)
  const [showRealtimeFeed, setShowRealtimeFeed] = useState(true) // 重新启用，现在使用统一实例
  const [showRealtimeStats, setShowRealtimeStats] = useState(false)
  const [previousLatestCount, setPreviousLatestCount] = useState(0)

  // 移动端检测
  const isMobile = useIsMobile()
  const isTouchDevice = useIsTouchDevice()

  // 刷新管理器 - 使用被动刷新+用户交互驱动策略
  const refreshManager = useRefreshManager({
    strategy: 'smart',
    enableAutoRefresh: false,
    enableFocusRefresh: false,
    enableVisibilityRefresh: false,
    refreshOnFocus: false,
    refreshOnVisible: false,
    maxInvisibleDuration: 10 * 60 * 1000,
    maxBlurDuration: 30 * 60 * 1000,
    cacheTTL: 5 * 60 * 1000,
    debounceDelay: 2000,
    throttleDelay: 1000,
    enablePowerSaving: true,
    adaptiveRefresh: false
  })

  // 获取活跃的信息源
  useEntireQuery(realtimeIds)

  // 获取统计信息
  const stats = useMemo(() => ({
    totalSources: realtimeIds.length,
    totalNews: 0,
    latestNews: [] as any[],
    loadingCount: 0,
  }), [realtimeIds])

  // 检测新内容并更新计数
  useEffect(() => {
    if (stats.latestNews.length > previousLatestCount) {
      // 有新内容
      setTimeout(() => {
        setPreviousLatestCount(stats.latestNews.length)
      }, 3000) // 3秒后清除新内容提示
    }
  }, [stats.latestNews.length, previousLatestCount])

  // 智能刷新处理函数
  const handleSmartRefreshAll = useCallback(async () => {
    await refreshManager.refresh(async () => void 0, {
      source: 'realtime_grid_manual',
      metadata: {
        sourceCount: realtimeIds.length,
        timestamp: Date.now()
      }
    })
  }, [refreshManager, realtimeIds.length])

  

  // 页面可见性和焦点变化时的自动刷新
  useEffect(() => {
    void 0
  }, [])

  // 下拉刷新功能
  const { state: pullState, handlers: pullHandlers } = usePullToRefresh({
    onRefresh: handleSmartRefreshAll,
    disabled: !isMobile || !isTouchDevice
  })

  // 容器引用
  const { containerRef } = useInfiniteScroll({
    onLoadMore: () => {}, // 实时界面不需要无限滚动
    hasMore: false,
    disabled: true // 禁用无限滚动
  })

  const handleRefreshAll = handleSmartRefreshAll

  const handleToggleSource = () => void 0

  // 首次加载状态
  const isLoading = realtimeIds.length === 0

  if (isLoading) {
    return (
      <div className={`flex justify-center items-center py-20 ${className}`}>
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-neutral-500 dark:text-neutral-400">正在加载实时新闻...</p>
        </div>
      </div>
    )
  }

  if (realtimeIds.length === 0) {
    return (
      <div className={`text-center py-20 ${className}`}>
        <div className="text-6xl mb-4">⚡</div>
        <h3 className="text-xl font-semibold mb-2">暂无实时信息源</h3>
        <p className="text-neutral-500 dark:text-neutral-400 mb-6">
          请在设置中启用您感兴趣的实时信息源
        </p>
      </div>
    )
  }

  return (
    <div className={`
      ${isMobile ? 'px-3 py-4' : 'px-4 py-6'}
      ${className}
    `}>
      {/* 下拉刷新指示器 */}
      {isMobile && isTouchDevice && (
        <div
          className={`
            relative h-0 overflow-hidden transition-all duration-200
            ${pullState.isPulling ? 'h-16' : 'h-0'}
          `}
        >
          <div
            className={`
              absolute inset-x-0 top-0 flex items-center justify-center
              bg-primary/10 backdrop-blur-sm rounded-lg mx-4
              transition-all duration-200
              ${pullState.shouldRefresh ? 'py-2 opacity-100' : 'py-1 opacity-70'}
            `}
            style={{
              transform: `translateY(${Math.max(0, pullState.pullDistance - 80)}px)`
            }}
          >
            <div className="flex items-center gap-2">
              <div className={`
                animate-spin w-4 h-4 border-2 border-primary border-t-transparent rounded-full
                ${pullState.shouldRefresh ? 'opacity-100' : 'opacity-0'}
              `}></div>
              <span className="text-sm text-primary">
                {pullState.shouldRefresh ? '释放刷新全部实时' : '下拉刷新全部实时'}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* 头部区域 */}
      <div className={`
        flex justify-between items-center mb-6
        ${isMobile ? 'mb-4' : 'mb-6'}
      `}>
        <div>
          <div className="flex items-center gap-2">
            <h2 className={`
              font-semibold text-base
              ${isMobile ? 'text-lg' : 'text-xl'}
            `}>
              ⚡ 实时动态
            </h2>
            {/* 刷新状态指示器 */}
            {refreshManager.getRefreshState().isRefreshing && (
              <motion.div
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                className="w-4 h-4 bg-blue-500 rounded-full animate-pulse"
                title="正在智能刷新..."
              />
            )}
            {/* 页面状态指示器 */}
            {!refreshManager.visibility.visible && (
              <div className="w-2 h-2 bg-orange-500 rounded-full" title="页面已隐藏" />
            )}
            {!refreshManager.focus.isFocused && refreshManager.visibility.visible && (
              <div className="w-2 h-2 bg-yellow-500 rounded-full" title="窗口失去焦点" />
            )}
          </div>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
            {stats.totalSources} 个实时源 • {stats.totalNews} 条动态
            {refreshManager.getRefreshState().lastRefresh > 0 && (
              <span className="ml-2">• 刚刚刷新</span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isMobile && (
            <>
              <button
                onClick={() => setShowLatestNews(!showLatestNews)}
                className="w-8 h-8 rounded-full bg-base/80 backdrop-blur-sm flex items-center justify-center hover:bg-base transition-all duration-200"
                title="最新动态"
              >
                <i className="i-ph:lightning-duotone text-base"></i>
              </button>
              <button
                onClick={() => setShowStats(!showStats)}
                className="w-8 h-8 rounded-full bg-base/80 backdrop-blur-sm flex items-center justify-center hover:bg-base transition-all duration-200"
                title="显示统计"
              >
                <i className="i-ph:chart-bar-duotone text-base"></i>
              </button>
              <button
                onClick={() => setShowRealtimeFeed(!showRealtimeFeed)}
                className="w-8 h-8 rounded-full bg-base/80 backdrop-blur-sm flex items-center justify-center hover:bg-base transition-all duration-200"
                title="实时流"
              >
                <i className="i-ph:stream-duotone text-base"></i>
              </button>
              <button
                onClick={() => setShowRealtimeStats(!showRealtimeStats)}
                className="w-8 h-8 rounded-full bg-base/80 backdrop-blur-sm flex items-center justify-center hover:bg-base transition-all duration-200"
                title="实时统计"
              >
                <i className="i-ph:activity-duotone text-base"></i>
              </button>
            </>
          )}
          <RefreshButton
            onRefresh={handleRefreshAll}
            isLoading={refreshManager.getRefreshState().isRefreshing}
            className={isMobile ? 'w-8 h-8' : 'w-10 h-10'}
          />
        </div>
      </div>

      {/* 最新动态 */}
      {stats.latestNews && stats.latestNews.length > 0 && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          className="mb-6 bg-gradient-to-r from-blue-50 to-cyan-50 dark:from-blue-900/20 dark:to-cyan-900/20 rounded-xl border border-blue-200 dark:border-blue-800 overflow-hidden"
        >
          {/* 可点击的标题区域 */}
          <motion.button
            className="w-full p-4 flex items-center justify-between text-left hover:bg-white/10 dark:hover:bg-black/10 transition-colors duration-200"
            onClick={() => setShowLatestNews(!showLatestNews)}
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.99 }}
          >
            <h3 className="text-lg font-semibold text-blue-600 dark:text-blue-400 flex items-center gap-2">
              <motion.i
                className="i-ph:lightning-duotone"
                animate={{ rotate: showLatestNews ? 360 : 0 }}
                transition={{ duration: 0.3 }}
              ></motion.i>
              最新动态
              {stats.latestNews.length > previousLatestCount && previousLatestCount > 0 && (
                <motion.span
                  key="new-indicator"
                  className="text-xs bg-green-500 text-white px-2 py-1 rounded-full ml-1"
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ duration: 0.3, type: 'spring' }}
                  exit={{ scale: 0, opacity: 0 }}
                >
                  NEW
                </motion.span>
              )}
              <motion.span
                key={`count-${stats.latestNews.length}`}
                className="text-sm bg-blue-500 text-white px-2 py-1 rounded-full ml-2 inline-flex items-center justify-center min-w-[20px]"
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.3, type: 'spring' }}
              >
                {stats.latestNews.length}
              </motion.span>
            </h3>
            <motion.i
              className={`i-ph:${showLatestNews ? 'caret-up' : 'caret-down'}-duotone text-blue-600 dark:text-blue-400`}
              animate={{ rotate: showLatestNews ? 180 : 0 }}
              transition={{ duration: 0.3 }}
            ></motion.i>
          </motion.button>

          {/* 可折叠的内容区域 */}
          <AnimatePresence>
            {showLatestNews && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.3, ease: 'easeInOut' }}
                className="overflow-hidden"
              >
                <div className="px-4 pb-4">
                  {/* 可拖动的最新动态列表 */}
                  <div
                    className="overflow-y-auto max-h-60 cursor-grab active:cursor-grabbing"
                    style={{
                      scrollbarWidth: 'thin',
                      scrollbarColor: 'rgba(59, 130, 246, 0.3) transparent',
                      WebkitOverflowScrolling: 'touch',
                      overscrollBehavior: 'contain'
                    }}
                    onWheel={(e) => {
                      // 增强滚动体验
                      e.currentTarget.scrollTop += e.deltaY * 0.5
                    }}
                  >
                    <div className="space-y-2 py-2">
                      <AnimatePresence mode="popLayout">
                        {stats.latestNews.map((news, index) => (
                          <motion.div
                            key={`${news.source}-${news.id}-${news.publishTime || index}`}
                            initial={{ opacity: 0, x: -20, height: 0 }}
                            animate={{ opacity: 1, x: 0, height: 'auto' }}
                            exit={{ opacity: 0, x: 20, height: 0 }}
                            transition={{
                              duration: 0.3,
                              delay: Math.min(index * 0.05, 0.2),
                              layout: { duration: 0.3 }
                            }}
                            layout
                            className="flex items-center gap-3 p-2 bg-white/50 dark:bg-black/20 rounded-lg hover:bg-white/70 dark:hover:bg-black/30 transition-colors duration-200"
                            whileHover={{ scale: 1.02, x: 4 }}
                            whileTap={{ scale: 0.98 }}
                          >
                            <motion.div
                              className="w-2 h-2 bg-blue-500 rounded-full flex-shrink-0"
                              animate={{ scale: [1, 1.2, 1] }}
                              transition={{
                                duration: 2,
                                repeat: Infinity,
                                delay: index * 0.2
                              }}
                            ></motion.div>
                            <div className="flex-1 min-w-0">
                              <motion.a
                                href={news.url}
                                target="_blank"
                                className="block text-sm font-medium hover:text-primary transition-colors truncate"
                                title={news.title}
                                whileHover={{ x: 4 }}
                                transition={{ duration: 0.2 }}
                              >
                                {news.title}
                              </motion.a>
                              <div className="text-xs text-neutral-500 dark:text-neutral-400">
                                {news.source} • {news.publishTime ? formatRelativeTime(news.publishTime) : ''}
                              </div>
                            </div>
                          </motion.div>
                        ))}
                      </AnimatePresence>
                    </div>
                  </div>

                  {/* 拖动提示 */}
                  {stats.latestNews.length > 3 && (
                    <div className="text-center text-xs text-neutral-400 dark:text-neutral-500 mt-2">
                      <i className="i-ph:hand-grab-duotone mr-1"></i>
                      可拖动查看更多
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      )}

      {/* 统计信息 */}
      {showStats && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          className="mb-6 p-4 bg-base/50 backdrop-blur-sm rounded-xl border border-neutral-200 dark:border-neutral-800"
        >
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
            <div>
              <div className="text-2xl font-bold text-blue-500">{stats.totalSources}</div>
              <div className="text-xs text-neutral-500 dark:text-neutral-400">实时源</div>
            </div>
            <div>
              <div className="text-2xl font-bold text-cyan-500">{stats.totalNews}</div>
              <div className="text-xs text-neutral-500 dark:text-neutral-400">动态数</div>
            </div>
            <div>
              <div className="text-2xl font-bold text-green-500">{stats.loadingCount}</div>
              <div className="text-xs text-neutral-500 dark:text-neutral-400">更新中</div>
            </div>
            <div>
              <div className="text-2xl font-bold text-purple-500">--</div>
              <div className="text-xs text-neutral-500 dark:text-neutral-400">平均延迟</div>
            </div>
          </div>
        </motion.div>
      )}

      {/* 智能实时流（可伸缩） */}
      <motion.div
        initial={{ opacity: 0, height: 0 }}
        animate={{ opacity: 1, height: 'auto' }}
        exit={{ opacity: 0, height: 0 }}
        className="mb-6 bg-gradient-to-r from-violet-50 to-indigo-50 dark:from-violet-900/20 dark:to-indigo-900/20 rounded-xl border border-violet-200 dark:border-violet-800 overflow-hidden"
      >
        {/* 可点击的标题区域 */}
        <motion.button
          className="w-full p-4 flex items-center justify-between text-left hover:bg-white/10 dark:hover:bg-black/10 transition-colors duration-200"
          onClick={() => setShowRealtimeFeed(!showRealtimeFeed)}
          whileHover={{ scale: 1.01 }}
          whileTap={{ scale: 0.99 }}
        >
          <h3 className="text-lg font-semibold text-violet-600 dark:text-violet-400 flex items-center gap-2">
            <motion.i
              className="i-ph:stream-duotone"
              animate={{ rotate: showRealtimeFeed ? 360 : 0 }}
              transition={{ duration: 0.3 }}
            ></motion.i>
            智能实时流
            <motion.span
              key={`count-${realtimeFeed.feedState.items.length}`}
              className="text-sm bg-violet-500 text-white px-2 py-1 rounded-full ml-2 inline-flex items-center justify-center min-w-[20px]"
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.3, type: 'spring' }}
            >
              {realtimeFeed.feedState.items.length}
            </motion.span>
          </h3>
          <motion.i
            className={`i-ph:${showRealtimeFeed ? 'caret-up' : 'caret-down'}-duotone text-violet-600 dark:text-violet-400`}
            animate={{ rotate: showRealtimeFeed ? 180 : 0 }}
            transition={{ duration: 0.3 }}
          ></motion.i>
        </motion.button>

        {/* 可折叠的内容区域 */}
        <AnimatePresence>
          {showRealtimeFeed && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.3, ease: 'easeInOut' }}
              className="overflow-hidden"
            >
              <div className="px-4 pb-4">
                <RealtimeFeedCard
                  config={{
                    title: '智能实时流',
                    showHeader: true,
                    showControls: true,
                    showStats: true,
                    enableGrouping: !isMobile,
                    enableFilter: !isMobile,
                    enableSearch: !isMobile,
                    maxHeight: isMobile ? 400 : 600,
                    theme: 'auto'
                  }}
                  feedConfig={{
                    maxDisplayItems: isMobile ? 8 : 20,
                    enableAutoScroll: false,
                    enableNewContentNotification: true,
                    enableSmartSorting: true,
                    enableContentFilter: true,
                    filterKeywords: [],
                    enableGrouping: !isMobile,
                    enableAnimations: true
                  }}
                  compact={isMobile}
                  externalRealtimeFeed={realtimeFeed}
                  onCardClick={(item) => {
                    console.log('实时流卡片点击:', item.title)
                  }}
                  onRefresh={(successCount) => {
                    console.log('实时流刷新完成:', successCount)
                  }}
                  onStateChange={(state) => {
                    console.log('实时流状态变化:', state.stats.totalItems)
                  }}
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* 实时统计面板 */}
      {showRealtimeStats && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          className="mb-6"
        >
          <RealtimeStatsPanel
            config={{
              title: '实时性能监控',
              displayMode: isMobile ? 'compact' : 'detailed',
              showPerformance: true,
              showTrends: !isMobile,
              showAnomalies: true,
              showPredictions: !isMobile,
              showHistory: false,
              refreshInterval: 5,
              maxDisplayItems: isMobile ? 5 : 10
            }}
            statsConfig={{
              updateInterval: 5000,
              enableHistoryTracking: true,
              enablePerformanceMonitoring: true,
              enableTrendAnalysis: !isMobile,
              enableAnomalyDetection: true,
              enablePrediction: !isMobile,
              predictionWindow: 30
            }}
            onStatsClick={(type, data) => {
              console.log('统计点击:', type, data)
            }}
            onAnomalyClick={(anomaly) => {
              console.log('异常点击:', anomaly)
            }}
            onExport={(data) => {
              console.log('数据导出:', data)
            }}
          />
        </motion.div>
      )}

      {/* 信息源卡片区域 */}
      <div
        ref={containerRef}
        className={`${isMobile ? 'max-h-[70vh] overflow-hidden' : ''}`}
        {...pullHandlers}
      >
        <NewsGridErrorBoundary>
          {isMobile ? (
            <HorizontalScrollCards gap={16} showNavButtons={!isMobile} showIndicators={true} autoScroll={false} className="pb-4">
              {realtimeIds.map((id) => (
                <CardWrapper key={`realtime-source-${id}`} id={id} />
              ))}
            </HorizontalScrollCards>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {realtimeIds.map((id) => (
                <CardWrapper key={`realtime-source-${id}`} id={id} />
              ))}
            </div>
          )}
        </NewsGridErrorBoundary>
      </div>

      {/* 底部提示 */}
      {realtimeIds.length > 0 && (
        <div className={`
          text-center mt-6 sm:mt-8
          text-xs sm:text-sm text-neutral-500 dark:text-neutral-400
          ${isMobile ? 'px-4 pb-4' : ''}
        `}>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2">
            <span>⚡ 每个实时源都可以独立刷新</span>
            <span className="hidden sm:inline">•</span>
            <span>支持高频自动更新</span>
          </div>
          {stats.latestNews && stats.latestNews.length > 0 && (
            <div className="mt-2">
              最新动态: {stats.latestNews.length} 条
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// 格式化更新时间
 

// 格式化相对时间（用于统计信息）
function formatRelativeTime(timestamp: number): string {
  if (timestamp === 0) return '--'

  const now = Date.now()
  const diff = now - timestamp

  if (diff < 30 * 1000) {
    return '30s'
  } else if (diff < 60 * 1000) {
    return '1m'
  } else if (diff < 5 * 60 * 1000) {
    const minutes = Math.floor(diff / (60 * 1000))
    return `${minutes}m`
  } else if (diff < 60 * 60 * 1000) {
    return '5m+'
  } else {
    return '1h+'
  }
}
