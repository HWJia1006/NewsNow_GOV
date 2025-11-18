import { motion } from 'framer-motion'
import { useState, useEffect } from 'react'
import { NewsCard } from './NewsCard'
import { RefreshButton } from './RefreshButton'
import { fetchHottestNews, type NewsItem, type NewsResponse } from '../api/news'
import { containerVariants, cardVariants } from '../utils/animations'
import { usePullToRefresh } from '../hooks/usePullToRefresh'
import { useInfiniteScroll } from '../hooks/useInfiniteScroll'

// 自定义Hook：检测移动设备
const useIsMobile = () => {
  const [isMobile, setIsMobile] = useState(false)

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 640) // sm breakpoint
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

interface NewsGridProps {
  className?: string
}

export function NewsGrid({ className = '' }: NewsGridProps) {
  const [newsItems, setNewsItems] = useState<NewsItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    totalPage: 0
  })

  // 移动端检测
  const isMobile = useIsMobile()
  const isTouchDevice = useIsTouchDevice()

  // 移动端调整每页显示数量
  const mobileLimit = isMobile ? 10 : 20

  // 检测是否为平板设备
  const isTablet = typeof window !== 'undefined' && window.innerWidth >= 768 && window.innerWidth < 1024

  const loadNews = async (page: number = 1, isRefresh: boolean = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true)
      } else if (page === 1) {
        setLoading(true)
      }

      setError(null)

      // 使用移动端优化的limit
      const currentLimit = isMobile && page > 1 ? mobileLimit : pagination.limit
      const response: NewsResponse = await fetchHottestNews(page, currentLimit)

      if (response.code === 0 && response.data) {
        if (page === 1) {
          setNewsItems(response.data)
        } else {
          setNewsItems(prev => [...prev, ...response.data])
        }

        setPagination({
          page: response.meta.page,
          limit: response.meta.limit,
          total: response.meta.total,
          totalPage: response.meta.totalPage
        })
      } else {
        throw new Error(response.message || '获取新闻失败')
      }
    } catch (err) {
      console.error('加载新闻失败:', err)
      setError(err instanceof Error ? err.message : '加载新闻失败')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  // 下拉刷新功能
  const { state: pullState, handlers: pullHandlers } = usePullToRefresh({
    onRefresh: async () => {
      setNewsItems([])
      await loadNews(1, true)
    },
    disabled: !isMobile || !isTouchDevice
  })

  // 无限滚动功能
  const { containerRef, isLoading: isInfiniteLoading } = useInfiniteScroll({
    onLoadMore: async () => {
      if (!loading && !refreshing && pagination.page < pagination.totalPage) {
        await loadNews(pagination.page + 1)
      }
    },
    hasMore: pagination.page < pagination.totalPage,
    disabled: !isMobile || !isTouchDevice
  })

  const handleRefresh = () => {
    setNewsItems([])
    loadNews(1, true)
  }

  const handleLoadMore = () => {
    if (pagination.page < pagination.totalPage && !loading && !refreshing) {
      loadNews(pagination.page + 1)
    }
  }

  useEffect(() => {
    loadNews()
  }, [])

  if (loading && newsItems.length === 0) {
    return (
      <div className={`flex justify-center items-center py-20 ${className}`}>
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-red-500"></div>
      </div>
    )
  }

  if (error && newsItems.length === 0) {
    return (
      <div className={`text-center py-20 ${className}`}>
        <div className="text-red-500 mb-4">{error}</div>
        <button
          onClick={handleRefresh}
          className="px-4 py-2 bg-red-500 text-white rounded-lg hover:bg-red-600 transition-colors"
        >
          重试
        </button>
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
              bg-red-50 dark:bg-red-900/20 rounded-lg mx-4
              transition-all duration-200
              ${pullState.shouldRefresh ? 'py-2 opacity-100' : 'py-1 opacity-70'}
            `}
            style={{
              transform: `translateY(${Math.max(0, pullState.pullDistance - 80)}px)`
            }}
          >
            <div className="flex items-center gap-2">
              <div className={`
                animate-spin w-4 h-4 border-2 border-red-500 border-t-transparent rounded-full
                ${pullState.shouldRefresh ? 'opacity-100' : 'opacity-0'}
              `}></div>
              <span className="text-sm text-red-600 dark:text-red-400">
                {pullState.shouldRefresh ? '释放刷新' : '下拉刷新'}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* 头部区域 - 移动端优化 */}
      <div className={`
        flex justify-between items-center mb-6
        ${isMobile ? 'mb-4' : 'mb-6'}
      `}>
        <h2 className={`
          font-semibold text-neutral-800 dark:text-neutral-200
          ${isMobile ? 'text-lg' : 'text-xl'}
        `}>
          实时热点新闻
          {isMobile && (
            <span className="text-sm text-neutral-500 dark:text-neutral-400 block mt-1">
              {isTouchDevice ? '下拉刷新' : '随时刷新'}
            </span>
          )}
        </h2>
        <RefreshButton
          onRefresh={handleRefresh}
          isLoading={refreshing}
          className={isMobile ? 'w-8 h-8' : 'w-10 h-10'}
        />
      </div>

      {/* 新闻网格容器 - 支持无限滚动 */}
      <div
        ref={containerRef}
        className={`
          ${isMobile && isTouchDevice ? 'overflow-y-auto' : ''}
          ${isMobile ? 'max-h-[70vh]' : ''}
        `}
        {...pullHandlers}
      >
        <motion.div
          className="
            grid grid-cols-1 gap-3 sm:gap-4
            sm:grid-cols-2
            lg:grid-cols-3
            xl:grid-cols-4
            2xl:grid-cols-5
          "
          variants={containerVariants}
          initial="hidden"
          animate="visible"
        >
        {newsItems.map((item, index) => (
          <motion.div
            key={item.id}
            variants={cardVariants}
            transition={{ delay: index * 0.05 }}
          >
            <NewsCard
              title={item.title}
              url={item.url}
              source={item.source}
              hotRank={item.hotRank}
              category={item.category}
              publishTime={item.publishTime}
              extra={item.extra}
              index={index}
            />
          </motion.div>
        ))}
      </motion.div>
      </div>

      {/* 加载更多按钮 - 移动端优化 */}
      {pagination.page < pagination.totalPage && (!isMobile || !isTouchDevice) && (
        <div className={`
          text-center mt-6 sm:mt-8
          ${isMobile ? 'px-4' : ''}
        `}>
          <button
            onClick={handleLoadMore}
            disabled={loading}
            className={`
              px-4 sm:px-6 py-2.5 sm:py-3
              bg-red-500 text-white rounded-lg
              hover:bg-red-600 disabled:bg-gray-400 disabled:cursor-not-allowed
              transition-all duration-200 transform active:scale-95
              ${isMobile
                ? 'text-sm w-full max-w-xs'
                : 'text-base'
              }
              ${isTouchDevice ? 'active:scale-95' : ''}
            `}
          >
            {loading ? (
              <span className="flex items-center justify-center gap-2">
                <span className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full"></span>
                加载中...
              </span>
            ) : (
              <span>
                {isMobile ? '加载更多' : `加载更多 (第 ${pagination.page + 1}/${pagination.totalPage} 页)`}
              </span>
            )}
          </button>
        </div>
      )}

      {/* 无限滚动加载指示器 */}
      {isMobile && isTouchDevice && isInfiniteLoading && (
        <div className="text-center py-4">
          <div className="flex items-center justify-center gap-2">
            <div className="animate-spin w-4 h-4 border-2 border-red-500 border-t-transparent rounded-full"></div>
            <span className="text-sm text-neutral-500 dark:text-neutral-400">加载中...</span>
          </div>
        </div>
      )}

      {/* 错误提示（非首次加载） - 移动端优化 */}
      {error && newsItems.length > 0 && (
        <div className={`
          text-center mt-4 sm:mt-6
          ${isMobile ? 'px-4' : ''}
        `}>
          <div className="text-red-500 mb-2 text-sm sm:text-base">{error}</div>
          <button
            onClick={handleRefresh}
            className={`
              px-3 sm:px-4 py-2 bg-red-500 text-white rounded-lg
              hover:bg-red-600 transition-colors
              ${isMobile ? 'text-sm' : 'text-base'}
            `}
          >
            刷新重试
          </button>
        </div>
      )}

      {/* 数据统计 - 移动端优化 */}
      {newsItems.length > 0 && (
        <div className={`
          text-center mt-4 sm:mt-6
          text-xs sm:text-sm text-neutral-500 dark:text-neutral-400
          ${isMobile ? 'px-4 pb-4' : ''}
        `}>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2">
            <span>已加载 {newsItems.length} 条新闻</span>
            <span className="hidden sm:inline">•</span>
            <span>总计 {pagination.total} 条</span>
            {isMobile && isTouchDevice && (
              <span className="text-xs text-neutral-400 dark:text-neutral-500 mt-1">
                {pagination.page < pagination.totalPage
                  ? '下滑自动加载更多'
                  : '已加载全部内容'
                }
              </span>
            )}
            {isMobile && !isTouchDevice && pagination.page < pagination.totalPage && (
              <span className="text-xs text-neutral-400 dark:text-neutral-500 mt-1">
                点击加载更多按钮
              </span>
            )}
          </div>
        </div>
      )}

      {/* 移动端操作提示 */}
      {isMobile && isTouchDevice && newsItems.length > 0 && (
        <div className="text-center mt-2 mb-4">
          <div className="inline-flex items-center gap-4 text-xs text-neutral-400 dark:text-neutral-500">
            <span className="flex items-center gap-1">
              <span className="i-ph:arrow-down text-xs"></span>
              下拉刷新
            </span>
            <span className="flex items-center gap-1">
              <span className="i-ph:hand-swipe text-xs"></span>
              点击新闻查看
            </span>
          </div>
        </div>
      )}
    </div>
  )
}