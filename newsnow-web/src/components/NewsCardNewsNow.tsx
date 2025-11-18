import { useState } from 'react'
import { motion } from 'framer-motion'
import type { NewsItem } from '../api/news'
import { formatTime } from '../utils/time'
import { handleMobileClick, triggerHaptic, isTouchDevice } from '../utils/mobile'

export interface NewsCardNewsNowProps {
  title: string
  url: string
  source?: string | null
  hotRank?: number | null
  category?: string | null
  publishTime: number
  fetchTime?: number
  extra?: {
    info?: string
    hover?: string
    [key: string]: any
  }
  index: number
}

export function NewsCardNewsNow({
  title,
  url,
  source,
  hotRank,
  category,
  publishTime,
  extra,
  index
}: NewsCardNewsNowProps) {
  const [isHovered, setIsHovered] = useState(false)
  const [isPressed, setIsPressed] = useState(false)
  const isTouch = isTouchDevice()

  // 根据source生成颜色 - NewsNow风格的颜色系统
  const getSourceColor = (source?: string | null) => {
    const sourceColors: Record<string, string> = {
      'zhihu': 'blue',
      'weibo': 'red',
      'baidu': 'blue',
      'github': 'gray',
      'v2ex': 'orange',
      'hackernews': 'orange',
      'producthunt': 'purple',
      'github-trending': 'gray',
      'sspai': 'blue',
      'ithome': 'blue',
      'juejin': 'blue',
      'csdn': 'red',
      'oschina': 'green',
      'infoq': 'blue',
      'segmentfault': 'green',
      'jianshu': 'red',
      'toutiao': 'red'
    }

    const safeSource = source?.toLowerCase() || 'unknown'
    return sourceColors[safeSource] || 'slate'
  }

  const color = getSourceColor(source)

  // 处理点击事件 - 移动端优化
  const handleClick = handleMobileClick(() => {
    window.open(url, '_blank')
  }, isTouch ? 'medium' : 'light')

  // 处理触摸开始
  const handleTouchStart = () => {
    setIsPressed(true)
    triggerHaptic('light')
  }

  // 处理触摸结束
  const handleTouchEnd = () => {
    setTimeout(() => setIsPressed(false), 150)
  }

  return (
    <motion.div
      className={`
        relative flex flex-col h-[500px] rounded-2xl p-4 cursor-pointer transition-all duration-300
        bg-${color}-500/5 border border-${color}-500/20
        hover:bg-${color}-500/10 hover:border-${color}-500/30 hover:shadow-lg
        ${isPressed ? 'scale-[0.98]' : ''}
        ${isHovered ? 'shadow-xl' : ''}
        backdrop-blur-sm
      `}
      onMouseEnter={!isTouch ? () => setIsHovered(true) : undefined}
      onMouseLeave={!isTouch ? () => setIsHovered(false) : undefined}
      onClick={handleClick}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      whileHover={!isTouch ? { y: -2 } : undefined}
      whileTap={{ scale: 0.98 }}
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.05 }}
    >
      {/* 顶部源信息条 */}
      <div className='flex items-center justify-between mb-3 pb-3 border-b border-${color}-500/10'>
        <div className='flex items-center gap-2'>
          {/* 源图标 */}
          <div
            className={`
              w-6 h-6 rounded-full flex items-center justify-center
              bg-${color}-500 text-white text-xs font-bold shadow-sm
            `}
            title={source || '未知来源'}
          >
            {source ? source.substring(0, 2).toUpperCase() : 'UN'}
          </div>
          {/* 源名称 */}
          <span
            className='text-sm font-semibold text-base truncate'
            title={source || '未知来源'}
          >
            {source || '未知来源'}
          </span>
          {/* 热度排名 */}
          {hotRank && (
            <span
              className={`
                px-2 py-1 text-xs font-bold text-white rounded-full
                bg-${color}-500 shadow-sm
              `}
              title={`热度排名: ${hotRank}`}
            >
              #{hotRank}
            </span>
          )}
        </div>

        {/* 操作按钮 */}
        <div className='flex items-center gap-1'>
          <button
            type='button'
            className={`
              p-1.5 rounded-lg hover:bg-${color}-500/10 transition-colors
              text-${color}-500 hover:text-${color}-600
            `}
            title='刷新'
            onClick={(e) => {
              e.stopPropagation()
              console.log('Refresh clicked')
            }}
          >
            <span className="i-ph:arrow-clockwise text-sm"></span>
          </button>
          <button
            type='button'
            className={`
              p-1.5 rounded-lg hover:bg-${color}-500/10 transition-colors
              text-${color}-500 hover:text-${color}-600
            `}
            title='收藏'
            onClick={(e) => {
              e.stopPropagation()
              console.log('Star clicked')
            }}
          >
            <span className="i-ph:star text-sm"></span>
          </button>
          <button
            type='button'
            className={`
              p-1.5 rounded-lg hover:bg-${color}-500/10 transition-colors
              text-${color}-500 hover:text-${color}-600 cursor-grab active:cursor-grabbing
            `}
            title='拖拽'
          >
            <span className="i-ph:dots-six-vertical text-sm"></span>
          </button>
        </div>
      </div>

      {/* 新闻内容区域 */}
      <div className='flex-1 overflow-hidden'>
        {/* 新闻标题 */}
        <h3
          className={`
            text-base font-medium leading-relaxed
            text-base line-clamp-6
            hover:text-neutral-600 dark:hover:text-neutral-300
            transition-colors duration-200 mb-3
          `}
          title={title}
        >
          {title}
        </h3>

        {/* 额外信息 */}
        {(extra?.info || category) && (
          <div className='flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400 mb-3'>
            {extra?.info && (
              <span className='px-2 py-1 bg-neutral-100 dark:bg-neutral-700 rounded-full'>
                {extra.info}
              </span>
            )}
            {category && (
              <span className={`px-2 py-1 bg-${color}-100 dark:bg-${color}-900/30 text-${color}-700 dark:text-${color}-300 rounded-full`}>
                {category}
              </span>
            )}
          </div>
        )}

        {/* 时间信息 */}
        <div className='mt-auto text-xs text-neutral-400 dark:text-neutral-500 font-mono'>
          {formatTime(publishTime)}
        </div>
      </div>

      {/* 悬停时的光效 */}
      {isHovered && (
        <motion.div
          className='absolute inset-0 rounded-2xl bg-gradient-to-r from-transparent via-white/5 to-transparent pointer-events-none'
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        />
      )}

      {/* 移动端触摸反馈 */}
      <div
        className={`
          absolute inset-0 rounded-2xl border-2 pointer-events-none transition-opacity duration-150
          ${isPressed
            ? `border-${color}-400 opacity-100`
            : 'border-transparent opacity-0'
          }
        `}
      />
    </motion.div>
  )
}