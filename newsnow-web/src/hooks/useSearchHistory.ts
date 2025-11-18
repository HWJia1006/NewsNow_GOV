import { useState, useEffect } from 'react'

const SEARCH_HISTORY_KEY = 'newsnow-search-history'
const MAX_HISTORY_ITEMS = 10

/**
 * 搜索历史记录Hook
 * 管理搜索关键词的历史记录
 */
export function useSearchHistory() {
  const [history, setHistory] = useState<string[]>([])

  // 初始化时从 localStorage 读取历史记录
  useEffect(() => {
    try {
      const savedHistory = localStorage.getItem(SEARCH_HISTORY_KEY)
      if (savedHistory) {
        const parsedHistory = JSON.parse(savedHistory)
        if (Array.isArray(parsedHistory)) {
          setHistory(parsedHistory.slice(0, MAX_HISTORY_ITEMS))
        }
      }
    } catch (error) {
      console.warn('Failed to load search history:', error)
    }
  }, [])

  // 添加搜索关键词到历史记录
  const addToHistory = (query: string) => {
    if (!query || !query.trim()) return

    const trimmedQuery = query.trim()

    setHistory(prevHistory => {
      // 移除重复项（如果存在）
      const filteredHistory = prevHistory.filter(item => item !== trimmedQuery)

      // 添加到开头
      const newHistory = [trimmedQuery, ...filteredHistory]

      // 限制最大数量
      const limitedHistory = newHistory.slice(0, MAX_HISTORY_ITEMS)

      // 保存到 localStorage
      try {
        localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(limitedHistory))
      } catch (error) {
        console.warn('Failed to save search history:', error)
      }

      return limitedHistory
    })
  }

  // 清除历史记录
  const clearHistory = () => {
    setHistory([])
    try {
      localStorage.removeItem(SEARCH_HISTORY_KEY)
    } catch (error) {
      console.warn('Failed to clear search history:', error)
    }
  }

  // 删除单个历史记录项
  const removeFromHistory = (query: string) => {
    setHistory(prevHistory => {
      const newHistory = prevHistory.filter(item => item !== query)

      try {
        localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(newHistory))
      } catch (error) {
        console.warn('Failed to update search history:', error)
      }

      return newHistory
    })
  }

  return {
    history,
    addToHistory,
    clearHistory,
    removeFromHistory,
  }
}