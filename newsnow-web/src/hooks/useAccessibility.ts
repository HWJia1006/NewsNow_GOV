import { useState, useCallback, useEffect, useRef } from 'react'

/**
 * 无障碍配置
 */
export interface AccessibilityConfig {
  /** 是否启用屏幕阅读器支持 */
  enableScreenReader?: boolean
  /** 是否启用键盘导航 */
  enableKeyboardNavigation?: boolean
  /** 是否启用高对比度模式 */
  enableHighContrast?: boolean
  /** 是否启用大字体模式 */
  enableLargeText?: boolean
  /** 是否启用减少动画 */
  enableReducedMotion?: boolean
  /** 是否启用焦点指示器 */
  enableFocusIndicator?: boolean
  /** 是否启用语音控制 */
  enableVoiceControl?: boolean
  /** 颜色盲模式 */
  colorBlindMode?: 'none' | 'protanopia' | 'deuteranopia' | 'tritanopia'
  /** 焦点导航策略 */
  focusStrategy?: 'trap' | 'wrap' | 'linear'
  /** 语音提示语言 */
  speechLanguage?: string
  /** 自动朗读内容 */
  autoReadContent?: boolean
}

/**
 * ARIA 标签配置
 */
export interface AriaLabels {
  /** 主要导航区域 */
  mainNavigation?: string
  /** 内容区域 */
  mainContent?: string
  /** 搜索区域 */
  searchArea?: string
  /** 过滤区域 */
  filterArea?: string
  /** 状态区域 */
  statusArea?: string
  /** 菜单按钮 */
  menuButton?: string
  /** 关闭按钮 */
  closeButton?: string
  /** 搜索输入框 */
  searchInput?: string
  /** 新闻卡片 */
  newsCard?: string
  /** 加载状态 */
  loading?: string
  /** 错误信息 */
  error?: string
  /** 成功信息 */
  success?: string
}

/**
 * 键盘快捷键配置
 */
export interface KeyboardShortcuts {
  /** 跳转到主内容 */
  jumpToMain?: string
  /** 跳转到导航 */
  jumpToNavigation?: string
  /** 跳转到搜索 */
  jumpToSearch?: string
  /** 打开/关闭菜单 */
  toggleMenu?: string
  /** 增大字体 */
  increaseFontSize?: string
  /** 减小字体 */
  decreaseFontSize?: string
  /** 切换高对比度 */
  toggleHighContrast?: string
  /** 切换减少动画 */
  toggleReducedMotion?: string
  /** 播放/暂停语音 */
  toggleSpeech?: string
}

/**
 * 焦点管理器
 */
export interface FocusManager {
  /** 获取当前焦点元素 */
  getCurrentFocus: () => HTMLElement | null
  /** 设置焦点到元素 */
  setFocus: (element: HTMLElement) => void
  /** 移动焦点到下一个元素 */
  focusNext: () => void
  /** 移动焦点到上一个元素 */
  focusPrevious: () => void
  /** 捕获焦点 */
  trapFocus: (container: HTMLElement) => () => void
  /** 释放焦点 */
  releaseFocus: () => void
}

/**
 * 语音合成器
 */
export interface SpeechSynthesizer {
  /** 朗读文本 */
  speak: (text: string, options?: SpeechOptions) => void
  /** 停止朗读 */
  stop: () => void
  /** 暂停朗读 */
  pause: () => void
  /** 恢复朗读 */
  resume: () => void
  /** 是否正在朗读 */
  isSpeaking: boolean
  /** 是否已暂停 */
  isPaused: boolean
}

/**
 * 语音选项
 */
export interface SpeechOptions {
  /** 语速 (0.1-10) */
  rate?: number
  /** 音高 (0-2) */
  pitch?: number
  /** 音量 (0-1) */
  volume?: number
  /** 语言 */
  lang?: string
  /** 语音 */
  voice?: string
}

/**
 * 无障碍Hook
 * 提供全面的无障碍功能支持
 */
