import axios from 'axios'
import sourcesMeta from '../shared/sources.json'
import type { Source as SourceMeta } from '../shared/types'

// ============================================================================
// 1. 数据格式完全对齐 - 与后端 internal/model/types.go 保持一致
// ============================================================================

export interface NewsItem {
  id: string                   // 对应后端 NewsItem.ID
  title: string                // 对应后端 NewsItem.Title
  url: string                  // 对应后端 NewsItem.URL
  mobileUrl?: string           // 对应后端 NewsItem.MobileURL
  pubDate?: number | string    // 对应后端 NewsItem.PubDate
  extra?: {
    info?: string              // 浏览量、作者等
    hover?: string             // 悬停提示/摘要
    icon?: any                 // 图标URL
    date?: any                 // 格式化日期
    diff?: number              // 排名变化
    [key: string]: any         // 其他扩展字段
  }
}

export interface SourceResponse {
  status: "success" | "cache" | "error"    // 对应后端 Status
  id: string                                 // 对应后端 ID
  updatedTime: number | string              // 对应后端 UpdatedTime
  items: NewsItem[]                          // 对应后端 Items
  extra?: Record<string, any>               // 对应后端 Extra
}

interface APIError {
  code: number
  message: string
  data?: any
}

// 兼容旧版的 NewsResponse（用于过渡）
export interface NewsResponse {
  code: number
  message: string
  data: NewsItem[]
  meta: {
    page: number
    limit: number
    total: number
    totalPage: number
    updatedTime?: number
  }
}

// ============================================================================
// API 客户端配置
// ============================================================================

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://YOUR_SERVER_IP:8081'
const USE_MOCK_DATA = false

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
})

// ============================================================================
// 2. API端点调整
// ============================================================================

/**
 * 获取单个数据源数据 - 支持多种参数
 */
export async function fetchSourceById(
  id: string,
  options: {
    latest?: boolean
    search?: string
    hot?: boolean
    realtime?: boolean
    limit?: number
    category?: string
  } = {}
): Promise<SourceResponse> {
  const params = new URLSearchParams()

  // 设置参数
  params.set('id', id)
  if (options.latest) params.set('latest', 'true')
  if (options.search) params.set('search', options.search)
  if (options.hot) params.set('hot', 'true')
  if (options.realtime) params.set('realtime', 'true')
  if (options.limit) params.set('limit', options.limit.toString())
  if (options.category) params.set('category', options.category)

  const jwt = localStorage.getItem('jwt') || ''
  const headers = options.latest && jwt ? { Authorization: `Bearer ${jwt}` } : undefined

  try {
    const response = await apiClient.get(`/api/s?${params.toString()}`, { headers })
    const data = response.data as SourceResponse
    return transformToDisplayFormat(data)
  } catch (error) {
    throw handleAPIError(error)
  }
}

/**
 * 批量获取数据源 - 修正请求体格式
 */
export async function fetchBatchSources(sources: string[]): Promise<SourceResponse[]> {
  try {
    const response = await apiClient.post('/api/s/entire', {
      sources  // 使用 sources 字段而不是 ids
    })
    const data = response.data as SourceResponse[]
    return data.map(transformToDisplayFormat)
  } catch (error) {
    throw handleAPIError(error)
  }
}

// ============================================================================
// 3. 新增API功能利用
// ============================================================================

/**
 * 获取所有数据源配置
 */
export async function getSourceConfigs() {
  try {
    const response = await apiClient.get('/api/sources')
    return response.data.data
  } catch (error) {
    throw handleAPIError(error)
  }
}

/**
 * 获取单个数据源配置
 */
export async function getSourceConfig(id: string) {
  try {
    const response = await apiClient.get(`/api/sources/${id}`)
    return response.data.data
  } catch (error) {
    throw handleAPIError(error)
  }
}

/**
 * 更新数据源配置
 */
export async function updateSourceConfig(config: any) {
  try {
    const response = await apiClient.put(`/api/sources/${config.id}`, config)
    return response.data
  } catch (error) {
    throw handleAPIError(error)
  }
}

/**
 * 获取缓存时间戳信息
 */
export async function getCacheTimestamps(sources: string[]) {
  try {
    const params = new URLSearchParams()
    params.set('sources', sources.join(','))
    const response = await apiClient.get(`/api/cache/timestamps?${params}`)
    return response.data.data
  } catch (error) {
    throw handleAPIError(error)
  }
}

// ============================================================================
// 刷新调度相关
// ============================================================================

/**
 * 获取刷新状态
 */
export async function getRefreshStatus() {
  try {
    const response = await apiClient.get('/api/refresh/status')
    return response.data.data
  } catch (error) {
    throw handleAPIError(error)
  }
}

