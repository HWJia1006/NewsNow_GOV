import { motion, AnimatePresence } from 'framer-motion'
import { useState, useEffect } from 'react'

interface ScrollHintProps {
  visible?: boolean
  direction?: 'horizontal' | 'vertical'
  onDismiss?: () => void
  className?: string
}

export function ScrollHint({
  visible = true,
  direction = 'horizontal',
  onDismiss,
  className = ''
}: ScrollHintProps) {
  const [show, setShow] = useState(visible)

  useEffect(() => {
    if (visible) {
      const timer = setTimeout(() => {
        setShow(false)
        onDismiss?.()
      }, 5000) // 5秒后自动隐藏

      return () => clearTimeout(timer)
    }
  }, [visible, onDismiss])

  const handleDismiss = () => {
    setShow(false)
    onDismiss?.()
  }

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 0, scale: 0.8, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.8, y: 20 }}
          className={`
            fixed bottom-8 left-1/2 transform -translate-x-1/2
            bg-black/80 backdrop-blur-sm text-white px-4 py-2 rounded-full
            text-sm font-medium z-50 cursor-pointer
            ${className}
          `}
          onClick={handleDismiss}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
        >
          <div className="flex items-center gap-2">
            {direction === 'horizontal' ? (
              <>
                <i className="i-ph:swipe-duotone text-lg"></i>
                <span>左右滑动查看更多卡片</span>
                <motion.div
                  animate={{ x: [0, 8, 0] }}
                  transition={{ duration: 2, repeat: Infinity }}
                >
                  <i className="i-ph:caret-right-duotone"></i>
                </motion.div>
              </>
            ) : (
              <>
                <i className="i-ph:swipe-duotone text-lg"></i>
                <span>上下滑动查看更多内容</span>
                <motion.div
                  animate={{ y: [0, -8, 0] }}
                  transition={{ duration: 2, repeat: Infinity }}
                >
                  <i className="i-ph:caret-up-duotone"></i>
                </motion.div>
              </>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

// 小圆点滚动提示
export function ScrollDots({
  total,
  current,
  className = ''
}: {
  total: number
  current: number
  className?: string
}) {
  return (
    <div className={`flex justify-center gap-1 ${className}`}>
      {Array.from({ length: total }).map((_, index) => (
        <div
          key={index}
          className={`
            w-1.5 h-1.5 rounded-full transition-all duration-300
            ${index === current
              ? 'bg-primary w-6'
              : 'bg-neutral-300 dark:bg-neutral-600'
            }
          `}
        />
      ))}
    </div>
  )
}

// 滑动指示箭头
export function ScrollIndicators({
  canScrollLeft,
  canScrollRight,
  className = ''
}: {
  canScrollLeft: boolean
  canScrollRight: boolean
  className?: string
}) {
  return (
    <div className={`flex justify-between items-center pointer-events-none ${className}`}>
      <motion.div
        className={`w-8 h-8 rounded-full bg-white/90 dark:bg-black/90 backdrop-blur-sm border border-neutral-200 dark:border-neutral-800 flex items-center justify-center ${
          canScrollLeft ? 'opacity-100' : 'opacity-0'
        }`}
        animate={canScrollLeft ? { x: [0, -4, 0] } : {}}
        transition={{ duration: 2, repeat: canScrollLeft ? Infinity : 0 }}
      >
        <i className="i-ph:caret-left-duotone text-lg"></i>
      </motion.div>

      <motion.div
        className={`w-8 h-8 rounded-full bg-white/90 dark:bg-black/90 backdrop-blur-sm border border-neutral-200 dark:border-neutral-800 flex items-center justify-center ${
          canScrollRight ? 'opacity-100' : 'opacity-0'
        }`}
        animate={canScrollRight ? { x: [0, 4, 0] } : {}}
        transition={{ duration: 2, repeat: canScrollRight ? Infinity : 0 }}
      >
        <i className="i-ph:caret-right-duotone text-lg"></i>
      </motion.div>
    </div>
  )
}