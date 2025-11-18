import { useParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { DraggableNewsGrid } from '../components'
import { metadata } from '../shared/metadata'
import { useDraggableOrder } from '../hooks/useDraggableOrder'
import { useSearchNews } from '../hooks/useSearchNews'
import { containerVariants, titleVariants } from '../utils/animations'

export function ColumnPage() {
  const { columnId } = useParams<{ columnId: string }>()
  const { newsItems } = useSearchNews()

  // 在所有早期返回之前调用所有hooks
  const columnData = columnId ? metadata[columnId as keyof typeof metadata] : null
  const defaultSources = columnData?.sources || []
  const { items: columnSources, reorder } = useDraggableOrder(columnId || 'unknown', defaultSources)

  if (!columnId) {
    return (
      <motion.div
        className="min-h-screen bg-gradient-to-br from-zinc-100 to-zinc-200 dark:from-dark-900 dark:to-dark-800"
        initial="hidden"
        animate="visible"
        variants={containerVariants}
      >
        <div className="max-w-full mx-auto p-4 md:p-6">
          <motion.div
            className="text-center"
            variants={titleVariants}
          >
            <h1 className="text-2xl font-bold text-neutral-600 dark:text-neutral-400">
              栏目参数错误
            </h1>
          </motion.div>
        </div>
      </motion.div>
    )
  }

  if (!columnData) {
    return (
      <motion.div
        className="min-h-screen bg-gradient-to-br from-zinc-100 to-zinc-200 dark:from-dark-900 dark:to-dark-800"
        initial="hidden"
        animate="visible"
        variants={containerVariants}
      >
        <div className="max-w-full mx-auto p-4 md:p-6">
          <motion.div
            className="text-center"
            variants={titleVariants}
          >
            <h1 className="text-2xl font-bold text-neutral-600 dark:text-neutral-400">
              栏目不存在
            </h1>
            <p className="text-neutral-500 dark:text-neutral-500 mt-2">
              请检查URL是否正确
            </p>
          </motion.div>
        </div>
      </motion.div>
    )
  }

  const title = columnData.name
  const subtitle = getColumnSubtitle(columnId)

  return (
    <motion.div
      className="min-h-screen bg-gradient-to-br from-zinc-100 to-zinc-200 dark:from-dark-900 dark:to-dark-800"
      initial="hidden"
      animate="visible"
      variants={containerVariants}
    >
      <div className="max-w-full mx-auto p-4 md:p-6">
        {/* 页面标题 */}
        <motion.div
          className="mb-8 text-center"
          variants={titleVariants}
        >
          <h1 className="text-3xl md:text-4xl font-bold mb-2 bg-gradient-to-r from-red-500 to-orange-500 bg-clip-text text-transparent">
            {title}
          </h1>
          <motion.p
            className="text-neutral-600 dark:text-neutral-400"
            variants={titleVariants}
          >
            {subtitle}
          </motion.p>
        </motion.div>

        {/* 可拖拽的新闻源网格 */}
        {columnData.sources.length > 0 ? (
          <motion.div
            variants={containerVariants}
          >
            <DraggableNewsGrid items={columnSources} onReorder={reorder} />
          </motion.div>
        ) : (
          <motion.div
            className="text-center py-16"
            variants={titleVariants}
          >
            <div className="text-neutral-400 text-lg">
              {columnId === 'focus' ? '还没有关注任何新闻源' : '该栏目暂无新闻源'}
            </div>
            <p className="text-neutral-400 text-sm mt-2">
              {columnId === 'focus' ? '点击新闻卡片的星标图标来关注' : '敬请期待更多内容'}
            </p>
          </motion.div>
        )}
      </div>
    </motion.div>
  )
}

function getColumnSubtitle(columnId: string): string {
  switch (columnId) {
    case 'focus':
      return '您关注的新闻源，打造个性化阅读体验'
    case 'hottest':
      return '全网热点新闻聚合，掌握热门资讯'
    case 'realtime':
      return '实时更新新闻动态，第一时间获取资讯'
    case 'china':
      return '国内新闻资讯，了解身边大小事'
    case 'world':
      return '国际新闻动态，放眼全球热点'
    case 'tech':
      return '科技前沿资讯，把握技术发展趋势'
    case 'finance':
      return '财经新闻解读，掌握投资理财资讯'
    default:
      return '精彩内容，不容错过'
  }
}