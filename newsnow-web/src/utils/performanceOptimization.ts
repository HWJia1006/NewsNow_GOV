/**
 * 性能优化工具
 * 提供各种性能优化功能和工具函数
 */

// 防抖函数
export function debounce<T extends (...args: any[]) => any>(
  func: T,
  wait: number,
  immediate = false
): (...args: Parameters<T>) => void {
  let timeout: NodeJS.Timeout | null = null

  return function executedFunction(...args: Parameters<T>) {
    const later = () => {
      timeout = null
      if (!immediate) func(...args)
    }

    const callNow = immediate && !timeout

    if (timeout) clearTimeout(timeout)
    timeout = setTimeout(later, wait)

    if (callNow) func(...args)
  }
}

// 节流函数
export function throttle<T extends (...args: any[]) => any>(
  func: T,
  limit: number
): (...args: Parameters<T>) => void {
  let inThrottle: boolean

  return function executedFunction(...args: Parameters<T>) {
    if (!inThrottle) {
      func.apply(this, args)
      inThrottle = true
      setTimeout(() => (inThrottle = false), limit)
    }
  }
}

// 记忆化装饰器
export function memoize<T extends (...args: any[]) => any>(
  func: T,
  resolver?: (...args: Parameters<T>) => string
): T {
  const cache = new Map<string, ReturnType<T>>()

  return function executedFunction(...args: Parameters<T>): ReturnType<T> {
    const key = resolver ? resolver(...args) : JSON.stringify(args)

    if (cache.has(key)) {
      return cache.get(key)!
    }

    const result = func(...args)
    cache.set(key, result)

    // 限制缓存大小
    if (cache.size > 100) {
      const firstKey = cache.keys().next().value
      cache.delete(firstKey)
    }

    return result
  } as T
}

// 异步记忆化
export function memoizeAsync<T extends (...args: any[]) => Promise<any>>(
  func: T,
  resolver?: (...args: Parameters<T>) => string
): T {
  const cache = new Map<string, ReturnType<T>>()
  const pending = new Map<string, Promise<ReturnType<T>>>()

  return async function executedFunction(
    ...args: Parameters<T>
  ): Promise<ReturnType<T>> {
    const key = resolver ? resolver(...args) : JSON.stringify(args)

    if (cache.has(key)) {
      return cache.get(key)!
    }

    if (pending.has(key)) {
      return pending.get(key)!
    }

    const promise = func(...args).then((result) => {
      cache.set(key, result)
      pending.delete(key)
      return result
    })

    pending.set(key, promise)

    // 限制缓存大小
    if (cache.size > 100) {
      const firstKey = cache.keys().next().value
      cache.delete(firstKey)
    }

    return promise
  } as T
}

// 批处理函数
export function createBatchProcessor<T>(
  processor: (items: T[]) => Promise<void>,
  options: {
    batchSize?: number
    delay?: number
    maxWait?: number
  } = {}
) {
  const {
    batchSize = 10,
    delay = 100,
    maxWait = 1000
  } = options

  let queue: T[] = []
  let timeout: NodeJS.Timeout | null = null
  let maxTimeout: NodeJS.Timeout | null = null

  const process = async () => {
    if (queue.length === 0) return

    const itemsToProcess = queue.splice(0, batchSize)

    try {
      await processor(itemsToProcess)
    } catch (error) {
      console.error('Batch processing error:', error)
      // 将失败的 items 重新放回队列
      queue.unshift(...itemsToProcess)
    }

    if (timeout) {
      clearTimeout(timeout)
      timeout = null
    }

    if (maxTimeout) {
      clearTimeout(maxTimeout)
      maxTimeout = null
    }

    if (queue.length > 0) {
      scheduleProcess()
    }
  }

  const scheduleProcess = () => {
    if (timeout || maxTimeout) return

    timeout = setTimeout(process, delay)
    maxTimeout = setTimeout(process, maxWait)
  }

  return {
    add: (item: T) => {
      queue.push(item)

      if (queue.length >= batchSize) {
        process()
      } else {
        scheduleProcess()
      }
    },
    addBatch: (items: T[]) => {
      queue.push(...items)

      if (queue.length >= batchSize) {
        process()
      } else {
        scheduleProcess()
      }
    },
    flush: () => {
      if (timeout) {
        clearTimeout(timeout)
        timeout = null
      }
      if (maxTimeout) {
        clearTimeout(maxTimeout)
        maxTimeout = null
      }
      return process()
    },
    size: () => queue.length,
    clear: () => {
      queue = []
      if (timeout) {
        clearTimeout(timeout)
        timeout = null
      }
      if (maxTimeout) {
        clearTimeout(maxTimeout)
        maxTimeout = null
      }
    }
  }
}

