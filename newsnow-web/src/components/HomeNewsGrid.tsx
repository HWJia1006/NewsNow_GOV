import { motion, AnimatePresence } from 'framer-motion'
import { useState, useEffect, useMemo, useCallback } from 'react'
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors } from '@dnd-kit/core'
import { SortableContext, rectSortingStrategy, arrayMove, useSortable, sortableKeyboardCoordinates } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { SourceCard } from './SourceCard'
import { RefreshButton } from './RefreshButton'
import { BatchUpdateTimeDisplay } from './UpdateTimeDisplay'
import { HorizontalScrollCards } from './HorizontalScrollCards'
import { NewsGridErrorBoundary } from './ErrorBoundary'
import { useHomeNewsSources } from '../hooks/useHomeNewsSources'
import { containerVariants, cardVariants } from '../utils/animations'
import { usePullToRefresh } from '../hooks/usePullToRefresh'
import { useInfiniteScroll } from '../hooks/useInfiniteScroll'
import { useRefreshManager } from '../hooks/useRefreshManager'
import type { NewsItem } from '../api/news.test'
import { useDraggableOrder } from '../hooks/useDraggableOrder'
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

interface HomeNewsGridProps {
  className?: string
}

export function HomeNewsGrid({ className = '' }: HomeNewsGridProps) {
  const {
    sourceStates,
    globalRefreshing,
    refreshSource,
    refreshAllSources,
    toggleSource,
    getActiveSources,
    getStats
  } = useHomeNewsSources()

  const [showStats, setShowStats] = useState(true)
  const [showFeatured, setShowFeatured] = useState(true)

  // 移动端检测
  const isMobile = useIsMobile()
  const isTouchDevice = useIsTouchDevice()

  // 刷新管理器 - 使用被动刷新+用户交互驱动策略
  const refreshManager = useRefreshManager({
    strategy: 'smart',
    enableAutoRefresh: false, // 配置无自动轮询策略
    enableFocusRefresh: true,  // 焦点变化时刷新
    enableVisibilityRefresh: true, // 页面可见时刷新
    refreshOnFocus: true,
    refreshOnVisible: true,
    maxInvisibleDuration: 15 * 60 * 1000, // 15分钟，主页适合更长间隔
    maxBlurDuration: 60 * 60 * 1000, // 1小时，主页适合更长间隔
    cacheTTL: 10 * 60 * 1000, // 10分钟缓存，主页适合更长缓存
    debounceDelay: 3000, // 3秒防抖，适合热门新闻
    throttleDelay: 2000, // 2秒节流
    enablePowerSaving: true, // 启用节能模式
    adaptiveRefresh: true
  })

  // 获取活跃的信息源
  const activeSources = useMemo(() => getActiveSources(), [getActiveSources])

  // 获取统计信息，使用更精确的依赖项
  const stats = useMemo(() => getStats(), [
    activeSources,
    // 添加sourceStates作为依赖项，确保数据变化时重新计算stats
    JSON.stringify(
      Object.keys(sourceStates).map(id => ({
        id,
        newsCount: sourceStates[id]?.newsItems?.length || 0,
        lastUpdated: sourceStates[id]?.lastUpdated || 0,
        loading: sourceStates[id]?.loading || false,
        refreshing: sourceStates[id]?.refreshing || false,
        error: sourceStates[id]?.error || null
      }))
    )
  ])

  // 获取所有信息源的更新时间，用于批量显示
  const sourceTimestamps = useMemo(() => {
    return activeSources.map(source => ({
      source: source.config.name,
      timestamp: source.lastUpdated
    }))
  }, [activeSources])

  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('newsnow-following-sources')
      const ids = raw ? JSON.parse(raw) : []
      return Array.isArray(ids) ? ids : []
    } catch {
      return []
    }
  })

  const allIds = useMemo(() => activeSources.map(s => s.config.id), [activeSources])
  const { items: orderedIds, reorder } = useDraggableOrder('home-hottest', allIds)
  useEntireQuery(allIds)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const idToState = useMemo(() => {
    const map: Record<string, typeof activeSources[number]> = {}
    activeSources.forEach(s => { map[s.config.id] = s })
    return map
  }, [activeSources])

  const restoreScroll = useCallback(() => {
    const y = window.scrollY
    requestAnimationFrame(() => window.scrollTo({ top: y, behavior: 'auto' }))
  }, [])

  const handleDragEnd = (event: import('@dnd-kit/core').DragEndEvent) => {
    const { active, over } = event
    if (!active?.id || !over?.id || active.id === over.id) return
    const oldIndex = orderedIds.indexOf(active.id as string)
    const newIndex = orderedIds.indexOf(over.id as string)
    reorder(arrayMove(orderedIds, oldIndex, newIndex))
  }

  const toggleFavorite = (id: string) => {
    setFavorites(prev => {
      const exists = prev.includes(id)
      const next = exists ? prev.filter(x => x !== id) : [...prev, id]
      try {
        localStorage.setItem('newsnow-following-sources', JSON.stringify(next))
        window.dispatchEvent(new CustomEvent('newsnow-favorites-changed'))
      } catch { }
      return next
    })
  }

  function SortableSourceCard({ id }: { id: string }) {
    const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id })
    const style = { transform: CSS.Transform.toString(transform), transition }
    const state = idToState[id]
    if (!state) return null
    return (
      <div ref={setNodeRef} style={style}>
        <div {...attributes} {...listeners}>
          <SourceCard
            key={`home-source-${state.config.id}`}
            sourceId={state.config.id}
            draggable={false}
            onToggleEnabled={(enabled) => handleToggleSource(state.config.id, enabled)}
            enabled={state.config.enabled}
            onFavorite={() => toggleFavorite(state.config.id)}
            isFavorite={favorites.includes(state.config.id)}
          />
        </div>
      </div>
    )
  }

  // 智能刷新处理函数
  const handleSmartRefreshAll = useCallback(async () => {
    await refreshManager.refresh(refreshAllSources, {
      source: 'home_grid_manual',
      metadata: {
        sourceCount: activeSources.length,
        timestamp: Date.now()
      }
    })
  }, [refreshManager, refreshAllSources, activeSources.length])



  // 页面可见性和焦点变化时的自动刷新
  useEffect(() => {
    if (refreshManager.visibility.visible && refreshManager.focus.isFocused) {
      // 页面可见且窗口有焦点时，检查是否需要刷新
      const refreshState = refreshManager.getRefreshState()
      const timeSinceLastRefresh = Date.now() - refreshState.lastRefresh

      // 如果超过10分钟没有刷新，则自动刷新（主页适合更长间隔）
      if (timeSinceLastRefresh > 10 * 60 * 1000) {
        refreshManager.visibilityRefresh(refreshAllSources)
      }
    }
  }, [refreshManager.visibility.visible, refreshManager.focus.isFocused, refreshManager, refreshAllSources])

  // 下拉刷新功能
  const { state: pullState, handlers: pullHandlers } = usePullToRefresh({
    onRefresh: handleSmartRefreshAll,
    disabled: !isMobile || !isTouchDevice
  })

  // 容器引用
  const { containerRef } = useInfiniteScroll({
    onLoadMore: () => { }, // 主页不需要无限滚动
    hasMore: false,
    disabled: true // 禁用无限滚动
  })

  const handleRefreshAll = handleSmartRefreshAll


  const handleToggleSource = (sourceId: string, enabled: boolean) => {
    toggleSource(sourceId, enabled)
  }

  // 首次加载状态
  const isLoading = activeSources.length === 0 || activeSources.every(source => source.loading)

  if (isLoading && activeSources.length === 0) {
    return (
      <div className={`flex justify-center items-center py-20 ${className}`}>
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-neutral-500 dark:text-neutral-400">正在加载今日热门新闻...</p>
        </div>
      </div>
    )
  }

  if (activeSources.length === 0) {
    return (
      <div className={`text-center py-20 ${className}`}>
        <div className="text-6xl mb-4">🏠</div>
        <h3 className="text-xl font-semibold mb-2">暂无热门信息源</h3>
        <p className="text-neutral-500 dark:text-neutral-400 mb-6">
          请在设置中启用您感兴趣的热门信息源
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
                {pullState.shouldRefresh ? '释放刷新全部' : '下拉刷新全部'}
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
          <div className="flex items-center gap-3">
            <h2 className={`
              font-semibold text-base
              ${isMobile ? 'text-lg' : 'text-xl'}
            `}>
              🏠 今日热门
            </h2>
            {/* 刷新状态指示器 */}
            {refreshManager.getRefreshState().isRefreshing && (
              <motion.div
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                className="w-4 h-4 bg-purple-500 rounded-full animate-pulse"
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
            <BatchUpdateTimeDisplay timestamps={sourceTimestamps} />
          </div>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
            {stats.totalSources} 个信息源 • {stats.totalNews} 条热门新闻
            {refreshManager.getRefreshState().lastRefresh > 0 && (
              <span className="ml-2">
                • {Math.round((Date.now() - refreshManager.getRefreshState().lastRefresh) / 1000 / 60)}分钟前刷新
              </span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isMobile && (
            <>
              <button
                onClick={() => setShowFeatured(!showFeatured)}
                className="w-8 h-8 rounded-full bg-base/80 backdrop-blur-sm flex items-center justify-center hover:bg-base transition-all duration-200"
                title="精选推荐"
              >
                <i className="i-ph:star-duotone text-base"></i>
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
            isLoading={globalRefreshing}
            className={isMobile ? 'w-8 h-8' : 'w-10 h-10'}
          />
        </div>
      </div>

      {/* 精选推荐区域 */}
      {stats.featuredNews && stats.featuredNews.length > 0 && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          className="mb-6 bg-gradient-to-r from-purple-50 to-pink-50 dark:from-purple-900/20 dark:to-pink-900/20 rounded-xl border border-purple-200 dark:border-purple-800 overflow-hidden"
        >
          {/* 可点击的标题区域 */}
          <motion.button
            className="w-full p-4 flex items-center justify-between text-left hover:bg-white/10 dark:hover:bg-black/10 transition-colors duration-200"
            onClick={() => setShowFeatured(!showFeatured)}
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.99 }}
          >
            <h3 className="text-lg font-semibold text-purple-600 dark:text-purple-400 flex items-center gap-2">
              <motion.i
                className="i-ph:star-duotone"
                animate={{ rotate: showFeatured ? 360 : 0 }}
                transition={{ duration: 0.3 }}
              ></motion.i>
              精选推荐
              <motion.span
                key={`count-${Math.min(stats.featuredNews.length, 6)}`}
                className="text-sm bg-purple-500 text-white px-2 py-1 rounded-full ml-2 inline-flex items-center justify-center min-w-[20px]"
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.3, type: 'spring' }}
              >
                {Math.min(stats.featuredNews.length, 6)}
              </motion.span>
            </h3>
            <motion.i
              className={`i-ph:${showFeatured ? 'caret-up' : 'caret-down'}-duotone text-purple-600 dark:text-purple-400`}
              animate={{ rotate: showFeatured ? 180 : 0 }}
              transition={{ duration: 0.3 }}
            ></motion.i>
          </motion.button>

          {/* 可折叠的内容区域 */}
          <AnimatePresence>
            {showFeatured && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.3, ease: 'easeInOut' }}
                className="overflow-hidden"
              >
                <div className="px-4 pb-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {stats.featuredNews.slice(0, 6).map((news, index) => (
                      <motion.a
                        key={`featured-${news.source}-${news.id}-${news.publishTime ?? index}`}
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: index * 0.1 }}
                        href={news.url}
                        target="_blank"
                        className="block p-3 bg-white/60 dark:bg-black/30 rounded-lg hover:bg-white/80 dark:hover:bg-black/50 transition-all duration-200"
                      >
                        <div className="flex items-start gap-2">
                          <div className="w-6 h-6 rounded-full bg-gradient-to-r from-purple-500 to-pink-500 flex items-center justify-center text-white text-xs font-bold flex-shrink-0 mt-0.5">
                            {index + 1}
                          </div>
                          <div className="flex-1 min-w-0">
                            <h4 className="text-sm font-medium line-clamp-2 hover:text-purple-600 dark:hover:text-purple-400 transition-colors">
                              {news.title}
                            </h4>
                            <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                              {news.source} • {news.extra?.category}
                            </div>
                          </div>
                        </div>
                      </motion.a>
                    ))}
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
              <div className="text-2xl font-bold text-purple-500">{stats.totalSources}</div>
              <div className="text-xs text-neutral-500 dark:text-neutral-400">信息源</div>
            </div>
            <div>
              <div className="text-2xl font-bold text-pink-500">{stats.totalNews}</div>
              <div className="text-xs text-neutral-500 dark:text-neutral-400">热门数</div>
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

      <div
        ref={containerRef}
        className={`${isMobile ? 'max-h-[70vh] overflow-hidden' : ''}`}
        {...pullHandlers}
      >
        <NewsGridErrorBoundary>
          {isMobile ? (
            <HorizontalScrollCards gap={16} showNavButtons={!isMobile} showIndicators={true} autoScroll={false} className="pb-4">
              {activeSources.map((sourceState) => (
                <SourceCard
                  key={`home-source-${sourceState.config.id}`}
                  sourceId={sourceState.config.id}
                  draggable={false}
                  onToggleEnabled={(enabled) => handleToggleSource(sourceState.config.id, enabled)}
                  enabled={sourceState.config.enabled}
                  onFavorite={() => toggleFavorite(sourceState.config.id)}
                  isFavorite={favorites.includes(sourceState.config.id)}
                />
              ))}
            </HorizontalScrollCards>
          ) : (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
              <SortableContext items={orderedIds} strategy={rectSortingStrategy}>
                <div
                  className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
                >
                  {orderedIds.map((id) => (
                    <SortableSourceCard key={id} id={id} />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          )}
        </NewsGridErrorBoundary>
      </div>

      {/* 底部提示 */}
      {activeSources.length > 0 && (
        <div className={`
          text-center mt-6 sm:mt-8
          text-xs sm:text-sm text-neutral-500 dark:text-neutral-400
          ${isMobile ? 'px-4 pb-4' : ''}
        `}>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2">
            <span>🏠 每个信息源都可以独立刷新</span>
            <span className="hidden sm:inline">•</span>
            <span>精选今日最热门内容</span>
          </div>
          {stats.lastUpdated > 0 && (
            <div className="mt-2">
              最后更新: {new Date(stats.lastUpdated).toLocaleString()}
            </div>
          )}
        </div>
      )}
    </div>
  )
}


