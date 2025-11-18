import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import {
  useContentGuarantee,
  useContentDeduplication,
  useContentValidation,
  type NewsItem,
  type ContentGuaranteeResult,
  type DeduplicationStats,
  type ValidationResult
} from '../hooks'

interface ContentQualityMonitorProps {
  /** 新闻数据源 */
  newsData?: NewsItem[]
  /** 是否显示详细统计 */
  showDetailedStats?: boolean
  /** 是否启用自动刷新 */
  enableAutoRefresh?: boolean
  /** 刷新间隔（毫秒） */
  refreshInterval?: number
}

/**
 * 内容质量监控组件
 * 实时监控和展示内容质量指标
 */
export function ContentQualityMonitor({
  newsData = [],
  showDetailedStats = false,
  enableAutoRefresh = false,
  refreshInterval = 10000
}: ContentQualityMonitorProps) {
  // 内容保证系统
  const contentGuarantee = useContentGuarantee({
    enableDeduplication: true,
    enableValidation: true,
    strictMode: false,
    guaranteeMinimum: true,
    minimumCount: 5,
    enableEnhancement: true,
    enableLogging: true
  })

  // 去重系统（独立用于统计）
  const deduplication = useContentDeduplication({
    strictMode: false,
    titleSimilarityThreshold: 0.8,
    enableDomainDedup: true,
    enableKeywordDedup: true
  })

  // 验证系统（独立用于统计）
  const validation = useContentValidation({
    qualityThreshold: 60,
    strictMode: false,
    validateURL: true,
    checkSourceCredibility: true,
    enableTimelinessCheck: true
  })

  // 组件状态
  const [processedResults, setProcessedResults] = useState<ContentGuaranteeResult[]>([])
  const [isExpanded, setIsExpanded] = useState(false)
  const [lastUpdate, setLastUpdate] = useState(Date.now())

  // 处理新闻数据
  useEffect(() => {
    if (newsData.length > 0) {
      contentGuarantee.addContent(newsData)

      // 获取处理结果
      const results = contentGuarantee.getProcessingHistory(20)
      setProcessedResults(results)
      setLastUpdate(Date.now())
    }
  }, [newsData, contentGuarantee])

  // 自动刷新
  useEffect(() => {
    if (!enableAutoRefresh) return

    const interval = setInterval(() => {
      const results = contentGuarantee.getProcessingHistory(20)
      setProcessedResults(results)
      setLastUpdate(Date.now())
    }, refreshInterval)

    return () => clearInterval(interval)
  }, [enableAutoRefresh, refreshInterval, contentGuarantee])

  // 获取状态颜色
  const getStatusColor = (score: number): string => {
    if (score >= 80) return 'text-green-500'
    if (score >= 60) return 'text-yellow-500'
    return 'text-red-500'
  }

  // 获取状态文本
  const getStatusText = (score: number): string => {
    if (score >= 80) return '优秀'
    if (score >= 60) return '良好'
    return '需要改进'
  }

  const guaranteeStats = contentGuarantee.stats
  const deduplicationStats = deduplication.stats
  const validationStats = validation.stats

  const averageQualityScore = processedResults.length > 0
    ? processedResults.reduce((sum, result) => sum + result.validation.qualityScore.totalScore, 0) / processedResults.length
    : 0

  const newContentRate = guaranteeStats.totalProcessed > 0
    ? (guaranteeStats.newContent / guaranteeStats.totalProcessed) * 100
    : 0

  const validContentRate = guaranteeStats.totalProcessed > 0
    ? (guaranteeStats.validContent / guaranteeStats.totalProcessed) * 100
    : 0

  return (
    <div className="bg-base/80 backdrop-blur-sm rounded-xl border border-neutral-200 dark:border-neutral-800 p-4 mb-6">
      {/* 标题和切换按钮 */}
      <div className="flex justify-between items-center mb-4">
        <div className="flex items-center gap-3">
          <div className="w-3 h-3 rounded-full bg-blue-500 animate-pulse"></div>
          <h3 className="text-lg font-semibold">内容质量监控</h3>
          <span className="text-xs text-gray-500">
            最后更新: {new Date(lastUpdate).toLocaleTimeString()}
          </span>
        </div>

        <button
          onClick={() => setIsExpanded(!isExpanded)}
          className="px-3 py-1 text-sm bg-blue-500 text-white rounded hover:bg-blue-600 transition-colors"
        >
          {isExpanded ? '收起' : '展开'}
        </button>
      </div>

      {/* 基础统计 */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
        <div className="text-center p-3 bg-neutral-100 dark:bg-neutral-800 rounded-lg">
          <div className="text-2xl font-bold text-blue-500">
            {guaranteeStats.totalProcessed}
          </div>
          <div className="text-xs text-gray-600 dark:text-gray-400">
            总处理数
          </div>
        </div>

        <div className="text-center p-3 bg-neutral-100 dark:bg-neutral-800 rounded-lg">
          <div className={`text-2xl font-bold ${getStatusColor(averageQualityScore)}`}>
            {Math.round(averageQualityScore)}
          </div>
          <div className="text-xs text-gray-600 dark:text-gray-400">
            平均质量分
          </div>
        </div>

        <div className="text-center p-3 bg-neutral-100 dark:bg-neutral-800 rounded-lg">
          <div className="text-2xl font-bold text-green-500">
            {newContentRate.toFixed(1)}%
          </div>
          <div className="text-xs text-gray-600 dark:text-gray-400">
            新内容率
          </div>
        </div>

        <div className="text-center p-3 bg-neutral-100 dark:bg-neutral-800 rounded-lg">
          <div className="text-2xl font-bold text-purple-500">
            {deduplicationStats.去重率.toFixed(1)}%
          </div>
          <div className="text-xs text-gray-600 dark:text-gray-400">
            去重率
          </div>
        </div>
      </div>

      {/* 详细统计（展开时显示） */}
      {isExpanded && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          className="border-t border-neutral-200 dark:border-neutral-800 pt-4"
        >
          {/* 内容保证统计 */}
          <div className="mb-6">
            <h4 className="text-sm font-semibold mb-3 text-gray-700 dark:text-gray-300">
              内容保证统计
            </h4>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-sm">
              <div className="flex justify-between p-2 bg-green-50 dark:bg-green-900/20 rounded">
                <span>有效内容:</span>
                <span className="font-semibold text-green-600">{guaranteeStats.validContent}</span>
              </div>
              <div className="flex justify-between p-2 bg-blue-50 dark:bg-blue-900/20 rounded">
                <span>新内容:</span>
                <span className="font-semibold text-blue-600">{guaranteeStats.newContent}</span>
              </div>
              <div className="flex justify-between p-2 bg-red-50 dark:bg-red-900/20 rounded">
                <span>拒绝内容:</span>
                <span className="font-semibold text-red-600">{guaranteeStats.rejectedContent}</span>
              </div>
              <div className="flex justify-between p-2 bg-purple-50 dark:bg-purple-900/20 rounded">
                <span>队列长度:</span>
                <span className="font-semibold text-purple-600">{guaranteeStats.queueLength}</span>
              </div>
              <div className="flex justify-between p-2 bg-orange-50 dark:bg-orange-900/20 rounded">
                <span>平均处理时间:</span>
                <span className="font-semibold text-orange-600">{guaranteeStats.averageProcessingTime}ms</span>
              </div>
              <div className="flex justify-between p-2 bg-teal-50 dark:bg-teal-900/20 rounded">
                <span>内容验证通过率:</span>
                <span className="font-semibold text-teal-600">{validContentRate.toFixed(1)}%</span>
              </div>
            </div>
          </div>

          {/* 去重统计 */}
          <div className="mb-6">
            <h4 className="text-sm font-semibold mb-3 text-gray-700 dark:text-gray-300">
              去重统计
            </h4>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
              <div className="flex justify-between p-2 bg-neutral-50 dark:bg-neutral-900/20 rounded">
                <span>总处理:</span>
                <span className="font-semibold">{deduplicationStats.总处理数量}</span>
              </div>
              <div className="flex justify-between p-2 bg-neutral-50 dark:bg-neutral-900/20 rounded">
                <span>去重数:</span>
                <span className="font-semibold text-red-600">{deduplicationStats.去重数量}</span>
              </div>
              <div className="flex justify-between p-2 bg-neutral-50 dark:bg-neutral-900/20 rounded">
                <span>新增数:</span>
                <span className="font-semibold text-green-600">{deduplicationStats.新增数量}</span>
              </div>
              <div className="flex justify-between p-2 bg-neutral-50 dark:bg-neutral-900/20 rounded">
                <span>缓存命中:</span>
                <span className="font-semibold text-blue-600">{deduplicationStats.缓存命中数}</span>
              </div>
            </div>
          </div>

          {/* 验证统计 */}
          <div className="mb-6">
            <h4 className="text-sm font-semibold mb-3 text-gray-700 dark:text-gray-300">
              内容验证统计
            </h4>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-sm">
              <div className="flex justify-between p-2 bg-neutral-50 dark:bg-neutral-900/20 rounded">
                <span>验证总数:</span>
                <span className="font-semibold">{validationStats.totalValidated}</span>
              </div>
              <div className="flex justify-between p-2 bg-green-50 dark:bg-green-900/20 rounded">
                <span>通过验证:</span>
                <span className="font-semibold text-green-600">{validationStats.passed}</span>
              </div>
              <div className="flex justify-between p-2 bg-red-50 dark:bg-red-900/20 rounded">
                <span>验证失败:</span>
                <span className="font-semibold text-red-600">{validationStats.failed}</span>
              </div>
              <div className="flex justify-between p-2 bg-blue-50 dark:bg-blue-900/20 rounded">
                <span>平均质量分:</span>
                <span className="font-semibold text-blue-600">{validationStats.averageQuality}</span>
              </div>
              <div className="flex justify-between p-2 bg-purple-50 dark:bg-purple-900/20 rounded">
                <span>通过率:</span>
                <span className="font-semibold text-purple-600">
                  {validationStats.totalValidated > 0
                    ? ((validationStats.passed / validationStats.totalValidated) * 100).toFixed(1)
                    : 0}%
                </span>
              </div>
            </div>
          </div>

          {/* 最近处理的项目 */}
          {showDetailedStats && processedResults.length > 0 && (
            <div>
              <h4 className="text-sm font-semibold mb-3 text-gray-700 dark:text-gray-300">
                最近处理的内容
              </h4>
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {processedResults.slice(0, 10).map((result, index) => (
                  <motion.div
                    key={`${result.original.id}-${index}`}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: index * 0.05 }}
                    className="p-3 bg-neutral-50 dark:bg-neutral-900/20 rounded-lg text-sm"
                  >
                    <div className="flex justify-between items-start mb-2">
                      <div className="flex-1 min-w-0">
                        <div className="font-medium truncate" title={result.original.title}>
                          {result.original.title}
                        </div>
                        <div className="text-xs text-gray-500 mt-1">
                          {result.original.source} • {result.original.publishTime}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 ml-3 flex-shrink-0">
                        <span className={`text-xs font-semibold ${getStatusColor(result.validation.qualityScore.totalScore)}`}>
                          {result.validation.qualityScore.totalScore}分
                        </span>
                        <span className={`text-xs px-2 py-1 rounded ${
                          result.isValid
                            ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                            : 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
                        }`}>
                          {result.isNew ? '新内容' : '重复'}
                        </span>
                      </div>
                    </div>

                    {result.validation.rejectionReasons.length > 0 && (
                      <div className="text-xs text-red-600 dark:text-red-400">
                        拒绝原因: {result.validation.rejectionReasons.join(', ')}
                      </div>
                    )}

                    {result.validation.warnings.length > 0 && (
                      <div className="text-xs text-yellow-600 dark:text-yellow-400 mt-1">
                        警告: {result.validation.warnings.join(', ')}
                      </div>
                    )}
                  </motion.div>
                ))}
              </div>
            </div>
          )}

          {/* 操作按钮 */}
          <div className="flex gap-2 mt-4 pt-4 border-t border-neutral-200 dark:border-neutral-800">
            <button
              onClick={() => contentGuarantee.clearHistory()}
              className="px-3 py-1 text-sm bg-red-500 text-white rounded hover:bg-red-600 transition-colors"
            >
              清理历史
            </button>
            <button
              onClick={() => contentGuarantee.resetStats()}
              className="px-3 py-1 text-sm bg-orange-500 text-white rounded hover:bg-orange-600 transition-colors"
            >
              重置统计
            </button>
            <button
              onClick={() => deduplication.clearCache()}
              className="px-3 py-1 text-sm bg-purple-500 text-white rounded hover:bg-purple-600 transition-colors"
            >
              清理缓存
            </button>
          </div>
        </motion.div>
      )}
    </div>
  )
}

/**
 * 简化版内容质量监控组件
 */
export function SimpleContentQualityMonitor({
  newsData = []
}: Pick<ContentQualityMonitorProps, 'newsData'>) {
  const deduplication = useSimpleContentDeduplication()
  const validation = useSimpleContentValidation()

  const filteredData = deduplication.filterDuplicates(newsData)
  const validData = filteredData.filter(item => validation.validate(item).isValid)

  return (
    <div className="bg-blue-50 dark:bg-blue-900/20 rounded-lg p-3 mb-4">
      <div className="flex items-center justify-between text-sm">
        <div className="flex items-center gap-4">
          <span className="text-gray-600 dark:text-gray-400">
            接收: {newsData.length}
          </span>
          <span className="text-blue-600 dark:text-blue-400">
            去重后: {filteredData.length}
          </span>
          <span className="text-green-600 dark:text-green-400">
            有效: {validData.length}
          </span>
        </div>
        <div className="text-gray-500 text-xs">
          质量监控
        </div>
      </div>
    </div>
  )
}