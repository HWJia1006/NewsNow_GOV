import { useEffect, useRef, ReactNode } from 'react'
import {
  OverlayScrollbars,
  ScrollbarsHidingPlugin,
  SizeObserverPlugin,
  ClickScrollPlugin,
} from 'overlayscrollbars'

interface SmoothScrollbarProps {
  children: ReactNode
  options?: any
  className?: string
  height?: string | number
  maxHeight?: string | number
}

/**
 * 平滑滚动条组件
 * 基于OverlayScrollbars实现自定义滚动条样式
 */
export function SmoothScrollbar({
  children,
  options = {},
  className = '',
  height,
  maxHeight,
}: SmoothScrollbarProps) {
  const scrollElementRef = useRef<HTMLDivElement>(null)
  const osInstanceRef = useRef<OverlayScrollbars | null>(null)

  useEffect(() => {
    if (!scrollElementRef.current) return

    // 默认配置
    const defaultOptions = {
      className: 'os-theme-dark',
      resize: true,
      sizeAutoCapable: true,
      clipper: true,
      paddingAbsolute: false,
      overflow: {
        x: 'hidden',
        y: 'scroll',
      },
      scrollbars: {
        visibility: 'auto',
        autoHide: 'scroll',
        autoHideDelay: 800,
        dragScroll: true,
        clickScroll: true,
        pointers: ['mouse', 'touch', 'pen'],
      },
      // 深色模式样式
      theme: {
        osThemeDark: [
          {
            track: {
              background: 'rgba(255, 255, 255, 0.1)',
              borderRadius: '4px',
            },
            handle: {
              background: 'rgba(255, 255, 255, 0.3)',
              borderRadius: '4px',
              hover: {
                background: 'rgba(255, 255, 255, 0.4)',
              },
              active: {
                background: 'rgba(255, 255, 255, 0.5)',
              },
            },
          },
        ],
        osThemeLight: [
          {
            track: {
              background: 'rgba(0, 0, 0, 0.1)',
              borderRadius: '4px',
            },
            handle: {
              background: 'rgba(0, 0, 0, 0.3)',
              borderRadius: '4px',
              hover: {
                background: 'rgba(0, 0, 0, 0.4)',
              },
              active: {
                background: 'rgba(0, 0, 0, 0.5)',
              },
            },
          },
        ],
      },
    }

    // 合并用户配置
    const mergedOptions = {
      ...defaultOptions,
      ...options,
      plugins: [
        ScrollbarsHidingPlugin,
        SizeObserverPlugin,
        ClickScrollPlugin,
        ...(options.plugins || []),
      ],
    }

    // 初始化OverlayScrollbars
    osInstanceRef.current = OverlayScrollbars(
      scrollElementRef.current,
      mergedOptions
    )

    // 清理函数
    return () => {
      if (osInstanceRef.current) {
        osInstanceRef.current.destroy()
        osInstanceRef.current = null
      }
    }
  }, [options])

  // 样式对象
  const style: React.CSSProperties = {}
  if (height) {
    style.height = typeof height === 'number' ? `${height}px` : height
  }
  if (maxHeight) {
    style.maxHeight = typeof maxHeight === 'number' ? `${maxHeight}px` : maxHeight
  }

  return (
    <div
      ref={scrollElementRef}
      className={`smooth-scrollbar ${className}`}
      style={style}
      data-overlayscrollbars-initialize
    >
      {children}
    </div>
  )
}

/**
 * 新闻列表滚动条组件
 * 专门为新闻列表优化的滚动条
 */
export function NewsListScrollbar({ children }: { children: ReactNode }) {
  return (
    <SmoothScrollbar
      height="400px"
      options={{
        scrollbars: {
          autoHide: 'scroll',
          autoHideDelay: 500,
          pointers: ['mouse', 'touch', 'pen'],
        },
      }}
      className="news-list-scrollbar"
    >
      {children}
    </SmoothScrollbar>
  )
}

/**
 * 页面主滚动条组件
 * 用于整个页面的滚动
 */
export function PageScrollbar({ children }: { children: ReactNode }) {
  return (
    <SmoothScrollbar
      options={{
        overflow: {
          x: 'hidden',
          y: 'scroll',
        },
        scrollbars: {
          autoHide: 'leave',
          autoHideDelay: 1000,
        },
      }}
      className="page-scrollbar"
    >
      {children}
    </SmoothScrollbar>
  )
}

export default SmoothScrollbar
