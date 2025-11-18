import { useWindowSize } from '@uidotdev/usehooks'
import { motion } from 'framer-motion'
import type { NewsItem } from '../shared/types'
import { Link } from 'react-router-dom'
import { RankingBadge, DiffNumber } from './DiffNumber'
import { NewsListScrollbar } from './SmoothScrollbar'
import { newsItemVariants } from '../utils/animations'

interface NewsListHotProps {
  items: NewsItem[]
}

export function NewsListHot({ items }: NewsListHotProps) {
  const { width } = useWindowSize()

  return (
    <NewsListScrollbar>
      <motion.ol
        className='flex flex-col gap-3 p-2'
        initial="hidden"
        animate="visible"
        variants={{
          hidden: {},
          visible: {
            transition: {
              staggerChildren: 0.05
            }
          }
        }}
      >
        {items?.map((item, index) => (
          <motion.li
            key={item.id}
            className='relative'
            variants={newsItemVariants}
            custom={index}
            layout
          >
            <motion.div
              className='flex gap-3 items-center p-3 rounded-lg hover:bg-neutral-400/5 transition-all duration-300 group'
              title={item.title}
              whileHover={{
                scale: 1.02,
                backgroundColor: 'rgba(0, 0, 0, 0.02)',
                transition: { duration: 0.2 }
              }}
              whileTap={{
                scale: 0.98,
                transition: { duration: 0.1 }
              }}
            >
              <Link
                to={item.url}
                target='_blank'
                rel='noopener noreferrer'
                className='flex gap-3 items-center w-full group'
              >
                {/* 排名徽章 */}
                <RankingBadge rank={index + 1} />

                {/* 标题和内容 */}
                <div className='flex-1 min-w-0'>
                  <motion.div
                    className='text-base font-medium text-neutral-800 dark:text-neutral-200 group-hover:text-primary transition-colors line-clamp-2'
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: index * 0.02 }}
                  >
                    {item.title}
                  </motion.div>

                  {/* 额外信息 */}
                  {item.extra?.info && (
                    <motion.span
                      className='text-xs text-neutral-500 dark:text-neutral-400 mt-1 block'
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: index * 0.02 + 0.1 }}
                    >
                      {item.extra.info}
                    </motion.span>
                  )}
                </div>

                {/* 排名变化 */}
                {item.extra?.diff !== undefined && (
                  <motion.div
                    className='ml-auto'
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: index * 0.02 + 0.2 }}
                  >
                    <DiffNumber
                      current={index + 1}
                      previous={(index + 1) - item.extra.diff}
                      showChange={true}
                      className='text-sm'
                    />
                  </motion.div>
                )}
              </Link>
            </motion.div>
          </motion.li>
        ))}
      </motion.ol>
    </NewsListScrollbar>
  )
}