import { useState, useCallback, useEffect, useRef } from 'react'

/**
 * 主题类型
 */
export type ThemeType = 'light' | 'dark' | 'auto' | 'custom'

/**
 * 颜色调色板
 */
export interface ColorPalette {
  /** 主色 */
  primary: string
  /** 主色变体 */
  primaryLight: string
  primaryDark: string
  /** 次色 */
  secondary: string
  /** 次色变体 */
  secondaryLight: string
  secondaryDark: string
  /** 背景色 */
  background: string
  /** 前景色 */
  foreground: string
  /** 卡片背景 */
  cardBackground: string
  /** 边框色 */
  border: string
  /** 文字颜色 */
  text: string
  /** 次要文字颜色 */
  textSecondary: string
  /** 链接颜色 */
  link: string
  /** 成功色 */
  success: string
  /** 警告色 */
  warning: string
  /** 错误色 */
  error: string
  /** 信息色 */
  info: string
}

/**
 * 主题配置
 */
export interface ThemeConfig {
  /** 主题类型 */
  type: ThemeType
  /** 颜色调色板 */
  colors: ColorPalette
  /** 字体配置 */
  typography: {
    fontFamily: string
    fontSize: {
      xs: string
      sm: string
      base: string
      lg: string
      xl: string
      '2xl': string
      '3xl': string
    }
    fontWeight: {
      light: number
      normal: number
      medium: number
      semibold: number
      bold: number
    }
    lineHeight: {
      tight: number
      normal: number
      relaxed: number
    }
  }
  /** 间距配置 */
  spacing: {
    xs: string
    sm: string
    md: string
    lg: string
    xl: string
    '2xl': string
    '3xl': string
  }
  /** 圆角配置 */
  borderRadius: {
    none: string
    sm: string
    md: string
    lg: string
    xl: string
    full: string
  }
  /** 阴影配置 */
  shadows: {
    sm: string
    md: string
    lg: string
    xl: string
  }
  /** 动画配置 */
  animations: {
    duration: {
      fast: string
      normal: string
      slow: string
    }
    easing: {
      ease: string
      easeIn: string
      easeOut: string
      easeInOut: string
    }
  }
  /** 自定义CSS变量 */
  cssVariables?: Record<string, string>
}

/**
 * 预设主题
 */
