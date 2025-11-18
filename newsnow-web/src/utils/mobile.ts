/**
 * 移动端专用工具函数和增强功能
 */

// 检测设备类型
export const getDeviceType = () => {
  const width = window.innerWidth
  if (width < 640) return 'mobile'
  if (width < 1024) return 'tablet'
  return 'desktop'
}

// 检测是否为触摸设备
export const isTouchDevice = () => {
  return 'ontouchstart' in window || navigator.maxTouchPoints > 0
}

// 检测是否为iOS设备
export const isIOS = () => {
  return /iPad|iPhone|iPod/.test(navigator.userAgent)
}

// 检测是否为Android设备
export const isAndroid = () => {
  return /Android/.test(navigator.userAgent)
}

// 触觉反馈（支持的设备）
export const triggerHaptic = (type: 'light' | 'medium' | 'heavy' = 'light') => {
  if (!window.navigator || !window.navigator.vibrate) return

  const patterns = {
    light: [10],
    medium: [20],
    heavy: [40]
  }

  try {
    window.navigator.vibrate(patterns[type])
  } catch (error) {
    console.log('Haptic feedback not supported')
  }
}

// 防抖函数
export const debounce = <T extends (...args: any[]) => any>(
  func: T,
  wait: number
): ((...args: Parameters<T>) => void) => {
  let timeout: NodeJS.Timeout
  return (...args: Parameters<T>) => {
    clearTimeout(timeout)
    timeout = setTimeout(() => func(...args), wait)
  }
}

// 节流函数
export const throttle = <T extends (...args: any[]) => any>(
  func: T,
  limit: number
): ((...args: Parameters<T>) => void) => {
  let inThrottle: boolean
  return (...args: Parameters<T>) => {
    if (!inThrottle) {
      func(...args)
      inThrottle = true
      setTimeout(() => (inThrottle = false), limit)
    }
  }
}

// 移动端友好的点击处理
export const handleMobileClick = (
  callback: () => void,
  hapticType: 'light' | 'medium' | 'heavy' = 'light'
) => {
  return (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault()

    // 触觉反馈
    triggerHaptic(hapticType)

    // 延迟执行回调以提供更好的触觉体验
    setTimeout(callback, 50)
  }
}

// 计算安全的触摸区域（最小44px）
export const getTouchTargetSize = (size: number) => {
  return Math.max(44, size)
}

// 移动端滚动优化
export const optimizeMobileScroll = (element: HTMLElement) => {
  element.style.webkitOverflowScrolling = 'touch'
  element.style.overflowY = 'auto'
  element.style.overscrollBehavior = 'contain'
}

// 检测设备方向
export const getOrientation = () => {
  return window.innerWidth > window.innerHeight ? 'landscape' : 'portrait'
}

// 监听设备方向变化
export const onOrientationChange = (callback: () => void) => {
  window.addEventListener('orientationchange', callback)
  window.addEventListener('resize', callback)

  return () => {
    window.removeEventListener('orientationchange', callback)
    window.removeEventListener('resize', callback)
  }
}

// 移动端性能优化：使用 requestAnimationFrame
export const rafThrottle = <T extends (...args: any[]) => any>(
  func: T
): ((...args: Parameters<T>) => void) => {
  let ticking = false
  return (...args: Parameters<T>) => {
    if (!ticking) {
      requestAnimationFrame(() => {
        func(...args)
        ticking = false
      })
      ticking = true
    }
  }
}

// 检测是否支持CSS自定义属性
export const supportsCSSCustomProperties = () => {
  return window.CSS && CSS.supports && CSS.supports('color', 'var(--test)')
}

// 移动端友好的延迟加载
export const createIntersectionObserver = (
  callback: (entries: IntersectionObserverEntry[]) => void,
  options: IntersectionObserverInit = {}
) => {
  const defaultOptions = {
    rootMargin: '50px',
    threshold: 0.1,
    ...options
  }

  if ('IntersectionObserver' in window) {
    return new IntersectionObserver(callback, defaultOptions)
  }

  return null
}

// 移动端友好的图片优化
export const optimizeImageForMobile = (
  src: string,
  maxWidth: number = window.innerWidth
) => {
  // 这里可以集成图片CDN服务进行动态压缩
  return src
}

// 获取设备像素比
export const getDevicePixelRatio = () => {
  return window.devicePixelRatio || 1
}

// 移动端键盘避让
export const handleKeyboardAvoidance = () => {
  if (!isIOS()) return

  const handleFocus = (e: FocusEvent) => {
    const target = e.target as HTMLElement
    if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') {
      document.body.style.height = `${window.innerHeight}px`
    }
  }

  const handleBlur = () => {
    setTimeout(() => {
      document.body.style.height = ''
    }, 100)
  }

  document.addEventListener('focus', handleFocus, true)
  document.addEventListener('blur', handleBlur, true)

  return () => {
    document.removeEventListener('focus', handleFocus, true)
    document.removeEventListener('blur', handleBlur, true)
  }
}