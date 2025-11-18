import { Link, useLocation } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useState, useEffect } from 'react'
import type { ColumnID, NewsItem } from '../shared/types'
import { metadata, fixedColumnIds } from '../shared/metadata'
import { SearchDialog } from './SearchDialog'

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

interface NavBarProps {
  onMoreClick?: () => void
  newsItems?: NewsItem[]
}

export function NavBar({ onMoreClick, newsItems = [] }: NavBarProps) {
  const location = useLocation()
  const currentPath = location.pathname
  const [searchOpen, setSearchOpen] = useState(false)
  const isMobile = useIsMobile()

  // 获取当前栏目
  const getCurrentColumn = (): ColumnID => {
    if (currentPath === '/') return 'hottest'
    if (currentPath.startsWith('/c/')) {
      const column = currentPath.replace('/c/', '') as ColumnID
      // 检查是否为有效的栏目ID
      if (metadata[column]) {
        return column
      }
    }
    return 'hottest'
  }

  const currentColumn = getCurrentColumn()

  // 移动端导航项 - 与桌面端保持一致
  const mobileNavItems = [
    { id: 'focus', name: '关注', icon: 'i-ph:star-duotone' },
    { id: 'hottest', name: '最热', icon: 'i-ph:fire-duotone' },
    { id: 'realtime', name: '实时', icon: 'i-ph:clock-duotone' },
    { id: 'search', name: '搜索', icon: 'i-ph:magnifying-glass-duotone', isButton: true }
  ]

  return (
    <>
      {/* 桌面端导航 - NewsNow风格的胶囊形状 */}
      {!isMobile && (
        <nav className='flex p-3 rounded-2xl bg-base/95 backdrop-blur-md shadow border border-neutral-400/10'>
          {/* 搜索按钮 */}
          <button
            type='button'
            onClick={() => setSearchOpen(true)}
            className='px-3 py-2 text-sm font-medium text-base hover:text-primary hover:bg-primary/10 rounded-md transition-all duration-200 flex items-center gap-2'
            title='搜索新闻 (Ctrl+K)'
          >
            <span className="i-ph:magnifying-glass-duotone text-base"></span>
            <span className="hidden lg:inline">搜索</span>
          </button>

          {/* 更多按钮 */}
          {onMoreClick && (
            <button
              type='button'
              onClick={onMoreClick}
              className='px-3 py-2 text-sm font-medium text-base hover:text-primary hover:bg-primary/10 rounded-md transition-all duration-200'
              title='更多栏目'
            >
              <span className="i-ph:dots-six-duotone text-lg"></span>
              <span className="hidden lg:inline ml-1">更多</span>
            </button>
          )}

          {/* 分隔线 */}
          <div className='w-px h-6 bg-primary/20 mx-1'></div>

          {/* 导航菜单 */}
          {fixedColumnIds.map((columnId) => {
            const isActive = currentColumn === columnId
            return (
              <Link
                key={columnId}
                to={columnId === 'hottest' ? '/' : `/c/${columnId}`}
                className={[
                  'px-3 py-2 text-sm font-medium transition-all duration-200 rounded-md flex items-center gap-1',
                  isActive
                    ? 'text-primary bg-primary/15 font-semibold shadow-sm'
                    : 'text-base hover:text-primary hover:bg-primary/8'
                ].join(' ')}
                title={metadata[columnId].name}
              >
                {metadata[columnId].name}
                {isActive && (
                  <div className='w-1 h-1 bg-primary rounded-full'></div>
                )}
              </Link>
            )
          })}
        </nav>
      )}

      {/* 移动端底部导航 */}
      {isMobile && (
        <motion.nav
          className='flex justify-around items-center bg-base/95 backdrop-blur-md border-t border-neutral-400/50 px-2 py-2'
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, type: 'spring' }}
        >
          {mobileNavItems.map((item, index) => {
            const isActive = !item.isButton && currentColumn === item.id

            if (item.isButton) {
              // 搜索按钮
              return (
                <motion.button
                  key={item.id}
                  type='button'
                  onClick={() => setSearchOpen(true)}
                  className='flex flex-col items-center gap-1 p-2 rounded-lg text-neutral-600 dark:text-neutral-400 hover:text-primary transition-colors min-w-0'
                  whileTap={{ scale: 0.95 }}
                >
                  <span className={`${item.icon} text-xl`}></span>
                  <span className='text-xs'>{item.name}</span>
                </motion.button>
              )
            }

            return (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.05 }}
              >
                <Link
                  to={item.id === 'hottest' ? '/' : `/c/${item.id}`}
                  className={`flex flex-col items-center gap-1 p-2 rounded-lg transition-all min-w-0 ${
                    isActive
                      ? 'text-primary bg-primary/10'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200'
                  }`}
                >
                  <span className={`${item.icon} text-xl ${isActive ? 'text-primary' : ''}`}></span>
                  <span className={`text-xs font-medium ${isActive ? 'text-primary' : ''}`}>
                    {item.name}
                  </span>
                </Link>
              </motion.div>
            )
          })}

          {/* 更多按钮（移动端） */}
          {onMoreClick && (
            <motion.button
              type='button'
              onClick={onMoreClick}
              className='flex flex-col items-center gap-1 p-2 rounded-lg text-neutral-600 dark:text-neutral-400 hover:text-primary transition-colors min-w-0'
              whileTap={{ scale: 0.95 }}
            >
              <span className='i-ph:grid-four-duotone text-xl'></span>
              <span className='text-xs'>更多</span>
            </motion.button>
          )}
        </motion.nav>
      )}

      {/* 搜索弹窗 */}
      <SearchDialog
        open={searchOpen}
        onOpenChange={setSearchOpen}
        newsItems={newsItems}
      />
    </>
  )
}

interface CollapsedNavBarProps {
  onMoreClick?: () => void
  newsItems?: NewsItem[]
}

export function CollapsedNavBar({ onMoreClick, newsItems }: CollapsedNavBarProps) {
  const location = useLocation()
  const currentPath = location.pathname
  const currentColumn = currentPath === '/' ? 'hottest' : (currentPath.replace('/c/', '') as ColumnID)

  return (
    <div className='flex justify-center w-full py-2'>
      <NavBar onMoreClick={onMoreClick} newsItems={newsItems} />
    </div>
  )
}
