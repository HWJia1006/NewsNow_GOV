import { motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { rankVariants } from '../utils/animations'

interface DiffNumberProps {
  current: number
  previous?: number
  showChange?: boolean
  className?: string
}

/**
 * 排名变化数字组件
 * 显示当前排名，并支持显示排名变化动画
 */
export function DiffNumber({ current, previous, showChange = true, className = '' }: DiffNumberProps) {
  const [displayNumber, setDisplayNumber] = useState(current)
  const [changeType, setChangeType] = useState<'up' | 'down' | 'same'>('same')
  const [animateRank, setAnimateRank] = useState(false)

  useEffect(() => {
    if (previous !== undefined && previous !== current) {
      // 计算排名变化类型
      const newChangeType = current < previous ? 'up' : current > previous ? 'down' : 'same'
      setChangeType(newChangeType)

      // 触发动画
      setAnimateRank(true)
      setTimeout(() => setAnimateRank(false), 600)

      // 更新显示的数字
      setDisplayNumber(current)
    } else {
      setDisplayNumber(current)
      setChangeType('same')
    }
  }, [current, previous])

  const getChangeIcon = () => {
    if (!showChange || previous === undefined) return null

    switch (changeType) {
      case 'up':
        return (
          <motion.span
            className="text-green-500 text-xs ml-1"
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.3 }}
          >
            ↑
          </motion.span>
        )
      case 'down':
        return (
          <motion.span
            className="text-red-500 text-xs ml-1"
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.3 }}
          >
            ↓
          </motion.span>
        )
      default:
        return (
          <motion.span
            className="text-neutral-400 text-xs ml-1"
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.3 }}
          >
            −
          </motion.span>
        )
    }
  }

  const getChangeValue = () => {
    if (!showChange || previous === undefined || previous === current) return null

    const change = Math.abs(current - previous)
    const sign = current < previous ? '+' : '-'

    return (
      <motion.span
        className={`text-xs ml-1 font-medium ${
          changeType === 'up' ? 'text-green-500' : changeType === 'down' ? 'text-red-500' : 'text-neutral-400'
        }`}
        initial={{ scale: 0, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.3, delay: 0.1 }}
      >
        ({sign}{change})
      </motion.span>
    )
  }

  return (
    <div className={`flex items-center ${className}`}>
      <motion.span
        className={`font-mono font-bold ${
          changeType === 'up' ? 'text-green-500' :
          changeType === 'down' ? 'text-red-500' :
          'text-neutral-600 dark:text-neutral-400'
        }`}
        animate={animateRank ? changeType : false}
        variants={rankVariants}
        key={displayNumber} // 使用key来强制重新渲染
      >
        {displayNumber}
      </motion.span>

      {getChangeIcon()}
      {getChangeValue()}
    </div>
  )
}

interface RankingBadgeProps {
  rank: number
  previousRank?: number
  maxRank?: number
  className?: string
}

/**
 * 排名徽章组件
 * 显示排名数字，并根据排名等级显示不同颜色
 */
export function RankingBadge({
  rank,
  previousRank,
  maxRank = 10,
  className = ''
}: RankingBadgeProps) {
  const getRankColor = (rank: number) => {
    if (rank === 1) return 'text-yellow-500 border-yellow-500' // 金色
    if (rank === 2) return 'text-gray-400 border-gray-400'     // 银色
    if (rank === 3) return 'text-orange-600 border-orange-600' // 铜色
    if (rank <= maxRank / 2) return 'text-blue-500 border-blue-500'
    return 'text-neutral-600 dark:text-neutral-400 border-neutral-400'
  }

  const getRankBadge = (rank: number) => {
    if (rank === 1) return '🥇'
    if (rank === 2) return '🥈'
    if (rank === 3) return '🥉'
    return rank
  }

  return (
    <motion.div
      className={`
        flex items-center justify-center w-8 h-8 rounded-full border-2 text-sm font-bold
        ${getRankColor(rank)}
        ${className}
      `}
      initial={{ scale: 0, rotate: -180 }}
      animate={{ scale: 1, rotate: 0 }}
      transition={{
        type: 'spring',
        stiffness: 200,
        damping: 15,
        delay: rank * 0.05, // 基于排名的延迟动画
      }}
      whileHover={{
        scale: 1.1,
        transition: { duration: 0.2 }
      }}
    >
      <span className="text-xs">
        {getRankBadge(rank)}
      </span>
    </motion.div>
  )
}

export default DiffNumber