import { useState, useCallback, useRef, useEffect } from 'react'
import { useContentDeduplication, type NewsItem } from './useContentDeduplication'
import { useContentValidation, type ValidationResult } from './useContentValidation'

/**
 * 内容保证结果
 */
export interface ContentGuaranteeResult {
  /** 原始项目 */
  original: NewsItem
  /** 是否有效 */
  isValid: boolean
  /** 是否为新内容 */
  isNew: boolean
  /** 验证结果 */
  validation: ValidationResult
  /** 处理时间戳 */
  processedAt: number
  /** 处理阶段 */
  stage: 'validation' | 'deduplication' | 'passed' | 'rejected'
}

/**
 * 内容保证配置
 */
export interface ContentGuaranteeConfig {
  /** 是否启用去重 */
  enableDeduplication?: boolean
  /** 是否启用验证 */
  enableValidation?: boolean
  /** 是否启用严格模式 */
  strictMode?: boolean
  /** 是否保证最少内容数量 */
  guaranteeMinimum?: boolean
  /** 最少内容数量 */
  minimumCount?: number
  /** 是否启用内容增强 */
  enableEnhancement?: boolean
  /** 是否记录处理日志 */
  enableLogging?: boolean
  /** 最大处理队列长度 */
  maxQueueSize?: number
  /** 处理超时时间（毫秒） */
  processingTimeout?: number
}

/**
 * 内容增强结果
 */
export interface ContentEnhancement {
  /** 增强的标题 */
  enhancedTitle?: string
  /** 增强的描述 */
  enhancedDescription?: string
  /** 增强的标签 */
  enhancedTags?: string[]
  /** 优先级分数 */
  priorityScore?: number
  /** 推荐指数 */
  recommendationScore?: number
}

/**
 * 内容保证Hook
 * 确保实时内容的质量和新颖性
 */