// 请求优化器
export class RequestOptimizer {
  private cache = new Map<string, { data: any; timestamp: number }>()
  private pending = new Map<string, Promise<any>>()

  constructor(
    private options: {
      cacheTimeout?: number
      maxCacheSize?: number
      enableDeduplication?: boolean
    } = {}
  ) {
    this.options = {
      cacheTimeout: 5 * 60 * 1000, // 5分钟
      maxCacheSize: 100,
      enableDeduplication: true,
      ...options
    }
  }

  async request<T>(
    key: string,
    requestFn: () => Promise<T>,
    options: {
      cacheTimeout?: number
      bypassCache?: boolean
    } = {}
  ): Promise<T> {
    const { cacheTimeout = this.options.cacheTimeout, bypassCache = false } = options

    // 检查缓存
    if (!bypassCache) {
      const cached = this.cache.get(key)
      if (cached && Date.now() - cached.timestamp < cacheTimeout) {
        return cached.data
      }
    }

    // 检查是否有相同的请求正在进行
    if (this.options.enableDeduplication && this.pending.has(key)) {
      return this.pending.get(key)
    }

    // 发起新请求
    const promise = requestFn()
      .then((data) => {
        // 缓存结果
        this.cache.set(key, { data, timestamp: Date.now() })
        this.pending.delete(key)

        // 限制缓存大小
        if (this.cache.size > this.options.maxCacheSize!) {
          const firstKey = this.cache.keys().next().value
          this.cache.delete(firstKey)
        }

        return data
      })
      .catch((error) => {
        this.pending.delete(key)
        throw error
      })

    if (this.options.enableDeduplication) {
      this.pending.set(key, promise)
    }

    return promise
  }

  clearCache() {
    this.cache.clear()
  }

  clearCachePattern(pattern: RegExp) {
    for (const key of this.cache.keys()) {
      if (pattern.test(key)) {
        this.cache.delete(key)
      }
    }
  }

  getCacheSize() {
    return this.cache.size
  }

  getPendingCount() {
    return this.pending.size
  }
}

// 图片优化器
export class ImageOptimizer {
  private loadedImages = new Set<string>()
  private loadingImages = new Map<string, Promise<HTMLImageElement>>()

  constructor(
    private options: {
      enableLazyLoading?: boolean
      placeholderColor?: string
      quality?: number
    } = {}
  ) {
    this.options = {
      enableLazyLoading: true,
      placeholderColor: '#f0f0f0',
      quality: 0.8,
      ...options
    }
  }

  async loadImage(src: string): Promise<HTMLImageElement> {
    if (this.loadedImages.has(src)) {
      const img = new Image()
      img.src = src
      return img
    }

    if (this.loadingImages.has(src)) {
      return this.loadingImages.get(src)!
    }

    const promise = new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image()

      img.onload = () => {
        this.loadedImages.add(src)
        this.loadingImages.delete(src)
        resolve(img)
      }

      img.onerror = () => {
        this.loadingImages.delete(src)
        reject(new Error(`Failed to load image: ${src}`))
      }

      img.src = src
    })

    this.loadingImages.set(src, promise)
    return promise
  }

  generateResponsiveSrcSet(baseUrl: string, sizes: number[]): string {
    return sizes
      .map(size => `${baseUrl}?w=${size}&q=${this.options.quality} ${size}w`)
      .join(', ')
  }

  generateSrcSet(baseUrls: { [key: string]: string }): string {
    return Object.entries(baseUrls)
      .map(([descriptor, url]) => `${url} ${descriptor}`)
      .join(', ')
  }

  preloadImages(srcs: string[]): Promise<HTMLImageElement[]> {
    return Promise.all(srcs.map(src => this.loadImage(src)))
  }

  clearCache() {
    this.loadedImages.clear()
    this.loadingImages.clear()
  }

  getCacheStats() {
    return {
      loaded: this.loadedImages.size,
      loading: this.loadingImages.size
    }
  }
}

// 资源预加载器
export class ResourcePreloader {
  private preloadedResources = new Set<string>()

