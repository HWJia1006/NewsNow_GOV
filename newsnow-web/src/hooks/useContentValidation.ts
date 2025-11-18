import { useState, useCallback, useRef, useEffect } from 'react'
import type { NewsItem } from './useContentDeduplication'

/**
 * 内容质量评分
 */
export interface ContentQualityScore {
  /** 总分 (0-100) */
  totalScore: number
  /** 标题质量分 */
  titleScore: number
  /** 内容质量分 */
  contentScore: number
  /** 来源质量分 */
  sourceScore: number
  /** 时效性分 */
  timelinessScore: number
  /** 完整性分 */
  completenessScore: number
}

/**
 * 验证结果
 */
export interface ValidationResult {
  /** 是否通过验证 */
  isValid: boolean
  /** 质量评分 */
  qualityScore: ContentQualityScore
  /** 拒绝原因 */
  rejectionReasons: string[]
  /** 警告信息 */
  warnings: string[]
}

/**
 * 内容过滤规则
 */
export interface FilterRule {
  /** 规则ID */
  id: string
  /** 规则名称 */
  name: string
  /** 是否启用 */
  enabled: boolean
  /** 规则类型 */
  type: 'title' | 'content' | 'url' | 'source' | 'keyword'
  /** 匹配模式 */
  pattern: 'include' | 'exclude' | 'regex'
  /** 匹配内容 */
  match: string | RegExp
  /** 严重程度 */
  severity: 'error' | 'warning' | 'info'
  /** 描述 */
  description: string
}

/**
 * 验证配置
 */
export interface ValidationConfig {
  /** 质量阈值 */
  qualityThreshold?: number
  /** 是否启用严格模式 */
  strictMode?: boolean
  /** 最大标题长度 */
  maxTitleLength?: number
  /** 最小标题长度 */
  minTitleLength?: number
  /** 是否验证URL格式 */
  validateURL?: boolean
  /** 是否检查来源可信度 */
  checkSourceCredibility?: boolean
  /** 是否启用时效性检查 */
  enableTimelinessCheck?: boolean
  /** 时间窗口（毫秒） */
  timelinessWindow?: number
  /** 自定义过滤规则 */
  customRules?: FilterRule[]
}

/**
 * 内容验证Hook
 */
