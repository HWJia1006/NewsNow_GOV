import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import {
  fetchHottestNews,
  fetchNewsByCategory,
  fetchNewsById,
  checkHealth,
  type NewsResponse
} from '../api/news'
import { containerVariants, titleVariants } from '../utils/animations'

export function APITestPage() {
  const [loading, setLoading] = useState(false)
  const [logs, setLogs] = useState<string[]>([])
  const [newsData, setNewsData] = useState<NewsResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [testResult, setTestResult] = useState<string>('')

  const addLog = (message: string) => {
    const timestamp = new Date().toLocaleTimeString()
    setLogs(prev => [`[${timestamp}] ${message}`, ...prev])
  }

  const clearLogs = () => {
    setLogs([])
  }

  // 测试健康检查
  const testHealth = async () => {
    setLoading(true)
    setError(null)
    addLog('🔍 开始测试健康检查接口...')

    try {
      const result = await checkHealth()
      addLog(`✅ 健康检查成功: ${JSON.stringify(result)}`)
      setTestResult('健康检查: ✅ 成功')
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : '未知错误'
      addLog(`❌ 健康检查失败: ${errorMsg}`)
      setError(errorMsg)
      setTestResult('健康检查: ❌ 失败')
    } finally {
      setLoading(false)
    }
  }

  // 测试获取热门新闻
  const testHottestNews = async () => {
    setLoading(true)
    setError(null)
    setNewsData(null)
    addLog('🔍 开始测试获取热门新闻...')

    try {
      const result = await fetchHottestNews(1, 10)
      setNewsData(result)
      addLog(`✅ 获取热门新闻成功: ${result.data.length} 条记录`)
      addLog(`📊 分页信息: 第${result.meta.page}页，每页${result.meta.limit}条，共${result.meta.total}条`)
      setTestResult('热门新闻: ✅ 成功')
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : '未知错误'
      addLog(`❌ 获取热门新闻失败: ${errorMsg}`)
      setError(errorMsg)
      setTestResult('热门新闻: ❌ 失败')
    } finally {
      setLoading(false)
    }
  }

  // 测试按分类获取新闻
  const testCategoryNews = async (category: string) => {
    setLoading(true)
    setError(null)
    setNewsData(null)
    addLog(`🔍 开始测试获取${category}分类新闻...`)

    try {
      const result = await fetchNewsByCategory(category, 1, 10)
      setNewsData(result)
      addLog(`✅ 获取${category}分类新闻成功: ${result.data.length} 条记录`)
      addLog(`📊 分页信息: 第${result.meta.page}页，每页${result.meta.limit}条，共${result.meta.total}条`)
      setTestResult(`${category}分类: ✅ 成功`)
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : '未知错误'
      addLog(`❌ 获取${category}分类新闻失败: ${errorMsg}`)
      setError(errorMsg)
      setTestResult(`${category}分类: ❌ 失败`)
    } finally {
      setLoading(false)
    }
  }

  // 综合测试
  const runFullTest = async () => {
    clearLogs()
    setTestResult('测试中...')
    addLog('🚀 开始综合API测试...')

    // 1. 健康检查
    await testHealth()
    await new Promise(resolve => setTimeout(resolve, 1000))

    // 2. 热门新闻
    await testHottestNews()
    await new Promise(resolve => setTimeout(resolve, 1000))

    // 3. 分类新闻测试几个常用分类
    const categories = ['科技', '娱乐', '经济']
    for (const category of categories) {
      await testCategoryNews(category)
      await new Promise(resolve => setTimeout(resolve, 1000))
    }

    addLog('🎉 综合测试完成!')
  }

  return (
    <motion.div
      className="min-h-screen bg-gradient-to-br from-zinc-100 to-zinc-200 dark:from-dark-900 dark:to-dark-800"
      initial="hidden"
      animate="visible"
      variants={containerVariants}
    >
      <div className="max-w-full mx-auto p-4 md:p-6">
        {/* 页面标题 */}
        <motion.div
          className="mb-8 text-center"
          variants={titleVariants}
        >
          <h1 className="text-3xl md:text-4xl font-bold mb-2 bg-gradient-to-r from-blue-500 to-purple-500 bg-clip-text text-transparent">
            后端API测试
          </h1>
          <motion.p
            className="text-neutral-600 dark:text-neutral-400"
            variants={titleVariants}
          >
            测试与后端API的连接状态和数据获取功能
          </motion.p>
        </motion.div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* 测试控制面板 */}
          <div className="lg:col-span-1">
            <motion.div
              className="bg-white/90 dark:bg-neutral-800/90 backdrop-blur-md rounded-xl p-6 shadow-lg"
              variants={titleVariants}
            >
              <h2 className="text-xl font-bold mb-4 text-neutral-800 dark:text-neutral-200">测试控制面板</h2>

              <div className="space-y-3">
                <button
                  onClick={testHealth}
                  disabled={loading}
                  className="w-full btn btn-primary"
                >
                  {loading ? '测试中...' : '测试健康检查'}
                </button>

                <button
                  onClick={testHottestNews}
                  disabled={loading}
                  className="w-full btn btn-secondary"
                >
                  {loading ? '测试中...' : '测试热门新闻'}
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => testCategoryNews('科技')}
                    disabled={loading}
                    className="btn btn-outline"
                  >
                    科技
                  </button>
                  <button
                    onClick={() => testCategoryNews('娱乐')}
                    disabled={loading}
                    className="btn btn-outline"
                  >
                    娱乐
                  </button>
                  <button
                    onClick={() => testCategoryNews('经济')}
                    disabled={loading}
                    className="btn btn-outline"
                  >
                    经济
                  </button>
                  <button
                    onClick={() => testCategoryNews('体育')}
                    disabled={loading}
                    className="btn btn-outline"
                  >
                    体育
                  </button>
                </div>

                <button
                  onClick={runFullTest}
                  disabled={loading}
                  className="w-full btn btn-accent"
                >
                  {loading ? '运行中...' : '🚀 运行完整测试'}
                </button>

                <button
                  onClick={clearLogs}
                  className="w-full btn btn-ghost"
                >
                  清空日志
                </button>
              </div>

              {testResult && (
                <div className="mt-4 p-3 bg-neutral-100 dark:bg-neutral-700 rounded-lg">
                  <p className="font-mono text-sm">{testResult}</p>
                </div>
              )}

              {error && (
                <div className="mt-4 p-3 bg-red-100 dark:bg-red-900/20 text-red-700 dark:text-red-300 rounded-lg">
                  <p className="text-sm">⚠️ {error}</p>
                </div>
              )}
            </motion.div>
          </div>

          {/* 日志面板 */}
          <div className="lg:col-span-2">
            <motion.div
              className="bg-white/90 dark:bg-neutral-800/90 backdrop-blur-md rounded-xl p-6 shadow-lg h-96"
              variants={titleVariants}
            >
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold text-neutral-800 dark:text-neutral-200">测试日志</h2>
                <span className="text-sm text-neutral-500">
                  {logs.length} 条记录
                </span>
              </div>

              <div className="h-80 overflow-y-auto font-mono text-sm space-y-1">
                {logs.length === 0 ? (
                  <p className="text-neutral-500 italic">点击上方按钮开始测试...</p>
                ) : (
                  logs.map((log, index) => (
                    <div
                      key={index}
                      className={`p-2 rounded ${
                        log.includes('✅') ? 'bg-green-100 dark:bg-green-900/20 text-green-800 dark:text-green-200' :
                        log.includes('❌') ? 'bg-red-100 dark:bg-red-900/20 text-red-800 dark:text-red-200' :
                        log.includes('🔍') ? 'bg-blue-100 dark:bg-blue-900/20 text-blue-800 dark:text-blue-200' :
                        'bg-neutral-100 dark:bg-neutral-700'
                      }`}
                    >
                      {log}
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          </div>
        </div>

        {/* 数据展示面板 */}
        {newsData && (
          <motion.div
            className="mt-6 bg-white/90 dark:bg-neutral-800/90 backdrop-blur-md rounded-xl p-6 shadow-lg"
            variants={titleVariants}
          >
            <h2 className="text-xl font-bold mb-4 text-neutral-800 dark:text-neutral-200">
              API返回数据 (最新 {newsData.data.length} 条)
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
              <div className="p-3 bg-blue-100 dark:bg-blue-900/20 rounded-lg">
                <p className="text-sm text-blue-800 dark:text-blue-200">
                  <strong>分页信息:</strong> 第{newsData.meta.page}页，每页{newsData.meta.limit}条
                </p>
                <p className="text-sm text-blue-800 dark:text-blue-200">
                  <strong>总数据量:</strong> {newsData.meta.total}条，共{newsData.meta.totalPage}页
                </p>
              </div>
              <div className="p-3 bg-green-100 dark:bg-green-900/20 rounded-lg">
                <p className="text-sm text-green-800 dark:text-green-200">
                  <strong>响应码:</strong> {newsData.code}
                </p>
                <p className="text-sm text-green-800 dark:text-green-200">
                  <strong>响应消息:</strong> {newsData.message}
                </p>
              </div>
            </div>

            <div className="max-h-96 overflow-y-auto">
              <div className="space-y-2">
                {newsData.data.slice(0, 5).map((item, index) => (
                  <div key={item.id} className="p-3 bg-neutral-100 dark:bg-neutral-700 rounded-lg">
                    <div className="flex justify-between items-start mb-2">
                      <h3 className="font-semibold text-neutral-800 dark:text-neutral-200">
                        #{item.hotRank || index + 1} {item.title}
                      </h3>
                      <span className="text-xs px-2 py-1 bg-primary/20 text-primary rounded">
                        {item.source}
                      </span>
                    </div>
                    <div className="text-sm text-neutral-600 dark:text-neutral-400">
                      <p><strong>分类:</strong> {item.category || '未分类'}</p>
                      <p><strong>热度:</strong> {item.hotRank || 'N/A'}</p>
                      <p><strong>发布时间:</strong> {new Date(item.publishTime).toLocaleString()}</p>
                      {item.extra?.info && <p><strong>额外信息:</strong> {item.extra.info}</p>}
                    </div>
                  </div>
                ))}
                {newsData.data.length > 5 && (
                  <p className="text-center text-neutral-500 italic">
                    ... 还有 {newsData.data.length - 5} 条数据
                  </p>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </div>
    </motion.div>
  )
}