  async preloadImage(src: string): Promise<void> {
    if (this.preloadedResources.has(src)) return

    return new Promise((resolve, reject) => {
      const link = document.createElement('link')
      link.rel = 'preload'
      link.as = 'image'
      link.href = src

      link.onload = () => {
        this.preloadedResources.add(src)
        resolve()
      }

      link.onerror = reject
      document.head.appendChild(link)
    })
  }

  async preloadScript(src: string): Promise<void> {
    if (this.preloadedResources.has(src)) return

    return new Promise((resolve, reject) => {
      const link = document.createElement('link')
      link.rel = 'preload'
      link.as = 'script'
      link.href = src

      link.onload = () => {
        this.preloadedResources.add(src)
        resolve()
      }

      link.onerror = reject
      document.head.appendChild(link)
    })
  }

  async preloadStyle(href: string): Promise<void> {
    if (this.preloadedResources.has(href)) return

    return new Promise((resolve, reject) => {
      const link = document.createElement('link')
      link.rel = 'preload'
      link.as = 'style'
      link.href = href

      link.onload = () => {
        this.preloadedResources.add(href)
        resolve()
      }

      link.onerror = reject
      document.head.appendChild(link)
    })
  }

  async preloadFont(href: string): Promise<void> {
    if (this.preloadedResources.has(href)) return

    return new Promise((resolve, reject) => {
      const link = document.createElement('link')
      link.rel = 'preload'
      link.as = 'font'
      link.type = 'font/woff2'
      link.crossOrigin = 'anonymous'
      link.href = href

      link.onload = () => {
        this.preloadedResources.add(href)
        resolve()
      }

      link.onerror = reject
      document.head.appendChild(link)
    })
  }

  async preloadResources(resources: {
    images?: string[]
    scripts?: string[]
    styles?: string[]
    fonts?: string[]
  }): Promise<void> {
    const promises: Promise<void>[] = []

    if (resources.images) {
      promises.push(...resources.images.map(src => this.preloadImage(src)))
    }

    if (resources.scripts) {
      promises.push(...resources.scripts.map(src => this.preloadScript(src)))
    }

    if (resources.styles) {
      promises.push(...resources.styles.map(href => this.preloadStyle(href)))
    }

    if (resources.fonts) {
      promises.push(...resources.fonts.map(href => this.preloadFont(href)))
    }

    await Promise.all(promises)
  }

  clearCache() {
    this.preloadedResources.clear()
  }
}

// DOM 操作优化器
export class DOMOptimizer {
  private static instance: DOMOptimizer
  private renderQueue: Array<() => void> = []
  private isProcessing = false

  static getInstance(): DOMOptimizer {
    if (!DOMOptimizer.instance) {
      DOMOptimizer.instance = new DOMOptimizer()
    }
    return DOMOptimizer.instance
  }

  // 批量 DOM 更新
  batchUpdate(updateFn: () => void) {
    this.renderQueue.push(updateFn)
    this.scheduleRender()
  }

  private scheduleRender() {
    if (this.isProcessing) return

    this.isProcessing = true
    requestAnimationFrame(() => {
      this.processRenderQueue()
    })
  }

  private processRenderQueue() {
    const updates = this.renderQueue.splice(0)

    updates.forEach(update => {
      try {
        update()
      } catch (error) {
        console.error('DOM update error:', error)
      }
    })

    this.isProcessing = false

    if (this.renderQueue.length > 0) {
      this.scheduleRender()
    }
  }

  // 虚拟滚动
  createVirtualScroll<T>(
    items: T[],
    renderItem: (item: T, index: number) => HTMLElement,
    options: {
      itemHeight: number
      containerHeight: number
      overscan?: number
    }
  ) {
    const { itemHeight, containerHeight, overscan = 5 } = options
    let scrollTop = 0

    const visibleStart = Math.floor(scrollTop / itemHeight)
    const visibleEnd = Math.min(
      visibleStart + Math.ceil(containerHeight / itemHeight),
      items.length - 1
    )

    const startIndex = Math.max(0, visibleStart - overscan)
    const endIndex = Math.min(items.length - 1, visibleEnd + overscan)

    const visibleItems = items.slice(startIndex, endIndex + 1)
    const offsetY = startIndex * itemHeight

    return {
      visibleItems,
      offsetY,
      startIndex,
      endIndex,
      updateScrollTop: (newScrollTop: number) => {
        scrollTop = newScrollTop
      }
    }
  }

