import { motion } from 'framer-motion'
import { useTheme } from '../hooks/useTheme'

export function ThemeToggle() {
  const { theme, resolvedTheme, toggleTheme, getThemeIcon, getCurrentThemeName, getNextThemeName } = useTheme()

  return (
    <motion.button
      type="button"
      onClick={toggleTheme}
      className="w-10 h-10 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 flex items-center justify-center hover:bg-neutral-100 dark:hover:bg-neutral-700 transition-colors group relative"
      title={`${getCurrentThemeName()} (点击切换到${getNextThemeName()})`}
      whileHover={{ scale: 1.05 }}
      whileTap={{ scale: 0.95 }}
    >
      {/* 太阳图标 - 浅色模式 */}
      <motion.svg
        className={`i-ph:sun-duotone absolute h-5 w-5 text-neutral-700 dark:text-neutral-300 ${
          resolvedTheme === 'light' ? 'opacity-100' : 'opacity-0'
        }`}
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={2}
        initial={{ rotate: 0 }}
        animate={{
          rotate: resolvedTheme === 'light' ? 0 : 180,
          opacity: resolvedTheme === 'light' ? 1 : 0
        }}
        transition={{ duration: 0.3, ease: "easeInOut" }}
      >
        <circle cx="12" cy="12" r="5" />
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M12 1v6m0 6v6m4.22-13.22l4.24 4.24M1.54 6.76l4.24 4.24M12 1v6m0 6v6m4.22-13.22l4.24 4.24M1.54 6.76l4.24 4.24"
        />
      </motion.svg>

      {/* 月亮图标 - 深色模式 */}
      <motion.svg
        className={`i-ph:moon-duotone absolute h-5 w-5 text-neutral-700 dark:text-neutral-300 ${
          resolvedTheme === 'dark' ? 'opacity-100' : 'opacity-0'
        }`}
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={2}
        initial={{ rotate: 0 }}
        animate={{
          rotate: resolvedTheme === 'dark' ? 0 : -180,
          opacity: resolvedTheme === 'dark' ? 1 : 0
        }}
        transition={{ duration: 0.3, ease: "easeInOut" }}
      >
        <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
      </motion.svg>

      {/* 系统图标 - 跟随系统 */}
      {theme === 'system' && (
        <motion.div
          className="absolute flex items-center justify-center"
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0, opacity: 0 }}
          transition={{ duration: 0.2 }}
        >
          <svg
            className={`h-4 w-4 text-neutral-700 dark:text-neutral-300 ${getThemeIcon()}`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
            />
          </svg>
        </motion.div>
      )}

      {/* 悬浮提示 */}
      <motion.div
        className="absolute bottom-full mb-2 px-2 py-1 text-xs text-white bg-neutral-800 dark:bg-neutral-600 rounded opacity-0 group-hover:opacity-100 pointer-events-none whitespace-nowrap z-50"
        initial={{ opacity: 0, y: 4 }}
        whileHover={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
      >
        {getCurrentThemeName()}
      </motion.div>

      {/* 主题状态指示器 */}
      <div className="absolute -bottom-1 -right-1 w-2 h-2 rounded-full bg-green-500 opacity-75" />
    </motion.button>
  )
}