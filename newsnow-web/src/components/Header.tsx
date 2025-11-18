import { Link } from 'react-router-dom'
import { useState, useEffect, useCallback } from 'react'
import { ThemeToggle } from './ThemeToggle'
import { NavBar } from './NavBar'
import { useIsFetching } from '@tanstack/react-query'
import { useRefetch } from '../hooks/useRefetch'
import { lastEntireIds } from '../hooks/query'
import type { SourceID } from '../shared/types'
import type { NewsItem } from '../api/news'
import { useSearchNews } from '../hooks/useSearchNews'

// 自定义Hook：检测移动设备
const useIsMobile = () => {
  const [isMobile, setIsMobile] = useState(false)

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 768) // md breakpoint
    }

    checkMobile()
    window.addEventListener('resize', checkMobile)
    return () => window.removeEventListener('resize', checkMobile)
  }, [])

  return isMobile
}

interface HeaderProps {
  newsItems?: NewsItem[]
}

export function Header({ newsItems = [] }: HeaderProps) {
  const [currentTime, setCurrentTime] = useState(new Date())
  const isMobile = useIsMobile()
  const { newsItems: searchNews } = useSearchNews()
  const { refresh } = useRefetch()
  const currentSources = lastEntireIds
  const refreshAll = useCallback(() => refresh(...currentSources), [refresh, currentSources])
  const isFetching = useIsFetching({
    predicate: (query) => {
      const key = query.queryKey as [string, SourceID]
      const type = key?.[0]
      const id = key?.[1]
      return (type === 'source' && currentSources.includes(id)) || type === 'entire'
    },
  }) > 0

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])

  const formatTime = (date: Date) => {
    return date.toLocaleTimeString('zh-CN', {
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  return (
    <div className='grid items-center w-full' style={{ gridTemplateColumns: isMobile ? '40px auto 40px' : '50px 1fr 50px' }}>
      {/* Logo区域 - 左侧 */}
      <div className='flex justify-self-start'>
        <Link to='/' className='flex gap-2 items-center group'>
          {/* Logo图标 */}
          <div
            className={`w-10 h-10 rounded-full bg-red-500 flex items-center justify-center text-white font-bold text-sm
                    ${isMobile ? 'w-8 h-8' : 'w-10 h-10'}
                    transition-transform duration-200 group-hover:scale-110 shadow-md`}
            title='NewsNow'
          >
            N
          </div>
          {/* Logo文字 */}
          <div className={`font-brand ${isMobile ? 'text-lg' : 'text-xl'} hidden md:block`}>
            <div className='flex flex-col leading-tight'>
              <span className='text-base font-bold text-base'>News</span>
              <span className='text-red-500 -mt-0.5'>Now</span>
            </div>
          </div>
        </Link>
      </div>

      {/* 导航区域 - 中间 */}
      <div className='justify-self-center hidden md:flex items-center justify-center'>
        <NavBar newsItems={newsItems.length > 0 ? newsItems : searchNews} />
      </div>

      {/* 操作区域 - 右侧 */}
      <div className='flex justify-self-end gap-2 items-center'>
        {/* 时间显示 - 仅桌面端 */}
        {!isMobile && (
          <span className='text-sm font-mono text-neutral-500 dark:text-neutral-400'>
            {formatTime(currentTime)}
          </span>
        )}

        {/* 主题切换 */}
        <ThemeToggle />

        <button
          type='button'
          title='刷新全部'
          className={[
            'btn text-xl',
            isFetching ? 'i-ph:spinner-gap animate-spin' : 'i-ph:arrow-counter-clockwise-duotone'
          ].join(' ')}
          onClick={refreshAll}
        />

        {/* GitHub链接 */}
        <button
          type='button'
          title='GitHub'
          className='i-ph:github-logo-duotone text-xl btn text-neutral-600 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200'
          onClick={() => window.open('https://github.com', '_blank')}
        />
      </div>
    </div>
  )
}
