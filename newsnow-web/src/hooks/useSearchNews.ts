import { } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { NewsItem } from '../shared/types'
import { fetchHottestNews } from '../api/news'

/**
 * 搜索新闻Hook
 * 获取所有新闻数据并提供搜索功能
 */
export function useSearchNews() {
  // 获取热门新闻数据用于搜索
  const { data: newsData, isLoading, error } = useQuery({
    queryKey: ['search-news'],
    queryFn: async () => {
      // 获取更多数据用于搜索，比如前100条
      const response = await fetchHottestNews(1, 100)
      return response.data
    },
    staleTime: 5 * 60 * 1000, // 5分钟缓存
    gcTime: 10 * 60 * 1000, // 10分钟
    retry: false,
    refetchOnMount: false,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
  })

  // 搜索功能
  const searchNews = (query: string): NewsItem[] => {
    if (!query || !newsData) return []

    const searchTerm = query.toLowerCase().trim()

    return newsData.filter(item => {
      // 搜索标题
      const titleMatch = item.title.toLowerCase().includes(searchTerm)

      // 搜索来源
      const sourceMatch = item.source.toLowerCase().includes(searchTerm)

      // 搜索额外信息
      const infoMatch = item.extra?.info?.toLowerCase().includes(searchTerm)

      // 搜索分类
      const categoryMatch = item.category?.toLowerCase().includes(searchTerm)

      return titleMatch || sourceMatch || infoMatch || categoryMatch
    })
  }

  // 搜索建议功能
  const getSearchSuggestions = (query: string, limit: number = 5): string[] => {
    if (!query || !newsData) return []

    const searchTerm = query.toLowerCase().trim()
    const suggestions = new Set<string>()

    // 从标题中提取建议
    newsData.forEach(item => {
      const title = item.title.toLowerCase()
      if (title.includes(searchTerm)) {
        // 提取包含搜索词的短语
        const words = title.split(/\s+/)
        words.forEach(word => {
          if (word.includes(searchTerm) && word.length > searchTerm.length) {
            suggestions.add(word)
          }
        })
      }
    })

    return Array.from(suggestions).slice(0, limit)
  }

  return {
    newsItems: newsData || [],
    isLoading,
    error,
    searchNews,
    getSearchSuggestions,
  }
}