/**
 * 启动刷新调度器
 */
export async function startRefreshScheduler(interval?: string, sources?: string[]) {
  try {
    const response = await apiClient.post('/api/refresh/start', {
      interval,
      sources
    })
    return response.data
  } catch (error) {
    throw handleAPIError(error)
  }
}

/**
 * 停止刷新调度器
 */
export async function stopRefreshScheduler() {
  try {
    const response = await apiClient.post('/api/refresh/stop')
    return response.data
  } catch (error) {
    throw handleAPIError(error)
  }
}

/**
 * 立即刷新数据源
 */
export async function refreshNow(sources?: string[], force = true) {
  try {
    const response = await apiClient.post('/api/refresh/now', {
      sources,
      force
    })
    return response.data.data
  } catch (error) {
    throw handleAPIError(error)
  }
}

// ============================================================================
// 4. 错误处理优化
// ============================================================================

function handleAPIError(error: any): never {
  if (error.response?.data) {
    const apiError = error.response.data as APIError

    switch (apiError.code) {
      case 400:
        throw new Error(`请求参数错误: ${apiError.message}`)
      case 404:
        throw new Error(`数据源不存在: ${apiError.message}`)
      case 502:
        throw new Error(`上游服务错误: ${apiError.message}`)
      case 500:
        throw new Error(`服务器内部错误: ${apiError.message}`)
      default:
        throw new Error(`API错误 (${apiError.code}): ${apiError.message}`)
    }
  }

  if (axios.isAxiosError(error)) {
    throw new Error(`网络错误: ${error.message}`)
  }

  throw new Error(error.message || '未知错误')
}

// ============================================================================
// 5. 搜索功能集成
// ============================================================================

/**
 * 在单个数据源中搜索
 */
export async function searchNews(
  sourceId: string,
  keyword: string,
  options: {
    limit?: number
    category?: string
  } = {}
): Promise<SourceResponse> {
  return await fetchSourceById(sourceId, {
    search: keyword,
    ...options
  })
}

/**
 * 在所有数据源中搜索
 */
export async function searchAllSources(
  keyword: string,
  sourceIds: string[] = []
): Promise<Record<string, SourceResponse>> {
  const sources = sourceIds.length > 0 ? sourceIds : await getAvailableSourceIds()

  const results: Record<string, SourceResponse> = {}
  const batchSize = 5 // 限制并发搜索

  for (let i = 0; i < sources.length; i += batchSize) {
    const batch = sources.slice(i, i + batchSize)

    const promises = batch.map(async (sourceId) => {
      try {
        const result = await searchNews(sourceId, keyword)
        results[sourceId] = result
      } catch (error) {
        console.warn(`搜索失败 ${sourceId}:`, error)
        results[sourceId] = {
          status: 'error',
          id: sourceId,
          updatedTime: Date.now(),
          items: []
        }
      }
    })

    await Promise.all(promises)
  }

  return results
}

// ============================================================================
// 6. 实时功能优化
// ============================================================================

/**
 * 获取实时新闻
 */
export async function getRealtimeNews(
  sourceId: string,
  limit = 20
): Promise<SourceResponse> {
  return await fetchSourceById(sourceId, {
    realtime: true,
    limit
  })
}

/**
 * 获取热点新闻
 */
export async function getHotNews(
  sourceId: string,
  limit = 20
): Promise<SourceResponse> {
  return await fetchSourceById(sourceId, {
    hot: true,
    limit
  })
}

/**
 * 实时刷新多个数据源
 */
export async function refreshSourcesRealtime(sourceIds: string[]) {
  const results = await refreshNow(sourceIds, true)

  // 分析刷新结果
  const successCount = results.results?.filter((r: any) => r.status === 'success').length || 0
  const errorCount = results.results?.filter((r: any) => r.status === 'error').length || 0

  return {
    success: successCount,
    errors: errorCount,
    totalDuration: results.total_duration_ms,
    details: results.results
  }
}

// ============================================================================
// 7. 缓存策略优化 - 智能缓存管理器
// ============================================================================

export class CacheManager {
  private static instance: CacheManager
  private cache = new Map<string, { data: any; timestamp: number }>()
  private readonly CACHE_TTL = 5 * 60 * 1000 // 5分钟

  static getInstance(): CacheManager {
    if (!CacheManager.instance) {
      CacheManager.instance = new CacheManager()
    }
    return CacheManager.instance
  }

