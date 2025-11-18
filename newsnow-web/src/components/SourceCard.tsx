import { useState, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import type { NewsItem } from '../shared/types'
import { useDraggable } from '../hooks/useDraggable'
import type { SourceID } from '../shared/types'
import sourcesMeta from '../shared/sources.json'
import { useRefetch, refetchSources } from '../hooks/useRefetch'
import { cacheSources } from '../hooks/query'
import { delay } from '../utils/common'
import { fetchSourceById } from '../api/news'

interface SourceCardProps {
  sourceId?: SourceID
  source?: string
  sourceUrl?: string
  sourceIcon?: string
  updateTime?: string
  newsItems?: NewsItem[]
  onRefresh?: () => void
  onRefreshComplete?: () => void
  onFavorite?: () => void
  isFavorite?: boolean
  draggable?: boolean
  isRefreshing?: boolean
  hasError?: boolean
  errorMessage?: string | null
  onToggleEnabled?: (enabled: boolean) => void
  enabled?: boolean
}

export function SourceCard({
  sourceId,
  source,
  sourceUrl = '#',
  sourceIcon,
  updateTime = '刚刚更新',
  newsItems,
  onRefresh,
  onRefreshComplete,
  onFavorite,
  isFavorite = false,
  draggable = true,
  isRefreshing: externalIsRefreshing = false,
  hasError = false,
  errorMessage = null,
  onToggleEnabled,
  enabled = true
}: SourceCardProps) {
  const [internalRefreshing, setInternalRefreshing] = useState(false)

  const { refresh } = useRefetch()
  const sources = sourcesMeta as Record<string, { name?: string; home?: string; interval?: number; type?: string; color?: string; title?: string }>

  const { data: queryData, isFetching } = useQuery({
    queryKey: ['source', sourceId!],
    queryFn: async ({ queryKey }) => {
      const id = queryKey[1] as SourceID
      const needLatest = refetchSources.has(id)
      if (needLatest) {
        refetchSources.delete(id)
      } else {
        const cached = cacheSources.get(id)
        if (cached) {
          await delay(200)
          return cached
        }
      }
      const res = await fetchSourceById(id, needLatest)
      if (res?.items && sources[id]?.type === 'hottest' && cacheSources.has(id)) {
        res.items.forEach((item: any, i: number) => {
          const o = cacheSources.get(id)!.items.findIndex(k => k.id === item.id)
          item.extra = { ...(item.extra || {}), diff: o === -1 ? undefined : o - i }
        })
      }
      cacheSources.set(id, res)
      return res
    },
    enabled: !!sourceId,
    placeholderData: prev => prev,
    staleTime: Infinity,
    refetchOnMount: false,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    retry: false,
  })

  const isRefreshing = externalIsRefreshing || internalRefreshing || isFetching

  const { elementRef, isDragging } = useDraggable({
    disabled: !draggable,
    onDragStart: () => {
      console.log(`开始拖拽 ${(source ?? sourceId) || ''} 卡片`)
    },
    onDragEnd: () => {
      console.log(`结束拖拽 ${(source ?? sourceId) || ''} 卡片`)
    }
  })

  const handleRefresh = async () => {
    if (sourceId || onRefresh) {
      const prevY = window.scrollY
      if (!externalIsRefreshing) {
        setInternalRefreshing(true)
      }

      try {
        if (sourceId) {
          refresh(sourceId)
        } else {
          await onRefresh?.()
        }
        onRefreshComplete?.()
      } finally {
        if (!externalIsRefreshing) {
          setTimeout(() => setInternalRefreshing(false), 500)
        }
        setTimeout(() => {
          requestAnimationFrame(() => {
            try {
              if (Math.abs((window.scrollY || 0) - prevY) > 1) {
                window.scrollTo({ top: prevY, behavior: 'auto' })
                const se = document.scrollingElement || document.documentElement
                if (se) se.scrollTop = prevY
              }
            } catch { void 0 }
          })
        }, 50)
      }
    }
  }

  const handleToggleEnabled = () => {
    if (onToggleEnabled) {
      onToggleEnabled(!enabled)
    }
  }

  // 根据信息源名称选择颜色主题
  const getColorTheme = (sourceName: string) => {
    const colorThemes = [
      'sprinkle-blue bg-blue bg-op-40!',
      'sprinkle-red bg-red bg-op-40!',
      'sprinkle-emerald bg-emerald bg-op-40!',
      'sprinkle-indigo bg-indigo bg-op-40!',
      'sprinkle-orange bg-orange bg-op-40!',
      'sprinkle-teal bg-teal bg-op-40!',
      'sprinkle-slate bg-slate bg-op-40!',
      'sprinkle-green bg-green bg-op-40!',
      'sprinkle-gray bg-gray bg-op-40!'
    ]

    const exactMatches: Record<string, string> = {
      '知乎': 'sprinkle-blue bg-blue bg-op-40!',
      '微博': 'sprinkle-red bg-red bg-op-40!',
      'B站': 'sprinkle-emerald bg-emerald bg-op-40!',
      '哔哩哔哩': 'sprinkle-emerald bg-emerald bg-op-40!',
      '抖音': 'sprinkle-indigo bg-indigo bg-op-40!',
      '小红书': 'sprinkle-orange bg-orange bg-op-40!',
      '澎湃新闻': 'sprinkle-teal bg-teal bg-op-40!',
      '澎湃': 'sprinkle-teal bg-teal bg-op-40!',
      '新浪': 'sprinkle-slate bg-slate bg-op-40!',
      '新浪新闻': 'sprinkle-slate bg-slate bg-op-40!',
      '腾讯': 'sprinkle-green bg-green bg-op-40!',
      '腾讯新闻': 'sprinkle-green bg-green bg-op-40!',
      '网易': 'sprinkle-gray bg-gray bg-op-40!',
      '网易新闻': 'sprinkle-gray bg-gray bg-op-40!',
      '掘金': 'sprinkle-blue bg-blue bg-op-40!',
      'CSDN': 'sprinkle-blue bg-blue bg-op-40!',
      'csdn': 'sprinkle-blue bg-blue bg-op-40!',
      'IT之家': 'sprinkle-orange bg-orange bg-op-40!',
      'ithome': 'sprinkle-orange bg-orange bg-op-40!',
      '今日头条': 'sprinkle-red bg-red bg-op-40!',
      'toutiao': 'sprinkle-red bg-red bg-op-40!',
      'test': 'sprinkle-blue bg-blue bg-op-40!',
      'weibo': 'sprinkle-red bg-red bg-op-40!',
      'zhihu': 'sprinkle-blue bg-blue bg-op-40!',
      'tech': 'sprinkle-blue bg-blue bg-op-40!',
      '科技': 'sprinkle-blue bg-blue bg-op-40!'
    }

    if (exactMatches[sourceName]) {
      return exactMatches[sourceName]
    }

    for (const [key, theme] of Object.entries(exactMatches)) {
      if (sourceName.includes(key) || key.includes(sourceName)) {
        return theme
      }
    }

    const hash = sourceName.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0)
    return colorThemes[Math.abs(hash) % colorThemes.length]
  }

  const displayName = useMemo(() => {
    if (sourceId) {
      const meta = sources[sourceId]
      return meta?.name || sourceId
    }
    return source || ''
  }, [sourceId, source, sources])

  const colorTheme = useMemo(() => {
    return getColorTheme(displayName)
  }, [displayName])

  const intervalText = useMemo(() => {
    const ms = sourceId ? sources[sourceId]?.interval : undefined
    if (!ms || ms <= 0) return ''
    const min = Math.round(ms / 60000)
    if (min < 60) return `每${min}分钟`
    const hr = Math.round(min / 60)
    return `每${hr}小时`
  }, [sourceId, sources])

  return (
    <motion.div
      ref={elementRef}
      className={`flex flex-col h-500px rounded-2xl p-4 transition-all cursor-default ${colorTheme} ${isDragging ? 'cursor-grabbing opacity-80 scale-105' : ''
        } ${draggable ? 'hover:cursor-grab' : ''} ${!enabled ? 'opacity-60 grayscale' : ''
        } ${hasError ? 'border-red-300 dark:border-red-700' : ''
        }`}
      style={{
        transformOrigin: '50% 50%',
        maxHeight: '500px',
        overflow: 'hidden',
        backgroundColor: hasError
          ? 'rgba(239, 68, 68, 0.1)'
          : 'rgba(59, 130, 246, 0.1)',
        backgroundImage: hasError
          ? 'radial-gradient(ellipse 80% 80% at 50% -30%, rgba(239, 68, 68, 0.2), transparent)'
          : 'radial-gradient(ellipse 80% 80% at 50% -30%, rgba(59, 130, 246, 0.2), transparent)',
        border: hasError
          ? '1px solid rgba(239, 68, 68, 0.3)'
          : '1px solid rgba(59, 130, 246, 0.2)'
      }}
      draggable={draggable}
      initial={false}
      animate={false}
    >
      {/* 头部区域 */}
      <div className="flex justify-between mx-2 mt-0 mb-2 items-center flex-shrink-0">
        <div className="flex gap-2 items-center">
          <a
            className="w-8 h-8 rounded-full bg-cover flex-shrink-0"
            target="_blank"
            href={sourceId ? (sources[sourceId]?.home || '#') : sourceUrl}
            style={sourceIcon ? { backgroundImage: `url("${sourceIcon}")` } : (sourceId ? { backgroundImage: `url(/icons/${(sourceId as string).split('-')[0]}.png)` } : {})}
            title={displayName}
          >
            {!sourceIcon && (
              <div className="w-full h-full rounded-full bg-gradient-to-br from-blue-400 to-purple-500 flex items-center justify-center text-white text-sm font-bold">
                {displayName.charAt(0)}
              </div>
            )}
          </a>
          <span className="flex flex-col min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <span className="text-xl font-bold truncate">{displayName}</span>
              {hasError && (
                <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" title="加载错误"></span>
              )}
              {isRefreshing && (
                <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" title="正在刷新"></span>
              )}
              {(intervalText && (sources[sourceId!]?.type !== 'realtime')) && (
                <span className="text-xs opacity-70">{intervalText}</span>
              )}
            </span>
            <span className="text-xs opacity-70">{sourceId ? (formatUpdateTimeFromQuery(queryData)) : updateTime}</span>
            {hasError && errorMessage && (
              <span className="text-xs text-red-500 dark:text-red-400 truncate" title={errorMessage}>
                {errorMessage}
              </span>
            )}
          </span>
        </div>
        <div className="flex gap-2 text-lg flex-shrink-0">
          {onToggleEnabled && (
            <button
              type="button"
              className={`w-8 h-8 rounded-full bg-base/80 backdrop-blur-sm flex items-center justify-center hover:bg-base transition-all duration-200 ${enabled ? 'text-green-500' : 'text-gray-400'
                }`}
              onClick={handleToggleEnabled}
              title={enabled ? '禁用信息源' : '启用信息源'}
            >
              <i className={`text-base ${enabled ? 'i-ph:power-duotone' : 'i-ph:power-bold'}`}></i>
            </button>
          )}
          <button
            type="button"
            className={`w-8 h-8 rounded-full bg-base/80 backdrop-blur-sm flex items-center justify-center hover:bg-base transition-all duration-200 ${isRefreshing ? 'animate-spin' : ''
              }`}
            onClick={handleRefresh}
            disabled={isRefreshing || !enabled}
            title="刷新"
          >
            <i className={`text-base ${isRefreshing ? 'i-ph:circle-dashed-duotone' : 'i-ph:arrow-counter-clockwise-duotone'}`}></i>
          </button>
          {onFavorite && (
            <button
              type="button"
              className={`w-8 h-8 rounded-full bg-base/80 backdrop-blur-sm flex items-center justify-center hover:bg-base transition-all duration-200 ${isFavorite ? 'text-yellow-500' : 'text-current'
                }`}
              onClick={onFavorite}
              title={isFavorite ? '取消收藏' : '收藏'}
            >
              <i className={`text-base ${isFavorite ? 'i-ph:star-fill' : 'i-ph:star-duotone'}`}></i>
            </button>
          )}
          {draggable && (
            <div className="w-8 h-8 rounded-full bg-base/80 backdrop-blur-sm flex items-center justify-center cursor-grab active:cursor-grabbing text-current" title="拖拽">
              <i className="i-ph:dots-six-vertical-duotone text-base"></i>
            </div>
          )}
        </div>
      </div>

      {/* 新闻列表区域 */}
      <div className={`flex-1 overflow-y-auto rounded-2xl bg-base bg-op-70! backdrop-blur-5 ${isRefreshing ? 'animate-pulse' : ''
        } ${!enabled ? 'pointer-events-none' : ''}`}
        style={{
          scrollbarWidth: 'thin',
          scrollbarColor: 'rgba(0, 0, 0, 0.2) transparent',
          WebkitOverflowScrolling: 'touch',
          overscrollBehavior: 'contain'
        }}
        onTouchStart={(e) => {
          e.stopPropagation()
        }}
        onTouchMove={(e) => {
          const touch = e.touches[0]
          const element = e.currentTarget
          const { scrollTop, scrollHeight, clientHeight } = element
          const isScrollable = scrollHeight > clientHeight

          if (isScrollable) {
            const startY = touch.clientY
            const currentScrollTop = scrollTop

            if ((currentScrollTop <= 0 && touch.clientY > startY) ||
              (currentScrollTop >= scrollHeight - clientHeight && touch.clientY < startY)) {
              return
            }

            e.stopPropagation()
          }
        }}>
        <div className="p-2">
          <div className={`transition-opacity-500 ${isRefreshing ? 'opacity-20' : ''}`}>
            {hasError ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <div className="text-4xl mb-2">🚨</div>
                <div className="text-sm text-red-500 dark:text-red-400 mb-2">
                  {errorMessage || '加载失败'}
                </div>
                <button
                  onClick={handleRefresh}
                  disabled={isRefreshing || !enabled}
                  className="px-3 py-1 text-xs bg-red-500 text-white rounded hover:bg-red-600 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
                >
                  {isRefreshing ? '重试中...' : '重试'}
                </button>
              </div>
            ) : (sourceId ? ((queryData?.items?.length || 0) === 0) : ((newsItems?.length || 0) === 0)) ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <div className="text-4xl mb-2">📭</div>
                <div className="text-sm text-neutral-500 dark:text-neutral-400">
                  {enabled ? '暂无新闻' : '信息源已禁用'}
                </div>
                {enabled && (
                  <button
                    onClick={handleRefresh}
                    disabled={isRefreshing}
                    className="mt-2 px-3 py-1 text-xs bg-primary text-white rounded hover:bg-primary/90 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
                  >
                    刷新
                  </button>
                )}
              </div>
            ) : (
              <ol className="flex flex-col gap-2">
                {(sourceId ? (queryData?.items || []) : (newsItems || [])).map((item, index) => (
                  <motion.a
                    key={`${(sourceId || displayName)}-${item.id}-${(item as NewsItemEx).publishTime || index}`}
                    href={item.url}
                    target="_blank"
                    title={(item as NewsItemEx).extra || item.title}
                    className="flex gap-2 items-start relative cursor-pointer [&_*]:cursor-pointer transition-all hover:bg-neutral-400/10 rounded-md pr-1 visited:text-neutral-400 transition-opacity-300 p-1"
                    layoutId={`news-${(sourceId || displayName)}-${item.id}`}
                    whileHover={{ x: 4 }}
                    initial={false}
                    animate={false}
                  >
                    <span className="bg-neutral-400/10 min-w-6 flex justify-center items-center rounded-md text-sm flex-shrink-0 mt-0.5">
                      {index + 1}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="text-base leading-tight mb-1">{normalizeText(item.title)}</div>
                      <div className="flex items-center gap-2 text-xs text-neutral-400/80">
                        {(item as NewsItemEx).hotRank && (
                          <span className="truncate">
                            {(item as NewsItemEx).hotRank}
                          </span>
                        )}
                        {(displayName.toLowerCase()).includes('github') ? (
                          (item as NewsItemEx).extra?.info ? (
                            <span className="truncate flex-shrink-0">
                              {(item as NewsItemEx).extra.info}
                            </span>
                          ) : null
                        ) : (
                          (item as NewsItemEx).publishTime ? (
                            <span className="truncate flex-shrink-0">
                              {(item as NewsItemEx).publishTime}
                            </span>
                          ) : null
                        )}
                      </div>
                    </div>
                  </motion.a>
                ))}
              </ol>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  )
}