  // 事件委托
  createEventDelegate(container: HTMLElement) {
    const listeners = new Map<string, Set<(event: Event, target: HTMLElement) => void>>()

    container.addEventListener('click', (event) => {
      const target = event.target as HTMLElement
      const selector = Array.from(listeners.keys()).find(sel =>
        target.matches(sel) || target.closest(sel)
      )

      if (selector) {
        const handlers = listeners.get(selector)
        handlers?.forEach(handler => handler(event, target))
      }
    })

    return {
      on: (selector: string, handler: (event: Event, target: HTMLElement) => void) => {
        if (!listeners.has(selector)) {
          listeners.set(selector, new Set())
        }
        listeners.get(selector)!.add(handler)
      },
      off: (selector: string, handler: (event: Event, target: HTMLElement) => void) => {
        const handlers = listeners.get(selector)
        if (handlers) {
          handlers.delete(handler)
          if (handlers.size === 0) {
            listeners.delete(selector)
          }
        }
      }
    }
  }
}

// 性能分析器
export class PerformanceAnalyzer {
  private marks = new Map<string, number>()
  private measures = new Map<string, number[]>()

  mark(name: string) {
    this.marks.set(name, performance.now())
  }

  measure(name: string, startMark?: string) {
    const endTime = performance.now()
    const startTime = startMark ? this.marks.get(startMark) : this.marks.get(name)

    if (startTime !== undefined) {
      const duration = endTime - startTime

      if (!this.measures.has(name)) {
        this.measures.set(name, [])
      }

      this.measures.get(name)!.push(duration)
      return duration
    }

    return 0
  }

  getStats(name: string) {
    const measures = this.measures.get(name) || []

    if (measures.length === 0) {
      return null
    }

    const sorted = [...measures].sort((a, b) => a - b)

    return {
      count: measures.length,
      min: sorted[0],
      max: sorted[sorted.length - 1],
      average: measures.reduce((a, b) => a + b, 0) / measures.length,
      median: sorted[Math.floor(sorted.length / 2)],
      p95: sorted[Math.floor(sorted.length * 0.95)],
      p99: sorted[Math.floor(sorted.length * 0.99)]
    }
  }

  getAllStats() {
    const stats: Record<string, ReturnType<typeof this.getStats>> = {}

    for (const name of this.measures.keys()) {
      stats[name] = this.getStats(name)
    }

    return stats
  }

  clear(name?: string) {
    if (name) {
      this.measures.delete(name)
      this.marks.delete(name)
    } else {
      this.measures.clear()
      this.marks.clear()
    }
  }

  // 生成性能报告
  generateReport() {
    const stats = this.getAllStats()
    const report: {
      timestamp: number
      metrics: Record<string, any>
      summary: {
        totalMeasures: number
        slowestOperation: { name: string; duration: number } | null
        fastestOperation: { name: string; duration: number } | null
        averagePerformance: number
      }
    } = {
      timestamp: Date.now(),
      metrics: stats,
      summary: {
        totalMeasures: Object.values(stats).reduce((sum, stat) => sum + (stat?.count || 0), 0),
        slowestOperation: null,
        fastestOperation: null,
        averagePerformance: 0
      }
    }

    let slowest = { name: '', duration: 0 }
    let fastest = { name: '', duration: Infinity }
    let totalDuration = 0
    let totalCount = 0

    for (const [name, stat] of Object.entries(stats)) {
      if (stat) {
        if (stat.max > slowest.duration) {
          slowest = { name, duration: stat.max }
        }
        if (stat.min < fastest.duration) {
          fastest = { name, duration: stat.min }
        }

        totalDuration += stat.average * stat.count
        totalCount += stat.count
      }
    }

    report.summary.slowestOperation = slowest.duration > 0 ? slowest : null
    report.summary.fastestOperation = fastest.duration < Infinity ? fastest : null
    report.summary.averagePerformance = totalCount > 0 ? totalDuration / totalCount : 0

    return report
  }
}

// 创建全局实例
export const requestOptimizer = new RequestOptimizer()
export const imageOptimizer = new ImageOptimizer()
export const resourcePreloader = new ResourcePreloader()
export const domOptimizer = DOMOptimizer.getInstance()
export const performanceAnalyzer = new PerformanceAnalyzer()

// 导出工具函数
export {
  debounce,
  throttle,
  memoize,
  memoizeAsync,
  createBatchProcessor
}