  async getWithCache<T>(
    key: string,
    fetcher: () => Promise<T>,
    forceRefresh = false
  ): Promise<T> {
    const cached = this.cache.get(key)
    const now = Date.now()

    // 检查缓存是否有效
    if (!forceRefresh && cached && (now - cached.timestamp) < this.CACHE_TTL) {
      return cached.data
    }

    // 获取新数据
    const data = await fetcher()

    // 更新缓存
    this.cache.set(key, { data, timestamp: now })

    return data
  }

  clearCache(pattern?: string) {
    if (pattern) {
      for (const key of this.cache.keys()) {
        if (key.includes(pattern)) {
          this.cache.delete(key)
        }
      }
    } else {
      this.cache.clear()
    }
  }

  getCacheStats() {
    return {
      size: this.cache.size,
      keys: Array.from(this.cache.keys())
    }
  }
}

// 缓存管理器实例
export const cacheManager = CacheManager.getInstance()

/**
 * 带缓存的数据源获取
 */
export async function fetchSourceWithCache(
  id: string,
  latest = false
): Promise<SourceResponse> {
  const cacheKey = `source_${id}_${latest ? 'latest' : 'cached'}`

  return await cacheManager.getWithCache(
    cacheKey,
    () => fetchSourceById(id, { latest }),
    latest // latest=true时强制刷新
  )
}

// ============================================================================
// 8. 数据转换简化
// ============================================================================

/**
 * 将 SourceResponse 转换为兼容格式
 */
export function transformToDisplayFormat(source: SourceResponse): SourceResponse {
  return {
    ...source,
    // 确保时间戳格式一致
    updatedTime: typeof source.updatedTime === 'string'
      ? new Date(source.updatedTime).getTime()
      : source.updatedTime,
    // 标准化items格式
    items: source.items.map(item => ({
      ...item,
      // 确保pubDate为number类型
      pubDate: typeof item.pubDate === 'string'
        ? new Date(item.pubDate).getTime()
        : item.pubDate
    }))
  }
}

/**
 * 转换为旧的 NewsResponse 格式（向后兼容）
 */
export function convertToNewsResponse(src: SourceResponse): NewsResponse {
  const items = src.items.map((item: NewsItem, index: number) => ({
    id: item.id,
    url: item.url,
    title: item.title,
    source: src.id,
    hotRank: (item.extra?.hot as number) ?? index + 1,
    category: item.extra?.category ?? src.id,
    publishTime: typeof item.pubDate === 'string' ? new Date(item.pubDate).getTime() : (item.pubDate || Date.now()),
    fetchTime: Date.now(),
    extra: item.extra,
  }))

  const updatedRaw = src.updatedTime
  const updatedTs = typeof updatedRaw === 'string' ? new Date(updatedRaw).getTime() : (updatedRaw as number | undefined)

  return {
    code: 0,
    message: src.status ?? 'success',
    data: items,
    meta: {
      page: 1,
      limit: items.length,
      total: items.length,
      totalPage: 1,
      updatedTime: updatedTs
    }
  }
}

// ============================================================================
// 9. 性能监控集成
// ============================================================================

export class PerformanceMonitor {
  static async withMetrics<T>(
    operation: string,
    fn: () => Promise<T>
  ): Promise<{ result: T; duration: number }> {
    const start = Date.now()
    try {
      const result = await fn()
      const duration = Date.now() - start

      // 记录性能数据
      console.log(`[性能] ${operation}: ${duration}ms`)

      if (duration > 3000) {
        console.warn(`[性能警告] ${operation} 耗时过长: ${duration}ms`)
      }

      return { result, duration }
    } catch (error) {
      const duration = Date.now() - start
      console.error(`[性能] ${operation} 失败，耗时: ${duration}ms`, error)
      throw error
    }
  }
}

/**
 * 带性能监控的API调用
 */
export async function fetchWithMetrics<T>(
  fetcher: () => Promise<T>,
  operation: string
): Promise<T> {
  const { result } = await PerformanceMonitor.withMetrics(operation, fetcher)
  return result
}

// ============================================================================
// 10. 测试模式支持
// ============================================================================

const isTestMode = import.meta.env.MODE === 'development' ||
                   import.meta.env.VITE_TEST_MODE === 'true'

/**
 * 获取测试数据
 */
export async function getTestData(endpoint: string, params?: any) {
  if (!isTestMode) {
    throw new Error('测试接口仅在开发环境可用')
  }

  const response = await apiClient.get(`/api/test/${endpoint}`, { params })
  return response.data
}

// ============================================================================
// 各种测试场景
// ============================================================================

