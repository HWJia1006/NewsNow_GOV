import { useState, useEffect } from 'react'

export type Theme = 'light' | 'dark' | 'system'

const THEME_KEY = 'newsnow-theme'

/**
 * 主题切换Hook
 * 管理应用的主题设置和系统主题检测
 */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => {
    // 从localStorage读取保存的主题设置
    try {
      const saved = localStorage.getItem(THEME_KEY)
      if (saved && ['light', 'dark', 'system'].includes(saved)) {
        return saved as Theme
      }
    } catch (error) {
      console.warn('Failed to load theme preference:', error)
    }
    return 'system' // 默认跟随系统
  })

  const [systemTheme, setSystemTheme] = useState<'light' | 'dark'>('light')

  // 监听系统主题变化
  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')

    const handleChange = (e: MediaQueryListEvent) => {
      setSystemTheme(e.matches ? 'dark' : 'light')
    }

    // 初始检测
    setSystemTheme(mediaQuery.matches ? 'dark' : 'light')

    // 添加监听器
    mediaQuery.addEventListener('change', handleChange)

    return () => {
      mediaQuery.removeEventListener('change', handleChange)
    }
  }, [])

  // 获取当前实际应用的主题
  const resolvedTheme = theme === 'system' ? systemTheme : theme

  // 应用主题到DOM
  useEffect(() => {
    const root = document.documentElement

    // 移除所有主题类
    root.classList.remove('light', 'dark')

    // 添加当前主题类
    root.classList.add(resolvedTheme)

    // 设置data-theme属性，方便CSS选择器使用
    root.setAttribute('data-theme', resolvedTheme)

    // 设置颜色方案，影响浏览器UI元素
    root.style.colorScheme = resolvedTheme
  }, [resolvedTheme])

  // 切换主题
  const changeTheme = (newTheme: Theme) => {
    setTheme(newTheme)

    // 保存到localStorage
    try {
      localStorage.setItem(THEME_KEY, newTheme)
    } catch (error) {
      console.warn('Failed to save theme preference:', error)
    }
  }

  // 切换到下一个主题
  const toggleTheme = () => {
    const themes: Theme[] = ['light', 'dark', 'system']
    const currentIndex = themes.indexOf(theme)
    const nextIndex = (currentIndex + 1) % themes.length
    changeTheme(themes[nextIndex])
  }

  // 获取下一个主题的显示名称
  const getNextThemeName = (): string => {
    const themes: Theme[] = ['light', 'dark', 'system']
    const currentIndex = themes.indexOf(theme)
    const nextIndex = (currentIndex + 1) % themes.length
    const nextTheme = themes[nextIndex]

    switch (nextTheme) {
      case 'light': return '浅色模式'
      case 'dark': return '深色模式'
      case 'system': return '跟随系统'
      default: return '未知主题'
    }
  }

  // 获取当前主题的显示名称
  const getCurrentThemeName = (): string => {
    switch (theme) {
      case 'light': return '浅色模式'
      case 'dark': return '深色模式'
      case 'system': return `跟随系统 (${systemTheme === 'dark' ? '深色' : '浅色'})`
      default: return '未知主题'
    }
  }

  // 获取主题图标
  const getThemeIcon = (): string => {
    if (theme === 'system') {
      return systemTheme === 'dark' ? 'i-ph:moon-duotone' : 'i-ph:sun-duotone'
    }
    return theme === 'dark' ? 'i-ph:moon-duotone' : 'i-ph:sun-duotone'
  }

  return {
    theme,
    resolvedTheme,
    systemTheme,
    changeTheme,
    toggleTheme,
    getCurrentThemeName,
    getNextThemeName,
    getThemeIcon,
  }
}