export function useContentValidation(config: ValidationConfig = {}) {
  const {
    qualityThreshold = 60,
    strictMode = false,
    maxTitleLength = 200,
    minTitleLength = 10,
    validateURL = true,
    checkSourceCredibility = true,
    enableTimelinessCheck = true,
    timelinessWindow = 24 * 60 * 60 * 1000, // 24小时
    customRules = []
  } = config

  // 状态管理
  const [validationHistory, setValidationHistory] = useState<ValidationResult[]>([])
  const [stats, setStats] = useState({
    totalValidated: 0,
    passed: 0,
    failed: 0,
    averageQuality: 0
  })

  // 可信来源列表
  const credibleSourcesRef = useRef<Set<string>>(new Set([
    '新华网', '人民网', '央视新闻', '澎湃新闻', '新京报', '中国新闻网',
    '新浪新闻', '腾讯新闻', '网易新闻', '搜狐新闻', '凤凰网',
    '知乎', '微博', 'B站', '抖音', '小红书',
    '财新网', '第一财经', '界面新闻', '36氪', '虎嗅',
    'IT之家', 'CSDN', '掘金', 'InfoQ', 'GitHub'
  ]))

  // 垃圾内容关键词
  const spamKeywordsRef = useRef<Set<string>>(new Set([
    '广告', '推广', '营销', '代理', '加盟', '招商',
    '赚钱', '暴利', '日赚', '轻松', '快速',
    '点击', '下载', '注册', '免费', '试用'
  ]))

  // 验证标题质量
  const validateTitleQuality = useCallback((title: string): { score: number; issues: string[] } => {
    let score = 100
    const issues: string[] = []

    // 长度检查
    if (title.length < minTitleLength) {
      score -= 20
      issues.push('标题过短')
    }
    if (title.length > maxTitleLength) {
      score -= 15
      issues.push('标题过长')
    }

    // 检查是否包含垃圾关键词
    const hasSpam = Array.from(spamKeywordsRef.current.values()).some(keyword =>
      title.toLowerCase().includes(keyword)
    )
    if (hasSpam) {
      score -= 30
      issues.push('标题包含垃圾信息关键词')
    }

    // 检查是否全为大写或全为小写
    if (title === title.toUpperCase() || title === title.toLowerCase()) {
      score -= 10
      issues.push('标题格式不规范')
    }

    // 检查标点符号使用
    const punctuationCount = (title.match(/[！？。，；：""''（）【】]/g) || []).length
    if (punctuationCount > title.length * 0.2) {
      score -= 15
      issues.push('标题标点符号过多')
    }

    // 检查数字和字母比例
    const nonChineseChars = title.replace(/[\u4e00-\u9fa5]/g, '').length
    const chineseRatio = (title.length - nonChineseChars) / title.length
    if (chineseRatio < 0.3) {
      score -= 10
      issues.push('标题中文字符比例过低')
    }

    return { score: Math.max(0, score), issues }
  }, [minTitleLength, maxTitleLength])

  // 验证URL格式
  const validateURLFormat = useCallback((url: string): { score: number; issues: string[] } => {
    let score = 100
    const issues: string[] = []

    try {
      const urlObj = new URL(url)

      // 检查协议
      if (!['http:', 'https:'].includes(urlObj.protocol)) {
        score -= 50
        issues.push('URL协议不安全')
      }

      // 检查域名
      if (!urlObj.hostname) {
        score -= 40
        issues.push('URL域名无效')
      }

      // 检查路径
      if (urlObj.pathname.length < 2) {
        score -= 20
        issues.push('URL路径过短')
      }

      // 检查参数过多
      if (urlObj.search.split('&').length > 10) {
        score -= 15
        issues.push('URL参数过多')
      }

    } catch (error) {
      score = 0
      issues.push('URL格式无效')
    }

    return { score: Math.max(0, score), issues }
  }, [])

  // 验证来源可信度
  const validateSourceCredibility = useCallback((source: string): { score: number; issues: string[] } => {
    let score = 50 // 默认分数
    const issues: string[] = []

    // 检查是否为可信来源
    if (credibleSourcesRef.current.has(source)) {
      score = 100
    } else {
      score = 70
      issues.push('来源可信度未知')
    }

    // 检查来源名称质量
    if (source.length < 2) {
      score -= 20
      issues.push('来源名称过短')
    }

    if (source.length > 20) {
      score -= 10
      issues.push('来源名称过长')
    }

    // 检查是否包含特殊字符
    if (/[^a-zA-Z0-9\u4e00-\u9fa5]/.test(source)) {
      score -= 15
      issues.push('来源名称包含特殊字符')
    }

    return { score: Math.max(0, score), issues }
  }, [])

  // 验证时效性
  const validateTimeliness = useCallback((publishTime?: string): { score: number; issues: string[] } => {
    let score = 100
    const issues: string[] = []

    if (!publishTime) {
      score = 50
      issues.push('缺少发布时间信息')
      return { score, issues }
    }

    try {
      let publishTimestamp: number

      // 解析时间
      if (publishTime.includes('刚刚') || publishTime.includes('分钟前')) {
        publishTimestamp = Date.now()
      } else if (publishTime.includes('小时前')) {
        const hours = parseInt(publishTime) || 1
        publishTimestamp = Date.now() - hours * 60 * 60 * 1000
      } else if (publishTime.includes('天前')) {
        const days = parseInt(publishTime) || 1
        publishTimestamp = Date.now() - days * 24 * 60 * 60 * 1000
      } else {
        publishTimestamp = new Date(publishTime).getTime()
      }

      const now = Date.now()
      const age = now - publishTimestamp

      // 检查是否为未来时间
      if (age < 0) {
        score = 0
        issues.push('发布时间为未来时间')
      } else if (age > timelinessWindow) {
        // 超过时间窗口
        const overdue = age - timelinessWindow
        const overdueHours = Math.floor(overdue / (60 * 60 * 1000))
        score = Math.max(0, 100 - (overdueHours / 24) * 20) // 每超过一天扣20分
        issues.push(`内容过时 ${overdueHours} 小时`)
      }

    } catch (error) {
      score = 30
      issues.push('发布时间格式解析失败')
    }

    return { score: Math.max(0, score), issues }
  }, [timelinessWindow])

  // 验证完整性
  const validateCompleteness = useCallback((newsItem: NewsItem): { score: number; issues: string[] } => {
    let score = 100
    const issues: string[] = []

    // 必需字段检查
    if (!newsItem.id) {
      score -= 20
      issues.push('缺少ID字段')
    }

    if (!newsItem.title) {
      score -= 30
      issues.push('缺少标题字段')
    }

    if (!newsItem.url) {
      score -= 25
      issues.push('缺少URL字段')
    }

    if (!newsItem.source) {
      score -= 15
      issues.push('缺少来源字段')
    }

    // 可选字段加分
    if (newsItem.publishTime) score += 5
    if (newsItem.hotRank) score += 3
    if (newsItem.extra) score += 2
    if (newsItem.content) score += 10
    if (newsItem.author) score += 5

    return { score: Math.max(0, Math.min(100, score)), issues }
  }, [])

  // 应用自定义规则
  const applyCustomRules = useCallback((newsItem: NewsItem): { rejections: string[]; warnings: string[] } => {
    const rejections: string[] = []
    const warnings: string[] = []

    for (const rule of customRules) {
      if (!rule.enabled) continue

      let text = ''
      switch (rule.type) {
        case 'title':
          text = newsItem.title
          break
        case 'content':
          text = newsItem.content || newsItem.extra || ''
          break
        case 'url':
          text = newsItem.url
          break
        case 'source':
          text = newsItem.source
          break
        case 'keyword':
          text = `${newsItem.title} ${newsItem.extra || ''} ${newsItem.content || ''}`
          break
      }

      let matches = false
      if (rule.pattern === 'regex' && rule.match instanceof RegExp) {
        matches = rule.match.test(text)
      } else if (typeof rule.match === 'string') {
        matches = rule.pattern === 'include'
          ? text.includes(rule.match)
          : text.includes(rule.match)
      }

      if (matches) {
        if (rule.severity === 'error') {
          rejections.push(rule.description)
        } else if (rule.severity === 'warning') {
          warnings.push(rule.description)
        }
      }
    }

    return { rejections, warnings }
  }, [customRules])

  // 综合验证
  const validate = useCallback((newsItem: NewsItem): ValidationResult => {
    const rejectionReasons: string[] = []
    const warnings: string[] = []

    // 标题质量验证
    const titleValidation = validateTitleQuality(newsItem.title)
    const titleScore = titleValidation.score
    rejectionReasons.push(...titleValidation.issues)

    // URL格式验证
    const urlScore = validateURL ? validateURLFormat(newsItem.url).score : 100
    if (validateURL) {
      const urlValidation = validateURLFormat(newsItem.url)
      urlScore
      rejectionReasons.push(...urlValidation.issues)
    }

    // 来源可信度验证
    const sourceValidation = validateSourceCredibility(newsItem.source)
    const sourceScore = sourceValidation.score
    if (checkSourceCredibility) {
      rejectionReasons.push(...sourceValidation.issues)
    }

    // 时效性验证
    const timelinessValidation = validateTimeliness(newsItem.publishTime)
    const timelinessScore = timelinessValidation.score
    if (enableTimelinessCheck) {
      rejectionReasons.push(...timelinessValidation.issues)
    }

    // 完整性验证
    const completenessValidation = validateCompleteness(newsItem)
    const completenessScore = completenessValidation.score
    rejectionReasons.push(...completenessValidation.issues)

    // 应用自定义规则
    const customValidation = applyCustomRules(newsItem)
    rejectionReasons.push(...customValidation.rejections)
    warnings.push(...customValidation.warnings)

    // 计算总分
    const totalScore = Math.round(
      (titleScore * 0.3 +
       (validateURL ? urlScore : 100) * 0.2 +
       (checkSourceCredibility ? sourceScore : 100) * 0.2 +
       (enableTimelinessCheck ? timelinessScore : 100) * 0.2 +
       completenessScore * 0.1)
    )

    // 确定是否通过验证
    const isValid = strictMode
      ? totalScore >= qualityThreshold && rejectionReasons.length === 0
      : totalScore >= qualityThreshold

    const qualityScore: ContentQualityScore = {
      totalScore,
      titleScore,
      contentScore: 100, // 内容质量暂未实现
      sourceScore,
      timelinessScore,
      completenessScore
    }

    const result: ValidationResult = {
      isValid,
      qualityScore,
      rejectionReasons,
      warnings
    }

    // 更新历史记录
    setValidationHistory(prev => [...prev.slice(-99), result])

    // 更新统计
    setStats(prev => {
      const newTotal = prev.totalValidated + 1
      const newPassed = prev.passed + (isValid ? 1 : 0)
      const newFailed = prev.failed + (isValid ? 0 : 1)
      const newAverage = (prev.averageQuality * prev.totalValidated + totalScore) / newTotal

      return {
        totalValidated: newTotal,
        passed: newPassed,
        failed: newFailed,
        averageQuality: Math.round(newAverage)
      }
    })

    return result
  }, [
    strictMode, qualityThreshold, validateURL, checkSourceCredibility,
    enableTimelinessCheck, validateTitleQuality, validateURLFormat,
    validateSourceCredibility, validateTimeliness, validateCompleteness,
    applyCustomRules
  ])

  // 批量验证
  const validateBatch = useCallback((newsItems: NewsItem[]): ValidationResult[] => {
    return newsItems.map(item => validate(item))
  }, [validate])

  // 过滤无效内容
  const filterValidContent = useCallback((newsItems: NewsItem[]): NewsItem[] => {
    return newsItems.filter(item => validate(item).isValid)
  }, [validate])

  // 添加可信来源
  const addCredibleSource = useCallback((source: string) => {
    credibleSourcesRef.current.add(source)
  }, [])

  // 移除可信来源
  const removeCredibleSource = useCallback((source: string) => {
    credibleSourcesRef.current.delete(source)
  }, [])

  // 添加垃圾关键词
  const addSpamKeyword = useCallback((keyword: string) => {
    spamKeywordsRef.current.add(keyword.toLowerCase())
  }, [])

  // 重置统计
  const resetStats = useCallback(() => {
    setStats({
      totalValidated: 0,
      passed: 0,
      failed: 0,
      averageQuality: 0
    })
    setValidationHistory([])
  }, [])

  // 获取验证历史
  const getValidationHistory = useCallback((limit?: number): ValidationResult[] => {
    return limit ? validationHistory.slice(-limit) : validationHistory
  }, [validationHistory])

  return {
    // 验证功能
    validate,
    validateBatch,
    filterValidContent,

    // 配置管理
    addCredibleSource,
    removeCredibleSource,
    addSpamKeyword,

    // 统计信息
    stats,
    validationHistory: getValidationHistory,
    resetStats,

    // 配置
    config: {
      qualityThreshold,
      strictMode,
      maxTitleLength,
      minTitleLength,
      validateURL,
      checkSourceCredibility,
      enableTimelinessCheck,
      timelinessWindow
    }
  }
}

/**
 * 简化版内容验证Hook
 */
export function useSimpleContentValidation() {
  return useContentValidation({
    qualityThreshold: 50,
    strictMode: false,
    validateURL: true,
    checkSourceCredibility: false,
    enableTimelinessCheck: true,
    timelinessWindow: 48 * 60 * 60 * 1000 // 48小时
  })
}