import { motion } from 'framer-motion'
import { useState, useRef, useEffect, useCallback } from 'react'
import { ScrollHint, ScrollIndicators } from './ScrollHint'
import { containerVariants, cardVariants } from '../utils/animations'

interface HorizontalScrollCardsProps {
  children: React.ReactNode[]
  className?: string
  cardWidth?: number
  gap?: number
  showNavButtons?: boolean
  showIndicators?: boolean
  autoScroll?: boolean
  autoScrollInterval?: number
}

export function HorizontalScrollCards({
  children,
  className = '',
  cardWidth = 320,
  gap = 16,
  showNavButtons = true,
  showIndicators = true,
  autoScroll = false,
  autoScrollInterval = 5000
}: HorizontalScrollCardsProps) {
  const [currentIndex, setCurrentIndex] = useState(0)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(false)
  const [isDragging, setIsDragging] = useState(false)
  const [startX, setStartX] = useState(0)
  const [scrollLeft, setScrollLeft] = useState(0)
  const [showScrollHint, setShowScrollHint] = useState(true)

  const containerRef = useRef<HTMLDivElement>(null)
  const autoScrollRef = useRef<NodeJS.Timeout>()

  const totalCards = children.length

  // 计算实际卡片宽度的函数
  const calculateCardWidth = useCallback(() => {
    const screenWidth = window.innerWidth

    if (screenWidth < 640) { // 移动端
      return screenWidth - 32 // 减去padding，让卡片占满屏幕宽度
    } else if (screenWidth < 768) { // 小屏幕平板
      return 300
    } else if (screenWidth < 1024) { // 平板
      return 280
    } else { // 桌面端
      return 320
    }
  }, [])

  const [actualCardWidth, setActualCardWidth] = useState(calculateCardWidth())

  // 隐藏滑动提示
  const handleScrollHintDismiss = () => {
    setShowScrollHint(false)
  }

  // 检查滚动状态
  const checkScrollState = useCallback(() => {
    const container = containerRef.current
    if (!container) return

    setCanScrollLeft(container.scrollLeft > 0)
    setCanScrollRight(container.scrollLeft < container.scrollWidth - container.clientWidth)
  }, [])

  // 滚动到指定卡片
  const scrollToCard = useCallback((index: number) => {
    const container = containerRef.current
    if (!container) return

    const targetIndex = Math.max(0, Math.min(index, totalCards - 1))
    const targetScrollLeft = targetIndex * (actualCardWidth + gap)

    container.scrollTo({
      left: targetScrollLeft,
      behavior: 'smooth'
    })

    setCurrentIndex(targetIndex)
  }, [actualCardWidth, gap, totalCards])

  // 滚动到下一个卡片
  const scrollNext = useCallback(() => {
    scrollToCard(currentIndex + 1)
  }, [currentIndex, scrollToCard])

  // 滚动到上一个卡片
  const scrollPrev = useCallback(() => {
    scrollToCard(currentIndex - 1)
  }, [currentIndex, scrollToCard])

  // 处理鼠标/触摸事件
  const handleMouseDown = (e: React.MouseEvent) => {
    setIsDragging(true)
    setStartX(e.pageX - (containerRef.current?.offsetLeft || 0))
    setScrollLeft(containerRef.current?.scrollLeft || 0)
  }

  const handleMouseUp = () => {
    setIsDragging(false)
    // 停止自动滚动
    if (autoScrollRef.current) {
      clearInterval(autoScrollRef.current)
    }
  }

  const handleMouseLeave = () => {
    setIsDragging(false)
  }

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging || !containerRef.current) return
    e.preventDefault()

    const x = e.pageX - (containerRef.current.offsetLeft || 0)
    const walk = (x - startX) * 2 // 滚动速度
    containerRef.current.scrollLeft = scrollLeft - walk
  }

  // 处理触摸事件
  const handleTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0]
    setStartX(touch.pageX - (containerRef.current?.offsetLeft || 0))
    setScrollLeft(containerRef.current?.scrollLeft || 0)
    setIsDragging(true)
  }

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isDragging || !containerRef.current) return
    e.preventDefault()

    const touch = e.touches[0]
    const x = touch.pageX - (containerRef.current.offsetLeft || 0)
    const walk = (x - startX) * 1.5 // 减少滚动速度，提供更好的控制
    containerRef.current.scrollLeft = scrollLeft - walk
  }

  // 监听滚动事件
  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const handleScroll = () => {
      checkScrollState()
      // 计算当前卡片索引
      const scrollLeft = container.scrollLeft
      const index = Math.round(scrollLeft / (actualCardWidth + gap))
      setCurrentIndex(index)
    }

    container.addEventListener('scroll', handleScroll)
    return () => container.removeEventListener('scroll', handleScroll)
  }, [actualCardWidth, gap, checkScrollState])

  // 自动滚动
  useEffect(() => {
    if (autoScroll && !isDragging) {
      autoScrollRef.current = setInterval(() => {
        if (canScrollRight) {
          scrollNext()
        } else {
          scrollToCard(0) // 回到第一个
        }
      }, autoScrollInterval)
    }

    return () => {
      if (autoScrollRef.current) {
        clearInterval(autoScrollRef.current)
      }
    }
  }, [autoScroll, isDragging, canScrollRight, scrollNext, scrollToCard, autoScrollInterval])

  // 初始化检查滚动状态
  useEffect(() => {
    checkScrollState()
  }, [checkScrollState])

  // 响应式卡片宽度调整
  useEffect(() => {
    const handleResize = () => {
      const newCardWidth = calculateCardWidth()
      setActualCardWidth(newCardWidth)
    }

    handleResize()
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [calculateCardWidth])

  return (
    <div className={`relative ${className}`}>
      {/* 导航按钮 */}
      {showNavButtons && (
        <>
          <button
            onClick={scrollPrev}
            disabled={!canScrollLeft}
            className={`absolute left-2 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-white/90 dark:bg-black/90 backdrop-blur-sm border border-neutral-200 dark:border-neutral-800 flex items-center justify-center transition-all duration-200 ${
              canScrollLeft
                ? 'opacity-100 hover:bg-white dark:hover:bg-black hover:scale-110'
                : 'opacity-50 cursor-not-allowed'
            }`}
          >
            <i className="i-ph:caret-left-duotone text-lg"></i>
          </button>
          <button
            onClick={scrollNext}
            disabled={!canScrollRight}
            className={`absolute right-2 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-white/90 dark:bg-black/90 backdrop-blur-sm border border-neutral-200 dark:border-neutral-800 flex items-center justify-center transition-all duration-200 ${
              canScrollRight
                ? 'opacity-100 hover:bg-white dark:hover:bg-black hover:scale-110'
                : 'opacity-50 cursor-not-allowed'
            }`}
          >
            <i className="i-ph:caret-right-duotone text-lg"></i>
          </button>
        </>
      )}

      {/* 水平滚动容器 */}
      <div
        ref={containerRef}
        className="horizontal-scroll-container scrollbar-hide"
        style={{
          // 添加触摸优化
          WebkitOverflowScrolling: 'touch',
          overscrollBehavior: 'x contain',
          scrollSnapType: 'x mandatory'
        }}
        onMouseDown={handleMouseDown}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseLeave}
        onMouseMove={handleMouseMove}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleMouseUp}
      >
        <motion.div
          className="flex gap-4 py-4"
          style={{
            paddingLeft: '16px',
            paddingRight: '16px'
          }}
          variants={containerVariants}
          initial="hidden"
          animate="visible"
        >
          {children.map((child, index) => (
            <motion.div
              key={index}
              variants={cardVariants}
              transition={{ delay: index * 0.1 }}
              className="horizontal-scroll-item flex-shrink-0"
              style={{
                width: `${actualCardWidth}px`,
                height: '500px',
                maxWidth: actualCardWidth
              }}
            >
              {child}
            </motion.div>
          ))}
        </motion.div>
      </div>

      {/* 滑动指示器 */}
      <ScrollIndicators
        canScrollLeft={canScrollLeft}
        canScrollRight={canScrollRight}
        className="absolute top-1/2 -translate-y-1/2 w-full pointer-events-none"
      />

      {/* 指示器 */}
      {showIndicators && totalCards > 1 && (
        <div className="flex justify-center gap-2 mt-4 pb-2">
          {Array.from({ length: totalCards }).map((_, index) => (
            <button
              key={index}
              onClick={() => scrollToCard(index)}
              className={`w-2 h-2 rounded-full transition-all duration-300 ${
                index === currentIndex
                  ? 'w-8 bg-primary'
                  : 'bg-neutral-300 dark:bg-neutral-600 hover:bg-neutral-400 dark:hover:bg-neutral-500'
              }`}
            />
          ))}
        </div>
      )}

      {/* 滑动提示 */}
      {showScrollHint && totalCards > 1 && (
        <ScrollHint
          visible={showScrollHint}
          direction="horizontal"
          onDismiss={handleScrollHintDismiss}
        />
      )}
    </div>
  )
}

// 自定义Hook：水平滚动逻辑
export function useHorizontalScroll() {
  const [isScrollable, setIsScrollable] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const checkScrollable = () => {
      setIsScrollable(container.scrollWidth > container.clientWidth)
    }

    checkScrollable()
    window.addEventListener('resize', checkScrollable)
    return () => window.removeEventListener('resize', checkScrollable)
  }, [])

  return { isScrollable, containerRef }
}