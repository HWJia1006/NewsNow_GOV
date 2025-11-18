import { useState, useCallback, useRef, useEffect } from 'react'
import { useVisibility } from './useVisibility'
import { useFocusDetection } from './useFocusDetection'

/**
 * 用户交互事件类型
 */
export type InteractionEventType =
  | 'click'
  | 'double_click'
  | 'hover'
  | 'focus'
  | 'scroll'
  | 'swipe'
  | 'pinch'
  | 'drag'
  | 'keyboard'
  | 'touch'
  | 'view'

/**
 * 交互事件数据
 */
export interface InteractionEvent {
  /** 事件ID */
  id: string
  /** 事件类型 */
  type: InteractionEventType
  /** 目标元素 */
  target: string
  /** 时间戳 */
  timestamp: number
  /** 坐标信息 */
  coordinates?: {
    x: number
    y: number
    clientX: number
    clientY: number
  }
  /** 持续时间 */
  duration?: number
  /** 额外数据 */
  data?: Record<string, any>
  /** 会话ID */
  sessionId: string
}

/**
 * 用户行为模式
 */
export interface UserBehaviorPattern {
  /** 模式ID */
  id: string
  /** 模式名称 */
  name: string
  /** 模式类型 */
  type: 'navigation' | 'reading' | 'searching' | 'browsing' | 'interacting'
  /** 置信度 */
  confidence: number
  /** 开始时间 */
  startTime: number
  /** 结束时间 */
  endTime?: number
  /** 持续时间 */
  duration?: number
  /** 相关事件 */
  events: InteractionEvent[]
  /** 模式特征 */
  characteristics: Record<string, any>
}

/**
 * 用户偏好设置
 */
export interface UserPreferences {
  /** 主题偏好 */
  theme: 'light' | 'dark' | 'auto'
  /** 语言偏好 */
  language: string
  /** 动画偏好 */
  reduceMotion: boolean
  /** 字体大小 */
  fontSize: 'small' | 'medium' | 'large'
  /** 阅读速度 */
  readingSpeed: 'slow' | 'medium' | 'fast'
  /** 交互偏好 */
  interactionStyle: 'tap' | 'hover' | 'keyboard'
  /** 通知偏好 */
  notifications: boolean
  /** 自动播放偏好 */
  autoPlay: boolean
  /** 数据收集偏好 */
  analytics: boolean
}

/**
 * 用户会话信息
 */
export interface UserSession {
  /** 会话ID */
  id: string
  /** 开始时间 */
  startTime: number
  /** 结束时间 */
  endTime?: number
  /** 持续时间 */
  duration?: number
  /** 页面浏览次数 */
  pageViews: number
  /** 交互次数 */
  interactions: number
  /** 滚动距离 */
  scrollDistance: number
  /** 活跃时间 */
  activeTime: number
  /** 设备信息 */
  device: {
    type: 'mobile' | 'tablet' | 'desktop'
    os?: string
    browser?: string
    screenResolution?: string
  }
  /** 用户行为模式 */
  behaviorPatterns: UserBehaviorPattern[]
}

/**
 * 用户交互配置
 */
export interface UserInteractionConfig {
  /** 是否启用事件跟踪 */
  enableEventTracking?: boolean
  /** 是否启用行为模式识别 */
  enablePatternRecognition?: boolean
  /** 是否启用会话分析 */
  enableSessionAnalysis?: boolean
  /** 事件保留数量 */
  eventRetentionLimit?: number
  /** 模式识别的最小事件数 */
  patternMinEvents?: number
  /** 是否启用性能监控 */
  enablePerformanceMonitoring?: boolean
  /** 是否启用用户偏好学习 */
  enablePreferenceLearning?: boolean
  /** 数据持久化 */
  enablePersistence?: boolean
  /** 隐私模式 */
  privacyMode?: boolean
}

/**
 * 用户交互Hook
 * 跟踪和分析用户交互行为，提供个性化体验
 */
