import { motion, AnimatePresence } from 'framer-motion'
import { useState, useEffect, useMemo } from 'react'
import { CardWrapper } from '../hooks/card'
import { RefreshButton } from './RefreshButton'
import { HorizontalScrollCards } from './HorizontalScrollCards'
import { NewsGridErrorBoundary } from './ErrorBoundary'
import sourcesMeta from '../shared/sources.json'
import { containerVariants, cardVariants } from '../utils/animations'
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

interface HottestNewsGridProps {
  className?: string
}

export function HottestNewsGrid({ className = '' }: HottestNewsGridProps) {
  const hottestIds = useMemo(() => {
    return Object.entries(sourcesMeta as Record<string, any>)
      .filter(([, v]) => v?.type === 'hottest' && !v?.redirect)
      .map(([k]) => k)
  }, [])

  const [showStats, setShowStats] = useState(true)
  const [showTopNews, setShowTopNews] = useState(true)

  // 移动端检测
  const isMobile = useIsMobile()
  const isTouchDevice = useIsTouchDevice()

  // 智能刷新管理器
  const refreshManager = useRefreshManager({
    strategy: 'smart',
    enableAutoRefresh: false,
    debounceDelay: 3000,
    throttleDelay: 2000,
    cacheTTL: 15 * 60 * 1000, // 15分钟
    maxInvisibleTime: 30 * 60 * 1000, // 30分钟
    maxBlurTime: 2 * 60 * 60 * 1000 // 2小时
  })

  // 绑定刷新函数
  const handleSmartRefresh = async () => {
    try {
      await refreshManager.refresh(async () => void 0)
    } catch (error) {
      console.error('智能刷新失败:', error)
    }
  }

  // 获取活跃的信息源
  useEntireQuery(hottestIds)

  // 获取统计信息，使用更精确的依赖项
  const stats = useMemo(() => ({
    totalSources: hottestIds.length,
    totalNews: 0,
    loadingCount: 0,
    errorCount: 0,
    lastUpdated: 0,
    topNews: [] as any[],
  }), [hottestIds])

  // 下拉刷新功能
  const { state: pullState, handlers: pullHandlers } = usePullToRefresh({
    onRefresh: handleSmartRefresh,
    disabled: !isMobile || !isTouchDevice
  })

  // 容器引用
  const { containerRef } = useInfiniteScroll({
    onLoadMore: () => { }, // 最热界面不需要无限滚动
    hasMore: false,
    disabled: true // 禁用无限滚动
  })

  const handleRefreshAll = async () => {
    await handleSmartRefresh()
  }

  // 首次加载状态
  const isLoading = hottestIds.length === 0

  if (isLoading) {
    return (
      <div className={`flex justify-center items-center py-20 ${className}`}>
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-neutral-500 dark:text-neutral-400">正在加载热点新闻...</p>
        </div>
      </div>
    )
  }

  if (hottestIds.length === 0) {
    return (
      <div className={`text-center py-20 ${className}`}>
        <div className="text-6xl mb-4">🔥</div>
        <h3 className="text-xl font-semibold mb-2">暂无热点信息源</h3>
        <p className="text-neutral-500 dark:text-neutral-400 mb-6">
          请在设置中启用您感兴趣的热点信息源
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
                {pullState.shouldRefresh ? '释放刷新全部热点' : '下拉刷新全部热点'}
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
          <h2 className={`
            font-semibold text-base
            ${isMobile ? 'text-lg' : 'text-xl'}
          `}>
            🔥 全网热点
          </h2>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
            {stats.totalSources} 个热点源 • {stats.totalNews} 条热点新闻
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isMobile && (
            <>
              <button
                onClick={() => setShowTopNews(!showTopNews)}
                className="w-8 h-8 rounded-full bg-base/80 backdrop-blur-sm flex items-center justify-center hover:bg-base transition-all duration-200"
                title="热门排行"
              >
                <i className="i-ph:fire-duotone text-base"></i>
              </button>
              <button
                onClick={() => setShowStats(!showStats)}
                className="w-8 h-8 rounded-full bg-base/80 backdrop-blur-sm flex items-center justify-center hover:bg-base transition-all duration-200"
                title="显示统计"
              >
                <i className="i-ph:chart-bar-duotone text-base"></i>
              </button>
            </>
          )}
          <RefreshButton
            onRefresh={handleRefreshAll}
            isLoading={refreshManager.isRefreshing}
            className={isMobile ? 'w-8 h-8' : 'w-10 h-10'}
          />
          {/* 刷新状态指示器 */}
          {(refreshManager.isRefreshing || refreshManager.lastRefreshTime > 0) && (
            <div className="flex items-center gap-2">
              {refreshManager.isRefreshing && (
                <div className="w-2 h-2 bg-purple-500 rounded-full animate-pulse"></div>
              )}
              {!refreshManager.isRefreshing && refreshManager.lastRefreshTime > 0 && (
                <div
                  className="w-2 h-2 bg-green-500 rounded-full"
                  title={`最后刷新: ${new Date(refreshManager.lastRefreshTime).toLocaleTimeString()}`}
                ></div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 热点排行榜 */}
      {stats.topNews && stats.topNews.length > 0 && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          className="mb-6 bg-gradient-to-r from-red-50 to-orange-50 dark:from-red-900/20 dark:to-orange-900/20 rounded-xl border border-red-200 dark:border-red-800 overflow-hidden"
        >
          {/* 可点击的标题区域 */}
          <motion.button
            className="w-full p-4 flex items-center justify-between text-left hover:bg-white/10 dark:hover:bg-black/10 transition-colors duration-200"
            onClick={() => setShowTopNews(!showTopNews)}
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.99 }}
          >
            <h3 className="text-lg font-semibold text-red-600 dark:text-red-400 flex items-center gap-2">
              <motion.i
                className="i-ph:fire-duotone"
                animate={{ rotate: showTopNews ? 360 : 0 }}
                transition={{ duration: 0.3 }}
              ></motion.i>
              实时热点TOP5
              <motion.span
                key={`count-${stats.topNews.length}`}
                className="text-sm bg-red-500 text-white px-2 py-1 rounded-full ml-2 inline-flex items-center justify-center min-w-[20px]"
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.3, type: 'spring' }}
              >
                {stats.topNews.length}
              </motion.span>
            </h3>
            <motion.i
              className={`i-ph:${showTopNews ? 'caret-up' : 'caret-down'}-duotone text-red-600 dark:text-red-400`}
              animate={{ rotate: showTopNews ? 180 : 0 }}
              transition={{ duration: 0.3 }}
            ></motion.i>
          </motion.button>

          {/* 可折叠的内容区域 */}
          <AnimatePresence>
            {showTopNews && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.3, ease: 'easeInOut' }}
                className="overflow-hidden"
              >
                <div className="px-4 pb-4">
                  <div className="space-y-2">
                    <AnimatePresence mode="popLayout">
                      {stats.topNews.map((news, index) => (
                        <motion.div
                          key={`${news.source}-${news.id}-${news.publishTime || index}`}
                          initial={{ opacity: 0, x: -20, height: 0 }}
                          animate={{ opacity: 1, x: 0, height: 'auto' }}
                          exit={{ opacity: 0, x: 20, height: 0 }}
                          transition={{
                            duration: 0.3,
                            delay: Math.min(index * 0.05, 0.15),
                            layout: { duration: 0.3 }
                          }}
                          layout
                          className="flex items-center gap-3 p-2 bg-white/50 dark:bg-black/20 rounded-lg"
                        >
                          <div className={`
                            w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold
                            ${index === 0 ? 'bg-red-500 text-white' :
                              index === 1 ? 'bg-orange-500 text-white' :
                                index === 2 ? 'bg-yellow-500 text-white' :
                                  'bg-neutral-200 dark:bg-neutral-700 text-neutral-700 dark:text-neutral-300'}
                          `}>
                            {index + 1}
                          </div>
                          <div className="flex-1 min-w-0">
                            <a
                              href={news.url}
                              target="_blank"
                              className="block text-sm font-medium hover:text-primary transition-colors truncate"
                              title={news.title}
                            >
                              {news.title}
                            </a>
                            <div className="text-xs text-neutral-500 dark:text-neutral-400">
                              {news.source} • {news.hotRank && `热度: ${news.hotRank}`}
                            </div>
                          </div>
                        </motion.div>
                      ))}
                    </AnimatePresence>
                  </div>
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
              <div className="text-2xl font-bold text-red-500">{stats.totalSources}</div>
              <div className="text-xs text-neutral-500 dark:text-neutral-400">热点源</div>
            </div>
            <div>
              <div className="text-2xl font-bold text-orange-500">{stats.totalNews}</div>
              <div className="text-xs text-neutral-500 dark:text-neutral-400">热点数</div>
            </div>
            <div>
              <div className="text-2xl font-bold text-blue-500">{stats.loadingCount}</div>
              <div className="text-xs text-neutral-500 dark:text-neutral-400">更新中</div>
            </div>
            <div>
              <div className="text-2xl font-bold text-green-500">{stats.totalSources - stats.errorCount}</div>
              <div className="text-xs text-neutral-500 dark:text-neutral-400">正常</div>
            </div>
          </div>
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
              {hottestIds.map((id) => (
                <CardWrapper key={`hottest-source-${id}`} id={id} />
              ))}
            </HorizontalScrollCards>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {hottestIds.map((id) => (
                <CardWrapper key={`hottest-source-${id}`} id={id} />
              ))}
            </div>
          )}
        </NewsGridErrorBoundary>
      </div>

      {/* 底部提示 */}
      <div className={`${
          'text-center mt-6 sm:mt-8'
        } text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 ${isMobile ? 'px-4 pb-4' : ''}`}>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2">
          <span>🔥 热点源自动聚合并实时更新</span>
        </div>
        {stats.lastUpdated > 0 && (
          <div className="mt-2">
            最后更新: {new Date(stats.lastUpdated).toLocaleString()}
          </div>
        )}
      </div>
    </div>
  )
}

// 格式化更新时间
