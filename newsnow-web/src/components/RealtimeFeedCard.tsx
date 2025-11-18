import { motion, AnimatePresence } from 'framer-motion'
import { useState, useCallback, useMemo } from 'react'
import {
  useRealtimeFeed,
  type RealtimeFeedConfig,
  type RealtimeFeedItem,
  type RealtimeFeedState
} from '../hooks/useRealtimeFeed'
import { formatRelativeTime } from '../utils/timeUtils'

/**
 * 实时流卡片配置
 */
export interface RealtimeFeedCardConfig {
  /** 卡片标题 */
  title?: string
  /** 最大显示高度 */
  maxHeight?: number
  /** 是否显示头部 */
  showHeader?: boolean
  /** 是否显示控制栏 */
  showControls?: boolean
  /** 是否显示统计信息 */
  showStats?: boolean
  /** 是否启用分组显示 */
  enableGrouping?: boolean
  /** 分组标题显示 */
  groupTitleDisplay?: 'inline' | 'separate' | 'compact'
  /** 是否启用筛选 */
  enableFilter?: boolean
  /** 默认筛选关键词 */
  defaultFilterKeywords?: string[]
  /** 是否启用搜索 */
  enableSearch?: boolean
  /** 搜索占位符 */
  searchPlaceholder?: string
  /** 是否启用自动刷新 */
  enableAutoRefresh?: boolean
  /** 自动刷新间隔（秒） */
  autoRefreshInterval?: number
  /** 主题模式 */
  theme?: 'light' | 'dark' | 'auto'
  /** 动画配置 */
  animationConfig?: {
    /** 进入动画时长 */
    enterDuration?: number
    /** 退出动画时长 */
    exitDuration?: number
    /** 列表动画延迟 */
    staggerDelay?: number
  }
}

/**
 * 实时流卡片属性
 */
export interface RealtimeFeedCardProps {
  /** 卡片配置 */
  config?: RealtimeFeedCardConfig
  /** 实时流配置 */
  feedConfig?: RealtimeFeedConfig
  /** 是否紧凑模式 */
  compact?: boolean
  /** 自定义类名 */
  className?: string
  /** 卡片点击回调 */
  onCardClick?: (item: RealtimeFeedItem) => void
  /** 刷新回调 */
  onRefresh?: (successCount: number) => void
  /** 状态变化回调 */
  onStateChange?: (state: RealtimeFeedState) => void
  /** 外部实时流实例 */
  externalRealtimeFeed?: ReturnType<typeof useRealtimeFeed>
}

/**
 * 实时流卡片组件
 * 专门用于展示实时新闻流
 */
