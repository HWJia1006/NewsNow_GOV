import { motion } from 'framer-motion'
import { useState, useEffect, useMemo } from 'react'
import { NewsCardNewsNow } from './NewsCardNewsNow'
import { SourceCard } from './SourceCard'
import { RefreshButton } from './RefreshButton'
import { NewsGridErrorBoundary } from './ErrorBoundary'
import { fetchHottestNews, type NewsItem, type NewsResponse } from '../api/news'
import { containerVariants, cardVariants } from '../utils/animations'
import { usePullToRefresh } from '../hooks/usePullToRefresh'
import { useInfiniteScroll } from '../hooks/useInfiniteScroll'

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

interface NewsGridNewsNowProps {
  className?: string
  useSourceCardLayout?: boolean // 新增：是否使用信息源卡片布局
}

export function NewsGridNewsNow({ className = '', useSourceCardLayout = true }: NewsGridNewsNowProps) {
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
  const [initialized, setInitialized] = useState(false) // 添加初始化标记

  // 移动端检测
  const isMobile = useIsMobile()
  const isTouchDevice = useIsTouchDevice()

  // 按信息源分组新闻
  const groupedNews = useMemo(() => {
    if (!useSourceCardLayout) return null

    const groups = newsItems.reduce((acc, item) => {
      const source = item.source || '未知来源'
      if (!acc[source]) {
        acc[source] = []
      }
      acc[source].push(item)
      return acc
    }, {} as Record<string, NewsItem[]>)

    // 转换为数组并按新闻数量排序
    return Object.entries(groups).map(([source, items]) => ({
      source,
      items,
      count: items.length
    })).sort((a, b) => b.count - a.count)
  }, [newsItems, useSourceCardLayout])

  // 移动端调整每页显示数量
  const mobileLimit = isMobile ? 8 : 20

  const loadNews = async (page: number = 1, isRefresh: boolean = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true)
      } else if (page === 1 && !initialized) {
        setLoading(true)
      }

      setError(null)

      // 使用移动端优化的limit
      const currentLimit = isMobile && page > 1 ? mobileLimit : pagination.limit
      const response: NewsResponse = await fetchHottestNews(page, currentLimit)

      if (response.code === 0 && response.data) {
        let updatedNewsItems: NewsItem[]

        if (page === 1) {
          updatedNewsItems = response.data
          setNewsItems(response.data)
        } else {
          updatedNewsItems = [...newsItems, ...response.data]
          setNewsItems(updatedNewsItems)
        }

        const updatedPagination = {
          page: response.meta.page,
          limit: response.meta.limit,
          total: response.meta.total,
          totalPage: response.meta.totalPage
        }

        setPagination(updatedPagination)

        // 缓存数据到localStorage（仅在刷新时，不是加载更多时）
        if (page === 1) {
          try {
            const cacheData = {
              newsItems: updatedNewsItems,
              pagination: updatedPagination,
              timestamp: Date.now()
            }
            localStorage.setItem('newsnow-cache', JSON.stringify(cacheData))
            console.log('📦 [NewsGrid] 数据已缓存到本地存储')
          } catch (cacheError) {
            console.warn('📦 [NewsGrid] 缓存数据失败:', cacheError)
          }
        }

        // 标记为已初始化
        if (!initialized) {
          setInitialized(true)
        }
      } else {
        throw new Error(response.message || '获取新闻失败')
      }
    } catch (err) {
      console.error('加载新闻失败:', err)
      setError(err instanceof Error ? err.message : '加载新闻失败')

      // 如果是首次加载失败，尝试从缓存恢复数据
      if (!initialized && page === 1) {
        try {
          const cachedData = localStorage.getItem('newsnow-cache')
          if (cachedData) {
            const { newsItems: cachedNewsItems, pagination: cachedPagination, timestamp } = JSON.parse(cachedData)
            const cacheAge = Date.now() - timestamp

            // 如果缓存时间在5分钟内，使用缓存数据
            if (cacheAge < 5 * 60 * 1000 && cachedNewsItems?.length > 0) {
              setNewsItems(cachedNewsItems)
              setPagination(cachedPagination)
              setInitialized(true)
              setError(null)
              console.log('📦 [NewsGrid] 从缓存恢复数据，缓存年龄:', Math.round(cacheAge / 1000), '秒')
              return
            }
          }
        } catch (cacheError) {
          console.warn('📦 [NewsGrid] 从缓存恢复数据失败:', cacheError)
        }
      }
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  // 下拉刷新功能
  const { state: pullState, handlers: pullHandlers } = usePullToRefresh({
    onRefresh: async () => {
      // 不要直接清空数组，让新的数据自然替换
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
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    )
  }

  if (error && newsItems.length === 0) {
    return (
      <div className={`text-center py-20 ${className}`}>
        <div className="text-primary mb-4">{error}</div>
        <button
          onClick={handleRefresh}
          className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors"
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
                {pullState.shouldRefresh ? '释放刷新' : '下拉刷新'}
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
            热点新闻
          </h2>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
            共 {pagination.total} 条新闻
          </p>
        </div>
        <RefreshButton
          onRefresh={handleRefresh}
          isLoading={refreshing}
          className={isMobile ? 'w-8 h-8' : 'w-10 h-10'}
        />
      </div>

      {/* 新闻内容区域 */}
      <div
        ref={containerRef}
        className={`
          ${isMobile && isTouchDevice ? 'overflow-y-auto' : ''}
          ${isMobile ? 'max-h-[70vh]' : ''}
        `}
        {...pullHandlers}
      >
        <NewsGridErrorBoundary>
          {useSourceCardLayout ? (
            // 信息源卡片布局
            <motion.div
              className="
                grid grid-cols-1 gap-4
                sm:grid-cols-2
                lg:grid-cols-3
                xl:grid-cols-4
                2xl:grid-cols-5
              "
              variants={containerVariants}
              initial="hidden"
              animate="visible"
            >
              {groupedNews?.map((group, index) => (
                <motion.div
                  key={`source-${group.source}-${group.items.length}`}
                  variants={cardVariants}
                  transition={{ delay: index * 0.05 }}
                >
                  <SourceCard
                    source={group.source}
                    newsItems={group.items}
                    updateTime={`${group.count}条新闻`}
                    onRefresh={handleRefresh}
                    draggable={!isMobile}
                  />
                </motion.div>
              ))}
            </motion.div>
          ) : (
            // 原有的NewsNow风格网格布局
            <motion.div
              className="
                grid grid-cols-1 gap-4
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
                  key={`news-${item.id}-${item.publishTime || index}`}
                  variants={cardVariants}
                  transition={{ delay: index * 0.05 }}
                  className="h-[500px]"
                >
                  <NewsCardNewsNow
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
          )}
        </NewsGridErrorBoundary>
      </div>

      {/* 加载更多按钮 */}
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
              bg-primary text-white rounded-lg
              hover:bg-primary/90 disabled:bg-neutral-400 disabled:cursor-not-allowed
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
            <div className="animate-spin w-4 h-4 border-2 border-primary border-t-transparent rounded-full"></div>
            <span className="text-sm text-neutral-500 dark:text-neutral-400">加载中...</span>
          </div>
        </div>
      )}

      {/* 数据统计 */}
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
          </div>
        </div>
      )}
    </div>
  )
}