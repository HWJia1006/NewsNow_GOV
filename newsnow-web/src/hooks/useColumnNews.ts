import { useState, useEffect } from 'react'
import { fetchNewsByCategory, type NewsItem, type NewsResponse } from '../api/news'

/**
 * 栏目新闻Hook
 * 根据栏目ID获取对应的新闻数据
 */
export function useColumnNews(columnId: string, page: number = 1, limit: number = 20) {
  const [newsItems, setNewsItems] = useState<NewsItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    totalPage: 0
  })

  const loadNews = async (pageNum: number = page) => {
    try {
      setLoading(true)
      setError(null)

      let category = columnId
      // 映射栏目ID到API category
      if (columnId === 'focus') {
        category = 'following' // 关注 -> following
      } else if (columnId === 'hottest') {
        category = 'hot' // 最热 -> hot
      } else if (columnId === 'realtime') {
        category = 'realtime' // 实时 -> realtime
      }

      console.log(`🔥 [useColumnNews] 加载栏目新闻: ${columnId} -> ${category}`)

      const response: NewsResponse = await fetchNewsByCategory(category, pageNum, limit)

      if (response.code === 0 && response.data) {
        if (pageNum === 1) {
          setNewsItems(response.data)
        } else {
          setNewsItems(prev => [...prev, ...response.data])
        }

        setPagination({
          page: response.meta?.page || pageNum,
          limit: response.meta?.limit || limit,
          total: response.meta?.total || response.data.length,
          totalPage: response.meta?.totalPage || 1
        })
      } else {
        throw new Error(response.message || '获取栏目新闻失败')
      }
    } catch (err) {
      console.error(`❌ [useColumnNews] 加载栏目新闻失败 (${columnId}):`, err)
      setError(err instanceof Error ? err.message : '加载栏目新闻失败')
    } finally {
      setLoading(false)
    }
  }

  const refresh = () => {
    setNewsItems([])
    loadNews(1)
  }

  const loadMore = () => {
    if (pagination.page < pagination.totalPage && !loading) {
      loadNews(pagination.page + 1)
    }
  }

  useEffect(() => {
    loadNews(1)
  }, [columnId])

  return {
    newsItems,
    loading,
    error,
    pagination,
    refresh,
    loadMore
  }
}