import { Command } from 'cmdk'
import { motion, AnimatePresence } from 'framer-motion'
import { useEffect, useState } from 'react'
import type { NewsItem } from '../shared/types'
import { useSearchHistory } from '../hooks/useSearchHistory'

interface SearchDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  newsItems: NewsItem[]
}

export function SearchDialog({ open, onOpenChange, newsItems }: SearchDialogProps) {
  const [searchTerm, setSearchTerm] = useState('')
  const { history, addToHistory, clearHistory } = useSearchHistory()

  // 键盘快捷键监听
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || e.key === '/') {
        e.preventDefault()
        onOpenChange(!open)
      }

      if (e.key === 'Escape') {
        onOpenChange(false)
      }
    }

    document.addEventListener('keydown', down)
    return () => document.removeEventListener('keydown', down)
  }, [open, onOpenChange])

  // 过滤新闻项目
  const filteredItems = newsItems.filter(item =>
    item.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
    item.extra?.info?.toLowerCase().includes(searchTerm.toLowerCase())
  )

  // 高亮搜索关键词
  const highlightText = (text: string, term: string) => {
    if (!term) return text

    const regex = new RegExp(`(${term})`, 'gi')
    const parts = text.split(regex)

    return parts.map((part, index) =>
      regex.test(part) ? (
        <mark key={index} className="bg-yellow-500/30 text-yellow-600 dark:text-yellow-400 px-0.5 rounded">
          {part}
        </mark>
      ) : (
        part
      )
    )
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-start justify-center pt-[20vh]"
          onClick={() => onOpenChange(false)}
        >
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            transition={{ type: "spring", duration: 0.2 }}
            className="w-full max-w-2xl mx-4"
            onClick={(e) => e.stopPropagation()}
          >
            <Command className="rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 shadow-2xl">
              <div className="flex items-center border-b border-neutral-200 dark:border-neutral-700 px-4">
                <svg
                  className="mr-3 h-5 w-5 shrink-0 text-neutral-500 dark:text-neutral-400"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                  />
                </svg>
                <Command.Input
                  placeholder="搜索新闻..."
                  value={searchTerm}
                  onValueChange={(value) => {
                    setSearchTerm(value)
                    // 如果有搜索词且不是空字符串，添加到历史记录
                    if (value.trim()) {
                      addToHistory(value.trim())
                    }
                  }}
                  className="flex h-11 w-full rounded-md bg-transparent py-3 text-sm outline-none placeholder:text-neutral-500 dark:placeholder:text-neutral-400 disabled:cursor-not-allowed disabled:opacity-50"
                />
                <kbd className="ml-auto mr-2 flex h-5 items-center gap-1 rounded border border-neutral-200 bg-neutral-100 px-1.5 font-mono text-[10px] font-medium text-neutral-500 dark:border-neutral-700 dark:bg-neutral-700 dark:text-neutral-400">
                  ESC
                </kbd>
              </div>

              <Command.List className="max-h-[450px] overflow-y-auto p-2">
                {!searchTerm && history.length > 0 && (
                  <div className="mb-4">
                    <div className="px-2 py-1.5 text-xs font-medium text-neutral-500 dark:text-neutral-400 flex items-center justify-between">
                      <span>搜索历史</span>
                      {history.length > 0 && (
                        <button
                          onClick={(e) => {
                            e.preventDefault()
                            clearHistory()
                          }}
                          className="text-xs text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300"
                        >
                          清除
                        </button>
                      )}
                    </div>
                    {history.map((item, index) => (
                      <Command.Item
                        key={`history-${index}`}
                        value={item}
                        onSelect={() => {
                          setSearchTerm(item)
                        }}
                        className="flex items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-neutral-100 dark:hover:bg-neutral-700 cursor-pointer transition-colors"
                      >
                        <svg
                          className="h-4 w-4 text-neutral-400"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                          />
                        </svg>
                        <span className="text-neutral-700 dark:text-neutral-300">{item}</span>
                      </Command.Item>
                    ))}
                  </div>
                )}

                {!searchTerm && history.length === 0 && (
                  <div className="px-4 py-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
                    输入关键词搜索新闻...
                  </div>
                )}

                {searchTerm && filteredItems.length === 0 && (
                  <div className="px-4 py-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
                    未找到相关新闻
                  </div>
                )}

                {filteredItems.map((item) => (
                  <Command.Item
                    key={item.id}
                    className="flex flex-col items-start gap-1 rounded-md px-4 py-3 text-sm hover:bg-neutral-100 dark:hover:bg-neutral-700 cursor-pointer transition-colors"
                    onSelect={() => {
                      window.open(item.url, '_blank')
                      onOpenChange(false)
                    }}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span className="font-medium text-neutral-800 dark:text-neutral-200 line-clamp-2">
                        {highlightText(item.title, searchTerm)}
                      </span>
                      <svg
                        className="h-4 w-4 shrink-0 text-neutral-400"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                        />
                      </svg>
                    </div>
                    {item.extra?.info && (
                      <span className="text-xs text-neutral-500 dark:text-neutral-400 line-clamp-1">
                        {highlightText(item.extra.info, searchTerm)}
                      </span>
                    )}
                  </Command.Item>
                ))}
              </Command.List>

              <div className="border-t border-neutral-200 dark:border-neutral-700 p-2">
                <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400 px-2">
                  <span>{filteredItems.length} 个结果</span>
                  <div className="flex items-center gap-2">
                    <kbd className="flex h-5 items-center gap-1 rounded border border-neutral-200 bg-neutral-100 px-1.5 font-mono text-[10px] font-medium text-neutral-500 dark:border-neutral-700 dark:bg-neutral-700 dark:text-neutral-400">
                      ↑↓
                    </kbd>
                    <span>导航</span>
                    <kbd className="flex h-5 items-center gap-1 rounded border border-neutral-200 bg-neutral-100 px-1.5 font-mono text-[10px] font-medium text-neutral-500 dark:border-neutral-700 dark:bg-neutral-700 dark:text-neutral-400">
                      ↵
                    </kbd>
                    <span>打开</span>
                  </div>
                </div>
              </div>
            </Command>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}