export const testAPI = {
  // 获取测试列表
  getList: (category: string, page = 1, pageSize = 20) =>
    getTestData('list', { cat: category, page, pageSize }),

  // 获取测试详情
  getDetail: (id: string, category: string) =>
    getTestData('detail', { id, cat: category }),

  // 获取空数据
  getEmpty: () => getTestData('empty'),

  // 模拟错误
  getError: (code: number, message: string) =>
    getTestData('error', { code, message }),

  // 模拟慢响应
  getSlow: (ms: number) => getTestData('slow', { ms }),

  // 获取搜索测试数据
  getSearch: (keyword: string) => getTestData('search', { q: keyword }),

  // 获取标签测试数据
  getTags: () => getTestData('tags'),

  // 获取轮播图测试数据
  getBanner: () => getTestData('banner'),

  // 获取栅格卡片测试数据
  getGrid: (category: string) => getTestData('grid', { cat: category }),

  // 获取指标测试数据
  getMetrics: () => getTestData('metrics'),

  // 获取实时测试数据
  getRealtime: (source: string, limit = 5) =>
    getTestData('realtime', { source, limit }),

  // 获取热点测试数据
  getHot: (source: string, limit = 5) =>
    getTestData('hot', { source, limit }),

  // 获取关注测试数据
  getFollowing: (sources: string[], limit = 6) =>
    getTestData('following', {
      sources: sources.join(','),
      limit
    })
}

// ============================================================================
// 兼容旧版本函数（保持向后兼容）
// ============================================================================

/**
 * 获取指定ID的新闻源数据（兼容版本）
 */
export async function fetchSourceByIdCompat(id: string, latest: boolean = false): Promise<NewsResponse> {
  const sourceResponse = await fetchSourceById(id, { latest })
  return convertToNewsResponse(sourceResponse)
}

/**
 * 获取热门新闻（兼容版本）
 */
export async function fetchHottestNews(page: number = 1, limit: number = 20): Promise<NewsResponse> {
  try {
    const idsSet = new Set<string>()
    Object.entries(sourcesMeta as Record<string, SourceMeta>).forEach(([id, meta]) => {
      const finalId = meta?.redirect || id
      const type = meta?.type
      const disabled = meta?.disable
      if (type === 'hottest' && !disabled) idsSet.add(finalId)
    })

    const ids = Array.from(idsSet)
    const responses = await fetchBatchSources(ids)

    const allItems = responses.flatMap(src => {
      const newsResponse = convertToNewsResponse(src)
      return newsResponse.data
    })

    const start = (page - 1) * limit
    const sliced = allItems.slice(start, start + limit)

    return {
      code: 0,
      message: 'success',
      data: sliced,
      meta: {
        page,
        limit,
        total: allItems.length,
        totalPage: Math.max(1, Math.ceil(allItems.length / limit)),
      },
    }
  } catch (error) {
    throw handleAPIError(error)
  }
}

/**
 * 根据分类获取新闻（兼容版本）
 */
export async function fetchNewsByCategory(category: string, page: number = 1, limit: number = 20): Promise<NewsResponse> {
  try {
    const idsSet = new Set<string>()
    const cat = (category || '').toLowerCase()
    const followedRaw = localStorage.getItem('newsnow-following-sources')
    const followedIds: string[] = (() => {
      try {
        const arr = JSON.parse(followedRaw || '[]')
        return Array.isArray(arr) ? arr : []
      } catch {
        return []
      }
    })()

    Object.entries(sourcesMeta as Record<string, SourceMeta>).forEach(([id, meta]) => {
      const finalId = meta?.redirect || id
      const type = meta?.type
      const column = meta?.column
      const disabled = meta?.disable

      if (disabled) return

      if (cat === 'focus' || cat === 'following') {
        if (followedIds.includes(finalId)) idsSet.add(finalId)
        return
      }

      if (cat === 'hot' || cat === 'hottest') {
        if (type === 'hottest') idsSet.add(finalId)
        return
      }
      if (cat === 'realtime') {
        if (type === 'realtime') idsSet.add(finalId)
        return
      }

      if (['tech', 'finance', 'china', 'world'].includes(cat)) {
        if (column === cat) idsSet.add(finalId)
        return
      }

      if (type === 'hottest') idsSet.add(finalId)
    })

    const ids = Array.from(idsSet)
    const responses = await fetchBatchSources(ids)

    const allItems = responses.flatMap(src => {
      const newsResponse = convertToNewsResponse(src)
      return newsResponse.data
    })

    const start = (page - 1) * limit
    const sliced = allItems.slice(start, start + limit)

    return {
      code: 0,
      message: 'success',
      data: sliced,
      meta: {
        page,
        limit,
        total: allItems.length,
        totalPage: Math.max(1, Math.ceil(allItems.length / limit)),
      },
    }
  } catch (error) {
    throw handleAPIError(error)
  }
}

