import { motion } from 'framer-motion'
import type { NewsItem } from '../shared/types'
import { Link } from 'react-router-dom'
import { NewsListScrollbar } from './SmoothScrollbar'
import { newsItemVariants } from '../utils/animations'

interface NewsListTimeLineProps {
  items: NewsItem[]
}

export function NewsListTimeLine({ items }: NewsListTimeLineProps) {
  return (
    <NewsListScrollbar>
      <motion.ol
        className='relative border-l border-neutral-400/30 dark:border-neutral-600/30 ml-3 py-2'
        initial="hidden"
        animate="visible"
        variants={{
          hidden: {},
          visible: {
            transition: {
              staggerChildren: 0.08
            }
          }
        }}
      >
        {items?.map((item, index) => {
          const time = item.publishTime || item.extra?.date

          return (
            <motion.li
              key={`${item.id}-${time}`}
              className='mb-4 ml-4 group'
              variants={newsItemVariants}
              custom={index}
              layout
            >
              {/* 时间轴节点 */}
              <motion.div
                className='absolute w-3 h-3 bg-base rounded-full mt-1.5 -left-1.5 border border-neutral-400/30 dark:border-neutral-600/30'
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: index * 0.05 }}
                whileHover={{
                  scale: 1.3,
                  backgroundColor: 'rgb(239 68 68)', // 红色
                  transition: { duration: 0.2 }
                }}
              />

              {/* 时间 */}
              {time && (
                <motion.time
                  className='text-xs font-normal text-neutral-500 dark:text-neutral-400 mb-1 block'
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.05 + 0.1 }}
                >
                  {formatTime(time)}
                </motion.time>
              )}

              {/* 标题 */}
              <motion.div
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: index * 0.05 + 0.2 }}
                whileHover={{ x: 5 }}
              >
                <Link
                  to={item.url}
                  target='_blank'
                  rel='noopener noreferrer'
                  className='text-sm font-normal text-neutral-800 dark:text-neutral-200 hover:text-primary transition-colors block'
                  title={item.title}
                >
                  {item.title}
                </Link>
              </motion.div>

              {/* 额外信息 */}
              {item.extra?.info && (
                <motion.span
                  className='text-xs text-neutral-500 dark:text-neutral-400 mt-1 block'
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.05 + 0.3 }}
                >
                  {item.extra.info}
                </motion.span>
              )}
            </motion.li>
          )
        })}
      </motion.ol>
    </NewsListScrollbar>
  )
}

function formatTime(time: string | number): string {
  const date = new Date(typeof time === 'string' ? parseInt(time) * 1000 : time * 1000)
  const now = new Date()
  const diff = now.getTime() - date.getTime()

  if (diff < 60000) return '刚刚'
  if (diff < 3600000) return `${Math.floor(diff / 60000)}分钟前`
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}小时前`

  return date.toLocaleString('zh-CN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}