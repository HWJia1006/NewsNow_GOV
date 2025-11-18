import { useState, useCallback, useRef, useEffect, useMemo } from 'react'
import { useRealtimeManager, type RealtimeSource, type RealtimeSourceState, type NewsItem } from './useRealtimeManager'
import { useVisibility } from './useVisibility'
import { useContentDeduplication } from './useContentDeduplication'

/**
 * 实时流配置
 */
export interface RealtimeFeedConfig {
  /** 最大显示数量 */
  maxDisplayItems?: number
  /** 是否启用自动滚动 */
  enableAutoScroll?: boolean
  /** 自动滚动间隔（毫秒） */
  autoScrollInterval?: number
  /** 是否启用新内容提示 */
  enableNewContentNotification?: boolean
  /** 新内容提示持续时间（毫秒） */
  newContentNotificationDuration?: number
  /** 是否启用智能排序 */
  enableSmartSorting?: boolean
  /** 排序方式 */
  sortBy?: 'time' | 'priority' | 'engagement' | 'health'
  /** 是否启用内容过滤 */
  enableContentFilter?: boolean
  /** 过滤关键词 */
  filterKeywords?: string[]
  /** 排除关键词 */
  excludeKeywords?: string[]
  /** 是否启用分组显示 */
  enableGrouping?: boolean
  /** 分组方式 */
  groupBy?: 'source' | 'category' | 'type' | 'time'
  /** 是否启用动画效果 */
  enableAnimations?: boolean
  /** 缓存大小 */
  cacheSize?: number
}

/**
 * 实时流项目
 */
export interface RealtimeFeedItem extends NewsItem {
  /** 源信息 */
  sourceInfo: {
    id: string
    name: string
    type: string
    healthScore: number
    priority: number
  }
  /** 流元数据 */
  feedMeta: {
    index: number
    groupId?: string
    isPinned: boolean
    isRead: boolean
    isBookmarked: boolean
    addedTime: number
    lastUpdated: number
  }
  /** 交互数据 */
  interactions: {
    viewCount: number
    clickCount: number
    shareCount: number
    likeCount: number
    lastInteraction: number
  }
}

/**
 * 实时流状态
 */
export interface RealtimeFeedState {
  /** 流项目 */
  items: RealtimeFeedItem[]
  /** 分组项目 */
  groupedItems: Record<string, RealtimeFeedItem[]>
  /** 是否正在加载 */
  loading: boolean
  /** 是否有新内容 */
  hasNewContent: boolean
  /** 新内容计数 */
  newContentCount: number
  /** 最后更新时间 */
  lastUpdated: number
  /** 当前滚动索引 */
  currentScrollIndex: number
  /** 自动滚动状态 */
  autoScrolling: boolean
  /** 统计信息 */
  stats: {
    totalItems: number
    totalSources: number
    avgEngagement: number
    topSources: Array<{
      sourceId: string
      sourceName: string
      itemCount: number
      avgHealthScore: number
    }>
  }
}

/**
 * 实时流Hook
 * 专门用于处理实时新闻流的展示和交互
 */
