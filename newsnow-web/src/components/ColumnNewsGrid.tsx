import { motion } from 'framer-motion'
import { useState, useEffect, useMemo } from 'react'
import { NewsCardNewsNow } from './NewsCardNewsNow'
import { HorizontalScrollCards } from './HorizontalScrollCards'
import { SourceCard } from './SourceCard'
import { RefreshButton } from './RefreshButton'
import type { NewsItem } from '../api/news'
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

interface ColumnNewsGridProps {
  newsItems: NewsItem[]
  loading: boolean
  error: string | null
  pagination: {
    page: number
    limit: number
    total: number
    totalPage: number
  }
  onRefresh: () => void
  onLoadMore: () => void
  className?: string
  title?: string
  useSourceCardLayout?: boolean // 新增：是否使用信息源卡片布局
}

export function ColumnNewsGrid({
  newsItems,
  loading,
  error,
  pagination,
  onRefresh,
  onLoadMore,
  className = '',
  title = '栏目新闻',
  useSourceCardLayout = false // 默认使用原有布局
}: ColumnNewsGridProps) {
  const [refreshing, setRefreshing] = useState(false)

  // 移动端检测
  const isMobile = useIsMobile()
  const isTouchDevice = useIsTouchDevice()

  // 按信息源分组新闻 - 使用稳定的结构避免重新渲染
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

    // 转换为数组并按新闻数量排序，保持source稳定性
    return Object.entries(groups)
      .map(([source, items]) => ({
        id: `source-${source}`, // 稳定的ID
        source,
        items,
        count: items.length,
        key: source // 稳定的key
      }))
      .sort((a, b) => b.count - a.count)
  }, [newsItems, useSourceCardLayout])

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await onRefresh()
    } finally {
      setRefreshing(false)
    }
  }

  // 下拉刷新功能
  const { state: pullState, handlers: pullHandlers } = usePullToRefresh({
    onRefresh: handleRefresh,
    disabled: !isMobile || !isTouchDevice
  })

  // 无限滚动功能
  const { containerRef, isLoading: isInfiniteLoading } = useInfiniteScroll({
    onLoadMore: onLoadMore,
    hasMore: pagination.page < pagination.totalPage,
    disabled: !isMobile || !isTouchDevice
  })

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
            {title}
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
        {useSourceCardLayout ? (
          isMobile ? (
            <HorizontalScrollCards gap={16} showNavButtons={!isMobile} showIndicators={true} autoScroll={false} className="pb-4">
              {groupedNews?.map((group) => (
                <SourceCard
                  key={group.key}
                  source={group.source}
                  newsItems={group.items}
                  updateTime={`${group.count}条新闻`}
                  onRefresh={async () => { await onRefresh() }}
                  draggable={false}
                />
              ))}
            </HorizontalScrollCards>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {groupedNews?.map((group) => (
                <div key={group.key}>
                <SourceCard
                  source={group.source}
                  newsItems={group.items}
                  updateTime={`${group.count}条新闻`}
                  onRefresh={async () => { await onRefresh() }}
                  draggable={false}
                />
                </div>
              ))}
            </div>
          )
        ) : (
          // 原有的NewsNow风格网格布局
          <motion.div
            className="
              grid grid-cols-1 gap-4
              sm:grid-cols-2
              lg:grid-cols-3
              xl:grid-cols-4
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
      </div>

      {/* 加载更多按钮 */}
      {pagination.page < pagination.totalPage && (!isMobile || !isTouchDevice) && (
        <div className={`
          text-center mt-6 sm:mt-8
          ${isMobile ? 'px-4' : ''}
        `}>
          <button
            onClick={onLoadMore}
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