export const presetThemes: Record<string, ThemeConfig> = {
  light: {
    type: 'light',
    colors: {
      primary: '#3b82f6',
      primaryLight: '#60a5fa',
      primaryDark: '#2563eb',
      secondary: '#10b981',
      secondaryLight: '#34d399',
      secondaryDark: '#059669',
      background: '#ffffff',
      foreground: '#1f2937',
      cardBackground: '#f9fafb',
      border: '#e5e7eb',
      text: '#111827',
      textSecondary: '#6b7280',
      link: '#3b82f6',
      success: '#10b981',
      warning: '#f59e0b',
      error: '#ef4444',
      info: '#06b6d4'
    },
    typography: {
      fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      fontSize: {
        xs: '0.75rem',
        sm: '0.875rem',
        base: '1rem',
        lg: '1.125rem',
        xl: '1.25rem',
        '2xl': '1.5rem',
        '3xl': '1.875rem'
      },
      fontWeight: {
        light: 300,
        normal: 400,
        medium: 500,
        semibold: 600,
        bold: 700
      },
      lineHeight: {
        tight: 1.25,
        normal: 1.5,
        relaxed: 1.75
      }
    },
    spacing: {
      xs: '0.25rem',
      sm: '0.5rem',
      md: '1rem',
      lg: '1.5rem',
      xl: '2rem',
      '2xl': '3rem',
      '3xl': '4rem'
    },
    borderRadius: {
      none: '0',
      sm: '0.125rem',
      md: '0.375rem',
      lg: '0.5rem',
      xl: '0.75rem',
      full: '9999px'
    },
    shadows: {
      sm: '0 1px 2px 0 rgba(0, 0, 0, 0.05)',
      md: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)',
      lg: '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)',
      xl: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)'
    },
    animations: {
      duration: {
        fast: '150ms',
        normal: '300ms',
        slow: '500ms'
      },
      easing: {
        ease: 'cubic-bezier(0.4, 0, 0.2, 1)',
        easeIn: 'cubic-bezier(0.4, 0, 1, 1)',
        easeOut: 'cubic-bezier(0, 0, 0.2, 1)',
        easeInOut: 'cubic-bezier(0.4, 0, 0.2, 1)'
      }
    }
  },
  dark: {
    type: 'dark',
    colors: {
      primary: '#60a5fa',
      primaryLight: '#93c5fd',
      primaryDark: '#3b82f6',
      secondary: '#34d399',
      secondaryLight: '#6ee7b7',
      secondaryDark: '#10b981',
      background: '#111827',
      foreground: '#f9fafb',
      cardBackground: '#1f2937',
      border: '#374151',
      text: '#f9fafb',
      textSecondary: '#9ca3af',
      link: '#60a5fa',
      success: '#34d399',
      warning: '#fbbf24',
      error: '#f87171',
      info: '#22d3ee'
    },
    typography: {
      fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      fontSize: {
        xs: '0.75rem',
        sm: '0.875rem',
        base: '1rem',
        lg: '1.125rem',
        xl: '1.25rem',
        '2xl': '1.5rem',
        '3xl': '1.875rem'
      },
      fontWeight: {
        light: 300,
        normal: 400,
        medium: 500,
        semibold: 600,
        bold: 700
      },
      lineHeight: {
        tight: 1.25,
        normal: 1.5,
        relaxed: 1.75
      }
    },
    spacing: {
      xs: '0.25rem',
      sm: '0.5rem',
      md: '1rem',
      lg: '1.5rem',
      xl: '2rem',
      '2xl': '3rem',
      '3xl': '4rem'
    },
    borderRadius: {
      none: '0',
      sm: '0.125rem',
      md: '0.375rem',
      lg: '0.5rem',
      xl: '0.75rem',
      full: '9999px'
    },
    shadows: {
      sm: '0 1px 2px 0 rgba(0, 0, 0, 0.2)',
      md: '0 4px 6px -1px rgba(0, 0, 0, 0.3), 0 2px 4px -1px rgba(0, 0, 0, 0.2)',
      lg: '0 10px 15px -3px rgba(0, 0, 0, 0.3), 0 4px 6px -2px rgba(0, 0, 0, 0.2)',
      xl: '0 20px 25px -5px rgba(0, 0, 0, 0.3), 0 10px 10px -5px rgba(0, 0, 0, 0.2)'
    },
    animations: {
      duration: {
        fast: '150ms',
        normal: '300ms',
        slow: '500ms'
      },
      easing: {
        ease: 'cubic-bezier(0.4, 0, 0.2, 1)',
        easeIn: 'cubic-bezier(0.4, 0, 1, 1)',
        easeOut: 'cubic-bezier(0, 0, 0.2, 1)',
        easeInOut: 'cubic-bezier(0.4, 0, 0.2, 1)'
      }
    }
  }
}

/**
 * 主题系统Hook
 * 提供完整的主题管理和自定义功能
 */