export function useRealtimeFeed(config: RealtimeFeedConfig = {}, externalRealtimeManager?: ReturnType<typeof useRealtimeManager>) {
  const {
    maxDisplayItems = 50,
    enableAutoScroll = false,
    autoScrollInterval = 5000,
    enableNewContentNotification = true,
    newContentNotificationDuration = 3000,
    enableSmartSorting = true,
    sortBy = 'time',
    enableContentFilter = false,
    filterKeywords = [],
    excludeKeywords = [],
    enableGrouping = false,
    groupBy = 'source',
    enableAnimations = true,
    cacheSize = 200
  } = config

  // 实时管理器 - 使用外部传入的实例或创建新实例
  const realtimeManager = externalRealtimeManager || useRealtimeManager({
    enableContentGuarantee: true,
    enableSmartRefresh: true,
    enablePerformanceMonitoring: true
  })

  // 页面可见性
  const visibility = useVisibility()

  // 内容去重
  const deduplication = useContentDeduplication({
    strictMode: false,
    titleSimilarityThreshold: 0.8,
    enableDomainDedup: true,
    enableKeywordDedup: true
  })

  // 状态管理
  const [feedState, setFeedState] = useState<RealtimeFeedState>({
    items: [],
    groupedItems: {},
    loading: false,
    hasNewContent: false,
    newContentCount: 0,
    lastUpdated: Date.now(),
    currentScrollIndex: 0,
    autoScrolling: false,
    stats: {
      totalItems: 0,
      totalSources: 0,
      avgEngagement: 0,
      topSources: []
    }
  })

  // 引用管理
  const feedItemsRef = useRef<RealtimeFeedItem[]>([])
  const autoScrollTimerRef = useRef<NodeJS.Timeout>()
  const newContentTimerRef = useRef<NodeJS.Timeout>()
  const interactionCacheRef = useRef<Map<string, any>>(new Map())
  const lastUpdateRef = useRef<number>(Date.now())

  // 日志记录
  const log = useCallback((message: string, data?: any) => {
    console.log(`[RealtimeFeed] ${new Date().toISOString()} - ${message}`, data)
  }, [])

  // 初始化默认实时源 - 使用ref避免重复执行
  const initializationRef = useRef(false)
  useEffect(() => {
    if (initializationRef.current) return
    initializationRef.current = true

    const defaultSources: RealtimeSource[] = [
      {
        id: 'weibo-realtime',
        name: '微博实时',
        url: 'https://s.weibo.com/',
        category: 'social',
        enabled: true,
        refreshInterval: 60 * 1000, // 1分钟
        priority: 90,
        maxArticles: 15,
        type: 'social'
      },
      {
        id: 'zhihu-realtime',
        name: '知乎实时',
        url: 'https://www.zhihu.com/',
        category: 'qa',
        enabled: true,
        refreshInterval: 120 * 1000, // 2分钟
        priority: 80,
        maxArticles: 12,
        type: 'forum'
      },
      {
        id: 'bilibili-realtime',
        name: 'B站动态',
        url: 'https://www.bilibili.com/',
        category: 'video',
        enabled: true,
        refreshInterval: 90 * 1000, // 1.5分钟
        priority: 75,
        maxArticles: 10,
        type: 'video'
      },
      {
        id: 'toutiao-realtime',
        name: '头条实时',
        url: 'https://www.toutiao.com/',
        category: 'news',
        enabled: true,
        refreshInterval: 75 * 1000, // 1.25分钟
        priority: 85,
        maxArticles: 20,
        type: 'news'
      }
    ]

    defaultSources.forEach(source => {
      realtimeManager.registerSource(source)
    })

    log('初始化默认实时源', { sources: defaultSources.length })

    // 初始刷新
    setTimeout(() => {
      realtimeManager.refreshAllActiveSources()
    }, 1000)

    return () => {
      defaultSources.forEach(source => {
        realtimeManager.unregisterSource(source.id)
      })
    }
  }, []) // 移除依赖项，只在组件挂载时执行一次

  // 转换新闻项目为流项目
  const convertToFeedItem = useCallback((newsItem: NewsItem, sourceState: RealtimeSourceState, index: number): RealtimeFeedItem => {
    const feedId = `${sourceState.source.id}-${newsItem.id}`
    const cachedInteraction = interactionCacheRef.current.get(feedId)

    return {
      ...newsItem,
      sourceInfo: {
        id: sourceState.source.id,
        name: sourceState.source.name,
        type: sourceState.source.type,
        healthScore: sourceState.healthScore,
        priority: sourceState.source.priority
      },
      feedMeta: {
        index,
        groupId: enableGrouping ? generateGroupId(newsItem, sourceState, groupBy) : undefined,
        isPinned: false,
        isRead: false,
        isBookmarked: false,
        addedTime: Date.now(),
        lastUpdated: Date.now()
      },
      interactions: {
        viewCount: cachedInteraction?.viewCount || 0,
        clickCount: cachedInteraction?.clickCount || 0,
        shareCount: cachedInteraction?.shareCount || 0,
        likeCount: cachedInteraction?.likeCount || 0,
        lastInteraction: cachedInteraction?.lastInteraction || 0
      }
    }
  }, [enableGrouping, groupBy])

  // 生成分组ID
  const generateGroupId = useCallback((newsItem: NewsItem, sourceState: RealtimeSourceState, groupBy: string): string => {
    switch (groupBy) {
      case 'source':
        return sourceState.source.id
      case 'category':
        return sourceState.source.category
      case 'type':
        return sourceState.source.type
      case 'time':
        const publishTime = newsItem.publishTime || Date.now()
        const timeGroup = Math.floor(publishTime / (60 * 60 * 1000)) // 按小时分组
        return `time-${timeGroup}`
      default:
        return sourceState.source.id
    }
  }, [])

  // 内容过滤
  const filterContent = useCallback((items: RealtimeFeedItem[]): RealtimeFeedItem[] => {
    if (!enableContentFilter || (filterKeywords.length === 0 && excludeKeywords.length === 0)) {
      return items
    }

    return items.filter(item => {
      const searchText = `${item.title} ${item.extra || ''} ${item.source}`.toLowerCase()

      // 检查包含关键词
      if (filterKeywords.length > 0) {
        const hasKeyword = filterKeywords.some(keyword =>
          searchText.includes(keyword.toLowerCase())
        )
        if (!hasKeyword) return false
      }

      // 检查排除关键词
      if (excludeKeywords.length > 0) {
        const hasExcludedKeyword = excludeKeywords.some(keyword =>
          searchText.includes(keyword.toLowerCase())
        )
        if (hasExcludedKeyword) return false
      }

      return true
    })
  }, [enableContentFilter, filterKeywords, excludeKeywords])

  // 智能排序
  const sortItems = useCallback((items: RealtimeFeedItem[]): RealtimeFeedItem[] => {
    if (!enableSmartSorting) return items

    return [...items].sort((a, b) => {
      switch (sortBy) {
        case 'time':
          return (b.publishTime || 0) - (a.publishTime || 0)
        case 'priority':
          return b.sourceInfo.priority - a.sourceInfo.priority
        case 'engagement':
          const aEngagement = a.interactions.viewCount + a.interactions.clickCount + a.interactions.shareCount + a.interactions.likeCount
          const bEngagement = b.interactions.viewCount + b.interactions.clickCount + b.interactions.shareCount + b.interactions.likeCount
          return bEngagement - aEngagement
        case 'health':
          return b.sourceInfo.healthScore - a.sourceInfo.healthScore
        default:
          return (b.publishTime || 0) - (a.publishTime || 0)
      }
    })
  }, [enableSmartSorting, sortBy])

  // 分组处理
  const groupItems = useCallback((items: RealtimeFeedItem[]): Record<string, RealtimeFeedItem[]> => {
    if (!enableGrouping) return {}

    const groups: Record<string, RealtimeFeedItem[]> = {}

    items.forEach(item => {
      const groupId = item.feedMeta.groupId || 'default'
      if (!groups[groupId]) {
        groups[groupId] = []
      }
      groups[groupId].push(item)
    })

    return groups
  }, [enableGrouping])

  // 去重处理
  const deduplicateItems = useCallback((items: RealtimeFeedItem[]): RealtimeFeedItem[] => {
    const deduplicated: RealtimeFeedItem[] = []
    const seenIds = new Set<string>()

    items.forEach(item => {
      const deduplicationKey = `${item.title}-${item.url}`
      if (!seenIds.has(deduplicationKey)) {
        seenIds.add(deduplicationKey)
        deduplicated.push(item)
      }
    })

    return deduplicated
  }, [])

  // 更新流内容
  const updateFeedContent = useCallback(() => {
    log('更新流内容')

    setFeedState(prev => ({ ...prev, loading: true }))

    const allSourceStates = realtimeManager.getAllSourceStates()
    const allFeedItems: RealtimeFeedItem[] = []

    Object.values(allSourceStates).forEach(sourceState => {
      if (!sourceState.source.enabled || sourceState.newsItems.length === 0) return

      sourceState.newsItems.forEach((newsItem, index) => {
        const feedItem = convertToFeedItem(newsItem, sourceState, index)
        allFeedItems.push(feedItem)
      })
    })

    // 应用过滤、去重、排序
    let processedItems = filterContent(allFeedItems)
    processedItems = deduplicateItems(processedItems)
    processedItems = sortItems(processedItems)

    // 限制显示数量
    if (processedItems.length > maxDisplayItems) {
      processedItems = processedItems.slice(0, maxDisplayItems)
    }

    // 检测新内容
    const previousItemIds = new Set(feedItemsRef.current.map(item => item.id))
    const newItems = processedItems.filter(item => !previousItemIds.has(item.id))
    const hasNewContent = newItems.length > 0

    // 更新引用
    feedItemsRef.current = processedItems

    // 计算统计信息
    const stats = calculateFeedStats(processedItems, allSourceStates)

    // 分组处理
    const groupedItems = groupItems(processedItems)

    const newFeedState: RealtimeFeedState = {
      items: processedItems,
      groupedItems,
      loading: false,
      hasNewContent,
      newContentCount: newItems.length,
      lastUpdated: Date.now(),
      currentScrollIndex: 0,
      autoScrolling: feedState.autoScrolling,
      stats
    }

    setFeedState(newFeedState)
    lastUpdateRef.current = Date.now()

    // 显示新内容提示
    if (hasNewContent && enableNewContentNotification && visibility.visible) {
      showNewContentNotification(newItems.length)
    }

    log('流内容更新完成', {
      totalItems: processedItems.length,
      newItems: newItems.length,
      sources: Object.keys(allSourceStates).length
    })

  }, [
    realtimeManager,
    convertToFeedItem,
    filterContent,
    deduplicateItems,
    sortItems,
    maxDisplayItems,
    enableNewContentNotification,
    visibility.visible,
    groupItems,
    feedState.autoScrolling,
    log
  ])

  // 计算流统计信息
  const calculateFeedStats = useCallback((
    items: RealtimeFeedItem[],
    sourceStates: Record<string, RealtimeSourceState>
  ): RealtimeFeedState['stats'] => {
    const sourceGroups = items.reduce((groups, item) => {
      const sourceId = item.sourceInfo.id
      if (!groups[sourceId]) {
        groups[sourceId] = {
          sourceId,
          sourceName: item.sourceInfo.name,
          itemCount: 0,
          totalHealthScore: 0,
          totalEngagement: 0
        }
      }
      groups[sourceId].itemCount++
      groups[sourceId].totalHealthScore += item.sourceInfo.healthScore
      groups[sourceId].totalEngagement += item.interactions.viewCount + item.interactions.clickCount
      return groups
    }, {} as Record<string, any>)

    const topSources = Object.values(sourceGroups)
      .map(group => ({
        sourceId: group.sourceId,
        sourceName: group.sourceName,
        itemCount: group.itemCount,
        avgHealthScore: Math.round(group.totalHealthScore / group.itemCount)
      }))
      .sort((a, b) => b.itemCount - a.itemCount)
      .slice(0, 5)

    const totalEngagement = items.reduce((sum, item) =>
      sum + item.interactions.viewCount + item.interactions.clickCount, 0
    )
    const avgEngagement = items.length > 0 ? Math.round(totalEngagement / items.length) : 0

    return {
      totalItems: items.length,
      totalSources: Object.keys(sourceStates).length,
      avgEngagement,
      topSources
    }
  }, [])

  // 显示新内容提示
  const showNewContentNotification = useCallback((count: number) => {
    if (newContentTimerRef.current) {
      clearTimeout(newContentTimerRef.current)
    }

    setFeedState(prev => ({
      ...prev,
      hasNewContent: true,
      newContentCount: count
    }))

    newContentTimerRef.current = setTimeout(() => {
      setFeedState(prev => ({
        ...prev,
        hasNewContent: false,
        newContentCount: 0
      }))
    }, newContentNotificationDuration)

    log('显示新内容提示', { count })
  }, [newContentNotificationDuration, log])

  // 自动滚动
  const startAutoScroll = useCallback(() => {
    if (!enableAutoScroll || autoScrollTimerRef.current) return

    log('开始自动滚动')

    setFeedState(prev => ({ ...prev, autoScrolling: true }))

    autoScrollTimerRef.current = setInterval(() => {
      setFeedState(prev => {
        const nextIndex = (prev.currentScrollIndex + 1) % Math.max(1, prev.items.length)
        return { ...prev, currentScrollIndex: nextIndex }
      })
    }, autoScrollInterval)
  }, [enableAutoScroll, autoScrollInterval, log])

  const stopAutoScroll = useCallback(() => {
    const hadTimer = !!autoScrollTimerRef.current
    if (hadTimer) {
      clearInterval(autoScrollTimerRef.current)
      autoScrollTimerRef.current = undefined
    }

    setFeedState(prev => {
      if (!prev.autoScrolling && !hadTimer) return prev
      return { ...prev, autoScrolling: false }
    })

    if (hadTimer || feedState.autoScrolling) {
      log('停止自动滚动')
    }
  }, [log, feedState.autoScrolling])

  // 切换自动滚动
  const toggleAutoScroll = useCallback(() => {
    if (feedState.autoScrolling) {
      stopAutoScroll()
    } else {
      startAutoScroll()
    }
  }, [feedState.autoScrolling, startAutoScroll, stopAutoScroll])

  // 标记为已读
  const markAsRead = useCallback((itemId: string) => {
    setFeedState(prev => ({
      ...prev,
      items: prev.items.map(item =>
        item.id === itemId
          ? { ...item, feedMeta: { ...item.feedMeta, isRead: true } }
          : item
      )
    }))

    const feedItem = feedItemsRef.current.find(item => item.id === itemId)
    if (feedItem) {
      feedItem.feedMeta.isRead = true
    }

    log('标记为已读', { itemId })
  }, [log])

  // 标记所有为已读
  const markAllAsRead = useCallback(() => {
    setFeedState(prev => ({
      ...prev,
      items: prev.items.map(item => ({
        ...item,
        feedMeta: { ...item.feedMeta, isRead: true }
      }))
    }))

    feedItemsRef.current.forEach(item => {
      item.feedMeta.isRead = true
    })

    log('标记所有为已读')
  }, [log])

  // 切换书签
  const toggleBookmark = useCallback((itemId: string) => {
    setFeedState(prev => ({
      ...prev,
      items: prev.items.map(item =>
        item.id === itemId
          ? { ...item, feedMeta: { ...item.feedMeta, isBookmarked: !item.feedMeta.isBookmarked } }
          : item
      )
    }))

    const feedItem = feedItemsRef.current.find(item => item.id === itemId)
    if (feedItem) {
      feedItem.feedMeta.isBookmarked = !feedItem.feedMeta.isBookmarked
    }

    log('切换书签', { itemId })
  }, [log])

  // 记录交互
  const recordInteraction = useCallback((itemId: string, type: 'view' | 'click' | 'share' | 'like') => {
    const feedItem = feedItemsRef.current.find(item => item.id === itemId)
    if (!feedItem) return

    // 更新交互计数
    switch (type) {
      case 'view':
        feedItem.interactions.viewCount++
        break
      case 'click':
        feedItem.interactions.clickCount++
        break
      case 'share':
        feedItem.interactions.shareCount++
        break
      case 'like':
        feedItem.interactions.likeCount++
        break
    }

    feedItem.interactions.lastInteraction = Date.now()

    // 缓存交互数据
    interactionCacheRef.current.set(itemId, {
      viewCount: feedItem.interactions.viewCount,
      clickCount: feedItem.interactions.clickCount,
      shareCount: feedItem.interactions.shareCount,
      likeCount: feedItem.interactions.likeCount,
      lastInteraction: feedItem.interactions.lastInteraction
    })

    // 更新状态
    setFeedState(prev => ({
      ...prev,
      items: prev.items.map(item =>
        item.id === itemId ? { ...item, interactions: { ...feedItem.interactions } } : item
      )
    }))

    log('记录交互', { itemId, type })
  }, [log])

  // 刷新流
  const refreshFeed = useCallback(async () => {
    log('手动刷新流')

    const successCount = await realtimeManager.refreshAllActiveSources()

    setTimeout(() => {
      updateFeedContent()
    }, 1000)

    return successCount
  }, [realtimeManager, updateFeedContent, log])

  // 获取未读数量
  const getUnreadCount = useCallback((): number => {
    return feedItemsRef.current.filter(item => !item.feedMeta.isRead).length
  }, [])

  // 获取书签数量
  const getBookmarkedCount = useCallback((): number => {
    return feedItemsRef.current.filter(item => item.feedMeta.isBookmarked).length
  }, [])

  // 监听实时管理器状态变化
  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now()
      const timeSinceLastUpdate = now - lastUpdateRef.current

      // 每30秒或当有显著变化时更新
      if (timeSinceLastUpdate > 30 * 1000) {
        updateFeedContent()
      }
    }, 10 * 1000) // 每10秒检查一次

    return () => clearInterval(interval)
  }, [updateFeedContent])

  // 页面可见性变化时的处理
  useEffect(() => {
    if (visibility.visible) {
      const timeSinceLastUpdate = Date.now() - lastUpdateRef.current
      if (timeSinceLastUpdate > 60 * 1000) {
        updateFeedContent()
      }

      if (enableAutoScroll && !feedState.autoScrolling) {
        startAutoScroll()
      }
    } else {
      if (feedState.autoScrolling || autoScrollTimerRef.current) {
        stopAutoScroll()
      }
    }
  }, [visibility.visible, enableAutoScroll, feedState.autoScrolling, startAutoScroll, stopAutoScroll, updateFeedContent])

  // 清理定时器
  useEffect(() => {
    return () => {
      if (autoScrollTimerRef.current) {
        clearInterval(autoScrollTimerRef.current)
      }
      if (newContentTimerRef.current) {
        clearTimeout(newContentTimerRef.current)
      }
    }
  }, [])

  return {
    // 状态
    feedState,

    // 内容操作
    refreshFeed,
    updateFeedContent,

    // 交互操作
    markAsRead,
    markAllAsRead,
    toggleBookmark,
    recordInteraction,

    // 自动滚动
    startAutoScroll,
    stopAutoScroll,
    toggleAutoScroll,

    // 查询方法
    getUnreadCount,
    getBookmarkedCount,

    // 配置
    config: {
      maxDisplayItems,
      enableAutoScroll,
      autoScrollInterval,
      enableNewContentNotification,
      enableSmartSorting,
      sortBy,
      enableContentFilter,
      filterKeywords,
      excludeKeywords,
      enableGrouping,
      groupBy,
      enableAnimations
    },

    // 内部系统
    realtimeManager,
    deduplication
  }
}

/**
 * 简化版实时流Hook
 */
export function useSimpleRealtimeFeed() {
  return useRealtimeFeed({
    maxDisplayItems: 20,
    enableAutoScroll: false,
    enableNewContentNotification: true,
    enableSmartSorting: true,
    enableContentFilter: false,
    enableGrouping: false,
    enableAnimations: true
  })
}