export function useContentGuarantee(config: ContentGuaranteeConfig = {}) {
  const {
    enableDeduplication = true,
    enableValidation = true,
    strictMode = false,
    guaranteeMinimum = false,
    minimumCount = 10,
    enableEnhancement = true,
    enableLogging = true,
    maxQueueSize = 1000,
    processingTimeout = 5000
  } = config

  // 去重和验证Hook
  const deduplication = useContentDeduplication({
    strictMode,
    titleSimilarityThreshold: strictMode ? 0.9 : 0.8,
    enableDomainDedup: true,
    enableKeywordDedup: strictMode
  })

  const validation = useContentValidation({
    qualityThreshold: strictMode ? 80 : 60,
    strictMode,
    validateURL: true,
    checkSourceCredibility: !strictMode,
    enableTimelinessCheck: true,
    timelinessWindow: strictMode ? 12 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000
  })

  // 状态管理
  const [processingQueue, setProcessingQueue] = useState<NewsItem[]>([])
  const [processedHistory, setProcessedHistory] = useState<ContentGuaranteeResult[]>([])
  const [isProcessing, setIsProcessing] = useState(false)
  const [stats, setStats] = useState({
    totalReceived: 0,
    totalProcessed: 0,
    validContent: 0,
    newContent: 0,
    rejectedContent: 0,
    averageProcessingTime: 0,
    queueLength: 0
  })

  // 处理队列引用
  const processingQueueRef = useRef<NewsItem[]>([])
  const isProcessingRef = useRef(false)
  const processingTimerRef = useRef<NodeJS.Timeout>()

  // 日志记录
  const log = useCallback((message: string, data?: any) => {
    if (enableLogging) {
      console.log(`[ContentGuarantee] ${new Date().toISOString()} - ${message}`, data)
    }
  }, [enableLogging])

  // 内容增强
  const enhanceContent = useCallback((newsItem: NewsItem): ContentEnhancement => {
    if (!enableEnhancement) {
      return {}
    }

    const enhancement: ContentEnhancement = {}

    // 计算优先级分数
    let priorityScore = 50

    // 基于来源的优先级
    const highPrioritySources = ['新华网', '人民网', '央视新闻', '澎湃新闻']
    if (highPrioritySources.includes(newsItem.source)) {
      priorityScore += 20
    }

    // 基于时效性的优先级
    if (newsItem.publishTime?.includes('刚刚') || newsItem.publishTime?.includes('分钟前')) {
      priorityScore += 15
    }

    // 基于热度的优先级
    if (newsItem.hotRank) {
      priorityScore += 10
    }

    // 基于标题长度的优先级
    const titleLength = newsItem.title.length
    if (titleLength >= 20 && titleLength <= 80) {
      priorityScore += 5
    }

    enhancement.priorityScore = Math.min(100, priorityScore)

    // 计算推荐指数
    let recommendationScore = enhancement.priorityScore

    // 基于内容完整性的加分
    if (newsItem.content) recommendationScore += 10
    if (newsItem.extra) recommendationScore += 5
    if (newsItem.author) recommendationScore += 5

    enhancement.recommendationScore = Math.min(100, recommendationScore)

    // 增强标题（移除无意义前缀）
    let enhancedTitle = newsItem.title
    const uselessPrefixes = ['【', '〖', '『', '「', '（', '(']
    for (const prefix of uselessPrefixes) {
      if (enhancedTitle.startsWith(prefix)) {
        const endIndex = enhancedTitle.indexOf(prefix === '【' ? '】' :
                                   prefix === '〖' ? '〗' :
                                   prefix === '『' ? '』' :
                                   prefix === '「' ? '」' :
                                   prefix === '（' ? '）' : ')')
        if (endIndex > 0) {
          enhancedTitle = enhancedTitle.substring(endIndex + 1).trim()
        }
      }
    }

    if (enhancedTitle !== newsItem.title) {
      enhancement.enhancedTitle = enhancedTitle
    }

    // 生成标签
    const tags: string[] = []

    // 基于来源的标签
    if (newsItem.source.includes('微博')) tags.push('社交媒体')
    if (newsItem.source.includes('知乎')) tags.push('知识问答')
    if (newsItem.source.includes('B站') || newsItem.source.includes('哔哩哔哩')) tags.push('视频')
    if (newsItem.source.includes('抖音')) tags.push('短视频')

    // 基于标题关键词的标签
    const techKeywords = ['AI', '人工智能', '机器学习', '算法', '编程', '开发', '技术']
    const financeKeywords = ['股票', '基金', '投资', '理财', '经济', '金融']
    const entertainmentKeywords = ['明星', '电影', '音乐', '娱乐', '综艺']

    const title = newsItem.title.toLowerCase()
    if (techKeywords.some(keyword => title.includes(keyword.toLowerCase()))) {
      tags.push('科技')
    }
    if (financeKeywords.some(keyword => title.includes(keyword.toLowerCase()))) {
      tags.push('财经')
    }
    if (entertainmentKeywords.some(keyword => title.includes(keyword.toLowerCase()))) {
      tags.push('娱乐')
    }

    if (tags.length > 0) {
      enhancement.enhancedTags = tags.slice(0, 3) // 最多3个标签
    }

    return enhancement
  }, [enableEnhancement])

  // 处理单个新闻项目
  const processNewsItem = useCallback(async (newsItem: NewsItem): Promise<ContentGuaranteeResult> => {
    const startTime = Date.now()
    let stage: ContentGuaranteeResult['stage'] = 'validation'

    try {
      log('开始处理新闻项目', { id: newsItem.id, title: newsItem.title.substring(0, 50) })

      // 步骤1: 验证
      let validation: ValidationResult
      if (enableValidation) {
        validation = validation.validate(newsItem)
        if (!validation.isValid) {
          const processingTime = Date.now() - startTime
          log('内容验证失败', {
            reasons: validation.rejectionReasons,
            score: validation.qualityScore.totalScore
          })

          return {
            original: newsItem,
            isValid: false,
            isNew: false,
            validation,
            processedAt: Date.now(),
            stage: 'rejected'
          }
        }
      } else {
        validation = {
          isValid: true,
          qualityScore: {
            totalScore: 100,
            titleScore: 100,
            contentScore: 100,
            sourceScore: 100,
            timelinessScore: 100,
            completenessScore: 100
          },
          rejectionReasons: [],
          warnings: []
        }
      }

      stage = 'deduplication'

      // 步骤2: 去重检查
      let isNew = true
      if (enableDeduplication) {
        const duplicateResult = deduplication.checkDuplicate(newsItem)
        if (duplicateResult.isDuplicate) {
          const processingTime = Date.now() - startTime
          log('内容重复', { reason: duplicateResult.reason })

          return {
            original: newsItem,
            isValid: true,
            isNew: false,
            validation,
            processedAt: Date.now(),
            stage: 'rejected'
          }
        }

        // 添加到去重缓存
        const fingerprint = deduplication.generateFingerprint(newsItem)
        deduplication.addToCache(newsItem.id, fingerprint)
      }

      stage = 'passed'

      // 步骤3: 内容增强
      if (enableEnhancement) {
        const enhancement = enhanceContent(newsItem)
        // 这里可以将增强后的内容添加到原对象中
        // 但为了保持原始数据不变，我们只记录增强信息
        log('内容增强完成', enhancement)
      }

      const processingTime = Date.now() - startTime
      log('新闻项目处理成功', { processingTime, stage })

      return {
        original: newsItem,
        isValid: true,
        isNew,
        validation,
        processedAt: Date.now(),
        stage: 'passed'
      }

    } catch (error) {
      const processingTime = Date.now() - startTime
      log('处理新闻项目时发生错误', { error: (error as Error).message, processingTime })

      return {
        original: newsItem,
        isValid: false,
        isNew: false,
        validation: {
          isValid: false,
          qualityScore: {
            totalScore: 0,
            titleScore: 0,
            contentScore: 0,
            sourceScore: 0,
            timelinessScore: 0,
            completenessScore: 0
          },
          rejectionReasons: ['处理过程中发生错误'],
          warnings: []
        },
        processedAt: Date.now(),
        stage: 'rejected'
      }
    }
  }, [enableValidation, enableDeduplication, enableEnhancement, validation, deduplication, enhanceContent, log])

  // 处理队列
  const processQueue = useCallback(async () => {
    if (isProcessingRef.current || processingQueueRef.current.length === 0) {
      return
    }

    isProcessingRef.current = true
    setIsProcessing(true)

    const startTime = Date.now()
    let processedCount = 0

    try {
      while (processingQueueRef.current.length > 0 && processedCount < 10) { // 每次最多处理10个
        const newsItem = processingQueueRef.current.shift()!

        try {
          const result = await Promise.race([
            processNewsItem(newsItem),
            new Promise<ContentGuaranteeResult>((_, reject) =>
              setTimeout(() => reject(new Error('Processing timeout')), processingTimeout)
            )
          ])

          setProcessedHistory(prev => [...prev.slice(-199), result])
          processedCount++

          // 更新统计
          setStats(prev => {
            const newTotalProcessed = prev.totalProcessed + 1
            const newValidContent = prev.validContent + (result.isValid ? 1 : 0)
            const newNewContent = prev.newContent + (result.isNew ? 1 : 0)
            const newRejectedContent = prev.rejectedContent + (result.isValid ? 0 : 1)
            const processingTime = Date.now() - startTime
            const newAverageTime = (prev.averageProcessingTime * prev.totalProcessed + processingTime) / newTotalProcessed

            return {
              ...prev,
              totalProcessed: newTotalProcessed,
              validContent: newValidContent,
              newContent: newNewContent,
              rejectedContent: newRejectedContent,
              averageProcessingTime: Math.round(newAverageTime),
              queueLength: processingQueueRef.current.length
            }
          })

        } catch (error) {
          console.error('处理新闻项目失败:', error)
          // 继续处理其他项目
        }
      }

      // 更新队列状态
      setProcessingQueue([...processingQueueRef.current])
      setStats(prev => ({ ...prev, queueLength: processingQueueRef.current.length }))

    } finally {
      isProcessingRef.current = false
      setIsProcessing(false)
      log(`队列处理完成`, { processedCount, remainingItems: processingQueueRef.current.length })
    }
  }, [processNewsItem, processingTimeout, log])

  // 添加内容到处理队列
  const addContent = useCallback((newsItems: NewsItem[]): Promise<void> => {
    return new Promise((resolve) => {
      const validItems = newsItems.filter(item => item && item.id && item.title && item.url)

      if (validItems.length === 0) {
        log('没有有效的内容需要添加')
        resolve()
        return
      }

      // 检查队列长度限制
      if (processingQueueRef.current.length >= maxQueueSize) {
        log('处理队列已满，丢弃最旧的项目')
        processingQueueRef.current = processingQueueRef.current.slice(-maxQueueSize + validItems.length)
      }

      // 添加新项目到队列
      processingQueueRef.current.push(...validItems)
      setProcessingQueue([...processingQueueRef.current])

      // 更新统计
      setStats(prev => ({
        ...prev,
        totalReceived: prev.totalReceived + validItems.length,
        queueLength: processingQueueRef.current.length
      }))

      log(`添加 ${validItems.length} 个新闻项目到处理队列`, {
        queueLength: processingQueueRef.current.length,
        totalReceived: stats.totalReceived + validItems.length
      })

      // 触发处理
      if (!isProcessingRef.current) {
        setTimeout(() => processQueue(), 100)
      }

      resolve()
    })
  }, [maxQueueSize, processQueue, log, stats.totalReceived])

  // 获取有效内容
  const getValidContent = useCallback((limit?: number): NewsItem[] => {
    const validResults = processedHistory.filter(result => result.isValid && result.isNew)
    const sortedResults = validResults.sort((a, b) => b.processedAt - a.processedAt)
    const limitedResults = limit ? sortedResults.slice(0, limit) : sortedResults
    return limitedResults.map(result => result.original)
  }, [processedHistory])

  // 获取最新内容
  const getLatestContent = useCallback((count: number = 10): NewsItem[] => {
    const latestResults = processedHistory
      .filter(result => result.isValid && result.isNew)
      .sort((a, b) => b.processedAt - a.processedAt)
      .slice(0, Math.max(count, minimumCount))

    // 如果内容不足，放宽标准
    if (guaranteeMinimum && latestResults.length < minimumCount) {
      const additionalResults = processedHistory
        .filter(result => result.isValid)
        .sort((a, b) => b.processedAt - a.processedAt)
        .slice(0, minimumCount - latestResults.length)

      return [...latestResults, ...additionalResults].map(result => result.original)
    }

    return latestResults.map(result => result.original)
  }, [processedHistory, guaranteeMinimum, minimumCount])

  // 获取处理历史
  const getProcessingHistory = useCallback((limit?: number): ContentGuaranteeResult[] => {
    return limit ? processedHistory.slice(-limit) : processedHistory
  }, [processedHistory])

  // 清理历史记录
  const clearHistory = useCallback(() => {
    setProcessedHistory([])
    deduplication.clearCache()
    validation.resetStats()
    setStats({
      totalReceived: 0,
      totalProcessed: 0,
      validContent: 0,
      newContent: 0,
      rejectedContent: 0,
      averageProcessingTime: 0,
      queueLength: 0
    })
    log('历史记录已清理')
  }, [deduplication, validation, log])

  // 重置统计
  const resetStats = useCallback(() => {
    setStats({
      totalReceived: 0,
      totalProcessed: 0,
      validContent: 0,
      newContent: 0,
      rejectedContent: 0,
      averageProcessingTime: 0,
      queueLength: processingQueueRef.current.length
    })
    validation.resetStats()
    deduplication.resetStats()
    log('统计信息已重置')
  }, [validation, deduplication, log])

  // 启动队列处理定时器
  useEffect(() => {
    const timer = setInterval(() => {
      if (processingQueueRef.current.length > 0 && !isProcessingRef.current) {
        processQueue()
      }
    }, 1000) // 每秒检查一次

    return () => clearInterval(timer)
  }, [processQueue])

  // 组件卸载时清理
  useEffect(() => {
    return () => {
      if (processingTimerRef.current) {
        clearTimeout(processingTimerRef.current)
      }
    }
  }, [])

  return {
    // 主要功能
    addContent,
    getValidContent,
    getLatestContent,

    // 状态信息
    isProcessing,
    queueLength: processingQueue.length,
    stats,

    // 历史记录
    getProcessingHistory,
    clearHistory,
    resetStats,

    // 配置
    config: {
      enableDeduplication,
      enableValidation,
      strictMode,
      guaranteeMinimum,
      minimumCount,
      enableEnhancement,
      enableLogging
    },

    // 内部Hook（用于高级用法）
    deduplication,
    validation,
    enhanceContent
  }
}

/**
 * 简化版内容保证Hook
 */
export function useSimpleContentGuarantee() {
  return useContentGuarantee({
    enableDeduplication: true,
    enableValidation: false,
    strictMode: false,
    guaranteeMinimum: true,
    minimumCount: 5,
    enableEnhancement: false,
    enableLogging: false
  })
}