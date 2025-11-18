import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'

interface UpdateTimeDisplayProps {
  timestamp: number
  className?: string
  showLive?: boolean
}

export function UpdateTimeDisplay({
  timestamp,
  className = '',
  showLive = false
}: UpdateTimeDisplayProps) {
  const [timeAgo, setTimeAgo] = useState('')

  useEffect(() => {
    const updateTime = () => {
      if (timestamp === 0) {
        setTimeAgo('从未更新')
        return
      }

      const now = Date.now()
      const diff = now - timestamp

      if (diff < 30 * 1000) {
        setTimeAgo('刚刚更新')
      } else if (diff < 60 * 1000) {
        setTimeAgo('1分钟前')
      } else if (diff < 2 * 60 * 1000) {
        setTimeAgo('2分钟前')
      } else if (diff < 5 * 60 * 1000) {
        setTimeAgo('5分钟前')
      } else if (diff < 10 * 60 * 1000) {
        setTimeAgo('10分钟前')
      } else if (diff < 30 * 60 * 1000) {
        const minutes = Math.floor(diff / (60 * 1000))
        setTimeAgo(`${minutes}分钟前`)
      } else if (diff < 60 * 60 * 1000) {
        setTimeAgo('30分钟前')
      } else if (diff < 2 * 60 * 60 * 1000) {
        setTimeAgo('1小时前')
      } else if (diff < 24 * 60 * 60 * 1000) {
        const hours = Math.floor(diff / (60 * 60 * 1000))
        setTimeAgo(`${hours}小时前`)
      } else {
        setTimeAgo('1天前')
      }
    }

    updateTime()

    // 只有当时间差小于5分钟时才频繁更新
    const interval = timestamp > 0 && (Date.now() - timestamp) < 5 * 60 * 1000
      ? setInterval(updateTime, 10 * 1000) // 10秒更新一次
      : setInterval(updateTime, 60 * 1000) // 1分钟更新一次

    return () => clearInterval(interval)
  }, [timestamp])

  const isRecent = timestamp > 0 && (Date.now() - timestamp) < 2 * 60 * 1000

  return (
    <motion.div
      className={`
        inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs
        ${isRecent
          ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
          : 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400'
        }
        ${className}
      `}
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.2 }}
    >
      {showLive && isRecent && (
        <motion.div
          className="w-1.5 h-1.5 bg-green-500 rounded-full"
          animate={{ opacity: [1, 0.3, 1] }}
          transition={{ duration: 1.5, repeat: Infinity }}
        />
      )}
      <i className="i-ph:clock-duotone text-xs"></i>
      <span>{timeAgo}</span>
    </motion.div>
  )
}

// 批量更新时间显示组件
interface BatchUpdateTimeDisplayProps {
  timestamps: { source: string; timestamp: number }[]
  className?: string
}

export function BatchUpdateTimeDisplay({ timestamps, className = '' }: BatchUpdateTimeDisplayProps) {
  const [expanded, setExpanded] = useState(false)

  if (timestamps.length === 0) return null

  // 按时间戳排序，最新的在前面
  const sortedTimestamps = [...timestamps].sort((a, b) => b.timestamp - a.timestamp)
  const latest = sortedTimestamps[0]
  const recent = sortedTimestamps.filter(ts =>
    ts.timestamp > 0 && (Date.now() - ts.timestamp) < 5 * 60 * 1000
  )

  return (
    <div className={`relative ${className}`}>
      <button
        onClick={() => setExpanded(!expanded)}
        className="inline-flex items-center gap-2 px-3 py-1.5 bg-base/80 backdrop-blur-sm rounded-full text-xs hover:bg-base transition-all duration-200"
      >
        <UpdateTimeDisplay
          timestamp={latest.timestamp}
          showLive={true}
        />
        {recent.length > 1 && (
          <span className="text-xs text-neutral-500">
            +{recent.length - 1}
          </span>
        )}
        <i
          className={`i-ph:caret-down-duotone text-xs transition-transform duration-200 ${
            expanded ? 'rotate-180' : ''
          }`}
        />
      </button>

      {expanded && (
        <motion.div
          initial={{ opacity: 0, y: -10, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -10, scale: 0.95 }}
          className="absolute top-full left-0 mt-2 w-64 bg-base border border-neutral-200 dark:border-neutral-800 rounded-lg shadow-lg z-50 p-3"
        >
          <div className="text-xs font-medium mb-2 text-neutral-700 dark:text-neutral-300">
            信息源更新时间
          </div>
          <div className="space-y-1.5 max-h-48 overflow-y-auto">
            {sortedTimestamps.map((item, index) => (
              <div key={item.source} className="flex items-center justify-between text-xs">
                <span className="text-neutral-600 dark:text-neutral-400 truncate mr-2">
                  {item.source}
                </span>
                <UpdateTimeDisplay timestamp={item.timestamp} />
              </div>
            ))}
          </div>
        </motion.div>
      )}
    </div>
  )
}