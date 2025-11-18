import { useState, useCallback, useRef, useEffect } from 'react'
import { useCacheManagement } from './useCacheManagement'

/**
 * 新闻项目接口
 */
export interface NewsItem {
  id: string
  title: string
  url: string
  source: string
  publishTime?: string
  hotRank?: string
  extra?: string
  content?: string
  author?: string
  keywords?: string[]
}

/**
 * 内容指纹
 */
export interface ContentFingerprint {
  /** 基础标题哈希 */
  titleHash: string
  /** 清理后的标题 */
  cleanTitle: string
  /** URL路径哈希 */
  urlHash: string
  /** 域名 */
  domain: string
  /** 发布时间戳 */
  publishTimestamp: number
  /** 内容哈希（如果有） */
  contentHash?: string
  /** 关键词集合 */
  keywords: Set<string>
}

/**
 * 去重配置
 */
export interface DeduplicationConfig {
  /** 是否启用严格去重 */
  strictMode?: boolean
  /** 标题相似度阈值 (0-1) */
  titleSimilarityThreshold?: number
  /** URL相似度阈值 (0-1) */
  urlSimilarityThreshold?: number
  /** 时间窗口（毫秒），超过此时间的相似内容不去重 */
  timeWindow?: number
  /** 缓存TTL */
  cacheTTL?: number
  /** 最大缓存数量 */
  maxCacheSize?: number
  /** 是否启用域名去重 */
  enableDomainDedup?: boolean
  /** 是否启用关键词去重 */
  enableKeywordDedup?: boolean
}

/**
 * 去重统计
 */
export interface DeduplicationStats {
  总处理数量: number
  去重数量: number
  新增数量: number
  去重率: number
  缓存命中数: number
  缓存未命中数: number
}

/**
 * 内容去重Hook
 */
