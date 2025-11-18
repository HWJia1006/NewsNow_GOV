import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { useState, useEffect } from 'react'
import { Header, NavBar } from './components'
import { Home, Page2, ColumnPage, APITestPage, SpecialColumnPage } from './pages'
import { useTheme } from './hooks/useTheme'
import { useSearchNews } from './hooks/useSearchNews'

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

function App() {
  // 初始化主题系统
  useTheme()
  const isMobile = useIsMobile()
  const { newsItems } = useSearchNews()

  return (
    <BrowserRouter>
      {/* NewsNow风格的全局布局 */}
      <div className='h-full overflow-x-auto bg-base sprinkle-primary'>
        {/* Header - 固定在顶部，毛玻璃效果 */}
        <header className='sticky top-0 z-10 backdrop-blur-md bg-base/95 border-b border-neutral-400/10 px-5 py-4'>
          <Header newsItems={newsItems} />
        </header>

        {/* 主内容区域 */}
        <main className='mt-2 min-h-[calc(100vh-180px)]'>
          <Routes>
            <Route path='/' element={<Home />} />
            <Route path='/page2' element={<Page2 />} />
            <Route path='/test' element={<APITestPage />} />
            {/* 特殊栏目路由：关注、最热、实时 */}
            <Route path='/c/:columnId' element={<SpecialColumnPage />} />
          </Routes>
        </main>

        {/* Footer */}
        <footer className='py-6 flex flex-col items-center justify-center text-sm text-neutral-500 font-mono'>
          <p>© 2025 NewsNow. All rights reserved.</p>
        </footer>

        {/* 移动端底部导航 */}
        {isMobile && (
          <div className='fixed bottom-0 left-0 right-0 z-50'>
            <NavBar newsItems={newsItems} />
          </div>
        )}
      </div>
    </BrowserRouter>
  )
}

export default App