export function useThemeSystem(initialTheme?: ThemeConfig) {
  // 状态管理
  const [currentTheme, setCurrentTheme] = useState<ThemeConfig>(
    initialTheme || presetThemes.light
  )
  const [themeType, setThemeType] = useState<ThemeType>(initialTheme?.type || 'light')
  const [customThemes, setCustomThemes] = useState<Record<string, ThemeConfig>>({})
  const [isTransitioning, setIsTransitioning] = useState(false)

  // 引用管理
  const rootRef = useRef<HTMLElement | null>(null)
  const transitionTimerRef = useRef<NodeJS.Timeout>()

  // 获取系统主题偏好
  const getSystemTheme = useCallback((): 'light' | 'dark' => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
    }
    return 'light'
  }, [])

  // 应用主题到DOM
  const applyTheme = useCallback((theme: ThemeConfig, animate: boolean = true) => {
    if (!rootRef.current) {
      rootRef.current = document.documentElement
    }

    const root = rootRef.current

    if (animate) {
      setIsTransitioning(true)
      root.style.transition = 'all 300ms ease-in-out'
    }

    // 应用CSS变量
    const { colors, typography, spacing, borderRadius, shadows, animations } = theme

    // 颜色变量
    root.style.setProperty('--color-primary', colors.primary)
    root.style.setProperty('--color-primary-light', colors.primaryLight)
    root.style.setProperty('--color-primary-dark', colors.primaryDark)
    root.style.setProperty('--color-secondary', colors.secondary)
    root.style.setProperty('--color-secondary-light', colors.secondaryLight)
    root.style.setProperty('--color-secondary-dark', colors.secondaryDark)
    root.style.setProperty('--color-background', colors.background)
    root.style.setProperty('--color-foreground', colors.foreground)
    root.style.setProperty('--color-card-background', colors.cardBackground)
    root.style.setProperty('--color-border', colors.border)
    root.style.setProperty('--color-text', colors.text)
    root.style.setProperty('--color-text-secondary', colors.textSecondary)
    root.style.setProperty('--color-link', colors.link)
    root.style.setProperty('--color-success', colors.success)
    root.style.setProperty('--color-warning', colors.warning)
    root.style.setProperty('--color-error', colors.error)
    root.style.setProperty('--color-info', colors.info)

    // 字体变量
    root.style.setProperty('--font-family', typography.fontFamily)
    root.style.setProperty('--font-size-xs', typography.fontSize.xs)
    root.style.setProperty('--font-size-sm', typography.fontSize.sm)
    root.style.setProperty('--font-size-base', typography.fontSize.base)
    root.style.setProperty('--font-size-lg', typography.fontSize.lg)
    root.style.setProperty('--font-size-xl', typography.fontSize.xl)
    root.style.setProperty('--font-size-2xl', typography.fontSize['2xl'])
    root.style.setProperty('--font-size-3xl', typography.fontSize['3xl'])
    root.style.setProperty('--font-weight-light', typography.fontWeight.light.toString())
    root.style.setProperty('--font-weight-normal', typography.fontWeight.normal.toString())
    root.style.setProperty('--font-weight-medium', typography.fontWeight.medium.toString())
    root.style.setProperty('--font-weight-semibold', typography.fontWeight.semibold.toString())
    root.style.setProperty('--font-weight-bold', typography.fontWeight.bold.toString())
    root.style.setProperty('--line-height-tight', typography.lineHeight.tight.toString())
    root.style.setProperty('--line-height-normal', typography.lineHeight.normal.toString())
    root.style.setProperty('--line-height-relaxed', typography.lineHeight.relaxed.toString())

    // 间距变量
    root.style.setProperty('--spacing-xs', spacing.xs)
    root.style.setProperty('--spacing-sm', spacing.sm)
    root.style.setProperty('--spacing-md', spacing.md)
    root.style.setProperty('--spacing-lg', spacing.lg)
    root.style.setProperty('--spacing-xl', spacing.xl)
    root.style.setProperty('--spacing-2xl', spacing['2xl'])
    root.style.setProperty('--spacing-3xl', spacing['3xl'])

    // 圆角变量
    root.style.setProperty('--border-radius-none', borderRadius.none)
    root.style.setProperty('--border-radius-sm', borderRadius.sm)
    root.style.setProperty('--border-radius-md', borderRadius.md)
    root.style.setProperty('--border-radius-lg', borderRadius.lg)
    root.style.setProperty('--border-radius-xl', borderRadius.xl)
    root.style.setProperty('--border-radius-full', borderRadius.full)

    // 阴影变量
    root.style.setProperty('--shadow-sm', shadows.sm)
    root.style.setProperty('--shadow-md', shadows.md)
    root.style.setProperty('--shadow-lg', shadows.lg)
    root.style.setProperty('--shadow-xl', shadows.xl)

    // 动画变量
    root.style.setProperty('--animation-duration-fast', animations.duration.fast)
    root.style.setProperty('--animation-duration-normal', animations.duration.normal)
    root.style.setProperty('--animation-duration-slow', animations.duration.slow)
    root.style.setProperty('--animation-ease', animations.easing.ease)
    root.style.setProperty('--animation-ease-in', animations.easing.easeIn)
    root.style.setProperty('--animation-ease-out', animations.easing.easeOut)
    root.style.setProperty('--animation-ease-in-out', animations.easing.easeInOut)

    // 应用自定义CSS变量
    if (theme.cssVariables) {
      Object.entries(theme.cssVariables).forEach(([key, value]) => {
        root.style.setProperty(key, value)
      })
    }

    // 设置data属性
    root.setAttribute('data-theme', theme.type)

    if (animate) {
      transitionTimerRef.current = setTimeout(() => {
        root.style.transition = ''
        setIsTransitioning(false)
      }, 300)
    }
  }, [])

  // 切换主题
  const switchTheme = useCallback((newTheme: ThemeType | ThemeConfig) => {
    setIsTransitioning(true)

    let themeToApply: ThemeConfig

    if (typeof newTheme === 'string') {
      setThemeType(newTheme)

      if (newTheme === 'auto') {
        const systemTheme = getSystemTheme()
        themeToApply = presetThemes[systemTheme]
        setThemeType(systemTheme)
      } else if (newTheme in presetThemes) {
        themeToApply = presetThemes[newTheme]
      } else if (newTheme in customThemes) {
        themeToApply = customThemes[newTheme]
      } else {
        themeToApply = presetThemes.light
      }
    } else {
      themeToApply = newTheme
      setThemeType(newTheme.type)
    }

    setCurrentTheme(themeToApply)
    applyTheme(themeToApply)

    // 持久化主题选择
    try {
      localStorage.setItem('selected-theme', themeToApply.type)
      localStorage.setItem('custom-theme-config', JSON.stringify(themeToApply))
    } catch (error) {
      console.warn('Failed to save theme preference:', error)
    }
  }, [getSystemTheme, presetThemes, customThemes, applyTheme])

  // 创建自定义主题
  const createCustomTheme = useCallback((
    name: string,
    baseTheme: 'light' | 'dark' = 'light',
    customColors: Partial<ColorPalette> = {},
    customConfig: Partial<Omit<ThemeConfig, 'type' | 'colors'>> = {}
  ): ThemeConfig => {
    const base = presetThemes[baseTheme]
    const customTheme: ThemeConfig = {
      ...base,
      type: 'custom',
      colors: {
        ...base.colors,
        ...customColors
      },
      ...customConfig
    }

    setCustomThemes(prev => ({
      ...prev,
      [name]: customTheme
    }))

    return customTheme
  }, [])

  // 删除自定义主题
  const deleteCustomTheme = useCallback((name: string) => {
    setCustomThemes(prev => {
      const { [name]: removed, ...rest } = prev
      return rest
    })

    // 如果当前使用的是被删除的主题，切换到默认主题
    if (currentTheme.type === 'custom' && name === 'custom') {
      switchTheme('light')
    }
  }, [currentTheme.type, switchTheme])

  // 生成主题CSS类
  const generateThemeCSS = useCallback((theme: ThemeConfig): string => {
    const { colors, typography, spacing, borderRadius, shadows } = theme

    return `
      :root {
        --color-primary: ${colors.primary};
        --color-primary-light: ${colors.primaryLight};
        --color-primary-dark: ${colors.primaryDark};
        --color-secondary: ${colors.secondary};
        --color-secondary-light: ${colors.secondaryLight};
        --color-secondary-dark: ${colors.secondaryDark};
        --color-background: ${colors.background};
        --color-foreground: ${colors.foreground};
        --color-card-background: ${colors.cardBackground};
        --color-border: ${colors.border};
        --color-text: ${colors.text};
        --color-text-secondary: ${colors.textSecondary};
        --color-link: ${colors.link};
        --color-success: ${colors.success};
        --color-warning: ${colors.warning};
        --color-error: ${colors.error};
        --color-info: ${colors.info};

        --font-family: ${typography.fontFamily};
        --font-size-xs: ${typography.fontSize.xs};
        --font-size-sm: ${typography.fontSize.sm};
        --font-size-base: ${typography.fontSize.base};
        --font-size-lg: ${typography.fontSize.lg};
        --font-size-xl: ${typography.fontSize.xl};
        --font-size-2xl: ${typography.fontSize['2xl']};
        --font-size-3xl: ${typography.fontSize['3xl']};

        --spacing-xs: ${spacing.xs};
        --spacing-sm: ${spacing.sm};
        --spacing-md: ${spacing.md};
        --spacing-lg: ${spacing.lg};
        --spacing-xl: ${spacing.xl};
        --spacing-2xl: ${spacing['2xl']};
        --spacing-3xl: ${spacing['3xl']};

        --border-radius-none: ${borderRadius.none};
        --border-radius-sm: ${borderRadius.sm};
        --border-radius-md: ${borderRadius.md};
        --border-radius-lg: ${borderRadius.lg};
        --border-radius-xl: ${borderRadius.xl};
        --border-radius-full: ${borderRadius.full};

        --shadow-sm: ${shadows.sm};
        --shadow-md: ${shadows.md};
        --shadow-lg: ${shadows.lg};
        --shadow-xl: ${shadows.xl};
      }
    `
  }, [])

  // 获取主题变量值
  const getThemeVariable = useCallback((variable: string): string => {
    if (rootRef.current) {
      return getComputedStyle(rootRef.current).getPropertyValue(variable)
    }
    return ''
  }, [])

  // 监听系统主题变化
  useEffect(() => {
    if (themeType === 'auto' && typeof window !== 'undefined' && window.matchMedia) {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
      const handleChange = (e: MediaQueryListEvent) => {
        const systemTheme = e.matches ? 'dark' : 'light'
        const themeToApply = presetThemes[systemTheme]
        setCurrentTheme(themeToApply)
        applyTheme(themeToApply)
      }

      mediaQuery.addEventListener('change', handleChange)
      return () => {
        mediaQuery.removeEventListener('change', handleChange)
      }
    }
  }, [themeType, presetThemes, applyTheme])

  // 初始化主题
  useEffect(() => {
    // 从localStorage加载保存的主题
    try {
      const savedThemeType = localStorage.getItem('selected-theme') as ThemeType
      const savedThemeConfig = localStorage.getItem('custom-theme-config')

      if (savedThemeConfig) {
        const config = JSON.parse(savedThemeConfig) as ThemeConfig
        setCurrentTheme(config)
        applyTheme(config, false)
      } else if (savedThemeType) {
        switchTheme(savedThemeType)
      } else {
        applyTheme(currentTheme, false)
      }
    } catch (error) {
      console.warn('Failed to load theme preference:', error)
      applyTheme(currentTheme, false)
    }
  }, []) // 只在组件挂载时执行一次

  // 清理定时器
  useEffect(() => {
    return () => {
      if (transitionTimerRef.current) {
        clearTimeout(transitionTimerRef.current)
      }
    }
  }, [])

  return {
    // 状态
    currentTheme,
    themeType,
    customThemes,
    isTransitioning,

    // 主题控制
    switchTheme,
    createCustomTheme,
    deleteCustomTheme,

    // 工具方法
    generateThemeCSS,
    getThemeVariable,

    // 预设主题
    presetThemes,

    // 配置
    getSystemTheme
  }
}

/**
 * 简化版主题系统Hook
 */
export function useSimpleTheme() {
  const { currentTheme, switchTheme } = useThemeSystem()

  return {
    theme: currentTheme,
    isDark: currentTheme.type === 'dark',
    isLight: currentTheme.type === 'light',
    toggleTheme: () => switchTheme(currentTheme.type === 'light' ? 'dark' : 'light'),
    setTheme: switchTheme
  }
}