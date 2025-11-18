/**
 * 应用常量定义
 * 定义项目中使用的常量值
 */

/**
 * 应用基本信息
 */
export const APP_INFO = {
  name: 'NewsNow',
  version: '1.0.0',
  description: '实时新闻聚合平台',
  author: 'NewsNow Team',
  repository: 'https://github.com/newsnow/newsnow-web'
} as const

/**
 * API端点
 */
export const API_ENDPOINTS = {
  // 新闻相关
  news: {
    list: '/api/news',
    detail: '/api/news/:id',
    search: '/api/news/search',
    realtime: '/api/news/realtime',
    hottest: '/api/news/hottest',
    focus: '/api/news/focus'
  },
  // 新闻源管理
  sources: {
    list: '/api/sources',
    add: '/api/sources',
    update: '/api/sources/:id',
    delete: '/api/sources/:id',
    refresh: '/api/sources/:id/refresh'
  },
  // 用户相关
  user: {
    profile: '/api/user/profile',
    preferences: '/api/user/preferences',
    history: '/api/user/history',
    bookmarks: '/api/user/bookmarks'
  },
  // 统计相关
  stats: {
    overview: '/api/stats/overview',
    performance: '/api/stats/performance',
    analytics: '/api/stats/analytics'
  }
} as const

/**
 * 缓存配置
 */
export const CACHE_CONFIG = {
  ttl: {
    short: 5 * 60 * 1000, // 5分钟
    medium: 15 * 60 * 1000, // 15分钟
    long: 60 * 60 * 1000, // 1小时
    extended: 24 * 60 * 60 * 1000 // 24小时
  },
  maxSize: {
    small: 50,
    medium: 200,
    large: 1000
  }
} as const

/**
 * 刷新策略配置
 */
export const REFRESH_CONFIG = {
  intervals: {
    realtime: 30 * 1000, // 30秒
    frequent: 2 * 60 * 1000, // 2分钟
    normal: 5 * 60 * 1000, // 5分钟
    slow: 15 * 60 * 1000 // 15分钟
  },
  delays: {
    debounce: {
      short: 300,
      medium: 1000,
      long: 3000
    },
    throttle: {
      short: 200,
      medium: 500,
      long: 1000
    }
  }
} as const

/**
 * UI断点配置
 */
export const BREAKPOINTS = {
  xs: 0,
  sm: 640,
  md: 768,
  lg: 1024,
  xl: 1280,
  '2xl': 1536
} as const

/**
 * 设备类型检测
 */
export const DEVICE_CONFIG = {
  mobile: { max: BREAKPOINTS.sm - 1 },
  tablet: { min: BREAKPOINTS.sm, max: BREAKPOINTS.lg - 1 },
  desktop: { min: BREAKPOINTS.lg }
} as const

/**
 * 动画配置
 */
export const ANIMATION_CONFIG = {
  durations: {
    fast: 150,
    normal: 300,
    slow: 500
  },
  easings: {
    ease: 'cubic-bezier(0.25, 0.1, 0.25, 1)',
    easeIn: 'cubic-bezier(0.42, 0, 1, 1)',
    easeOut: 'cubic-bezier(0, 0, 0.58, 1)',
    easeInOut: 'cubic-bezier(0.42, 0, 0.58, 1)'
  }
} as const

/**
 * 主题配置
 */
export const THEME_CONFIG = {
  light: {
    primary: '#3b82f6',
    secondary: '#10b981',
    background: '#ffffff',
    foreground: '#1f2937',
    muted: '#f3f4f6'
  },
  dark: {
    primary: '#60a5fa',
    secondary: '#34d399',
    background: '#111827',
    foreground: '#f9fafb',
    muted: '#1f2937'
  }
} as const

/**
 * 分页配置
 */
export const PAGINATION_CONFIG = {
  defaultPageSize: 20,
  pageSizeOptions: [10, 20, 50, 100],
  maxPageSize: 100
} as const

/**
 * 搜索配置
 */
export const SEARCH_CONFIG = {
  minQueryLength: 2,
  maxResults: 50,
  debounceDelay: 300,
  highlightTag: 'mark'
} as const

/**
 * 文件上传配置
 */
export const UPLOAD_CONFIG = {
  maxSize: 10 * 1024 * 1024, // 10MB
  allowedTypes: [
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp'
  ],
  maxCount: 5
} as const

/**
 * 本地存储键名
 */
export const STORAGE_KEYS = {
  // 用户偏好
  theme: 'newsnow-theme',
  language: 'newsnow-language',
  settings: 'newsnow-settings',

  // 缓存数据
  newsCache: 'newsnow-news-cache',
  sourcesCache: 'newsnow-sources-cache',
  searchHistory: 'newsnow-search-history',

  // 用户数据
  bookmarks: 'newsnow-bookmarks',
  history: 'newsnow-history',
  userProfile: 'newsnow-user-profile'
} as const

/**
 * 错误代码
 */
export const ERROR_CODES = {
  // 网络错误
  NETWORK_ERROR: 'NETWORK_ERROR',
  TIMEOUT_ERROR: 'TIMEOUT_ERROR',

  // API错误
  API_ERROR: 'API_ERROR',
  NOT_FOUND: 'NOT_FOUND',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',

  // 应用错误
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  PARSE_ERROR: 'PARSE_ERROR',
  UNKNOWN_ERROR: 'UNKNOWN_ERROR'
} as const

/**
 * 状态码
 */
export const STATUS_CODES = {
  OK: 200,
  CREATED: 201,
  NO_CONTENT: 204,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  INTERNAL_SERVER_ERROR: 500,
  BAD_GATEWAY: 502,
  SERVICE_UNAVAILABLE: 503
} as const

/**
 * 正则表达式
 */
export const REGEX_PATTERNS = {
  email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  url: /^https?:\/\/(www\.)?[-a-zA-Z0-9@:%._\+~#=]{1,256}\.[a-zA-Z0-9()]{1,6}\b([-a-zA-Z0-9()@:%_\+.~#?&//=]*)$/,
  phone: /^[\+]?[1-9][\d]{0,15}$/,
  ipv4: /^(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/,
  hex: /^#?([a-f0-9]{6}|[a-f0-9]{3})$/i
} as const

/**
 * 时间格式
 */
export const DATE_FORMATS = {
  full: 'YYYY-MM-DD HH:mm:ss',
  date: 'YYYY-MM-DD',
  time: 'HH:mm:ss',
  iso: 'YYYY-MM-DDTHH:mm:ss.SSSZ',
  readable: 'MMM DD, YYYY HH:mm'
} as const

/**
 * 语言配置
 */
export const LANGUAGES = {
  'zh-CN': '简体中文',
  'zh-TW': '繁體中文',
  'en-US': 'English',
  'ja-JP': '日本語',
  'ko-KR': '한국어'
} as const

/**
 * 默认配置
 */
export const DEFAULT_CONFIG = {
  theme: 'light' as const,
  language: 'zh-CN' as const,
  pageSize: 20,
  autoRefresh: true,
  refreshInterval: 5 * 60 * 1000, // 5分钟
  enableNotifications: true,
  enableAnalytics: false,
  enableDebugMode: false
} as const

/**
 * 开发环境配置
 */
export const DEV_CONFIG = {
  enableDebugMode: true,
  enableMockData: false,
  logLevel: 'debug' as const,
  apiTimeout: 10000,
  enableHotReload: true
} as const

/**
 * 生产环境配置
 */
export const PROD_CONFIG = {
  enableDebugMode: false,
  enableMockData: false,
  logLevel: 'error' as const,
  apiTimeout: 5000,
  enableHotReload: false
} as const