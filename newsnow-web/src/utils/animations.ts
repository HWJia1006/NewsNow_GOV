/**
 * 动画变体配置
 * 为Framer Motion提供统一的动画效果
 */

// 容器入场动画变体
export const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1, // 子元素交错延迟
      delayChildren: 0.2,   // 子元素延迟开始
    },
  },
}

// 新闻卡片入场动画变体
export const cardVariants = {
  hidden: {
    opacity: 0,
    y: 30, // 从下方30px开始
    scale: 0.95, // 略微缩小
  },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      type: 'spring',
      stiffness: 100,
      damping: 15,
      mass: 1,
    },
  },
}

// 页面标题入场动画变体
export const titleVariants = {
  hidden: {
    opacity: 0,
    y: -20, // 从上方20px开始
  },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      type: 'easeOut',
      duration: 0.6,
    },
  },
}

// 新闻列表项入场动画变体
export const newsItemVariants = {
  hidden: {
    opacity: 0,
    x: -20, // 从左侧20px开始
  },
  visible: {
    opacity: 1,
    x: 0,
    transition: {
      type: 'easeOut',
      duration: 0.3,
    },
  },
}

// 排名数字变化动画变体
export const rankVariants = {
  up: {
    scale: [1, 1.2, 1],
    color: ['#10b981', '#059669', '#10b981'], // 绿色闪烁
    transition: {
      duration: 0.6,
    },
  },
  down: {
    scale: [1, 1.2, 1],
    color: ['#ef4444', '#dc2626', '#ef4444'], // 红色闪烁
    transition: {
      duration: 0.6,
    },
  },
  same: {
    scale: [1, 1.1, 1],
    transition: {
      duration: 0.3,
    },
  },
}

// 加载动画变体
export const loadingVariants = {
  initial: {
    rotate: 0,
  },
  animate: {
    rotate: 360,
    transition: {
      duration: 1,
      repeat: Infinity,
      ease: 'linear',
    },
  },
}

// 淡入淡出动画变体
export const fadeInOutVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      duration: 0.3,
    }
  },
  exit: {
    opacity: 0,
    transition: {
      duration: 0.2,
    }
  },
}

// 弹跳动画变体
export const bounceVariants = {
  initial: { scale: 1 },
  hover: {
    scale: 1.05,
    transition: {
      type: 'spring',
      stiffness: 400,
      damping: 10,
    },
  },
  tap: {
    scale: 0.98,
    transition: {
      duration: 0.1,
    },
  },
}

// 工具函数：生成带随机延迟的动画变体
export const createStaggeredVariants = (baseDelay: number = 0.05) => ({
  hidden: { opacity: 0, y: 20 },
  visible: (index: number) => ({
    opacity: 1,
    y: 0,
    transition: {
      delay: baseDelay * index,
      type: 'spring',
      stiffness: 80,
    },
  }),
})