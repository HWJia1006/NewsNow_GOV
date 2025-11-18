import { motion, AnimatePresence } from 'framer-motion'
import { useState, useCallback, useMemo } from 'react'
import {
  useRealtimeStats,
  type RealtimeStatsConfig,
  type PerformanceMetrics,
  type TrendDataPoint,
  type AnomalyEvent,
  type PredictionResult
} from '../hooks/useRealtimeStats'
import { formatRelativeTime } from '../utils/timeUtils'

/**
 * 统计面板配置
 */
export interface RealtimeStatsPanelConfig {
  /** 面板标题 */
  title?: string
  /** 显示模式 */
  displayMode?: 'compact' | 'detailed' | 'minimal'
  /** 是否显示性能指标 */
  showPerformance?: boolean
  /** 是否显示趋势图 */
  showTrends?: boolean
  /** 是否显示异常信息 */
  showAnomalies?: boolean
  /** 是否显示预测信息 */
  showPredictions?: boolean
  /** 是否显示历史记录 */
  showHistory?: boolean
  /** 自动刷新间隔（秒） */
  refreshInterval?: number
  /** 最大显示项目数 */
  maxDisplayItems?: number
  /** 图表配置 */
  chartConfig?: {
    /** 显示数据点数量 */
    dataPoints?: number
    /** 是否显示网格线 */
    showGrid?: boolean
    /** 是否显示动画 */
    showAnimation?: boolean
    /** 颜色主题 */
    colorTheme?: 'blue' | 'green' | 'purple' | 'orange'
  }
}

/**
 * 统计面板属性
 */
export interface RealtimeStatsPanelProps {
  /** 面板配置 */
  config?: RealtimeStatsPanelConfig
  /** 实时统计配置 */
  statsConfig?: RealtimeStatsConfig
  /** 自定义类名 */
  className?: string
  /** 点击回调 */
  onStatsClick?: (type: string, data: any) => void
  /** 异常点击回调 */
  onAnomalyClick?: (anomaly: AnomalyEvent) => void
  /** 导出回调 */
  onExport?: (data: any) => void
}

/**
 * 简单的迷你趋势图组件
 */
function MiniTrendChart({
  data,
  color = 'rgb(59, 130, 246)',
  height = 40
}: {
  data: number[]
  color?: string
  height?: number
}) {
  if (data.length < 2) return null

  const min = Math.min(...data)
  const max = Math.max(...data)
  const range = max - min || 1

  const points = data.map((value, index) => {
    const x = (index / (data.length - 1)) * 100
    const y = 100 - ((value - min) / range) * 100
    return `${x},${y}`
  }).join(' ')

  return (
    <svg width="100%" height={height} className="overflow-visible">
      <polyline
        points={points}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {data.map((value, index) => {
        const x = (index / (data.length - 1)) * 100
        const y = 100 - ((value - min) / range) * 100
        return (
          <circle
            key={index}
            cx={`${x}%`}
            cy={`${y}%`}
            r="2"
            fill={color}
          />
        )
      })}
    </svg>
  )
}

/**
 * 实时统计面板组件
 * 专门用于展示实时板块的统计信息和性能监控
 */
