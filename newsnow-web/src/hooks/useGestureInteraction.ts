import { useState, useCallback, useRef, useEffect } from 'react'

/**
 * 手势类型
 */
export type GestureType =
  | 'tap'
  | 'double_tap'
  | 'long_press'
  | 'swipe'
  | 'pinch'
  | 'rotate'
  | 'pan'
  | 'scroll'
  | 'hover'

/**
 * 手势方向
 */
export type GestureDirection = 'up' | 'down' | 'left' | 'right' | 'horizontal' | 'vertical' | 'unknown'

/**
 * 触摸点信息
 */
export interface TouchPoint {
  /** 触摸点ID */
  id: number
  /** X坐标 */
  x: number
  /** Y坐标 */
  y: number
  /** 压力 (0-1) */
  pressure?: number
  /** 半径 */
  radius?: number
  /** 时间戳 */
  timestamp: number
}

/**
 * 手势事件数据
 */
export interface GestureEvent {
  /** 手势类型 */
  type: GestureType
  /** 方向 */
  direction?: GestureDirection
  /** 速度 (像素/秒) */
  velocity?: number
  /** 距离 (像素) */
  distance?: number
  /** 缩放比例 */
  scale?: number
  /** 旋转角度 (度) */
  rotation?: number
  /** 中心点 */
  center?: { x: number; y: number }
  /** 触摸点 */
  touches: TouchPoint[]
  /** 开始时间 */
  startTime: number
  /** 持续时间 */
  duration: number
  /** 目标元素 */
  target: HTMLElement
  /** 额外数据 */
  data?: Record<string, any>
}

/**
 * 手势配置
 */
export interface GestureConfig {
  /** 启用的手势类型 */
  enabledGestures?: GestureType[]
  /** 点击阈值 (像素) */
  tapThreshold?: number
  /** 双击时间阈值 (毫秒) */
  doubleTapThreshold?: number
  /** 长按时间阈值 (毫秒) */
  longPressThreshold?: number
  /** 滑动最小距离 (像素) */
  swipeMinDistance?: number
  /** 滑动最小速度 (像素/秒) */
  swipeMinVelocity?: number
  /** 缩放最小距离 */
  pinchMinDistance?: number
  /** 旋转最小角度 (度) */
  rotateMinAngle?: number
  /** 是否启用触摸反馈 */
  enableTouchFeedback?: boolean
  /** 是否阻止默认行为 */
  preventDefault?: boolean
  /** 手势识别灵敏度 */
  sensitivity?: number
}

/**
 * 手势处理器
 */
export interface GestureHandler {
  /** 手势类型 */
  type: GestureType
  /** 处理函数 */
  handler: (event: GestureEvent) => void
  /** 是否启用 */
  enabled?: boolean
  /** 优先级 */
  priority?: number
}

/**
 * 手势交互Hook
 * 提供触摸和手势交互功能
 */
