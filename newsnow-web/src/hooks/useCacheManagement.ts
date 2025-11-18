import { useCallback, useRef, useEffect } from 'react'

/**
 * 缓存项接口
 */
interface CacheItem<T = any> {
  data: T
  timestamp: number
  ttl?: number // 生存时间（毫秒）
  version?: string // 版本号
}

/**
 * 内存缓存Hook
 * 提供简单的内存缓存功能
 */
export function useMemoryCache<T = any>(defaultTTL: number = 5 * 60 * 1000) { // 默认5分钟
  const cacheRef = useRef<Map<string, CacheItem<T>>>(new Map())

  // 设置缓存项
  const setCache = useCallback((key: string, data: T, options?: {
    ttl?: number
    version?: string
  }) => {
    const item: CacheItem<T> = {
      data,
      timestamp: Date.now(),
      ttl: options?.ttl || defaultTTL,
      version: options?.version
    }
    cacheRef.current.set(key, item)
  }, [defaultTTL])

  // 获取缓存项
  const getCache = useCallback((key: string): T | null => {
    const item = cacheRef.current.get(key)
    if (!item) return null

    // 检查是否过期
    if (item.ttl && Date.now() - item.timestamp > item.ttl) {
      cacheRef.current.delete(key)
      return null
    }

    return item.data
  }, [])

  // 删除缓存项
  const deleteCache = useCallback((key: string) => {
    return cacheRef.current.delete(key)
  }, [])

  // 清空所有缓存
  const clearCache = useCallback(() => {
    cacheRef.current.clear()
  }, [])

  // 获取缓存信息
  const getCacheInfo = useCallback((key: string) => {
    const item = cacheRef.current.get(key)
    if (!item) return null

    return {
      exists: true,
      timestamp: item.timestamp,
      ttl: item.ttl,
      version: item.version,
      age: Date.now() - item.timestamp,
      expired: item.ttl ? Date.now() - item.timestamp > item.ttl : false
    }
  }, [])

  // 清理过期缓存
  const cleanupExpiredCache = useCallback(() => {
    const now = Date.now()
    for (const [key, item] of cacheRef.current.entries()) {
      if (item.ttl && now - item.timestamp > item.ttl) {
        cacheRef.current.delete(key)
      }
    }
  }, [])

  // 定期清理过期缓存
  useEffect(() => {
    const interval = setInterval(cleanupExpiredCache, 60000) // 每分钟清理一次
    return () => clearInterval(interval)
  }, [cleanupExpiredCache])

  return {
    set: setCache,
    get: getCache,
    delete: deleteCache,
    clear: clearCache,
    info: getCacheInfo,
    cleanup: cleanupExpiredCache,
    size: () => cacheRef.current.size,
  }
}

/**
 * localStorage缓存Hook
 * 提供持久化缓存功能
 */
export function useLocalStorageCache<T = any>(keyPrefix: string = 'app_cache_') {
  // 设置缓存项
  const setCache = useCallback((key: string, data: T, options?: {
    ttl?: number
    version?: string
  }) => {
    try {
      const item: CacheItem<T> = {
        data,
        timestamp: Date.now(),
        ttl: options?.ttl,
        version: options?.version
      }
      localStorage.setItem(keyPrefix + key, JSON.stringify(item))
    } catch (error) {
      console.warn('Failed to set localStorage cache:', error)
    }
  }, [keyPrefix])

  // 获取缓存项
  const getCache = useCallback((key: string): T | null => {
    try {
      const itemStr = localStorage.getItem(keyPrefix + key)
      if (!itemStr) return null

      const item: CacheItem<T> = JSON.parse(itemStr)

      // 检查是否过期
      if (item.ttl && Date.now() - item.timestamp > item.ttl) {
        localStorage.removeItem(keyPrefix + key)
        return null
      }

      return item.data
    } catch (error) {
      console.warn('Failed to get localStorage cache:', error)
      return null
    }
  }, [keyPrefix])

  // 删除缓存项
  const deleteCache = useCallback((key: string) => {
    try {
      localStorage.removeItem(keyPrefix + key)
      return true
    } catch (error) {
      console.warn('Failed to delete localStorage cache:', error)
      return false
    }
  }, [keyPrefix])

  // 清空所有应用缓存
  const clearCache = useCallback(() => {
    try {
      const keys = Object.keys(localStorage)
      keys.forEach(key => {
        if (key.startsWith(keyPrefix)) {
          localStorage.removeItem(key)
        }
      })
    } catch (error) {
      console.warn('Failed to clear localStorage cache:', error)
    }
  }, [keyPrefix])

  return {
    set: setCache,
    get: getCache,
    delete: deleteCache,
    clear: clearCache,
  }
}