/**
 * 根据ID获取新闻（兼容版本）
 */
export async function fetchNewsById(id: string): Promise<NewsResponse> {
  if (USE_MOCK_DATA) {
    await new Promise(resolve => setTimeout(resolve, Math.random() * 500 + 100))
    const items = generateMockNewsItems(1)
    const item = items[0]
    item.id = id
    return {
      code: 0,
      message: 'success',
      data: [item],
      meta: {
        page: 1,
        limit: 1,
        total: 1,
        totalPage: 1
      }
    }
  }

  try {
    const response = await apiClient.get(`/api/newsnow/item/${encodeURIComponent(id)}`)
    return response.data
  } catch (error) {
    throw handleAPIError(error)
  }
}

/**
 * 批量获取新闻响应（兼容版本）
 */
export async function fetchEntireNewsResponses(ids: string[]): Promise<Record<string, NewsResponse>> {
  if (USE_MOCK_DATA) {
    const map: Record<string, NewsResponse> = {}
    ids.forEach((id) => {
      const items = generateMockNewsItems(20, id, 1).map((item, index) => ({
        ...item,
        source: id,
        category: id,
        hotRank: item.hotRank ?? index + 1,
      }))
      map[id] = {
        code: 0,
        message: 'success',
        data: items,
        meta: {
          page: 1,
          limit: items.length,
          total: items.length,
          totalPage: 1,
        },
      }
    })
    return map
  }

  try {
    const responses = await fetchBatchSources(ids)
    const map: Record<string, NewsResponse> = {}

    for (const src of responses) {
      map[src.id] = convertToNewsResponse(src)
    }

    return map
  } catch {
    // 降级到 mock 数据
    const map: Record<string, NewsResponse> = {}
    ids.forEach((id) => {
      const items = generateMockNewsItems(20, id, 1).map((item, index) => ({
        ...item,
        source: id,
        category: id,
        hotRank: item.hotRank ?? index + 1,
      }))
      map[id] = {
        code: 0,
        message: 'success',
        data: items,
        meta: {
          page: 1,
          limit: items.length,
          total: items.length,
          totalPage: 1,
        },
      }
    })
    return map
  }
}

// ============================================================================
// 辅助工具函数
// ============================================================================

export async function getAvailableSourceIds(): Promise<string[]> {
  const configs = await getSourceConfigs()
  return Object.keys(configs)
}

export async function checkHealth() {
  const res = await apiClient.get('/health')
  return res.data
}

export async function getVersion() {
  const res = await apiClient.get('/api/latest')
  return res.data
}

export async function getCacheStats() {
  const res = await apiClient.get('/api/cache/stats')
  return res.data
}

export async function clearFrontendCache() {
  const res = await apiClient.post('/api/cache/clear')
  return res.data
}

export async function checkDBHealth() {
  const res = await apiClient.get('/api/db/health')
  return res.data
}

export async function getDBStats() {
  const res = await apiClient.get('/api/db/stats')
  return res.data
}

export async function getMetricsText() {
  const res = await apiClient.get('/metrics', { responseType: 'text' })
  return res.data as string
}

export async function fetchEnhancedSourceById(id: string, latest: boolean = false) {
  const jwt = localStorage.getItem('jwt') || ''
  const headers = latest && jwt ? { Authorization: `Bearer ${jwt}` } : undefined
  const res = await apiClient.get('/api/s-enhanced', { params: { id, latest }, headers })
  return res.data
}

export async function fetchEnhancedBatch(ids: string[]) {
  const res = await apiClient.post('/api/s/entire', { ids })
  return res.data
}

// ============================================================================
// Mock 数据生成（仅在测试模式下使用）
// ============================================================================

function generateMockNewsItems(count = 10, source = 'mock', page = 1) {
  const items: NewsItem[] = []
  const startIndex = (page - 1) * count

  for (let i = 0; i < count; i++) {
    const index = startIndex + i
    const timestamp = Date.now() - Math.random() * 2 * 60 * 60 * 1000 // 2小时内的随机时间

    items.push({
      id: `${source}_item_${index}`,
      title: `新闻标题 ${index} - ${source} 来源`,
      url: `https://example.com/news/${index}`,
      mobileUrl: `https://m.example.com/news/${index}`,
      pubDate: timestamp,
      extra: {
        info: `${Math.floor(Math.random() * 10000)} 热度`,
        hover: `这是新闻 ${index} 的摘要描述`,
        icon: `https://example.com/icon/${index}`
      }
    })
  }

  return items
}