type NewsItemEx = NewsItem & {
  hotRank?: number
  publishTime?: number | string
  extra?: NewsItem['extra'] & { info?: string }
}

function formatUpdateTimeFromQuery(data: any | undefined): string {
  try {
    const raw = data?.updatedTime
    const ts = typeof raw === 'string' ? new Date(raw).getTime() : (raw as number | undefined)
    if (!ts) return '刚刚更新'
    const diff = Date.now() - ts
    if (diff < 60_000) return '刚刚更新'
    if (diff < 60 * 60_000) return `${Math.floor(diff / 60_000)}分钟前更新`
    if (diff < 24 * 60 * 60_000) return `${Math.floor(diff / (60 * 60_000))}小时前更新`
    return `${Math.floor(diff / (24 * 60 * 60_000))}天前更新`
  } catch {
    return '刚刚更新'
  }
}

const normalizeText = (s: string) => {
  try {
    const suspicious = /[�]/.test(s) || /[\uFFFD]/.test(s) || /[\x80-\xFF]/.test(s)
    if (suspicious) {
      const decoded = decodeURIComponent(escape(s))
      const cjk = (str: string) => (str.match(/[\u4e00-\u9fff]/g) || []).length
      if (cjk(decoded) >= cjk(s)) return decoded
    }
  } catch { void 0 }
  return s
}
