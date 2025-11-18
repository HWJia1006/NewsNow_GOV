import { useState, useEffect, useRef } from 'react'

/**
 * 拖拽排序管理Hook
 * 管理新闻源的拖拽排序和本地存储
 */
export function useDraggableOrder(columnId: string, defaultItems: string[]) {
  const storageKey = `newsnow-order-${columnId}`
  const defaultItemsRef = useRef<string[]>(defaultItems)

  const [items, setItems] = useState<string[]>(() => {
    // 从localStorage读取保存的排序
    try {
      const saved = localStorage.getItem(storageKey)
      if (saved) {
        const savedItems = JSON.parse(saved)
        // 验证保存的项目是否都在默认项目中
        const validItems = savedItems.filter((item: string) =>
          defaultItems.includes(item)
        )
        // 添加新的默认项目（如果有）
        const newItems = defaultItems.filter(item => !validItems.includes(item))
        return [...validItems, ...newItems]
      }
    } catch (error) {
      console.warn(`Failed to load order for ${columnId}:`, error)
    }
    return defaultItems
  })

  const [isDirty, setIsDirty] = useState(false)

  // 当defaultItems变化时，更新items
  useEffect(() => {
    // 检查defaultItems是否真的发生了变化（避免数组引用变化导致的无限循环）
    const prevDefaultItems = defaultItemsRef.current
    const isChanged = prevDefaultItems.length !== defaultItems.length ||
      prevDefaultItems.some((item, index) => item !== defaultItems[index])

    if (isChanged) {
      setItems(prevItems => {
        // 保留当前顺序，添加新项目
        const currentItems = new Set(prevItems)
        const newItems = defaultItems.filter(item => !currentItems.has(item))
        const result = [...prevItems, ...newItems]
        defaultItemsRef.current = defaultItems
        return result
      })
    }
  }, [defaultItems])

  // 保存排序到localStorage
  const saveOrder = (newItems: string[]) => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(newItems))
      setItems(newItems)
      setIsDirty(false)
    } catch (error) {
      console.warn(`Failed to save order for ${columnId}:`, error)
    }
  }

  // 重新排序
  const reorder = (newItems: string[]) => {
    setItems(newItems)
    setIsDirty(true)
  }

  // 重置为默认顺序
  const resetOrder = () => {
    setItems(defaultItems)
    setIsDirty(true)
    try {
      localStorage.removeItem(storageKey)
    } catch (error) {
      console.warn(`Failed to reset order for ${columnId}:`, error)
    }
  }

  // 自动保存（防抖）
  useEffect(() => {
    if (isDirty) {
      const timer = setTimeout(() => {
        saveOrder(items)
      }, 1000) // 1秒后保存

      return () => clearTimeout(timer)
    }
  }, [items, isDirty])

  return {
    items,
    reorder,
    resetOrder,
    saveOrder,
    isDirty,
  }
}

/**
 * 清除所有栏目的排序缓存
 */
export function clearAllOrderCache() {
  try {
    const keys = Object.keys(localStorage)
    keys.forEach(key => {
      if (key.startsWith('newsnow-order-')) {
        localStorage.removeItem(key)
      }
    })
  } catch (error) {
    console.warn('Failed to clear order cache:', error)
  }
}

/**
 * 获取所有栏目的排序缓存信息
 */
export function getOrderCacheInfo() {
  try {
    const keys = Object.keys(localStorage).filter(key =>
      key.startsWith('newsnow-order-')
    )
    return keys.map(key => ({
      columnId: key.replace('newsnow-order-', ''),
      size: localStorage.getItem(key)?.length || 0,
    }))
  } catch (error) {
    console.warn('Failed to get order cache info:', error)
    return []
  }
}