export function useGestureInteraction(
  elementRef: React.RefObject<HTMLElement>,
  config: GestureConfig = {}
) {
  const {
    enabledGestures = ['tap', 'double_tap', 'long_press', 'swipe', 'pinch', 'pan'],
    tapThreshold = 10,
    doubleTapThreshold = 300,
    longPressThreshold = 500,
    swipeMinDistance = 50,
    swipeMinVelocity = 300,
    pinchMinDistance = 20,
    rotateMinAngle = 15,
    enableTouchFeedback = true,
    preventDefault = false,
    sensitivity = 1.0
  } = config

  // 状态管理
  const [isInteracting, setIsInteracting] = useState(false)
  const [currentGesture, setCurrentGesture] = useState<GestureType | null>(null)
  const [gestureHistory, setGestureHistory] = useState<GestureEvent[]>([])

  // 引用管理
  const touchesRef = useRef<Map<number, TouchPoint>>(new Map())
  const lastTapRef = useRef<number>(0)
  const longPressTimerRef = useRef<NodeJS.Timeout>()
  const gestureStartTimeRef = useRef<number>(0)
  const initialDistanceRef = useRef<number>(0)
  const initialAngleRef = useRef<number>(0)
  const lastPositionRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 })
  const gestureHandlersRef = useRef<Map<GestureType, GestureHandler[]>>(new Map())

  // 日志记录
  const log = useCallback((message: string, data?: any) => {
    if (process.env.NODE_ENV === 'development') {
      console.log(`[GestureInteraction] ${message}`, data)
    }
  }, [])

  // 触摸反馈
  const triggerTouchFeedback = useCallback(() => {
    if (!enableTouchFeedback) return

    // 震动反馈 (如果支持)
    if ('vibrate' in navigator) {
      navigator.vibrate(50)
    }

    // 视觉反馈
    if (elementRef.current) {
      elementRef.current.style.transform = 'scale(0.98)'
      setTimeout(() => {
        if (elementRef.current) {
          elementRef.current.style.transform = ''
        }
      }, 100)
    }
  }, [enableTouchFeedback, elementRef])

  // 注册手势处理器
  const addGestureHandler = useCallback((handler: GestureHandler) => {
    if (!gestureHandlersRef.current.has(handler.type)) {
      gestureHandlersRef.current.set(handler.type, [])
    }
    gestureHandlersRef.current.get(handler.type)!.push(handler)

    // 按优先级排序
    gestureHandlersRef.current.get(handler.type)!.sort((a, b) => (b.priority || 0) - (a.priority || 0))

    log('注册手势处理器', { type: handler.type, priority: handler.priority })
  }, [log])

  // 移除手势处理器
  const removeGestureHandler = useCallback((type: GestureType, handler: (event: GestureEvent) => void) => {
    const handlers = gestureHandlersRef.current.get(type)
    if (handlers) {
      const index = handlers.findIndex(h => h.handler === handler)
      if (index >= 0) {
        handlers.splice(index, 1)
        log('移除手势处理器', { type })
      }
    }
  }, [log])

  // 触发手势事件
  const triggerGesture = useCallback((gestureEvent: GestureEvent) => {
    const handlers = gestureHandlersRef.current.get(gestureEvent.type)
    if (handlers && handlers.length > 0) {
      const enabledHandlers = handlers.filter(h => h.enabled !== false)
      enabledHandlers.forEach(handler => {
        try {
          handler.handler(gestureEvent)
        } catch (error) {
          console.error('手势处理器错误:', error)
        }
      })
      log('触发手势事件', { type: gestureEvent.type, handlers: enabledHandlers.length })
    }
  }, [log])

  // 获取触摸点信息
  const getTouchPoints = useCallback((touches: TouchList): TouchPoint[] => {
    return Array.from(touches).map(touch => ({
      id: touch.identifier,
      x: touch.clientX,
      y: touch.clientY,
      pressure: touch.force || 0,
      radius: touch.radiusX || touch.radiusY || 0,
      timestamp: Date.now()
    }))
  }, [])

  // 计算距离
  const calculateDistance = useCallback((p1: TouchPoint, p2: TouchPoint): number => {
    return Math.sqrt(Math.pow(p2.x - p1.x, 2) + Math.pow(p2.y - p1.y, 2))
  }, [])

  // 计算角度
  const calculateAngle = useCallback((p1: TouchPoint, p2: TouchPoint): number => {
    return Math.atan2(p2.y - p1.y, p2.x - p1.x) * (180 / Math.PI)
  }, [])

  // 计算中心点
  const calculateCenter = useCallback((touches: TouchPoint[]): { x: number; y: number } => {
    const sumX = touches.reduce((sum, touch) => sum + touch.x, 0)
    const sumY = touches.reduce((sum, touch) => sum + touch.y, 0)
    return {
      x: sumX / touches.length,
      y: sumY / touches.length
    }
  }, [])

  // 计算速度
  const calculateVelocity = useCallback((currentPos: { x: number; y: number }, previousPos: { x: number; y: number }, deltaTime: number): number => {
    if (deltaTime === 0) return 0
    const distance = calculateDistance(currentPos as TouchPoint, previousPos as TouchPoint)
    return (distance / deltaTime) * 1000 // 像素/秒
  }, [calculateDistance])

  // 判断手势方向
  const determineDirection = useCallback((startPos: { x: number; y: number }, endPos: { x: number; y: number }): GestureDirection => {
    const deltaX = endPos.x - startPos.x
    const deltaY = endPos.y - startPos.y
    const absDeltaX = Math.abs(deltaX)
    const absDeltaY = Math.abs(deltaY)

    if (absDeltaX < 10 && absDeltaY < 10) {
      return 'unknown'
    }

    if (absDeltaX > absDeltaY * 2) {
      return deltaX > 0 ? 'right' : 'left'
    } else if (absDeltaY > absDeltaX * 2) {
      return deltaY > 0 ? 'down' : 'up'
    } else {
      return absDeltaX > absDeltaY ? 'horizontal' : 'vertical'
    }
  }, [])

  // 触摸开始
  const handleTouchStart = useCallback((event: TouchEvent) => {
    if (!elementRef.current) return

    const touches = getTouchPoints(event.touches)
    touches.forEach(touch => {
      touchesRef.current.set(touch.id, touch)
    })

    const currentTime = Date.now()
    gestureStartTimeRef.current = currentTime

    if (touches.length === 1) {
      // 单点触摸 - 可能是点击、长按或滑动开始
      const touch = touches[0]
      lastPositionRef.current = { x: touch.x, y: touch.y }

      // 检查双击
      if (currentTime - lastTapRef.current < doubleTapThreshold) {
        const gestureEvent: GestureEvent = {
          type: 'double_tap',
          center: { x: touch.x, y: touch.y },
          touches: [touch],
          startTime: currentTime,
          duration: 0,
          target: elementRef.current
        }
        triggerGesture(gestureEvent)
        triggerTouchFeedback()
      } else {
        // 设置长按定时器
        longPressTimerRef.current = setTimeout(() => {
          const gestureEvent: GestureEvent = {
            type: 'long_press',
            center: { x: touch.x, y: touch.y },
            touches: [touch],
            startTime: gestureStartTimeRef.current,
            duration: currentTime - gestureStartTimeRef.current,
            target: elementRef.current
          }
          triggerGesture(gestureEvent)
          triggerTouchFeedback()
        }, longPressThreshold)
      }

      lastTapRef.current = currentTime
    } else if (touches.length === 2) {
      // 双点触摸 - 可能是缩放或旋转
      const distance = calculateDistance(touches[0], touches[1])
      const angle = calculateAngle(touches[0], touches[1])
      initialDistanceRef.current = distance
      initialAngleRef.current = angle
    }

    setIsInteracting(true)
    log('触摸开始', { touches: touches.length })

    if (preventDefault) {
      event.preventDefault()
    }
  }, [
    elementRef,
    getTouchPoints,
    doubleTapThreshold,
    longPressThreshold,
    calculateDistance,
    calculateAngle,
    triggerGesture,
    triggerTouchFeedback,
    preventDefault,
    log
  ])

  // 触摸移动
  const handleTouchMove = useCallback((event: TouchEvent) => {
    if (!elementRef.current || touchesRef.current.size === 0) return

    const touches = getTouchPoints(event.touches)
    const currentTime = Date.now()

    // 更新触摸点
    touches.forEach(touch => {
      touchesRef.current.set(touch.id, touch)
    })

    if (touches.length === 1) {
      // 单点滑动
      const touch = touches[0]
      const currentPos = { x: touch.x, y: touch.y }
      const deltaTime = currentTime - (lastPositionRef.current.timestamp || currentTime)

      // 清除长按定时器
      if (longPressTimerRef.current) {
        clearTimeout(longPressTimerRef.current)
        longPressTimerRef.current = undefined
      }

      // 计算滑动距离和速度
      const distance = calculateDistance(touch, lastPositionRef.current as TouchPoint)
      const velocity = calculateVelocity(currentPos, lastPositionRef.current, deltaTime)

      if (distance > swipeMinDistance || velocity > swipeMinVelocity) {
        const direction = determineDirection(lastPositionRef.current, currentPos)
        setCurrentGesture('pan')

        const gestureEvent: GestureEvent = {
          type: 'pan',
          direction,
          distance,
          velocity,
          center: { x: touch.x, y: touch.y },
          touches: [touch],
          startTime: gestureStartTimeRef.current,
          duration: currentTime - gestureStartTimeRef.current,
          target: elementRef.current
        }
        triggerGesture(gestureEvent)
      }

      lastPositionRef.current = currentPos
    } else if (touches.length === 2) {
      // 双点手势 - 缩放或旋转
      const distance = calculateDistance(touches[0], touches[1])
      const angle = calculateAngle(touches[0], touches[1])
      const center = calculateCenter(touches)

      const scale = distance / initialDistanceRef.current
      const rotation = angle - initialAngleRef.current

      if (Math.abs(scale - 1) > 0.1) {
        // 缩放手势
        setCurrentGesture('pinch')
        const gestureEvent: GestureEvent = {
          type: 'pinch',
          scale,
          center,
          distance,
          touches,
          startTime: gestureStartTimeRef.current,
          duration: currentTime - gestureStartTimeRef.current,
          target: elementRef.current
        }
        triggerGesture(gestureEvent)
      }

      if (Math.abs(rotation) > rotateMinAngle) {
        // 旋转手势
        setCurrentGesture('rotate')
        const gestureEvent: GestureEvent = {
          type: 'rotate',
          rotation,
          center,
          touches,
          startTime: gestureStartTimeRef.current,
          duration: currentTime - gestureStartTimeRef.current,
          target: elementRef.current
        }
        triggerGesture(gestureEvent)
      }
    }

    if (preventDefault) {
      event.preventDefault()
    }
  }, [
    elementRef,
    getTouchPoints,
    calculateDistance,
    calculateAngle,
    calculateCenter,
    calculateVelocity,
    determineDirection,
    swipeMinDistance,
    swipeMinVelocity,
    pinchMinDistance,
    rotateMinAngle,
    triggerGesture,
    preventDefault
  ])

  // 触摸结束
  const handleTouchEnd = useCallback((event: TouchEvent) => {
    if (!elementRef.current) return

    const currentTime = Date.now()
    const touches = getTouchPoints(event.touches)

    // 清除长按定时器
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current)
      longPressTimerRef.current = undefined
    }

    if (touchesRef.current.size === 1 && touches.length === 0) {
      // 单点触摸结束 - 可能是点击
      const touch = Array.from(touchesRef.current.values())[0]
      const duration = currentTime - gestureStartTimeRef.current

      if (duration < longPressThreshold) {
        const distance = calculateDistance(touch, { x: lastPositionRef.current.x, y: lastPositionRef.current.y, id: 0, timestamp: 0 } as TouchPoint)

        if (distance < tapThreshold) {
          // 点击手势
          setCurrentGesture('tap')
          const gestureEvent: GestureEvent = {
            type: 'tap',
            center: { x: touch.x, y: touch.y },
            touches: [touch],
            startTime: gestureStartTimeRef.current,
            duration,
            target: elementRef.current
          }
          triggerGesture(gestureEvent)
          triggerTouchFeedback()
        } else {
          // 滑动手势
          const direction = determineDirection(lastPositionRef.current, { x: touch.x, y: touch.y })
          const velocity = calculateVelocity({ x: touch.x, y: touch.y }, lastPositionRef.current, duration)

          if (distance > swipeMinDistance && velocity > swipeMinVelocity) {
            setCurrentGesture('swipe')
            const gestureEvent: GestureEvent = {
              type: 'swipe',
              direction,
              distance,
              velocity,
              center: { x: touch.x, y: touch.y },
              touches: [touch],
              startTime: gestureStartTimeRef.current,
              duration,
              target: elementRef.current
            }
            triggerGesture(gestureEvent)
          }
        }
      }
    }

    // 清理触摸点
    event.changedTouches.forEach((touch) => {
      touchesRef.current.delete(touch.identifier)
    })

    if (touchesRef.current.size === 0) {
      setIsInteracting(false)
      setCurrentGesture(null)
    }

    log('触摸结束', { remainingTouches: touches.length })

    if (preventDefault) {
      event.preventDefault()
    }
  }, [
    elementRef,
    getTouchPoints,
    calculateDistance,
    determineDirection,
    calculateVelocity,
    tapThreshold,
    longPressThreshold,
    swipeMinDistance,
    swipeMinVelocity,
    triggerGesture,
    triggerTouchFeedback,
    preventDefault
  ])

  // 鼠标事件支持
  const handleMouseDown = useCallback((event: MouseEvent) => {
    if (!elementRef.current) return

    const touch: TouchPoint = {
      id: -1, // 使用负ID区分鼠标事件
      x: event.clientX,
      y: event.clientY,
      timestamp: Date.now()
    }

    touchesRef.current.set(touch.id, touch)
    gestureStartTimeRef.current = touch.timestamp
    lastPositionRef.current = { x: touch.x, y: touch.y }

    setIsInteracting(true)
    log('鼠标按下', { x: touch.x, y: touch.y })
  }, [elementRef, log])

  const handleMouseMove = useCallback((event: MouseEvent) => {
    if (!elementRef.current || touchesRef.current.size === 0) return

    const touch: TouchPoint = {
      id: -1,
      x: event.clientX,
      y: event.clientY,
      timestamp: Date.now()
    }

    touchesRef.current.set(touch.id, touch)

    if (isInteracting) {
      const currentTime = Date.now()
      const deltaTime = currentTime - (lastPositionRef.current.timestamp || currentTime)
      const distance = calculateDistance(touch, lastPositionRef.current as TouchPoint)
      const velocity = calculateVelocity({ x: touch.x, y: touch.y }, lastPositionRef.current, deltaTime)

      if (distance > 5) {
        setCurrentGesture('pan')
        const direction = determineDirection(lastPositionRef.current, { x: touch.x, y: touch.y })
        const gestureEvent: GestureEvent = {
          type: 'pan',
          direction,
          distance,
          velocity,
          center: { x: touch.x, y: touch.y },
          touches: [touch],
          startTime: gestureStartTimeRef.current,
          duration: currentTime - gestureStartTimeRef.current,
          target: elementRef.current
        }
        triggerGesture(gestureEvent)
      }

      lastPositionRef.current = { x: touch.x, y: touch.y }
    }
  }, [
    elementRef,
    isInteracting,
    calculateDistance,
    calculateVelocity,
    determineDirection,
    triggerGesture
  ])

  const handleMouseUp = useCallback((event: MouseEvent) => {
    if (!elementRef.current) return

    const touch: TouchPoint = {
      id: -1,
      x: event.clientX,
      y: event.clientY,
      timestamp: Date.now()
    }

    const currentTime = Date.now()
    const duration = currentTime - gestureStartTimeRef.current
    const distance = calculateDistance(touch, { x: lastPositionRef.current.x, y: lastPositionRef.current.y, id: 0, timestamp: 0 } as TouchPoint)

    if (duration < 200 && distance < tapThreshold) {
      setCurrentGesture('tap')
      const gestureEvent: GestureEvent = {
        type: 'tap',
        center: { x: touch.x, y: touch.y },
        touches: [touch],
        startTime: gestureStartTimeRef.current,
        duration,
        target: elementRef.current
      }
      triggerGesture(gestureEvent)
      triggerTouchFeedback()
    }

    touchesRef.current.delete(-1)
    setIsInteracting(false)
    setCurrentGesture(null)
    log('鼠标释放', { x: touch.x, y: touch.y })
  }, [
    elementRef,
    calculateDistance,
    tapThreshold,
    triggerGesture,
    triggerTouchFeedback,
    log
  ])

  // 绑定事件监听器
  useEffect(() => {
    const element = elementRef.current
    if (!element) return

    const touchOptions = { passive: !preventDefault }
    element.addEventListener('touchstart', handleTouchStart, touchOptions)
    element.addEventListener('touchmove', handleTouchMove, touchOptions)
    element.addEventListener('touchend', handleTouchEnd, touchOptions)

    element.addEventListener('mousedown', handleMouseDown)
    window.addEventListener('mousemove', handleMouseMove)
    window.addEventListener('mouseup', handleMouseUp)

    return () => {
      element.removeEventListener('touchstart', handleTouchStart)
      element.removeEventListener('touchmove', handleTouchMove)
      element.removeEventListener('touchend', handleTouchEnd)

      element.removeEventListener('mousedown', handleMouseDown)
      window.removeEventListener('mousemove', handleMouseMove)
      window.removeEventListener('mouseup', handleMouseUp)

      // 清理定时器
      if (longPressTimerRef.current) {
        clearTimeout(longPressTimerRef.current)
      }
    }
  }, [
    elementRef,
    handleTouchStart,
    handleTouchMove,
    handleTouchEnd,
    handleMouseDown,
    handleMouseMove,
    handleMouseUp,
    preventDefault
  ])

  // 获取手势历史
  const getGestureHistory = useCallback((type?: GestureType, limit?: number): GestureEvent[] => {
    let history = gestureHistory
    if (type) {
      history = history.filter(event => event.type === type)
    }
    if (limit) {
      history = history.slice(-limit)
    }
    return history
  }, [gestureHistory])

  // 清理手势历史
  const clearGestureHistory = useCallback(() => {
    setGestureHistory([])
    log('清理手势历史')
  }, [log])

  return {
    // 状态
    isInteracting,
    currentGesture,
    gestureHistory,

    // 手势处理
    addGestureHandler,
    removeGestureHandler,

    // 查询方法
    getGestureHistory,
    clearGestureHistory,

    // 配置
    config: {
      enabledGestures,
      tapThreshold,
      doubleTapThreshold,
      longPressThreshold,
      swipeMinDistance,
      swipeMinVelocity,
      enableTouchFeedback,
      sensitivity
    }
  }
}

/**
 * 简化版手势交互Hook
 */
export function useSimpleGestureInteraction(
  elementRef: React.RefObject<HTMLElement>
) {
  return useGestureInteraction(elementRef, {
    enabledGestures: ['tap', 'swipe'],
    tapThreshold: 15,
    swipeMinDistance: 80,
    enableTouchFeedback: false,
    preventDefault: false
  })
}