export function useAccessibility(config: AccessibilityConfig = {}) {
  const {
    enableScreenReader = true,
    enableKeyboardNavigation = true,
    enableHighContrast = false,
    enableLargeText = false,
    enableReducedMotion = false,
    enableFocusIndicator = true,
    enableVoiceControl = false,
    colorBlindMode = 'none',
    focusStrategy = 'linear',
    speechLanguage = 'zh-CN',
    autoReadContent = false
  } = config

  // 状态管理
  const [isEnabled, setIsEnabled] = useState(true)
  const [screenReaderEnabled, setScreenReaderEnabled] = useState(enableScreenReader)
  const [highContrastEnabled, setHighContrastEnabled] = useState(enableHighContrast)
  const [largeTextEnabled, setLargeTextEnabled] = useState(enableLargeText)
  const [reducedMotionEnabled, setReducedMotionEnabled] = useState(enableReducedMotion)
  const [focusIndicatorEnabled, setFocusIndicatorEnabled] = useState(enableFocusIndicator)
  const [voiceControlEnabled, setVoiceControlEnabled] = useState(enableVoiceControl)
  const [currentColorBlindMode, setCurrentColorBlindMode] = useState(colorBlindMode)

  // 引用管理
  const focusableElementsRef = useRef<HTMLElement[]>([])
  const currentFocusIndexRef = useRef(-1)
  const focusTrapRef = useRef<HTMLElement | null>(null)
  const speechSynthesisRef = useRef<SpeechSynthesis | null>(null)

  // ARIA 标签
  const ariaLabels: AriaLabels = {
    mainNavigation: '主导航菜单',
    mainContent: '主要内容区域',
    searchArea: '搜索区域',
    filterArea: '筛选区域',
    statusArea: '状态信息',
    menuButton: '打开菜单',
    closeButton: '关闭',
    searchInput: '搜索新闻',
    newsCard: '新闻卡片',
    loading: '正在加载',
    error: '发生错误',
    success: '操作成功'
  }

  // 键盘快捷键
  const keyboardShortcuts: KeyboardShortcuts = {
    jumpToMain: 'Alt+M',
    jumpToNavigation: 'Alt+N',
    jumpToSearch: 'Alt+S',
    toggleMenu: 'Alt+T',
    increaseFontSize: 'Alt+Plus',
    decreaseFontSize: 'Alt+Minus',
    toggleHighContrast: 'Alt+C',
    toggleReducedMotion: 'Alt+R',
    toggleSpeech: 'Alt+V'
  }

  // 初始化语音合成
  useEffect(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      speechSynthesisRef.current = window.speechSynthesis
    }
  }, [])

  // 检测系统偏好
  useEffect(() => {
    if (typeof window !== 'undefined' && 'matchMedia' in window) {
      // 检测减少动画偏好
      const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
      setReducedMotionEnabled(prefersReducedMotion.matches)

      // 检测高对比度偏好
      const prefersHighContrast = window.matchMedia('(prefers-contrast: high)')
      setHighContrastEnabled(prefersHighContrast.matches)

      // 监听偏好变化
      const handleReducedMotionChange = (e: MediaQueryListEvent) => {
        setReducedMotionEnabled(e.matches)
      }
      const handleHighContrastChange = (e: MediaQueryListEvent) => {
        setHighContrastEnabled(e.matches)
      }

      prefersReducedMotion.addEventListener('change', handleReducedMotionChange)
      prefersHighContrast.addEventListener('change', handleHighContrastChange)

      return () => {
        prefersReducedMotion.removeEventListener('change', handleReducedMotionChange)
        prefersHighContrast.removeEventListener('change', handleHighContrastChange)
      }
    }
  }, [])

  // 应用无障碍样式
  useEffect(() => {
    if (!isEnabled) return

    const root = document.documentElement

    // 应用高对比度
    if (highContrastEnabled) {
      root.classList.add('high-contrast')
    } else {
      root.classList.remove('high-contrast')
    }

    // 应用大字体
    if (largeTextEnabled) {
      root.classList.add('large-text')
    } else {
      root.classList.remove('large-text')
    }

    // 应用减少动画
    if (reducedMotionEnabled) {
      root.classList.add('reduced-motion')
    } else {
      root.classList.remove('reduced-motion')
    }

    // 应用颜色盲模式
    root.classList.remove('colorblind-protanopia', 'colorblind-deuteranopia', 'colorblind-tritanopia')
    if (currentColorBlindMode !== 'none') {
      root.classList.add(`colorblind-${currentColorBlindMode}`)
    }

    // 应用焦点指示器
    if (focusIndicatorEnabled) {
      root.classList.add('focus-indicator')
    } else {
      root.classList.remove('focus-indicator')
    }
  }, [isEnabled, highContrastEnabled, largeTextEnabled, reducedMotionEnabled, currentColorBlindMode, focusIndicatorEnabled])

  // 语音合成器
  const speechSynthesizer: SpeechSynthesizer = {
    speak: (text: string, options: SpeechOptions = {}) => {
      if (!screenReaderEnabled || !speechSynthesisRef.current) return

      const utterance = new SpeechSynthesisUtterance(text)
      utterance.rate = options.rate || 1
      utterance.pitch = options.pitch || 1
      utterance.volume = options.volume || 1
      utterance.lang = options.lang || speechLanguage

      if (options.voice) {
        const voices = speechSynthesisRef.current.getVoices()
        const voice = voices.find(v => v.name === options.voice)
        if (voice) {
          utterance.voice = voice
        }
      }

      speechSynthesisRef.current.speak(utterance)
    },

    stop: () => {
      if (speechSynthesisRef.current) {
        speechSynthesisRef.current.cancel()
      }
    },

    pause: () => {
      if (speechSynthesisRef.current) {
        speechSynthesisRef.current.pause()
      }
    },

    resume: () => {
      if (speechSynthesisRef.current) {
        speechSynthesisRef.current.resume()
      }
    },

    get isSpeaking() {
      return speechSynthesisRef.current?.speaking || false
    },

    get isPaused() {
      return speechSynthesisRef.current?.paused || false
    }
  }

  // 焦点管理器
  const focusManager: FocusManager = {
    getCurrentFocus: () => document.activeElement as HTMLElement,

    setFocus: (element: HTMLElement) => {
      element.focus()
      currentFocusIndexRef.current = focusableElementsRef.current.indexOf(element)
    },

    focusNext: () => {
      const elements = focusableElementsRef.current
      if (elements.length === 0) return

      let nextIndex = currentFocusIndexRef.current + 1
      if (nextIndex >= elements.length) {
        if (focusStrategy === 'wrap') {
          nextIndex = 0
        } else {
          return
        }
      }

      focusManager.setFocus(elements[nextIndex])
    },

    focusPrevious: () => {
      const elements = focusableElementsRef.current
      if (elements.length === 0) return

      let prevIndex = currentFocusIndexRef.current - 1
      if (prevIndex < 0) {
        if (focusStrategy === 'wrap') {
          prevIndex = elements.length - 1
        } else {
          return
        }
      }

      focusManager.setFocus(elements[prevIndex])
    },

    trapFocus: (container: HTMLElement) => {
      focusTrapRef.current = container

      const handleKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'Tab') {
          const focusableElements = container.querySelectorAll(
            'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
          ) as NodeListOf<HTMLElement>

          focusableElementsRef.current = Array.from(focusableElements)

          if (focusableElements.length === 0) return

          if (event.shiftKey) {
            // Shift + Tab - 向前移动焦点
            event.preventDefault()
            focusManager.focusPrevious()
          } else {
            // Tab - 向后移动焦点
            event.preventDefault()
            focusManager.focusNext()
          }
        }
      }

      container.addEventListener('keydown', handleKeyDown)

      return () => {
        container.removeEventListener('keydown', handleKeyDown)
        focusTrapRef.current = null
      }
    },

    releaseFocus: () => {
      focusTrapRef.current = null
    }
  }

  // 扫描可聚焦元素
  const scanFocusableElements = useCallback((container?: HTMLElement) => {
    const root = container || document.body
    const selector = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    const elements = root.querySelectorAll(selector) as NodeListOf<HTMLElement>
    focusableElementsRef.current = Array.from(elements)
    return focusableElementsRef.current
  }, [])

  // 获取ARIA标签
  const getAriaLabel = useCallback((key: keyof AriaLabels): string => {
    return ariaLabels[key] || ''
  }, [])

  // 设置ARIA标签
  const setAriaLabel = useCallback((element: HTMLElement, key: keyof AriaLabels, customLabel?: string) => {
    const label = customLabel || getAriaLabel(key)
    if (label) {
      element.setAttribute('aria-label', label)
    }
  }, [getAriaLabel])

  // 处理键盘快捷键
  const handleKeyboardShortcut = useCallback((event: KeyboardEvent) => {
    if (!enableKeyboardNavigation) return

    const { altKey, ctrlKey, shiftKey, key } = event
    const modifiers = {
      alt: altKey,
      ctrl: ctrlKey,
      shift: shiftKey
    }

    // 构建快捷键字符串
    const shortcutParts: string[] = []
    if (modifiers.alt) shortcutParts.push('Alt')
    if (modifiers.ctrl) shortcutParts.push('Ctrl')
    if (modifiers.shift) shortcutParts.push('Shift')
    if (key) shortcutParts.push(key)

    const shortcut = shortcutParts.join('+')

    // 处理快捷键
    switch (shortcut) {
      case keyboardShortcuts.jumpToMain:
        event.preventDefault()
        const mainElement = document.querySelector('main') as HTMLElement
        if (mainElement) {
          focusManager.setFocus(mainElement)
          speechSynthesizer.speak('已跳转到主要内容')
        }
        break

      case keyboardShortcuts.jumpToNavigation:
        event.preventDefault()
        const navElement = document.querySelector('nav') as HTMLElement
        if (navElement) {
          focusManager.setFocus(navElement)
          speechSynthesizer.speak('已跳转到导航菜单')
        }
        break

      case keyboardShortcuts.jumpToSearch:
        event.preventDefault()
        const searchElement = document.querySelector('input[type="search"], [role="search"] input') as HTMLElement
        if (searchElement) {
          focusManager.setFocus(searchElement)
          speechSynthesizer.speak('已跳转到搜索框')
        }
        break

      case keyboardShortcuts.toggleHighContrast:
        event.preventDefault()
        setHighContrastEnabled(prev => !prev)
        speechSynthesizer.speak(highContrastEnabled ? '已关闭高对比度' : '已开启高对比度')
        break

      case keyboardShortcuts.toggleReducedMotion:
        event.preventDefault()
        setReducedMotionEnabled(prev => !prev)
        speechSynthesizer.speak(reducedMotionEnabled ? '已关闭减少动画' : '已开启减少动画')
        break

      case keyboardShortcuts.increaseFontSize:
        event.preventDefault()
        setLargeTextEnabled(true)
        speechSynthesizer.speak('已增大字体')
        break

      case keyboardShortcuts.decreaseFontSize:
        event.preventDefault()
        setLargeTextEnabled(false)
        speechSynthesizer.speak('已恢复默认字体')
        break

      case keyboardShortcuts.toggleSpeech:
        event.preventDefault()
        if (speechSynthesizer.isSpeaking) {
          speechSynthesizer.stop()
          speechSynthesizer.speak('已停止语音朗读')
        } else {
          screenReaderEnabled && speechSynthesizer.speak('语音朗读已开启')
        }
        break
    }
  }, [
    enableKeyboardNavigation,
    keyboardShortcuts,
    focusManager,
    speechSynthesizer,
    highContrastEnabled,
    reducedMotionEnabled,
    screenReaderEnabled
  ])

  // 绑定键盘事件
  useEffect(() => {
    if (!enableKeyboardNavigation) return

    document.addEventListener('keydown', handleKeyboardShortcut)
    return () => {
      document.removeEventListener('keydown', handleKeyboardShortcut)
    }
  }, [enableKeyboardNavigation, handleKeyboardShortcut])

  // 自动朗读内容
  const announceContent = useCallback((message: string, priority: 'polite' | 'assertive' = 'polite') => {
    if (!screenReaderEnabled) return

    const announcement = document.createElement('div')
    announcement.setAttribute('aria-live', priority)
    announcement.setAttribute('aria-atomic', 'true')
    announcement.style.position = 'absolute'
    announcement.style.left = '-10000px'
    announcement.style.width = '1px'
    announcement.style.height = '1px'
    announcement.style.overflow = 'hidden'

    document.body.appendChild(announcement)
    announcement.textContent = message

    setTimeout(() => {
      document.body.removeChild(announcement)
    }, 1000)
  }, [screenReaderEnabled])

  // 更新无障碍设置
  const updateSettings = useCallback((newSettings: Partial<AccessibilityConfig>) => {
    if (newSettings.enableScreenReader !== undefined) {
      setScreenReaderEnabled(newSettings.enableScreenReader)
    }
    if (newSettings.enableHighContrast !== undefined) {
      setHighContrastEnabled(newSettings.enableHighContrast)
    }
    if (newSettings.enableLargeText !== undefined) {
      setLargeTextEnabled(newSettings.enableLargeText)
    }
    if (newSettings.enableReducedMotion !== undefined) {
      setReducedMotionEnabled(newSettings.enableReducedMotion)
    }
    if (newSettings.enableFocusIndicator !== undefined) {
      setFocusIndicatorEnabled(newSettings.enableFocusIndicator)
    }
    if (newSettings.colorBlindMode !== undefined) {
      setCurrentColorBlindMode(newSettings.colorBlindMode)
    }
  }, [])

  // 获取当前无障碍状态
  const getAccessibilityState = useCallback(() => ({
    isEnabled,
    screenReaderEnabled,
    highContrastEnabled,
    largeTextEnabled,
    reducedMotionEnabled,
    focusIndicatorEnabled,
    voiceControlEnabled,
    colorBlindMode: currentColorBlindMode
  }), [
    isEnabled,
    screenReaderEnabled,
    highContrastEnabled,
    largeTextEnabled,
    reducedMotionEnabled,
    focusIndicatorEnabled,
    voiceControlEnabled,
    currentColorBlindMode
  ])

  return {
    // 状态
    isEnabled,
    screenReaderEnabled,
    highContrastEnabled,
    largeTextEnabled,
    reducedMotionEnabled,
    focusIndicatorEnabled,
    voiceControlEnabled,
    colorBlindMode: currentColorBlindMode,

    // 控制方法
    setIsEnabled,
    setScreenReaderEnabled,
    setHighContrastEnabled,
    setLargeTextEnabled,
    setReducedMotionEnabled,
    setFocusIndicatorEnabled,
    setVoiceControlEnabled,
    setColorBlindMode: setCurrentColorBlindMode,

    // 工具方法
    updateSettings,
    getAccessibilityState,
    scanFocusableElements,

    // ARIA 支持
    getAriaLabel,
    setAriaLabel,
    announceContent,

    // 焦点管理
    focusManager,

    // 语音合成
    speechSynthesizer,

    // 配置
    config: {
      enableScreenReader,
      enableKeyboardNavigation,
      enableHighContrast,
      enableLargeText,
      enableReducedMotion,
      enableFocusIndicator,
      enableVoiceControl,
      focusStrategy,
      speechLanguage,
      autoReadContent
    },

    // 快捷键和标签
    keyboardShortcuts,
    ariaLabels
  }
}

/**
 * 简化版无障碍Hook
 */
export function useSimpleAccessibility() {
  return useAccessibility({
    enableScreenReader: true,
    enableKeyboardNavigation: true,
    enableHighContrast: false,
    enableLargeText: false,
    enableReducedMotion: true,
    enableFocusIndicator: true,
    enableVoiceControl: false,
    autoReadContent: false
  })
}