/**
 * 缓存失效检测Hook
 * 检测缓存是否应该刷新
 */
export function useCacheInvalidation<T = any>(key: string, data: T, options?: {
  ttl?: number
  version?: string
  forceRefresh?: boolean
}) {
  const memoryCache = useMemoryCache<T>()
  const localStorageCache = useLocalStorageCache<T>()

  // 检查缓存是否有效
  const isCacheValid = useCallback((cacheData: T, cachedAt: number, ttl?: number) => {
    if (!cacheData) return false
    if (!ttl) return true
    return Date.now() - cachedAt <= ttl
  }, [])

  // 检查是否需要刷新
  const shouldRefresh = useCallback(() => {
    const {
      ttl = 5 * 60 * 1000, // 默认5分钟
      version,
      forceRefresh = false
    } = options || {}

    // 强制刷新
    if (forceRefresh) return true

    // 检查内存缓存
    const memoryData = memoryCache.get(key)
    if (memoryData && isCacheValid(memoryData, Date.now(), ttl)) {
      return false
    }

    // 检查localStorage缓存
    const localData = localStorageCache.get(key)
    if (localData && isCacheValid(localData, Date.now(), ttl)) {
      return false
    }

    return true
  }, [key, memoryCache, localStorageCache, isCacheValid, options])

  // 设置缓存
  const setCache = useCallback((cacheData: T) => {
    const { ttl, version } = options || {}
    memoryCache.set(key, cacheData, { ttl, version })
    localStorageCache.set(key, cacheData, { ttl, version })
  }, [key, memoryCache, localStorageCache, options])

  // 获取缓存
  const getCache = useCallback((): T | null => {
    // 优先从内存缓存获取
    const memoryData = memoryCache.get(key)
    if (memoryData) return memoryData

    // 从localStorage获取
    const localData = localStorageCache.get(key)
    if (localData) {
      // 同时更新内存缓存
      memoryCache.set(key, localData)
      return localData
    }

    return null
  }, [key, memoryCache, localStorageCache])

  // 刷新缓存
  const refreshCache = useCallback(() => {
    setCache(data)
  }, [data, setCache])

  return {
    shouldRefresh,
    setCache,
    getCache,
    refreshCache,
    isValid: !shouldRefresh(),
  }
}

/**
 * 智能缓存Hook
 * 自动选择最佳的缓存策略
 */
export function useSmartCache<T = any>(key: string) {
  const memoryCache = useMemoryCache<T>()
  const localStorageCache = useLocalStorageCache<T>()

  // 设置缓存
  const set = useCallback((data: T, options?: {
    type?: 'memory' | 'localStorage' | 'both'
    ttl?: number
    version?: string
  }) => {
    const { type = 'both', ttl, version } = options || {}

      if (type === 'memory' || type === 'both') {
        memoryCache.set(key, data, { ttl, version })
      }

      if (type === 'localStorage' || type === 'both') {
        localStorageCache.set(key, data, { ttl, version })
      }
    }, [key, memoryCache, localStorageCache])

  // 获取缓存
  const get = useCallback((): T | null => {
    // 优先从内存缓存获取
    const memoryData = memoryCache.get(key)
    if (memoryData) return memoryData

    // 从localStorage获取
    const localData = localStorageCache.get(key)
    if (localData) {
      // 同时更新内存缓存
      memoryCache.set(key, localData)
      return localData
    }

    return null
  }, [key, memoryCache, localStorageCache])

  // 删除缓存
  const remove = useCallback(() => {
    memoryCache.delete(key)
    localStorageCache.delete(key)
  }, [key, memoryCache, localStorageCache])

  return {
    set,
    get,
    remove,
    memory: memoryCache,
    localStorage: localStorageCache,
  }
}

/**
 * 通用缓存管理Hook
 * 基于智能缓存实现的通用缓存管理器
 */
export function useCacheManagement<T = any>(keyPrefix: string = 'cache_') {
  const smartCache = useSmartCache<T>(keyPrefix + 'main')

  return {
    set: smartCache.set,
    get: smartCache.get,
    delete: (key: string) => {
      // 为简单起见，这里删除主缓存键
      // 在实际使用中，可以扩展为支持多个键
      return smartCache.remove()
    },
    clear: () => {
      smartCache.remove()
    },
    info: (key: string) => {
      // 简化实现，返回基本信息
      const data = smartCache.get()
      return data ? {
        exists: true,
        timestamp: Date.now(),
        age: 0,
        expired: false
      } : null
    },
    cleanup: () => {
      // 清理操作，暂时为空
    },
    size: () => {
      return smartCache.get() ? 1 : 0
    },
    memory: smartCache.memory,
    localStorage: smartCache.localStorage
  }
}