export function RealtimeStatsPanel({
  config = {},
  statsConfig = {},
  className = '',
  onStatsClick,
  onAnomalyClick,
  onExport
}: RealtimeStatsPanelProps) {
  // 合并默认配置
  const panelConfig: RealtimeStatsPanelConfig = {
    title: '实时统计',
    displayMode: 'detailed',
    showPerformance: true,
    showTrends: true,
    showAnomalies: true,
    showPredictions: true,
    showHistory: false,
    refreshInterval: 5,
    maxDisplayItems: 10,
    chartConfig: {
      dataPoints: 20,
      showGrid: false,
      showAnimation: true,
      colorTheme: 'blue'
    },
    ...config
  }

  // 实时统计Hook
  const realtimeStats = useRealtimeStats({
    updateInterval: panelConfig.refreshInterval * 1000,
    enableHistoryTracking: panelConfig.showHistory,
    enablePerformanceMonitoring: panelConfig.showPerformance,
    enableTrendAnalysis: panelConfig.showTrends,
    enableAnomalyDetection: panelConfig.showAnomalies,
    enablePrediction: panelConfig.showPredictions,
    ...statsConfig
  })

  // 组件状态
  const [activeTab, setActiveTab] = useState<'overview' | 'performance' | 'trends' | 'anomalies' | 'predictions'>('overview')
  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set(['overview']))
  const [selectedMetric, setSelectedMetric] = useState<string>('totalNews')

  // 获取颜色主题
  const getColorTheme = useCallback(() => {
    const themes = {
      blue: { primary: 'rgb(59, 130, 246)', secondary: 'rgb(147, 197, 253)' },
      green: { primary: 'rgb(34, 197, 94)', secondary: 'rgb(134, 239, 172)' },
      purple: { primary: 'rgb(147, 51, 234)', secondary: 'rgb(196, 181, 253)' },
      orange: { primary: 'rgb(251, 146, 60)', secondary: 'rgb(254, 215, 170)' }
    }
    return themes[panelConfig.chartConfig?.colorTheme || 'blue']
  }, [panelConfig.chartConfig?.colorTheme])

  // 获取性能状态颜色
  const getPerformanceColor = useCallback((value: number, type: string): string => {
    switch (type) {
      case 'responseTime':
        if (value < 1000) return 'text-green-500'
        if (value < 3000) return 'text-yellow-500'
        return 'text-red-500'
      case 'errorRate':
        if (value < 0.05) return 'text-green-500'
        if (value < 0.15) return 'text-yellow-500'
        return 'text-red-500'
      case 'cpuUsage':
      case 'memoryUsage':
        if (value < 70) return 'text-green-500'
        if (value < 85) return 'text-yellow-500'
        return 'text-red-500'
      default:
        return 'text-blue-500'
    }
  }, [])

  // 获取异常严重程度颜色
  const getAnomalySeverityColor = useCallback((severity: string): string => {
    switch (severity) {
      case 'critical': return 'bg-red-500 text-white'
      case 'high': return 'bg-orange-500 text-white'
      case 'medium': return 'bg-yellow-500 text-black'
      case 'low': return 'bg-blue-500 text-white'
      default: return 'bg-gray-500 text-white'
    }
  }, [])

  // 切换展开状态
  const toggleExpanded = useCallback((section: string) => {
    setExpandedSections(prev => {
      const newSet = new Set(prev)
      if (newSet.has(section)) {
        newSet.delete(section)
      } else {
        newSet.add(section)
      }
      return newSet
    })
  }, [])

  // 处理统计点击
  const handleStatsClick = useCallback((type: string, data: any) => {
    if (onStatsClick) {
      onStatsClick(type, data)
    }
  }, [onStatsClick])

  // 处理异常点击
  const handleAnomalyClick = useCallback((anomaly: AnomalyEvent) => {
    if (onAnomalyClick) {
      onAnomalyClick(anomaly)
    }
    // 标记异常为已查看
    realtimeStats.resolveAnomaly(anomaly.id)
  }, [realtimeStats, onAnomalyClick])

  // 处理导出
  const handleExport = useCallback(() => {
    const data = realtimeStats.exportStats()
    if (onExport) {
      onExport(data)
    }
  }, [realtimeStats, onExport])

  // 渲染概览标签页
  const renderOverviewTab = useCallback(() => {
    const stats = realtimeStats.currentStats
    const summary = realtimeStats.getStatsSummary()

    return (
      <div className="space-y-4">
        {/* 基础统计 */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <motion.div
            className="p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-200 dark:border-blue-800"
            whileHover={{ scale: 1.02 }}
            onClick={() => handleStatsClick('sources', stats)}
          >
            <div className="text-2xl font-bold text-blue-600 dark:text-blue-400">{stats.totalSources}</div>
            <div className="text-sm text-blue-600 dark:text-blue-400/70">总源数</div>
            <div className="text-xs text-blue-500 dark:text-blue-500 mt-1">
              活跃: {stats.activeSources}
            </div>
          </motion.div>

          <motion.div
            className="p-4 bg-green-50 dark:bg-green-900/20 rounded-lg border border-green-200 dark:border-green-800"
            whileHover={{ scale: 1.02 }}
            onClick={() => handleStatsClick('news', stats)}
          >
            <div className="text-2xl font-bold text-green-600 dark:text-green-400">{stats.totalNews}</div>
            <div className="text-sm text-green-600 dark:text-green-400/70">总新闻数</div>
            <div className="text-xs text-green-500 dark:text-green-500 mt-1">
              最新: {stats.latestNews.length}
            </div>
          </motion.div>

          <motion.div
            className="p-4 bg-purple-50 dark:bg-purple-900/20 rounded-lg border border-purple-200 dark:border-purple-800"
            whileHover={{ scale: 1.02 }}
            onClick={() => handleStatsClick('health', stats)}
          >
            <div className="text-2xl font-bold text-purple-600 dark:text-purple-400">
              {Math.round(stats.avgHealthScore)}
            </div>
            <div className="text-sm text-purple-600 dark:text-purple-400/70">平均健康度</div>
            <div className="text-xs text-purple-500 dark:text-purple-500 mt-1">
              错误源: {stats.errorSources}
            </div>
          </motion.div>

          <motion.div
            className="p-4 bg-orange-50 dark:bg-orange-900/20 rounded-lg border border-orange-200 dark:border-orange-800"
            whileHover={{ scale: 1.02 }}
            onClick={() => handleStatsClick('refreshes', stats)}
          >
            <div className="text-2xl font-bold text-orange-600 dark:text-orange-400">{stats.totalRefreshes}</div>
            <div className="text-sm text-orange-600 dark:text-orange-400/70">总刷新次数</div>
            <div className="text-xs text-orange-500 dark:text-orange-500 mt-1">
              成功率: {Math.round(stats.successRate * 100)}%
            </div>
          </motion.div>
        </div>

        {/* 热门源 */}
        {stats.topSources.length > 0 && (
          <div>
            <h4 className="text-sm font-semibold mb-3 text-neutral-700 dark:text-neutral-300">热门源</h4>
            <div className="space-y-2">
              {stats.topSources.slice(0, 5).map((source, index) => (
                <motion.div
                  key={source.sourceId}
                  className="flex items-center justify-between p-3 bg-neutral-50 dark:bg-neutral-800 rounded-lg"
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: index * 0.1 }}
                  onClick={() => handleStatsClick('topSource', source)}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 bg-primary/10 rounded-full flex items-center justify-center text-sm font-medium text-primary">
                      {index + 1}
                    </div>
                    <div>
                      <div className="font-medium text-sm">{source.sourceName}</div>
                      <div className="text-xs text-neutral-500 dark:text-neutral-400">
                        健康度: {source.avgHealthScore}
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-medium text-sm">{source.itemCount}</div>
                    <div className="text-xs text-neutral-500 dark:text-neutral-400">条动态</div>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        )}

        {/* 快速操作 */}
        <div className="flex gap-2">
          <motion.button
            onClick={() => realtimeStats.updateStats()}
            className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors text-sm"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
          >
            立即刷新
          </motion.button>
          <motion.button
            onClick={handleExport}
            className="px-4 py-2 bg-neutral-100 dark:bg-neutral-800 rounded-lg hover:bg-neutral-200 dark:hover:bg-neutral-700 transition-colors text-sm"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
          >
            导出数据
          </motion.button>
          <motion.button
            onClick={() => realtimeStats.clearHistory()}
            className="px-4 py-2 bg-red-100 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded-lg hover:bg-red-200 dark:hover:bg-red-900/30 transition-colors text-sm"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
          >
            清理历史
          </motion.button>
        </div>
      </div>
    )
  }, [realtimeStats.currentStats, handleStatsClick, handleExport])

  // 渲染性能标签页
  const renderPerformanceTab = useCallback(() => {
    const performance = realtimeStats.performance

    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div>
            <div className={`text-2xl font-bold ${getPerformanceColor(performance.avgResponseTime, 'responseTime')}`}>
              {performance.avgResponseTime}ms
            </div>
            <div className="text-sm text-neutral-600 dark:text-neutral-400">平均响应时间</div>
          </div>

          <div>
            <div className={`text-2xl font-bold ${getPerformanceColor(performance.p95ResponseTime, 'responseTime')}`}>
              {performance.p95ResponseTime}ms
            </div>
            <div className="text-sm text-neutral-600 dark:text-neutral-400">95分位响应时间</div>
          </div>

          <div>
            <div className={`text-2xl font-bold ${getPerformanceColor(performance.errorRate, 'errorRate')}`}>
              {Math.round(performance.errorRate * 100)}%
            </div>
            <div className="text-sm text-neutral-600 dark:text-neutral-400">错误率</div>
          </div>

          <div>
            <div className="text-2xl font-bold text-blue-600 dark:text-blue-400">
              {performance.throughput}
            </div>
            <div className="text-sm text-neutral-600 dark:text-neutral-400">吞吐量/分钟</div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <div className={`text-2xl font-bold ${getPerformanceColor(performance.cpuUsage, 'cpuUsage')}`}>
              {performance.cpuUsage}%
            </div>
            <div className="text-sm text-neutral-600 dark:text-neutral-400">CPU使用率</div>
          </div>

          <div>
            <div className={`text-2xl font-bold ${getPerformanceColor(performance.memoryUsage, 'memoryUsage')}`}>
              {performance.memoryUsage}%
            </div>
            <div className="text-sm text-neutral-600 dark:text-neutral-400">内存使用率</div>
          </div>
        </div>

        {/* 系统负载指示器 */}
        <div>
          <h4 className="text-sm font-semibold mb-3 text-neutral-700 dark:text-neutral-300">系统负载</h4>
          <div className="space-y-3">
            <div>
              <div className="flex justify-between text-sm mb-1">
                <span>CPU使用率</span>
                <span>{performance.cpuUsage}%</span>
              </div>
              <div className="w-full bg-neutral-200 dark:bg-neutral-700 rounded-full h-2">
                <motion.div
                  className={`h-2 rounded-full ${
                    performance.cpuUsage < 70 ? 'bg-green-500' :
                    performance.cpuUsage < 85 ? 'bg-yellow-500' : 'bg-red-500'
                  }`}
                  initial={{ width: 0 }}
                  animate={{ width: `${performance.cpuUsage}%` }}
                  transition={{ duration: 0.5 }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-sm mb-1">
                <span>内存使用率</span>
                <span>{performance.memoryUsage}%</span>
              </div>
              <div className="w-full bg-neutral-200 dark:bg-neutral-700 rounded-full h-2">
                <motion.div
                  className={`h-2 rounded-full ${
                    performance.memoryUsage < 70 ? 'bg-green-500' :
                    performance.memoryUsage < 85 ? 'bg-yellow-500' : 'bg-red-500'
                  }`}
                  initial={{ width: 0 }}
                  animate={{ width: `${performance.memoryUsage}%` }}
                  transition={{ duration: 0.5 }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }, [realtimeStats.performance, getPerformanceColor])

  // 渲染趋势标签页
  const renderTrendsTab = useCallback(() => {
    const trends = realtimeStats.trends
    const colorTheme = getColorTheme()

    const availableMetrics = Object.keys(trends).filter(key => trends[key] && trends[key].length > 1)

    if (availableMetrics.length === 0) {
      return (
        <div className="text-center py-8">
          <i className="i-ph:chart-line-duotone text-4xl text-neutral-300 dark:text-neutral-600 mb-4"></i>
          <p className="text-neutral-500 dark:text-neutral-400">暂无趋势数据</p>
        </div>
      )
    }

    return (
      <div className="space-y-4">
        {/* 指标选择 */}
        <div className="flex flex-wrap gap-2">
          {availableMetrics.map(metric => (
            <motion.button
              key={metric}
              onClick={() => setSelectedMetric(metric)}
              className={`px-3 py-1 rounded-lg text-sm transition-colors ${
                selectedMetric === metric
                  ? 'bg-primary text-white'
                  : 'bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700'
              }`}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
            >
              {getMetricDisplayName(metric)}
            </motion.button>
          ))}
        </div>

        {/* 趋势图 */}
        <div className="bg-white dark:bg-neutral-800 rounded-lg p-4 border border-neutral-200 dark:border-neutral-700">
          <div className="flex items-center justify-between mb-4">
            <h4 className="text-sm font-semibold">{getMetricDisplayName(selectedMetric)}</h4>
            <div className="text-xs text-neutral-500">
              最近{trends[selectedMetric]?.length || 0}个数据点
            </div>
          </div>

          {trends[selectedMetric] && trends[selectedMetric].length > 1 && (
            <div>
              <MiniTrendChart
                data={trends[selectedMetric].slice(-panelConfig.chartConfig?.dataPoints || 20).map(d => d.value)}
                color={colorTheme.primary}
                height={120}
              />

              {/* 当前值和变化率 */}
              <div className="flex justify-between mt-4 text-sm">
                <div>
                  <span className="text-neutral-500 dark:text-neutral-400">当前值: </span>
                  <span className="font-medium">{trends[selectedMetric][trends[selectedMetric].length - 1]?.value || 0}</span>
                </div>
                <div>
                  <span className="text-neutral-500 dark:text-neutral-400">变化率: </span>
                  <span className={`font-medium ${
                    (trends[selectedMetric][trends[selectedMetric].length - 1]?.changeRate || 0) > 0
                      ? 'text-green-500' : 'text-red-500'
                  }`}>
                    {trends[selectedMetric][trends[selectedMetric].length - 1]?.changeRate > 0 ? '+' : ''}
                    {Math.round((trends[selectedMetric][trends[selectedMetric].length - 1]?.changeRate || 0) * 100)}%
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    )
  }, [realtimeStats.trends, selectedMetric, getColorTheme, panelConfig.chartConfig?.dataPoints])

  // 渲染异常标签页
  const renderAnomaliesTab = useCallback(() => {
    const anomalies = realtimeStats.anomalies
    const unresolvedAnomalies = anomalies.filter(a => !a.resolved)

    return (
      <div className="space-y-4">
        {/* 异常统计 */}
        <div className="grid grid-cols-3 gap-4">
          <div className="p-3 bg-red-50 dark:bg-red-900/20 rounded-lg border border-red-200 dark:border-red-800">
            <div className="text-lg font-bold text-red-600 dark:text-red-400">{unresolvedAnomalies.length}</div>
            <div className="text-xs text-red-600 dark:text-red-400/70">未解决异常</div>
          </div>
          <div className="p-3 bg-yellow-50 dark:bg-yellow-900/20 rounded-lg border border-yellow-200 dark:border-yellow-800">
            <div className="text-lg font-bold text-yellow-600 dark:text-yellow-400">
              {unresolvedAnomalies.filter(a => a.severity === 'high' || a.severity === 'critical').length}
            </div>
            <div className="text-xs text-yellow-600 dark:text-yellow-400/70">高级异常</div>
          </div>
          <div className="p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-200 dark:border-blue-800">
            <div className="text-lg font-bold text-blue-600 dark:text-blue-400">
              {Math.round((unresolvedAnomalies.length / Math.max(1, anomalies.length)) * 100)}%
            </div>
            <div className="text-xs text-blue-600 dark:text-blue-400/70">异常率</div>
          </div>
        </div>

        {/* 异常列表 */}
        <div className="space-y-2">
          <AnimatePresence>
            {unresolvedAnomalies.slice(0, panelConfig.maxDisplayItems).map((anomaly, index) => (
              <motion.div
                key={anomaly.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                transition={{ delay: index * 0.1 }}
                className={`p-3 rounded-lg border cursor-pointer hover:shadow-md transition-all ${getAnomalySeverityColor(anomaly.severity)}`}
                onClick={() => handleAnomalyClick(anomaly)}
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="font-medium text-sm mb-1">{anomaly.description}</div>
                    <div className="text-xs opacity-80">
                      {formatRelativeTime(anomaly.timestamp)} • {anomaly.type}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs px-2 py-1 bg-white/20 rounded">
                      {anomaly.severity}
                    </span>
                  </div>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>

        {unresolvedAnomalies.length === 0 && (
          <div className="text-center py-8">
            <i className="i-ph:check-circle-duotone text-4xl text-green-500 mb-4"></i>
            <p className="text-neutral-500 dark:text-neutral-400">暂无异常</p>
          </div>
        )}
      </div>
    )
  }, [realtimeStats.anomalies, panelConfig.maxDisplayItems, getAnomalySeverityColor, handleAnomalyClick])

  // 渲染预测标签页
  const renderPredictionsTab = useCallback(() => {
    const predictions = realtimeStats.predictions

    if (predictions.length === 0) {
      return (
        <div className="text-center py-8">
          <i className="i-ph:crystal-ball-duotone text-4xl text-neutral-300 dark:text-neutral-600 mb-4"></i>
          <p className="text-neutral-500 dark:text-neutral-400">暂无预测数据</p>
        </div>
      )
    }

    return (
      <div className="space-y-4">
        {predictions.map((prediction, index) => (
          <motion.div
            key={index}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.1 }}
            className="p-4 bg-white dark:bg-neutral-800 rounded-lg border border-neutral-200 dark:border-neutral-700"
          >
            <div className="flex items-center justify-between mb-3">
              <h4 className="font-medium text-sm">{getPredictionDisplayName(prediction.type)}</h4>
              <div className="flex items-center gap-2 text-xs">
                <span className="px-2 py-1 bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400 rounded">
                  置信度: {Math.round(prediction.confidence * 100)}%
                </span>
                <span className="px-2 py-1 bg-green-100 text-green-600 dark:bg-green-900/30 dark:text-green-400 rounded">
                  准确性: {Math.round(prediction.accuracy * 100)}%
                </span>
              </div>
            </div>

            <div className="text-xs text-neutral-500 dark:text-neutral-400 mb-3">
              预测时间范围: {formatRelativeTime(prediction.timeRange.start)} - {formatRelativeTime(prediction.timeRange.end)}
            </div>

            {/* 预测值 */}
            <div className="space-y-2">
              {prediction.predicted.slice(0, 5).map((value, i) => (
                <div key={i} className="flex items-center gap-2">
                  <div className="w-2 h-2 bg-primary rounded-full"></div>
                  <span className="text-sm">
                    {formatRelativeTime(prediction.timeRange.start + i * (prediction.timeRange.end - prediction.timeRange.start) / prediction.predicted.length)}:
                    <span className="font-medium ml-1">{Math.round(value)}</span>
                  </span>
                </div>
              ))}
            </div>
          </motion.div>
        ))}
      </div>
    )
  }, [realtimeStats.predictions])

  // 获取指标显示名称
  const getMetricDisplayName = useCallback((metric: string): string => {
    const names: Record<string, string> = {
      totalNews: '新闻数量',
      avgHealthScore: '平均健康度',
      avgUpdateLatency: '更新延迟',
      errorRate: '错误率',
      throughput: '吞吐量',
      avgResponseTime: '响应时间'
    }
    return names[metric] || metric
  }, [])

  // 获取预测显示名称
  const getPredictionDisplayName = useCallback((type: string): string => {
    const names: Record<string, string> = {
      traffic: '流量预测',
      errors: '错误率预测',
      content_volume: '内容量预测',
      performance: '性能预测'
    }
    return names[type] || type
  }, [])

  // 渲染当前标签页内容
  const renderTabContent = useCallback(() => {
    switch (activeTab) {
      case 'overview':
        return renderOverviewTab()
      case 'performance':
        return renderPerformanceTab()
      case 'trends':
        return renderTrendsTab()
      case 'anomalies':
        return renderAnomaliesTab()
      case 'predictions':
        return renderPredictionsTab()
      default:
        return renderOverviewTab()
    }
  }, [activeTab, renderOverviewTab, renderPerformanceTab, renderTrendsTab, renderAnomaliesTab, renderPredictionsTab])

  return (
    <div className={`
      bg-base/80 backdrop-blur-sm rounded-xl border border-neutral-200 dark:border-neutral-800
      ${className}
    `}>
      {/* 头部 */}
      <div className="p-4 border-b border-neutral-200 dark:border-neutral-800">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <i className="i-ph:chart-bar-duotone text-primary" />
            {panelConfig.title}
            <motion.div
              className="w-2 h-2 bg-green-500 rounded-full"
              animate={{ scale: [1, 1.2, 1] }}
              transition={{ duration: 2, repeat: Infinity }}
            />
          </h2>
          <div className="flex items-center gap-2">
            <span className="text-xs text-neutral-500 dark:text-neutral-400">
              最后更新: {formatRelativeTime(realtimeStats.currentStats ? Date.now() : 0)}
            </span>
          </div>
        </div>
      </div>

      {/* 标签导航 */}
      <div className="flex border-b border-neutral-200 dark:border-neutral-800 overflow-x-auto">
        {[
          { key: 'overview', label: '概览', icon: 'i-ph:house-duotone' },
          { key: 'performance', label: '性能', icon: 'i-ph:gauge-duotone' },
          { key: 'trends', label: '趋势', icon: 'i-ph:chart-line-duotone' },
          { key: 'anomalies', label: '异常', icon: 'i-ph:warning-duotone' },
          { key: 'predictions', label: '预测', icon: 'i-ph:crystal-ball-duotone' }
        ].map(tab => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key as any)}
            className={`
              flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap
              ${activeTab === tab.key
                ? 'border-primary text-primary bg-primary/5'
                : 'border-transparent text-neutral-600 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200'
              }
            `}
          >
            <i className={tab.icon} />
            {tab.label}
            {tab.key === 'anomalies' && realtimeStats.anomalies.filter(a => !a.resolved).length > 0 && (
              <motion.span
                className="w-2 h-2 bg-red-500 rounded-full"
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
              />
            )}
          </button>
        ))}
      </div>

      {/* 内容区域 */}
      <div className="p-4">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.2 }}
          >
            {renderTabContent()}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  )
}

/**
 * 简化版实时统计面板组件
 */
export function SimpleRealtimeStatsPanel(props: Omit<RealtimeStatsPanelProps, 'config'>) {
  return (
    <RealtimeStatsPanel
      {...props}
      config={{
        title: '实时统计',
        displayMode: 'compact',
        showPerformance: true,
        showTrends: false,
        showAnomalies: false,
        showPredictions: false,
        showHistory: false,
        refreshInterval: 10,
        maxDisplayItems: 5
      }}
      statsConfig={{
        updateInterval: 10000,
        enableHistoryTracking: false,
        enablePerformanceMonitoring: true,
        enableTrendAnalysis: false,
        enableAnomalyDetection: false,
        enablePrediction: false
      }}
    />
  )
}