export function useContentDeduplication(config: DeduplicationConfig = {}) {
  const {
    strictMode = true,
    titleSimilarityThreshold = 0.85,
    urlSimilarityThreshold = 0.8,
    timeWindow = 30 * 60 * 1000, // 30分钟
    cacheTTL = 60 * 60 * 1000, // 1小时
    maxCacheSize = 10000,
    enableDomainDedup = true,
    enableKeywordDedup = true
  } = config

  // 缓存管理
  const cache = useCacheManagement<ContentFingerprint>('content_dedup')

  // 状态管理
  const [stats, setStats] = useState<DeduplicationStats>({
    总处理数量: 0,
    去重数量: 0,
    新增数量: 0,
    去重率: 0,
    缓存命中数: 0,
    缓存未命中数: 0
  })

  // 指纹缓存
  const fingerprintCacheRef = useRef<Map<string, ContentFingerprint>>(new Map())
  const urlMapRef = useRef<Map<string, string>>(new Map()) // URL -> ID映射
  const titleMapRef = useRef<Map<string, string[]>>(new Map()) // 标题哈希 -> ID列表

  // 更新统计信息
  const updateStats = useCallback((新增: boolean, 缓存命中: boolean) => {
    setStats(prev => {
      const 总处理数量 = prev.总处理数量 + 1
      const 去重数量 = 新增 ? prev.去重数量 : prev.去重数量 + 1
      const 新增数量 = 新增 ? prev.新增数量 + 1 : prev.新增数量
      const 缓存命中数 = 缓存命中 ? prev.缓存命中数 + 1 : prev.缓存命中数
      const 缓存未命中数 = !缓存命中 ? prev.缓存未命中数 + 1 : prev.缓存未命中数
      const 去重率 = 总处理数量 > 0 ? (去重数量 / 总处理数量) * 100 : 0

      return {
        总处理数量,
        去重数量,
        新增数量,
        去重率: Number(去重率.toFixed(2)),
        缓存命中数,
        缓存未命中数
      }
    })
  }, [])

  // 清理标题（去除标点、空格等）
  const cleanTitle = useCallback((title: string): string => {
    return title
      .toLowerCase()
      .replace(/[^\u4e00-\u9fa5a-z0-9\s]/g, '') // 保留中文、英文、数字、空格
      .replace(/\s+/g, ' ')
      .trim()
  }, [])

  // 生成简单哈希
  const generateHash = useCallback((text: string): string => {
    let hash = 0
    for (let i = 0; i < text.length; i++) {
      const char = text.charCodeAt(i)
      hash = ((hash << 5) - hash) + char
      hash = hash & hash // 转换为32位整数
    }
    return Math.abs(hash).toString(36)
  }, [])

  // 计算字符串相似度（Jaccard相似度）
  const calculateSimilarity = useCallback((str1: string, str2: string): number => {
    const set1 = new Set(str1.split(' '))
    const set2 = new Set(str2.split(' '))

    const intersection = new Set([...set1].filter(x => set2.has(x)))
    const union = new Set([...set1, ...set2])

    return intersection.size / union.size
  }, [])

  // 计算编辑距离
  const calculateEditDistance = useCallback((str1: string, str2: string): number => {
    const matrix = Array(str2.length + 1).fill(null).map(() =>
      Array(str1.length + 1).fill(null)
    )

    for (let i = 0; i <= str1.length; i++) matrix[0][i] = i
    for (let j = 0; j <= str2.length; j++) matrix[j][0] = j

    for (let j = 1; j <= str2.length; j++) {
      for (let i = 1; i <= str1.length; i++) {
        const indicator = str1[i - 1] === str2[j - 1] ? 0 : 1
        matrix[j][i] = Math.min(
          matrix[j][i - 1] + 1,     // deletion
          matrix[j - 1][i] + 1,     // insertion
          matrix[j - 1][i - 1] + indicator // substitution
        )
      }
    }

    return matrix[str2.length][str1.length]
  }, [])

  // 提取域名
  const extractDomain = useCallback((url: string): string => {
    try {
      const urlObj = new URL(url)
      return urlObj.hostname.replace('www.', '')
    } catch {
      return 'unknown'
    }
  }, [])

  // 解析发布时间
  const parsePublishTime = useCallback((publishTime?: string): number => {
    if (!publishTime) return Date.now()

    try {
      // 处理各种时间格式
      if (publishTime.includes('刚刚') || publishTime.includes('分钟前')) {
        return Date.now()
      }
      if (publishTime.includes('小时前')) {
        const hours = parseInt(publishTime) || 1
        return Date.now() - hours * 60 * 60 * 1000
      }
      if (publishTime.includes('天前')) {
        const days = parseInt(publishTime) || 1
        return Date.now() - days * 24 * 60 * 60 * 1000
      }

      // 尝试直接解析日期
      return new Date(publishTime).getTime()
    } catch {
      return Date.now()
    }
  }, [])

  // 生成内容指纹
  const generateFingerprint = useCallback((newsItem: NewsItem): ContentFingerprint => {
    const clean = cleanTitle(newsItem.title)
    const titleHash = generateHash(clean)
    const urlHash = generateHash(newsItem.url)
    const domain = extractDomain(newsItem.url)
    const publishTimestamp = parsePublishTime(newsItem.publishTime)

    // 提取关键词
    const keywords = new Set<string>()
    const words = clean.split(' ').filter(word => word.length > 1)
    words.forEach(word => keywords.add(word))

    // 从extra字段提取关键词
    if (newsItem.extra) {
      const extraWords = cleanTitle(newsItem.extra).split(' ')
      extraWords.forEach(word => {
        if (word.length > 2) keywords.add(word)
      })
    }

    // 生成内容哈希
    let contentHash: string | undefined
    if (newsItem.content || newsItem.extra) {
      const content = (newsItem.content || newsItem.extra)!.substring(0, 200)
      contentHash = generateHash(cleanTitle(content))
    }

    return {
      titleHash,
      cleanTitle: clean,
      urlHash,
      domain,
      publishTimestamp,
      contentHash,
      keywords
    }
  }, [cleanTitle, generateHash, extractDomain, parsePublishTime])

  // 检查标题相似性
  const checkTitleSimilarity = useCallback((fingerprint: ContentFingerprint, existing: ContentFingerprint): boolean => {
    // 完全匹配
    if (fingerprint.titleHash === existing.titleHash) return true

    // 相似度检查
    const similarity = calculateSimilarity(fingerprint.cleanTitle, existing.cleanTitle)
    if (similarity >= titleSimilarityThreshold) return true

    // 编辑距离检查
    const editDistance = calculateEditDistance(fingerprint.cleanTitle, existing.cleanTitle)
    const maxLength = Math.max(fingerprint.cleanTitle.length, existing.cleanTitle.length)
    const editSimilarity = 1 - (editDistance / maxLength)

    return editSimilarity >= titleSimilarityThreshold
  }, [titleSimilarityThreshold, calculateSimilarity, calculateEditDistance])

  // 检查URL相似性
  const checkURLSimilarity = useCallback((fingerprint: ContentFingerprint, existing: ContentFingerprint): boolean => {
    // 完全匹配
    if (fingerprint.urlHash === existing.urlHash) return true

    // 相似度检查
    const similarity = calculateSimilarity(fingerprint.url, existing.url)
    return similarity >= urlSimilarityThreshold
  }, [urlSimilarityThreshold, calculateSimilarity])

  // 检查时间窗口
  const checkTimeWindow = useCallback((fingerprint: ContentFingerprint, existing: ContentFingerprint): boolean => {
    const timeDiff = Math.abs(fingerprint.publishTimestamp - existing.publishTimestamp)
    return timeDiff <= timeWindow
  }, [timeWindow])

  // 检查域名去重
  const checkDomainDedup = useCallback((fingerprint: ContentFingerprint, existing: ContentFingerprint): boolean => {
    if (!enableDomainDedup) return false

    // 同域名且标题高度相似
    if (fingerprint.domain === existing.domain) {
      const titleSimilarity = calculateSimilarity(fingerprint.cleanTitle, existing.cleanTitle)
      return titleSimilarity >= (titleSimilarityThreshold * 1.1) // 更严格的阈值
    }

    return false
  }, [enableDomainDedup, titleSimilarityThreshold, calculateSimilarity])

  // 检查关键词去重
  const checkKeywordDedup = useCallback((fingerprint: ContentFingerprint, existing: ContentFingerprint): boolean => {
    if (!enableKeywordDedup) return false

    // 计算关键词交集
    const intersection = new Set([...fingerprint.keywords].filter(x => existing.keywords.has(x)))
    const union = new Set([...fingerprint.keywords, ...existing.keywords])

    // 如果关键词重叠度超过70%
    const keywordSimilarity = intersection.size / union.size
    return keywordSimilarity >= 0.7
  }, [enableKeywordDedup])

  // 综合去重检查
  const isDuplicate = useCallback((fingerprint: ContentFingerprint, existingFingerprint: ContentFingerprint): boolean => {
    // 严格模式：任一条件匹配即为重复
    if (strictMode) {
      return (
        checkTitleSimilarity(fingerprint, existingFingerprint) ||
        checkURLSimilarity(fingerprint, existingFingerprint) ||
        checkDomainDedup(fingerprint, existingFingerprint) ||
        checkKeywordDedup(fingerprint, existingFingerprint)
      )
    }

    // 宽松模式：需要多个条件匹配
    let matchCount = 0

    if (checkTitleSimilarity(fingerprint, existingFingerprint)) matchCount++
    if (checkURLSimilarity(fingerprint, existingFingerprint)) matchCount++
    if (checkDomainDedup(fingerprint, existingFingerprint)) matchCount++
    if (checkKeywordDedup(fingerprint, existingFingerprint)) matchCount++

    // 至少2个条件匹配才算重复
    return matchCount >= 2
  }, [strictMode, checkTitleSimilarity, checkURLSimilarity, checkDomainDedup, checkKeywordDedup])

  // 添加到缓存
  const addToCache = useCallback((id: string, fingerprint: ContentFingerprint) => {
    // 内存缓存
    fingerprintCacheRef.current.set(id, fingerprint)
    urlMapRef.current.set(fingerprint.urlHash, id)

    // 标题映射
    const existingIds = titleMapRef.current.get(fingerprint.titleHash) || []
    existingIds.push(id)
    titleMapRef.current.set(fingerprint.titleHash, existingIds)

    // 持久化缓存
    cache.set(`fingerprint_${id}`, fingerprint, { ttl: cacheTTL })

    // 清理过多的缓存
    if (fingerprintCacheRef.current.size > maxCacheSize) {
      const oldestId = fingerprintCacheRef.current.keys().next().value
      fingerprintCacheRef.current.delete(oldestId)
      urlMapRef.current.delete(fingerprint.urlHash)
      titleMapRef.current.delete(fingerprint.titleHash)
    }
  }, [cache, cacheTTL, maxCacheSize])

  // 从缓存获取
  const getFromCache = useCallback((id: string): ContentFingerprint | null => {
    // 优先从内存缓存获取
    let fingerprint = fingerprintCacheRef.current.get(id)

    if (!fingerprint) {
      // 从持久化缓存获取
      fingerprint = cache.get(`fingerprint_${id}`)
      if (fingerprint) {
        fingerprintCacheRef.current.set(id, fingerprint)
      }
    }

    return fingerprint || null
  }, [cache])

  // 检查是否为重复内容
  const checkDuplicate = useCallback((newsItem: NewsItem): { isDuplicate: boolean; reason?: string } => {
    const fingerprint = generateFingerprint(newsItem)
    const now = Date.now()

    // 检查URL直接匹配
    const existingUrlId = urlMapRef.current.get(fingerprint.urlHash)
    if (existingUrlId) {
      const existingFingerprint = fingerprintCacheRef.current.get(existingUrlId)
      if (existingFingerprint && checkTimeWindow(fingerprint, existingFingerprint)) {
        return { isDuplicate: true, reason: 'URL完全匹配' }
      }
    }

    // 检查标题相似
    const similarTitleIds = titleMapRef.current.get(fingerprint.titleHash) || []
    for (const similarId of similarTitleIds) {
      const existingFingerprint = fingerprintCacheRef.current.get(similarId)
      if (existingFingerprint && checkTimeWindow(fingerprint, existingFingerprint)) {
        if (isDuplicate(fingerprint, existingFingerprint)) {
          return { isDuplicate: true, reason: '标题相似' }
        }
      }
    }

    // 全量检查（用于新检测）
    for (const [existingId, existingFingerprint] of fingerprintCacheRef.current.entries()) {
      if (existingId === newsItem.id) continue

      if (checkTimeWindow(fingerprint, existingFingerprint) && isDuplicate(fingerprint, existingFingerprint)) {
        return { isDuplicate: true, reason: '内容相似' }
      }
    }

    return { isDuplicate: false }
  }, [generateFingerprint, checkTimeWindow, isDuplicate])

  // 过滤重复内容
  const filterDuplicates = useCallback((newsItems: NewsItem[]): NewsItem[] => {
    const uniqueItems: NewsItem[] = []
    const processedIds = new Set<string>()

    for (const item of newsItems) {
      // 检查缓存
      const cached = getFromCache(item.id)
      const cacheHit = !!cached

      if (cached) {
        updateStats(false, true)
        continue
      }

      // 生成指纹并检查重复
      const fingerprint = generateFingerprint(item)
      const duplicateResult = checkDuplicate(item)

      if (!duplicateResult.isDuplicate) {
        uniqueItems.push(item)
        addToCache(item.id, fingerprint)
        updateStats(true, false)
      } else {
        console.log(`去重: ${item.title} - ${duplicateResult.reason}`)
        updateStats(false, false)
      }

      processedIds.add(item.id)
    }

    return uniqueItems
  }, [getFromCache, generateFingerprint, checkDuplicate, addToCache, updateStats])

  // 重置统计
  const resetStats = useCallback(() => {
    setStats({
      总处理数量: 0,
      去重数量: 0,
      新增数量: 0,
      去重率: 0,
      缓存命中数: 0,
      缓存未命中数: 0
    })
  }, [])

  // 清理缓存
  const clearCache = useCallback(() => {
    fingerprintCacheRef.current.clear()
    urlMapRef.current.clear()
    titleMapRef.current.clear()
    cache.clear()
    resetStats()
  }, [cache, resetStats])

  // 获取缓存信息
  const getCacheInfo = useCallback(() => {
    return {
      memorySize: fingerprintCacheRef.current.size,
      urlMapSize: urlMapRef.current.size,
      titleMapSize: titleMapRef.current.size,
      maxSize: maxCacheSize,
      usage: (fingerprintCacheRef.current.size / maxCacheSize * 100).toFixed(2) + '%'
    }
  }, [maxCacheSize])

  // 定期清理过期缓存
  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now()
      const toDelete: string[] = []

      for (const [id, fingerprint] of fingerprintCacheRef.current.entries()) {
        const age = now - fingerprint.publishTimestamp
        if (age > cacheTTL) {
          toDelete.push(id)
        }
      }

      toDelete.forEach(id => {
        const fingerprint = fingerprintCacheRef.current.get(id)
        if (fingerprint) {
          fingerprintCacheRef.current.delete(id)
          urlMapRef.current.delete(fingerprint.urlHash)

          const titleIds = titleMapRef.current.get(fingerprint.titleHash) || []
          const filteredIds = titleIds.filter(id => id !== id)
          if (filteredIds.length === 0) {
            titleMapRef.current.delete(fingerprint.titleHash)
          } else {
            titleMapRef.current.set(fingerprint.titleHash, filteredIds)
          }
        }
      })

      if (toDelete.length > 0) {
        console.log(`清理了 ${toDelete.length} 个过期指纹`)
      }
    }, 10 * 60 * 1000) // 每10分钟清理一次

    return () => clearInterval(interval)
  }, [cacheTTL])

  return {
    // 主要功能
    filterDuplicates,
    checkDuplicate,
    generateFingerprint,

    // 统计信息
    stats,
    resetStats,
    getCacheInfo,

    // 缓存管理
    clearCache,
    getFromCache,

    // 配置
    config: {
      strictMode,
      titleSimilarityThreshold,
      urlSimilarityThreshold,
      timeWindow,
      enableDomainDedup,
      enableKeywordDedup
    }
  }
}

/**
 * 简化版内容去重Hook
 */
export function useSimpleContentDeduplication() {
  return useContentDeduplication({
    strictMode: false,
    titleSimilarityThreshold: 0.9,
    urlSimilarityThreshold: 0.95,
    enableDomainDedup: true,
    enableKeywordDedup: false,
    timeWindow: 15 * 60 * 1000 // 15分钟
  })
}