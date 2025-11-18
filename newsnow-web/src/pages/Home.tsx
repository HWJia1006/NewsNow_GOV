import { motion } from 'framer-motion'
import { useState, useEffect } from 'react'
import { HomeNewsGrid } from '../components/HomeNewsGrid'
import { NewsGridErrorBoundary } from '../components/ErrorBoundary'
import { useSearchNews } from '../hooks/useSearchNews'
import { containerVariants, titleVariants } from '../utils/animations'

// 自定义Hook：检测移动设备
const useIsMobile = () => {
  const [isMobile, setIsMobile] = useState(false)

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 768) // md breakpoint
    }

    checkMobile()
    window.addEventListener('resize', checkMobile)
    return () => window.removeEventListener('resize', checkMobile)
  }, [])

  return isMobile
}

export function Home() {
  const { newsItems } = useSearchNews()
  const isMobile = useIsMobile()

  const title = "今日热门新闻"
  const subtitle = "实时聚合全网热点，掌握最新资讯"

  return (
    <motion.div
      className="min-h-screen bg-base sprinkle-primary"
      layoutId="home-page"
      // 禁用页面级别的动画，只保留layout动画
      initial={false}
      animate={false}
    >
      <div className={`max-w-full mx-auto ${isMobile ? 'px-3 py-4' : 'p-4 md:p-6'}`}>

        {/* 主页热门新闻网格 */}
        <motion.div
          layoutId="home-grid"
          initial={false}
          animate={false}
        >
          <NewsGridErrorBoundary>
            <HomeNewsGrid key="home-grid" />
          </NewsGridErrorBoundary>
        </motion.div>

        {/* 移动端底部导航占位空间提示 */}
        {isMobile && (
          <div className="h-16 flex items-center justify-center text-xs text-neutral-400 dark:text-neutral-500 mt-8">
            <div className="text-center">
              <div className="i-ph:arrow-down text-lg mb-1"></div>
              <span>底部导航栏</span>
            </div>
          </div>
        )}
      </div>
    </motion.div>
  )
}