export function RealtimeFeedCard({
  config = {},
  feedConfig = {},
  compact = false,
  className = '',
  onCardClick,
  onRefresh,
  onStateChange,
  externalRealtimeFeed
}: RealtimeFeedCardProps) {
  // 合并默认配置
  const cardConfig: RealtimeFeedCardConfig = {
    title: '实时动态',
    maxHeight: 600,
    showHeader: true,
    showControls: true,
    showStats: true,
    enableGrouping: false,
    groupTitleDisplay: 'inline',
    enableFilter: false,
    defaultFilterKeywords: [],
    enableSearch: false,
    searchPlaceholder: '搜索实时动态...',
    enableAutoRefresh: true,
    autoRefreshInterval: 30,
    theme: 'auto',
    animationConfig: {
      enterDuration: 0.3,
      exitDuration: 0.2,
      staggerDelay: 0.05
    },
    ...config
  }

  // 实时流Hook - 使用外部传入的实例或创建新实例
  const realtimeFeed = externalRealtimeFeed || useRealtimeFeed({
    maxDisplayItems: compact ? 10 : 30,
    enableAutoScroll: false,
    enableNewContentNotification: true,
    enableSmartSorting: true,
    enableContentFilter: cardConfig.enableFilter,
    filterKeywords: cardConfig.defaultFilterKeywords,
    enableGrouping: cardConfig.enableGrouping,
    enableAnimations: true,
    ...feedConfig
  })

  // 组件状态
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedFilter, setSelectedFilter] = useState('')
  const [expandedItems, setExpandedItems] = useState<Set<string>>(new Set())
  const [showNewContentBadge, setShowNewContentBadge] = useState(false)

  // 监听流状态变化
  useState(() => {
    if (onStateChange) {
      onStateChange(realtimeFeed.feedState)
    }
  }, [realtimeFeed.feedState, onStateChange])

  // 监听新内容
  useState(() => {
    if (realtimeFeed.feedState.hasNewContent) {
      setShowNewContentBadge(true)
      setTimeout(() => setShowNewContentBadge(false), 5000)
    }
  }, [realtimeFeed.feedState.hasNewContent])

  // 过滤项目
  const filteredItems = useMemo(() => {
    let items = realtimeFeed.feedState.items

    // 搜索过滤
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase()
      items = items.filter(item =>
        item.title.toLowerCase().includes(query) ||
        item.source.toLowerCase().includes(query) ||
        (item.extra && JSON.stringify(item.extra).toLowerCase().includes(query))
      )
    }

    // 筛选过滤
    if (selectedFilter) {
      items = items.filter(item =>
        item.sourceInfo.type === selectedFilter ||
        item.extra?.category === selectedFilter
      )
    }

    return items
  }, [realtimeFeed.feedState.items, searchQuery, selectedFilter])

  // 分组项目
  const groupedItems = useMemo(() => {
    if (!cardConfig.enableGrouping) {
      return { 'all': filteredItems }
    }

    return filteredItems.reduce((groups, item) => {
      const groupId = item.feedMeta.groupId || 'default'
      if (!groups[groupId]) {
        groups[groupId] = []
      }
      groups[groupId].push(item)
      return groups
    }, {} as Record<string, RealtimeFeedItem[]>)
  }, [filteredItems, cardConfig.enableGrouping])

  // 获取分组标题
  const getGroupTitle = useCallback((groupId: string, items: RealtimeFeedItem[]): string => {
    if (groupId === 'all') return cardConfig.title || '全部动态'

    const firstItem = items[0]
    if (!firstItem) return groupId

    switch (cardConfig.groupTitleDisplay) {
      case 'inline':
        return `${firstItem.sourceInfo.name} (${items.length})`
      case 'separate':
        return firstItem.sourceInfo.name
      case 'compact':
        return firstItem.sourceInfo.name
      default:
        return groupId
    }
  }, [cardConfig.title, cardConfig.groupTitleDisplay])

  // 处理卡片点击
  const handleCardClick = useCallback((item: RealtimeFeedItem) => {
    // 记录交互
    realtimeFeed.recordInteraction(item.id, 'click')

    // 标记为已读
    realtimeFeed.markAsRead(item.id)

    // 调用回调
    if (onCardClick) {
      onCardClick(item)
    }

    // 打开链接
    if (item.url) {
      window.open(item.url, '_blank', 'noopener,noreferrer')
    }
  }, [realtimeFeed, onCardClick])

  // 处理刷新
  const handleRefresh = useCallback(async () => {
    const successCount = await realtimeFeed.refreshFeed()
    if (onRefresh) {
      onRefresh(successCount)
    }
  }, [realtimeFeed, onRefresh])

  // 切换展开状态
  const toggleExpanded = useCallback((itemId: string) => {
    setExpandedItems(prev => {
      const newSet = new Set(prev)
      if (newSet.has(itemId)) {
        newSet.delete(itemId)
      } else {
        newSet.add(itemId)
      }
      return newSet
    })
  }, [])

  // 切换书签
  const toggleBookmark = useCallback((item: RealtimeFeedItem, e: React.MouseEvent) => {
    e.stopPropagation()
    realtimeFeed.toggleBookmark(item.id)
  }, [realtimeFeed])

  // 获取源类型图标
  const getSourceTypeIcon = useCallback((type: string): string => {
    switch (type) {
      case 'social':
        return 'i-ph:users-duotone'
      case 'news':
        return 'i-ph:newspaper-duotone'
      case 'video':
        return 'i-ph:video-duotone'
      case 'forum':
        return 'i-ph:chat-circle-duotone'
      default:
        return 'i-ph:globe-duotone'
    }
  }, [])

  // 获取优先级颜色
  const getPriorityColor = useCallback((priority: number): string => {
    if (priority >= 90) return 'text-red-500'
    if (priority >= 80) return 'text-orange-500'
    if (priority >= 70) return 'text-yellow-500'
    if (priority >= 60) return 'text-green-500'
    return 'text-blue-500'
  }, [])

  // 渲染单个项目
  const renderFeedItem = useCallback((item: RealtimeFeedItem, index: number) => {
    const isExpanded = expandedItems.has(item.id)
    const isRead = item.feedMeta.isRead
    const isBookmarked = item.feedMeta.isBookmarked

    return (
      <motion.div
        key={item.id}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -20 }}
        transition={{
          duration: cardConfig.animationConfig?.enterDuration || 0.3,
          delay: index * (cardConfig.animationConfig?.staggerDelay || 0.05)
        }}
        className={`
          relative p-4 bg-white dark:bg-neutral-900 rounded-lg border
          border-neutral-200 dark:border-neutral-800 hover:border-primary
          transition-all duration-200 cursor-pointer group
          ${isRead ? 'opacity-75' : ''}
          ${compact ? 'p-3' : 'p-4'}
        `}
        onClick={() => handleCardClick(item)}
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
      >
        {/* 新内容指示器 */}
        {!isRead && (
          <motion.div
            className="absolute top-2 right-2 w-2 h-2 bg-primary rounded-full"
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 500 }}
          />
        )}

        {/* 头部信息 */}
        <div className="flex items-start justify-between mb-2">
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <i className={`${getSourceTypeIcon(item.sourceInfo.type)} text-sm ${getPriorityColor(item.sourceInfo.priority)}`} />
            <span className="text-sm font-medium text-neutral-600 dark:text-neutral-400 truncate">
              {item.sourceInfo.name}
            </span>
            <span className="text-xs text-neutral-500 dark:text-neutral-500">
              {formatRelativeTime(item.publishTime || Date.now())}
            </span>
          </div>
          <div className="flex items-center gap-1 flex-shrink-0">
            {/* 健康度指示器 */}
            <div
              className="w-2 h-2 rounded-full"
              style={{
                backgroundColor: item.sourceInfo.healthScore > 80 ? '#10b981' :
                                 item.sourceInfo.healthScore > 60 ? '#f59e0b' : '#ef4444'
              }}
              title={`健康度: ${item.sourceInfo.healthScore}`}
            />
            {/* 书签按钮 */}
            <motion.button
              onClick={(e) => toggleBookmark(item, e)}
              className="p-1 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
            >
              <i className={`i-ph:${isBookmarked ? 'bookmark-fill' : 'bookmark'} text-sm ${isBookmarked ? 'text-primary' : 'text-neutral-400'}`} />
            </motion.button>
          </div>
        </div>

        {/* 标题 */}
        <h3 className={`
          font-medium text-neutral-800 dark:text-neutral-200 mb-2 line-clamp-2
          ${isRead ? 'font-normal' : 'font-semibold'}
          ${compact ? 'text-sm' : 'text-base'}
        `}>
          {item.title}
        </h3>

        {/* 展开内容 */}
        {isExpanded && item.content && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="text-sm text-neutral-600 dark:text-neutral-400 mb-2"
          >
            {item.content}
          </motion.div>
        )}

        {/* 标签和元数据 */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {item.extra?.tags && item.extra.tags.slice(0, 2).map((tag, tagIndex) => (
              <span
                key={tagIndex}
                className="px-2 py-1 text-xs bg-primary/10 text-primary rounded-full"
              >
                {tag}
              </span>
            ))}
            {item.hotRank && (
              <span className="px-2 py-1 text-xs bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400 rounded-full">
                #{item.hotRank}
              </span>
            )}
          </div>
          <div className="flex items-center gap-3 text-xs text-neutral-500 dark:text-neutral-500">
            <span className="flex items-center gap-1">
              <i className="i-ph:eye" />
              {item.interactions.viewCount}
            </span>
            {item.interactions.clickCount > 0 && (
              <span className="flex items-center gap-1">
                <i className="i-ph:click" />
                {item.interactions.clickCount}
              </span>
            )}
          </div>
        </div>

        {/* 展开按钮 */}
        {item.content && (
          <motion.button
            onClick={(e) => {
              e.stopPropagation()
              toggleExpanded(item.id)
            }}
            className="mt-2 text-xs text-primary hover:text-primary/80 transition-colors"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
          >
            {isExpanded ? '收起' : '展开'}
          </motion.button>
        )}
      </motion.div>
    )
  }, [
    expandedItems,
    compact,
    cardConfig.animationConfig,
    getSourceTypeIcon,
    getPriorityColor,
    handleCardClick,
    toggleBookmark,
    toggleExpanded
  ])

  // 渲染分组
  const renderGroup = useCallback((groupId: string, items: RealtimeFeedItem[], groupIndex: number) => {
    const groupTitle = getGroupTitle(groupId, items)

    return (
      <div key={groupId} className="mb-4">
        {/* 分组标题 */}
        {cardConfig.enableGrouping && groupId !== 'all' && (
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: groupIndex * 0.1 }}
            className="mb-3"
          >
            <h4 className="text-sm font-semibold text-neutral-700 dark:text-neutral-300 flex items-center gap-2">
              <i className="i-ph:caret-right-duotone" />
              {groupTitle}
            </h4>
          </motion.div>
        )}

        {/* 项目列表 */}
        <div className="space-y-3">
          <AnimatePresence mode="popLayout">
            {items.map((item, index) => renderFeedItem(item, index))}
          </AnimatePresence>
          </div>
      </div>
    )
  }, [cardConfig.enableGrouping, getGroupTitle, renderFeedItem])

  return (
    <div className={`
      bg-base/80 backdrop-blur-sm rounded-xl border border-neutral-200 dark:border-neutral-800
      ${className}
    `}>
      {/* 头部 */}
      {cardConfig.showHeader && (
        <div className="p-4 border-b border-neutral-200 dark:border-neutral-800">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <i className="i-ph:lightning-duotone text-primary" />
                {cardConfig.title}
                {showNewContentBadge && (
                  <motion.span
                    className="px-2 py-1 text-xs bg-red-500 text-white rounded-full"
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ type: 'spring' }}
                  >
                    NEW
                  </motion.span>
                )}
              </h2>
              <span className="text-sm text-neutral-500 dark:text-neutral-400">
                {realtimeFeed.feedState.stats.totalItems} 条动态
              </span>
            </div>
            <div className="flex items-center gap-2">
              {/* 刷新按钮 */}
              <motion.button
                onClick={handleRefresh}
                disabled={realtimeFeed.feedState.loading}
                className="p-2 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 transition-colors disabled:opacity-50"
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
              >
                <i className={`i-ph:${realtimeFeed.feedState.loading ? 'spinner' : 'arrow-clockwise'} text-lg`} />
              </motion.button>
            </div>
          </div>
        </div>
      )}

      {/* 控制栏 */}
      {cardConfig.showControls && (
        <div className="p-4 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/50">
          <div className="flex flex-col sm:flex-row gap-3">
            {/* 搜索框 */}
            {cardConfig.enableSearch && (
              <div className="flex-1">
                <div className="relative">
                  <i className="i-ph:magnifying-glass absolute left-3 top-1/2 transform -translate-y-1/2 text-neutral-400" />
                  <input
                    type="text"
                    placeholder={cardConfig.searchPlaceholder}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg focus:outline-none focus:border-primary"
                  />
                </div>
              </div>
            )}

            {/* 筛选器 */}
            {cardConfig.enableFilter && (
              <div className="flex gap-2">
                <select
                  value={selectedFilter}
                  onChange={(e) => setSelectedFilter(e.target.value)}
                  className="px-3 py-2 bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg focus:outline-none focus:border-primary"
                >
                  <option value="">全部类型</option>
                  <option value="social">社交媒体</option>
                  <option value="news">新闻</option>
                  <option value="video">视频</option>
                  <option value="forum">论坛</option>
                </select>
              </div>
            )}

            {/* 操作按钮 */}
            <div className="flex gap-2">
              <motion.button
                onClick={() => realtimeFeed.markAllAsRead()}
                className="px-3 py-2 bg-neutral-100 dark:bg-neutral-800 rounded-lg hover:bg-neutral-200 dark:hover:bg-neutral-700 transition-colors text-sm"
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
              >
                全部已读
              </motion.button>
              <motion.button
                onClick={() => realtimeFeed.toggleAutoScroll()}
                className={`px-3 py-2 rounded-lg transition-colors text-sm ${
                  realtimeFeed.feedState.autoScrolling
                    ? 'bg-primary text-white'
                    : 'bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700'
                }`}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
              >
                {realtimeFeed.feedState.autoScrolling ? '停止滚动' : '自动滚动'}
              </motion.button>
            </div>
          </div>
        </div>
      )}

      {/* 统计信息 */}
      {cardConfig.showStats && realtimeFeed.feedState.stats.totalItems > 0 && (
        <div className="px-4 py-2 bg-neutral-50/50 dark:bg-neutral-900/50 border-b border-neutral-200 dark:border-neutral-800">
          <div className="flex items-center justify-between text-xs text-neutral-600 dark:text-neutral-400">
            <div className="flex items-center gap-4">
              <span>活跃源: {realtimeFeed.feedState.stats.totalSources}</span>
              <span>平均热度: {realtimeFeed.feedState.stats.avgEngagement}</span>
              <span>未读: {realtimeFeed.getUnreadCount()}</span>
              <span>收藏: {realtimeFeed.getBookmarkedCount()}</span>
            </div>
            <div className="flex items-center gap-2">
              <span>最后更新: {formatRelativeTime(realtimeFeed.feedState.lastUpdated)}</span>
            </div>
          </div>
        </div>
      )}

      {/* 内容区域 */}
      <div
        className="overflow-y-auto"
        style={{ maxHeight: cardConfig.maxHeight }}
      >
        {realtimeFeed.feedState.loading && filteredItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mb-4"></div>
            <p className="text-neutral-500 dark:text-neutral-400">正在加载实时动态...</p>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <i className="i-ph:binoculars-duotone text-4xl text-neutral-300 dark:text-neutral-600 mb-4"></i>
            <h3 className="text-lg font-medium text-neutral-700 dark:text-neutral-300 mb-2">
              暂无实时动态
            </h3>
            <p className="text-sm text-neutral-500 dark:text-neutral-400 mb-4">
              {searchQuery || selectedFilter ? '尝试调整搜索或筛选条件' : '请稍后再试'}
            </p>
            {(!searchQuery && !selectedFilter) && (
              <motion.button
                onClick={handleRefresh}
                className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors"
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
              >
                立即刷新
              </motion.button>
            )}
          </div>
        ) : (
          <div className="p-4">
            <AnimatePresence mode="popLayout">
              {Object.entries(groupedItems).map(([groupId, items], groupIndex) =>
                renderGroup(groupId, items, groupIndex)
              )}
            </AnimatePresence>
          </div>
        )}
      </div>
    </div>
  )
}

/**
 * 简化版实时流卡片组件
 */
export function SimpleRealtimeFeedCard(props: Omit<RealtimeFeedCardProps, 'config'>) {
  return (
    <RealtimeFeedCard
      {...props}
      config={{
        title: '实时动态',
        showHeader: true,
        showControls: false,
        showStats: false,
        enableGrouping: false,
        enableFilter: false,
        enableSearch: false,
        enableAutoRefresh: false,
        maxHeight: 400
      }}
      feedConfig={{
        maxDisplayItems: 10,
        enableAutoScroll: false,
        enableNewContentNotification: true,
        enableSmartSorting: true
      }}
      compact={true}
    />
  )
}