import { useState } from 'react'
import { motion } from 'framer-motion'
import type { NewsItem } from '../api/news'
import { formatTime } from '../utils/time'
import { handleMobileClick, triggerHaptic, isTouchDevice } from '../utils/mobile'

export interface NewsCardProps {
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

export function NewsCard({
  title,
  url,
  source,
  hotRank,
  category,
  publishTime,
  extra,
  index
}: NewsCardProps) {
  const [isHovered, setIsHovered] = useState(false)
  const [isPressed, setIsPressed] = useState(false)
  const isTouch = isTouchDevice()

  // 根据source生成颜色
  const getSourceColor = (source?: string | null) => {
    const colors = [
      'red', 'orange', 'blue', 'green', 'purple', 'gray', 'pink', 'yellow'
    ]

    // 如果source为空，使用默认值
    const safeSource = source || 'unknown'
    const hash = safeSource.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0)
    return colors[hash % colors.length]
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
        relative flex flex-col rounded-2xl p-4 cursor-pointer transition-all duration-300
        bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700
        shadow-sm hover:shadow-lg active:scale-95
        md:shadow-md md:hover:shadow-xl
        ${isPressed ? 'scale-95' : ''}
        ${isHovered ? 'shadow-xl' : ''}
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
      {/* 头部信息 */}
      <div className='flex justify-between items-start mb-3'>
        <div className='flex gap-3 items-center min-w-0 flex-1'>
          <div
            className={`
              flex-shrink-0 w-8 h-8 md:w-10 md:h-10 rounded-full flex items-center justify-center
              text-white font-bold text-xs md:text-sm
              bg-${color}-500 shadow-md
            `}
            title={source || '未知来源'}
          >
            {source ? source.substring(0, 2).toUpperCase() : 'UN'}
          </div>
          <div className='min-w-0 flex-1'>
            <div className='flex flex-col sm:flex-row sm:items-center sm:gap-2'>
              <span
                className='font-bold text-sm md:text-base text-neutral-800 dark:text-neutral-200 truncate'
                title={source || '未知来源'}
              >
                {source || '未知来源'}
              </span>
              {extra?.info && (
                <span
                  className='text-xs px-2 py-0.5 rounded-full bg-neutral-100 dark:bg-neutral-700
                         text-neutral-600 dark:text-neutral-400 whitespace-nowrap inline-block'
                >
                  {extra.info}
                </span>
              )}
            </div>
            <span className='text-xs text-neutral-500 dark:text-neutral-400 mt-1 sm:mt-0'>
              {formatTime(publishTime)}
            </span>
          </div>
        </div>

        {/* 热度排名 */}
        {hotRank && (
          <div
            className={`
              flex-shrink-0 min-w-6 text-center px-2 py-1 rounded-full text-white font-bold text-xs md:text-sm
              bg-${color}-500 shadow-md ml-2
            `}
            title={`热度排名: ${hotRank}`}
          >
            {hotRank}
          </div>
        )}
      </div>

      {/* 新闻标题 */}
      <div className='flex-1 min-h-0'>
        <h3
          className='
            text-sm md:text-base font-medium leading-relaxed
            text-neutral-800 dark:text-neutral-200
            line-clamp-3 md:line-clamp-4
            hover:text-neutral-600 dark:hover:text-neutral-300
            transition-colors duration-200
          '
          title={title}
        >
          {title}
        </h3>

        {/* 分类标签 */}
        {category && (
          <div className='mt-3 flex items-center gap-2'>
            <span
              className={`
                inline-flex items-center text-xs px-2 py-1 rounded-full
                bg-${color}-100 dark:bg-${color}-900/30
                text-${color}-700 dark:text-${color}-300
                font-medium
              `}
            >
              {category}
            </span>
          </div>
        )}
      </div>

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