export function useUserInteraction(config: UserInteractionConfig = {}) {
  const {
    enableEventTracking = true,
    enablePatternRecognition = true,
    enableSessionAnalysis = true,
    eventRetentionLimit = 1000,
    patternMinEvents = 5,
    enablePerformanceMonitoring = true,
    enablePreferenceLearning = true,
    enablePersistence = true,
    privacyMode = false
  } = config

  // 页面可见性和焦点检测
  const visibility = useVisibility()
  const focus = useFocusDetection()

  // 状态管理
  const [events, setEvents] = useState<InteractionEvent[]>([])
  const [currentSession, setCurrentSession] = useState<UserSession | null>(null)
  const [behaviorPatterns, setBehaviorPatterns] = useState<UserBehaviorPattern[]>([])
  const [userPreferences, setUserPreferences] = useState<UserPreferences>({
    theme: 'auto',
    language: 'zh-CN',
    reduceMotion: false,
    fontSize: 'medium',
    readingSpeed: 'medium',
    interactionStyle: 'tap',
    notifications: true,
    autoPlay: false,
    analytics: !privacyMode
  })

  // 引用管理
  const sessionIdRef = useRef<string>(generateSessionId())
  const eventCounterRef = useRef(0)
  const lastActivityRef = useRef(Date.now())
  const scrollDistanceRef = useRef(0)
  const activeTimeRef = useRef(0)
  const activityTimerRef = useRef<NodeJS.Timeout>()

  // 性能监控
  const performanceMetricsRef = useRef({
    clickResponseTime: [] as number[],
    scrollSmoothness: [] as number[],
    interactionFrequency: [] as number[]
  })

  // 生成会话ID
  function generateSessionId(): string {
    return `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
  }

  // 生成事件ID
  function generateEventId(): string {
    return `event_${Date.now()}_${++eventCounterRef.current}`
  }

  // 获取设备信息
  const getDeviceInfo = useCallback(() => {
    const width = window.innerWidth
    let deviceType: 'mobile' | 'tablet' | 'desktop' = 'desktop'

    if (width <= 768) {
      deviceType = 'mobile'
    } else if (width <= 1024) {
      deviceType = 'tablet'
    }

    return {
      type: deviceType,
      os: navigator.platform,
      browser: navigator.userAgent.split(' ')[0],
      screenResolution: `${window.screen.width}x${window.screen.height}`
    }
  }, [])

  // 初始化会话
  useEffect(() => {
    if (enableSessionAnalysis) {
      const session: UserSession = {
        id: sessionIdRef.current,
        startTime: Date.now(),
        pageViews: 1,
        interactions: 0,
        scrollDistance: 0,
        activeTime: 0,
        device: getDeviceInfo(),
        behaviorPatterns: []
      }
      setCurrentSession(session)

      // 从localStorage加载用户偏好
      if (enablePersistence && !privacyMode) {
        try {
          const savedPreferences = localStorage.getItem('user_preferences')
          if (savedPreferences) {
            const parsed = JSON.parse(savedPreferences)
            setUserPreferences(prev => ({ ...prev, ...parsed }))
          }
        } catch (error) {
          console.warn('Failed to load user preferences:', error)
        }
      }
    }
  }, [enableSessionAnalysis, enablePersistence, privacyMode, getDeviceInfo])

  // 记录交互事件
  const recordEvent = useCallback((
    type: InteractionEventType,
    target: string,
    coordinates?: InteractionEvent['coordinates'],
    data?: Record<string, any>
  ) => {
    if (!enableEventTracking || privacyMode) return

    const event: InteractionEvent = {
      id: generateEventId(),
      type,
      target,
      timestamp: Date.now(),
      coordinates,
      data,
      sessionId: sessionIdRef.current
    }

    setEvents(prev => {
      const updated = [...prev, event]
      // 限制事件数量
      if (updated.length > eventRetentionLimit) {
        return updated.slice(-eventRetentionLimit)
      }
      return updated
    })

    // 更新会话信息
    setCurrentSession(prev => {
      if (!prev) return prev
      return {
        ...prev,
        interactions: prev.interactions + 1
      }
    })

    // 更新最后活动时间
    lastActivityRef.current = Date.now()

    // 记录性能指标
    if (enablePerformanceMonitoring) {
      recordPerformanceMetric(type, event)
    }

    // 触发行为模式识别
    if (enablePatternRecognition && events.length >= patternMinEvents) {
      setTimeout(() => recognizeBehaviorPatterns(), 100)
    }

    return event
  }, [
    enableEventTracking,
    privacyMode,
    eventRetentionLimit,
    enablePerformanceMonitoring,
    enablePatternRecognition,
    events.length,
    patternMinEvents
  ])

  // 记录性能指标
  const recordPerformanceMetric = useCallback((type: InteractionEventType, event: InteractionEvent) => {
    switch (type) {
      case 'click':
        if (event.data?.responseTime) {
          performanceMetricsRef.current.clickResponseTime.push(event.data.responseTime)
          if (performanceMetricsRef.current.clickResponseTime.length > 100) {
            performanceMetricsRef.current.clickResponseTime.shift()
          }
        }
        break
      case 'scroll':
        if (event.data?.smoothness) {
          performanceMetricsRef.current.scrollSmoothness.push(event.data.smoothness)
          if (performanceMetricsRef.current.scrollSmoothness.length > 100) {
            performanceMetricsRef.current.scrollSmoothness.shift()
          }
        }
        break
    }

    // 记录交互频率
    const now = Date.now()
    const recentEvents = events.filter(e => now - e.timestamp < 60000) // 最近1分钟
    performanceMetricsRef.current.interactionFrequency.push(recentEvents.length)
    if (performanceMetricsRef.current.interactionFrequency.length > 100) {
      performanceMetricsRef.current.interactionFrequency.shift()
    }
  }, [events])

  // 行为模式识别
  const recognizeBehaviorPatterns = useCallback(() => {
    const recentEvents = events.slice(-50) // 最近50个事件
    if (recentEvents.length < patternMinEvents) return

    const patterns: UserBehaviorPattern[] = []

    // 识别导航模式
    const navigationEvents = recentEvents.filter(e =>
      e.type === 'click' && (e.target.includes('nav') || e.target.includes('menu'))
    )
    if (navigationEvents.length >= 3) {
      patterns.push({
        id: `navigation_${Date.now()}`,
        name: '导航浏览',
        type: 'navigation',
        confidence: Math.min(1, navigationEvents.length / 10),
        startTime: navigationEvents[0].timestamp,
        endTime: navigationEvents[navigationEvents.length - 1].timestamp,
        duration: navigationEvents[navigationEvents.length - 1].timestamp - navigationEvents[0].timestamp,
        events: navigationEvents,
        characteristics: {
          clickCount: navigationEvents.length,
          avgInterval: navigationEvents.reduce((sum, e, i) =>
            i > 0 ? sum + (e.timestamp - navigationEvents[i-1].timestamp) : sum, 0
          ) / (navigationEvents.length - 1)
        }
      })
    }

    // 识别阅读模式
    const viewEvents = recentEvents.filter(e => e.type === 'view')
    const scrollEvents = recentEvents.filter(e => e.type === 'scroll')
    if ((viewEvents.length >= 5 || scrollEvents.length >= 3) &&
        scrollEvents.length < viewEvents.length * 2) {
      patterns.push({
        id: `reading_${Date.now()}`,
        name: '内容阅读',
        type: 'reading',
        confidence: Math.min(1, (viewEvents.length + scrollEvents.length) / 15),
        startTime: Math.min(...viewEvents.map(e => e.timestamp)),
        endTime: Math.max(...viewEvents.map(e => e.timestamp)),
        duration: Math.max(...viewEvents.map(e => e.timestamp)) - Math.min(...viewEvents.map(e => e.timestamp)),
        events: [...viewEvents, ...scrollEvents],
        characteristics: {
          viewCount: viewEvents.length,
          scrollCount: scrollEvents.length,
          scrollIntensity: scrollEvents.reduce((sum, e) => sum + (e.data?.intensity || 0), 0) / scrollEvents.length
        }
      })
    }

    // 识别搜索模式
    const searchEvents = recentEvents.filter(e =>
      e.target.includes('search') || e.type === 'keyboard'
    )
    if (searchEvents.length >= 5) {
      patterns.push({
        id: `searching_${Date.now()}`,
        name: '信息搜索',
        type: 'searching',
        confidence: Math.min(1, searchEvents.length / 10),
        startTime: searchEvents[0].timestamp,
        endTime: searchEvents[searchEvents.length - 1].timestamp,
        duration: searchEvents[searchEvents.length - 1].timestamp - searchEvents[0].timestamp,
        events: searchEvents,
        characteristics: {
          keystrokeCount: searchEvents.filter(e => e.type === 'keyboard').length,
          searchAttempts: searchEvents.filter(e => e.target.includes('search')).length
        }
      })
    }

    setBehaviorPatterns(prev => {
      const updated = [...prev, ...patterns]
      // 限制模式数量
      if (updated.length > 50) {
        return updated.slice(-50)
      }
      return updated
    })

    // 学习用户偏好
    if (enablePreferenceLearning) {
      learnUserPreferences(patterns)
    }
  }, [events, patternMinEvents, enablePreferenceLearning])

  // 学习用户偏好
  const learnUserPreferences = useCallback((patterns: UserBehaviorPattern[]) => {
    if (!enablePreferenceLearning || privacyMode) return

    const newPreferences = { ...userPreferences }

    // 根据行为模式调整偏好
    patterns.forEach(pattern => {
      switch (pattern.type) {
        case 'reading':
          // 根据阅读速度调整字体大小
          if (pattern.characteristics.scrollIntensity < 0.3) {
            newPreferences.readingSpeed = 'slow'
            newPreferences.fontSize = 'large'
          } else if (pattern.characteristics.scrollIntensity > 0.7) {
            newPreferences.readingSpeed = 'fast'
            newPreferences.fontSize = 'small'
          }
          break
        case 'navigation':
          // 根据导航习惯调整交互方式
          if (pattern.characteristics.avgInterval < 1000) {
            newPreferences.interactionStyle = 'hover'
            newPreferences.reduceMotion = true
          }
          break
        case 'searching':
          // 根据搜索频率调整通知设置
          if (pattern.events.length > 10) {
            newPreferences.notifications = false // 频繁搜索用户不喜欢被打扰
          }
          break
      }
    })

    setUserPreferences(newPreferences)

    // 持久化用户偏好
    if (enablePersistence && !privacyMode) {
      try {
        localStorage.setItem('user_preferences', JSON.stringify(newPreferences))
      } catch (error) {
        console.warn('Failed to save user preferences:', error)
      }
    }
  }, [userPreferences, enablePreferenceLearning, privacyMode, enablePersistence])

  // 活动时间监控
  useEffect(() => {
    const updateActiveTime = () => {
      if (visibility.visible && focus.isFocused) {
        activeTimeRef.current += 1 // 每秒增加1秒
      }
    }

    activityTimerRef.current = setInterval(updateActiveTime, 1000)

    return () => {
      if (activityTimerRef.current) {
        clearInterval(activityTimerRef.current)
      }
    }
  }, [visibility.visible, focus.isFocused])

  // 滚动距离跟踪
  useEffect(() => {
    const handleScroll = () => {
      const scrollTop = window.pageYOffset || document.documentElement.scrollTop
      scrollDistanceRef.current += Math.abs(scrollTop - (scrollDistanceRef.current || 0))

      recordEvent('scroll', 'window', {
        x: 0,
        y: scrollTop,
        clientX: 0,
        clientY: scrollTop
      }, {
        intensity: Math.abs(scrollTop - (scrollDistanceRef.current || 0)),
        velocity: 0 // 可以计算滚动速度
      })
    }

    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [recordEvent])

  // 获取性能指标
  const getPerformanceMetrics = useCallback(() => {
    const metrics = performanceMetricsRef.current

    return {
      avgClickResponseTime: metrics.clickResponseTime.length > 0
        ? metrics.clickResponseTime.reduce((sum, time) => sum + time, 0) / metrics.clickResponseTime.length
        : 0,
      avgScrollSmoothness: metrics.scrollSmoothness.length > 0
        ? metrics.scrollSmoothness.reduce((sum, smoothness) => sum + smoothness, 0) / metrics.scrollSmoothness.length
        : 1,
      avgInteractionFrequency: metrics.interactionFrequency.length > 0
        ? metrics.interactionFrequency.reduce((sum, freq) => sum + freq, 0) / metrics.interactionFrequency.length
        : 0,
      totalEvents: events.length,
      activeTime: activeTimeRef.current,
      scrollDistance: scrollDistanceRef.current
    }
  }, [events])

  // 获取用户画像
  const getUserProfile = useCallback(() => {
    const metrics = getPerformanceMetrics()
    const recentPatterns = behaviorPatterns.slice(-10)

    return {
      preferences: userPreferences,
      behavior: {
        interactionStyle: userPreferences.interactionStyle,
        readingSpeed: userPreferences.readingSpeed,
        activityLevel: metrics.totalEvents > 100 ? 'high' : metrics.totalEvents > 50 ? 'medium' : 'low',
        devicePreference: currentSession?.device.type,
        sessionDuration: currentSession ? Date.now() - currentSession.startTime : 0
      },
      patterns: recentPatterns.map(p => ({
        name: p.name,
        type: p.type,
        confidence: p.confidence,
        frequency: behaviorPatterns.filter(pattern => pattern.type === p.type).length
      })),
      performance: metrics
    }
  }, [userPreferences, behaviorPatterns, getPerformanceMetrics, currentSession])

  // 重置会话
  const resetSession = useCallback(() => {
    sessionIdRef.current = generateSessionId()
    eventCounterRef.current = 0
    lastActivityRef.current = Date.now()
    scrollDistanceRef.current = 0
    activeTimeRef.current = 0

    const newSession: UserSession = {
      id: sessionIdRef.current,
      startTime: Date.now(),
      pageViews: 1,
      interactions: 0,
      scrollDistance: 0,
      activeTime: 0,
      device: getDeviceInfo(),
      behaviorPatterns: []
    }
    setCurrentSession(newSession)
    setEvents([])
    setBehaviorPatterns([])
  }, [getDeviceInfo])

  // 清理数据
  const clearData = useCallback(() => {
    setEvents([])
    setBehaviorPatterns([])
    performanceMetricsRef.current = {
      clickResponseTime: [],
      scrollSmoothness: [],
      interactionFrequency: []
    }

    if (enablePersistence && !privacyMode) {
      try {
        localStorage.removeItem('user_preferences')
      } catch (error) {
        console.warn('Failed to clear user preferences:', error)
      }
    }

    setUserPreferences({
      theme: 'auto',
      language: 'zh-CN',
      reduceMotion: false,
      fontSize: 'medium',
      readingSpeed: 'medium',
      interactionStyle: 'tap',
      notifications: true,
      autoPlay: false,
      analytics: !privacyMode
    })
  }, [enablePersistence, privacyMode])

  // 结束当前会话
  const endSession = useCallback(() => {
    if (currentSession) {
      const endedSession: UserSession = {
        ...currentSession,
        endTime: Date.now(),
        duration: Date.now() - currentSession.startTime,
        interactions: currentSession.interactions,
        scrollDistance: scrollDistanceRef.current,
        activeTime: activeTimeRef.current,
        behaviorPatterns: behaviorPatterns.slice(-20) // 保留最近20个模式
      }

      // 可以将会话数据发送到分析服务
      if (!privacyMode) {
        console.log('Session ended:', endedSession)
      }

      return endedSession
    }
    return null
  }, [currentSession, behaviorPatterns, privacyMode])

  // 页面卸载时结束会话
  useEffect(() => {
    return () => {
      endSession()
    }
  }, [endSession])

  return {
    // 事件记录
    recordEvent,

    // 用户偏好
    userPreferences,
    updateUserPreferences: setUserPreferences,

    // 会话管理
    currentSession,
    resetSession,
    endSession,

    // 行为分析
    events,
    behaviorPatterns,
    getUserProfile,
    getPerformanceMetrics,

    // 数据管理
    clearData,

    // 配置
    config: {
      enableEventTracking,
      enablePatternRecognition,
      enableSessionAnalysis,
      privacyMode,
      enablePersistence
    },

    // 内部状态
    visibility,
    focus
  }
}

/**
 * 简化版用户交互Hook
 */
export function useSimpleUserInteraction() {
  return useUserInteraction({
    enableEventTracking: true,
    enablePatternRecognition: false,
    enableSessionAnalysis: true,
    enablePerformanceMonitoring: false,
    enablePreferenceLearning: false,
    enablePersistence: false,
    privacyMode: true
  })
}