import { useParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ColumnNewsGrid } from '../components'
import { NewsGridErrorBoundary } from '../components/ErrorBoundary'
import { FocusNewsGrid } from '../components/FocusNewsGrid'
import { HottestNewsGrid } from '../components/HottestNewsGrid'
import { RealtimeNewsGrid } from '../components/RealtimeNewsGrid'
import { useColumnNews } from '../hooks/useColumnNews'
import { containerVariants, titleVariants } from '../utils/animations'

export function SpecialColumnPage() {
  const { columnId } = useParams<{ columnId: string }>()
  const { newsItems, loading, error, pagination, refresh, loadMore } = useColumnNews(columnId || '')

  // 使用稳定的layout ID确保页面切换时不重新创建
  const layoutId = `column-${columnId || 'unknown'}`

  // 获取栏目信息
  const getColumnInfo = (id: string) => {
    switch (id) {
      case 'focus':
        return {
          name: '关注',
          subtitle: '您关注的新闻源，打造个性化阅读体验'
        }
      case 'hottest':
        return {
          name: '最热',
          subtitle: '全网热点新闻聚合，实时追踪热门资讯'
        }
      case 'realtime':
        return {
          name: '实时',
          subtitle: '实时新闻动态，高频更新第一手资讯'
        }
      default:
        return {
          name: '栏目',
          subtitle: '精彩内容，不容错过'
        }
    }
  }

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

  const columnInfo = getColumnInfo(columnId)
  const hideHeader = columnId === 'focus' || columnId === 'hottest' || columnId === 'realtime'

  return (
    <motion.div
      className="min-h-screen bg-base sprinkle-primary"
      layoutId={layoutId}
      // 禁用页面级别的动画，只保留layout动画
      initial={false}
      animate={false}
    >
      <div className="max-w-full mx-auto p-4 md:p-6">
        {!hideHeader && (
          <motion.div
            className="mb-8 text-center"
            layoutId={`${layoutId}-title`}
            initial={false}
            animate={false}
          >
            <h1 className="text-3xl md:text-4xl font-brand font-bold mb-2 bg-gradient-to-r from-red-500 to-orange-500 bg-clip-text text-transparent">
              {columnInfo.name}
            </h1>
            <motion.p
              className="text-neutral-600 dark:text-neutral-400"
              layoutId={`${layoutId}-subtitle`}
              initial={false}
              animate={false}
            >
              {columnInfo.subtitle}
            </motion.p>
          </motion.div>
        )}

        {/* 栏目新闻网格 */}
        <motion.div
          layoutId={`${layoutId}-grid`}
          initial={false}
          animate={false}
        >
          {columnId === 'focus' ? (
            <NewsGridErrorBoundary>
              <FocusNewsGrid key={`${layoutId}-focus-grid`} />
            </NewsGridErrorBoundary>
          ) : columnId === 'hottest' ? (
            <NewsGridErrorBoundary>
              <HottestNewsGrid key={`${layoutId}-hottest-grid`} />
            </NewsGridErrorBoundary>
          ) : columnId === 'realtime' ? (
            <NewsGridErrorBoundary>
              <RealtimeNewsGrid key={`${layoutId}-realtime-grid`} />
            </NewsGridErrorBoundary>
          ) : (
            <NewsGridErrorBoundary>
              <ColumnNewsGrid
                key={`${layoutId}-grid`}
                newsItems={newsItems}
                loading={loading}
                error={error}
                pagination={pagination}
                onRefresh={refresh}
                onLoadMore={loadMore}
                title={columnInfo.name}
                useSourceCardLayout={true}
              />
            </NewsGridErrorBoundary>
          )}
        </motion.div>
      </div>
    </motion.div>
  )
}
