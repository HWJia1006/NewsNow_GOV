/**
 * 时间工具函数
 */

/**
 * 格式化相对时间
 * @param timestamp 时间戳
 * @returns 格式化的相对时间字符串
 */
export function formatRelativeTime(timestamp: number): string {
  if (timestamp === 0) return '未知时间'

  const now = Date.now()
  const diff = now - timestamp

  if (diff < 30 * 1000) {
    return '刚刚'
  } else if (diff < 60 * 1000) {
    return '1分钟前'
  } else if (diff < 60 * 60 * 1000) {
    const minutes = Math.floor(diff / (60 * 1000))
    return `${minutes}分钟前`
  } else if (diff < 24 * 60 * 60 * 1000) {
    const hours = Math.floor(diff / (60 * 60 * 1000))
    return `${hours}小时前`
  } else if (diff < 7 * 24 * 60 * 60 * 1000) {
    const days = Math.floor(diff / (24 * 60 * 60 * 1000))
    return `${days}天前`
  } else {
    const date = new Date(timestamp)
    return date.toLocaleDateString()
  }
}

/**
 * 格式化持续时间
 * @param milliseconds 毫秒数
 * @returns 格式化的持续时间字符串
 */
export function formatDuration(milliseconds: number): string {
  if (milliseconds < 1000) {
    return `${milliseconds}ms`
  } else if (milliseconds < 60 * 1000) {
    const seconds = Math.round(milliseconds / 1000)
    return `${seconds}s`
  } else if (milliseconds < 60 * 60 * 1000) {
    const minutes = Math.floor(milliseconds / (60 * 1000))
    const seconds = Math.round((milliseconds % (60 * 1000)) / 1000)
    return seconds > 0 ? `${minutes}m ${seconds}s` : `${minutes}m`
  } else {
    const hours = Math.floor(milliseconds / (60 * 60 * 1000))
    const minutes = Math.floor((milliseconds % (60 * 60 * 1000)) / (60 * 1000))
    return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`
  }
}

/**
 * 格式化日期时间
 * @param timestamp 时间戳
 * @param format 格式类型
 * @returns 格式化的日期时间字符串
 */
export function formatDateTime(timestamp: number, format: 'short' | 'medium' | 'long' = 'medium'): string {
  const date = new Date(timestamp)

  switch (format) {
    case 'short':
      return date.toLocaleDateString()
    case 'medium':
      return date.toLocaleString()
    case 'long':
      return date.toLocaleString(undefined, {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      })
    default:
      return date.toLocaleString()
  }
}

/**
 * 获取时间范围描述
 * @param startTimestamp 开始时间戳
 * @param endTimestamp 结束时间戳
 * @returns 时间范围描述
 */
export function getTimeRangeDescription(startTimestamp: number, endTimestamp: number): string {
  const duration = endTimestamp - startTimestamp
  const formattedDuration = formatDuration(duration)
  const formattedStart = formatDateTime(startTimestamp, 'short')
  const formattedEnd = formatDateTime(endTimestamp, 'short')

  return `${formattedStart} - ${formattedEnd} (${formattedDuration})`
}

/**
 * 检查时间戳是否在指定范围内
 * @param timestamp 要检查的时间戳
 * @param rangeMinutes 范围（分钟）
 * @returns 是否在范围内
 */
export function isTimestampInRange(timestamp: number, rangeMinutes: number): boolean {
  const now = Date.now()
  const diff = Math.abs(now - timestamp)
  return diff <= rangeMinutes * 60 * 1000
}

/**
 * 获取友好的时间戳
 * @param timestamp 时间戳
 * @returns 友好的时间戳字符串
 */
export function getFriendlyTimestamp(timestamp: number): string {
  const date = new Date(timestamp)
  const now = new Date()
  const isToday = date.toDateString() === now.toDateString()
  const isYesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000).toDateString() === date.toDateString()

  if (isToday) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  } else if (isYesterday) {
    return `昨天 ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
  } else {
    return date.toLocaleDateString()
  }
}